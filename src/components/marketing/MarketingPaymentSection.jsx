import React, { useState, useEffect, useCallback, useRef } from "react";
import { MarketingPayment } from "@/entities/all";
import ComprovanteLink from "@/components/marketing/ComprovanteLink";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { format, addMonths, parseISO } from "date-fns";
import { getMarketingTargetMonth } from "@/lib/franchiseUtils";
import HelpTip from "@/components/shared/HelpTip";
import { ptBR } from "date-fns/locale";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { toast } from "sonner";
import { formatBRL, formatBRLInteger } from "@/lib/formatters";
import { edicaoDaVerba, verbaMinima } from "@/lib/pagamentos";
import { registrarEvento } from "@/lib/telemetria";
import ChavePixVerba from "@/components/marketing/ChavePixVerba";
import { BTN_CONTORNO_MARCA, BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, H3_CARTAO, LINK_ACAO } from "@/components/shared/adminUi";

const BUCKET = "marketing-comprovantes";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
// Celular às vezes entrega o arquivo sem tipo (ou "application/octet-stream"): o PDF do banco
// era recusado como "formato inválido" (Vila Mariana, 30/11/2026). Vale a extensão do nome.
const TIPO_POR_EXTENSAO = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };
const EXTENSAO_POR_TIPO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

function tipoDoArquivo(f) {
  if (ALLOWED_TYPES.includes(f?.type)) return f.type;
  const ext = (f?.name || "").split(".").pop().toLowerCase();
  return TIPO_POR_EXTENSAO[ext] || null;
}

// 07/12/2026 (Itatiba: "sempre não consigo anexar", nada chegou ao storage e nenhum erro gravado).
// 1) `accept` com MIME abre galeria/câmera no Android (só extensões abria o gerenciador de arquivos);
// 2) foto vira JPEG de até 1600 px (foto grande e HEIC do iPhone deixam de ser recusadas);
// 3) toda escolha/recusa/falha grava em app_eventos com tipo, extensão e tamanho.
const ACCEPT_COMPROVANTE = "image/*,application/pdf,.pdf";
const LADO_MAX = 1600;

function resumoArquivo(f) {
  const ext = (f?.name || "").includes(".") ? f.name.split(".").pop().toLowerCase().slice(0, 8) : "sem-ext";
  return `${f?.type || "sem-tipo"} ${ext} ${Math.round((f?.size || 0) / 1024)}KB`;
}

function pareceImagem(f) {
  if ((f?.type || "").startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f?.name || "");
}

function fotoParaJpeg(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    // celular com pouca memória pode travar no decode/canvas: desiste em 15 s
    const limite = setTimeout(() => { URL.revokeObjectURL(url); reject(new Error("tempo")); }, 15000);
    const ok = (f) => { clearTimeout(limite); resolve(f); };
    const falha = (m) => { clearTimeout(limite); reject(new Error(m)); };
    img.onload = () => { try {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (!width || !height) return falha("imagem vazia");
      const k = Math.min(1, LADO_MAX / Math.max(width, height));
      width = Math.round(width * k);
      height = Math.round(height * k);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return falha("sem canvas");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (b) => (b ? ok(new File([b], "comprovante.jpg", { type: "image/jpeg" })) : falha("toBlob vazio")),
        "image/jpeg",
        0.85
      );
    } catch (err) { falha(err?.message || "canvas"); } };
    img.onerror = () => { URL.revokeObjectURL(url); falha("não abriu a imagem"); };
    img.src = url;
  });
}

function getDefaultMonth() {
  return format(getMarketingTargetMonth(), "yyyy-MM");
}

function getMonthOptions() {
  const now = new Date();
  return [
    { value: format(addMonths(now, -1), "yyyy-MM"), label: nomeDoMes(addMonths(now, -1)) },
    { value: format(now, "yyyy-MM"), label: nomeDoMes(now) },
    { value: format(addMonths(now, 1), "yyyy-MM"), label: nomeDoMes(addMonths(now, 1)) },
  ];
}

const nomeDoMes = (d) => format(d, "MMMM", { locale: ptBR });

function cap(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

const SITUACAO = {
  confirmed: { rotulo: "Confirmada", icone: "check_circle", cor: "bg-ok-soft text-ok-ink" },
  pending: { rotulo: "Em conferência", icone: "schedule", cor: "bg-brand-gold-soft text-brand-gold-ink" },
  rejected: { rotulo: "Recusada", icone: "error", cor: "bg-brand-soft text-brand-dark" },
};

function Situacao({ status }) {
  const s = SITUACAO[status] || SITUACAO.pending;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${s.cor}`}>
      <MaterialIcon icon={s.icone} size={16} aria-hidden="true" />
      {s.rotulo}
    </span>
  );
}

// Campo do comprovante com a altura e a borda dos outros campos. O <label> é o alvo do toque.
function CampoComprovante({ file, convertendo, onChange, trocar, inputRef }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm font-medium text-ink-2">Comprovante</p>
      <label
        className={`flex h-11 cursor-pointer touch-manipulation items-center gap-2 rounded-xl border px-3 text-sm transition-colors focus-within:border-brand ${
          file ? "border-surface-line bg-ok-soft text-ink" : "border-dashed border-ink-4 bg-white text-ink-2 active:bg-surface md:hover:bg-surface"
        }`}
      >
        <MaterialIcon icon={file ? "check_circle" : "attach_file"} size={18} className={`shrink-0 ${file ? "text-ok-ink" : ""}`} aria-hidden="true" />
        <span className="truncate">{convertendo ? "Preparando…" : file ? file.name : trocar ? "Trocar" : "Anexar"}</span>
        <input ref={inputRef} type="file" accept={ACCEPT_COMPROVANTE} onChange={onChange} className="sr-only" aria-label="Comprovante do Pix" />
      </label>
    </div>
  );
}

// Verba do anúncio: a mesma caixa em Marketing e em Pagamentos. `onPronto` avisa que a altura já é a final
// (o atalho ?ir=verba só rola depois disso).
export default function MarketingPaymentSection({ onPronto }) {
  const { selectedFranchise: ctxFranchise } = useAuth();
  const mountedRef = useRef(true);
  const evoId = ctxFranchise?.evolution_instance_id;

  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(getDefaultMonth);
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [editMode, setEditMode] = useState(false);
  // Anexo tardio: pagamento JÁ CONFIRMADO que ficou sem comprovante. Modo separado do
  // editMode de propósito — aqui só se acrescenta o arquivo; valor e status não mudam
  // (o admin já validou o pagamento e a despesa do DRE já foi gerada).
  const [attachOnly, setAttachOnly] = useState(false);
  // Valor ADICIONAL no mesmo mês (03/10/2026): nova linha kind='complemento', depois que o
  // mensal já foi registrado. Confirma, gera despesa e sobe campanha sozinha.
  const [extraMode, setExtraMode] = useState(false);
  const [showProofReminder, setShowProofReminder] = useState(false);

  const monthOptions = getMonthOptions();

  // Resposta da unidade anterior que chega depois da troca é descartada; leitura que falha mostra o erro
  // (antes o formulário aparecia vazio, como se a verba não tivesse sido registrada).
  const evoRef = useRef(evoId);
  evoRef.current = evoId;
  const [falhou, setFalhou] = useState(false);
  const loadPayments = useCallback(async () => {
    if (!evoId) return;
    const vale = () => mountedRef.current && evoRef.current === evoId;
    try {
      const data = await MarketingPayment.filter(
        { franchise_id: evoId },
        "-reference_month",
        12
      );
      if (vale()) { setPayments(data || []); setFalhou(false); }
    } catch (err) {
      console.warn("Erro ao carregar pagamentos marketing:", err);
      if (vale()) setFalhou(true);
    } finally {
      if (vale()) setLoading(false);
    }
  }, [evoId]);

  useEffect(() => {
    mountedRef.current = true;
    setLoading(true);
    setPayments([]);
    setSelectedMonth(getDefaultMonth());
    sairDosModos();
    loadPayments();
    return () => { mountedRef.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadPayments]);

  const currentPayment = payments.find((p) => p.reference_month === selectedMonth && p.kind !== "complemento");
  const extras = payments
    .filter((p) => p.reference_month === selectedMonth && p.kind === "complemento")
    .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
  const totalMes = [currentPayment, ...extras]
    .filter((p) => p && p.status !== "rejected")
    .reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
  const minimoDoMes = verbaMinima(ctxFranchise, selectedMonth);
  const minAmount = extraMode ? 1 : minimoDoMes;
  const mesNome = nomeDoMes(parseISO(`${selectedMonth}-15`));
  // Em 43% dos meses a unidade manda o mesmo valor do mês anterior (dez/2026): um toque preenche.
  const chaveMesAnterior = format(addMonths(parseISO(`${selectedMonth}-15`), -1), "yyyy-MM");
  const pagoAntes = payments.find((p) => p.reference_month === chaveMesAnterior && p.kind !== "complemento" && p.status === "confirmed");

  useEffect(() => {
    if (!loading) onPronto?.();
  }, [loading, onPronto]);

  const sairDosModos = () => {
    setEditMode(false);
    setAttachOnly(false);
    setExtraMode(false);
    setAmount("");
    setAmountError(false);
    limparArquivo();
  };

  // Escolha em andamento: conversão que termina depois de Cancelar/trocar de modo ou de
  // outra escolha mais nova é descartada (limparArquivo e cada escolha avançam o contador).
  const escolhaRef = useRef(0);
  const [convertendo, setConvertendo] = useState(false);
  const limparArquivo = () => { escolhaRef.current += 1; setConvertendo(false); setFile(null); };

  const handleFileChange = async (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    e.target.value = ""; // escolher o mesmo arquivo de novo dispara o onChange
    const minha = ++escolhaRef.current;
    const resumo = resumoArquivo(selected);
    registrarEvento("comprovante_escolhido", { detalhe: resumo });

    let pronto = selected;
    let convFalhou = "";
    if (pareceImagem(selected)) {
      setConvertendo(true);
      try {
        pronto = await fotoParaJpeg(selected);
      } catch (err) {
        // não abriu no navegador (ex.: HEIC no Android): segue com o original se ele já serve
        convFalhou = err?.message || "erro";
        registrarEvento("comprovante_conversao_falhou", { detalhe: `${convFalhou} | ${resumo}` });
        pronto = selected;
      }
      if (minha !== escolhaRef.current) return;
      setConvertendo(false);
    }
    if (!tipoDoArquivo(pronto)) {
      registrarEvento("comprovante_recusado", { detalhe: `formato${convFalhou ? " conv-falhou" : ""} | ${resumo}` });
      toast.error("Não consegui abrir esse arquivo. Tire um print da tela do comprovante e anexe o print.");
      return;
    }
    if (pronto.size > MAX_FILE_SIZE) {
      registrarEvento("comprovante_recusado", { detalhe: `tamanho | ${resumo}` });
      toast.error("Arquivo muito grande (máx. 5 MB). Tire um print da tela do comprovante e anexe o print.");
      return;
    }
    setFile(pronto);
  };

  // Comprovante faltando = sem arquivo novo E sem comprovante já anexado (edição)
  const proofMissing = !file && !(editMode && currentPayment?.proof_url);

  const amountInputRef = useRef(null);
  const arquivoInputRef = useRef(null);
  const [amountError, setAmountError] = useState(false);

  const handleRegisterClick = () => {
    const numAmount = parseFloat(amount);
    if (!amount || !numAmount) {
      setAmountError(true);
      amountInputRef.current?.focus();
      toast.error("Digite o valor do Pix que você fez.");
      return;
    }
    if (numAmount < minAmount) {
      setAmountError(true);
      amountInputRef.current?.focus();
      toast.error(`Valor mínimo: ${formatBRL(minAmount)}`);
      return;
    }
    setAmountError(false);
    if (proofMissing) {
      setShowProofReminder(true);
      return;
    }
    handleSubmit();
  };

  // Anexa o comprovante a um pagamento já confirmado: grava SÓ o proof_url.
  const handleAttachOnly = async () => {
    if (!file || !currentPayment) return;
    setSubmitting(true);
    try {
      const tipo = tipoDoArquivo(file);
      const filePath = `${evoId}/${selectedMonth}_${Date.now()}.${EXTENSAO_POR_TIPO[tipo]}`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, file, { upsert: true, contentType: tipo });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(filePath);

      await MarketingPayment.update(currentPayment.id, { proof_url: urlData.publicUrl });

      toast.success("Comprovante anexado.");
      sairDosModos();
      await loadPayments();

      // Notificação por RPC removida (26/09/2026): "Pendências" na home do admin
      // (get_admin_pending_counts) substitui as notificações de pedido/pagamento.
    } catch (err) {
      registrarEvento("comprovante_upload_erro", { detalhe: `${err?.message || "erro"} | ${resumoArquivo(file)}` });
      toast.error(safeErrorMessage(err, "Não foi possível anexar o comprovante."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount < minAmount) {
      toast.error(`Valor mínimo: ${formatBRL(minAmount)}`);
      return;
    }

    setSubmitting(true);
    try {
      let proofUrl = null;
      if (file) {
        const tipo = tipoDoArquivo(file);
        const filePath = `${evoId}/${selectedMonth}_${Date.now()}.${EXTENSAO_POR_TIPO[tipo]}`;
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(filePath, file, { upsert: true, contentType: tipo });
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
        proofUrl = urlData.publicUrl;
      }

      const payload = {
        franchise_id: evoId,
        reference_month: selectedMonth,
        amount: numAmount,
        status: "pending",
        proof_url: proofUrl,
        kind: extraMode ? "complemento" : "mensal",
      };

      if (editMode && currentPayment && !extraMode) {
        const muda = edicaoDaVerba(currentPayment, { valor: numAmount, comprovante: proofUrl });
        if (Object.keys(muda).length) await MarketingPayment.update(currentPayment.id, muda);
      } else {
        await MarketingPayment.create(payload);
      }

      toast.success(editMode ? "Registro corrigido. A Maxi confere e confirma aqui." : "Verba registrada. A Maxi confere e confirma aqui.");
      sairDosModos();
      await loadPayments();

      // Notificação por RPC removida (26/09/2026): "Pendências" na home do admin
      // (get_admin_pending_counts) substitui as notificações de pedido/pagamento.
    } catch (err) {
      console.error("Erro ao registrar pagamento:", err);
      registrarEvento("comprovante_upload_erro", { detalhe: `${err?.message || "erro"} | ${file ? resumoArquivo(file) : "sem arquivo"}` });
      toast.error(
        err instanceof TypeError
          ? "Falha de conexão. Verifique sua internet e tente novamente."
          : safeErrorMessage(err, "Não foi possível enviar. Tente novamente.")
      );
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  };

  if (!evoId) return null;
  if (loading) {
    return (
      <section id="mkt-verba" className={`${CARTAO} space-y-3`} aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-24 w-full" />
      </section>
    );
  }

  const status = currentPayment?.status;
  const registrada = currentPayment && !editMode && !attachOnly && !extraMode;
  const cancelar = (
    <button type="button" onClick={sairDosModos} className={`${BTN_SECUNDARIO} h-12`}>Cancelar</button>
  );
  const girando = <MaterialIcon icon="progress_activity" size={18} className="animate-spin" aria-label="Enviando" />;

  return (
    <>
    <section id="mkt-verba" aria-labelledby="mkt-verba-titulo" className={`${CARTAO} scroll-mt-20 transition-shadow`}>
      <h2 id="mkt-verba-titulo" className={H3_CARTAO}>
        Verba do anúncio <HelpTip tip="verbaMarketing" />
      </h2>

      {/* 27/11/2026 (Imirim): dizer de qual mês é a verba; nos últimos 5 dias o padrão já é o seguinte */}
      <div className="mt-2 flex items-center justify-between gap-3">
        <Select
          value={selectedMonth}
          onValueChange={(v) => {
            // trocar de mês sai de qualquer modo de edição: o pagamento é outro
            setSelectedMonth(v);
            sairDosModos();
          }}
        >
          <SelectTrigger aria-label="Mês da verba" className="h-11 w-[8.75rem] shrink-0 rounded-xl border-surface-line bg-white text-sm font-semibold text-ink md:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {monthOptions.map((m) => (
              <SelectItem key={m.value} value={m.value} className="min-h-11">
                {cap(m.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!falhou && (registrada ? (
          <Situacao status={status} />
        ) : (
          <p className="min-w-0 flex-1 text-sm leading-snug text-ink-2">
            {extraMode
              ? "Mais verba para o mesmo mês."
              : <>{selectedMonth >= getDefaultMonth() && "Roda o mês inteiro. "}Mínimo de {formatBRLInteger(minimoDoMes)}.</>}
          </p>
        ))}
      </div>

      {falhou ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-surface px-3.5 py-2">
          <p className="text-sm text-ink-2">Não consegui carregar a verba agora.</p>
          <button type="button" onClick={loadPayments} className={LINK_ACAO}>Tentar de novo</button>
        </div>
      ) : registrada ? (
        <div className="mt-4">
          <p className="font-plus-jakarta text-2xl font-extrabold tabular-nums text-ink">
            {formatBRL(parseFloat(currentPayment.amount))}
          </p>
          <div className="flex min-h-10 flex-wrap items-center gap-x-3 text-sm text-ink-2">
            <span>Enviada em {format(parseISO(currentPayment.created_at), "dd/MM/yyyy")}</span>
            {currentPayment.proof_url && (
              <ComprovanteLink url={currentPayment.proof_url} className={LINK_ACAO}>Ver comprovante</ComprovanteLink>
            )}
          </div>

          {status === "rejected" && (
            <div className="mt-2 rounded-xl bg-brand-soft p-3.5">
              <p className="text-sm text-ink">{currentPayment.rejection_reason || "A Maxi não conseguiu confirmar este Pix."}</p>
              <button
                type="button"
                className={`${BTN_PRIMARIO} mt-3 h-11 w-full sm:w-auto`}
                onClick={() => { setEditMode(true); setAmount(String(currentPayment.amount)); }}
              >
                Corrigir e reenviar
              </button>
            </div>
          )}

          {status === "pending" && (
            <button
              type="button"
              className={`${currentPayment.proof_url ? BTN_SECUNDARIO : BTN_CONTORNO_MARCA} mt-2 h-11 w-full sm:w-auto`}
              onClick={() => { setEditMode(true); setAmount(String(currentPayment.amount)); limparArquivo(); }}
            >
              <MaterialIcon icon={currentPayment.proof_url ? "edit" : "attach_file"} size={18} aria-hidden="true" />
              {currentPayment.proof_url ? "Corrigir valor ou comprovante" : "Anexar comprovante"}
            </button>
          )}

          {/* Já confirmado e sem comprovante: dá pra anexar depois. Na prática o admin
              confirma o pagamento antes de a franqueada voltar pra anexar, e o botão de
              cima (status pending) nunca aparecia pra ela. */}
          {status === "confirmed" && !currentPayment.proof_url && (
            <button
              type="button"
              className={`${BTN_SECUNDARIO} mt-2 h-11 w-full sm:w-auto`}
              onClick={() => { setAttachOnly(true); limparArquivo(); }}
            >
              <MaterialIcon icon="attach_file" size={18} aria-hidden="true" />
              Anexar comprovante
            </button>
          )}

          {extras.length > 0 && (
            <ul className="mt-3 divide-y divide-surface-line border-t border-surface-line">
              {extras.map((x) => (
                <li key={x.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold tabular-nums text-ink">+ {formatBRL(parseFloat(x.amount))}</p>
                    <p className="text-sm text-ink-2">
                      Adicional, {format(parseISO(x.created_at), "dd/MM")}
                      {x.status === "rejected" && x.rejection_reason ? `. ${x.rejection_reason}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {x.proof_url && <ComprovanteLink url={x.proof_url} className={LINK_ACAO}>Ver</ComprovanteLink>}
                    <Situacao status={x.status} />
                  </div>
                </li>
              ))}
              <li className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold text-ink">
                <span>Total de {mesNome}</span>
                <span className="tabular-nums">{formatBRL(totalMes)}</span>
              </li>
            </ul>
          )}

          {/* Só com o mensal CONFIRMADO: a overview do admin conta "pagou o mês" por qualquer
              linha confirmada, então adicional com mensal pendente/recusado marcaria o mês pago. */}
          {status === "confirmed" && (
            <button
              type="button"
              className={`${BTN_CONTORNO_MARCA} mt-3 h-11 w-full sm:w-auto`}
              onClick={() => { setExtraMode(true); setAmount(""); limparArquivo(); }}
            >
              <MaterialIcon icon="add" size={18} aria-hidden="true" />
              Mandar mais verba
            </button>
          )}
        </div>
      ) : attachOnly && currentPayment ? (
        /* ─── Anexo tardio: só o arquivo, valor travado ─── */
        <div className="mt-4 space-y-4">
          <p className="text-sm text-ink-2">
            A verba de {formatBRL(parseFloat(currentPayment.amount))} já está confirmada. Falta só guardar o comprovante.
          </p>
          <CampoComprovante file={file} convertendo={convertendo} onChange={handleFileChange} />
          <div className="flex gap-2">
            <button type="button" onClick={handleAttachOnly} disabled={submitting || convertendo || !file} className={`${BTN_PRIMARIO} h-12 flex-1`}>
              {submitting ? girando : "Salvar comprovante"}
            </button>
            {cancelar}
          </div>
        </div>
      ) : (
        /* ─── Formulário: o Pix é no banco; aqui só se avisa a Maxi ─── */
        <div className="mt-4 space-y-4">
          {!editMode && (
            <div>
              <p className="mb-1.5 text-sm font-semibold text-ink">1. Faça o Pix no app do seu banco</p>
              <ChavePixVerba />
            </div>
          )}
          <div>
            <p className="mb-1.5 text-sm font-semibold text-ink">{editMode ? "Corrija o registro" : "2. Avise a Maxi por aqui"}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="verba-valor" className="mb-1.5 block text-sm font-medium text-ink-2">
                  {extraMode ? "Valor adicional" : "Valor do Pix"}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-3">R$</span>
                  <Input
                    id="verba-valor"
                    ref={amountInputRef}
                    type="number"
                    min={minAmount}
                    step="0.01"
                    placeholder="0,00"
                    value={amount}
                    onChange={(e) => { setAmount(e.target.value); if (amountError) setAmountError(false); }}
                    className={`h-11 rounded-xl bg-white pl-9 md:h-11 ${amountError ? "border-err ring-1 ring-err" : "border-surface-line"}`}
                    inputMode="decimal"
                  />
                </div>
              </div>
              <CampoComprovante file={file} convertendo={convertendo} onChange={handleFileChange} trocar={editMode && !!currentPayment?.proof_url} inputRef={arquivoInputRef} />
            </div>
            {!editMode && !extraMode && !amount && pagoAntes && (
              <button
                type="button"
                onClick={() => { setAmount(String(parseFloat(pagoAntes.amount))); setAmountError(false); registrarEvento("verba_valor_anterior"); }}
                className={LINK_ACAO}
              >
                Usar o valor de {nomeDoMes(parseISO(`${chaveMesAnterior}-15`))}: {formatBRL(parseFloat(pagoAntes.amount))}
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={handleRegisterClick} disabled={submitting || convertendo} className={`${BTN_PRIMARIO} h-12 flex-1`}>
              {submitting ? girando : editMode ? "Salvar e enviar" : "Registrar pagamento"}
            </button>
            {(editMode || extraMode) && cancelar}
          </div>
        </div>
      )}
    </section>

    <AlertDialog open={showProofReminder} onOpenChange={setShowProofReminder}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Registrar sem o comprovante?</AlertDialogTitle>
          <AlertDialogDescription>
            Com o comprovante, a Maxi confirma mais rápido. Se não estiver com ele agora, dá para anexar depois.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => handleSubmit()} className="h-11 rounded-xl md:h-11">Registrar sem comprovante</AlertDialogCancel>
          {/* abre a escolha do arquivo no mesmo toque */}
          <AlertDialogAction onClick={() => arquivoInputRef.current?.click()} className="h-11 rounded-xl bg-brand hover:bg-brand-dark md:h-11">
            Anexar agora
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
