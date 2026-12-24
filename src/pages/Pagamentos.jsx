import React, { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MarketingPaymentSection from "@/components/marketing/MarketingPaymentSection";
import PageHeader from "@/components/shared/PageHeader";
import SubscriptionPaymentSheet, { copiarPixDaMensalidade } from "@/components/shared/SubscriptionPaymentSheet";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, H3_CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import { useAuth } from "@/lib/AuthContext";
import { useFeatureFlagState } from "@/hooks/useFeatureFlag";
import { useSubscriptionStatus, useVirarFaturaPaga } from "@/hooks/useSubscriptionStatus";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { formatBRL } from "@/lib/formatters";
import { classifySubscription, SITUACAO } from "@/lib/subscriptionStatus";

const ENVOLTORIO = "mx-auto max-w-6xl space-y-3 px-4 pb-6 pt-4 sm:px-6 md:space-y-4 md:pt-6 lg:px-8";

const SELO = {
  [SITUACAO.PAGO]: { rotulo: "Em dia", icone: "check_circle", cor: "bg-ok-soft text-ok-ink" },
  [SITUACAO.PENDENTE]: { rotulo: "Em aberto", icone: "schedule", cor: "bg-brand-gold-soft text-brand-gold-ink" },
  [SITUACAO.VENCIDO]: { rotulo: "Vencida", icone: "warning", cor: "bg-brand-soft text-brand-dark" },
};

function EsqueletoCartao() {
  return (
    <section className={`${CARTAO} space-y-3`} aria-busy="true">
      <Skeleton className="h-6 w-44" />
      <Skeleton className="h-9 w-32" />
      <Skeleton className="h-12 w-full" />
    </section>
  );
}

// Mensalidade: o código Pix se copia daqui, sem abrir a folha (que segue com o QR Code e o boleto).
function Mensalidade() {
  const { subscription, isLoading, checkPaymentNow, isChecking } = useSubscriptionStatus();
  const [folha, setFolha] = useState(false);
  useVirarFaturaPaga(subscription, checkPaymentNow);
  if (isLoading) return <EsqueletoCartao />;

  const { situacao, vencimento, valor } = classifySubscription(subscription);
  if (situacao === SITUACAO.CANCELADA) return null;
  const selo = SELO[situacao];
  const data = vencimento ? new Date(`${vencimento}T12:00:00`) : null;
  const mes = data ? format(data, "MMMM", { locale: ptBR }) : null;
  const dia = data ? format(data, "dd/MM") : null;
  const emAberto = situacao === SITUACAO.PENDENTE || situacao === SITUACAO.VENCIDO;

  return (
    <section aria-labelledby="pag-mensalidade" className={CARTAO}>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 id="pag-mensalidade" className={H3_CARTAO}>Equipe Digital Maxi</h2>
        {selo && (
          <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${selo.cor}`}>
            <MaterialIcon icon={selo.icone} size={16} aria-hidden="true" />
            {selo.rotulo}
          </span>
        )}
      </div>
      {!selo ? (
        <p className="mt-2 text-sm text-ink-2">Nenhuma cobrança por enquanto. Quando houver, ela aparece aqui para pagar.</p>
      ) : (
        <>
          <p className="mt-3 font-plus-jakarta text-2xl font-extrabold tabular-nums text-ink">{formatBRL(valor || 250)}</p>
          <p className="mt-0.5 text-sm text-ink-2">
            {mes ? `Mensalidade de ${mes}` : "Mensalidade do mês"}
            {situacao === SITUACAO.PAGO && " paga."}
            {situacao === SITUACAO.PENDENTE && (dia ? `, vence dia ${dia}.` : " em aberto.")}
            {situacao === SITUACAO.VENCIDO && `${dia ? `, venceu dia ${dia}` : " vencida"}. Pague para o app não travar.`}
          </p>
        </>
      )}
      {emAberto && (
        <>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {subscription.pix_payload && (
              <button type="button" onClick={() => copiarPixDaMensalidade(subscription.pix_payload)} className={`${BTN_PRIMARIO} h-12 sm:flex-1`}>
                <MaterialIcon icon="content_copy" size={18} aria-hidden="true" />
                Copiar código Pix
              </button>
            )}
            <button type="button" onClick={() => setFolha(true)} className={`${subscription.pix_payload ? BTN_SECUNDARIO : BTN_PRIMARIO} h-12 sm:flex-1`}>
              {subscription.pix_payload ? "Boleto e QR Code" : "Ver como pagar"}
            </button>
          </div>
          <button type="button" onClick={checkPaymentNow} disabled={isChecking} className={`${LINK_ACAO} -mb-2 mt-1 disabled:opacity-50`}>
            {isChecking ? "Verificando..." : "Já paguei, verificar agora"}
          </button>
          <SubscriptionPaymentSheet open={folha} onOpenChange={setFolha} subscription={subscription} checkPaymentNow={checkPaymentNow} isChecking={isChecking} />
        </>
      )}
    </section>
  );
}

// S11.1 (28/09/2026) — Mais › Pagamentos. Só existe com a chave ui_v2 ligada; com ela
// desligada (ou sem unidade) volta para a Início, que continua mostrando o cartão de sempre.
// 24/12/2026: a verba do anúncio é o MESMO quadro de Marketing (registra daqui mesmo); antes a tela
// falava da verba duas vezes e mandava registrar em Marketing.
export default function Pagamentos() {
  const { user, selectedFranchise } = useAuth();
  const { value: uiV2, resolved: flagResolvida } = useFeatureFlagState(FEATURE_KEYS.UI_V2);
  const evoId = selectedFranchise?.evolution_instance_id;
  const isFranqueado = user?.role === "franchisee";

  // Só decide com a unidade já carregada: abrindo o endereço direto, a unidade chega um instante
  // depois e, sem ela, a chave vale "resolvida e desligada" — redirecionava todo mundo (Onda 5).
  if (!isFranqueado || (evoId && flagResolvida && !uiV2)) return <Navigate to="/Dashboard" replace />;

  return (
    <div className={ENVOLTORIO}>
      <PageHeader titulo="Pagamentos" subtitulo="Mensalidade e verba do anúncio, num lugar só." />
      {evoId && !uiV2 ? (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start"><EsqueletoCartao /><EsqueletoCartao /></div>
      ) : !evoId ? (
        <p className="text-sm text-ink-2">Escolha a unidade no topo da tela para ver os pagamentos.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Mensalidade key={evoId} />
          <div className="min-w-0">
            <MarketingPaymentSection />
            <Link to="/Marketing?ir=resumo" className={`${LINK_ACAO} mt-1 px-1`}>
              Ver o que o anúncio trouxe
              <MaterialIcon icon="chevron_right" size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
