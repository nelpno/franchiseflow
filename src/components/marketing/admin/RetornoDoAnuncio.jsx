// Retorno do anúncio (Marketing da equipe): uma frase da rede e, a um toque, a lista por unidade. Conta em src/lib/retornoVerba.js.
// Duas honestidades que ficam à vista: a venda é ligada ao CONTATO (recompra de quem um dia veio do anúncio também conta) e
// não dá para dizer de qual campanha veio, porque o nome da campanha não chega no contato.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getMarketingAttribution } from "@/entities/all";
import { CABECALHO_LISTA, CARTAO, CHIP, CHIP_ATIVO, CHIP_INATIVO, H3_CARTAO } from "@/components/shared/adminUi";
import ErrorState from "@/components/shared/ErrorState";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { nomeMes, somarMeses } from "@/lib/adminFormat";
import { formatBRL, formatBRLInteger, formatPct } from "@/lib/formatters";
import { MARKETING_TAX_PCT } from "@/lib/franchiseUtils";
import { nomeCurto } from "@/lib/networkOverview";
import { ORDENS_RETORNO, ordenarRetorno, resumoDoRetorno } from "@/lib/retornoVerba";
import { registrarEvento } from "@/lib/telemetria";

const GRADE = "clg:grid clg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_1.25rem] clg:items-center clg:gap-4";
const PRIMEIRAS = 15;
const qtd = (n) => n.toLocaleString("pt-BR");
const vendas = (n) => `${qtd(n)} ${n === 1 ? "venda" : "vendas"}`;
const custo = (v) => (v === null ? "sem venda" : v >= 100 ? formatBRLInteger(v) : formatBRL(v));

function useRetorno(mes, enabled = true) {
  return useQuery({
    queryKey: ["retorno-anuncio", mes],
    queryFn: ({ signal }) => getMarketingAttribution(mes, null, { signal }),
    select: resumoDoRetorno,
    enabled: enabled && !!mes,
    staleTime: 10 * 60 * 1000,
    placeholderData: keepPreviousData,
  });
}

function Linha({ u }) {
  return (
    <li className="border-t border-surface-line first:border-t-0">
      <Link to={`/Unidade?id=${encodeURIComponent(u.evo)}`} state={{ from: "/Marketing", label: "Marketing" }}
        className={`flex min-h-14 items-center gap-3 py-2.5 pl-4 pr-3 transition-colors hover:bg-surface csm:px-5 ${GRADE}`}>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{nomeCurto(u.nome)}</span>
          <span className="mt-0.5 block text-sm tabular-nums text-ink-2 clg:hidden">
            Anúncio {formatBRLInteger(u.verba)} · {custo(u.custoPorVenda)}{u.vendas > 0 && " por venda"}
          </span>
        </span>
        <span className="hidden text-right tabular-nums text-ink-2 clg:block">{formatBRLInteger(u.verba)}</span>
        <span className="hidden text-right tabular-nums clg:block">
          <span className="block font-semibold text-ink">{formatBRLInteger(u.receita)}</span>
          <span className="block text-sm text-ink-3">{vendas(u.vendas)}</span>
        </span>
        <span className={`shrink-0 text-right font-semibold tabular-nums ${u.semRegistro ? "text-warn-ink" : u.baixo ? "text-err" : "text-ink"}`}>
          {formatBRL(u.porReal)}
          {(u.baixo || u.semRegistro) && <span className="block text-sm font-medium">{u.baixo ? "retorno baixo" : "sem registro"}</span>}
        </span>
        <span className="hidden text-right tabular-nums text-ink-2 clg:block">{custo(u.custoPorVenda)}</span>
        <span className="hidden text-right tabular-nums text-ink-2 clg:block">{qtd(u.novos)}</span>
        <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
      </Link>
    </li>
  );
}

export default function RetornoDoAnuncio({ mesAtual }) {
  // Até o dia 14 a verba do mês já entrou e a venda ainda não: abre no mês fechado, senão todo começo de mês parece queda.
  const [mes, setMes] = useState(() => somarMeses(mesAtual, new Date().getDate() >= 15 ? 0 : -1));
  const parcial = mes === mesAtual;
  const [aberto, setAberto] = useState(false);
  const [filtro, setFiltro] = useState("todas");
  const [ordem, setOrdem] = useState("menor");
  const [verTodas, setVerTodas] = useState(false);
  const q = useRetorno(mes);
  // mês pela metade não se compara com mês inteiro
  const antes = useRetorno(somarMeses(mes, -1), !parcial).data?.rede;
  const d = q.data;
  const lista = useMemo(() => ordenarRetorno((d?.unidades || []).filter((u) => filtro === "todas" || u[filtro]), ordem), [d, filtro, ordem]);
  const visiveis = verTodas ? lista : lista.slice(0, PRIMEIRAS);
  const r = d?.rede;

  return (
    <section className={CARTAO} aria-labelledby="retorno-anuncio">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="retorno-anuncio" className={H3_CARTAO}>Retorno do anúncio</h2>
        <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês do retorno"
          className="h-11 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink">
          {[0, -1, -2, -3, -4].map((n) => {
            const m = somarMeses(mesAtual, n);
            return <option key={m} value={m}>{n === 0 ? "Este mês" : nomeMes(m, { maiuscula: true })}</option>;
          })}
        </select>
      </div>

      {q.isError && !d ? (
        <ErrorState texto="Confira a internet e tente de novo." onTentarNovamente={q.refetch} />
      ) : !d ? (
        <Skeleton className="mt-3 h-16 rounded-xl motion-reduce:animate-none" />
      ) : r.porReal === null ? (
        <p className="mt-2 text-sm text-ink-2">Nenhuma verba confirmada em {nomeMes(mes)}.</p>
      ) : (
        <div className={q.isPlaceholderData ? "opacity-60" : ""}>
          <p className="mt-2 text-base text-ink">
            Cada R$ 1 de anúncio {parcial ? "já voltou" : "voltou"} <strong className="tabular-nums">{formatBRL(r.porReal)}</strong> em venda.
            {" "}Cada venda custou <strong className="tabular-nums">{custo(r.custoPorVenda)}</strong>.
          </p>
          <p className="mt-1 text-sm tabular-nums text-ink-2">
            {formatBRLInteger(r.verba)} de anúncio viraram {formatBRLInteger(r.receita)} em {vendas(r.vendas)}
            {r.parteDaVenda !== null && `, ${formatPct(r.parteDaVenda, { casas: 0 })} do que a rede vendeu`}.
            {!parcial && antes?.porReal ? ` Em ${nomeMes(somarMeses(mes, -1))} tinha voltado ${formatBRL(antes.porReal)}.` : ""}
          </p>
          <button type="button" aria-expanded={aberto}
            onClick={() => { if (!aberto) registrarEvento("retorno_anuncio_aberto"); setAberto((v) => !v); }}
            className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-dark hover:underline">
            {aberto ? "Fechar a lista" : d.baixos ? `Ver por unidade (${d.baixos} com retorno baixo)` : "Ver por unidade"}
            <MaterialIcon icon={aberto ? "expand_less" : "expand_more"} size={18} aria-hidden="true" />
          </button>

          {aberto && (
            <div className="mt-2 space-y-3">
              <div className="flex flex-col gap-2 clg:flex-row clg:items-center clg:justify-between">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar unidades">
                  {[["todas", "Todas", d.unidades.length], ["baixo", "Retorno baixo", d.baixos], ["semRegistro", "Sem registro", d.semRegistro]]
                    .filter(([v, , n]) => v === "todas" || v === filtro || n > 0).map(([v, rotulo, n]) => (
                      <button key={v} type="button" aria-pressed={filtro === v} onClick={() => setFiltro(v)}
                        className={`${CHIP} ${filtro === v ? CHIP_ATIVO : CHIP_INATIVO}`}>{rotulo} · {n}</button>
                    ))}
                </div>
                <label className="flex items-center gap-2 text-sm text-ink-2">
                  <span className="whitespace-nowrap">Ordenar por</span>
                  <select value={ordem} onChange={(e) => setOrdem(e.target.value)}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink csm:flex-none">
                    {ORDENS_RETORNO.map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)}
                  </select>
                </label>
              </div>
              <p className="text-sm text-ink-2">
                {filtro === "semRegistro"
                  ? "O anúncio rodou e o robô não registrou ninguém. Ou o robô está desligado, ou o anúncio leva a outro WhatsApp. A venda pode existir sem aparecer aqui."
                  : `Metade da rede teve ${formatBRL(r.meio)} ou mais para cada R$ 1. Retorno baixo é menos da metade disso.`}
              </p>
              {lista.length === 0 ? (
                <p className="py-4 text-center text-sm text-ink-2">Nenhuma unidade neste filtro em {nomeMes(mes)}.</p>
              ) : (
                <div className="-mx-4 overflow-hidden border-y border-surface-line csm:-mx-5">
                  <div className={`hidden ${CABECALHO_LISTA} ${GRADE}`} aria-hidden="true">
                    <span>Unidade</span><span className="text-right">Anúncio</span><span className="text-right">Voltou</span>
                    <span className="text-right">Cada R$ 1</span><span className="text-right">Por venda</span><span className="text-right">Novos</span><span />
                  </div>
                  <ul>{visiveis.map((u) => <Linha key={u.evo} u={u} />)}</ul>
                  {visiveis.length < lista.length && (
                    <button type="button" onClick={() => setVerTodas(true)}
                      className="flex min-h-12 w-full items-center justify-center gap-1 border-t border-surface-line text-sm font-semibold text-brand hover:bg-surface">
                      Ver as outras {lista.length - PRIMEIRAS}
                      <MaterialIcon icon="expand_more" size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
              <p className="text-sm text-ink-3">
                Anúncio é a verba confirmada do mês, já sem os {MARKETING_TAX_PCT}% de imposto do Meta. Conta toda venda de quem um dia chegou pelo
                anúncio, também a recompra. <span className="hidden clg:inline">&quot;Novos&quot; são as pessoas que o anúncio trouxe no mês. </span>O sistema não sabe de qual campanha veio.
                {d.semVerba > 0 && ` ${d.semVerba === 1 ? "1 unidade sem verba ficou" : `${d.semVerba} unidades sem verba ficaram`} de fora.`}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
