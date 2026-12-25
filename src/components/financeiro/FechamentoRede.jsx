import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { getFinanceiroRede } from "@/entities/all";
import { getUltimasConversasCs } from "@/entities/csMural";
import { notaCsPorUnidade } from "@/lib/csMural";
import { formatBRLInteger, formatPct } from "@/lib/formatters";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { linkFicha, nomeCurto } from "@/lib/networkOverview";
import { CARTAO, CARTAO_CLICAVEL, CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import {
  ORDEM_LISTAS, aplicarLista, cfgDaLista, contarListas, deltaPct, diasAtraso, infoMesSeguinte,
  pendenciasDaLinha, resumoFechamento, rotuloMesVerba, rotulosPeriodo, textoSemVerba,
} from "@/lib/fechamentoRede";

/**
 * Aba "Fechamento do mês" do Financeiro (admin).
 *
 * Uma consulta só (get_financeiro_rede): antes a tela baixava 13 meses de vendas da rede
 * inteira no navegador para montar esta mesma tabela. Regras em lib/fechamentoRede.js.
 */

// Grade da tabela no desktop; no celular cada linha vira cartão empilhado.
// Última coluna em largura fixa (não auto): cabeçalho e linhas são grades separadas.
const GRID = "clg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.2fr)_11.5rem]";

// Decisão 7: todo link para a Ficha leva state {from, label} — sem isso a Ficha caía no
// padrão "← Unidades" e quem veio do Financeiro perdia o mês/lista em que estava (achado
// MÉDIO, 26/09).
function linkDaLinha(evo, location) {
  const { to, state } = linkFicha(evo, { from: location.pathname + location.search, label: "Fechamento do mês" });
  return { to, state, label: "Abrir ficha →" };
}

// "Mais venderam" tem a rede inteira: mostra as primeiras e o resto sob demanda.
const PRIMEIRAS = 15;

// A RPC ainda não aplicada no banco responde PGRST202 / "Could not find the function".
function rpcAusente(e) {
  const code = e?.code || "";
  const msg = String(e?.message || "");
  return code === "PGRST202" || code === "42883" || /could not find the function/i.test(msg);
}

// "CS 27/10, volta 10/11: Sogro, tudo parado", ou o aviso de que ninguém conversou ainda.
function LinhaNotaCs({ nota }) {
  if (!nota) return <span className="mt-1 block text-sm font-semibold text-warn-ink">Sem conversa do CS registrada</span>;
  return (
    <span className="mt-1 line-clamp-2 text-sm text-ink-2" title={nota.texto}>
      <span className="font-semibold">CS {nota.data}{nota.voltaEm ? `, volta ${nota.voltaEm}` : ""}:</span> {nota.texto || "conversa registrada"}
    </span>
  );
}

// Número do mês. Com `to` ou `onClick` o cartão inteiro é o alvo (seta no canto).
function Cartao({ titulo, periodo, valor, children, to, onClick, apertado }) {
  const abre = !!(to || onClick);
  const cls = `flex w-full min-w-0 flex-col text-left ${abre ? CARTAO_CLICAVEL : CARTAO} ${apertado ? "ring-1 ring-brand-dark" : ""}`;
  const dentro = (
    <>
      <span className="flex items-start justify-between gap-1 text-sm font-semibold text-ink-3">
        <span className="min-w-0">{titulo}{periodo && <span className="block font-normal">{periodo}</span>}</span>
        {abre && <MaterialIcon icon="chevron_right" size={20} className="-mr-1.5 shrink-0" aria-hidden="true" />}
      </span>
      <span className="mt-1 block font-plus-jakarta text-xl font-extrabold tabular-nums text-ink csm:text-2xl">{valor}</span>
      <span className="mt-0.5 block text-sm text-ink-2">{children}</span>
    </>
  );
  if (to) return <Link to={to} className={cls}>{dentro}</Link>;
  if (onClick) return <button type="button" onClick={onClick} aria-pressed={!!apertado} className={cls}>{dentro}</button>;
  return <div className={cls}>{dentro}</div>;
}

const varia = (pct, periodo) =>
  pct === null ? (
    <>Sem base em {periodo?.mesAnterior ?? "outro mês"}</>
  ) : (
    <>
      <span className={`font-semibold ${pct < 0 ? "text-err" : "text-ok-ink"}`}>{formatPct(pct, { sinal: true })}</span> contra {periodo?.comparacao}
    </>
  );

const LINHA_RECEBER = "flex min-h-11 items-center gap-2 text-sm text-ink-2";

// #34: link "Resultado" da linha (Fechamento → Por unidade), levando o MÊS junto —
// diferente de "Abrir ficha →" (linkDaLinha acima), que vai para a Ficha da unidade.
function linkResultado(evo, mes) {
  const params = new URLSearchParams({ tab: "porunidade", franchise: evo, mes });
  return `/Financeiro?${params.toString()}`;
}

export default function FechamentoRede({ mes, mesAtual, onVerMensalidades }) {
  // #19: "Cobrar em Mensalidades →" e o link do cabeçalho de vencidas levam já filtrados
  // (?situacao=vencido), em vez de cair na lista inteira das 66 unidades.
  const onVerVencidas = () => onVerMensalidades("vencido");
  const location = useLocation();
  const mountedRef = useRef(true);
  const [linhas, setLinhas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [lista, setLista] = useState("caiu");
  const [verTodas, setVerTodas] = useState(false);
  // Última anotação do CS por unidade (feedback do Celso, 27/10/2026): sem ela a lista de
  // quedas repetia para ele unidades que ele já tinha conversado. Falha aqui não derruba a tela.
  const [notasCs, setNotasCs] = useState(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const carregar = useCallback(
    async (signal) => {
      setCarregando(true);
      setErro(null);
      try {
        const dados = await getFinanceiroRede(mes, { signal });
        if (!mountedRef.current || signal?.aborted) return;
        setLinhas(dados);
      } catch (e) {
        if (!mountedRef.current || signal?.aborted || e?.name === "AbortError") return;
        console.error("Erro ao carregar fechamento da rede:", e);
        setErro(
          rpcAusente(e)
            ? { ausente: true, texto: "Os números desta aba aparecem assim que a atualização do sistema for concluída. As mensalidades já funcionam." }
            : { ausente: false, texto: safeErrorMessage(e, "Não foi possível carregar o fechamento do mês.") }
        );
      } finally {
        if (mountedRef.current && !signal?.aborted) setCarregando(false);
      }
    },
    [mes]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    carregar(ctrl.signal);
    return () => ctrl.abort();
  }, [carregar]);

  useEffect(() => {
    let vivo = true;
    getUltimasConversasCs()
      .then((ev) => { if (vivo) setNotasCs(notaCsPorUnidade(ev)); })
      .catch((e) => console.error("Erro ao carregar as anotações do CS:", e));
    return () => { vivo = false; };
  }, []);

  const resumo = useMemo(() => resumoFechamento(linhas), [linhas]);
  const periodo = useMemo(() => rotulosPeriodo(linhas[0]), [linhas]);
  const contagens = useMemo(() => contarListas(linhas), [linhas]);
  const visiveis = useMemo(() => aplicarLista(linhas, lista), [linhas, lista]);
  const ehMesAtual = mes === mesAtual;

  if (carregando) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 clg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl motion-reduce:animate-none" />
          ))}
        </div>
        <Skeleton className="h-10 w-full max-w-md rounded-full motion-reduce:animate-none" />
        <Skeleton className="h-80 rounded-2xl motion-reduce:animate-none" />
      </div>
    );
  }

  if (erro) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-surface-line bg-white px-4 py-12 text-center">
        <MaterialIcon icon="cloud_off" size={40} className="text-ink-3" aria-hidden="true" />
        <p className="font-plus-jakarta text-base font-bold text-ink">
          {erro.ausente ? "O fechamento do mês ainda não está disponível" : "Não deu para carregar o fechamento"}
        </p>
        <p className="max-w-md text-sm text-ink-2">{erro.texto}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => carregar()}
            className="min-h-10 rounded-xl border border-surface-line bg-white px-4 text-sm font-semibold text-ink-2 hover:bg-surface"
          >
            Tentar de novo
          </button>
          <button
            type="button"
            onClick={() => onVerMensalidades()}
            className="min-h-10 px-2 text-sm font-semibold text-brand-dark hover:underline"
          >
            Ver mensalidades →
          </button>
        </div>
      </div>
    );
  }

  if (linhas.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-surface-line bg-white px-4 py-12 text-center">
        <MaterialIcon icon="event_busy" size={36} className="text-ink-3" aria-hidden="true" />
        <p className="font-plus-jakarta text-base font-bold text-ink">Nada para fechar neste mês</p>
        <p className="max-w-sm text-sm text-ink-2">Nenhuma unidade com venda neste mês. Escolha outro mês no seletor acima.</p>
      </div>
    );
  }

  const deltaRede = resumo.deltaPct;
  const topConfirmar = resumo.naoConfirmadasAntigas !== null ? resumo.topAntigas : resumo.topNaoConfirmadas;
  // Mês PRINCIPAL = sempre o do calendário (decisão 2) — mesmo texto que Hoje/Unidades/
  // Marketing usam para "não pagou a verba de X" (achado MÉDIO, 26/09: divergia do mês-alvo).
  // rotuloMesVerba/textoSemVerba/infoMesSeguinte leem as linhas CRUAS (marketing_month/
  // marketing_target_month), nunca um objeto já transformado.
  const mesVerbaRotulo = rotuloMesVerba(linhas);
  const infoSeguinte = infoMesSeguinte(linhas);
  const cfgLista = cfgDaLista(linhas, lista);
  // #22: cartão "Pedidos à fábrica" só aparece quando a RPC nova está aplicada
  // (resumo.poAmount !== null) — sem ela, a grade volta a ter 3 cartões.
  const temPedidos = resumo.poAmount !== null;

  return (
    <div className="space-y-5">
      {/* Resumo: 2 por linha no celular, 4 no computador. */}
      <div className="grid grid-cols-2 gap-3 clg:grid-cols-4">
        <Cartao titulo="Vendas da rede" periodo={periodo?.resumo} valor={formatBRLInteger(resumo.receita)}>
          {varia(deltaRede, periodo)}
        </Cartao>

        {/* Só com a RPC que devolve os pedidos (resumo.poAmount !== null). */}
        {temPedidos && (
          <Cartao titulo="Pedidos à fábrica" periodo={periodo?.resumo} valor={formatBRLInteger(resumo.poAmount)} to="/PurchaseOrders">
            {varia(resumo.poDeltaPct, periodo)}
          </Cartao>
        )}

        {/* 7+ dias = pendência de verdade; a venda de hoje sem confirmar é normal. */}
        <Cartao
          titulo="Vendas sem confirmar"
          periodo={resumo.naoConfirmadasAntigas !== null ? "há mais de 7 dias" : undefined}
          valor={resumo.naoConfirmadasAntigas ?? resumo.naoConfirmadas}
          apertado={lista === "confirmar"}
          onClick={() => setLista("confirmar")}
        >
          {topConfirmar ? `${nomeCurto(topConfirmar.franchise_name)} tem ${topConfirmar.n}` : "Nenhuma parada"}
        </Cartao>

        <div className={`${CARTAO} min-w-0 pb-1 csm:pb-1.5`}>
          <p className="text-sm font-semibold text-ink-3">A receber das unidades</p>
          {resumo.mensalidadesVencidas > 0 ? (
            <button
              type="button"
              onClick={onVerVencidas}
              title={resumo.maisAntigaVencida ? `A mais antiga há ${diasAtraso(resumo.maisAntigaVencida.dueDate)} dias (${nomeCurto(resumo.maisAntigaVencida.franchise_name)})` : undefined}
              className={`${LINHA_RECEBER} w-full text-left hover:underline`}
            >
              <span className="min-w-0 flex-1">
                <strong className="text-err">{resumo.mensalidadesVencidas}</strong> {resumo.mensalidadesVencidas === 1 ? "mensalidade vencida" : "mensalidades vencidas"}
                {resumo.valorVencidas > 0 && <> · {formatBRLInteger(resumo.valorVencidas)}</>}
              </span>
              <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
            </button>
          ) : (
            <p className={LINHA_RECEBER}>Mensalidades em dia</p>
          )}
          {resumo.semVerba > 0 && ehMesAtual ? (
            // Marketing só filtra pelo mês do calendário: em mês passado o link prometeria a lista de outro mês.
            <Link to="/Marketing?tab=investimento&filtro=sem_verba" className={`${LINHA_RECEBER} border-t border-surface-line hover:underline`}>
              <span className="min-w-0 flex-1" title={textoSemVerba(resumo.semVerba, linhas)}><strong className="text-ink">{resumo.semVerba}</strong> sem a verba{mesVerbaRotulo ? ` de ${mesVerbaRotulo}` : ""}</span>
              <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
            </Link>
          ) : (
            <p className={`${LINHA_RECEBER} border-t border-surface-line`}>
              {resumo.semVerba > 0 ? textoSemVerba(resumo.semVerba, linhas) : `Todas pagaram a verba${mesVerbaRotulo ? ` de ${mesVerbaRotulo}` : ""}`}
            </p>
          )}
          {/* Só nos últimos 5 dias do mês: informação neutra sobre a verba do mês seguinte. */}
          {infoSeguinte && <p className="pb-2 text-sm text-ink-3">{infoSeguinte.texto}</p>}
        </div>
      </div>

      {/* Chips */}
      <div className="space-y-2">
        <div role="group" aria-label="Listas" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 csm:flex-wrap csm:overflow-visible">
          {ORDEM_LISTAS.map((k) => {
            const ativo = lista === k;
            // "Mais venderam" (F5): chip sem contador útil (é só a contagem de quem
            // vendeu, não informa nada) — mudança #39.
            const chip = cfgDaLista(linhas, k).chip;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={ativo}
                onClick={() => setLista(k)}
                className={`${CHIP} ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`}
              >
                {k === "vendeu" ? chip : `${chip} · ${contagens[k] ?? 0}`}
              </button>
            );
          })}
        </div>
        <p className="px-1 text-sm text-ink-3">{cfgLista.nota}</p>
      </div>

      {/* Tabela */}
      <div className="overflow-hidden rounded-2xl border border-surface-line bg-white">
        {visiveis.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <MaterialIcon icon="check_circle" size={32} className="text-ok" aria-hidden="true" />
            <p className="text-base font-semibold text-ink">{cfgLista.vazio}</p>
          </div>
        ) : (
          <>
            <div
              className={`hidden gap-3 border-b border-surface-line bg-surface-2 px-5 py-3 text-xs font-bold uppercase tracking-wide text-ink-3 clg:grid ${GRID}`}
            >
              <span>Unidade</span>
              <span>{periodo?.colunaAtual}</span>
              <span>{periodo?.colunaAnterior}</span>
              <span>Diferença</span>
              <span>A confirmar</span>
              <span className="sr-only">Ação</span>
            </div>
            <div className="divide-y divide-surface-line">
              {(verTodas ? visiveis : visiveis.slice(0, PRIMEIRAS)).map((r) => {
                const d = deltaPct(r) === null ? null : formatPct(deltaPct(r), { sinal: true, casas: 0 });
                const pend = pendenciasDaLinha(r);
                const acao = linkDaLinha(r.franchise_id, location);
                const corDelta = deltaPct(r) === null ? "text-ink-3" : deltaPct(r) < 0 ? "text-err" : "text-ok-ink";
                const resultado = linkResultado(r.franchise_id, mes);
                const notaCs = lista === "caiu" && notasCs ? <LinhaNotaCs nota={notasCs.get(r.franchise_id)} /> : null;
                return (
                  <div key={r.franchise_id}>
                    {/* Celular e tablet: a linha abre a ficha; "Resultado" leva o mês junto. */}
                    <div className="flex items-center gap-2 py-2 pl-4 pr-3 csm:pl-5 clg:hidden">
                      <Link to={acao.to} state={acao.state} className="min-w-0 flex-1 py-1">
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 font-semibold text-ink">
                            {nomeCurto(r.franchise_name)}
                            {!r.is_active && <span className="font-normal text-ink-3"> · encerrada</span>}
                          </span>
                          {d && <span className={`shrink-0 text-sm font-semibold ${corDelta}`}>{d}</span>}
                        </span>
                        <span className="block text-sm tabular-nums text-ink-2">
                          {formatBRLInteger(r.rev_month)}, antes {formatBRLInteger(r.rev_prev_same)}
                        </span>
                        {pend.length > 0 && <span className="block text-sm font-semibold text-warn-ink">{pend.join(" · ")}</span>}
                        {notaCs}
                      </Link>
                      <Link to={resultado} aria-label={`Resultado do mês de ${nomeCurto(r.franchise_name)}`} className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm font-semibold text-brand-dark hover:underline">
                        Resultado
                      </Link>
                    </div>

                    {/* Desktop: colunas alinhadas com o cabeçalho. */}
                    <div className={`hidden gap-3 px-5 py-2 clg:grid clg:items-center ${GRID}`}>
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug text-ink">{nomeCurto(r.franchise_name)}</p>
                        {(r.owner_name || !r.is_active) && (
                          <p className="truncate text-sm text-ink-3">
                            {r.owner_name || ""}
                            {!r.is_active ? `${r.owner_name ? " · " : ""}encerrada` : ""}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold text-ink">{formatBRLInteger(r.rev_month)}</span>
                      <span className="text-ink-2">{formatBRLInteger(r.rev_prev_same)}</span>
                      {d ? (
                        <span className={`font-semibold ${corDelta}`}>{d}</span>
                      ) : (
                        <span className="text-ink-3" title="Sem base para comparar (vendia menos de R$ 3 mil)">—</span>
                      )}
                      {pend.length ? (
                        <span className="text-sm font-semibold text-warn-ink">{pend.join(" · ")}</span>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                      <div className="flex items-center justify-self-end gap-3 whitespace-nowrap">
                        {/* #34: "Resultado" leva o mesmo mês do Fechamento; "Abrir ficha" vai
                            para a Ficha da unidade (telas diferentes, decisão 7). */}
                        <Link to={resultado} className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-dark hover:underline">
                          Resultado
                        </Link>
                        <Link to={acao.to} state={acao.state} className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-dark hover:underline">
                          {acao.label}
                        </Link>
                      </div>
                    </div>
                    {notaCs && <div className="hidden px-5 pb-3 clg:-mt-1 clg:block">{notaCs}</div>}
                  </div>
                );
              })}
            </div>
            {!verTodas && visiveis.length > PRIMEIRAS && (
              <button
                type="button"
                onClick={() => setVerTodas(true)}
                className="flex min-h-12 w-full items-center justify-center gap-1 border-t border-surface-line text-sm font-semibold text-brand hover:bg-surface"
              >
                Ver as outras {visiveis.length - PRIMEIRAS}
                <MaterialIcon icon="expand_more" size={18} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>

      {/* #22: sale_date futura fica fora do mês sem aviso nenhum (7 casos medidos em
          26/09) — só aparece quando a RPC nova está aplicada e há pelo menos 1 caso. */}
      {resumo.vendasFuturas > 0 && (
        <p className="px-1 text-sm text-ink-3">
          {resumo.vendasFuturas} {resumo.vendasFuturas === 1 ? "venda com data futura não entra" : "vendas com data futura não entram"} no mês (conferir com a unidade).
        </p>
      )}

      {/* #34: o link de rodapé "Ver o resultado de uma unidade →" saiu — cada linha já tem
          o link "Resultado" acima, levando o mês junto. */}
      <p className="px-1 text-sm text-ink-3">
        Vendas da rede = produtos + frete − desconto, de {resumo.unidades} unidades.
      </p>
    </div>
  );
}
