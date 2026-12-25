import React, { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatBRL, formatBRLInteger } from "@/lib/formatters";
import { getMarketingTargetMonth } from "@/lib/franchiseUtils";
import { verbaMinima } from "@/lib/pagamentos";
import { useSubscriptionStatus, useVirarFaturaPaga } from "@/hooks/useSubscriptionStatus";
import SubscriptionPaymentSheet from "@/components/shared/SubscriptionPaymentSheet";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { LISTA } from "@/components/shared/adminUi";
import { classifySubscription, SITUACAO } from "@/lib/subscriptionStatus";

const mesPorExtenso = (data) => format(data, "MMMM", { locale: ptBR });

// S18 (P3 #7): a Início nova já mostra a mensalidade no "Agora" (faixa perto do
// vencimento, ação prioritária quando vencida) e passa `ocultarMensalidade` para não repetir; e
// `ocultarMarketing` quando a leitura do marketing falhou (o vazio viraria "registre a verba").
// 24/12/2026: linhas iguais às do "Agora" (AvisoLinha); a verba leva direto ao quadro dela.
export default function FinancialObligationsCard({ franchise, marketingPayment, ocultarMensalidade = false, ocultarMarketing = false, mesAlvo = null, className = "" }) {
  const { subscription, isLoading, checkPaymentNow, isChecking } = useSubscriptionStatus();
  const [sheetOpen, setSheetOpen] = useState(false);
  useVirarFaturaPaga(subscription, checkPaymentNow);

  // S18.3: a Início nova passa o mês-alvo de Brasília (o mesmo do "Agora"); sem ele, como antes.
  const alvo = mesAlvo || getMarketingTargetMonth();
  const mesDaVerba = mesPorExtenso(alvo);
  const verba = marketingPayment?.reference_month === format(alvo, "yyyy-MM") ? marketingPayment : null;
  const recusada = verba?.status === "rejected";
  const mostrarVerba = !ocultarMarketing && (!verba || recusada);

  // S5.2: franquia com cliente no ASAAS mas SEM assinatura criada ainda não tem cobrança nenhuma pra
  // mostrar (o "Pagar" abria uma folha vazia); assinatura cancelada também não. P3 28/09/2026: PENDING com
  // vencimento no passado também é vencido (classifySubscription, a mesma régua do paywall).
  const { situacao, vencimento, valor } = classifySubscription(subscription);
  const paga = situacao === SITUACAO.PAGO;
  const vencida = situacao === SITUACAO.VENCIDO;
  const mostrarMensalidade = !ocultarMensalidade && !!subscription?.asaas_subscription_id && situacao !== SITUACAO.CANCELADA;

  if (isLoading || (!mostrarMensalidade && !mostrarVerba)) return null;

  const dataVencimento = vencimento ? new Date(`${vencimento}T12:00:00`) : null;
  const quanto = formatBRL(valor || 250); // reserva sem valor gravado: pacote R$ 250 (09/12/2026)
  const venceDia = dataVencimento ? format(dataVencimento, "dd/MM") : null;

  return (
    <section aria-label="Pagamentos do mês" className={`${LISTA} divide-y divide-surface-line ${className}`}>
      {mostrarMensalidade && (
        <AvisoLinha
          tom={paga ? "ok" : vencida ? "urgente" : "maxi"}
          icone={paga ? "check_circle" : vencida ? "warning" : "payments"}
          titulo={`Equipe Digital Maxi de ${mesPorExtenso(dataVencimento || new Date())}`}
          detalhe={paga ? "Paga" : vencida ? `${quanto}, venceu ${venceDia}. Pague para o app não travar.` : venceDia ? `${quanto}, vence ${venceDia}` : quanto}
          acao={paga ? null : vencida ? "Regularizar" : "Pagar"}
          onClick={paga ? undefined : () => setSheetOpen(true)}
        />
      )}
      {mostrarVerba && (
        <AvisoLinha
          tom={recusada ? "urgente" : "maxi"}
          icone={recusada ? "error" : "campaign"}
          titulo={recusada ? `Verba do anúncio de ${mesDaVerba} recusada` : `Verba do anúncio de ${mesDaVerba}`}
          detalhe={recusada ? verba.rejection_reason || "Confira o comprovante e reenvie." : `Vale para ${mesDaVerba} inteiro, mínimo de ${formatBRLInteger(verbaMinima(franchise, format(alvo, "yyyy-MM")))}`}
          acao={recusada ? "Corrigir" : "Registrar"}
          to="/Marketing?ir=verba"
        />
      )}
      <SubscriptionPaymentSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        subscription={subscription}
        checkPaymentNow={checkPaymentNow}
        isChecking={isChecking}
      />
    </section>
  );
}
