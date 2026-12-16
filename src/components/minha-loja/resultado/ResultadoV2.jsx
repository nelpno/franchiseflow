// S17.1 (28/09/2026): tela nova do Resultado (Gestão › Resultado), SÓ com a chave ui_v2.
// Com a chave desligada o TabResultado renderiza a tela de sempre e este arquivo nem roda.
// Os números vêm prontos de montarResultadoMes (src/lib/monthlyReport.js) — o MESMO modelo
// do PDF. Contrato do dinheiro: docs/claude/sobrou-no-mes.md (caixa puro, "a receber" entra).
import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import MaterialIcon from "@/components/ui/MaterialIcon";
import ExportButtons from "@/components/shared/ExportButtons";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatBRL, formatBRLCompactResultado } from "@/lib/formatters";
import { getCategoryMeta, ehEstoqueInicial } from "@/lib/expenseCategories";
import { textoComparacaoSobrou, blocosDoResultado, fraseDeCada100, chaveDoGrupoDeGasto } from "@/lib/resultadoTela";
import { buildProductsExportRows, productsExportColumns, produtosComPercentual } from "@/lib/productsExport";
import { nomeArquivo } from "@/lib/exportSheet";
import { limitesDoMes, validarPeriodo, rotuloPeriodo } from "@/lib/periodoProdutos";
import { CARTAO, H2, TOM_ATENCAO, BTN_SECUNDARIO, BTN_PRIMARIO } from "@/components/shared/adminUi";
import DinheiroDoDono from "@/components/minha-loja/resultado/DinheiroDoDono";
import { registrarEvento } from "@/lib/telemetria";

const LBL = "text-xs font-bold uppercase tracking-wide text-ink-3";
const CAP = "text-xs text-ink-3";
const VAL = "font-plus-jakarta font-bold tabular-nums text-ink";
const LISTA = "divide-y divide-surface-line rounded-2xl border border-surface-line bg-white";
const LINHA = "flex items-center gap-3 px-4 py-3";

// "neste mês" × "neste período" (Desde o início / Personalizado).
const noRecorte = (modelo) => (modelo.periodo ? "neste período" : "neste mês");

function Barra({ pct, cor }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-line">
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}


// --------------------------------------------------------------- escolha do período
// Pedido do Alex (13/10/2026): "período total ou de tal a tal data", como no dashboard antigo.
const MODOS = [
  { modo: "mes", rotulo: "Mês" },
  { modo: "total", rotulo: "Desde o início" },
  { modo: "personalizado", rotulo: "Personalizado" },
];

function EscolhaPeriodo({ modo, onEscolherModo }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label="Período">
      {MODOS.map((m) => {
        const ativo = m.modo === modo;
        return (
          <button
            key={m.modo}
            type="button"
            onClick={() => onEscolherModo(m.modo)}
            aria-pressed={ativo}
            className={`min-h-[44px] rounded-lg px-1.5 text-sm leading-tight ${ativo ? "bg-white font-semibold text-ink shadow-sm" : "font-medium text-ink-2 hover:text-ink"}`}
          >
            {m.rotulo}
          </button>
        );
      })}
    </div>
  );
}

// --------------------------------------------------------------- topo: Sobrou, Entrou × Saiu
function Topo({ modelo, monthLabel, isCurrentMonth, onPrevMonth, onNextMonth, onBaixarRelatorio, gerandoRelatorio, onEscolherModo, onAbrirPersonalizado }) {
  const { sobrou, entrou, saiu, nomeMes, comparacao, diaCorte, periodo, estoqueInicial } = modelo;
  const maior = Math.max(entrou, saiu, 1);
  const positivo = sobrou >= 0;
  const modo = periodo?.modo || "mes";
  return (
    <section className={`${CARTAO} space-y-4`} aria-label={periodo ? "Sobrou no período" : "Sobrou no mês"}>
      {onEscolherModo && <EscolhaPeriodo modo={modo} onEscolherModo={onEscolherModo} />}

      {!periodo ? (
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onPrevMonth} aria-label="Mês anterior" title="Mês anterior"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 hover:bg-surface">
            <MaterialIcon icon="chevron_left" size={22} aria-hidden="true" />
          </button>
          <h2 className="font-plus-jakarta text-base font-bold capitalize text-ink" aria-live="polite">{monthLabel}</h2>
          <button type="button" onClick={onNextMonth} disabled={isCurrentMonth} aria-label="Próximo mês" title="Próximo mês"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 hover:bg-surface disabled:opacity-40">
            <MaterialIcon icon="chevron_right" size={22} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex min-h-11 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
          <h2 className="font-plus-jakarta text-base font-bold text-ink" aria-live="polite">{periodo.rotulo}</h2>
          {modo === "personalizado" && onAbrirPersonalizado && (
            <button type="button" onClick={onAbrirPersonalizado}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-brand-dark hover:bg-surface">
              <MaterialIcon icon="event" size={18} aria-hidden="true" />
              Trocar datas
            </button>
          )}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-center lg:gap-10">
        <div className="flex flex-col gap-1">
          <span className={LBL}>{periodo ? "Sobrou no período" : `Sobrou em ${nomeMes}`}</span>
          <span className={`font-plus-jakarta text-4xl font-extrabold tabular-nums leading-tight lg:text-5xl ${positivo ? "text-ok-ink" : "text-err"}`}>
            {formatBRL(sobrou)}
          </span>
          {comparacao && <span className="text-sm text-ink-2">{textoComparacaoSobrou(comparacao, diaCorte)}</span>}
        </div>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3">
            <span className="text-sm text-ink-2">Entrou</span>
            <Barra pct={(entrou / maior) * 100} cor="bg-ok" />
            <span className={`${VAL} text-sm`}>{formatBRL(entrou)}</span>
          </div>
          <div className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3">
            <span className="text-sm text-ink-2">Saiu</span>
            <Barra pct={(saiu / maior) * 100} cor="bg-brand" />
            <span className={`${VAL} text-sm`}>{formatBRL(saiu)}</span>
          </div>
          <span className="text-sm text-ink-2">{fraseDeCada100({ entrou, sobrou }) || `O que entrou menos o que saiu ${periodo ? "no período" : "no mês"}.`}</span>
        </div>
      </div>

      {estoqueInicial > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-surface px-3 py-2.5 text-sm text-ink-2" role="note">
          <MaterialIcon icon="storefront" size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
          <span className="min-w-0">
            <strong className="font-semibold text-ink">Estoque inicial: {formatBRL(estoqueInicial)}</strong> (pedido de abertura, com o frete).
            Foi pago com o investimento inicial, então fica fora do Sobrou.
          </span>
        </p>
      )}

      {periodo && <p className={CAP}>O relatório em PDF sai por mês: escolha Mês para baixar.</p>}
      {!periodo && onBaixarRelatorio && (
        <button type="button" onClick={onBaixarRelatorio} disabled={gerandoRelatorio} className={`${BTN_SECUNDARIO} min-h-[44px] w-full md:w-auto`}>
          <MaterialIcon icon="picture_as_pdf" size={18} aria-hidden="true" />
          {gerandoRelatorio ? "Gerando relatório..." : "Baixar relatório do mês (PDF)"}
        </button>
      )}
    </section>
  );
}

// --------------------------------------------------------------- aviso do pedido à fábrica
function AvisoFabrica({ aviso, naoConferido }) {
  if (naoConferido) {
    return (
      <p className={`${CAP} flex items-center gap-1.5`} role="status">
        <MaterialIcon icon="info" size={16} aria-hidden="true" />
        Não foi possível conferir os pedidos à fábrica agora: o Sobrou pode ainda não ter a compra que está a caminho.
      </p>
    );
  }
  if (!aviso) return null;
  const { aCaminho, semGasto } = aviso;
  return (
    <div className={`${TOM_ATENCAO} flex items-start gap-3`} role="status">
      <MaterialIcon icon="local_shipping" size={22} className="mt-0.5 shrink-0 text-warn-ink" aria-hidden="true" />
      <div className="space-y-1 text-sm text-ink">
        {aCaminho.n > 0 && (
          <p>
            <strong>{aCaminho.n === 1 ? "1 pedido à fábrica" : `${aCaminho.n} pedidos à fábrica`} ainda não {aCaminho.n === 1 ? "entrou" : "entraram"} como gasto</strong>{" "}
            ({formatBRL(aCaminho.valor)}). {aCaminho.n === 1 ? "Ele entra" : "Eles entram"} sozinho{aCaminho.n === 1 ? "" : "s"} quando chegar{aCaminho.n === 1 ? "" : "em"}, e o Sobrou vai baixar.
          </p>
        )}
        {semGasto.n > 0 && (
          <p>
            <strong>{semGasto.n === 1 ? "1 pedido entregue" : `${semGasto.n} pedidos entregues`} neste mês sem o gasto lançado</strong>{" "}
            ({formatBRL(semGasto.valor)}). Confira em Gastos do mês e, se não estiver lá, fale com a Maxi.
          </p>
        )}
      </div>
    </div>
  );
}

// --------------------------------------------------------------- A conta (Entrou − Saiu = Sobrou)
// 08/12/2026 (Nelson: "mais simples e fácil para quem não entende de gestão"): os blocos "De onde
// veio" e "Para onde foi" viraram UMA conta lida de cima para baixo, como a de padaria. Cada
// linha do Saiu abre os gastos dela: as franqueadas tocavam nas linhas e nada acontecia
// (`clique_sem_resposta` na tela, 60 dias).
function LinhaConta({ rotulo, detalhe, valor, negativo = false, forte = false }) {
  return (
    <div className="flex items-baseline gap-3 py-1.5">
      <div className="min-w-0 flex-1">
        <span className={`text-sm ${forte ? "font-semibold text-ink" : "text-ink"}`}>{rotulo}</span>
        {detalhe && <span className={`${CAP} block`}>{detalhe}</span>}
      </div>
      <span className={`${VAL} shrink-0 text-sm ${negativo ? "!text-brand-dark" : ""}`}>
        {negativo ? `- ${formatBRL(Math.abs(valor))}` : formatBRL(valor)}
      </span>
    </div>
  );
}

function GrupoSaiu({ grupo, entrou, itens }) {
  const [aberto, setAberto] = useState(false);
  const pct = entrou > 0 ? Math.round((grupo.valor / entrou) * 100) : null;
  const detalhe = [
    grupo.chave === "__fabrica__" && grupo.pedidos > 0 ? `${grupo.pedidos} pedido${grupo.pedidos === 1 ? "" : "s"}, com frete` : null,
    grupo.chave === "__taxas__" ? "cobradas pela maquininha" : null,
    pct !== null ? `R$ ${pct} de cada R$ 100 que entraram` : null,
  ].filter(Boolean).join(" · ");
  const temItens = itens.length > 0;
  const cabeca = (
    <>
      <div className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-1 text-sm text-ink">
          {grupo.rotulo}
          {temItens && <MaterialIcon icon={aberto ? "expand_less" : "expand_more"} size={18} className="text-ink-3" aria-hidden="true" />}
        </span>
        {detalhe && <span className={`${CAP} block`}>{detalhe}</span>}
      </div>
      <span className={`${VAL} shrink-0 text-sm !text-brand-dark`}>- {formatBRL(grupo.valor)}</span>
    </>
  );
  return (
    <div>
      {temItens ? (
        <button
          type="button"
          onClick={() => {
            if (!aberto) { try { registrarEvento("resultado_saiu_aberto"); } catch { /* telemetria não derruba */ } }
            setAberto((v) => !v);
          }}
          aria-expanded={aberto}
          className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-baseline gap-3 rounded-lg px-2 py-1.5 hover:bg-surface">
          {cabeca}
        </button>
      ) : (
        <div className="flex items-baseline gap-3 py-1.5">{cabeca}</div>
      )}
      {aberto && (
        <ul className="mb-1.5 ml-1 border-l-2 border-surface-line pl-3">
          {itens.map((e) => (
            <li key={e.id} className="flex items-baseline gap-2 py-1 text-xs text-ink-2">
              <span className="w-11 shrink-0 tabular-nums">{e.expense_date ? format(parseISO(e.expense_date), "dd/MM") : "—"}</span>
              <span className="min-w-0 flex-1 truncate">{e.description || getCategoryMeta(e.category).label}</span>
              <span className="shrink-0 tabular-nums">{formatBRL(e.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ContaDoMes({ modelo, despesas }) {
  const { entrou, saiu, sobrou, deOndeVeio, paraOndeFoi, mes } = modelo;
  const positivo = sobrou >= 0;
  const temRobo = mes.porOrigem.robo.n > 0;
  // Itens de cada linha do Saiu (mesma chave do modelo; estoque inicial fica fora, como no Sobrou).
  const itensPorGrupo = {};
  for (const e of despesas || []) {
    if (ehEstoqueInicial(e)) continue;
    const k = chaveDoGrupoDeGasto(e);
    (itensPorGrupo[k] = itensPorGrupo[k] || []).push(e);
  }
  return (
    <section className="flex flex-col gap-2.5" aria-label="A conta">
      <h2 className={H2}>A conta {modelo.periodo ? "do período" : "do mês"}</h2>
      <div className="overflow-hidden rounded-2xl border border-surface-line bg-white">
        {/* ENTROU */}
        <div className="px-4 pb-2 pt-3.5 sm:px-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-ok-ink">
              <MaterialIcon icon="arrow_upward" size={16} aria-hidden="true" />
              Entrou
            </span>
            <span className={`${VAL} text-base !text-ok-ink`}>{formatBRL(entrou)}</span>
          </div>
          <div className="mt-1 divide-y divide-surface-line/70">
            {deOndeVeio.map((l) => (
              <LinhaConta
                key={l.chave}
                rotulo={{ descontos: "Descontos que você deu", frete: "Frete cobrado do cliente" }[l.chave] || l.rotulo}
                detalhe={
                  l.chave === "vendas"
                    ? `${l.n} venda${l.n === 1 ? "" : "s"}${l.n > 0 ? ` · cada uma em média ${formatBRL(mes.valorMedio)}` : ""}`
                    : l.chave === "frete" ? `${l.n} entrega${l.n === 1 ? "" : "s"}` : null
                }
                valor={l.valor}
                negativo={l.valor < 0}
              />
            ))}
          </div>
          {mes.vendas > 0 && (
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 pb-1 text-xs text-ink-3">
              {temRobo && <span className="tabular-nums">Robô {formatBRL(mes.porOrigem.robo.valor)}</span>}
              {temRobo && <span className="tabular-nums">Você lançou {formatBRL(mes.porOrigem.manual.valor)}</span>}
              {mes.porPagamento.slice(0, 4).map((p) => (
                <span key={p.rotulo} className="tabular-nums">{p.rotulo} {formatBRL(p.valor)}</span>
              ))}
            </div>
          )}
        </div>

        {/* SAIU */}
        <div className="border-t border-surface-line px-4 pb-2 pt-3.5 sm:px-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-brand-dark">
              <MaterialIcon icon="arrow_downward" size={16} aria-hidden="true" />
              Saiu
            </span>
            <span className={`${VAL} text-base !text-brand-dark`}>- {formatBRL(saiu)}</span>
          </div>
          <div className="mt-1 divide-y divide-surface-line/70">
            {paraOndeFoi.length === 0 && <p className="py-1.5 text-sm text-ink-3">Nenhum gasto {noRecorte(modelo)}.</p>}
            {paraOndeFoi.map((g) => (
              <GrupoSaiu key={g.chave} grupo={g} entrou={entrou} itens={itensPorGrupo[g.chave] || []} />
            ))}
          </div>
        </div>

        {/* SOBROU */}
        <div className={`border-t-2 px-4 py-3.5 sm:px-5 ${positivo ? "border-ok/30 bg-ok-soft" : "border-err/30 bg-err-soft"}`}>
          <div className="flex items-baseline justify-between gap-3">
            <span className={`text-sm font-bold uppercase tracking-wide ${positivo ? "text-ok-ink" : "text-err"}`}>
              {positivo ? "= Sobrou" : "= Faltou"}
            </span>
            <span className={`font-plus-jakarta text-xl font-extrabold tabular-nums ${positivo ? "text-ok-ink" : "text-err"}`}>
              {formatBRL(Math.abs(sobrou))}
            </span>
          </div>
        </div>
      </div>
      <p className={CAP}>Venda ainda a receber já conta. O que está no estoque não entra na conta.</p>
    </section>
  );
}

// --------------------------------------------------------------- Mais vendidos
function MaisVendidos({ modelo, monthLabel, carregarProdutosDoPeriodo, nomeUnidade }) {
  const top = modelo.maisVendidos;
  const [todos, setTodos] = useState(false);
  return (
    <section className="flex flex-col gap-2.5" aria-label="Mais vendidos">
      <div className="flex items-baseline justify-between">
        <h2 className={H2}>Mais vendidos</h2>
        <span className={CAP}>em unidades</span>
      </div>
      <div className={LISTA}>
        {top.length === 0 && <p className="px-4 py-3 text-sm text-ink-3">Sem vendas {noRecorte(modelo)}.</p>}
        {top.map((p, i) => (
          <div key={p.name} className={LINHA}>
            <span className="w-5 font-plus-jakarta font-extrabold tabular-nums text-ink-3">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{p.name}</span>
            <span className={`${VAL} text-sm`}>{p.quantity.toLocaleString("pt-BR")}</span>
          </div>
        ))}
        {(modelo.produtos.length > 0 || carregarProdutosDoPeriodo) && (
          <button type="button" onClick={() => setTodos(true)} className="flex min-h-[44px] w-full items-center justify-between px-4 text-sm font-semibold text-brand-dark hover:bg-surface">
            {modelo.produtos.length > 0 ? `Ver todos os produtos (${modelo.produtos.length})` : "Ver outro período"}
            <MaterialIcon icon="arrow_forward" size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <VendasPorProduto
        open={todos}
        onOpenChange={setTodos}
        produtos={modelo.produtos}
        chave={modelo.chave}
        limites={modelo.limites}
        monthLabel={monthLabel}
        carregarProdutosDoPeriodo={carregarProdutosDoPeriodo}
        nomeUnidade={nomeUnidade}
      />
    </section>
  );
}

// --------------------------------------------------------------- Vendas por produto (todos)
// Pedido de Bragança (28/09/2026): vendas por produto no período = o mês do Resultado.
// 30/09/2026 (mesma unidade): período de data a data. Abre no mês; "Ver período" busca as
// vendas daquele intervalo (carregarProdutosDoPeriodo, em TabResultado) e a planilha sai dele.
// 13/10/2026: com o Resultado em "Desde o início"/"Personalizado", abre nas datas do período
// (`limites`) em vez do mês.
function VendasPorProduto({ open, onOpenChange, produtos, chave, limites, monthLabel, carregarProdutosDoPeriodo, nomeUnidade }) {
  const mes = limites || limitesDoMes(chave);
  const chaveAbertura = limites ? `${limites.de}|${limites.ate}` : chave;
  const [de, setDe] = useState(mes.de);
  const [ate, setAte] = useState(mes.ate);
  const [periodo, setPeriodo] = useState(null); // { de, ate, produtos } quando não é o mês
  const [buscando, setBuscando] = useState(false);
  const pedidoRef = useRef(0);

  // Mudou o mês do Resultado (ou reabriu): volta para o mês.
  useEffect(() => {
    pedidoRef.current += 1;
    setDe(mes.de);
    setAte(mes.ate);
    setPeriodo(null);
    setBuscando(false);
  }, [chaveAbertura, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const verPeriodo = async () => {
    // As datas de abertura (o mês ou o período do Resultado, que pode passar de 1 ano) já
    // estão na tela: volta para elas sem buscar nem validar o teto.
    if (de === mes.de && ate === mes.ate) {
      setPeriodo(null);
      return;
    }
    const erro = validarPeriodo(de, ate);
    if (erro) {
      toast.error(erro);
      return;
    }
    const pedido = ++pedidoRef.current;
    setBuscando(true);
    try {
      const lista = await carregarProdutosDoPeriodo(de, ate);
      if (pedido !== pedidoRef.current) return;
      setPeriodo({ de, ate, produtos: lista });
    } catch (err) {
      if (pedido !== pedidoRef.current) return;
      console.error("Erro ao buscar vendas por produto do período:", err);
      toast.error("Não foi possível buscar esse período. Confira sua internet e tente de novo.");
    } finally {
      if (pedido === pedidoRef.current) setBuscando(false);
    }
  };

  const ativos = periodo ? periodo.produtos : produtos;
  const rotulo = periodo ? rotuloPeriodo(periodo.de, periodo.ate) : monthLabel;
  const lista = produtosComPercentual(ativos);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1rem)] flex-col p-4 sm:w-full sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta">Vendas por produto</DialogTitle>
        </DialogHeader>
        {carregarProdutosDoPeriodo && (
          <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink-3">
              De
              <input
                type="date"
                value={de}
                max={ate || undefined}
                onChange={(e) => setDe(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-surface-line bg-white px-3 text-sm font-normal text-ink"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink-3">
              Até
              <input
                type="date"
                value={ate}
                min={de || undefined}
                onChange={(e) => setAte(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-surface-line bg-white px-3 text-sm font-normal text-ink"
              />
            </label>
            <button type="button" onClick={verPeriodo} disabled={buscando} className={`${BTN_SECUNDARIO} col-span-2 min-h-11 sm:col-span-1`}>
              {buscando ? "Buscando..." : "Ver período"}
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={CAP}>
            <span className={periodo ? "" : "capitalize"}>{rotulo}</span> · valor = quantidade × preço do item (sem frete e desconto)
          </p>
          <ExportButtons
            data={buildProductsExportRows(ativos, { includeTotalsRow: true })}
            columns={productsExportColumns(ativos)}
            filename={nomeArquivo("vendas-por-produto", nomeUnidade, periodo ? `${periodo.de} a ${periodo.ate}` : limites ? `${limites.de} a ${limites.ate}` : chave)}
            title={`Vendas por produto${nomeUnidade ? ` — ${nomeUnidade}` : ""} (${rotulo})`}
            evento="planilha_produtos"
            nomeAba="Produtos"
          />
        </div>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {lista.length === 0 && <p className="px-1 py-6 text-center text-sm text-ink-3">Sem vendas nesse período.</p>}
          <table className={`w-full text-sm ${lista.length === 0 ? "hidden" : ""}`}>
            <thead>
              <tr className="text-left text-xs text-ink-3">
                <th className="px-1 py-2 font-semibold">Produto</th>
                <th className="px-1 py-2 text-right font-semibold">Qtd</th>
                <th className="px-1 py-2 text-right font-semibold">Valor</th>
                <th className="px-1 py-2 text-right font-semibold">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-line">
              {lista.map((p) => (
                <tr key={p.name}>
                  <td className="px-1 py-2 text-ink">{p.name}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-ink">{p.quantity.toLocaleString("pt-BR")}</td>
                  <td className="whitespace-nowrap px-1 py-2 text-right tabular-nums text-ink">{formatBRL(p.revenue)}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-ink-3">{p.pct.toFixed(0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------------- O que mudou
function OQueMudou({ modelo, mostrarDica }) {
  const { oQueMudou, comparacao } = modelo;
  if (!comparacao || oQueMudou.length === 0) return null;
  const caiu = oQueMudou.some((p) => p.agora < p.antes);
  return (
    <section className={`${CARTAO} grid gap-3 xl:grid-cols-[240px_repeat(3,minmax(0,1fr))] xl:items-center xl:gap-6`} aria-label="O que mudou">
      <div>
        <h2 className="font-plus-jakarta text-base font-bold text-ink">O que mudou</h2>
        <p className={CAP}>
          em relação a {comparacao.mesAnterior}{comparacao.mesmoTrecho ? `, até o dia ${modelo.diaCorte}` : ""}, em unidades
        </p>
      </div>
      {oQueMudou.map((p) => {
        const subiu = p.agora > p.antes;
        return (
          <div key={p.nome} className="flex items-center justify-between gap-2 xl:flex-col xl:items-start xl:gap-0.5">
            <span className="min-w-0 truncate text-sm font-semibold text-ink">{p.nome}</span>
            <span className={`${VAL} text-sm ${subiu ? "!text-ok-ink" : "!text-brand-dark"}`}>
              {p.antes.toLocaleString("pt-BR")} → {p.agora.toLocaleString("pt-BR")} {subiu ? "↑" : "↓"}
            </span>
          </div>
        );
      })}
      {caiu && mostrarDica && (
        <p className={`${CAP} xl:col-span-4`}>Caiu? Chame quem comprava esse produto em Meus clientes.</p>
      )}
    </section>
  );
}

// --------------------------------------------------------------- Estoque
function Estoque({ estoque, paradosCount, onClickEstoque }) {
  const conteudo = (
    <>
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-2">
        <MaterialIcon icon="inventory_2" size={22} aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <div className="text-sm font-semibold text-ink">{formatBRL(estoque.vendaPotencial)} em estoque</div>
        <div className={CAP}>
          a preço de venda · custou {formatBRL(estoque.custoTotal)}
          {Number.isFinite(estoque.markupMedioPct) && estoque.custoTotal > 0 ? ` · markup médio ${estoque.markupMedioPct >= 0 ? "+" : ""}${estoque.markupMedioPct}%` : ""}
          {estoque.qtdProdutosAtivos > 0 ? ` · ${estoque.qtdProdutosAtivos} produtos ativos` : ""}
          {paradosCount > 0 ? ` · ${paradosCount} parado${paradosCount > 1 ? "s" : ""} há 28+ dias` : ""}
        </div>
      </div>
      {onClickEstoque && <span className="shrink-0 text-sm font-bold text-brand">Estoque ›</span>}
    </>
  );
  return onClickEstoque ? (
    <button type="button" onClick={onClickEstoque} className={`${CARTAO} flex w-full items-center gap-3.5 hover:bg-surface`}>
      {conteudo}
    </button>
  ) : (
    <div className={`${CARTAO} flex items-center gap-3.5`}>{conteudo}</div>
  );
}

// --------------------------------------------------------------- Quanto sobrou por mês
function SobrouPorMes({ modelo, onIrParaMes }) {
  const { porMes, ano, periodo } = modelo;
  const comDado = porMes.filter((m) => m.temDado);
  if (comDado.length < 2) return null;
  const maior = Math.max(...comDado.map((m) => Math.abs(m.sobrou)), 1);
  // Mês: sempre 6 barras. Período: 2 a 12 (os últimos 12 meses dele); com mais de 6 o valor em
  // cima da barra só aparece no computador (no celular não cabe).
  const muitas = porMes.length > 6;
  const cortado = periodo && periodo.mesesNoPeriodo > periodo.mesesNoGrafico;
  return (
    <section className="flex flex-col gap-2.5" aria-label="Quanto sobrou por mês">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={H2}>Quanto sobrou por mês</h2>
        <span className={CAP}>{periodo ? (cortado ? `últimos ${periodo.mesesNoGrafico} meses` : "no período") : ano.ano}</span>
      </div>
      <div
        className={`${CARTAO} grid h-[210px] items-end md:h-[250px] ${muitas ? "gap-1 md:gap-2" : "gap-2.5 md:gap-4"}`}
        style={{ gridTemplateColumns: `repeat(${porMes.length}, minmax(0, 1fr))` }}
      >
        {porMes.map((m) => {
          const altura = m.temDado ? Math.max(4, (Math.abs(m.sobrou) / maior) * 130) : 4;
          const cor = !m.temDado ? "bg-surface-line" : m.sobrou < 0 ? "bg-err/70" : m.atual ? "bg-ok" : "bg-brand-soft";
          return (
            <button
              key={m.chave}
              type="button"
              disabled={!onIrParaMes || !m.temDado || (m.atual && !periodo)}
              onClick={() => onIrParaMes(m.chave)}
              aria-label={`Ver ${m.rotulo}`}
              title={m.temDado && !(m.atual && !periodo) ? `Ver ${m.rotulo}` : undefined}
              className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg enabled:hover:bg-surface disabled:cursor-default"
            >
              <span className={`truncate text-[11px] tabular-nums ${muitas ? "hidden md:block" : ""} ${m.atual ? "font-extrabold text-ok-ink" : "text-ink-3"} ${m.sobrou < 0 ? "!text-err" : ""}`}>
                {m.temDado ? formatBRLCompactResultado(m.sobrou) : "—"}
              </span>
              <i className={`block w-full rounded-md ${cor}`} style={{ height: `${altura}px` }} aria-hidden="true" />
              <span className={`text-xs ${m.atual ? "font-bold text-ink" : "text-ink-3"}`}>{m.rotulo}</span>
            </button>
          );
        })}
      </div>
      {periodo && ano.mesesComDado >= 2 && (
        <span className={CAP}>
          No período: {formatBRL(ano.total)} {ano.total >= 0 ? "sobraram" : "de diferença"}.
          {ano.melhor ? ` Melhor mês: ${ano.melhor.rotulo} (${formatBRL(ano.melhor.valor)}).` : ""}
          {` ${ano.mesesAzul} de ${ano.mesesComDado} meses no azul · média de ${formatBRL(ano.media)} por mês.`}
          {periodo.modo === "personalizado" ? " Mês da ponta conta só os dias do período." : ""}
        </span>
      )}
      {!periodo && ano.mesesComDado >= 2 && (
        <span className={CAP}>
          No ano: {formatBRL(ano.total)} {ano.total >= 0 ? "sobraram" : "de diferença"}.
          {ano.melhorMes ? ` ${modelo.nomeMes.charAt(0).toUpperCase() + modelo.nomeMes.slice(1)} é o seu melhor mês até agora.` : ""}
          {!ano.melhorMes && ano.melhor ? ` Melhor mês: ${ano.melhor.rotulo} (${formatBRL(ano.melhor.valor)}).` : ""}
          {` ${ano.mesesAzul} de ${ano.mesesComDado} meses no azul · média de ${formatBRL(ano.media)} por mês.`}
        </span>
      )}
    </section>
  );
}

// --------------------------------------------------------------- Gastos do mês
function GastosDoMes({ despesas, onEditar, onExcluir, onRegistrarGasto, exportDespesas, emPeriodo = false }) {
  const titulo = emPeriodo ? "Gastos do período" : "Gastos do mês";
  return (
    <section className="flex flex-col gap-2.5" aria-label={titulo}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={H2}>{titulo}</h2>
        <div className="flex items-center gap-2">
          {despesas.length > 0 && <ExportButtons {...exportDespesas} />}
          <button type="button" onClick={onRegistrarGasto} className={`${BTN_PRIMARIO} min-h-[44px]`}>
            <MaterialIcon icon="add" size={18} aria-hidden="true" />
            Registrar gasto
          </button>
        </div>
      </div>
      <div className={LISTA}>
        {despesas.length === 0 && <p className="px-4 py-4 text-sm text-ink-3">Nenhum gasto {emPeriodo ? "neste período" : "neste mês"}.</p>}
        {despesas.map((exp) => {
          const meta = getCategoryMeta(exp.category);
          const auto = exp.source && exp.source !== "manual";
          const inicial = ehEstoqueInicial(exp);
          return (
            <div key={exp.id} className="flex items-center gap-2 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-ink">{exp.description || meta.label}</div>
                <div className={CAP}>
                  {exp.expense_date ? format(parseISO(exp.expense_date), emPeriodo ? "dd/MM/yy" : "dd/MM") : "—"}<span className="hidden md:inline"> · {meta.label}</span> · {inicial ? "investimento, fora do Sobrou" : auto ? "entra sozinho" : "você lançou"}
                </div>
              </div>
              <span className={`${VAL} shrink-0 text-sm`}>{formatBRL(exp.amount)}</span>
              <button type="button" onClick={() => onEditar(exp)} aria-label="Editar gasto" title="Editar"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface md:h-9 md:w-9">
                <MaterialIcon icon="edit" size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => onExcluir(exp.id)} aria-label="Excluir gasto" title="Excluir"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface hover:text-brand md:h-9 md:w-9">
                <MaterialIcon icon="delete" size={18} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// --------------------------------------------------------------- Histórico de ações
function Historico({ auditLogs }) {
  const [aberto, setAberto] = useState(false);
  if (!auditLogs?.length) return null;
  return (
    <section className={CARTAO}>
      <button type="button" onClick={() => setAberto((v) => !v)} className="flex min-h-[44px] w-full items-center justify-between">
        <span className="font-plus-jakarta text-base font-bold text-ink">Histórico de ações</span>
        <MaterialIcon icon={aberto ? "expand_less" : "expand_more"} size={20} className="text-ink-2" aria-hidden="true" />
      </button>
      {aberto && (
        <ul className="mt-2 space-y-2">
          {auditLogs.map((log) => (
            <li key={log.id} className="text-sm text-ink">
              <span className="font-semibold">{log.user_name || "Usuário"}</span>{" "}
              {{ create: "criou", update: "editou", delete: "excluiu" }[log.action] || log.action}{" "}
              {{ sale: "venda", expense: "gasto" }[log.entity_type] || log.entity_type}
              {log.details?.value && <span className="text-ink-2"> ({formatBRL(log.details.value)})</span>}
              {log.details?.amount && <span className="text-ink-2"> ({formatBRL(log.details.amount)})</span>}
              {log.details?.description && <span className="text-ink-2"> · {log.details.description}</span>}
              <span className={`block ${CAP}`}>
                {log.created_at ? format(parseISO(log.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// --------------------------------------------------------------- "+ Registrar gasto" (um botão só)
function EscolherGasto({ open, onOpenChange, onGasto, onCompra }) {
  const opcao = "flex w-full items-start gap-3 rounded-xl border border-surface-line bg-white p-4 text-left hover:bg-surface min-h-[64px]";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] p-4 sm:w-full sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta">Registrar gasto</DialogTitle>
        </DialogHeader>
        <div className="space-y-2.5">
          <button type="button" className={opcao} onClick={onGasto}>
            <MaterialIcon icon="receipt_long" size={22} className="mt-0.5 text-brand" aria-hidden="true" />
            <span>
              <span className="block text-sm font-semibold text-ink">Um gasto do dia a dia</span>
              <span className={CAP}>Embalagem, gás, entrega, aluguel, imposto...</span>
            </span>
          </button>
          <button type="button" className={opcao} onClick={onCompra}>
            <MaterialIcon icon="add_shopping_cart" size={22} className="mt-0.5 text-brand" aria-hidden="true" />
            <span>
              <span className="block text-sm font-semibold text-ink">Produto comprado fora da fábrica</span>
              <span className={CAP}>Para revender: entra no estoque e vira gasto junto.</span>
            </span>
          </button>
          <p className={CAP}>Pedido à fábrica não precisa: ele entra sozinho quando chega.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------------- tela
export default function ResultadoV2({
  modelo,
  hasData,
  monthLabel,
  isCurrentMonth,
  onPrevMonth,
  onNextMonth,
  onBaixarRelatorio,
  gerandoRelatorio,
  estoque,
  paradosCount,
  onClickEstoque,
  despesas,
  onEditarDespesa,
  onExcluirDespesa,
  onRegistrarGasto,
  onLancarCompra,
  exportDespesas,
  exportVendas,
  auditLogs,
  mostrarDicaClientes,
  pedidosNaoConferidos = false,
  carregarProdutosDoPeriodo,
  onEscolherModo,
  onAbrirPersonalizado,
  onIrParaMes,
  dono,
  nomeUnidade = "",
}) {
  const [escolhendo, setEscolhendo] = useState(false);
  const emPeriodo = !!modelo.periodo;
  const abrirEscolha = () => setEscolhendo(true);
  const topo = (
    <Topo
      modelo={modelo}
      monthLabel={monthLabel}
      isCurrentMonth={isCurrentMonth}
      onPrevMonth={onPrevMonth}
      onNextMonth={onNextMonth}
      onBaixarRelatorio={onBaixarRelatorio}
      gerandoRelatorio={gerandoRelatorio}
      onEscolherModo={onEscolherModo}
      onAbrirPersonalizado={onAbrirPersonalizado}
    />
  );
  const escolha = (
    <EscolherGasto
      open={escolhendo}
      onOpenChange={setEscolhendo}
      onGasto={() => { setEscolhendo(false); onRegistrarGasto(); }}
      onCompra={() => { setEscolhendo(false); onLancarCompra(); }}
    />
  );

  // P3 S17 (item 4): mês vazio troca SÓ os blocos do mês; o resto continua (resultadoTela.js).
  const blocos = blocosDoResultado({ hasData });
  const tem = (b) => blocos.includes(b);
  const estoqueCard = <Estoque estoque={estoque} paradosCount={paradosCount} onClickEstoque={onClickEstoque} />;

  return (
    <div className="space-y-6" data-resultado="v2">
      {topo}
      <AvisoFabrica aviso={modelo.avisoFabrica} naoConferido={pedidosNaoConferidos} />

      {tem("doMes") && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-5 [&>*]:min-w-0">
          <ContaDoMes modelo={modelo} despesas={despesas} />
          <MaisVendidos modelo={modelo} monthLabel={monthLabel} carregarProdutosDoPeriodo={carregarProdutosDoPeriodo} nomeUnidade={nomeUnidade} />
        </div>
      )}
      {tem("vazio") && (
        <div className={`${CARTAO} text-center`} data-bloco="vazio">
          <p className="text-base font-semibold text-ink">Nada lançado {emPeriodo ? "neste período" : "neste mês"}</p>
          <p className="mb-4 mt-1 text-sm text-ink-2">
            {emPeriodo ? "Escolha outras datas, lance uma venda ou registre um gasto." : "Lance a primeira venda do mês ou registre um gasto para ver quanto sobrou."}
          </p>
          <button type="button" onClick={abrirEscolha} className={`${BTN_PRIMARIO} min-h-[44px]`}>
            <MaterialIcon icon="add" size={18} aria-hidden="true" />
            Registrar gasto
          </button>
        </div>
      )}

      {tem("oQueMudou") && <OQueMudou modelo={modelo} mostrarDica={mostrarDicaClientes} />}

      {tem("estoque") && estoqueCard}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-5 [&>*]:min-w-0">
        {tem("porMes") && <SobrouPorMes modelo={modelo} onIrParaMes={onIrParaMes} />}
        {dono && <DinheiroDoDono {...dono} emPeriodo={emPeriodo} />}
      </div>

      <div className="[&>*]:min-w-0">
        {tem("gastos") && (
          <GastosDoMes
            despesas={despesas}
            onEditar={onEditarDespesa}
            onExcluir={onExcluirDespesa}
            onRegistrarGasto={abrirEscolha}
            exportDespesas={exportDespesas}
            emPeriodo={emPeriodo}
          />
        )}
      </div>

      {tem("planilhaVendas") && exportVendas && exportVendas.count > 0 && (
        <section className={`${CARTAO} flex flex-wrap items-center justify-between gap-3`} aria-label="Planilha das vendas">
          <div>
            <h2 className="font-plus-jakarta text-base font-bold text-ink">Planilha das vendas</h2>
            <p className={CAP}>{exportVendas.count} venda{exportVendas.count !== 1 ? "s" : ""} {emPeriodo ? "no período" : `em ${monthLabel}`}</p>
            {exportVendas.abas && <p className={CAP}>No Excel vão também o resumo e os gastos.</p>}
          </div>
          <ExportButtons
            data={exportVendas.data}
            columns={exportVendas.columns}
            filename={exportVendas.filename}
            title={exportVendas.title}
            evento={exportVendas.evento}
            nomeAba="Vendas"
            abas={exportVendas.abas}
          />
        </section>
      )}

      {tem("historico") && <Historico auditLogs={auditLogs} />}
      {escolha}
    </div>
  );
}
