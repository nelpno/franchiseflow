// Canais de venda (admin/gerente/CS, 10/11/2026): robô × cardápio digital × lançada à mão, na rede e por
// unidade, em 7 dias / este mês / mês anterior (como as outras telas: mês contra o mesmo trecho do anterior). Dados: get_admin_canais_venda (useCanaisVenda);
// regras de atribuição, sinais e ordenação em src/lib/canaisVenda.js. Filtro, ordem e período na URL (F8).
import { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import PageHeader from "@/components/shared/PageHeader";
import SectionTitle from "@/components/shared/SectionTitle";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import {
  PAGINA_DENSA, CARTAO, CHIP, CHIP_ATIVO, CHIP_INATIVO, H3_CARTAO, LISTA, CABECALHO_LISTA,
} from "@/components/shared/adminUi";
import { formatPct } from "@/lib/formatters";
import { nomeCurto } from "@/lib/networkOverview";
import { useQueryClient } from "@tanstack/react-query";
import { useCanaisVenda, prefetchCanaisVenda, dadoVelho } from "@/entities/canaisVenda";
import { useAuth } from "@/lib/AuthContext";
import {
  PERIODOS, periodoValido, filtroValido, ordemValida, FILTROS_LISTA, ORDENS, ESTADOS_CARDAPIO,
  totalRs, totalVendas, conversaoRobo, conversaoCardapio, participacao, resumoAdesao, sinaisUnidade, ordenarUnidades, textoFatia,
  MIN_VISITAS_SEM_PEDIDO, MIN_VISITAS_CONVERSAO, MIN_PEDIDOS, MIN_CONTATOS_ROBO, QUEDA_CONVERSAO_PP, QUEDA_CONVERSAO_REL, DIAS_LIGADO_SEM_VISITA,
} from "@/lib/canaisVenda";
import { brl, n, qtd, detalhePeriodo, Comparacao, ChipSinal } from "@/components/canais/canaisUi";

const GRADE = "clg:grid clg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.8fr)_minmax(0,1.5fr)_1.25rem] clg:items-center clg:gap-4";
// A lista tem a rede inteira: mostra as primeiras da ordem escolhida e o resto sob demanda.
const PRIMEIRAS = 15;

function Indicador({ rotulo, valor, apoio, conversao, atual, anterior, dados }) {
  return (
    <div className={`${CARTAO} min-w-0`}>
      <p className="text-sm font-semibold text-ink-3">{rotulo}</p>
      <p className="mt-1 font-plus-jakarta text-xl font-extrabold tabular-nums text-ink csm:text-2xl">{valor}</p>
      <Comparacao atual={atual} anterior={anterior} dados={dados} apoio={apoio} className="mt-0.5 text-sm tabular-nums text-ink-2" />
      {conversao && <p className="mt-0.5 text-sm tabular-nums text-ink-2">{conversao}</p>}
    </div>
  );
}

function Passo({ rotulo, valor, antes, ultimo }) {
  return (
    <li className={`flex items-baseline justify-between gap-3 py-2 ${ultimo ? "" : "border-b border-surface-line"}`}>
      <span className="min-w-0 text-sm text-ink-2">{rotulo}</span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="font-semibold text-ink">{valor}</span>
        {antes != null && <span className="ml-2 text-sm text-ink-3">antes {antes}</span>}
      </span>
    </li>
  );
}

function celulaCardapio(u) {
  const a = u.atual || {};
  if (u.estado !== "ligado" && !Number(a.visitas) && !Number(a.pedidos_enviados)) {
    return { principal: ESTADOS_CARDAPIO[u.estado] || "Sem cardápio", apoio: "" };
  }
  const conv = conversaoCardapio(a, MIN_VISITAS_CONVERSAO);
  return {
    principal: `${brl(a.rs_cardapio)} · ${qtd(a.vendas_cardapio, "venda", "vendas")}`,
    apoio: `${qtd(a.visitas, "visita", "visitas")}, ${qtd(a.pedidos_enviados, "pedido", "pedidos")}${conv !== null ? ` (${formatPct(conv, { casas: 0 })})` : ""}`,
  };
}

// A linha inteira abre a ficha.
function LinhaUnidade({ u, voltarPara }) {
  const a = u.atual || {};
  const sinais = sinaisUnidade(u);
  const conv = conversaoRobo(a);
  const card = celulaCardapio(u);
  return (
    <li className="border-t border-surface-line first:border-t-0" data-canais-linha={u.evo}>
      <Link to={`/Unidade?id=${encodeURIComponent(u.evo)}`} state={{ from: voltarPara, label: "Canais de venda" }}
        className={`flex min-h-14 items-center gap-3 py-2.5 pl-4 pr-3 transition-colors hover:bg-surface csm:px-5 ${GRADE}`}>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-ink">{nomeCurto(u.nome)}</span>
            {sinais.length > 0 && <span className="clg:hidden"><ChipSinal sinal={sinais[0]} extra={sinais.length - 1} /></span>}
          </span>
          <span className="mt-0.5 block text-sm tabular-nums text-ink-2 clg:hidden">
            {brl(totalRs(a))} · robô {conv === null ? "sem conversa" : formatPct(conv, { casas: 0 })} · cardápio{" "}
            {u.estado === "ligado" || Number(a.visitas) ? brl(a.rs_cardapio) : (ESTADOS_CARDAPIO[u.estado] || "desligado").toLowerCase()}
          </span>
        </span>
        <span className="hidden text-right tabular-nums clg:block">
          <span className="block font-semibold text-ink">{brl(totalRs(a))}</span>
          <span className="block text-sm text-ink-3">{qtd(totalVendas(a), "venda", "vendas")}</span>
        </span>
        <span className="hidden text-right tabular-nums clg:block">
          <span className="block font-semibold text-ink">{conv === null ? "—" : formatPct(conv)}</span>
          <span className="block text-sm text-ink-3">{n(a.robo_compraram)} de {n(a.robo_contatos)}</span>
        </span>
        <span className="hidden min-w-0 tabular-nums clg:block">
          <span className="block font-semibold text-ink">{card.principal}</span>
          {card.apoio && <span className="block text-sm text-ink-3">{card.apoio}</span>}
        </span>
        <span className="hidden min-w-0 clg:block">
          {sinais.length > 0 && <ChipSinal sinal={sinais[0]} extra={sinais.length - 1} />}
        </span>
        <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
      </Link>
    </li>
  );
}

const horaGerado = (d) => {
  const t = Date.parse(d?.gerado_em || "");
  return Number.isFinite(t)
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t))
    : "antes";
};

export default function CanaisVenda() {
  const location = useLocation();
  const [verTodas, setVerTodas] = useState(false);
  const { user } = useAuth();
  // A página do cardápio (lista de adesão) abre só para admin/gerente; o CS vê a contagem aqui.
  const veCardapio = user?.role === "admin" || user?.role === "manager";
  const [params, setParams] = useSearchParams();
  // ?periodo=7d|mes|mes_anterior; o ?dias=30 antigo vira "mes"
  const periodo = periodoValido(params.get("periodo") || params.get("dias"));
  const queryClient = useQueryClient();
  const filtro = filtroValido(params.get("filtro"));
  const ordem = ordemValida(params.get("ordem"));
  const q = useCanaisVenda(periodo);
  const d = q.data;
  const a = d?.rede?.atual;
  const p = d?.rede?.anterior;

  const mudar = (chave, valor, padrao) => {
    const np = new URLSearchParams(params);
    if (valor === padrao) np.delete(chave); else np.set(chave, String(valor));
    setParams(np, { replace: true, state: location.state });
  };
  const mudarPeriodo = (id) => {
    const np = new URLSearchParams(params);
    np.delete("dias");
    if (id === "7d") np.delete("periodo"); else np.set("periodo", id);
    setParams(np, { replace: true, state: location.state });
  };
  // Atualizando = mostrando outro período enquanto o novo chega (placeholder) ou a cópia local com mais de 5 min
  // sendo renovada.
  const atualizando = q.isFetching && (q.isPlaceholderData || d?.periodo !== periodo || dadoVelho(q.dataUpdatedAt));
  // Os outros períodos NÃO são buscados ao abrir (24/12/2026): a consulta leva 1,5 a 7,5 s num banco pequeno, com
  // limite de 8 s, e três juntas derrubavam a tela. Passar o mouse no período já adianta a busca dele.

  const unidades = d?.unidades || [];
  const agora = useMemo(() => new Date(), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const contagem = useMemo(
    () => Object.fromEntries(FILTROS_LISTA.map((f) => [f.id, unidades.filter((u) => f.match(u, agora)).length])),
    [unidades, agora],
  );
  const visiveis = useMemo(() => {
    const f = FILTROS_LISTA.find((x) => x.id === filtro) || FILTROS_LISTA[0];
    return ordenarUnidades(unidades.filter((u) => f.match(u, agora)), ordem);
  }, [unidades, filtro, ordem, agora]);

  const fatia = participacao(a);
  const ades = resumoAdesao(d?.adesao);
  const convA = conversaoRobo(a);
  const convP = conversaoRobo(p);
  const cardA = conversaoCardapio(a);
  const cardP = conversaoCardapio(p);
  const voltar = location.state?.from === "hoje" ? { to: "/Dashboard", label: "Hoje" } : undefined;

  const seletorPeriodo = (
    <div className="flex gap-2" role="group" aria-label="Período">
      {PERIODOS.map((x) => (
        <button key={x.id} type="button" aria-pressed={periodo === x.id} onClick={() => mudarPeriodo(x.id)}
          onMouseEnter={() => prefetchCanaisVenda(queryClient, x.id, user?.id)}
          className={`${CHIP} ${periodo === x.id ? CHIP_ATIVO : CHIP_INATIVO}`}>
          {x.rotulo}
        </button>
      ))}
    </div>
  );

  return (
    <div className={PAGINA_DENSA}>
      <PageHeader
        voltar={voltar}
        titulo="Canais de venda"
        subtitulo={d ? (atualizando ? "Atualizando…" : q.isError ? `Não deu para atualizar; números de ${horaGerado(d)}` : detalhePeriodo(d)) : undefined}
        acao={seletorPeriodo}
      />

      {q.isLoading && !d ? (
        <>
          <div className="grid grid-cols-2 gap-3 clg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-2xl motion-reduce:animate-none" />)}
          </div>
          <Skeleton className="h-12 rounded-2xl motion-reduce:animate-none" />
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-xl motion-reduce:animate-none" />)}
        </>
      ) : !a ? (
        <ErrorState cartao texto="Os números dos canais de venda não vieram agora." onTentarNovamente={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 clg:grid-cols-4" data-canais-indicadores>
            <Indicador rotulo="Total" valor={brl(totalRs(a))} conversao={qtd(totalVendas(a), "venda", "vendas")}
              atual={totalRs(a)} anterior={totalRs(p)} dados={d} />
            <Indicador rotulo="Robô" valor={brl(a.rs_robo)} apoio={fatia ? `${textoFatia(fatia.robo)} do total` : null}
              conversao={convA !== null && `${formatPct(convA, { casas: 0 })} de quem escreveu comprou`}
              atual={a.rs_robo} anterior={p?.rs_robo} dados={d} />
            <Indicador rotulo="Cardápio" valor={brl(a.rs_cardapio)} apoio={fatia ? `${textoFatia(fatia.cardapio)} do total` : null}
              conversao={cardA !== null && `${formatPct(cardA, { casas: 0 })} das visitas compraram`}
              atual={a.rs_cardapio} anterior={p?.rs_cardapio} dados={d} />
            <Indicador rotulo="Lançado à mão" valor={brl(a.rs_manual)} apoio={fatia ? `${textoFatia(fatia.manual)} do total` : null}
              atual={a.rs_manual} anterior={p?.rs_manual} dados={d} />
          </div>

          {/* Situação do cardápio na rede: uma linha, que leva à lista de quem falta (o CS não abre essa tela). */}
          {(() => {
            const texto = (
              <span className="min-w-0 flex-1 text-ink-2">
                Cardápio ligado em <strong className="text-ink">{n(ades.ligado)} de {n(ades.total)}</strong> unidades{veCardapio && ades.ligado < ades.total ? ": ver quem falta" : ""}
              </span>
            );
            const cls = "flex min-h-12 items-center gap-2 rounded-2xl border border-surface-line bg-white py-2 pl-4 pr-3 text-sm csm:px-5";
            return veCardapio ? (
              <Link to="/CardapioDigital?visao=rede" className={`${cls} transition-colors hover:bg-surface`}>
                {texto}
                <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
              </Link>
            ) : <p className={cls}>{texto}</p>;
          })()}

          <section className="space-y-3" aria-labelledby="canais-unidades">
            <SectionTitle id="canais-unidades" titulo="Por unidade" />
            <div className="flex flex-col gap-2 clg:flex-row clg:items-center clg:justify-between">
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 csm:flex-wrap csm:overflow-visible" role="group" aria-label="Filtrar unidades">
                {FILTROS_LISTA.map((f) => (
                  <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => mudar("filtro", f.id, "todas")}
                    className={`${CHIP} ${filtro === f.id ? CHIP_ATIVO : CHIP_INATIVO}`}>
                    {f.rotulo} · {contagem[f.id] || 0}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-ink-2">
                <span className="whitespace-nowrap">Ordenar por</span>
                <select value={ordem} onChange={(e) => mudar("ordem", e.target.value, "rs")}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink csm:flex-none">
                  {ORDENS.map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)}
                </select>
              </label>
            </div>
            {visiveis.length === 0 ? (
              <EmptyState cartao icone="filter_alt_off" titulo="Nenhuma unidade neste filtro"
                texto="Nenhuma unidade se encaixa agora." acao={{ rotulo: "Ver todas", onClick: () => mudar("filtro", "todas", "todas") }} />
            ) : (
              <div className={LISTA}>
                <div className={`hidden ${CABECALHO_LISTA} ${GRADE}`} aria-hidden="true">
                  <span>Unidade</span><span className="text-right">Faturamento</span><span className="text-right">Robô</span>
                  <span>Cardápio</span><span>Sinal</span><span />
                </div>
                <ul data-canais-lista>
                  {(verTodas ? visiveis : visiveis.slice(0, PRIMEIRAS)).map((u) => <LinhaUnidade key={u.evo} u={u} voltarPara={`/CanaisVenda${location.search}`} />)}
                </ul>
                {!verTodas && visiveis.length > PRIMEIRAS && (
                  <button type="button" onClick={() => setVerTodas(true)}
                    className="flex min-h-12 w-full items-center justify-center gap-1 border-t border-surface-line text-sm font-semibold text-brand hover:bg-surface">
                    Ver as outras {visiveis.length - PRIMEIRAS}
                    <MaterialIcon icon="expand_more" size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </section>

          <details className={`group ${CARTAO} py-1 csm:py-1`}>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-semibold text-ink">Da conversa e da visita até a venda<MaterialIcon icon="expand_more" size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
            <div className="grid gap-x-8 gap-y-5 pb-4 pt-2 cmd:grid-cols-2">
              <section aria-labelledby="funil-robo">
                <h2 id="funil-robo" className={H3_CARTAO}>Robô no WhatsApp</h2>
                <ul className="mt-1">
                  <Passo rotulo="Pessoas que escreveram" valor={n(a.robo_contatos)} antes={n(p?.robo_contatos)} />
                  <Passo rotulo="Compraram depois" valor={n(a.robo_compraram)} antes={n(p?.robo_compraram)} />
                  <Passo rotulo="Conversão" valor={convA === null ? "—" : formatPct(convA)} antes={convP === null ? "—" : formatPct(convP)} ultimo />
                </ul>
              </section>
              <section aria-labelledby="funil-cardapio">
                <h2 id="funil-cardapio" className={H3_CARTAO}>Cardápio digital</h2>
                <ul className="mt-1">
                  <Passo rotulo="Visitas (1 por aparelho por dia)" valor={n(a.visitas)} antes={n(p?.visitas)} />
                  <Passo rotulo="Pedidos montados" valor={n(a.pedidos_enviados)} antes={n(p?.pedidos_enviados)} />
                  <Passo rotulo="Chegaram no WhatsApp" valor={n(a.pedidos_chegaram)} antes={n(p?.pedidos_chegaram)} />
                  <Passo rotulo="Viraram venda" valor={n(a.pedidos_viraram_venda)} antes={n(p?.pedidos_viraram_venda)} />
                  <Passo rotulo="Conversão" valor={cardA === null ? "—" : formatPct(cardA)} antes={cardP === null ? "—" : formatPct(cardP)} ultimo />
                </ul>
                <p className="mt-2 text-sm text-ink-3">
                  Das {n(a.vendas_cardapio)} vendas do cardápio, o robô fechou {n(a.vendas_cardapio_robo)} e a franqueada lançou as outras.
                </p>
              </section>
            </div>
          </details>

          <details className={`group ${CARTAO} py-1 text-sm text-ink-2 csm:py-1`}>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-ink">Como cada número é contado<MaterialIcon icon="expand_more" size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
            <ul className="mt-1 list-disc pb-4 space-y-1.5 pl-5">
              <li><b>Cada venda conta uma vez, num canal só</b> (pela data da venda). <b>Cardápio</b>: a venda do mesmo telefone lançada até 72 h depois de um pedido do cardápio chegar no WhatsApp, fechada pelo robô ou à mão (o pedido veio pronto do cardápio). <b>Robô</b>: venda que o robô lançou e não veio do cardápio. <b>À mão</b>: o resto.</li>
              <li><b>Pessoas que escreveram</b>: telefones diferentes que mandaram mensagem à unidade no período (disparo da franqueada não entra), sem quem mandou pedido do cardápio. <b>Compraram</b>: venda do mesmo telefone, de qualquer origem, lançada depois da 1ª mensagem e dentro do período.</li>
              <li><b>Visitas</b>: o mesmo celular ou computador conta uma vez por dia em cada unidade, mesmo que abra o link várias vezes (voltar do WhatsApp ou do Instagram abre de novo); sem os testes. Dois aparelhos iguais no mesmo dia podem contar como um. <b>Conversão do cardápio</b>: pedidos que viraram venda ÷ visitas (por unidade, só com {MIN_VISITAS_CONVERSAO}+ visitas). <b>Pedidos montados</b>: pedidos enviados pelo cardápio; <b>chegaram</b>: o código #PED- apareceu numa mensagem recebida pela unidade. Se o cliente apagar o código, o pedido não é contado.</li>
              <li><b>Sinais</b>: cardápio ligado há {DIAS_LIGADO_SEM_VISITA}+ dias sem visita; {MIN_VISITAS_SEM_PEDIDO}+ visitas e nenhum pedido; {MIN_PEDIDOS}+ pedidos montados sem chegar no WhatsApp; {MIN_PEDIDOS}+ pedidos que chegaram sem venda; conversão do robô {QUEDA_CONVERSAO_PP}+ pontos e {Math.round(QUEDA_CONVERSAO_REL * 100)}%+ abaixo do período anterior (com {MIN_CONTATOS_ROBO}+ pessoas nos dois).</li>
              <li>Comparação, como nas outras telas: <b>7 dias</b> contra os 7 antes e <b>este mês</b> contra o mesmo trecho do mês anterior, os dois cortados na mesma hora de agora (hoje ainda está em andamento); <b>mês anterior</b> contra o mês antes dele, inteiros. &quot;Novo&quot; = não havia nada (ou menos de 1/4 de agora) para comparar. As datas exatas ficam na linha de cima, ao lado do período. Venda com data futura (o robô grava a data da entrega) só entra quando a data chega.</li>
              <li>&quot;Compraram&quot; inclui cliente antigo que escreveu e comprou de novo: mede a conversa que vira venda, não só cliente novo.</li>
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
