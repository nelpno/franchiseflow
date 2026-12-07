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
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { formatBRL } from "@/lib/formatters";
import { registrarEvento } from "@/lib/telemetria";

const BUCKET = "marketing-comprovantes";
const MIN_AMOUNT = 200;
// Chave Pix da verba de marketing (CNPJ da Maxi Massas) — decisão Nelson 27/09/2026 (S5.1).
// Antes a franqueada não tinha onde achar essa chave dentro do app.
const PIX_VERBA_MARKETING = "00.494.317/0001-21";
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
    { value: format(addMonths(now, -1), "yyyy-MM"), label: format(addMonths(now, -1), "MMMM yyyy", { locale: ptBR }) },
    { value: format(now, "yyyy-MM"), label: format(now, "MMMM yyyy", { locale: ptBR }) },
    { value: format(addMonths(now, 1), "yyyy-MM"), label: format(addMonths(now, 1), "MMMM yyyy", { locale: ptBR }) },
  ];
}

function cap(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export default function MarketingPaymentSection() {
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
  const [copiedPix, setCopiedPix] = useState(false);

  const monthOptions = getMonthOptions();

  const handleCopyPix = async () => {
    try {
      await navigator.clipboard.writeText(PIX_VERBA_MARKETING);
      setCopiedPix(true);
      toast.success("Chave Pix copiada!");
      setTimeout(() => setCopiedPix(false), 3000);
    } catch (err) {
      toast.error(safeErrorMessage(err, "Não foi possível copiar. Selecione manualmente."));
    }
  };

  const loadPayments = useCallback(async () => {
    if (!evoId) return;
    try {
      const data = await MarketingPayment.filter(
        { franchise_id: evoId },
        "-reference_month",
        12
      );
      if (mountedRef.current) setPayments(data);
    } catch (err) {
      console.warn("Erro ao carregar pagamentos marketing:", err);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [evoId]);

  useEffect(() => {
    mountedRef.current = true;
    loadPayments();
    return () => { mountedRef.current = false; };
  }, [loadPayments]);

  const currentPayment = payments.find((p) => p.reference_month === selectedMonth && p.kind !== "complemento");
  const extras = payments
    .filter((p) => p.reference_month === selectedMonth && p.kind === "complemento")
    .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
  const totalMes = [currentPayment, ...extras]
    .filter((p) => p && p.status !== "rejected")
    .reduce((s, p) => s + (parseFloat(p.amount) || 0), 0);
  const minAmount = extraMode ? 1 : MIN_AMOUNT;
  const monthLabel = cap(
    monthOptions.find((m) => m.value === selectedMonth)?.label || selectedMonth
  );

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
  const [amountError, setAmountError] = useState(false);

  const handleRegisterClick = () => {
    const numAmount = parseFloat(amount);
    if (!amount || !numAmount) {
      setAmountError(true);
      amountInputRef.current?.focus();
      toast.error("Digite quanto você pagou no PIX");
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

      toast.success("Comprovante anexado!");
      limparArquivo();
      setAttachOnly(false);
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
        const updatePayload = {
          amount: numAmount,
          status: "pending",
          rejection_reason: null,
        };
        if (proofUrl !== null) {
          updatePayload.proof_url = proofUrl;
        }
        await MarketingPayment.update(currentPayment.id, updatePayload);
      } else {
        await MarketingPayment.create(payload);
      }

      toast.success(extraMode ? "Valor adicional registrado!" : "Pagamento registrado!");
      setAmount("");
      limparArquivo();
      setEditMode(false);
      setExtraMode(false);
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

  if (loading || !evoId) return null;

  return (
    <>
    <Card className="bg-white rounded-2xl shadow-sm border border-ink-shadow/5">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-brand/10 rounded-lg">
              <MaterialIcon icon="campaign" className="text-brand" size={20} />
            </div>
            <div>
              <h3 className="font-plus-jakarta font-bold text-sm text-ink">
                Investimento em Marketing <HelpTip tip="verbaMarketing" />
              </h3>
              {/* 27/11/2026 (Imirim): dizer de qual mês é a verba; no fim do mês o padrão já é o seguinte */}
              <p className="text-xs text-ink-3">
                Verba de {format(parseISO(`${selectedMonth}-15`), "MMMM", { locale: ptBR })}
                {selectedMonth >= getDefaultMonth() ? ", roda o mês inteiro" : ""} · mínimo {formatBRL(minAmount)}
              </p>
            </div>
          </div>

          <Select
            value={selectedMonth}
            onValueChange={(v) => {
              // trocar de mês sai de qualquer modo de edição: o pagamento é outro
              setSelectedMonth(v);
              setAttachOnly(false);
              setEditMode(false);
              setExtraMode(false);
              limparArquivo();
              setAmount("");
            }}
          >
            <SelectTrigger className="h-8 w-40 text-xs border-surface-line">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthOptions.map((m) => (
                <SelectItem key={m.value} value={m.value} className="text-xs">
                  {cap(m.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Chave Pix da verba (S5.1) — CNPJ da Maxi Massas, com botão Copiar */}
        <div className="flex items-center justify-between gap-2 mb-4 p-2.5 rounded-xl bg-surface border border-surface-line">
          <div className="min-w-0">
            <p className="text-[11px] text-ink-3">Chave Pix (CNPJ) para pagar a verba</p>
            <p className="text-sm font-medium text-ink truncate">{PIX_VERBA_MARKETING}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs shrink-0"
            onClick={handleCopyPix}
          >
            <MaterialIcon icon={copiedPix ? "check" : "content_copy"} size={14} className="mr-1" />
            {copiedPix ? "Copiado!" : "Copiar"}
          </Button>
        </div>

        {/* ─── Ja registrou ─── */}
        {currentPayment && !editMode && !attachOnly && !extraMode ? (
          <div>
            <div className="flex items-center justify-between p-3 bg-surface rounded-xl">
              <div>
                <p className="text-lg font-bold text-ink">
                  {formatBRL(parseFloat(currentPayment.amount))}
                </p>
                <p className="text-xs text-ink-3">
                  Enviado em {format(parseISO(currentPayment.created_at), "dd/MM/yyyy")}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {currentPayment.proof_url && (
                  <ComprovanteLink
                    url={currentPayment.proof_url}
                    className="flex items-center gap-1 text-xs text-brand hover:underline"
                  >
                    <MaterialIcon icon="receipt_long" size={16} />
                    Comprovante
                  </ComprovanteLink>
                )}
                {currentPayment.status === "confirmed" && (
                  <span className="flex items-center gap-1 text-xs font-medium text-ok-ink bg-ok/10 px-2 py-1 rounded-full">
                    <MaterialIcon icon="check_circle" size={14} />
                    Confirmado
                  </span>
                )}
                {currentPayment.status === "pending" && (
                  <span className="flex items-center gap-1 text-xs font-medium text-brand-gold-ink bg-brand-gold/10 px-2 py-1 rounded-full">
                    <MaterialIcon icon="schedule" size={14} />
                    Aguardando
                  </span>
                )}
                {currentPayment.status === "rejected" && (
                  <span className="flex items-center gap-1 text-xs font-medium text-err bg-err/10 px-2 py-1 rounded-full">
                    <MaterialIcon icon="error" size={14} />
                    Recusado
                  </span>
                )}
              </div>
            </div>

            {currentPayment.status === "rejected" && (
              <div className="mt-3 p-3 bg-err/5 rounded-xl">
                <p className="text-xs text-err mb-2">
                  {currentPayment.rejection_reason || "Pagamento recusado"}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs border-err text-err"
                  onClick={() => {
                    setEditMode(true);
                    setAmount(String(currentPayment.amount));
                  }}
                >
                  <MaterialIcon icon="refresh" size={14} className="mr-1" />
                  Reenviar
                </Button>
              </div>
            )}

            {currentPayment.status === "pending" && (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => { setEditMode(true); setAmount(String(currentPayment.amount)); limparArquivo(); }}
                >
                  <MaterialIcon icon={currentPayment.proof_url ? "edit" : "attach_file"} size={14} className="mr-1" />
                  {currentPayment.proof_url ? "Editar / trocar comprovante" : "Anexar comprovante"}
                </Button>
                {!currentPayment.proof_url && (
                  <p className="text-[11px] text-brand-gold-ink mt-1.5">
                    Pagamento sem comprovante — anexe pra agilizar a confirmação.
                  </p>
                )}
              </div>
            )}

            {/* Já confirmado e sem comprovante: dá pra anexar depois. Na prática o admin
                confirma o pagamento antes de a franqueada voltar pra anexar, e o botão de
                cima (status pending) nunca aparecia pra ela. */}
            {currentPayment.status === "confirmed" && !currentPayment.proof_url && (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => { setAttachOnly(true); limparArquivo(); }}
                >
                  <MaterialIcon icon="attach_file" size={14} className="mr-1" />
                  Anexar comprovante
                </Button>
                <p className="text-[11px] text-brand-gold-ink mt-1.5">
                  Registrado sem comprovante. Você ainda pode anexar — o valor confirmado não muda.
                </p>
              </div>
            )}

            {extras.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {extras.map((x) => (
                  <div key={x.id} className="flex items-center justify-between gap-2 px-3 py-2 bg-surface rounded-xl text-xs">
                    <span className="text-ink">
                      + {formatBRL(parseFloat(x.amount))} <span className="text-ink-3">adicional · {format(parseISO(x.created_at), "dd/MM")}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {x.proof_url && (
                        <ComprovanteLink url={x.proof_url} className="text-brand hover:underline">
                          Comprovante
                        </ComprovanteLink>
                      )}
                      <span className={x.status === "confirmed" ? "text-ok-ink" : x.status === "rejected" ? "text-err" : "text-brand-gold-ink"}>
                        {x.status === "confirmed" ? "Confirmado" : x.status === "rejected" ? (x.rejection_reason || "Recusado") : "Aguardando"}
                      </span>
                    </span>
                  </div>
                ))}
                <p className="text-xs font-medium text-ink px-1">Total do mês: {formatBRL(totalMes)}</p>
              </div>
            )}

            {/* Só com o mensal CONFIRMADO: a overview do admin conta "pagou o mês" por qualquer
                linha confirmada, então adicional com mensal pendente/recusado marcaria o mês pago. */}
            {currentPayment.status === "confirmed" && (
              <Button
                size="sm"
                variant="ghost"
                className="mt-2 h-8 text-xs text-brand"
                onClick={() => { setExtraMode(true); setAmount(""); limparArquivo(); }}
              >
                <MaterialIcon icon="add" size={14} className="mr-1" />
                Mandar valor adicional
              </Button>
            )}
          </div>
        ) : attachOnly && currentPayment ? (
          /* ─── Anexo tardio: só o arquivo, valor travado ─── */
          <div className="space-y-3">
            <div className="p-3 bg-surface rounded-xl">
              <p className="text-lg font-bold text-ink">
                {formatBRL(parseFloat(currentPayment.amount))}
              </p>
              <p className="text-xs text-ink-3">
                Pagamento já confirmado · {monthLabel}
              </p>
            </div>

            <div>
              <Label className="text-xs text-ink-2">Comprovante do PIX</Label>
              <label className="flex items-center gap-1.5 h-9 px-3 border border-dashed border-ink-4 rounded-md cursor-pointer hover:bg-surface text-xs text-ink-2 mt-0.5">
                <MaterialIcon icon="attach_file" size={14} />
                <span className="truncate">{convertendo ? "Preparando…" : file ? file.name : "Escolher arquivo"}</span>
                <input
                  type="file"
                  accept={ACCEPT_COMPROVANTE}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handleAttachOnly}
                disabled={submitting || convertendo || !file}
                className="flex-1 h-9 bg-brand hover:bg-brand-dark text-white text-sm font-medium"
              >
                {submitting ? (
                  <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
                ) : (
                  <>
                    <MaterialIcon icon="attach_file" size={16} className="mr-1.5" />
                    Anexar comprovante
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-xs"
                onClick={() => { setAttachOnly(false); limparArquivo(); }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          /* ─── Formulario ─── */
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-ink-2">{extraMode ? "Valor adicional" : "Valor que você pagou"}</Label>
                <div className="relative mt-0.5">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-3">
                    R$
                  </span>
                  <Input
                    ref={amountInputRef}
                    type="number"
                    min={minAmount}
                    step="0.01"
                    placeholder="Digite o valor"
                    value={amount}
                    onChange={(e) => { setAmount(e.target.value); if (amountError) setAmountError(false); }}
                    className={`h-9 text-sm pl-9 ${amountError ? "border-err ring-1 ring-err" : "border-surface-line"}`}
                    inputMode="decimal"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs text-ink-2">Comprovante do PIX</Label>
                <label className="flex items-center gap-1.5 h-9 px-3 border border-dashed border-ink-4 rounded-md cursor-pointer hover:bg-surface text-xs text-ink-2 mt-0.5">
                  <MaterialIcon icon="attach_file" size={14} />
                  <span className="truncate">{convertendo ? "Preparando…" : file ? file.name : "Anexar"}</span>
                  <input
                    type="file"
                    accept={ACCEPT_COMPROVANTE}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <p className="text-[11px] text-ink-3 flex items-start gap-1">
              <MaterialIcon icon="info" size={13} className="mt-0.5 shrink-0" />
              Faça o PIX e anexe o comprovante. Se preferir, registre agora e anexe depois.
            </p>

            <div className="flex gap-2">
              <Button
                onClick={handleRegisterClick}
                disabled={submitting || convertendo}
                className="flex-1 h-9 bg-brand hover:bg-brand-dark text-white text-sm font-medium"
              >
                {submitting ? (
                  <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
                ) : (
                  <>
                    <MaterialIcon icon="send" size={16} className="mr-1.5" />
                    {editMode ? "Reenviar" : extraMode ? "Enviar valor adicional" : "Registrar Pagamento"}
                  </>
                )}
              </Button>
              {(editMode || extraMode) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs"
                  onClick={() => { setEditMode(false); setExtraMode(false); setAmount(""); limparArquivo(); }}
                >
                  Cancelar
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>

    <AlertDialog open={showProofReminder} onOpenChange={setShowProofReminder}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Anexar comprovante?</AlertDialogTitle>
          <AlertDialogDescription>
            Você ainda não anexou o comprovante do PIX. Anexar agora agiliza a confirmação pelo time — mas você também pode registrar e anexar depois.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anexar agora</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => { setShowProofReminder(false); handleSubmit(); }}
            className="bg-brand hover:bg-brand-dark"
          >
            Registrar sem comprovante
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
