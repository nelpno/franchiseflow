// Aba "Encomendas" dentro de Vendas (17/11/2026, pedido do Renato/Ribeirão).
// Registra a encomenda com data de entrega; NÃO mexe em estoque nem faturamento. No dia, "Já entreguei"
// abre o formulário de venda normal já preenchido; só aí o estoque baixa (trigger de sale_items).
// Só marcar entregue é o link "Já lancei esta venda por fora" (14/12/2026: 7 de 24 entregues ficavam sem
// venda). Entregue sem venda ganha "Lançar venda". 24/12/2026: saiu o botão "Virou venda" (fazia o mesmo).
// Regras puras: lib/encomendas.js · SQL: supabase/2026-11-17-encomendas.sql
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Encomenda } from "@/entities/all";
import { useEncomendas } from "@/hooks/useEncomendas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter,
  AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { LISTA } from "@/components/shared/adminUi";
import SaleForm from "./SaleForm";
import { formatDateOnly } from "@/lib/dateOnly";
import { formatPhone, getWhatsAppLink, normalizePhone } from "@/lib/whatsappUtils";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import {
  ROTULO_STATUS, STATUS_ATIVOS, abertasParaPedido, ativasOrdenadas, diasAte, itensValidos,
  precisaLancarVenda, prefillDaVenda, rotuloPrazo, somaPorProduto, totalUnidades, validarEncomenda,
} from "@/lib/encomendas";
import { toast } from "sonner";
import { format } from "date-fns";

const FILTROS = [
  { value: "ativas", label: "A entregar" },
  { value: "entregue", label: "Entregues" },
  { value: "cancelada", label: "Canceladas" },
];

const ITEM_VAZIO = { inventory_item_id: "", nome: "", qtd: "" };
const hojeStr = () => format(new Date(), "yyyy-MM-dd");
const primeiraMaiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TabEncomendas({
  franchiseId,
  currentUser,
  contacts = [],
  inventoryItems = [],
  onRefreshSales,
  pedirNova = 0, // o botão ao lado do título (celular) soma 1 a cada toque
}) {
  const { encomendas, isLoading, isError, refetch, invalidar } = useEncomendas(franchiseId, { escopo: "historico" });
  const [filtro, setFiltro] = useState("ativas");
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [vendaDe, setVendaDe] = useState(null); // encomenda que virou venda (formulário de venda aberto)
  const [cancelando, setCancelando] = useState(null);
  const [entregando, setEntregando] = useState(null); // só marcar entregue (venda já lançada por fora)
  const [entregandoEmCurso, setEntregandoEmCurso] = useState(false);
  const [cancelandoEmCurso, setCancelandoEmCurso] = useState(false);
  const [resumoAberto, setResumoAberto] = useState(true);
  const vendaEnviandoRef = useRef(false);
  const vendaKeyRef = useRef(0);
  const formKeyRef = useRef(0);
  const prefillVenda = useMemo(() => (vendaDe ? prefillDaVenda(vendaDe) : null), [vendaDe]);

  const ativas = useMemo(() => ativasOrdenadas(encomendas), [encomendas]);
  const semVenda = useMemo(() => encomendas.filter(precisaLancarVenda).length, [encomendas]);
  const abertas = useMemo(() => abertasParaPedido(encomendas), [encomendas]);
  const resumo = useMemo(() => somaPorProduto(abertas), [abertas]);
  const totalResumo = resumo.reduce((n, r) => n + r.qtd, 0);
  const visiveis = useMemo(() => {
    if (filtro === "ativas") return ativas;
    return encomendas
      .filter((e) => e.status === filtro)
      .sort((a, b) => String(b.entregar_em).localeCompare(String(a.entregar_em)));
  }, [encomendas, ativas, filtro]);

  const abrirNova = () => { formKeyRef.current += 1; setEditando(null); setFormAberto(true); };
  useEffect(() => { if (pedirNova) abrirNova(); }, [pedirNova]);
  const abrirEdicao = (enc) => { formKeyRef.current += 1; setEditando(enc); setFormAberto(true); };
  const abrirVenda = (enc) => { vendaKeyRef.current += 1; setVendaDe(enc); };

  const fecharVenda = () => {
    if (vendaEnviandoRef.current) {
      toast.info("Aguarde: a venda está sendo salva.");
      return false;
    }
    setVendaDe(null);
    return true;
  };

  // "Já lancei esta venda por fora": sai da venda e só marca entregue (com confirmação).
  const soMarcarEntregue = () => {
    const enc = vendaDe;
    if (enc && fecharVenda()) setEntregando(enc);
  };

  // Marca como entregue (e guarda o sale_id da venda, quando há). Uma nova tentativa automática: a venda
  // já está gravada, e encomenda sem sale_id nem status voltaria a oferecer a venda (em dobro).
  const marcarEntregue = async (enc, saleId) => {
    // Já entregue ("Lançar venda"): só liga a venda; o dia em que foi entregue fica.
    const patch = enc.status === "entregue"
      ? { sale_id: saleId || null }
      : { status: "entregue", entregue_em: new Date().toISOString(), ...(saleId ? { sale_id: saleId } : {}) };
    try {
      return await Encomenda.update(enc.id, patch);
    } catch (primeiroErro) {
      console.warn("Marcar entregue falhou, tentando de novo:", primeiroErro?.message);
      return Encomenda.update(enc.id, patch);
    }
  };

  const aoSalvarVenda = async (saleId) => {
    const enc = vendaDe;
    vendaEnviandoRef.current = false;
    setVendaDe(null);
    try {
      await marcarEntregue(enc, saleId);
      toast.success("Encomenda entregue e lançada como venda.");
    } catch (err) {
      console.error("Erro ao marcar encomenda como entregue:", err);
      // Última chance: grava só o vínculo com a venda ("Já entreguei" passa a só mudar o status) e deixa o botão de tentar de novo.
      Encomenda.update(enc.id, { sale_id: saleId || null }).catch(() => {});
      toast.error("A venda foi registrada, mas não consegui marcar a encomenda como entregue.", {
        duration: 15000,
        action: {
          label: "Tentar de novo",
          onClick: () => {
            marcarEntregue(enc, saleId)
              .then(() => { toast.success("Encomenda entregue."); invalidar(); })
              .catch(() => toast.error("Ainda não deu. Use o botão Já entreguei na encomenda."));
          },
        },
      });
    }
    invalidar();
    onRefreshSales?.();
  };

  const confirmarEntregue = async () => {
    if (!entregando || entregandoEmCurso) return;
    setEntregandoEmCurso(true);
    try {
      await marcarEntregue(entregando, null);
      toast.success("Encomenda marcada como entregue.");
      setEntregando(null);
      invalidar();
    } catch (err) {
      console.error("Erro ao marcar encomenda como entregue:", err);
      toast.error(safeErrorMessage(err, "Não foi possível marcar como entregue."));
    } finally {
      setEntregandoEmCurso(false);
    }
  };

  const confirmarCancelar = async () => {
    if (!cancelando || cancelandoEmCurso) return;
    setCancelandoEmCurso(true);
    try {
      await Encomenda.update(cancelando.id, { status: "cancelada" });
      toast.success("Encomenda cancelada.");
      setCancelando(null);
      invalidar();
    } catch (err) {
      console.error("Erro ao cancelar encomenda:", err);
      toast.error(safeErrorMessage(err, "Não foi possível cancelar a encomenda."));
    } finally {
      setCancelandoEmCurso(false);
    }
  };

  // Uma encomenda. Tocar em qualquer lugar dela (nome, produto, observação) abre para editar: em 21 dias
  // foram 60 toques sem resposta aqui, quase todos no nome do produto, que vinha cortado (24/12/2026).
  const renderEncomenda = (enc) => {
    const ativa = STATUS_ATIVOS.includes(enc.status);
    const tel = enc.telefone || null;
    return (
      <article key={enc.id} className="px-4 py-3">
        <div className="flex items-start gap-3">
          <div
            className={`min-w-0 flex-1 space-y-1.5 ${ativa ? "cursor-pointer" : ""}`}
            onClick={ativa ? () => abrirEdicao(enc) : undefined}
          >
            <div>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="min-w-0 break-words font-medium leading-snug text-ink">{enc.cliente_nome}</span>
                {enc.status === "pedida" && (
                  <span className="rounded-full bg-brand-gold-soft px-2 py-0.5 text-xs font-semibold text-brand-gold-ink">{ROTULO_STATUS.pedida}</span>
                )}
              </p>
              {tel && <p className="font-mono-numbers text-xs text-ink-2">{formatPhone(tel)}</p>}
            </div>
            <ul className="space-y-0.5 text-sm text-ink">
              {itensValidos(enc.itens).map((it, i) => (
                <li key={`${it.inventory_item_id || it.nome}-${i}`} className="flex gap-2">
                  <span className="min-w-6 shrink-0 font-mono-numbers font-bold">{it.qtd}×</span>
                  <span className="min-w-0 break-words">{it.nome || "Produto"}</span>
                </li>
              ))}
            </ul>
            {enc.obs?.trim() && (
              <p className="w-fit max-w-full whitespace-pre-wrap break-words rounded-md bg-warn-soft/50 px-2 py-1 text-xs text-warn-ink">
                {enc.obs.trim()}
              </p>
            )}
          </div>
          {tel && (
            <a
              href={getWhatsAppLink(tel)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp de ${enc.cliente_nome}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok-ink transition-colors active:bg-ok/20 md:hover:bg-ok/20"
            >
              <MaterialIcon icon="chat" size={20} />
            </a>
          )}
        </div>

        {ativa && (
          <div className="mt-3 flex items-center gap-2">
            {/* "Já entreguei" e "Virou venda" abriam a mesma tela: ficou um botão só (24/12/2026) */}
            <Button
              variant="outline"
              onClick={() => (enc.sale_id ? setEntregando(enc) : abrirVenda(enc))}
              className="h-11 flex-1 gap-1.5 rounded-xl border-brand/30 bg-white font-semibold text-brand-dark shadow-none hover:bg-brand-soft hover:text-brand-dark md:flex-none md:px-5"
            >
              <MaterialIcon icon="check_circle" size={18} />
              Já entreguei
            </Button>
            <Button variant="outline" onClick={() => abrirEdicao(enc)} className="h-11 gap-1.5 rounded-xl border-surface-line bg-white px-3.5 text-ink-2 shadow-none">
              <MaterialIcon icon="edit" size={16} />
              Editar
            </Button>
            <Button
              variant="outline"
              onClick={() => setCancelando(enc)}
              aria-label={`Cancelar a encomenda de ${enc.cliente_nome}`}
              className="h-11 w-11 rounded-xl border-surface-line bg-white px-0 text-ink-2 shadow-none md:ml-auto"
            >
              <MaterialIcon icon="delete" size={18} />
            </Button>
          </div>
        )}
        {ativa && enc.sale_id && (
          <p className="mt-2 flex items-center gap-1 text-xs text-ok-ink">
            <MaterialIcon icon="check_circle" size={16} />
            Venda já registrada
          </p>
        )}

        {precisaLancarVenda(enc) && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-warn-ink">
              <MaterialIcon icon="error" size={18} />
              Venda não lançada
            </span>
            <Button
              variant="outline"
              onClick={() => abrirVenda(enc)}
              className="h-11 gap-1.5 rounded-xl border-brand/30 bg-white font-semibold text-brand-dark shadow-none hover:bg-brand-soft hover:text-brand-dark"
            >
              <MaterialIcon icon="point_of_sale" size={18} />
              Lançar venda
            </Button>
          </div>
        )}
      </article>
    );
  };

  const hoje = hojeStr();
  // Um bloco por dia de entrega, como a lista de vendas: o que separar hoje fica junto, com o total de unidades.
  const porDia = useMemo(() => {
    const dias = new Map();
    for (const enc of visiveis) dias.set(enc.entregar_em, [...(dias.get(enc.entregar_em) || []), enc]);
    return [...dias.entries()];
  }, [visiveis]);
  const contagem = { ativas: ativas.length, entregue: semVenda, cancelada: 0 };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {/* No celular a ação fica ao lado do título da tela (pages/Vendas) */}
        <Button
          onClick={abrirNova}
          className="hidden shrink-0 gap-1.5 rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark md:inline-flex md:h-11"
        >
          <MaterialIcon icon="add_circle" size={18} />
          Nova encomenda
        </Button>
        <div role="group" aria-label="Situação" className="grid h-12 grid-cols-3 gap-0.5 rounded-xl border border-surface-line bg-white p-[3px] md:h-11 md:w-[26rem]">
          {FILTROS.map((f) => {
            const ativo = filtro === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltro(f.value)}
                className={`min-w-0 whitespace-nowrap rounded-[9px] px-1 text-sm transition-colors ${
                  ativo ? "bg-brand-soft font-semibold text-brand-dark" : "font-medium text-ink-2 active:bg-surface md:hover:bg-surface"
                }`}
              >
                {f.label}
                {contagem[f.value] > 0 && (
                  <span
                    title={f.value === "entregue" ? "Entregues sem venda lançada" : undefined}
                    className="ml-1.5 inline-block min-w-5 rounded-full bg-warn-soft px-1.5 py-0.5 font-mono-numbers text-xs font-bold leading-4 text-warn-ink"
                  >
                    {contagem[f.value]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-ink-2 md:ml-auto md:max-w-xs md:text-right">
          Só baixa o estoque e entra no faturamento quando você toca em <strong className="font-semibold">Já entreguei</strong>.
        </p>
      </div>

      {/* Resumo para montar o pedido à fábrica */}
      {filtro === "ativas" && resumo.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-brand-gold-line bg-white">
          <button
            type="button"
            onClick={() => setResumoAberto((v) => !v)}
            className="flex min-h-12 w-full items-center justify-between gap-3 bg-brand-gold-soft px-4 py-2.5 text-left"
            aria-expanded={resumoAberto}
          >
            <span className="font-plus-jakarta font-bold text-ink">
              Pedir à fábrica · <span className="font-mono-numbers">{totalResumo}</span> unidade{totalResumo !== 1 ? "s" : ""}
            </span>
            <MaterialIcon icon={resumoAberto ? "expand_less" : "expand_more"} size={20} className="shrink-0 text-brand-gold-ink" />
          </button>
          {resumoAberto && (
            <div className="space-y-2 border-t border-brand-gold-line px-4 py-3">
              <ul className="space-y-1">
                {resumo.map((r) => (
                  <li key={r.inventory_item_id || r.nome} className="flex gap-2 text-sm text-ink">
                    <span className="min-w-6 shrink-0 font-mono-numbers font-bold">{r.qtd}×</span>
                    <span className="min-w-0 break-words">{r.nome}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-2">
                Soma de {abertas.length === 1 ? "1 encomenda ainda não pedida" : `${abertas.length} encomendas ainda não pedidas`}. Na{" "}
                <Link to="/Gestao?tab=reposicao" className="font-semibold text-brand-dark underline underline-offset-2">Reposição</Link>{" "}
                um toque soma isso ao seu pedido.
              </p>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
          <MaterialIcon icon="cloud_off" size={40} className="text-ink-3" />
          <p className="text-sm text-ink-2">Não consegui carregar as encomendas.</p>
          <Button variant="outline" onClick={() => refetch()}>
            <MaterialIcon icon="refresh" size={16} className="mr-2" />
            Tentar de novo
          </Button>
        </div>
      ) : visiveis.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
          <MaterialIcon icon="event_available" size={64} className="text-ink-4 mb-4" />
          <h3 className="text-lg font-medium text-ink mb-1 font-plus-jakarta">
            {filtro === "ativas" ? "Nenhuma encomenda para entregar" : filtro === "entregue" ? "Nenhuma encomenda entregue ainda" : "Nenhuma encomenda cancelada"}
          </h3>
          {filtro === "ativas" && (
            <>
              <p className="text-sm text-ink-2 max-w-sm">
                Cliente pediu para uma data combinada? Registre aqui e o app lembra você na hora de pedir à fábrica.
              </p>
              <Button onClick={abrirNova} className="mt-4 h-11 gap-1.5 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark">
                <MaterialIcon icon="add_circle" size={18} />
                Nova encomenda
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {porDia.map(([dia, encs]) => {
            const dias = diasAte(dia, hoje);
            const prazo = filtro === "ativas" ? rotuloPrazo(dias) : "";
            const atrasada = filtro === "ativas" && dias !== null && dias < 0;
            const unidades = encs.reduce((n, e) => n + totalUnidades(e), 0);
            return (
              <section key={dia || "sem-data"}>
                <h3 className="flex items-baseline justify-between gap-3 px-1 pb-2 text-sm text-ink-2">
                  <span>
                    <span className={`font-bold ${atrasada ? "text-err" : "text-ink"}`}>{prazo ? primeiraMaiuscula(prazo) : primeiraMaiuscula(formatDateOnly(dia, "EEEE, dd/MM"))}</span>
                    {prazo ? ` · ${formatDateOnly(dia, "EEEE, dd/MM")}` : ""}
                  </span>
                  <span className="shrink-0"><span className="font-mono-numbers font-semibold">{unidades}</span> unidade{unidades !== 1 ? "s" : ""}</span>
                </h3>
                <div className={`${LISTA} divide-y divide-surface-line`}>{encs.map((enc) => renderEncomenda(enc))}</div>
              </section>
            );
          })}
        </div>
      )}

      {/* Montado só enquanto aberto: cada abertura começa do zero (ou da encomenda editada) */}
      {formAberto && (
        <FormEncomenda
          key={formKeyRef.current}
          onFechar={() => setFormAberto(false)}
          encomenda={editando}
          franchiseId={franchiseId}
          currentUser={currentUser}
          contacts={contacts}
          inventoryItems={inventoryItems}
          onSalvou={() => { setFormAberto(false); invalidar(); }}
        />
      )}

      {/* "Já entreguei": o formulário de venda de sempre, pré-preenchido */}
      <Dialog open={!!vendaDe} onOpenChange={(open) => { if (!open) fecharVenda(); }}>
        <DialogContent onInteractOutside={(e) => e.preventDefault()} className="sm:max-w-2xl w-[95vw] max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="font-plus-jakarta">Lançar a venda</DialogTitle>
            <DialogDescription className="text-ink-2">
              {vendaDe?.status === "entregue"
                ? "Confira os produtos, o pagamento e a data da venda. Ao registrar, o estoque baixa."
                : "Confira os produtos e o pagamento. Ao registrar, o estoque baixa e a encomenda fica como entregue."}
            </DialogDescription>
            {vendaDe && STATUS_ATIVOS.includes(vendaDe.status) && (
              <button
                type="button"
                onClick={soMarcarEntregue}
                className="w-fit text-left text-xs font-semibold text-brand-dark underline underline-offset-2 min-h-[32px]"
              >
                Já lancei esta venda por fora
              </button>
            )}
          </DialogHeader>
          {vendaDe && (
            <SaleForm
              key={vendaKeyRef.current}
              sale={null}
              franchiseId={franchiseId}
              contacts={contacts}
              inventoryItems={inventoryItems}
              currentUser={currentUser}
              onSave={aoSalvarVenda}
              onCancel={fecharVenda}
              onEnviandoChange={(enviando) => { vendaEnviandoRef.current = enviando; }}
              initialContactId={vendaDe.contact_id || null}
              initialPhone={vendaDe.contact_id ? null : vendaDe.telefone || null}
              prefill={prefillVenda}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!entregando} onOpenChange={(open) => { if (!open && !entregandoEmCurso) setEntregando(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-plus-jakarta">Marcar como entregue?</AlertDialogTitle>
            <AlertDialogDescription className="text-ink-2">
              {entregando?.sale_id
                ? "A venda desta encomenda já está registrada. Só o status muda para entregue."
                : "Isto NÃO cria venda: não baixa o estoque nem entra no faturamento. Use só se você já lançou esta venda em Nova venda."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={entregandoEmCurso}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmarEntregue(); }}
              disabled={entregandoEmCurso}
              className="bg-brand hover:bg-brand-dark text-white"
            >
              {entregandoEmCurso ? "Salvando..." : "Marcar como entregue"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!cancelando} onOpenChange={(open) => { if (!open && !cancelandoEmCurso) setCancelando(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-plus-jakarta">Cancelar esta encomenda?</AlertDialogTitle>
            <AlertDialogDescription className="text-ink-2">
              {cancelando ? `A encomenda de ${cancelando.cliente_nome} para ${formatDateOnly(cancelando.entregar_em)} sai da lista de entrega. ` : ""}
              Se ela já foi somada a um pedido à fábrica, o pedido não muda.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelandoEmCurso}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmarCancelar(); }}
              disabled={cancelandoEmCurso}
              className="bg-brand hover:bg-brand-dark text-white"
            >
              {cancelandoEmCurso ? "Cancelando..." : "Cancelar encomenda"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Formulário (nova / editar)
// ---------------------------------------------------------------------------
function FormEncomenda({ onFechar, encomenda, franchiseId, currentUser, contacts, inventoryItems, onSalvou }) {
  const editando = !!encomenda;
  const [nome, setNome] = useState(encomenda?.cliente_nome || "");
  const [telefone, setTelefone] = useState(encomenda?.telefone ? formatPhone(encomenda.telefone) : "");
  const [contactId, setContactId] = useState(encomenda?.contact_id || null);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [entregarEm, setEntregarEm] = useState(encomenda?.entregar_em || "");
  const [obs, setObs] = useState(encomenda?.obs || "");
  const [itens, setItens] = useState(() => {
    const v = itensValidos(encomenda?.itens);
    return v.length ? v.map((i) => ({ ...i, qtd: String(i.qtd) })) : [{ ...ITEM_VAZIO }];
  });
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);

  const produtos = useMemo(
    () => [...inventoryItems].sort((a, b) => String(a.product_name).localeCompare(String(b.product_name), "pt-BR")),
    [inventoryItems]
  );

  const sugestoes = useMemo(() => {
    const q = nome.trim().toLowerCase();
    const qDig = q.replace(/\D/g, "");
    if (contactId || q.length < 2) return [];
    return contacts
      .filter((c) => (c.nome || "").toLowerCase().includes(q) || (qDig.length >= 4 && (c.telefone || "").includes(qDig)))
      .slice(0, 6);
  }, [contacts, nome, contactId]);

  const escolherContato = (c) => {
    setContactId(c.id);
    setNome(c.nome || formatPhone(c.telefone));
    setTelefone(c.telefone ? formatPhone(c.telefone) : "");
    setBuscaAberta(false);
  };

  const mudarItem = (i, campo, valor) =>
    setItens((prev) => prev.map((it, idx) => {
      if (idx !== i) return it;
      if (campo === "produto") {
        const p = produtos.find((x) => x.id === valor);
        return { ...it, inventory_item_id: valor, nome: p?.product_name || "" };
      }
      return { ...it, [campo]: valor };
    }));

  const salvar = async () => {
    if (salvandoRef.current) return;
    // Produto escolhido com quantidade vazia, zero ou fracionada: avisa em vez de a linha sumir calada.
    const ruim = itens.find((it) => it.inventory_item_id && (!/^\d+$/.test(String(it.qtd).trim()) || parseInt(it.qtd, 10) <= 0));
    if (ruim) {
      toast.error(`Informe a quantidade de ${ruim.nome || "cada produto"} (número inteiro maior que zero) ou remova a linha.`);
      return;
    }
    const dados = {
      cliente_nome: nome,
      entregar_em: entregarEm,
      itens: itens.filter((it) => it.inventory_item_id).map((it) => ({ inventory_item_id: it.inventory_item_id, nome: it.nome, qtd: it.qtd })),
    };
    // Edição que não mexeu na data não é barrada por "data passada" (encomenda atrasada ainda precisa de ajuste).
    const mudouData = !editando || entregarEm !== encomenda.entregar_em;
    const erro = validarEncomenda(dados, mudouData ? hojeStr() : null);
    if (erro) { toast.error(erro); return; }
    if (itens.some((it) => !it.inventory_item_id && (parseInt(it.qtd, 10) || 0) > 0)) {
      toast.error("Escolha o produto em todas as linhas com quantidade.");
      return;
    }

    const tel = normalizePhone(telefone) || null;
    // Telefone igual ao de um cliente cadastrado: liga a encomenda a ele (a venda já vem com o cliente).
    let contato = contactId;
    if (!contato && tel) {
      const achado = contacts.find((c) => normalizePhone(c.telefone) === tel);
      if (achado) contato = achado.id;
    }
    const payload = {
      contact_id: contato || null,
      cliente_nome: nome.trim(),
      telefone: tel,
      entregar_em: entregarEm,
      itens: itensValidos(dados.itens),
      obs: obs.trim() || null,
    };

    salvandoRef.current = true;
    setSalvando(true);
    try {
      if (editando) {
        await Encomenda.update(encomenda.id, payload);
        toast.success("Encomenda atualizada.");
      } else {
        await Encomenda.create({ ...payload, franchise_id: franchiseId, status: "aberta", created_by: currentUser?.id || null });
        toast.success("Encomenda registrada.");
      }
      onSalvou();
    } catch (err) {
      console.error("Erro ao salvar encomenda:", err);
      toast.error(safeErrorMessage(err, "Não foi possível salvar a encomenda. Tente de novo."));
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !salvandoRef.current) onFechar(); }}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()} className="sm:max-w-lg w-[95vw] max-h-[85dvh] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta">{editando ? "Editar encomenda" : "Nova encomenda"}</DialogTitle>
          <DialogDescription className="text-ink-2">
            Não baixa o estoque nem entra no faturamento até virar venda.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {encomenda?.status === "pedida" && (
            <p role="status" className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-ink">
              <MaterialIcon icon="local_shipping" size={18} className="mt-0.5 shrink-0 text-brand-gold-ink" />
              <span>Já foi pedida à fábrica: mudar aqui não muda o pedido.</span>
            </p>
          )}
          <div className="space-y-1.5 relative">
            <Label htmlFor="enc-cliente">Cliente</Label>
            <Input
              id="enc-cliente"
              value={nome}
              onChange={(e) => { setNome(e.target.value); setContactId(null); setBuscaAberta(true); }}
              onFocus={() => setBuscaAberta(true)}
              placeholder="Nome ou telefone do cliente"
              maxLength={120}
              autoComplete="off"
              className="bg-white"
            />
            {buscaAberta && sugestoes.length > 0 && (
              <ul className="absolute z-20 left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border border-surface-line bg-white shadow-lg">
                {sugestoes.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => escolherContato(c)}
                      className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-surface min-h-[44px]"
                    >
                      <span className="text-sm font-medium text-ink">{c.nome || "Sem nome"}</span>
                      <span className="text-xs text-ink-2">{c.telefone ? formatPhone(c.telefone) : "sem telefone"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {contactId && <p className="text-xs text-ok-ink">Cliente da sua lista.</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="enc-tel">Telefone</Label>
              <Input id="enc-tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="DDD + número" inputMode="tel" className="bg-white" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="enc-data">Entregar em</Label>
              <Input id="enc-data" type="date" value={entregarEm} min={editando && encomenda.entregar_em < hojeStr() ? undefined : hojeStr()} onChange={(e) => setEntregarEm(e.target.value)} className="bg-white" />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Produtos</Label>
            {itens.map((it, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Select value={it.inventory_item_id || ""} onValueChange={(v) => mudarItem(i, "produto", v)}>
                    <SelectTrigger aria-label={`Produto ${i + 1}`} className="bg-white h-11">
                      <SelectValue placeholder="Escolha o produto" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {produtos.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.product_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={it.qtd}
                  onChange={(e) => mudarItem(i, "qtd", e.target.value)}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Quantidade do produto ${i + 1}`}
                  placeholder="Qtd"
                  className="bg-white w-20 text-center shrink-0"
                />
                <button
                  type="button"
                  onClick={() => setItens((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : [{ ...ITEM_VAZIO }]))}
                  aria-label={`Remover produto ${i + 1}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface"
                >
                  <MaterialIcon icon="close" size={20} />
                </button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setItens((prev) => [...prev, { ...ITEM_VAZIO }])} className="gap-1.5 h-10 text-ink-2">
              <MaterialIcon icon="add" size={16} />
              Outro produto
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="enc-obs">Observação (opcional)</Label>
            <Textarea id="enc-obs" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} placeholder="Ex.: entregar à tarde, sem alho" className="bg-white" />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>Voltar</Button>
          <Button type="button" onClick={salvar} disabled={salvando} className="bg-brand hover:bg-brand-dark text-white">
            {salvando ? "Salvando..." : editando ? "Salvar" : "Registrar encomenda"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
