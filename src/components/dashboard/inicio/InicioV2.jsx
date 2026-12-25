// S18.1 (28/09/2026): Início nova da franqueada (os dados vêm do FranchiseeDashboard).
// Ordem (decisão do Nelson na Mesa: topo = "você contra você"):
//   1 o mês · (espaço da meta do bimestre, S22) · 2 ranking · 3 meta do dia + dias seguidos ·
//   4 evolução 6 meses · 5 Agora · 6 Quem chamar hoje (+ convite) · 7 atalhos.
// No computador são duas colunas independentes (24/12/2026): à esquerda "você contra você" (1 a 4), à direita o que
// pede ação (5 a 7). Antes a grade casava as linhas e deixava buracos, e o "Agora" ficava na 3ª linha.
// Acima de tudo, só para quem ainda não ligou: a linha "Novo: Cardápio digital" (InicioNovidadeCardapio, 10/11/2026).
// Os dados chegam do FranchiseeDashboard (mesma carga da Início de sempre + o histórico de
// vendas antigas, só com a chave); as contas estão em src/lib/inicioMes.js.
// P3 S18: só desenha dado DESTA unidade (`cargaOk`), com os cortes do dia de Brasília (`janelas`),
// e consulta que falhou (`falhas`) aparece como "não carregou", nunca como zero.
import React, { useMemo, useState } from "react";
import { parseISO } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import SubscriptionPaymentSheet from "@/components/shared/SubscriptionPaymentSheet";
import ConversionDetailSheet from "../ConversionDetailSheet";
import FinancialObligationsCard from "../FinancialObligationsCard";
import { pedidoEmDestaque } from "../OpenOrderStrip";
import { cenarioPrioritario } from "../PriorityAction";
import { useAvisoEstoque } from "@/hooks/useAvisoEstoque";
import { chaveJaAbri, quemEspera } from "@/lib/clientesEsperando";
import { useClientesEsperando } from "./ClientesEsperando";
import { faixaMensalidade } from "@/lib/pagamentos";
import {
  MESES_EVOLUCAO, aReceberDesde, avaliarAgora, marketingDoMesAlvo, mesAlvoMarketing, diasSeguidosBatendoMeta, faturamentoDoDia,
  metaDoDia, montarEvolucao, montarUltimosDias, montarInicioMes, vendasDaInicio,
} from "@/lib/inicioMes";
import { avisoDiaForte, melhorMesDe } from "@/lib/vitorias";
import InicioMesCard from "./InicioMesCard";
import EspacoMetaBimestre from "./EspacoMetaBimestre";
import { InicioRanking, InicioMetaDia } from "./InicioRankingMeta";
import InicioEvolucao from "./InicioEvolucao";
import InicioAgora from "./InicioAgora";
import InicioQuemChamar from "./InicioQuemChamar";
import EncomendasDaSemana from "./EncomendasDaSemana";
import InicioAtalhos from "./InicioAtalhos";
import InicioErro from "./InicioErro";
import InicioFeriado from "./InicioFeriado";
import InicioNovidadeCardapio from "./InicioNovidadeCardapio";

// Mesma largura e margens de Vendas: trocar de tela não faz o conteúdo pular.
export const PAGINA_INICIO = "mx-auto max-w-6xl px-4 pb-6 pt-4 sm:px-6 md:pt-6 lg:px-8";
const COLUNAS = "grid gap-4 lg:grid-cols-2 lg:items-start";
// No celular as duas colunas viram uma só, na ordem de quem quer saber "como estou e o que faço agora":
// mês, hoje, avisos, quem chamar; ranking, evolução e atalhos depois (dez/2026: o "Agora" era o 5º bloco).
const COLUNA = "flex min-w-0 flex-col gap-4 max-lg:contents";
const ORDEM = { mes: "max-lg:order-1", hoje: "max-lg:order-2", agora: "max-lg:order-3", encomendas: "max-lg:order-4", chamar: "max-lg:order-5", ranking: "max-lg:order-6", evolucao: "max-lg:order-7", atalhos: "max-lg:order-8", obrigacoes: "max-lg:order-9" };
function Bloco({ id, children }) {
  return <div className={`min-w-0 empty:hidden ${ORDEM[id]}`}>{children}</div>;
}

// Sem o histórico (carregando ou falhou) a evolução mostra só o que a janela principal cobre:
// o mês atual e os 3 anteriores inteiros.
const MESES_SEM_HISTORICO = 4;

// Quem ela já abriu pelo "Responder" (o ClientesEsperando guarda no aparelho).
function abertosDe(evoId) {
  try { return JSON.parse(localStorage.getItem(chaveJaAbri(evoId))) || {}; } catch { return {}; }
}

// Mesma ordem dos blocos da tela, sem ícone (a fonte pode não ter carregado ainda).
function EsqueletoBlocos() {
  return (
    <div className={COLUNAS} aria-busy="true">
      <div className={COLUNA}>
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
      <div className={COLUNA}>
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-14 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function InicioV2Esqueleto() {
  return (
    <div className={PAGINA_INICIO}>
      <Skeleton className="mb-4 h-8 w-48 sm:h-9" />
      <EsqueletoBlocos />
    </div>
  );
}

export default function InicioV2({
  modoReduzido, ocultarVerba = false, evoId, franchise, config, onConfigMudou, allSales, historico, estadoCarga, falhas = [], janelas, summaries,
  ranking, rankingDiaOk, rankingDiaFalhou = false, rankingMes, onTentarDeNovo,
  purchaseOrders, subscription, checkPaymentNow, isChecking, marketingPayment,
  botActive, botConfigured, botSilentDays, hasRecentSales, funnel, funnelRange,
}) {
  const [pagamentoAberto, setPagamentoAberto] = useState(false);
  const [conversaoAberta, setConversaoAberta] = useState(false);

  const hojeStr = janelas?.hoje;
  const corteAReceber = janelas?.corteAReceber;
  const vendasOk = !falhas.includes("vendas");
  const dados = useMemo(() => {
    if (!hojeStr) return null;
    // o MESMO dia civil de Brasília dos cortes da consulta (janelasInicio)
    const hoje = parseISO(hojeStr);
    const comHistorico = historico?.status === "ok";
    // a janela principal (recarregada a cada 5 min) ganha da cópia do histórico
    const todas = comHistorico ? vendasDaInicio({ principal: allSales, historico: historico.sales }) : allSales;
    const doDia = faturamentoDoDia(allSales, hojeStr);
    const evolucao = montarEvolucao({ sales: todas, hoje, meses: comHistorico ? MESES_EVOLUCAO : MESES_SEM_HISTORICO });
    return {
      melhorDe: comHistorico ? melhorMesDe(evolucao) : null,
      diaForte: avisoDiaForte(allSales, hojeStr),
      mes: montarInicioMes({ sales: allSales, hoje }),
      evolucao,
      // sem o histórico não dá para bater com a caixa da tela Vendas: a receber DESCONHECIDO
      // e sem as vendas da janela principal também não (contaria só as antigas)
      aReceber: !vendasOk
        ? { status: "erro" }
        : comHistorico
          ? { status: "ok", ...aReceberDesde(todas, corteAReceber) }
          : { status: historico?.status === "erro" ? "erro" : "loading" },
      // 7 dias: só a janela principal (cobre os 3 meses anteriores), recarregada a cada 5 min
      dias: montarUltimosDias({ sales: allSales, hoje }),
      doDia,
      metaHoje: metaDoDia(summaries, hojeStr, { franchiseId: evoId }),
      sequencia: diasSeguidosBatendoMeta(summaries, { hoje: hojeStr, franchiseId: evoId, faturamentoHoje: doDia.total }),
    };
  }, [allSales, historico, summaries, evoId, hojeStr, corteAReceber, vendasOk]);

  // Avisos de venda do "Agora", um por vez: com cliente esperando resposta, o de estoque cede.
  const esperando = useClientesEsperando(evoId);
  const temEspera = quemEspera(esperando.lista, abertosDe(evoId)).length > 0;
  const estoque = useAvisoEstoque({
    evoId, hoje: hojeStr, pedidos: purchaseOrders,
    ligado: estadoCarga === "ok" && !modoReduzido && !falhas.includes("pedidos") && !esperando.carregando && !temEspera, // ainda lendo quem espera: aguarda a vez
  });

  // P3-2 #1: a carga desta unidade estourou o tempo — diz isso e deixa tentar de novo.
  if (estadoCarga === "erro") {
    return (
      <div className="flex flex-col gap-4">
        <InicioErro rotulo="Início" texto="Não consegui carregar a Início agora." onTentarDeNovo={onTentarDeNovo} />
        <InicioAtalhos />
      </div>
    );
  }
  // Dado de outra unidade (troca no meio da carga), trilha de outra unidade ou carga com cortes
  // errados: esqueleto (estadoDaCargaV2 em src/lib/inicioMes.js).
  if (estadoCarga !== "ok" || !dados) return <EsqueletoBlocos />;

  const falhouMarketing = falhas.includes("marketing");
  if (modoReduzido) {
    // Unidade que ainda não vendeu: igual à Início de sempre, só as obrigações.
    return <FinancialObligationsCard franchise={franchise} marketingPayment={marketingPayment} ocultarMarketing={falhouMarketing || ocultarVerba} mesAlvo={mesAlvoMarketing()} />;
  }

  const resumosOk = !falhas.includes("resumos");
  const statusHistorico = historico?.status === "ok" || historico?.status === "erro" ? historico.status : "loading";

  // "Agora": o que pede ação e o que dá para afirmar (regras em avaliarAgora)
  const temFaixa = !!faixaMensalidade(subscription);
  const temPedido = !falhas.includes("pedidos") && !!pedidoEmDestaque(purchaseOrders);
  const agora = avaliarAgora({ temFaixa, temPedido, aReceber: dados.aReceber, falhas });
  // S18.3: "Agora" e o cartão do fim olham o MESMO mês da verba; se a ação do "Agora" já é o
  // marketing, a linha do cartão some (antes: "recusado" de um mês + "pendente" de outro).
  const mktDoMes = marketingDoMesAlvo(marketingPayment);
  const cenario = agora.mostrarPrioridade
    ? cenarioPrioritario({ avisoEstoque: estoque.aviso, marketingPayment: mktDoMes, botActive, botConfigured, botSilentDays, hasRecentSales, subscription })
    : null;
  // P3 S18 #7: a mensalidade que já está no "Agora" (faixa perto do vencimento ou ação de
  // vencida) não se repete no cartão do fim; a linha do marketing continua.
  const mensalidadeNoAgora = temFaixa || cenario?.key === "equipe_digital";
  const marketingNoAgora = cenario?.key === "marketing";

  return (
    <>
      <InicioFeriado evoId={evoId} config={config} onMudou={onConfigMudou} />
      <InicioNovidadeCardapio evoId={evoId} />
      <div className={COLUNAS}>
        <div className={COLUNA}>
        <Bloco id="mes">
        {vendasOk ? (
          <InicioMesCard mes={dados.mes} melhorDe={dados.melhorDe} funnel={funnel} onAbrirConversao={() => setConversaoAberta(true)} />
        ) : (
          <InicioErro rotulo="O mês até hoje" texto="Não consegui carregar as vendas do mês." onTentarDeNovo={onTentarDeNovo} />
        )}
        </Bloco>
        <EspacoMetaBimestre />
        <Bloco id="hoje">
        {vendasOk ? (
          <InicioMetaDia
            hoje={dados.doDia}
            metaHoje={dados.metaHoje}
            sequencia={dados.sequencia}
            diaForte={dados.diaForte}
            resumosOk={resumosOk}
            onTentarDeNovo={onTentarDeNovo}
          />
        ) : (
          <InicioErro rotulo="Meta do dia" texto="Não consegui carregar as vendas de hoje." onTentarDeNovo={onTentarDeNovo} />
        )}
        </Bloco>
        <Bloco id="ranking">
        <InicioRanking
          ranking={ranking}
          rankingDiaOk={rankingDiaOk && !rankingDiaFalhou}
          rankingDiaFalhou={rankingDiaFalhou}
          rankingMes={rankingMes}
          nomeMes={dados.mes.nomeMes}
          onTentarDeNovo={onTentarDeNovo}
        />
        </Bloco>
        <Bloco id="evolucao">
        {vendasOk && (
          <InicioEvolucao
            meses={dados.evolucao}
            dias={dados.dias}
            status={statusHistorico}
            mediana={dados.mes.mediana}
            nomeMes={dados.mes.nomeMes}
            onTentarDeNovo={onTentarDeNovo}
          />
        )}
        </Bloco>
        </div>
        <div className={COLUNA}>
        <Bloco id="agora">
        <InicioAgora
          evoId={evoId}
          franchise={franchise}
          avisoEstoque={estoque.aviso}
          estoqueCarregando={estoque.carregando}
          esperandoConhecido={esperando.lista !== undefined}
          temEspera={temEspera}
          subscription={subscription}
          purchaseOrders={purchaseOrders}
          aReceber={dados.aReceber}
          agora={agora}
          marketingPayment={mktDoMes}
          botActive={botActive}
          botConfigured={botConfigured}
          botSilentDays={botSilentDays}
          hasRecentSales={hasRecentSales}
          onOpenPaymentSheet={() => setPagamentoAberto(true)}
          onTentarDeNovo={onTentarDeNovo}
        />
        </Bloco>
        <Bloco id="encomendas"><EncomendasDaSemana evoId={evoId} /></Bloco>
        <Bloco id="chamar"><InicioQuemChamar evoId={evoId} franchise={franchise} /></Bloco>
        <Bloco id="atalhos"><InicioAtalhos /></Bloco>
        <Bloco id="obrigacoes">
        <FinancialObligationsCard
          franchise={franchise}
          marketingPayment={marketingPayment}
          ocultarMensalidade={mensalidadeNoAgora}
          ocultarMarketing={falhouMarketing || marketingNoAgora}
          mesAlvo={mesAlvoMarketing()}
        />
        </Bloco>
        </div>
      </div>

      <SubscriptionPaymentSheet
        open={pagamentoAberto}
        onOpenChange={setPagamentoAberto}
        subscription={subscription}
        checkPaymentNow={checkPaymentNow}
        isChecking={isChecking}
      />
      <ConversionDetailSheet
        open={conversaoAberta}
        onOpenChange={setConversaoAberta}
        funnel={funnel}
        range={funnelRange}
        label={funnelRange?.label}
      />
    </>
  );
}
