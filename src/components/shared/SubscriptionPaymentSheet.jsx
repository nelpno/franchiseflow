import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { copiarTexto } from "@/lib/copiarTexto";
import { formatBRL } from "@/lib/formatters";
import { safeHref } from "@/lib/safeHref";
import { classifySubscription, SITUACAO } from "@/lib/subscriptionStatus";

export async function copiarPixDaMensalidade(codigo) {
  if (await copiarTexto(codigo)) toast.success("Código Pix copiado. Cole no app do seu banco.");
  else toast.error("Não consegui copiar aqui. Use o QR Code ou o boleto.");
}

// Folha da mensalidade (Início e Pagamentos). No celular o código para copiar vem primeiro (não dá para ler
// um QR na própria tela); no computador, o QR vem primeiro.
export default function SubscriptionPaymentSheet({ open, onOpenChange, subscription, checkPaymentNow, isChecking }) {
  if (!subscription) return null;
  const { pix_payload, pix_qr_code_url, current_payment_url } = subscription;
  const { situacao, vencimento, valor } = classifySubscription(subscription);
  const vencida = situacao === SITUACAO.VENCIDO;
  const emAberto = vencida || situacao === SITUACAO.PENDENTE;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-2xl p-5 sm:bottom-8 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:rounded-2xl">
        <SheetHeader className="space-y-1 pr-10 text-left">
          <SheetTitle className="font-plus-jakarta text-lg font-bold text-ink">Equipe Digital Maxi</SheetTitle>
          <SheetDescription className="text-sm text-ink-2">
            {vencimento
              ? `${vencida ? "Venceu" : "Vence"} em ${format(new Date(`${vencimento}T12:00:00`), "dd/MM/yyyy", { locale: ptBR })}`
              : "Mensalidade do mês"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-3 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <p className="font-plus-jakarta text-3xl font-extrabold tabular-nums text-ink">{formatBRL(valor || 250)}</p>
            {emAberto && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${vencida ? "bg-brand-soft text-brand-dark" : "bg-brand-gold-soft text-brand-gold-ink"}`}>
                <MaterialIcon icon={vencida ? "warning" : "schedule"} size={16} aria-hidden="true" />
                {vencida ? "Vencida" : "Em aberto"}
              </span>
            )}
          </div>

          {/* Cobrança em aberto sem QR: a edge agora grava null em vez de herdar o QR
              do mês anterior (que o banco recusa como "QR Code não é válido"). Sem esta
              faixa a franqueada abriria um painel vazio, sem saber o que fazer. */}
          {emAberto && !pix_qr_code_url && !pix_payload && (
            <div className="rounded-xl bg-brand-gold-soft p-3.5">
              <p className="text-sm font-semibold text-ink">O Pix desta cobrança não carregou.</p>
              <p className="mt-0.5 text-sm text-ink-2">Atualize para gerar outro. Se não aparecer, use o boleto ou fale com a Maxi.</p>
              <button type="button" onClick={checkPaymentNow} disabled={isChecking} className={`${BTN_PRIMARIO} mt-3 h-12 w-full`}>
                <MaterialIcon icon="refresh" size={18} className={isChecking ? "animate-spin" : ""} aria-hidden="true" />
                {isChecking ? "Atualizando..." : "Atualizar cobrança"}
              </button>
            </div>
          )}

          {pix_payload && (
            <button type="button" onClick={() => copiarPixDaMensalidade(pix_payload)} className={`${BTN_PRIMARIO} h-12 w-full md:order-2`}>
              <MaterialIcon icon="content_copy" size={18} aria-hidden="true" />
              Copiar código Pix
            </button>
          )}

          {pix_qr_code_url && (
            <div className="flex flex-col items-center gap-2 rounded-xl bg-surface p-4 md:order-1">
              <img src={pix_qr_code_url} alt="QR Code do Pix" width={176} height={176} className="rounded-lg bg-white p-2" />
              <p className="text-center text-sm text-ink-2">Leia com o celular do banco.</p>
            </div>
          )}

          <div className="flex flex-col gap-2 md:order-3">
            {current_payment_url && (
              <a href={safeHref(current_payment_url)} target="_blank" rel="noopener noreferrer" className={`${BTN_SECUNDARIO} h-12 w-full`}>
                <MaterialIcon icon="receipt_long" size={18} aria-hidden="true" />
                Abrir boleto
              </a>
            )}
            <button type="button" onClick={checkPaymentNow} disabled={isChecking} className={`${BTN_SECUNDARIO} h-12 w-full`}>
              <MaterialIcon icon={isChecking ? "sync" : "check_circle"} size={18} className={isChecking ? "animate-spin" : ""} aria-hidden="true" />
              {isChecking ? "Verificando..." : "Já paguei, verificar agora"}
            </button>
          </div>

          <p className="text-center text-sm text-ink-2 md:order-4">No Pix, o app confirma sozinho em poucos minutos.</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
