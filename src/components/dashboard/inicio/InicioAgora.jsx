// S18.1 — 5º bloco da Início nova: o que pede ação hoje. Reusa as faixas que já
// existiam (mensalidade, pedido a caminho/conferir entrega, ação prioritária) e acrescenta as
// vendas a receber, com o MESMO recorte da caixa "A receber" da tela Vendas.
// P3 S18 #6: `agora` vem de avaliarAgora (src/lib/inicioMes.js) — "Tudo em dia!" só quando todas
// as fontes responderam; o que não se sabe vira "não consegui conferir", nunca "tudo certo".
import React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRLInteger } from "@/lib/formatters";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { H3_CARTAO, LISTA } from "@/components/shared/adminUi";
import MensalidadeFaixa from "../MensalidadeFaixa";
import OpenOrderStrip from "../OpenOrderStrip";
import PriorityAction from "../PriorityAction";
import { InicioErroLinha } from "./InicioErro";
import ClientesEsperando from "./ClientesEsperando";

function AReceberFaixa({ aReceber }) {
  if (aReceber?.status !== "ok" || !(aReceber.n > 0)) return null;
  const { n, total } = aReceber;
  return (
    <AvisoLinha
      tom="maxi"
      icone="payments"
      titulo={n === 1 ? "1 venda a receber" : `${n} vendas a receber`}
      detalhe={`${formatBRLInteger(total)} no total. Toque em Recebi quando o dinheiro entrar.`}
      acao="Ver"
      to="/Vendas?filtro=receber"
    />
  );
}

export default function InicioAgora({
  evoId, franchise, avisoEstoque, estoqueCarregando = false, esperandoConhecido = true, temEspera = false,
  subscription, purchaseOrders, aReceber, agora, marketingPayment, botActive, botConfigured, botSilentDays,
  hasRecentSales, onOpenPaymentSheet, onTentarDeNovo,
}) {
  return (
    <section aria-label="Agora" className={LISTA}>
      <h2 className={`${H3_CARTAO} px-4 pb-1 pt-4 sm:px-5`}>Agora</h2>
      <div className="divide-y divide-surface-line">
        <MensalidadeFaixa subscription={subscription} />
        {/* Um aviso de venda por vez: cliente esperando > mais vendidos zerados > tempo sem pedido (Nelson, 24/12/2026).
            Quem espera vem primeiro: respondido em 24 h compra 47%, sem resposta 21%. */}
        <ClientesEsperando evoId={evoId} />
        <OpenOrderStrip purchaseOrders={purchaseOrders} />
        <AReceberFaixa aReceber={aReceber} />
        {(agora?.carregando || estoqueCarregando) && <div className="p-4"><Skeleton className="h-10 rounded-xl" /></div>}
        {agora?.erro && (
          <div className="p-3">
            <InicioErroLinha texto="Não consegui conferir todos os avisos agora." onTentarDeNovo={onTentarDeNovo} />
          </div>
        )}
        {agora?.mostrarPrioridade && !estoqueCarregando && (
          <PriorityAction
            franchise={franchise}
            avisoEstoque={avisoEstoque}
            marketingPayment={marketingPayment}
            botActive={botActive}
            botConfigured={botConfigured}
            botSilentDays={botSilentDays}
            hasRecentSales={hasRecentSales}
            subscription={subscription}
            onOpenPaymentSheet={onOpenPaymentSheet}
            semTudoEmDia={!agora.permitirTudoEmDia || temEspera || !esperandoConhecido}
          />
        )}
      </div>
    </section>
  );
}
