import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { Sale, SaleItem } from "@/entities/all";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import MaterialIcon from "@/components/ui/MaterialIcon";
import SaleForm from "./SaleForm";
import SaleReceipt from "./SaleReceipt";
import ChamarUber from "./ChamarUber";
import ExportButtons from "@/components/shared/ExportButtons";
import { LISTA, ROTULO } from "@/components/shared/adminUi";
import { PAYMENT_METHODS, pagamentoDaVenda } from "@/lib/franchiseUtils";
import { generateReceiptImage, generateReceiptPdf, isMobileDevice, preloadReceiptPdf, shareImage, printReceipt } from "@/lib/shareUtils";
import { getSaleNetValue } from "@/lib/financialCalcs";
import { formatBRL as formatCurrency } from "@/lib/formatters";
import { linhasDesconto } from "@/lib/cupom";
import { formatPhone, getWhatsAppLink } from "@/lib/whatsappUtils";
import { SALES_EXPORT_COLUMNS, buildSalesExportRows, produtosPorVenda } from "@/lib/salesExport";
import { nomeArquivo } from "@/lib/exportSheet";
import { fireCapiOnConfirm, fireCapiBatch } from "@/lib/capiManual";
import { patchRecebimento } from "@/lib/recebimento";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import {
  filtrarVendas,
  resumoVendas,
  agruparPorDia,
  gruposVisiveis,
  vendasAReceber,
  rotuloRecebimento,
  telefoneDaVenda,
  clienteDaVendaAberta,
  horaEmBrasilia,
  diaMes,
  PAGINA_VENDAS,
} from "@/lib/vendasLista";
import { copiarTexto } from "@/lib/copiarTexto";
import { registrarEvento } from "@/lib/telemetria";
import { toast } from "sonner";
import { format, startOfWeek, startOfMonth, endOfMonth, addMonths, subDays, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

const MONTH_OFFSET_MIN = -5;

function formatMonthLabel(offset) {
  const raw = format(addMonths(new Date(), offset), "MMM/yyyy", { locale: ptBR });
  // date-fns pt-BR retorna "mai./2026" — remover ponto e capitalizar
  const cleaned = raw.replace(".", "");
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const PERIOD_FILTERS = [
  { value: "today", label: "Hoje" },
  { value: "week", label: "Esta semana", curto: "Semana" },
  { value: "month", label: "Este mês" },
  // A tela carrega 6 meses (Vendas.jsx): "Todas" aqui se confundia com o "Todas" do recebimento, logo abaixo.
  { value: "all", label: "6 meses" },
];

const CONFIRMATION_FILTERS = [
  { value: "all", label: "Todas" },
  { value: "pending", label: "Pendentes" },
  { value: "confirmed", label: "Confirmadas" },
];

const SOURCE_CONFIG = {
  manual: { label: "Manual", icon: "edit", className: "bg-ink-2/10 text-ink-2" },
  bot: { label: "Bot", icon: "smart_toy", className: "bg-brand-gold-ink/10 text-brand-gold-ink" },
};

const ACAO_DA_VENDA = "h-10 gap-1.5 rounded-xl border-surface-line bg-white px-3 text-sm font-medium text-ink-2 shadow-none";

// Toque copia (23/12/2026): em 14 dias, ~20 pessoas tocaram no telefone, no endereço e na observação da
// venda aberta e nada acontecia. É o que se passa ao motoboy ou ao Uber.
function LinhaCopiar({ campo, texto, copiar = texto, className = "" }) {
  const aoTocar = async (e) => {
    e.stopPropagation();
    if (await copiarTexto(copiar)) {
      toast.success(`${campo} copiado`.replace("Observação copiado", "Observação copiada"));
      registrarEvento("venda_copiou", { detalhe: campo });
    } else {
      toast.error("Não consegui copiar aqui.");
    }
  };
  return (
    <button
      type="button"
      onClick={aoTocar}
      aria-label={`Copiar ${campo.toLowerCase()}: ${texto}`}
      className={`flex min-h-10 w-full items-center gap-3 rounded-lg text-left text-sm transition-colors active:bg-surface-line/60 md:w-fit md:max-w-full md:hover:underline ${className}`}
    >
      <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{texto}</span>
      <MaterialIcon icon="content_copy" size={16} className="shrink-0 opacity-60" aria-hidden="true" />
    </button>
  );
}

function getPaymentIcon(method) {
  const pm = PAYMENT_METHODS.find((p) => p.value === method);
  return pm?.icon || "payments";
}


function formatDateSafe(dateString) {
  if (!dateString) return "—";
  try {
    const date = parseISO(dateString);
    if (isNaN(date.getTime())) return "—";
    return format(date, "dd/MM/yyyy", { locale: ptBR });
  } catch {
    return "—";
  }
}

function formatTimeSafe(dateString) {
  if (!dateString) return "";
  try {
    const date = parseISO(dateString);
    if (isNaN(date.getTime())) return "";
    return format(date, "HH:mm");
  } catch {
    return "";
  }
}

export default function TabLancar({
  franchiseId,
  franchiseName,
  unitWhatsApp = null,
  unitInstagram = null,
  currentUser,
  sales,
  contacts,
  inventoryItems,
  historicoLoading = false,
  onRefresh,
  autoOpenForm = false,
  onFormOpened,
  initialContactId = null,
  initialPhone = null,
  initialPeriod = null,
  initialSearch = null,
}) {
  // S12 (28/09/2026): lista nova ("A receber" com "Recebi", WhatsApp na linha, dias,
  // paginação de 50) só com a chave ui_v2. Desligada = a tela de sempre.
  const uiV2 = useFeatureFlag(FEATURE_KEYS.UI_V2);
  const uberLigado = useFeatureFlag(FEATURE_KEYS.CHAMAR_UBER);
  const temUber = (sale) => uberLigado && sale.delivery_method === "delivery" && !!sale.customer_address?.trim();
  const [showFormDialog, setShowFormDialog] = useState(autoOpenForm);
  // Persist initial contact params in state so they survive URL param clearing
  const [savedContactId, setSavedContactId] = useState(initialContactId);
  const [savedPhone, setSavedPhone] = useState(initialPhone);

  // React to autoOpenForm changes (e.g. FAB clicked while already on Vendas)
  useEffect(() => {
    if (autoOpenForm) {
      setEditingSale(null);
      setShowFormDialog(true);
      if (initialContactId) setSavedContactId(initialContactId);
      if (initialPhone) setSavedPhone(initialPhone);
      onFormOpened?.();
    }
  }, [autoOpenForm]);

  const [editingSale, setEditingSale] = useState(null);
  const vendaDialogRef = useRef(null); // conteúdo da janela Nova/Editar venda (toque no fundo)
  const [expandedSaleId, setExpandedSaleId] = useState(null);
  const [expandedItems, setExpandedItems] = useState({});
  const [deletingSale, setDeletingSale] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const excluindoRef = useRef(false);
  const [showCapiDeleteWarning, setShowCapiDeleteWarning] = useState(false);
  const [sharingSaleId, setSharingSaleId] = useState(null);
  const [printingSaleId, setPrintingSaleId] = useState(null);
  const receiptRef = useRef(null);

  // Filters
  const [period, setPeriod] = useState("month");
  const [monthOffset, setMonthOffset] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [confirmationFilter, setConfirmationFilter] = useState("all");
  // Lista vazia só por causa do PERÍODO (sem busca nem filtro de recebido): a unidade tem vendas em outros meses.
  const soPeriodoVazio = sales?.length > 0 && !searchTerm.trim() && confirmationFilter === "all";
  const [togglingIds, setTogglingIds] = useState(new Set());
  const togglingRef = useRef(new Set());
  // S12.6 (P3): o "Desfazer" do aviso só vale enquanto nada mudou — nem a venda (outro
  // Recebi/Voltar depois dele), nem a unidade/tela (o aviso é global e sobrevive à navegação).
  const recebimentoSeqRef = useRef(new Map());
  const telaGeracaoRef = useRef(0);
  const desfazerToastsRef = useRef(new Set());
  useEffect(() => {
    const avisos = desfazerToastsRef.current;
    return () => {
      telaGeracaoRef.current += 1;
      avisos.forEach((id) => toast.dismiss(id));
      avisos.clear();
    };
  }, [franchiseId]);
  const [isConfirmingAll, setIsConfirmingAll] = useState(false);
  const [showConfirmAllDialog, setShowConfirmAllDialog] = useState(false);
  // S12.5: lista desenhada de 50 em 50 (os totais saem da lista filtrada INTEIRA).
  const [visiveis, setVisiveis] = useState(PAGINA_VENDAS);
  // S12.4: aviso de descartar mudanças ao fechar a EDIÇÃO (o SaleForm conta se mudou algo).
  const formDirtyRef = useRef(false);
  // P3 (2ª passada): enquanto o formulário envia a venda, ele não fecha (X, Esc, "Cancelar").
  // Fechar no meio deixava a operação antiga seguir e reabrir criava outra trava -> 2ª venda.
  const formEnviandoRef = useRef(false);
  const [confirmDescartar, setConfirmDescartar] = useState(false);

  // S12.5: "Vendas hoje" da Início abre a lista já em Hoje (?periodo=hoje). Aplica 1 vez,
  // quando a chave ligada é confirmada (ela chega depois do 1º render).
  const periodoInicialAplicadoRef = useRef(false);
  useEffect(() => {
    if (!uiV2 || periodoInicialAplicadoRef.current) return;
    periodoInicialAplicadoRef.current = true;
    if (initialPeriod === "today") setPeriod("today");
  }, [uiV2, initialPeriod]);

  // "Ver compras" do cartão do cliente: abre em "Todas", sem filtro de recebido, buscando o cliente.
  useEffect(() => {
    if (!initialSearch) return;
    setPeriod("all");
    setConfirmationFilter("all");
    setSearchTerm(initialSearch);
  }, [initialSearch]);

  // Filtro mudou: volta para a 1ª página.
  useEffect(() => {
    setVisiveis(PAGINA_VENDAS);
  }, [period, monthOffset, searchTerm, confirmationFilter]);

  // Contacts map for quick lookup
  const contactsMap = useMemo(() => {
    const map = {};
    contacts.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [contacts]);

  // Period filtering (regra em lib/vendasLista.js, a mesma de sempre, agora testada)
  const vendasDoPeriodo = useMemo(() => {
    const monthRef = addMonths(new Date(), monthOffset);
    return filtrarVendas(sales, {
      period,
      todayStr: format(new Date(), "yyyy-MM-dd"),
      weekStart: format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd"),
      monthStart: format(startOfMonth(monthRef), "yyyy-MM-dd"),
      monthEnd: format(endOfMonth(monthRef), "yyyy-MM-dd"),
      searchTerm,
      contactsMap,
    });
  }, [sales, period, monthOffset, searchTerm, contactsMap]);
  const filteredSales = useMemo(
    () => (confirmationFilter === "all"
      ? vendasDoPeriodo
      : vendasDoPeriodo.filter((s) => !!s.payment_confirmed === (confirmationFilter === "confirmed"))),
    [vendasDoPeriodo, confirmationFilter]
  );

  // S12.5 (chave ligada): lista por dia, 50 por vez; cabeçalho do dia com o total do dia inteiro.
  const gruposDoDia = useMemo(() => {
    if (!uiV2) return [];
    const hoje = new Date();
    return agruparPorDia(filteredSales, format(hoje, "yyyy-MM-dd"), format(subDays(hoje, 1), "yyyy-MM-dd"));
  }, [uiV2, filteredSales]);
  const gruposNaTela = useMemo(() => gruposVisiveis(gruposDoDia, visiveis), [gruposDoDia, visiveis]);
  const vendasNaTela = gruposNaTela.reduce((n, g) => n + g.vendas.length, 0);

  // S12.1 (chave ligada): caixa "A receber" com todas as vendas carregadas que faltam receber.
  const aReceber = useMemo(() => (uiV2 ? vendasAReceber(sales) : []), [uiV2, sales]);
  const aReceberTotal = useMemo(() => resumoVendas(aReceber).total, [aReceber]);

  // A venda a receber aparece na caixa do alto E na lista do dia: abre só onde a pessoa tocou.
  const [abertaNaCaixa, setAbertaNaCaixa] = useState(false);
  const handleToggleExpand = (saleId, naCaixa = false) => {
    setExpandedSaleId((atual) => (atual === saleId && abertaNaCaixa === naCaixa ? null : saleId));
    setAbertaNaCaixa(naCaixa);
  };

  // Itens da venda aberta: carrega ao abrir E de novo depois de salvar uma edição
  // (handleFormSave limpa o cache; antes o card aberto ficava "Sem detalhamento de
  // produtos" até fechar e abrir de novo — Luzia/Guarujá, 06/10/2026).
  useEffect(() => {
    if (!expandedSaleId || expandedItems[expandedSaleId]) return;
    let vivo = true;
    SaleItem.filter({ sale_id: expandedSaleId })
      .then((items) => {
        if (vivo) setExpandedItems((prev) => ({ ...prev, [expandedSaleId]: items }));
      })
      .catch((err) => {
        if (!vivo) return;
        console.error("Erro ao carregar itens:", err);
        toast.error("Erro ao carregar itens da venda.");
      });
    return () => { vivo = false; };
  }, [expandedSaleId, expandedItems]);

  // Open form for new sale
  const handleNewSale = () => {
    formDirtyRef.current = false;
    setEditingSale(null);
    setShowFormDialog(true);
  };

  // Open form for editing
  const handleEditSale = (sale) => {
    formDirtyRef.current = false;
    setEditingSale(sale);
    setShowFormDialog(true);
  };

  // Delete sale
  const handleConfirmDelete = async () => {
    if (!deletingSale) return;
    // Aviso quando venda ja enviou CAPI: deletar deixa Purchase fantasma no Meta.
    // Lê o capi_sent ATUAL no banco (P3 S12): a lista pode estar velha (o "Recebido" dado em
    // outra aba, ou o evento que saiu depois do último carregamento). Falhou a leitura = usa
    // o que a lista tem.
    if (excluindoRef.current) return; // 2 cliques no "Excluir" enquanto lê
    excluindoRef.current = true;
    setIsDeleting(true);
    // Leitura falhou = NÃO exclui com o valor velho (P3 2ª passada): pede para tentar de novo.
    let atual = null;
    let leu = false;
    try {
      [atual] = await Sale.filter({ id: deletingSale.id }, null, 1, { columns: "id, capi_sent" });
      leu = true;
    } catch {
      leu = false;
    } finally {
      excluindoRef.current = false;
      setIsDeleting(false);
    }
    if (!leu) {
      toast.error("Não foi possível conferir esta venda agora. Verifique a internet e tente excluir de novo.");
      return;
    }
    if (!atual) {
      toast.error("Esta venda já não existe mais (pode ter sido excluída em outra tela).");
      setDeletingSale(null);
      onRefresh();
      return;
    }
    const capiSent = !!atual.capi_sent;
    if (capiSent) {
      setShowCapiDeleteWarning(true);
      return;
    }
    await performDeleteSale();
  };

  const performDeleteSale = async () => {
    if (!deletingSale || excluindoRef.current) return;
    excluindoRef.current = true;
    setIsDeleting(true);
    try {
      await Sale.delete(deletingSale.id);
      toast.success("Venda excluída.");
      setDeletingSale(null);
      setShowCapiDeleteWarning(false);
      onRefresh();
    } catch (error) {
      console.error("Erro ao excluir venda:", error);
      toast.error(safeErrorMessage(error, "Erro ao excluir venda."));
    } finally {
      excluindoRef.current = false;
      setIsDeleting(false);
    }
  };

  // Toggle payment confirmation
  const handleToggleConfirmation = (e, sale) => {
    e.stopPropagation();
    return alterarRecebimento(sale, !sale.payment_confirmed);
  };

  // S12.6: "Recebi" ganha "Desfazer" no aviso (chave ligada) — o toque errado volta na hora,
  // sem ter de achar a venda (e o mês dela) para "Voltar para a receber". O anúncio já recebeu
  // a compra no "Recebi"; desfazer não a retira (igual ao "Voltar para a receber").
  // `restaurarData`: no "Desfazer", a data que a venda tinha antes do "Recebi" (reserva paga na
  // entrega que veio para hoje, ver patchRecebimento).
  const alterarRecebimento = async (sale, newValue, restaurarData = null) => {
    // Dois toques no mesmo quadro passam antes do disabled pintar: a ref segura o 2º.
    if (togglingRef.current.has(sale.id)) return;
    togglingRef.current.add(sale.id);
    const seq = (recebimentoSeqRef.current.get(sale.id) || 0) + 1;
    recebimentoSeqRef.current.set(sale.id, seq);
    const geracao = telaGeracaoRef.current;

    setTogglingIds((prev) => new Set(prev).add(sale.id));
    try {
      const patch = patchRecebimento(newValue, new Date(), sale, restaurarData);
      await Sale.update(sale.id, patch);
      const movidaDe = newValue && patch.sale_date ? sale.sale_date : null;
      const msgRecebido = movidaDe ? "Recebido! A venda passou para hoje." : "Recebido!";
      if (uiV2 && newValue && geracao === telaGeracaoRef.current) {
        const id = toast.success(msgRecebido, {
          action: {
            label: "Desfazer",
            onClick: () => {
              desfazerToastsRef.current.delete(id);
              if (geracao !== telaGeracaoRef.current || recebimentoSeqRef.current.get(sale.id) !== seq) {
                toast.info("Essa venda já mudou. Abra a venda para ajustar.");
                return;
              }
              alterarRecebimento(sale, false, movidaDe);
            },
          },
        });
        desfazerToastsRef.current.add(id);
      } else if (uiV2 && newValue) toast.success(msgRecebido);
      else if (uiV2) toast.success("Voltou para a receber.");
      else toast.success(newValue ? (movidaDe ? "Pagamento confirmado! A venda passou para hoje." : "Pagamento confirmado!") : "Confirmação removida.");
      // Dispara CAPI Purchase apenas na flip false -> true
      if (newValue) fireCapiOnConfirm(sale.id);
      onRefresh();
    } catch (err) {
      console.error("Erro ao confirmar pagamento:", err);
      toast.error("Erro ao atualizar confirmação.");
    } finally {
      togglingRef.current.delete(sale.id);
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(sale.id);
        return next;
      });
    }
  };

  // Confirm all visible pending sales (batched in groups of 10)
  const handleConfirmAllVisible = async () => {
    // S12.6 (P3): o lote divide a trava por venda com o "Recebi" individual e invalida o
    // "Desfazer" de avisos anteriores dessas vendas.
    const pendingSales = filteredSales.filter((s) => !s.payment_confirmed && !togglingRef.current.has(s.id));
    if (pendingSales.length === 0) {
      setShowConfirmAllDialog(false);
      if (filteredSales.some((s) => !s.payment_confirmed)) toast.info("Essas vendas já estão sendo marcadas. Aguarde um instante.");
      return;
    }
    pendingSales.forEach((s) => {
      togglingRef.current.add(s.id);
      recebimentoSeqRef.current.set(s.id, (recebimentoSeqRef.current.get(s.id) || 0) + 1);
    });

    setIsConfirmingAll(true);
    setShowConfirmAllDialog(false);
    const agora = new Date();
    let succeeded = 0;
    let failed = 0;
    try {
      const BATCH_SIZE = 10;
      const succeededIds = [];
      for (let i = 0; i < pendingSales.length; i += BATCH_SIZE) {
        const batch = pendingSales.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map((s) =>
            Sale.update(s.id, patchRecebimento(true, agora, s))
          )
        );
        results.forEach((r, idx) => {
          if (r.status === "fulfilled") {
            succeeded += 1;
            succeededIds.push(batch[idx].id);
          } else {
            failed += 1;
          }
        });
      }
      if (failed > 0) {
        toast.error(`${failed} venda(s) não foram confirmadas.`);
      }
      if (succeeded > 0) {
        toast.success(`${succeeded} venda(s) confirmada(s)!`);
      }
      // Dispara CAPI em batch (throttle 5x para nao floodar Meta)
      if (succeededIds.length > 0) fireCapiBatch(succeededIds);
      onRefresh();
    } catch (err) {
      console.error("Erro ao confirmar vendas em lote:", err);
      toast.error("Erro ao confirmar vendas.");
    } finally {
      pendingSales.forEach((s) => togglingRef.current.delete(s.id));
      setIsConfirmingAll(false);
    }
  };

  // After save
  // Guarda o id da venda recem-criada para oferecer o comprovante assim que a lista
  // recarregar. Antes disso o unico caminho ate o cupom era achar a venda na lista —
  // e o tutorial "Registrando uma Venda" ja prometia que ele aparece na hora.
  const [pendingReceiptId, setPendingReceiptId] = useState(null);

  const closeForm = () => {
    if (formEnviandoRef.current) return;
    formDirtyRef.current = false;
    setConfirmDescartar(false);
    setShowFormDialog(false);
    setSavedContactId(null);
    setSavedPhone(null);
  };

  // Fechar pelo X, Esc ou "Cancelar": na EDIÇÃO com mudança sem salvar, pergunta antes (S12.4).
  const requestCloseForm = () => {
    if (formEnviandoRef.current) {
      toast.info("Aguarde: a venda está sendo salva.");
      return;
    }
    if (uiV2 && editingSale && formDirtyRef.current) {
      setConfirmDescartar(true);
      return;
    }
    closeForm();
  };

  const handleFormSave = (savedSaleId) => {
    formDirtyRef.current = false;
    formEnviandoRef.current = false;
    const wasEditing = !!editingSale;
    setShowFormDialog(false);
    setEditingSale(null);
    setExpandedItems({});
    if (savedSaleId && !wasEditing) setPendingReceiptId(savedSaleId);
    onRefresh();
  };

  // Share sale receipt
  const [shareData, setShareData] = useState(null);
  const [pdfSaleId, setPdfSaleId] = useState(null);
  // Os três comprovantes dividem o mesmo elemento fora da tela: um por vez, senão o PDF de uma
  // venda pode sair com os dados de outra.
  const comprovanteOcupado = useRef(false);

  useEffect(() => {
    if (isMobileDevice()) preloadReceiptPdf();
  }, []);

  // Assim que a venda recem-salva aparece na lista recarregada, oferece o comprovante.
  // Espera a lista chegar de proposito: handleShareSale precisa da venda inteira
  // (contact_id, contact_phone, valores) e nao so do id.
  useEffect(() => {
    if (!pendingReceiptId) return;
    const nova = sales.find((s) => s.id === pendingReceiptId);
    if (!nova) return;
    setPendingReceiptId(null);
    toast.success("Venda registrada!", {
      id: `venda-salva-${nova.id}`,
      action: {
        label: "Comprovante",
        onClick: () => handleShareSaleRef.current?.(nova),
      },
      duration: 8000,
    });
  }, [pendingReceiptId, sales]);

  const handleShareSaleRef = useRef(null);

  const handleShareSale = useCallback(async (sale) => {
    if (comprovanteOcupado.current) return;
    comprovanteOcupado.current = true;
    const saleId = sale.id;
    setSharingSaleId(saleId);
    try {
      // Ensure items are loaded
      let items = expandedItems[saleId];
      if (!items) {
        items = await SaleItem.filter({ sale_id: saleId });
        setExpandedItems((prev) => ({ ...prev, [saleId]: items }));
      }

      const contact = sale.contact_id ? contactsMap[sale.contact_id] : null;

      // Set share data to render receipt off-screen
      setShareData({ sale, saleItems: items, contact });

      // Wait for React to render the receipt
      await new Promise((r) => setTimeout(r, 100));

      if (!receiptRef.current) {
        toast.error("Erro ao gerar comprovante.");
        return;
      }

      const blob = await generateReceiptImage(receiptRef.current);
      const dateStr = format(new Date(), "ddMMyyyy");
      const clientName = (contact?.nome || sale.customer_name)?.replace(/\s+/g, "-") || "venda";
      const filename = `comprovante-${clientName}-${dateStr}.png`;

      await shareImage(blob, filename);
    } catch (err) {
      console.error("Erro ao compartilhar:", err);
      toast.error("Erro ao gerar comprovante.");
    } finally {
      comprovanteOcupado.current = false;
      setSharingSaleId(null);
      setShareData(null);
    }
  }, [expandedItems, contactsMap]);

  const handlePrintSale = useCallback(async (sale) => {
    if (comprovanteOcupado.current) return;
    comprovanteOcupado.current = true;
    const saleId = sale.id;
    setPrintingSaleId(saleId);
    try {
      let items = expandedItems[saleId];
      if (!items) {
        items = await SaleItem.filter({ sale_id: saleId });
        setExpandedItems((prev) => ({ ...prev, [saleId]: items }));
      }

      const contact = sale.contact_id ? contactsMap[sale.contact_id] : null;
      setShareData({ sale, saleItems: items, contact });

      await new Promise((r) => setTimeout(r, 100));

      if (!receiptRef.current) {
        toast.error("Erro ao gerar comprovante.");
        return;
      }

      await printReceipt(receiptRef.current);
    } catch (err) {
      console.error("Erro ao imprimir:", err);
      toast.error("Erro ao imprimir comprovante.");
    } finally {
      comprovanteOcupado.current = false;
      setPrintingSaleId(null);
      setShareData(null);
    }
  }, [expandedItems, contactsMap]);

  // PDF de 80 mm: para app de impressora Bluetooth no celular, ou para guardar o arquivo.
  const handlePdfSale = useCallback(async (sale) => {
    if (comprovanteOcupado.current) return;
    comprovanteOcupado.current = true;
    const saleId = sale.id;
    setPdfSaleId(saleId);
    try {
      let items = expandedItems[saleId];
      if (!items) {
        items = await SaleItem.filter({ sale_id: saleId });
        setExpandedItems((prev) => ({ ...prev, [saleId]: items }));
      }

      const contact = sale.contact_id ? contactsMap[sale.contact_id] : null;
      setShareData({ sale, saleItems: items, contact });

      await new Promise((r) => setTimeout(r, 100));

      if (!receiptRef.current) {
        toast.error("Erro ao gerar comprovante.");
        return;
      }

      const blob = await generateReceiptPdf(receiptRef.current);
      const dateStr = format(new Date(), "ddMMyyyy");
      const clientName = (contact?.nome || sale.customer_name)?.replace(/\s+/g, "-") || "venda";
      await shareImage(blob, `comprovante-${clientName}-${dateStr}.pdf`, {
        aoPerderToque: (compartilhar) => {
          toast.success("PDF pronto!", {
            action: { label: "Compartilhar", onClick: () => { compartilhar().catch(() => {}); } },
            duration: 15000,
          });
        },
      });
    } catch (err) {
      console.error("Erro ao gerar PDF:", err);
      toast.error("Erro ao gerar comprovante.");
    } finally {
      comprovanteOcupado.current = false;
      setPdfSaleId(null);
      setShareData(null);
    }
  }, [expandedItems, contactsMap]);

  // O effect que oferece o comprovante da venda recem-salva aparece ANTES daqui no
  // arquivo; a ref evita depender da ordem de declaracao (useCallback em ordem
  // circular = tela branca, gotcha ja documentado no CLAUDE.md).
  handleShareSaleRef.current = handleShareSale;

  const getContactName = (sale) => {
    if (sale.contact_id && contactsMap[sale.contact_id]) {
      return contactsMap[sale.contact_id].nome || "Sem nome";
    }
    // Venda sem cliente: título legível na lista, em vez de um traço solto (Onda 5).
    return sale.customer_name || "Sem cliente";
  };

  const getSourceBadge = (source) => {
    const config = SOURCE_CONFIG[source] || SOURCE_CONFIG.manual;
    return (
      <Badge className={`${config.className} rounded-full px-2 py-0.5 text-[11px] font-bold gap-1`}>
        <MaterialIcon icon={config.icon} size={12} />
        {config.label}
      </Badge>
    );
  };

  // Contagem e valor de cada filtro (Todas · A receber · Recebidas): período + busca INTEIROS, nunca só a
  // página visível nem o filtro ligado. Substitui o resumo que repetia os mesmos três números embaixo.
  const periodStats = useMemo(() => resumoVendas(vendasDoPeriodo), [vendasDoPeriodo]);
  const statsDoFiltro = {
    all: { n: periodStats.count, total: periodStats.total },
    pending: { n: periodStats.pendingCount, total: periodStats.pendingTotal },
    confirmed: { n: periodStats.confirmedCount, total: periodStats.confirmedTotal },
  };

  // Export config — período e filtro no nome e no título (16/12/2026, auditoria B5): o arquivo respeita a
  // busca e o "A receber", e o título dizia só "(Este mês)"; alguém mandava o PDF de 3 vendas achando que
  // era o mês. "Todas" carrega só os últimos 6 meses (Vendas.jsx) e agora diz isso.
  const exportConfig = useMemo(() => {
    const periodLabel = period === "month"
      ? formatMonthLabel(monthOffset)
      : period === "all"
        ? "últimos 6 meses"
        : (PERIOD_FILTERS.find((p) => p.value === period)?.label || "vendas");
    const soRecebido = { pending: "só a receber", confirmed: "só recebidas" }[confirmationFilter] || "";
    const busca = searchTerm.trim();
    const filtros = [periodLabel, soRecebido, busca ? `busca: ${busca}` : ""].filter(Boolean).join(", ");
    const today = format(new Date(), "yyyy-MM-dd");
    const filename = nomeArquivo("vendas", franchiseName || "franquia", periodLabel, soRecebido, today);
    const title = `Vendas — ${franchiseName || ""} (${filtros})`;
    const data = buildSalesExportRows(filteredSales, contactsMap, { includeTotalsRow: true });
    // Produtos de cada venda (16/12/2026, Suzano): a lista não carrega os itens, então eles vêm na hora
    // do download, em pedaços de 500 ids (limite de URL do PostgREST), como no Resultado.
    const prepararDados = async () => {
      const ids = filteredSales.map((s) => s.id).filter(Boolean);
      const pedacos = [];
      for (let i = 0; i < ids.length; i += 500) pedacos.push(ids.slice(i, i + 500));
      const partes = await Promise.all(pedacos.map((p) =>
        SaleItem.filter({ sale_id: p }, null, null, { columns: "sale_id, quantity, product_name", fetchAll: true })));
      return { data: buildSalesExportRows(filteredSales, contactsMap, { includeTotalsRow: true, produtosPorVenda: produtosPorVenda(partes.flat()) }) };
    };
    return { filename, title, data, prepararDados };
  }, [filteredSales, contactsMap, period, monthOffset, franchiseName, confirmationFilter, searchTerm]);

  const propsDoExport = {
    data: exportConfig.data,
    columns: SALES_EXPORT_COLUMNS,
    filename: exportConfig.filename,
    title: exportConfig.title,
    evento: "planilha_vendas",
    nomeAba: "Vendas",
    prepararDados: exportConfig.prepararDados,
  };

  // Ações da venda aberta, lista nova (S12.5): tudo com texto; Excluir fica sozinho numa
  // linha de baixo, do outro lado, longe do Editar. "Voltar para a receber" é o estorno
  // (contrato S6: desmarca o recebido, o Sobrou não muda, o evento do anúncio não volta).
  const renderAcoesV2 = (sale) => (
    <div className="space-y-2">
      {/* celular: duas fileiras cheias (Editar + Enviar comprovante, Imprimir + PDF) */}
      <div className="grid grid-cols-6 gap-2 sm:flex sm:flex-wrap">
        {temUber(sale) && (
          <div className="col-span-6 empty:hidden">
            <ChamarUber saleId={sale.id} endereco={`${sale.customer_address}|${sale.customer_neighborhood || ""}`} />
          </div>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.stopPropagation(); handleEditSale(sale); }}
          className={`${ACAO_DA_VENDA} col-span-2`}
        >
          <MaterialIcon icon="edit" size={16} />
          Editar
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.stopPropagation(); handleShareSale(sale); }}
          disabled={sharingSaleId === sale.id}
          className={`${ACAO_DA_VENDA} col-span-4`}
        >
          <MaterialIcon
            icon={sharingSaleId === sale.id ? "progress_activity" : "share"}
            size={16}
            className={sharingSaleId === sale.id ? "animate-spin" : ""}
          />
          {sharingSaleId === sale.id ? "Gerando..." : "Enviar comprovante"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.stopPropagation(); handlePrintSale(sale); }}
          disabled={printingSaleId === sale.id}
          className={`${ACAO_DA_VENDA} col-span-3`}
        >
          <MaterialIcon
            icon={printingSaleId === sale.id ? "progress_activity" : "print"}
            size={16}
            className={printingSaleId === sale.id ? "animate-spin" : ""}
          />
          {printingSaleId === sale.id ? "Imprimindo..." : "Imprimir"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.stopPropagation(); handlePdfSale(sale); }}
          disabled={pdfSaleId === sale.id}
          className={`${ACAO_DA_VENDA} col-span-3`}
        >
          <MaterialIcon
            icon={pdfSaleId === sale.id ? "progress_activity" : "download"}
            size={16}
            className={pdfSaleId === sale.id ? "animate-spin" : ""}
          />
          {pdfSaleId === sale.id ? "Gerando..." : "PDF"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {sale.payment_confirmed ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => handleToggleConfirmation(e, sale)}
            disabled={togglingIds.has(sale.id)}
            className="h-10 px-0 text-sm text-ink-2 underline underline-offset-2 hover:bg-transparent"
          >
            Voltar para a receber
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => { e.stopPropagation(); setDeletingSale(sale); }}
          className="h-10 gap-1.5 px-0 text-sm text-err hover:bg-transparent hover:text-err hover:underline"
        >
          <MaterialIcon icon="delete" size={16} />
          Excluir venda
        </Button>
      </div>
    </div>
  );

  // Linha da venda, lista nova (S12.1/S12.5): nome, "#nº · hora · pagamento · entrega",
  // "Recebido em dd/mm" ou "A receber" + "Recebi", valor e WhatsApp do cliente.
  // naCaixa: na caixa "A receber" não há título do dia acima da venda; sem o dia, sobrava só a hora (Guarulhos, 17/10/2026)
  const renderLinhaV2 = (sale, naCaixa = false) => {
    const aberta = expandedSaleId === sale.id && abertaNaCaixa === naCaixa;
    const tel = telefoneDaVenda(sale, contactsMap);
    const detalhes = [
      sale.sale_number ? `#${sale.sale_number}` : null,
      naCaixa ? (diaMes(sale.sale_date) || formatDateSafe(sale.created_at)) : null,
      horaEmBrasilia(sale.created_at),
      pagamentoDaVenda(sale).rotulo,
      sale.delivery_method === "delivery" ? "Entrega" : null,
    ].filter(Boolean).join(" · ");
    return (
      <div
        className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors active:bg-surface md:hover:bg-surface"
        onClick={() => handleToggleExpand(sale.id, naCaixa)}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink">{getContactName(sale)}</p>
          {/* sem "..." aqui: se não couber, desce para a linha de baixo (forma de pagamento e entrega se leem inteiras) */}
          <p className="text-xs text-ink-2">{detalhes}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
            <span className={sale.payment_confirmed ? "text-ok-ink" : "font-semibold text-warn-ink"}>{rotuloRecebimento(sale)}</span>
            {sale.source === "bot" && (
              <span className="rounded-full bg-brand-gold-soft px-1.5 font-semibold text-brand-gold-ink">robô</span>
            )}
          </p>
          {sale.observacoes?.trim() && !aberta && (
            <p className="mt-1 line-clamp-1 w-fit max-w-full break-words rounded-md bg-warn-soft/50 px-2 py-0.5 text-xs text-warn-ink">
              {sale.observacoes.trim()}
            </p>
          )}
        </div>
        {/* No celular o Recebi desce para baixo do valor: ao lado, cortava o nome do cliente ("Vera Lúci..."). */}
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <span className="font-bold text-ink font-mono-numbers">
            {formatCurrency(getSaleNetValue(sale))}
          </span>
          {!sale.payment_confirmed && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => handleToggleConfirmation(e, sale)}
              disabled={togglingIds.has(sale.id)}
              className="h-10 min-w-[76px] shrink-0 rounded-xl border-ok/40 bg-white px-3 text-sm font-semibold text-ok-ink shadow-none hover:bg-ok-soft hover:text-ok-ink"
            >
              {togglingIds.has(sale.id) ? (
                <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
              ) : (
                "Recebi"
              )}
            </Button>
          )}
        </div>
        {tel && (
          <a
            href={getWhatsAppLink(tel)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`WhatsApp de ${getContactName(sale)}`}
            title="Abrir o WhatsApp do cliente"
            className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok-ink transition-colors active:bg-ok/20 md:hover:bg-ok/20"
          >
            <MaterialIcon icon="chat" size={20} />
          </a>
        )}
        <MaterialIcon
          icon={aberta ? "expand_less" : "expand_more"}
          size={20}
          className="hidden shrink-0 text-ink-3 sm:inline-block"
        />
      </div>
    );
  };

  const renderSaleCard = (sale, naCaixa = false) => {
      const isExpanded = expandedSaleId === sale.id && abertaNaCaixa === naCaixa;
      const saleItemsList = expandedItems[sale.id] || [];

      const Fora = uiV2 ? "div" : Card;
      const Dentro = uiV2 ? React.Fragment : CardContent;
      return (
        <Fora
          key={sale.id}
          className={uiV2 ? "" : `bg-white rounded-2xl shadow-sm border border-ink-shadow/5 overflow-hidden border-l-[3px] ${
            sale.payment_confirmed
              ? "border-l-ok"
              : "border-l-[#f59e0b]"
          }`}
        >
          <Dentro {...(uiV2 ? {} : { className: "p-0" })}>
            {/* Main row — lista nova (S12) numa função própria; desligada = a linha de sempre */}
            {uiV2 ? renderLinhaV2(sale, naCaixa) : (
              <div
                className="flex items-center gap-3 p-4 cursor-pointer hover:bg-surface/50 transition-colors"
                onClick={() => handleToggleExpand(sale.id)}
              >
                {/* Payment icon */}
                <div className="p-2 bg-surface-line/50 rounded-xl shrink-0">
                  <MaterialIcon
                    icon={getPaymentIcon(sale.payment_method)}
                    size={20}
                    className="text-ink-2"
                  />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink truncate">
                      {getContactName(sale)}
                    </span>
                    {sale.sale_number ? (
                      <span className="font-mono text-xs text-ink-2/60 shrink-0 tabular-nums">
                        #{sale.sale_number}
                      </span>
                    ) : null}
                    {getSourceBadge(sale.source)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-2 mt-0.5">
                    <span>{formatDateSafe(sale.sale_date || sale.created_at)}{formatTimeSafe(sale.created_at) && ` às ${formatTimeSafe(sale.created_at)}`}</span>
                    <span className="text-ink-shadow/20">|</span>
                    <span className="truncate">{pagamentoDaVenda(sale).rotulo}</span>
                    {sale.delivery_method === "delivery" && (
                      <span className="flex items-center gap-0.5 text-brand/70">
                        <MaterialIcon icon="delivery_dining" size={12} />
                        Entrega
                      </span>
                    )}
                  </div>
                  {!isExpanded && sale.observacoes?.trim() && (
                    <div className="flex items-start gap-1 mt-1 w-fit max-w-full text-xs text-[#92400e] bg-[#fef3c7]/50 rounded-md px-2 py-1">
                      <MaterialIcon icon="sticky_note_2" size={13} className="shrink-0 mt-px text-[#b45309]" />
                      <span className="line-clamp-2 break-words">{sale.observacoes.trim()}</span>
                    </div>
                  )}
                </div>

                {/* Values */}
                <div className="text-right shrink-0">
                  <p className="font-bold text-ink font-mono-numbers">
                    {formatCurrency(getSaleNetValue(sale))}
                  </p>
                  {(sale.delivery_fee > 0 || sale.discount_amount > 0) && (
                    <p className="text-xs text-ink-2 font-mono-numbers">
                      {formatCurrency(sale.value)}
                      {sale.discount_amount > 0 && ` − ${formatCurrency(sale.discount_amount)} desc`}
                      {sale.delivery_fee > 0 && ` + ${formatCurrency(sale.delivery_fee)} frete`}
                    </p>
                  )}
                  {sale.discount_amount > 0 && (sale.desconto_origem || Number(sale.credito_usado) > 0) &&
                    linhasDesconto(sale).map((l) => (
                      <span key={l.rotulo} className={`mt-0.5 mr-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${sale.desconto_origem === "cupom" || l.credito ? "bg-ok-soft text-ok-ink" : "bg-surface-2 text-ink-2"}`}
                        data-desconto-origem={l.credito ? "credito" : sale.desconto_origem}>
                        {l.rotulo} −{formatCurrency(l.valor)}
                      </span>
                    ))}
                </div>

                {/* Confirmation toggle chip */}
                <button
                  onClick={(e) => handleToggleConfirmation(e, sale)}
                  disabled={togglingIds.has(sale.id)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium shrink-0 min-h-[40px] transition-colors ${
                    sale.payment_confirmed
                      ? "bg-ok/10 text-ok-ink border-ok/20"
                      : "bg-[#fef3c7]/50 text-[#92400e] border-[#f59e0b]/30 hover:bg-ok/5 hover:text-ok-ink hover:border-ok/20"
                  }`}
                  title={sale.payment_confirmed ? "Pagamento recebido" : "Marcar como recebido"}
                >
                  {togglingIds.has(sale.id) ? (
                    <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
                  ) : (
                    <MaterialIcon
                      icon={sale.payment_confirmed ? "check_circle" : "radio_button_unchecked"}
                      size={16}
                    />
                  )}
                  <span className="sr-only sm:not-sr-only">
                    {sale.payment_confirmed ? "Recebido" : "Pendente"}
                  </span>
                </button>

                {/* Expand icon */}
                <MaterialIcon
                  icon={isExpanded ? "expand_less" : "expand_more"}
                  size={20}
                  className="text-ink-2 shrink-0"
                />
              </div>
            )}

            {/* Expanded detail */}
            {isExpanded && (
              <div className="space-y-4 border-t border-surface-line bg-surface px-4 py-4 md:grid md:grid-cols-2 md:items-start md:gap-x-10 md:gap-y-4 md:space-y-0">
                {/* Computador: quem e o recado de um lado, produtos e valores do outro. Celular: um embaixo do outro. */}
                <div className="space-y-4">
                  {/* Cliente: nomes repetem na carteira (7 Adrianas, 3 Deboras...), então o que identifica QUAL
                      cliente é o telefone + endereço. O WhatsApp dele está no botão verde da linha, logo acima. */}
                  {(() => {
                    const c = clienteDaVendaAberta(sale, contactsMap);
                    if (!c.temCadastro && !c.telefone && !c.endereco) return null;
                    return (
                      <div>
                        <p className={ROTULO}>{c.entrega ? "Cliente e entrega" : "Cliente"}</p>
                        {c.telefone ? (
                          <LinhaCopiar campo="Telefone" texto={formatPhone(c.telefone)} className="font-mono-numbers text-ink" />
                        ) : (
                          <p className="py-2 text-sm text-ink-3">Sem telefone cadastrado</p>
                        )}
                        {c.endereco && <LinhaCopiar campo="Endereço" texto={c.endereco} className="text-ink-2" />}
                      </div>
                    );
                  })()}

                  {/* Observação */}
                  {sale.observacoes?.trim() && (
                    <div>
                      <p className={`${ROTULO} mb-1.5`}>Observação</p>
                      <LinhaCopiar campo="Observação" texto={sale.observacoes.trim()} className="bg-warn-soft/50 px-3 py-2 text-warn-ink" />
                    </div>
                  )}
                </div>
                <div className="space-y-4">
                  {/* Sale items */}
                  {saleItemsList.length > 0 ? (
                    <div>
                      <p className={ROTULO}>Produtos</p>
                      {/* quantidade na frente, como se separa o pedido */}
                      <ul className="mt-1.5 space-y-1.5">
                        {saleItemsList.map((si) => (
                          <li key={si.id} className="flex items-baseline gap-2 text-sm">
                            <span className="w-7 shrink-0 font-bold font-mono-numbers text-ink">{si.quantity}×</span>
                            <span className="min-w-0 flex-1 text-ink">{si.product_name}</span>
                            <span className="shrink-0 font-mono-numbers text-ink-2">
                              {formatCurrency(si.quantity * si.unit_price)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-xs text-ink-2">
                      {expandedItems[sale.id] ? "Sem detalhamento de produtos" : "Carregando produtos…"}
                    </p>
                  )}

                  {/* Pago em 2 formas (09/12/2026): quanto foi em cada uma */}
                  {pagamentoDaVenda(sale).dividido && (
                    <div className="space-y-1 border-t border-surface-line pt-3 text-sm">
                      <p className={ROTULO}>Pagamento</p>
                      {pagamentoDaVenda(sale).partes.map((p) => (
                        <div key={p.metodo} className="flex justify-between">
                          <span className="text-ink-2">{p.rotulo}</span>
                          <span className="font-mono-numbers text-ink">{formatCurrency(p.valor)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Financial breakdown */}
                  {(sale.card_fee_amount > 0 || sale.delivery_fee > 0 || sale.discount_amount > 0) && (
                    <div className="space-y-1 border-t border-surface-line pt-3 text-sm">
                      {linhasDesconto(sale).map((l) => (
                        <div key={l.rotulo} className="flex justify-between">
                          <span className="text-ink-2">{l.rotulo}</span>
                          <span className="text-err font-mono-numbers">
                            − {formatCurrency(l.valor)}
                          </span>
                        </div>
                      ))}
                      {sale.delivery_fee > 0 && (
                        <div className="flex justify-between">
                          <span className="text-ink-2">Frete cobrado</span>
                          <span className="text-ok-ink font-mono-numbers">
                            + {formatCurrency(sale.delivery_fee)}
                          </span>
                        </div>
                      )}
                      {sale.card_fee_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-ink-2">
                            {sale.payment_method_2
                              ? `Taxa (${pagamentoDaVenda(sale).partes.filter((p) => p.taxaPercent).map((p) => `${p.rotulo} ${String(p.taxaPercent).replace(".", ",")}%`).join(" + ")})`
                              : `Taxa ${sale.payment_method === "payment_link" ? "link" : "cartão"} (${sale.card_fee_percent}%)`}
                            {sale.fee_passed_to_customer && " · paga pelo cliente"}
                          </span>
                          {sale.fee_passed_to_customer ? (
                            <span className="text-ink-2 font-mono-numbers">
                              {formatCurrency(sale.card_fee_amount)}
                            </span>
                          ) : (
                            <span className="text-err font-mono-numbers">
                              - {formatCurrency(sale.card_fee_amount)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Profit margin (sai na lista nova: S12.5) */}
                  {!uiV2 && saleItemsList.length > 0 && (() => {
                    const custoTotal = saleItemsList.reduce(
                      (sum, si) => sum + (parseFloat(si.cost_price) || 0) * (si.quantity || 1),
                      0
                    );
                    const totalRecebido = getSaleNetValue(sale);
                    const taxaCartao = sale.fee_passed_to_customer ? 0 : (parseFloat(sale.card_fee_amount) || 0);
                    const lucro = totalRecebido - custoTotal - taxaCartao;
                    const margem = totalRecebido > 0 ? (lucro / totalRecebido) * 100 : 0;
                    const isPositive = lucro >= 0;

                    return custoTotal > 0 ? (
                      <div className="space-y-1 border-t border-surface-line pt-3 text-sm">
                        <div className="flex justify-between">
                          <span className="text-ink-2">Custo dos produtos</span>
                          <span className="font-mono-numbers text-ink-2">
                            {formatCurrency(custoTotal)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-ink-2">Lucro da venda</span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-bold font-mono-numbers ${
                                isPositive ? "text-ok-ink" : "text-err"
                              }`}
                            >
                              {formatCurrency(lucro)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold inline-flex items-center ${
                                !isPositive
                                  ? "bg-err/10 text-err"
                                  : margem < 25
                                  ? "bg-[#f59e0b]/10 text-[#b45309]"
                                  : "bg-ok/10 text-ok-ink"
                              }`}
                            >
                              {!isPositive ? "\u2193" : margem < 25 ? "!" : "\u2191"} {Math.abs(margem).toFixed(0)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : null;
                  })()}
                </div>

                {/* Actions — lista nova: botões com texto e Excluir longe de Editar (S12.5) */}
                {uiV2 && <div className="md:col-span-2">{renderAcoesV2(sale)}</div>}
                {!uiV2 && (
                <div className="flex flex-wrap gap-1.5 sm:gap-2 pt-1">
                  {temUber(sale) && <ChamarUber saleId={sale.id} endereco={`${sale.customer_address}|${sale.customer_neighborhood || ""}`} />}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleShareSale(sale);
                    }}
                    disabled={sharingSaleId === sale.id}
                    className="gap-1.5 h-10 min-w-[44px] text-ink-2"
                  >
                    {sharingSaleId === sale.id ? (
                      <>
                        <MaterialIcon icon="progress_activity" size={14} className="animate-spin" />
                        <span className="sr-only sm:not-sr-only">Gerando...</span>
                      </>
                    ) : (
                      <>
                        <MaterialIcon icon="share" size={14} />
                        <span className="sr-only sm:not-sr-only">Compartilhar</span>
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePrintSale(sale);
                    }}
                    disabled={printingSaleId === sale.id}
                    className="gap-1.5 h-10 min-w-[44px] text-ink-2"
                  >
                    {printingSaleId === sale.id ? (
                      <>
                        <MaterialIcon icon="progress_activity" size={14} className="animate-spin" />
                        <span className="sr-only sm:not-sr-only">Imprimindo...</span>
                      </>
                    ) : (
                      <>
                        <MaterialIcon icon="print" size={14} />
                        <span className="sr-only sm:not-sr-only">Imprimir</span>
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePdfSale(sale);
                    }}
                    disabled={pdfSaleId === sale.id}
                    className="gap-1.5 h-10 min-w-[44px] text-ink-2"
                  >
                    <MaterialIcon
                      icon={pdfSaleId === sale.id ? "progress_activity" : "download"}
                      size={14}
                      className={pdfSaleId === sale.id ? "animate-spin" : ""}
                    />
                    <span className="sr-only sm:not-sr-only">{pdfSaleId === sale.id ? "Gerando..." : "PDF"}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditSale(sale);
                    }}
                    className="gap-1.5 h-10 min-w-[44px] text-ink-2"
                  >
                    <MaterialIcon icon="edit" size={14} />
                    <span className="sr-only sm:not-sr-only">Editar</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeletingSale(sale);
                    }}
                    className="gap-1.5 h-10 min-w-[44px] text-brand border-brand/30 hover:bg-brand/5"
                  >
                    <MaterialIcon icon="delete" size={14} />
                    <span className="sr-only sm:not-sr-only">Excluir</span>
                  </Button>
                </div>
                )}
              </div>
            )}
          </Dentro>
        </Fora>
      );
  };

  return (
    <div className="space-y-4">
      {/* Barra da lista. No celular: período, busca + baixar, recebimento (a Nova Venda fica ao lado do
          título e no "+" da barra de baixo). No computador: Nova Venda, período e busca na mesma linha. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Button
          onClick={handleNewSale}
          className="hidden shrink-0 gap-1.5 rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark md:inline-flex md:h-11"
        >
          <MaterialIcon icon="add_circle" size={18} />
          Nova Venda
        </Button>

        {/* Período: os quatro cabem na largura do celular (360 px); abaixo disso, rola sem barra visível. */}
        <div role="group" aria-label="Período" className="flex h-12 items-stretch gap-0.5 overflow-x-auto rounded-xl border border-surface-line bg-white p-[3px] [scrollbar-width:none] md:h-11 md:shrink-0">
          {PERIOD_FILTERS.map((pf) => {
            const isActive = period === pf.value;
            const tom = isActive ? "bg-brand-soft font-semibold text-brand-dark" : "text-ink-2 md:hover:bg-surface";
            if (pf.value === "month") {
              const monthLabel = formatMonthLabel(monthOffset);
              const prevDisabled = monthOffset <= MONTH_OFFSET_MIN;
              const nextDisabled = monthOffset >= 0;
              return (
                <div key="month" className={`flex shrink-0 items-stretch rounded-[9px] transition-colors ${tom}`}>
                  <button
                    type="button"
                    aria-label="Mês anterior"
                    onClick={() => {
                      setPeriod("month");
                      setMonthOffset((o) => Math.max(MONTH_OFFSET_MIN, o - 1));
                    }}
                    disabled={prevDisabled}
                    className="flex w-8 items-center justify-center rounded-l-[9px] transition-opacity active:bg-black/10 disabled:cursor-not-allowed disabled:opacity-30 md:hover:bg-black/10"
                  >
                    <MaterialIcon icon="chevron_left" size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Filtrar por ${monthLabel}`}
                    aria-pressed={isActive}
                    onClick={() => setPeriod("month")}
                    className="min-w-[64px] whitespace-nowrap text-center text-xs font-semibold font-mono-numbers md:min-w-[80px] md:text-sm"
                  >
                    {monthLabel}
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo mês"
                    onClick={() => {
                      setPeriod("month");
                      setMonthOffset((o) => Math.min(0, o + 1));
                    }}
                    disabled={nextDisabled}
                    className="flex w-8 items-center justify-center rounded-r-[9px] transition-opacity active:bg-black/10 disabled:cursor-not-allowed disabled:opacity-30 md:hover:bg-black/10"
                  >
                    <MaterialIcon icon="chevron_right" size={18} />
                  </button>
                </div>
              );
            }
            return (
              <button
                key={pf.value}
                type="button"
                aria-pressed={isActive}
                aria-label={pf.label}
                onClick={() => setPeriod(pf.value)}
                className={`flex-1 whitespace-nowrap rounded-[9px] px-1 text-xs font-medium transition-colors sm:text-sm lg:flex-none lg:px-3 ${tom}`}
              >
                {pf.curto ? <><span className="md:hidden">{pf.curto}</span><span className="hidden md:inline">{pf.label}</span></> : pf.label}
              </button>
            );
          })}
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <MaterialIcon
              icon="search"
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
            />
            <Input
              type="search"
              aria-label="Buscar venda pelo nome ou telefone do cliente"
              placeholder="Buscar nome ou telefone"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="rounded-xl border-surface-line bg-white pl-9 shadow-none placeholder:text-ink-3 md:h-11"
            />
          </div>
          <div className="md:hidden">
            <ExportButtons {...propsDoExport} compacto />
          </div>
        </div>
      </div>

      {/* Recebimento: filtro e resumo na mesma peça (ECRS). Cada botão mostra quantas e quanto. */}
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Recebimento" className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-surface-line bg-white p-1 md:w-[30rem]">
          {CONFIRMATION_FILTERS.map((cf) => {
            const ativo = confirmationFilter === cf.value;
            const { n, total } = statsDoFiltro[cf.value];
            const rotulo = uiV2 ? ({ all: "Todas", pending: "A receber", confirmed: "Recebidas" }[cf.value] || cf.label) : cf.label;
            const tomDoN = cf.value === "pending" && n > 0 ? "font-bold text-warn-ink" : ativo ? "" : "text-ink-3";
            return (
              <button
                key={cf.value}
                type="button"
                aria-pressed={ativo}
                onClick={() => setConfirmationFilter(cf.value)}
                className={`min-w-0 rounded-xl px-1 py-2 text-center transition-colors ${ativo ? "bg-brand-soft text-brand-dark" : "text-ink-2 active:bg-surface md:hover:bg-surface"}`}
              >
                <span className="block whitespace-nowrap text-xs font-medium">
                  {rotulo} <span className={`font-mono-numbers ${tomDoN}`}>{n}</span>
                </span>
                <span className={`mt-0.5 block whitespace-nowrap font-mono-numbers text-[13px] font-bold sm:text-sm ${ativo ? "" : "text-ink"}`}>
                  {formatCurrency(total)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Confirm all visible button — S12.2 (28/09/2026): sai com a chave ui_v2. A venda já nasce
            recebida e a caixa "A receber" tem o "Recebi" por venda; das 4 unidades que usavam, Embu
            ("tanto faz") e Vila dos Remédios ("não faz falta") responderam. Sem a chave, fica. */}
        {!uiV2 && periodStats.pendingCount > 0 && confirmationFilter !== "confirmed" && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowConfirmAllDialog(true)}
            disabled={isConfirmingAll}
            className="gap-1.5 text-ok-ink border-ok/30 hover:bg-ok/5"
          >
            {isConfirmingAll ? (
              <>
                <MaterialIcon icon="progress_activity" size={14} className="animate-spin" />
                Confirmando...
              </>
            ) : (
              <>
                <MaterialIcon icon="done_all" size={14} />
                <span className="hidden sm:inline">Confirmar todas</span>
                <span className="sm:hidden">Todas</span>
                <span className="font-mono-numbers">({periodStats.pendingCount})</span>
              </>
            )}
          </Button>
        )}

        <div className="ml-auto hidden md:block">
          <ExportButtons {...propsDoExport} />
        </div>
      </div>

      {/* S12.1 (chave ligada): o que falta receber, com "Recebi" direto na linha */}
      {uiV2 && aReceber.length > 0 && confirmationFilter !== "pending" && (
        <div className="overflow-hidden rounded-2xl border border-brand-gold-line bg-white">
          <div className="border-b border-brand-gold-line bg-brand-gold-soft px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-plus-jakarta font-bold text-ink">
                A receber · <span className="font-mono-numbers">{aReceber.length}</span>
              </h2>
              <span className="font-bold text-ink font-mono-numbers">{formatCurrency(aReceberTotal)}</span>
            </div>
            {/* S12.6: a caixa soma TODOS os meses carregados (Vendas carrega 6 meses); os três botões acima, só o período */}
            <p className="mt-0.5 text-xs text-ink-2">
              Dos últimos 6 meses. Toque em Recebi quando o dinheiro entrar: confere o seu caixa e ensina o anúncio a achar clientes parecidos.
            </p>
          </div>
          <ul className="divide-y divide-surface-line">
            {/* Tocar abre a venda aqui mesmo: a de data futura (robô, entrega amanhã) não
                aparece na lista do mês/dia e só era alcançável por esta caixa (Bárbara, 30/09). */}
            {aReceber.slice(0, 5).map((s) => expandedSaleId === s.id && abertaNaCaixa ? (
              <li key={s.id}>{renderSaleCard(s, true)}</li>
            ) : (
              <li
                key={s.id}
                className="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors active:bg-surface md:hover:bg-surface"
                onClick={() => handleToggleExpand(s.id, true)}
              >
                <div className="flex-1 min-w-0">
                  <p className="line-clamp-2 break-words font-medium leading-snug text-ink">{getContactName(s)}</p>
                  <p className="text-xs text-ink-2">
                    {s.sale_number ? <span className="hidden sm:inline">#{s.sale_number} · </span> : null}
                    {diaMes(s.sale_date) || formatDateSafe(s.created_at)} · {pagamentoDaVenda(s).rotulo}
                  </p>
                </div>
                <span className="font-bold text-ink font-mono-numbers shrink-0">
                  {formatCurrency(getSaleNetValue(s))}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={(e) => handleToggleConfirmation(e, s)}
                  disabled={togglingIds.has(s.id)}
                  className="h-10 min-w-[76px] shrink-0 rounded-xl border-ok/40 bg-white px-3 text-sm font-semibold text-ok-ink shadow-none hover:bg-ok-soft hover:text-ok-ink"
                >
                  {togglingIds.has(s.id) ? (
                    <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
                  ) : (
                    "Recebi"
                  )}
                </Button>
              </li>
            ))}
          </ul>
          {aReceber.length > 5 && (
            <button
              type="button"
              onClick={() => { setPeriod("all"); setConfirmationFilter("pending"); setSearchTerm(""); }}
              className="min-h-11 w-full border-t border-surface-line text-sm font-semibold text-brand-dark active:bg-surface md:hover:bg-surface"
            >
              Ver as {aReceber.length} vendas a receber
            </button>
          )}
        </div>
      )}

      {/* Sales list */}
      {filteredSales.length === 0 && historicoLoading ? (
        // S8.1: estoque já chegou (o form de venda abre normal); histórico ainda vem atrás —
        // skeleton em vez do vazio, pra não parecer "sem venda nenhuma" por engano.
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : filteredSales.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
          <MaterialIcon icon="point_of_sale" size={64} className="text-ink-4 mb-4" />
          {/* Unidade com vendas em outros meses (ex.: só a caixa "A receber" mostra algo):
              o vazio é do PERÍODO, não da unidade (teste do Chamar Uber, 08/10/2026). */}
          <h3 className="text-lg font-medium text-ink mb-1 font-plus-jakarta">
            {soPeriodoVazio ? "Nenhuma venda neste período" : "Nenhuma venda registrada"}
          </h3>
          <p className="text-sm text-ink-2 max-w-sm">
            {soPeriodoVazio ? "Troque o período acima ou lance uma nova venda." : "Comece lançando sua primeira venda!"}
          </p>
          <Button
            onClick={handleNewSale}
            className="mt-4 bg-brand hover:bg-brand-dark text-white gap-1.5"
          >
            <MaterialIcon icon="add_circle" size={18} />
            Nova Venda
          </Button>
        </div>
      ) : (
        uiV2 ? (
          <div className="space-y-4">
            {gruposNaTela.map((g) => (
              <section key={g.dia || "sem-data"}>
                <h3 className="flex items-baseline justify-between gap-3 px-1 pb-2 text-sm text-ink-2">
                  <span>
                    <span className="font-bold text-ink">{g.rotulo}</span> · <span className="font-mono-numbers">{g.quantidade}</span> venda{g.quantidade !== 1 ? "s" : ""}
                  </span>
                  <span className="font-semibold font-mono-numbers">{formatCurrency(g.total)}</span>
                </h3>
                <div className={`${LISTA} divide-y divide-surface-line`}>{g.vendas.map((s) => renderSaleCard(s))}</div>
              </section>
            ))}
            {filteredSales.length > vendasNaTela && (
              <div className="flex flex-col items-center gap-2 pt-1">
                <p className="text-xs text-ink-2">
                  Mostrando <span className="font-mono-numbers">{vendasNaTela}</span> de{" "}
                  <span className="font-mono-numbers">{filteredSales.length}</span> vendas
                </p>
                <Button
                  variant="outline"
                  onClick={() => setVisiveis((v) => v + PAGINA_VENDAS)}
                  className="h-11 px-5"
                >
                  Ver mais {Math.min(PAGINA_VENDAS, filteredSales.length - vendasNaTela)}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSales.map((s) => renderSaleCard(s))}
          </div>
        )
      )}

      {/* Sale Form Dialog */}
      <Dialog open={showFormDialog} onOpenChange={(open) => {
        if (open) setShowFormDialog(true);
        else requestCloseForm();
      }}>
        <DialogContent
          onInteractOutside={(e) => {
            // Venda NOVA fecha ao tocar no fundo escurecido (29/11/2026: 15 toques sem resposta em
            // 3 unidades novas): ela já fica no rascunho e volta ao abrir de novo. Fecha pelo mesmo
            // caminho do X (requestCloseForm). Na edição (sem rascunho) e em qualquer outro alvo
            // fora da janela (aviso, lista aberta), continua não fechando.
            // O fundo é o irmão logo antes do conteúdo (DialogOverlay do shadcn): só ele fecha.
            const ehFundo = e.target === vendaDialogRef.current?.previousElementSibling;
            if (editingSale || !ehFundo) e.preventDefault();
          }}
          ref={vendaDialogRef}
          className="sm:max-w-2xl w-[95vw] max-h-[85dvh] overflow-y-auto overscroll-contain"
        >
          <DialogHeader>
            <DialogTitle className="font-plus-jakarta">
              {editingSale ? "Editar Venda" : "Nova Venda"}
            </DialogTitle>
          </DialogHeader>
          <SaleForm
            sale={editingSale}
            franchiseId={franchiseId}
            contacts={contacts}
            inventoryItems={inventoryItems}
            currentUser={currentUser}
            onSave={handleFormSave}
            onCancel={requestCloseForm}
            onDirtyChange={(sujo) => { formDirtyRef.current = sujo; }}
            onEnviandoChange={(enviando) => { formEnviandoRef.current = enviando; }}
            initialContactId={!editingSale ? savedContactId : null}
            initialPhone={!editingSale ? savedPhone : null}
          />
        </DialogContent>
      </Dialog>

      {/* S12.4: fechar a edição com mudança sem salvar */}
      <AlertDialog open={confirmDescartar} onOpenChange={setConfirmDescartar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-plus-jakarta">Descartar as mudanças?</AlertDialogTitle>
            <AlertDialogDescription className="text-ink-2">
              Você mudou esta venda e ainda não salvou. Se sair agora, a venda fica como estava.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction onClick={closeForm} className="bg-brand hover:bg-brand-dark text-white">
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Off-screen receipt for image generation */}
      {shareData && (
        <div style={{ position: "fixed", left: -9999, top: -9999, zIndex: -1 }}>
          <SaleReceipt
            ref={receiptRef}
            sale={shareData.sale}
            saleItems={shareData.saleItems}
            contact={shareData.contact}
            franchiseName={franchiseName}
            unitWhatsApp={unitWhatsApp}
            unitInstagram={unitInstagram}
          />
        </div>
      )}

      {/* Confirm all dialog */}
      <Dialog open={showConfirmAllDialog} onOpenChange={setShowConfirmAllDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-plus-jakarta">Confirmar recebimento?</DialogTitle>
            <DialogDescription className="text-ink-2">
              Marcar{" "}
              <strong>{periodStats.pendingCount} venda{periodStats.pendingCount !== 1 ? "s" : ""}</strong>{" "}
              como recebida{periodStats.pendingCount !== 1 ? "s" : ""}?
              <br />
              <span className="font-mono-numbers">
                Total: <strong>{formatCurrency(periodStats.pendingTotal)}</strong>
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowConfirmAllDialog(false)}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmAllVisible}
              className="bg-ok hover:bg-[#15803d] text-white gap-1.5"
            >
              <MaterialIcon icon="done_all" size={16} />
              Confirmar todas
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog open={!!deletingSale} onOpenChange={() => setDeletingSale(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-plus-jakarta">Excluir venda?</DialogTitle>
            <DialogDescription className="text-ink-2">
              Esta ação não pode ser desfeita. A venda de{" "}
              <strong>{formatCurrency(deletingSale?.value)}</strong> será removida
              permanentemente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDeletingSale(null)}
              disabled={isDeleting}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-brand hover:bg-brand-dark text-white"
            >
              {isDeleting ? (
                <>
                  <MaterialIcon icon="progress_activity" size={16} className="animate-spin mr-1" />
                  Excluindo...
                </>
              ) : (
                "Excluir"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CAPI warning before deleting a sale already reported to Meta Ads */}
      <AlertDialog open={showCapiDeleteWarning} onOpenChange={setShowCapiDeleteWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-plus-jakarta">Atenção</AlertDialogTitle>
            <AlertDialogDescription className="text-ink-2">
              Essa venda já foi contada no seu anúncio do Facebook. Excluir agora pode
              bagunçar o relatório do anúncio. Excluir mesmo assim?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={performDeleteSale}
              disabled={isDeleting}
              className="bg-brand hover:bg-brand-dark text-white"
            >
              {isDeleting ? "Excluindo..." : "Excluir mesmo assim"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
