// S17.1 (28/09/2026): tela nova do Resultado (Gestão › Resultado), SÓ com a chave ui_v2.
// Com a chave desligada o TabResultado renderiza a tela de sempre e este arquivo nem roda.
// Os números vêm prontos de montarResultadoMes (src/lib/monthlyReport.js) — o MESMO modelo
// do PDF. Contrato do dinheiro: docs/claude/sobrou-no-mes.md (caixa puro, "a receber" entra).
// 24/12/2026 (revisão com o uso real): uma linha só para mês, período e baixar (como em Vendas); a conta e os
// gastos na mesma coluna, os produtos na outra; linha de gasto e de dinheiro do dono abre ao toque.
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import MaterialIcon from "@/components/ui/MaterialIcon";
import AvisoLinha from "@/components/shared/AvisoLinha";
import ExportButtons from "@/components/shared/ExportButtons";
import MaisAcoesMenu from "@/components/shared/MaisAcoesMenu";
import { useExportar } from "@/components/shared/useExportar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { getCategoryMeta, ehEstoqueInicial } from "@/lib/expenseCategories";
import { textoComparacaoSobrou, blocosDoResultado, fraseDeCada100, chaveDoGrupoDeGasto } from "@/lib/resultadoTela";
import { buildProductsExportRows, productsExportColumns, produtosComPercentual } from "@/lib/productsExport";
import { nomeArquivo } from "@/lib/exportSheet";
import { limitesDoMes, validarPeriodo, rotuloPeriodo } from "@/lib/periodoProdutos";
import { CARTAO, H2, H3_CARTAO, LISTA, BTN_SECUNDARIO, BTN_PRIMARIO, LINK_ACAO } from "@/components/shared/adminUi";
import DinheiroDoDono from "@/components/minha-loja/resultado/DinheiroDoDono";
import { registrarEvento } from "@/lib/telemetria";

const LBL = "text-xs font-bold uppercase tracking-wide text-ink-3";
const CAP = "text-xs text-ink-3";
const VAL = "font-plus-jakarta font-bold tabular-nums text-ink";
const LINHAS = `${LISTA} divide-y divide-surface-line`;
const LINHA = "flex items-center gap-3 px-4 py-3";
// Linha que abre ao toque (gasto, "ver todos").
const LINHA_TOQUE = "flex w-full touch-manipulation items-center gap-3 px-4 text-left transition-colors active:bg-surface md:hover:bg-surface";

// "neste mês" × "neste período" (Desde o início / Personalizado).
const noRecorte = (modelo) => (modelo.periodo ? "neste período" : "neste mês");

function Barra({ pct, cor }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-line">
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

// --------------------------------------------------------------- mês, período e baixar
// Período total ou de data a data: pedido do Alex (13/10/2026). Em 24/12/2026 virou uma caixa só, igual à de
// Vendas: antes eram duas fileiras no celular e, no computador, as setas ficavam a 1.000 px uma da outra.
function BarraDoPeriodo({ modo, mes, isCurrentMonth, onPrevMonth, onNextMonth, onEscolherModo, baixar }) {
  const noMes = modo === "mes";
  const tom = (ativo) => (ativo ? "bg-brand-soft font-semibold text-brand-dark" : "font-medium text-ink-2 md:hover:bg-surface");
  // Fora do mês, a seta volta para o mês e já anda.
  const andar = (fn) => () => { if (!noMes) onEscolherModo?.("mes"); fn(); };
  const seta = "flex w-10 shrink-0 items-center justify-center rounded-[9px] transition-opacity active:bg-black/10 disabled:cursor-not-allowed disabled:opacity-30 md:hover:bg-black/5";
  const opcao = "shrink-0 touch-manipulation whitespace-nowrap rounded-[9px] px-3 text-sm transition-colors lg:px-4";
  return (
    <div className="flex items-center gap-2 md:justify-between">
      <div role="group" aria-label="Período" className="flex h-12 min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto rounded-xl border border-surface-line bg-white p-[3px] [scrollbar-width:none] md:h-11 md:flex-none">
        <div className={`flex flex-1 items-stretch rounded-[9px] transition-colors md:flex-none ${tom(noMes)}`}>
          <button type="button" onClick={andar(onPrevMonth)} aria-label="Mês anterior" title="Mês anterior" className={seta}>
            <MaterialIcon icon="chevron_left" size={20} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onEscolherModo?.("mes")} aria-pressed={noMes}
            className="flex-1 whitespace-nowrap px-1 text-center text-sm font-semibold tabular-nums md:min-w-[118px] lg:min-w-[128px]">
            <span className="md:hidden">{format(mes, "MMM/yy", { locale: ptBR }).replace(".", "")}</span>
            <span className="hidden first-letter:uppercase md:inline-block">{format(mes, "MMMM yyyy", { locale: ptBR })}</span>
          </button>
          <button type="button" onClick={andar(onNextMonth)} disabled={isCurrentMonth} aria-label="Próximo mês" title="Próximo mês" className={seta}>
            <MaterialIcon icon="chevron_right" size={20} aria-hidden="true" />
          </button>
        </div>
        {onEscolherModo && (
          <>
            <button type="button" onClick={() => onEscolherModo("total")} aria-pressed={modo === "total"} aria-label="Desde o início" title="Desde o início" className={`${opcao} ${tom(modo === "total")}`}>
              Tudo
            </button>
            <button type="button" onClick={() => onEscolherModo("personalizado")} aria-pressed={modo === "personalizado"} aria-label="Escolher as datas" title="De tal a tal data" className={`${opcao} ${tom(modo === "personalizado")}`}>
              Datas
            </button>
          </>
        )}
      </div>
      {baixar}
    </div>
  );
}

// Tudo o que se baixa desta tela, num botão só (antes: relatório no alto, gastos no meio, vendas no fim).
function Baixar({ onRelatorio, gerandoRelatorio, vendas, gastos, emPeriodo }) {
  const v = useExportar(vendas || {});
  const g = useExportar(gastos || {});
  const temVendas = (vendas?.count || 0) > 0;
  const temGastos = (gastos?.data?.length || 0) > 0;
  return (
    <MaisAcoesMenu
      rotulo="Baixar"
      icone="download"
      comTextoNoPC
      ocupado={gerandoRelatorio || v.ocupado || g.ocupado}
      actions={[
        onRelatorio && { label: "Relatório do mês (PDF)", icon: "picture_as_pdf", detalhe: "A conta, os mais vendidos e o anúncio", onClick: onRelatorio },
        (temVendas || temGastos) && { label: `Planilha do ${emPeriodo ? "período" : "mês"} (Excel)`, icon: "download", detalhe: "Resumo, vendas e gastos", onClick: v.excel },
        temVendas && { label: "Vendas (PDF)", icon: "picture_as_pdf", onClick: v.pdf },
        temGastos && { label: "Gastos (PDF)", icon: "picture_as_pdf", onClick: g.pdf },
      ]}
    />
  );
}

// --------------------------------------------------------------- topo: Sobrou, Entrou × Saiu
function Topo({ modelo }) {
  const { sobrou, entrou, saiu, nomeMes, comparacao, diaCorte, periodo, estoqueInicial } = modelo;
  const maior = Math.max(entrou, saiu, 1);
  const positivo = sobrou >= 0;
  const linhas = [
    { rotulo: "Entrou", valor: entrou, cor: "bg-ok" },
    { rotulo: "Saiu", valor: saiu, cor: "bg-brand" },
  ];
  return (
    <section className={`${CARTAO} space-y-4`} aria-label={periodo ? "Sobrou no período" : "Sobrou no mês"}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-center lg:gap-10">
        <div className="flex flex-col gap-1">
          <span className={LBL} aria-live="polite">{positivo ? "Sobrou" : "Faltou"} {periodo ? `· ${periodo.rotulo}` : `em ${nomeMes}`}</span>
          <span className={`font-plus-jakarta text-4xl font-extrabold tabular-nums leading-tight lg:text-5xl ${positivo ? "text-ok-ink" : "text-err"}`}>
            {formatBRL(Math.abs(sobrou))}
          </span>
          {comparacao && <span className="text-sm text-ink-2">{textoComparacaoSobrou(comparacao, diaCorte, sobrou)}</span>}
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            {linhas.map((l) => (
              <React.Fragment key={l.rotulo}>
                <span className="text-sm text-ink-2">{l.rotulo}</span>
                <Barra pct={(l.valor / maior) * 100} cor={l.cor} />
                <span className={`${VAL} text-right text-sm`}>{formatBRL(l.valor)}</span>
              </React.Fragment>
            ))}
          </div>
          <p className="text-sm text-ink-2">{fraseDeCada100({ entrou, sobrou }) || `O que entrou menos o que saiu ${periodo ? "no período" : "no mês"}.`}</p>
        </div>
      </div>

      {estoqueInicial > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm text-ink-2" role="note">
          <MaterialIcon icon="storefront" size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
          <span className="min-w-0">
            <strong className="font-semibold text-ink">Estoque inicial: {formatBRL(estoqueInicial)}</strong> (pedido de abertura, com o frete).
            Foi pago com o investimento inicial, então fica fora do Sobrou.
          </span>
        </p>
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
  if (!aviso || (!aviso.aCaminho.n && !aviso.semGasto.n)) return null;
  const { aCaminho, semGasto } = aviso;
  const um = aCaminho.n === 1;
  return (
    <div className={LINHAS} role="status">
      {aCaminho.n > 0 && (
        <AvisoLinha
          tom="atencao"
          icone="local_shipping"
          titulo={`${um ? "1 pedido à fábrica" : `${aCaminho.n} pedidos à fábrica`} a caminho: ${formatBRL(aCaminho.valor)}`}
          detalhe={um ? "Quando chegar, ele entra sozinho nos gastos e o Sobrou baixa." : "Quando chegarem, eles entram sozinhos nos gastos e o Sobrou baixa."}
        />
      )}
      {semGasto.n > 0 && (
        <AvisoLinha
          tom="atencao"
          icone="receipt_long"
          titulo={`${semGasto.n === 1 ? "1 pedido entregue" : `${semGasto.n} pedidos entregues`} sem o gasto lançado: ${formatBRL(semGasto.valor)}`}
          detalhe="Confira em Gastos do mês. Se não estiver lá, fale com a Maxi."
        />
      )}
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

function GrupoSaiu({ grupo, entrou, itens, onEditar }) {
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
          className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] touch-manipulation items-baseline gap-3 rounded-lg px-2 py-1.5 transition-colors active:bg-surface md:hover:bg-surface">
          {cabeca}
        </button>
      ) : (
        <div className="flex items-baseline gap-3 py-1.5">{cabeca}</div>
      )}
      {aberto && (
        <ul className="mb-1.5 ml-1 border-l-2 border-surface-line pl-3">
          {itens.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => onEditar(e)} title="Abrir este gasto"
                className="flex min-h-10 w-full touch-manipulation items-center gap-2 rounded-lg px-1 text-left text-xs text-ink-2 active:bg-surface md:hover:bg-surface">
                <span className="w-9 shrink-0 tabular-nums">{e.expense_date ? format(parseISO(e.expense_date), "dd/MM") : "—"}</span>
                <span className="min-w-0 flex-1 truncate">{e.description || getCategoryMeta(e.category).label}</span>
                <span className="shrink-0 tabular-nums">{formatBRL(e.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Uma quebra do Entrou por linha, com nome: antes robô, você, Pix e dinheiro vinham na mesma fileira e
// pareciam uma soma só.
function Quebra({ rotulo, itens }) {
  return (
    <p className="text-xs leading-relaxed text-ink-3">
      {rotulo}:{" "}
      {itens.map(([nome, valor], i) => (
        <React.Fragment key={nome}>
          <span className="whitespace-nowrap tabular-nums">{nome} {formatBRL(valor)}{i < itens.length - 1 && " ·"}</span>{" "}
        </React.Fragment>
      ))}
    </p>
  );
}

function ContaDoMes({ modelo, despesas, onEditar }) {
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
                    ? `${l.n} venda${l.n === 1 ? "" : "s"}${l.n > 0 ? `, média de ${formatBRL(mes.valorMedio)}` : ""}`
                    : l.chave === "frete" ? `${l.n} entrega${l.n === 1 ? "" : "s"}` : null
                }
                valor={l.valor}
                negativo={l.valor < 0}
              />
            ))}
          </div>
          {mes.vendas > 0 && (
            <div className="mt-1.5 space-y-0.5 pb-1.5">
              {temRobo && <Quebra rotulo="Quem vendeu" itens={[["robô", mes.porOrigem.robo.valor], ["você", mes.porOrigem.manual.valor]]} />}
              <Quebra rotulo="Como pagaram" itens={mes.porPagamento.slice(0, 4).map((p) => [p.rotulo === "PIX" ? "Pix" : p.rotulo, p.valor])} />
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
              <GrupoSaiu key={g.chave} grupo={g} entrou={entrou} itens={itensPorGrupo[g.chave] || []} onEditar={onEditar} />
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
      <div className={LINHAS}>
        {top.length === 0 && <p className="px-4 py-3 text-sm text-ink-3">Sem vendas {noRecorte(modelo)}.</p>}
        {top.map((p, i) => (
          <div key={p.name} className={LINHA}>
            <span className="w-5 font-plus-jakarta font-extrabold tabular-nums text-ink-3">{i + 1}</span>
            <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">{nomeProduto(p.name)}</span>
            <span className={`${VAL} text-sm`}>{p.quantity.toLocaleString("pt-BR")}</span>
          </div>
        ))}
        {(modelo.produtos.length > 0 || carregarProdutosDoPeriodo) && (
          <button type="button" onClick={() => setTodos(true)} className={`${LINHA_TOQUE} min-h-12 justify-between text-sm font-semibold text-brand-dark`}>
            {modelo.produtos.length > 0 ? `Ver todos os produtos (${modelo.produtos.length})` : "Ver outro período"}
            <MaterialIcon icon="chevron_right" size={20} aria-hidden="true" />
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
                  <td className="px-1 py-2 text-ink">{nomeProduto(p.name)}</td>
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
function OQueMudou({ modelo, comLink }) {
  const { oQueMudou, comparacao } = modelo;
  if (!comparacao || oQueMudou.length === 0) return null;
  const caiu = oQueMudou.some((p) => p.agora < p.antes);
  return (
    <section className={`${CARTAO} space-y-3`} aria-label="O que mudou">
      <div>
        <h2 className={H3_CARTAO}>O que mudou</h2>
        <p className={CAP}>
          Unidades, de {comparacao.mesAnterior} para {modelo.nomeMes}{comparacao.mesmoTrecho ? `, até o dia ${modelo.diaCorte}` : ""}
        </p>
      </div>
      <ul className="space-y-2.5">
        {oQueMudou.map((p) => {
          const subiu = p.agora > p.antes;
          return (
            <li key={p.nome} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-sm font-semibold leading-snug text-ink">{nomeProduto(p.nome)}</span>
              <span className={`${VAL} inline-flex shrink-0 items-center gap-0.5 text-sm ${subiu ? "!text-ok-ink" : "!text-brand-dark"}`}>
                {p.antes.toLocaleString("pt-BR")} → {p.agora.toLocaleString("pt-BR")}
                <MaterialIcon icon={subiu ? "arrow_upward" : "arrow_downward"} size={16} aria-label={subiu ? "subiu" : "caiu"} />
              </span>
            </li>
          );
        })}
      </ul>
      {caiu && comLink && (
        <Link to="/MyContacts?aba=hoje" className={`${LINK_ACAO} -mb-2`}>
          Ver quem chamar hoje
          <MaterialIcon icon="chevron_right" size={20} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

// --------------------------------------------------------------- Estoque
function Estoque({ estoque, paradosCount, onClickEstoque }) {
  const partes = [`custou ${formatBRL(estoque.custoTotal)}`];
  if (paradosCount > 0) partes.push(`${paradosCount} parado${paradosCount > 1 ? "s" : ""} há mais de 28 dias`);
  return (
    <section className={LISTA} aria-label="Estoque">
      <AvisoLinha
        tom="neutro"
        icone="inventory_2"
        titulo={`${formatBRL(estoque.vendaPotencial)} em estoque`}
        detalhe={`A preço de venda (${partes[0]})${partes[1] ? ` · ${partes[1]}` : ""}`}
        onClick={onClickEstoque || undefined}
      />
    </section>
  );
}

// --------------------------------------------------------------- Quanto sobrou por mês
// Em reais inteiros ("7.870"), não "R$ 7,87k": quem não é de planilha lê direto.
const reaisInteiros = (v) => Math.round(v).toLocaleString("pt-BR");

function SobrouPorMes({ modelo, onIrParaMes }) {
  const { porMes, ano, periodo } = modelo;
  const comDado = porMes.filter((m) => m.temDado);
  if (comDado.length < 2) return null;
  const maior = Math.max(...comDado.map((m) => Math.abs(m.sobrou)), 1);
  // Mês: sempre 6 barras. Período: 2 a 12 (os últimos 12 meses dele); com mais de 6 o valor em
  // cima da barra só aparece no computador (no celular não cabe).
  const muitas = porMes.length > 6;
  const cortado = periodo && periodo.mesesNoPeriodo > periodo.mesesNoGrafico;
  const total = ano.mesesComDado >= 2
    ? `${periodo ? "No período" : "No ano"} ${ano.total >= 0 ? "sobraram" : "faltaram"} ${formatBRL(Math.abs(ano.total))}, média de ${formatBRL(ano.media)} por mês.`
    : null;
  return (
    <section className="flex flex-col gap-2.5" aria-label="Quanto sobrou por mês">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className={H2}>Quanto sobrou por mês</h2>
        <span className={`${CAP} shrink-0`}>{periodo ? (cortado ? `últimos ${periodo.mesesNoGrafico} meses` : "no período") : ano.ano}, em R$</span>
      </div>
      <div className={`${CARTAO} space-y-3`}>
        <div
          className={`grid h-[178px] items-end ${muitas ? "gap-1 md:gap-2" : "gap-2 md:gap-4"}`}
          style={{ gridTemplateColumns: `repeat(${porMes.length}, minmax(0, 1fr))` }}
        >
          {porMes.map((m) => {
            const altura = m.temDado ? Math.max(4, (Math.abs(m.sobrou) / maior) * 130) : 4;
            // Verde = sobrou, vermelho = faltou; o mês em tela é o verde cheio.
            const cor = !m.temDado ? "bg-surface-line" : m.sobrou < 0 ? "bg-err/70" : m.atual ? "bg-ok" : "bg-ok/25";
            const abre = onIrParaMes && m.temDado && !(m.atual && !periodo);
            return (
              <button
                key={m.chave}
                type="button"
                disabled={!abre}
                onClick={() => onIrParaMes(m.chave)}
                aria-label={`${abre ? "Ver " : ""}${m.rotulo}: ${m.temDado ? `R$ ${reaisInteiros(m.sobrou)}` : "sem lançamento"}`}
                title={abre ? `Ver ${m.rotulo}` : undefined}
                className="flex h-full min-w-0 touch-manipulation flex-col items-center justify-end gap-1.5 rounded-lg enabled:active:bg-surface enabled:md:hover:bg-surface disabled:cursor-default"
              >
                <span className={`whitespace-nowrap text-xs tabular-nums ${muitas ? "hidden md:block" : ""} ${m.atual ? "font-bold text-ok-ink" : "text-ink-2"} ${m.sobrou < 0 ? "!text-err" : ""}`}>
                  {m.temDado ? reaisInteiros(m.sobrou) : "—"}
                </span>
                <i className={`block w-full rounded-md ${cor}`} style={{ height: `${altura}px` }} aria-hidden="true" />
                <span className={`text-xs ${m.atual ? "font-bold text-ink" : "text-ink-3"}`}>{m.rotulo}</span>
              </button>
            );
          })}
        </div>
        {total && (
          <p className="border-t border-surface-line pt-3 text-sm text-ink-2">
            {total}
            {!periodo && ano.melhorMes
              ? ` ${modelo.nomeMes.charAt(0).toUpperCase()}${modelo.nomeMes.slice(1)} é o seu melhor mês até agora.`
              : ano.melhor ? ` Melhor mês: ${ano.melhor.rotulo} (${formatBRL(ano.melhor.valor)}).` : ""}
            {ano.mesesAzul < ano.mesesComDado ? ` ${ano.mesesAzul} de ${ano.mesesComDado} meses no azul.` : ""}
            {periodo?.modo === "personalizado" ? " O mês da ponta conta só os dias escolhidos." : ""}
          </p>
        )}
      </div>
    </section>
  );
}

// --------------------------------------------------------------- Gastos do mês
// Metade das unidades tem até 4 gastos no mês; a que mais lança passa de 50 (medido em 24/12/2026).
const GASTOS_A_VISTA = 6;

function GastosDoMes({ despesas, onEditar, onRegistrarGasto, emPeriodo = false }) {
  const [todos, setTodos] = useState(false);
  const titulo = emPeriodo ? "Gastos do período" : "Gastos do mês";
  const corta = !todos && despesas.length > GASTOS_A_VISTA + 1;
  const visiveis = corta ? despesas.slice(0, GASTOS_A_VISTA) : despesas;
  return (
    <section className="flex flex-col gap-2.5" aria-label={titulo}>
      <div className="flex items-center justify-between gap-2">
        <h2 className={H2}>{titulo}</h2>
        <button type="button" onClick={onRegistrarGasto} className={`${BTN_SECUNDARIO} h-11 shrink-0`}>
          <MaterialIcon icon="add" size={18} aria-hidden="true" />
          Registrar gasto
        </button>
      </div>
      <div className={LINHAS}>
        {despesas.length === 0 && (
          <p className="px-4 py-4 text-sm text-ink-2">
            Nenhum gasto {emPeriodo ? "neste período" : "neste mês"}. Sacola, gás, entregador, aluguel: lançando tudo, o Sobrou fica certo.
          </p>
        )}
        {visiveis.map((exp) => {
          const meta = getCategoryMeta(exp.category);
          const auto = exp.source && exp.source !== "manual";
          const inicial = ehEstoqueInicial(exp);
          const quando = exp.expense_date ? format(parseISO(exp.expense_date), emPeriodo ? "dd/MM/yy" : "dd/MM") : "—";
          return (
            <button key={exp.id} type="button" onClick={() => onEditar(exp)} title="Abrir este gasto" className={`${LINHA_TOQUE} min-h-14 py-2.5`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{exp.description || meta.label}</span>
                <span className={`${CAP} block`}>
                  {quando} · {inicial ? "investimento, fora do Sobrou" : auto
                    ? <><span className="hidden md:inline">{meta.label} · </span>entrou sozinho</>
                    : meta.label}
                </span>
              </span>
              <span className={`${VAL} shrink-0 text-sm`}>{formatBRL(exp.amount)}</span>
              <MaterialIcon icon="chevron_right" size={20} className="-mr-1 shrink-0 text-ink-3" aria-hidden="true" />
            </button>
          );
        })}
        {corta && (
          <button type="button" onClick={() => setTodos(true)} className={`${LINHA_TOQUE} min-h-12 justify-center text-sm font-semibold text-brand-dark`}>
            Ver todos os gastos ({despesas.length})
          </button>
        )}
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
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="flex min-h-11 w-full touch-manipulation items-center justify-between">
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

// --------------------------------------------------------------- tela
export default function ResultadoV2({
  modelo,
  hasData,
  mes,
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
  onRegistrarGasto,
  onNovaVenda,
  exportDespesas,
  exportVendas,
  auditLogs,
  mostrarDicaClientes,
  pedidosNaoConferidos = false,
  carregarProdutosDoPeriodo,
  onEscolherModo,
  onIrParaMes,
  dono,
  nomeUnidade = "",
}) {
  const emPeriodo = !!modelo.periodo;
  // P3 S17 (item 4): mês vazio troca SÓ os blocos do mês; o resto continua (resultadoTela.js).
  const blocos = blocosDoResultado({ hasData });
  const tem = (b) => blocos.includes(b);

  return (
    <div className="space-y-4 md:space-y-5" data-resultado="v2">
      <BarraDoPeriodo
        modo={modelo.periodo?.modo || "mes"}
        mes={mes}
        isCurrentMonth={isCurrentMonth}
        onPrevMonth={onPrevMonth}
        onNextMonth={onNextMonth}
        onEscolherModo={onEscolherModo}
        baixar={(
          <Baixar
            onRelatorio={emPeriodo ? null : onBaixarRelatorio}
            gerandoRelatorio={gerandoRelatorio}
            vendas={exportVendas}
            gastos={exportDespesas}
            emPeriodo={emPeriodo}
          />
        )}
      />
      <Topo modelo={modelo} />
      <AvisoFabrica aviso={modelo.avisoFabrica} naoConferido={pedidosNaoConferidos} />

      {tem("vazio") && (
        <div className={`${CARTAO} text-center`} data-bloco="vazio">
          <p className="text-base font-semibold text-ink">Nada lançado {emPeriodo ? "neste período" : "neste mês"}</p>
          <p className="mt-1 text-sm text-ink-2">
            {emPeriodo ? "Escolha outras datas, lance uma venda ou registre um gasto." : "Lance a primeira venda ou um gasto para ver quanto sobrou."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {onNovaVenda && (
              <button type="button" onClick={onNovaVenda} className={`${BTN_PRIMARIO} h-11`}>
                <MaterialIcon icon="add" size={18} aria-hidden="true" />
                Nova venda
              </button>
            )}
            <button type="button" onClick={onRegistrarGasto} className={`${onNovaVenda ? BTN_SECUNDARIO : BTN_PRIMARIO} h-11`}>Registrar gasto</button>
          </div>
        </div>
      )}

      {/* Dinheiro de um lado (a conta e os gastos dela), produtos do outro. No celular, um embaixo do outro. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start xl:gap-5 [&>*]:min-w-0">
        <div className="space-y-6">
          {tem("doMes") && <ContaDoMes modelo={modelo} despesas={despesas} onEditar={onEditarDespesa} />}
          {tem("gastos") && (
            <GastosDoMes despesas={despesas} onEditar={onEditarDespesa} onRegistrarGasto={onRegistrarGasto} emPeriodo={emPeriodo} />
          )}
        </div>
        <div className="space-y-4">
          {tem("doMes") && <MaisVendidos modelo={modelo} monthLabel={monthLabel} carregarProdutosDoPeriodo={carregarProdutosDoPeriodo} nomeUnidade={nomeUnidade} />}
          {tem("oQueMudou") && <OQueMudou modelo={modelo} comLink={mostrarDicaClientes} />}
          {tem("estoque") && <Estoque estoque={estoque} paradosCount={paradosCount} onClickEstoque={onClickEstoque} />}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 pt-1 lg:grid-cols-2 lg:gap-5 [&>*]:min-w-0">
        {tem("porMes") && <SobrouPorMes modelo={modelo} onIrParaMes={onIrParaMes} />}
        {dono && <DinheiroDoDono {...dono} emPeriodo={emPeriodo} />}
      </div>

      {tem("historico") && <Historico auditLogs={auditLogs} />}
    </div>
  );
}
