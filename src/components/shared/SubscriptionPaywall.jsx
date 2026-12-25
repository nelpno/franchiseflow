import { useNavigate, useLocation } from "react-router-dom";
import { format } from "date-fns";
import { useSubscriptionStatus } from "@/hooks/useSubscriptionStatus";
import { safeHref } from "@/lib/safeHref";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { formatBRL } from "@/lib/formatters";
import FranchiseSelector from "@/components/shared/FranchiseSelector";
import { copiarPixDaMensalidade } from "@/components/shared/SubscriptionPaymentSheet";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import { linkWhatsAppMaxi, MENSAGEM_MENSALIDADE } from "@/lib/contatoMaxi";

// Rota que continua liberada mesmo com o app bloqueado (S5.3, decisão Nelson 27-28/09):
// "lançar venda" nunca pode ficar preso atrás do paywall. "pagar" já é a própria tela do
// paywall; "trocar de unidade" é o FranchiseSelector embutido abaixo.
const ROTA_LIBERADA = "/Vendas";

export default function SubscriptionPaywall({ availableFranchises }) {
  const { isBlocked, isLoading, subscription, checkPaymentNow, isChecking } = useSubscriptionStatus();
  const navigate = useNavigate();
  const location = useLocation();

  // Never block while loading, never block if not past the carência (faixa vermelha
  // sem bloqueio fica por conta dos cartões da Início — ver useSubscriptionStatus.js),
  // e nunca bloqueia a rota de venda (continua liberada mesmo com o app bloqueado).
  const naRotaLiberada = location.pathname.startsWith(ROTA_LIBERADA);
  if (isLoading || !isBlocked || !subscription || naRotaLiberada) return null;

  const { current_payment_value, current_payment_due_date, current_payment_url, pix_payload, pix_qr_code_url } = subscription;
  const valor = formatBRL(parseFloat(current_payment_value) || 250); // reserva: pacote R$ 250 (09/12/2026)
  const venceu = current_payment_due_date ? format(new Date(`${current_payment_due_date}T12:00:00`), "dd/MM") : null;
  const whatsappMaxi = linkWhatsAppMaxi(MENSAGEM_MENSALIDADE);

  return (
    // items-start (não items-center): com o seletor de unidade + os botões novos (S5.3/S5.4)
    // o conteúdo pode passar da altura da tela — centralizar corta o topo (FranchiseSelector)
    // sem dar como rolar até lá (scroll não alcança conteúdo "acima" do centro).
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain bg-surface px-4 py-6">
      <div className="w-full max-w-md space-y-4">
        {/* Trocar de unidade continua liberado mesmo bloqueada */}
        {availableFranchises?.length > 1 && (
          <div className="flex justify-center">
            <FranchiseSelector franchises={availableFranchises} />
          </div>
        )}

        <div>
          <h1 className="font-plus-jakarta text-2xl font-extrabold tracking-tight text-ink">Mensalidade vencida</h1>
          <p className="mt-1 text-sm text-ink-2">Pague a mensalidade da Equipe Digital Maxi para o app voltar. No Pix, ele volta sozinho em poucos minutos.</p>
        </div>

        <section className={CARTAO}>
          <div className="flex items-center justify-between gap-3">
            <p className="font-plus-jakarta text-3xl font-extrabold tabular-nums text-ink">{valor}</p>
            {venceu && (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-dark">
                <MaterialIcon icon="warning" size={16} aria-hidden="true" />
                Venceu dia {venceu}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {pix_payload && (
              <button type="button" onClick={() => copiarPixDaMensalidade(pix_payload)} className={`${BTN_PRIMARIO} h-12 w-full`}>
                <MaterialIcon icon="content_copy" size={18} aria-hidden="true" />
                Copiar código Pix
              </button>
            )}
            {pix_qr_code_url && (
              <div className="flex flex-col items-center gap-2 rounded-xl bg-surface p-4">
                <img src={pix_qr_code_url} alt="QR Code do Pix" width={176} height={176} className="rounded-lg bg-white p-2" />
                <p className="text-center text-sm text-ink-2">Leia com o celular do banco.</p>
              </div>
            )}
            {current_payment_url && (
              <a href={safeHref(current_payment_url)} target="_blank" rel="noopener noreferrer" className={`${BTN_SECUNDARIO} h-12 w-full`}>
                <MaterialIcon icon="receipt_long" size={18} aria-hidden="true" />
                Abrir boleto
              </a>
            )}
            {/* Já pagou: confere no ASAAS na hora */}
            <button type="button" onClick={checkPaymentNow} disabled={isChecking} className={`${BTN_SECUNDARIO} h-12 w-full`}>
              <MaterialIcon icon={isChecking ? "sync" : "check_circle"} size={18} className={isChecking ? "animate-spin" : ""} aria-hidden="true" />
              {isChecking ? "Verificando..." : "Já paguei, verificar agora"}
            </button>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-center gap-x-6">
          {/* O que continua liberado mesmo bloqueada */}
          <button type="button" onClick={() => navigate("/Vendas?action=nova-venda")} className={`${LINK_ACAO} min-h-11 gap-1`}>
            <MaterialIcon icon="point_of_sale" size={18} aria-hidden="true" />
            Lançar uma venda
          </button>
          {whatsappMaxi && (
            <a href={safeHref(whatsappMaxi)} target="_blank" rel="noopener noreferrer" className={`${LINK_ACAO} min-h-11 gap-1`}>
              <MaterialIcon icon="chat" size={18} aria-hidden="true" />
              Falar com a Maxi
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
