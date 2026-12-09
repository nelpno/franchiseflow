import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { formatBRL } from "@/lib/formatters";
import { getMarketingTargetMonth } from "@/lib/franchiseUtils";
import { useSubscriptionStatus } from "@/hooks/useSubscriptionStatus";
import SubscriptionPaymentSheet from "@/components/shared/SubscriptionPaymentSheet";
import { classifySubscription, SITUACAO } from "@/lib/subscriptionStatus";

function cap(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// S18 (P3 #7): a Início nova (chave ui_v2) já mostra a mensalidade no "Agora" (faixa perto do
// vencimento, ação prioritária quando vencida) e passa `ocultarMensalidade` para não repetir; e
// `ocultarMarketing` quando a leitura do marketing falhou (o vazio viraria "registre a verba").
// Sem as props (Início de sempre), nada muda.
export default function FinancialObligationsCard({ marketingPayment, ocultarMensalidade = false, ocultarMarketing = false, mesAlvo = null }) {
  const navigate = useNavigate();
  const { subscription, isLoading: subLoading, checkPaymentNow, isChecking } = useSubscriptionStatus();
  const [sheetOpen, setSheetOpen] = useState(false);

  // Auto roll-forward: ASAAS only fires the next invoice's webhook once (far in advance,
  // so it's ignored as a future-pending event) and there is no periodic re-sync. That
  // freezes current_payment_* on the last paid invoice — e.g. the card keeps showing
  // "Maio · Pago" all through June. When we detect a PAID invoice whose due date is in a
  // past month, trigger a one-off check-payment (owner-authed) so the DB rolls to the
  // current cycle. Fires at most once per mount; self-limits once the row is current.
  const rolledForwardRef = useRef(false);
  useEffect(() => {
    if (rolledForwardRef.current || !subscription) return;
    const st = subscription.current_payment_status;
    const isPaid =
      st === "PAID" || st === "RECEIVED" || st === "CONFIRMED" || st === "RECEIVED_IN_CASH";
    const due = subscription.current_payment_due_date;
    if (!isPaid || !due) return;
    if (due.slice(0, 7) >= format(new Date(), "yyyy-MM")) return; // already current/future
    rolledForwardRef.current = true;
    checkPaymentNow();
  }, [subscription, checkPaymentNow]);

  // S18.3: a Início nova passa o mês-alvo de Brasília (o mesmo do "Agora"); sem ele, como antes.
  const targetDate = mesAlvo || getMarketingTargetMonth();
  const targetMonth = format(targetDate, "yyyy-MM");
  const targetMonthLabel = cap(format(targetDate, "MMMM", { locale: ptBR }));

  const marketingPaymentForMonth =
    marketingPayment?.reference_month === targetMonth ? marketingPayment : null;
  const showMarketingRow =
    !ocultarMarketing && (!marketingPaymentForMonth || marketingPaymentForMonth.status === "rejected");

  // S5.2: franquia com cliente no ASAAS mas SEM assinatura criada ainda (hoje 2 unidades,
  // ex.: acabou de aderir) não tem cobrança nenhuma pra mostrar — current_payment_status
  // fica null e o "Pagar" abria uma folha vazia (sem PIX, sem boleto, sem nada). O admin
  // já vê essas unidades como "Aguardando criar" em Financeiro > Mensalidades; aqui, pra
  // a franqueada, é melhor não mostrar do que mostrar um botão que não leva a nada.
  const subscriptionClass = classifySubscription(subscription);
  // Assinatura cancelada nao tem o que pagar: esconde a linha (sem "Pagar" que leva a nada).
  const showSubscriptionRow =
    !ocultarMensalidade && !!subscription?.asaas_subscription_id && subscriptionClass.situacao !== SITUACAO.CANCELADA;
  // P3 28/09/2026, achado 6: comparar so `current_payment_status === "OVERDUE"` perdia o
  // caso de PENDING com vencimento no passado (o paywall ja usava classifySubscription
  // pra isso — aqui nao usava, e a faixa vermelha "Regularize" nunca aparecia nesse caso,
  // ainda que fosse dia 1-2 de atraso, sem bloqueio nenhum). Mesma regua em toda parte.
  const isVencido = subscriptionClass.situacao === SITUACAO.VENCIDO;

  if (!showSubscriptionRow && !showMarketingRow) return null;

  const subMonthLabel = (() => {
    if (!subscription?.current_payment_due_date) {
      return cap(format(new Date(), "MMMM", { locale: ptBR }));
    }
    return cap(
      format(new Date(subscription.current_payment_due_date + "T12:00:00"), "MMMM", { locale: ptBR })
    );
  })();

  const subDueDateFormatted = subscription?.current_payment_due_date
    ? format(new Date(subscription.current_payment_due_date + "T12:00:00"), "dd/MM")
    : null;

  const subValue = subscription?.current_payment_value
    ? formatBRL(subscription.current_payment_value)
    : "R$ 250,00"; // reserva sem valor gravado: pacote R$ 250 (09/12/2026)

  // classifySubscription ja normaliza RECEIVED/CONFIRMED/RECEIVED_IN_CASH -> PAGO.
  const isPaidStatus = subscriptionClass.situacao === SITUACAO.PAGO;

  const subIconName = isPaidStatus
    ? "check_circle"
    : isVencido
    ? "warning"
    : "schedule";

  const subIconBg = isPaidStatus
    ? "bg-green-100"
    : isVencido
    ? "bg-red-100"
    : "bg-brand-gold/10";

  const subIconColor = isPaidStatus
    ? "text-green-600"
    : isVencido
    ? "text-red-600"
    : "text-brand-gold";

  const subSubtitle = isPaidStatus
    ? "Pago"
    : isVencido
    ? "Regularize para evitar bloqueio"
    : subDueDateFormatted
    ? `${subValue} · vence ${subDueDateFormatted}`
    : subValue;

  const isRejected = marketingPaymentForMonth?.status === "rejected";

  return (
    <Card className="mb-4 border-0 shadow-sm">
      <CardContent className="p-0">
        {showSubscriptionRow && (
          <div
            className={`p-4 flex items-center gap-3 ${!isPaidStatus ? "cursor-pointer" : ""}`}
            onClick={!isPaidStatus ? () => setSheetOpen(true) : undefined}
          >
            <div
              className={`w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0 ${subIconBg}`}
            >
              <MaterialIcon icon={subIconName} size={20} className={subIconColor} />
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink truncate">
                Equipe Digital Maxi — {subMonthLabel}
              </p>
              <p className="text-xs text-ink-3 mt-0.5">{subSubtitle}</p>
            </div>

            <div className="shrink-0">
              {isPaidStatus ? (
                <span className="text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full">
                  Pago
                </span>
              ) : isVencido ? (
                <button
                  onClick={() => setSheetOpen(true)}
                  className="rounded-lg text-xs font-medium px-3 py-1.5 active:scale-95 transition-transform bg-brand text-white"
                >
                  Regularizar
                </button>
              ) : (
                <button
                  onClick={() => setSheetOpen(true)}
                  className="rounded-lg text-xs font-medium px-3 py-1.5 active:scale-95 transition-transform border border-brand text-brand bg-white"
                >
                  Pagar →
                </button>
              )}
            </div>
          </div>
        )}

        {showSubscriptionRow && showMarketingRow && <Separator />}

        {showMarketingRow && (
          <div
            className="p-4 flex items-center gap-3 cursor-pointer"
            onClick={() => navigate("/Marketing")}
          >
            <div
              className={`w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0 ${
                isRejected ? "bg-red-100" : "bg-brand-gold/10"
              }`}
            >
              <MaterialIcon
                icon={isRejected ? "error" : "campaign"}
                size={20}
                className={isRejected ? "text-red-600" : "text-brand-gold"}
              />
            </div>

            <div className="flex-1 min-w-0">
              <p
                className={`text-sm font-medium truncate ${
                  isRejected ? "text-red-600" : "text-ink"
                }`}
              >
                {isRejected
                  ? `Verba de marketing de ${targetMonthLabel.toLowerCase()} recusada`
                  : `Verba de marketing — ${targetMonthLabel}`}
              </p>
              <p className="text-xs text-ink-3 mt-0.5">
                {isRejected
                  ? marketingPaymentForMonth?.rejection_reason || "Reenvie seu comprovante"
                  : `Vale para ${targetMonthLabel.toLowerCase()} inteiro · mínimo R$ 200`}
              </p>
            </div>

            <MaterialIcon icon="chevron_right" size={20} className="text-ink-3 shrink-0" />
          </div>
        )}
      </CardContent>

      <SubscriptionPaymentSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        subscription={subscription}
        checkPaymentNow={checkPaymentNow}
        isChecking={isChecking}
      />
    </Card>
  );
}
