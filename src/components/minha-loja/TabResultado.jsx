import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Sale, SaleItem, Expense, InventoryItem, AuditLog, PurchaseOrder, DonoMovimento, getMarketingAttribution, getFranchiseFunnelStats } from "@/entities/all";
import { resumirDono } from "@/lib/donoMovimentos";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import ExpenseForm from "@/components/minha-loja/ExpenseForm";
import LancarCompraSheet from "@/components/minha-loja/LancarCompraSheet";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import {
  format,
  subMonths,
  addMonths,
  isSameMonth,
  parseISO,
  subDays,
  endOfMonth,
  startOfMonth,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { calcularEstoqueResumo, isInMonth, getTopProducts } from "@/lib/financialCalcs";
import { formatBRL } from "@/lib/formatters";
import { janelaResultado } from "@/lib/resultadoWindow";
import {
  INICIO_SEM_LIMITE,
  MODO_MES,
  MODO_PERSONALIZADO,
  intervaloDoPeriodo,
  intervaloCobre,
  uniaoIntervalos,
  montarResultadoPeriodo,
} from "@/lib/periodoResultado";
import { SALES_EXPORT_COLUMNS, SALES_EXPORT_QUERY_COLUMNS, buildSalesExportRows, produtosPorVenda } from "@/lib/salesExport";
import { EXPENSES_EXPORT_COLUMNS, buildExpensesExportRows, sortExpenses } from "@/lib/expensesExport";
import { RESUMO_EXPORT_COLUMNS, buildResumoExportRows } from "@/lib/resultadoExport";
import { nomeArquivo } from "@/lib/exportSheet";
import { SALE_PNL_COLUMNS } from "@/entities/columns";
import ErrorState from "@/components/shared/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { listarFranquias } from "@/lib/franchisesCache";
import { montarRelatorioMensal, montarBlocoAnuncio, montarResultadoMes, anuncioComBase } from "@/lib/monthlyReport";
import { gerarRelatorioMensalPdf } from "@/lib/monthlyReportPdf";
import ResultadoV2 from "@/components/minha-loja/resultado/ResultadoV2";
import CustomDateRangeSheet from "@/components/dashboard/CustomDateRangeSheet";
import { JANELA_FORM, focoAoAbrir } from "@/components/minha-loja/lancamentoUi";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { parseDateOnly } from "@/lib/dateOnly";

import { registrarEvento } from "@/lib/telemetria";
const COLUNAS_ESTOQUE = "id, product_name, quantity, cost_price, sale_price, min_stock, active, created_by_franchisee";
const COLUNAS_HISTORICO = "id, action, details, created_at, user_name, entity_type";

// --------------------------------------------------------------- helpers
// formatBRL vem de @/lib/formatters. formatBRLCompact AQUI é formatBRLCompactResultado (S8-P3,
// 28/09/2026) — a versão que preserva o número exato de sempre nesta tela (2 casas entre
// R$1.000-9.999, negativo com valor absoluto). NÃO trocar pelo formatBRLCompact genérico: ele
// tem outra precisão (sempre 1 casa) e não trata negativo — ver o comentário em formatters.js.

// --------------------------------------------------------------- main TabResultado
// #34: o admin chega aqui pelo link "Resultado" do Fechamento com o MÊS que estava vendo
// (?mes=yyyy-MM) — sem isso a tela sempre abria no mês atual e o admin perdia o contexto
// de onde clicou. 'yyyy-MM' -> Date do dia 1 daquele mês; formato errado cai no mês atual.
function mesInicial(initialMonth) {
  if (!/^\d{4}-\d{2}$/.test(String(initialMonth || ""))) return new Date();
  const d = parseISO(`${initialMonth}-01`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

// `abrirGasto`: contador do botão "Registrar gasto" do cabeçalho (Gestão); cada toque soma 1 e abre o formulário.
export default function TabResultado({ franchiseId, currentUser, contacts = [], hideFranchiseeLinks = false, initialMonth = null, nomeUnidade = "", abrirGasto = 0 }) {
  const navigate = useNavigate();
  const [selectedMonth, setSelectedMonth] = useState(() => mesInicial(initialMonth));
  // Período da tela nova (13/10/2026, pedido do Alex): { modo: "mes" } | { modo: "total" } |
  // { modo: "personalizado", de, ate } ('yyyy-MM-dd'). Regras em @/lib/periodoResultado.
  const [periodo, setPeriodo] = useState({ modo: MODO_MES });
  const [datasAbertas, setDatasAbertas] = useState(false);
  const [sales, setSales] = useState([]);
  const [saleItems, setSaleItems] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erroDeCarga, setErroDeCarga] = useState(null);

  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const excluindoRef = useRef(false);
  const [lancarCompraOpen, setLancarCompraOpen] = useState(false);
  const [gerandoRelatorio, setGerandoRelatorio] = useState(false);
  // Pedidos à fábrica para o aviso "compra da fábrica ainda não lançada" (S17.2). null = não
  // carregou: o aviso some em vez de afirmar algo sem dado. Poucas linhas por unidade.
  const [purchaseOrders, setPurchaseOrders] = useState(null);
  const [pedidosVersao, setPedidosVersao] = useState(0);
  // P3 S17 (item 3): a leitura dos pedidos FALHOU (≠ ainda carregando) — a tela e o PDF dizem
  // que não deu para conferir, nunca silêncio.
  const [pedidosFalharam, setPedidosFalharam] = useState(false);
  // Dinheiro do dono (08/12/2026): aporte e retirada, fora do Sobrou. Poucas linhas por unidade:
  // busca tudo (o acumulado é desde o começo). null = ainda não veio; falhou = a seção avisa.
  const [donoMovs, setDonoMovs] = useState(null);
  const [donoFalhou, setDonoFalhou] = useState(false);
  const [donoVersao, setDonoVersao] = useState(0);

  // S8.2 (28/09/2026): antes buscava TODO o histórico de vendas/despesas da franquia
  // (fetchAll sem data) só pra mostrar 1 mês + evolução de 6 meses + acumulado do ano —
  // franquia com anos de dado ia crescendo pra sempre. Agora busca só a janela de 13 meses pra
  // trás do mês em tela (cobre evolucaoData -6m e anoResumo jan→mês, com folga); navegar dentro
  // do que já foi carregado não refaz a busca. A janela nunca ENCOLHE, só cresce (UNIÃO com o
  // que já tinha) — janela de largura fixa "só o necessário" faria toda navegação de mês
  // buscar de novo (deslocar 1 mês desloca as duas pontas). Totais continuam SOMA COMPLETA dos
  // registros carregados (não é amostra); ordenação estável já vem do tie-breaker `id` que o
  // fetchAll aplica sozinho (src/entities/all.js). Cálculo em @/lib/resultadoWindow (testado
  // com fixture: soma na janela == soma no histórico inteiro, pro mês exibido).
  const loadedRangeRef = useRef(null); // { start, end } em 'yyyy-MM-dd', última janela buscada
  // Janela que está NA TELA (estado, para a renderização enxergar). Diferente do ref, também vale
  // depois de falha parcial (gasto/estoque): os dados de venda chegaram e a tela pode mostrar.
  // Enquanto ela não cobre o que o modo/mês pede, a tela fica no esqueleto em vez de montar o
  // quadro com dados parciais (revisão 01e370d, item 3).
  const [janelaNaTela, setJanelaNaTela] = useState(null);

  // Fora do modo Mês, a busca precisa cobrir o período inteiro ("Desde o início" = sem piso).
  // Strings soltas nas dependências: o objeto mudaria de identidade a cada render.
  // Personalizado inválido (não deveria chegar aqui: a folha valida) cai no mês, nunca na tela antiga.
  const intervaloPeriodo = periodo.modo === MODO_MES ? null : intervaloDoPeriodo(periodo);
  const periodoDe = intervaloPeriodo?.de ?? null;
  const periodoAte = intervaloPeriodo?.ate ?? null;
  const janelaDaTela = periodoDe ? { start: periodoDe, end: periodoAte } : janelaResultado(selectedMonth);
  const janelaPendente = !!franchiseId && !intervaloCobre(janelaNaTela, janelaDaTela);

  const loadData = useCallback(async (opts = {}) => {
    if (!franchiseId) return;
    const { targetMonth = selectedMonth, force = false } = opts;
    // Mês: 13 meses para trás (S8.2). Período: as datas dele. Navegando, a janela só cresce.
    // force (salvou/apagou gasto, tentar de novo): busca só o que o modo ATUAL pede, senão
    // depois de abrir "Desde o início" todo salvamento no Mês rebuscava o histórico inteiro.
    const necessaria = periodoDe ? { start: periodoDe, end: periodoAte } : janelaResultado(targetMonth);
    if (!force && intervaloCobre(loadedRangeRef.current, necessaria)) return;
    const { start: neededStart, end: neededEnd } = force ? necessaria : uniaoIntervalos(loadedRangeRef.current, necessaria);

    setLoading(true);
    setErroDeCarga(null);
    try {
      const results = await Promise.allSettled([
        Sale.filter(
          { franchise_id: franchiseId },
          null,
          null,
          {
            columns: `id, sale_date, ${SALE_PNL_COLUMNS}, contact_id, source, net_value, ${SALES_EXPORT_QUERY_COLUMNS}`,
            fetchAll: true,
            gte: { sale_date: neededStart },
            lte: { sale_date: neededEnd },
          }
        ),
        Expense.filter({ franchise_id: franchiseId }, null, null, {
          fetchAll: true,
          gte: { expense_date: neededStart },
          lte: { expense_date: neededEnd },
        }),
        InventoryItem.filter(
          { franchise_id: franchiseId },
          null,
          null,
          { columns: COLUNAS_ESTOQUE, fetchAll: true }
        ),
        AuditLog.filter({ franchise_id: franchiseId }, "-created_at", 20, { columns: COLUNAS_HISTORICO }),
      ]);

      const get = (r) => r.status === "fulfilled" ? r.value : [];
      const salesData = get(results[0]);

      // SaleItem em segundo round (depende dos sale IDs).
      // Chunk de 500 ids/request pra não estourar o limite de URL do PostgREST — o
      // histórico inteiro da franquia num único .in() quebrava em franquia grande.
      // Os pedaços vão em paralelo ("Desde o início" pode ter dezenas).
      const saleIds = salesData.map(s => s.id);
      const SALE_ID_CHUNK = 500;
      const chunks = [];
      for (let i = 0; i < saleIds.length; i += SALE_ID_CHUNK) chunks.push(saleIds.slice(i, i + SALE_ID_CHUNK));
      const partes = await Promise.all(chunks.map((chunk) =>
        SaleItem.filter({ sale_id: chunk }, null, null,
          { columns: 'id, sale_id, inventory_item_id, quantity, unit_price, cost_price, product_name', fetchAll: true })
          .catch((err) => {
            console.warn('SaleItems chunk falhou:', err);
            return [];
          })
      ));
      const saleItemsData = partes.flat();

      setSales(salesData);
      setSaleItems(saleItemsData);
      setExpenses(get(results[1]));
      setInventoryItems(get(results[2]));
      setAuditLogs(get(results[3]));

      const failed = results.map((r, i) => r.status === "rejected" ? ["vendas", "despesas", "estoque", "auditoria"][i] : null).filter(Boolean);
      // Vendas é o que sustenta a tela inteira: sem ela, estado de erro — não um DRE zerado,
      // que o franqueado leria como "não vendi nada".
      if (results[0].status === "rejected") {
        loadedRangeRef.current = null;
        setJanelaNaTela(null);
        setErroDeCarga(safeErrorMessage(results[0].reason, "Não foi possível carregar as vendas do período."));
      } else {
        setJanelaNaTela({ start: neededStart, end: neededEnd });
        if (failed.length) {
          // A memória agora é só desta carga: um ref antigo e maior faria a próxima troca de
          // modo achar que já tem tudo e o esqueleto nunca sairia.
          loadedRangeRef.current = null;
          toast.error(`Alguns dados não carregaram: ${failed.join(", ")}`);
        } else {
          loadedRangeRef.current = { start: neededStart, end: neededEnd };
        }
      }
    } catch (e) {
      console.error("Erro ao carregar dados:", e);
      setErroDeCarga(safeErrorMessage(e, "Erro ao carregar os dados do resultado."));
    } finally {
      setLoading(false);
    }
  }, [franchiseId, selectedMonth, periodoDe, periodoAte]);

  // Dispara ao trocar de franquia e sempre que a navegação de mês sair da janela carregada
  // (loadData decide sozinho se precisa buscar de novo, olhando loadedRangeRef; a identidade
  // do callback já muda exatamente nesses dois casos, por causa do useCallback acima).
  useEffect(() => { loadData(); }, [loadData]);

  // Salvou ou apagou um gasto: relê só os gastos e o histórico, com a tela parada no lugar. Antes a tela
  // inteira virava esqueleto e rebuscava 13 meses de venda a cada gasto (68% são lançados em sequência).
  const naTelaRef = useRef({});
  naTelaRef.current = { franchiseId, janela: janelaNaTela };
  const recargaRef = useRef(0);
  const recarregarGastos = async ({ estoque = false } = {}) => {
    const janela = janelaNaTela;
    if (!janela) { loadData({ force: true }); return; }
    const vez = ++recargaRef.current;
    const aindaVale = () => naTelaRef.current.franchiseId === franchiseId && naTelaRef.current.janela === janela && recargaRef.current === vez;
    try {
      const [gastos, historico, itens] = await Promise.all([
        Expense.filter({ franchise_id: franchiseId }, null, null, {
          fetchAll: true,
          gte: { expense_date: janela.start },
          lte: { expense_date: janela.end },
        }),
        AuditLog.filter({ franchise_id: franchiseId }, "-created_at", 20, { columns: COLUNAS_HISTORICO }).catch(() => null),
        estoque ? InventoryItem.filter({ franchise_id: franchiseId }, null, null, { columns: COLUNAS_ESTOQUE, fetchAll: true }).catch(() => null) : null,
      ]);
      if (!aindaVale()) return;
      setExpenses(gastos);
      if (historico) setAuditLogs(historico);
      if (itens) setInventoryItems(itens);
    } catch (e) {
      console.warn("Recarga dos gastos falhou:", e);
      if (aindaVale()) loadData({ force: true });
    }
  };

  const buscarPedidos = useCallback(
    (signal) => PurchaseOrder.filter({ franchise_id: franchiseId }, null, null, {
      columns: "id, status, total_amount, freight_cost, ordered_at, delivered_at, estoque_inicial",
      fetchAll: true,
      signal,
    }),
    [franchiseId]
  );

  useEffect(() => {
    if (!franchiseId) return undefined;
    const controller = new AbortController();
    buscarPedidos(controller.signal)
      .then((rows) => { if (!controller.signal.aborted) { setPurchaseOrders(rows); setPedidosFalharam(false); } })
      .catch(() => { if (!controller.signal.aborted) { setPurchaseOrders(null); setPedidosFalharam(true); } });
    return () => controller.abort();
  }, [franchiseId, pedidosVersao, buscarPedidos]);

  useEffect(() => {
    // Trocou de unidade (ou recarregou): some a seção até a resposta nova, nunca os números da anterior.
    setDonoMovs(null);
    setDonoFalhou(false);
    if (!franchiseId) return undefined;
    const controller = new AbortController();
    DonoMovimento.filter({ franchise_id: franchiseId }, null, null, {
      columns: "id, tipo, valor, data, descricao, created_at",
      fetchAll: true,
      signal: controller.signal,
    })
      .then((rows) => { if (!controller.signal.aborted) { setDonoMovs(rows); setDonoFalhou(false); } })
      .catch(() => { if (!controller.signal.aborted) { setDonoMovs([]); setDonoFalhou(true); } });
    return () => controller.abort();
  }, [franchiseId, donoVersao]);

  // Lookup de contatos para resolver nome do cliente no export
  const contactsMap = useMemo(() => {
    const map = {};
    (contacts || []).forEach((c) => { map[c.id] = c; });
    return map;
  }, [contacts]);

  // Filtros do mês selecionado
  const monthSales = useMemo(() => sales.filter(s => isInMonth(s.sale_date || s.created_at, selectedMonth)), [sales, selectedMonth]);
  const monthExpenses = useMemo(() => expenses.filter(e => isInMonth(e.expense_date || e.created_at, selectedMonth)), [expenses, selectedMonth]);

  // Lista na ordem da data (mais recente primeiro) — antes saía na ordem do id, aleatória.
  const monthExpensesSorted = useMemo(() => sortExpenses(monthExpenses), [monthExpenses]);
  const expensesExportData = useMemo(() => buildExpensesExportRows(monthExpenses, { includeTotalsRow: true }), [monthExpenses]);

  // S17: modelo único da tela e do PDF (montarResultadoMes). Só calcula no modo Mês (fora dele a tela usa o modeloPeriodo; o PDF monta o seu na hora do clique).
  const modeloV2 = useMemo(
    () => (!periodoDe ? montarResultadoMes({ sales, saleItems, expenses, purchaseOrders, mesSelecionado: selectedMonth }) : null),
    [periodoDe, sales, saleItems, expenses, purchaseOrders, selectedMonth]
  );

  // Desde o início / Personalizado (só na tela nova): mesmo formato do modeloV2, sem comparação.
  const modeloPeriodo = useMemo(
    () => (periodoDe
      ? montarResultadoPeriodo({ sales, saleItems, expenses, periodo, de: periodoDe, ate: periodoAte })
      : null),
    [sales, saleItems, expenses, periodo, periodoDe, periodoAte]
  );
  const periodoDespesasOrdenadas = useMemo(
    () => (modeloPeriodo ? sortExpenses(modeloPeriodo.recorte.expenses) : []),
    [modeloPeriodo]
  );
  const periodoExportDespesas = useMemo(
    () => (modeloPeriodo ? buildExpensesExportRows(modeloPeriodo.recorte.expenses, { includeTotalsRow: true }) : []),
    [modeloPeriodo]
  );
  // Produtos de cada venda na planilha (16/12/2026, Suzano): os itens já vêm carregados com as vendas.
  const produtosDasVendas = useMemo(() => produtosPorVenda(saleItems), [saleItems]);
  const periodoExportVendas = useMemo(
    () => (modeloPeriodo ? buildSalesExportRows(modeloPeriodo.recorte.sales, contactsMap, { includeTotalsRow: true, produtosPorVenda: produtosDasVendas }) : []),
    [modeloPeriodo, contactsMap, produtosDasVendas]
  );

  // Resumo de estoque (atual)
  const estoqueResumo = useMemo(() => calcularEstoqueResumo(inventoryItems), [inventoryItems]);

  // Vendas por produto de data a data (Bragança, 30/09/2026): mesma régua do mês — vendas por
  // sale_date, itens pelo sale_id em blocos de 500. Erro sobe: a tela avisa e mantém o que tinha.
  const carregarProdutosDoPeriodo = useCallback(async (de, ate) => {
    if (!franchiseId) return [];
    const vendas = await Sale.filter({ franchise_id: franchiseId }, null, null, {
      columns: "id, sale_date",
      fetchAll: true,
      gte: { sale_date: de },
      lte: { sale_date: ate },
    });
    const ids = vendas.map((s) => s.id);
    const itens = [];
    for (let i = 0; i < ids.length; i += 500) {
      const parte = await SaleItem.filter({ sale_id: ids.slice(i, i + 500) }, null, null, {
        columns: "id, sale_id, quantity, unit_price, product_name",
        fetchAll: true,
      });
      itens.push(...parte);
    }
    return getTopProducts(itens, Infinity);
  }, [franchiseId]);

  // Parados no freezer (28+ dias sem venda, com estoque > 0)
  const paradosCount = useMemo(() => {
    const cutoff = format(subDays(new Date(), 28), "yyyy-MM-dd");
    const recentSaleIds = new Set(
      sales.filter(s => (s.sale_date || s.created_at || "").substring(0, 10) >= cutoff).map(s => s.id)
    );
    const soldItemIds = new Set(
      saleItems.filter(si => recentSaleIds.has(si.sale_id)).map(si => si.inventory_item_id)
    );
    return inventoryItems.filter(i => i.active !== false && (parseFloat(i.quantity) || 0) > 0 && !soldItemIds.has(i.id)).length;
  }, [sales, saleItems, inventoryItems]);

  // ─── Handlers
  const handlePrevMonth = () => setSelectedMonth(m => subMonths(m, 1));
  const handleNextMonth = () => {
    const next = addMonths(selectedMonth, 1);
    if (next <= new Date()) setSelectedMonth(next);
  };
  // Personalizado só vira o modo quando as datas são aplicadas (fechar a folha não muda nada).
  const handleEscolherModo = (modo) => {
    if (modo === MODO_PERSONALIZADO) {
      setDatasAbertas(true);
      return;
    }
    setPeriodo({ modo });
  };
  const faixaAtual = useMemo(
    () => (periodo.modo === MODO_PERSONALIZADO
      ? { start: parseDateOnly(periodo.de), end: parseDateOnly(periodo.ate) }
      : null),
    [periodo]
  );
  const handleAplicarDatas = ({ start, end }) => {
    setPeriodo({ modo: MODO_PERSONALIZADO, de: format(start, "yyyy-MM-dd"), ate: format(end, "yyyy-MM-dd") });
  };
  // Toque numa barra de "Quanto sobrou por mês": abre aquele mês (no período, volta ao modo Mês).
  const handleIrParaMes = (chave) => {
    const d = parseISO(`${chave}-01`);
    if (Number.isNaN(d.getTime()) || d > new Date()) return;
    try { registrarEvento("resultado_mes_pela_barra"); } catch { /* telemetria não derruba */ }
    setPeriodo({ modo: MODO_MES });
    setSelectedMonth(d);
  };
  const handleLancarDespesa = () => { setEditingExpense(null); setExpenseDialogOpen(true); };
  const handleEditExpense = (exp) => { setEditingExpense(exp); setExpenseDialogOpen(true); };
  // "Salvar e lançar outro" mantém a janela aberta; a tela atrás já se atualiza.
  const handleExpenseSaved = ({ continuar = false } = {}) => {
    if (!continuar) setExpenseDialogOpen(false);
    recarregarGastos();
    setPedidosVersao((v) => v + 1);
  };
  const handleExcluirDoForm = (exp) => { setExpenseDialogOpen(false); setDeleteConfirmId(exp.id); };
  const handleDeleteExpense = async (id) => {
    if (excluindoRef.current) return;
    excluindoRef.current = true;
    const gasto = expenses.find((e) => e.id === id);
    try {
      await Expense.delete(id);
      // Fica no "Histórico de ações": antes o gasto sumia sem deixar rastro.
      try {
        await AuditLog.create({
          user_id: currentUser?.id || null,
          user_name: currentUser?.full_name || currentUser?.email || "Desconhecido",
          franchise_id: franchiseId,
          action: "delete",
          entity_type: "expense",
          entity_id: id,
          details: gasto ? { description: gasto.description, amount: gasto.amount, expense_date: gasto.expense_date, category: gasto.category, supplier: gasto.supplier } : {},
        });
      } catch (auditErr) {
        console.warn("Audit log failed:", auditErr);
      }
      toast.success("Gasto excluído!");
      setDeleteConfirmId(null);
      recarregarGastos();
      setPedidosVersao((v) => v + 1);
    } catch (e) {
      console.error(e);
      toast.error(safeErrorMessage(e, "Não foi possível excluir o gasto. Tente de novo."));
    } finally {
      excluindoRef.current = false;
    }
  };
  const abrirGastoVisto = useRef(abrirGasto);
  useEffect(() => {
    if (abrirGasto === abrirGastoVisto.current) return;
    abrirGastoVisto.current = abrirGasto;
    setEditingExpense(null);
    setExpenseDialogOpen(true);
  }, [abrirGasto]);
  // No admin (FinanceiroPorUnidade), /Gestao e /Vendas redirecionam pro Dashboard — não são
  // dele. hideFranchiseeLinks tira os dois links; o resto da tela é igual à do franqueado.
  const handleClickEstoque = hideFranchiseeLinks ? null : () => navigate("/Gestao?tab=estoque");
  const handleNovaVenda = hideFranchiseeLinks ? null : () => navigate("/Vendas?action=nova-venda");

  // Relatório do mês em PDF: os mesmos dados que a tela já carregou (nenhuma consulta nova
  // de venda/despesa) + o retorno do anúncio, buscado só no clique — 1 chamada leve por mês.
  const handleBaixarRelatorio = async () => {
    if (gerandoRelatorio) return;
    setGerandoRelatorio(true);
    try {
      // S17.2: com a chave, o PDF sai do MESMO modelo da tela (montarResultadoMes).
      // P3 S17 (item 3): o PDF não depende de os pedidos já terem chegado na tela — busca na hora
      // do clique; falhou = o PDF diz que não deu para conferir.
      let pedidosDoPdf = null;
      let pedidosDoPdfFalharam = false;
      try {
        pedidosDoPdf = await buscarPedidos();
        setPurchaseOrders(pedidosDoPdf);
        setPedidosFalharam(false);
      } catch {
        pedidosDoPdfFalharam = true;
      }
      const modelo = montarResultadoMes({ sales, saleItems, expenses, purchaseOrders: pedidosDoPdf, mesSelecionado: selectedMonth });
      const relatorio = modelo ? modelo.relatorio : montarRelatorioMensal({ sales, saleItems, expenses, mesSelecionado: selectedMonth });
      // O anúncio só entra com o robô com base (has_bot_data nos 3 meses do relatório).
      const inicioFunil = parseISO(`${relatorio.meses[0].chave}-01`);
      const fimFunil = isSameMonth(selectedMonth, new Date()) ? new Date() : endOfMonth(selectedMonth);
      const [franquias, anuncioBruto, funil] = await Promise.all([
        listarFranquias().catch(() => []),
        // undefined = não carregou (o PDF avisa); null = a unidade não anunciou nesses meses
        Promise.all(relatorio.meses.map((m) => getMarketingAttribution(m.chave, franchiseId).then((r) => r?.[0] || null)))
          .then(montarBlocoAnuncio)
          .catch(() => undefined),
        getFranchiseFunnelStats(franchiseId, format(startOfMonth(inicioFunil), "yyyy-MM-dd"), format(fimFunil, "yyyy-MM-dd")).catch(() => undefined),
      ]);
      const anuncio = anuncioComBase(anuncioBruto, funil);
      const unidade = franquias.find((f) => f.evolution_instance_id === franchiseId);
      await gerarRelatorioMensalPdf({
        relatorio,
        anuncio,
        avisoFabrica: modelo ? (pedidosDoPdfFalharam ? { naoConferido: true } : modelo.avisoFabrica) : undefined,
        textoNovo: true,
        nomeUnidade: unidade?.name || "Maxi Massas",
        mesSelecionado: selectedMonth,
      });
      toast.success("Relatório baixado!");
      // S6.4: medir quantas unidades baixam o relatório (Clarity > Eventos inteligentes).
      try { registrarEvento("relatorio_mes_baixado"); } catch { /* telemetria não pode derrubar o download */ }
    } catch (e) {
      console.error("Erro ao gerar relatório:", e);
      try { registrarEvento("relatorio_mes_erro"); } catch { /* idem */ }
      toast.error(safeErrorMessage(e, "Não foi possível gerar o relatório."));
    } finally {
      setGerandoRelatorio(false);
    }
  };

  // Fornecedores recentes para autocomplete
  const recentSuppliers = useMemo(() => {
    const set = new Set();
    for (const e of expenses.slice(0, 50)) {
      if (e.supplier && e.supplier.trim()) set.add(e.supplier.trim());
    }
    return Array.from(set).slice(0, 10);
  }, [expenses]);

  const monthLabel = format(selectedMonth, "MMMM yyyy", { locale: ptBR });
  const isCurrentMonth = isSameMonth(selectedMonth, new Date());

  // Export columns/data — fonte única em src/lib/salesExport.js
  const exportColumns = SALES_EXPORT_COLUMNS;
  const exportData = useMemo(
    () => buildSalesExportRows(monthSales, contactsMap, { includeTotalsRow: true, produtosPorVenda: produtosDasVendas }),
    [monthSales, contactsMap, produtosDasVendas]
  );

  // Arquivo e título com a unidade (16/12/2026, auditoria B5): quem tem 2 unidades baixava dois
  // "vendas-2026-12.xlsx" e o PDF não dizia de qual era. "vendas_jardim_2026-12", "Vendas — Jardim (dezembro 2026)".
  const comUnidade = (tipo, quando) => `${tipo}${nomeUnidade ? ` — ${nomeUnidade}` : ""} (${quando})`;
  const arquivoMes = (tipo) => nomeArquivo(tipo, nomeUnidade, format(selectedMonth, "yyyy-MM"));
  const arquivoPeriodo = (tipo) => (modeloPeriodo ? nomeArquivo(tipo, nomeUnidade, `${modeloPeriodo.periodo.de} a ${modeloPeriodo.periodo.ate}`) : tipo);
  // Aba Resumo do Excel da "Planilha das vendas" (B6): a conta da tela, com os mesmos números.
  const resumoMesExport = useMemo(() => (modeloV2 ? buildResumoExportRows(modeloV2.mes) : []), [modeloV2]);
  const resumoPeriodoExport = useMemo(() => (modeloPeriodo ? buildResumoExportRows(modeloPeriodo.mes) : []), [modeloPeriodo]);

  const hasData = monthSales.length > 0 || monthExpenses.length > 0;
  const gastoAExcluir = deleteConfirmId ? expenses.find((e) => e.id === deleteConfirmId) : null;

  // Diálogos (gasto, compra fora da fábrica, excluir) — os mesmos nas duas telas.
  const dialogos = (
    <>
    {/* Expense form dialog */}
    <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()} onOpenAutoFocus={focoAoAbrir} className={JANELA_FORM}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-plus-jakarta">{editingExpense ? "Editar gasto" : "Registrar gasto"}</DialogTitle>
        </DialogHeader>
        <ExpenseForm
          key={editingExpense?.id || "novo"}
          expense={editingExpense}
          franchiseId={franchiseId}
          currentUser={currentUser}
          gastos={expenses}
          onSave={handleExpenseSaved}
          onExcluir={handleExcluirDoForm}
          onCompra={() => { setExpenseDialogOpen(false); setLancarCompraOpen(true); }}
        />
      </DialogContent>
    </Dialog>

    {/* Lançar Compra externa */}
    <LancarCompraSheet
      open={lancarCompraOpen}
      onOpenChange={setLancarCompraOpen}
      franchiseId={franchiseId}
      inventoryItems={inventoryItems}
      recentSuppliers={recentSuppliers}
      linkEstoque={!hideFranchiseeLinks}
      onSaved={() => recarregarGastos({ estoque: true })}
    />

    {/* Delete confirmation */}
    <Dialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full sm:max-w-sm p-4 sm:p-6">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-plus-jakarta">Excluir este gasto?</DialogTitle>
          <DialogDescription className="!mt-2 text-sm text-ink-2">
            {gastoAExcluir ? `${gastoAExcluir.description}, ${formatBRL(gastoAExcluir.amount)}. ` : ""}Não dá para desfazer.
            {gastoAExcluir?.source === "external_purchase" && " O estoque não volta sozinho: acerte a quantidade em Estoque."}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex gap-3">
          <button type="button" className={`${BTN_SECUNDARIO} h-11 flex-1`} onClick={() => setDeleteConfirmId(null)}>Cancelar</button>
          <button type="button" className={`${BTN_PRIMARIO} h-11 flex-1`} onClick={() => handleDeleteExpense(deleteConfirmId)}>Excluir</button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );

  // Esqueleto no lugar do spinner: a tela demora e o esqueleto ja mostra o formato
  const esqueleto = (
    <div className="space-y-5">
      <Skeleton className="h-32 rounded-2xl" />
      <Skeleton className="h-40 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );

  // O formulário aberto continua aberto enquanto a tela carrega atrás (mesma posição na árvore da tela nova).
  if (loading) return <>{esqueleto}{dialogos}</>;

  if (erroDeCarga) {
    const erro = (
      <ErrorState
        titulo="Não deu para carregar o resultado"
        texto={erroDeCarga}
        // P2 (revisão S8-P3, 28/09/2026): loadData([evento do clique]) sem force pode achar
        // que a janela já está coberta (loadedRangeRef de um sucesso ANTERIOR, mesmo que a
        // tentativa mais recente pra esse mês tenha falhado) e não refazer a consulta nenhuma —
        // o botão pareceria não fazer nada, com o erro preso na tela pra sempre. force:true
        // ignora a checagem de cobertura e busca de novo.
        onTentarNovamente={() => loadData({ force: true })}
      />
    );
    // Período longo que não carregou: saída para o mês, que busca de novo do zero (a carga que
    // falhou zerou as vendas da tela, então a janela antiga não vale mais).
    if (periodo.modo === MODO_MES) return erro;
    return (
      <div className="space-y-3">
        {erro}
        <div className="flex justify-center">
          <Button
            variant="outline"
            className="min-h-[44px] rounded-xl"
            onClick={() => {
              loadedRangeRef.current = null;
              setJanelaNaTela(null);
              setErroDeCarga(null);
              setPeriodo({ modo: MODO_MES });
            }}
          >
            Voltar para o mês
          </Button>
        </div>
      </div>
    );
  }

  // Trocou de modo ou de mês e a carga ainda não começou (o efeito roda depois deste render):
  // os dados na memória não cobrem o período, então nada de quadro com número parcial.
  if (janelaPendente) return <>{esqueleto}{dialogos}</>;

  const folhaDatas = (
    <CustomDateRangeSheet
      open={datasAbertas}
      onOpenChange={setDatasAbertas}
      currentRange={faixaAtual}
      onApply={handleAplicarDatas}
      onClear={() => setPeriodo({ modo: MODO_MES })}
      maxDays={null}
      minDate={INICIO_SEM_LIMITE}
      descricao="O Resultado passa a somar só esses dias."
    />
  );

  const recorteDono = periodoDe
    ? { de: periodoDe, ate: periodoAte }
    : { de: format(startOfMonth(selectedMonth), "yyyy-MM-dd"), ate: format(endOfMonth(selectedMonth), "yyyy-MM-dd") };
  const dono = donoMovs !== null
    ? {
        resumo: resumirDono(donoMovs, recorteDono),
        carregou: !donoFalhou,
        franchiseId,
        currentUser,
        onMudou: () => setDonoVersao((v) => v + 1),
      }
    : null;

  if (modeloPeriodo) {
    return (
      <>
        <ResultadoV2
          modelo={modeloPeriodo}
          hasData={modeloPeriodo.temDado}
          mes={selectedMonth}
          monthLabel={modeloPeriodo.periodo.rotulo}
          isCurrentMonth={isCurrentMonth}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onBaixarRelatorio={null}
          gerandoRelatorio={false}
          estoque={estoqueResumo}
          paradosCount={paradosCount}
          onClickEstoque={handleClickEstoque}
          despesas={periodoDespesasOrdenadas}
          onEditarDespesa={handleEditExpense}
          onRegistrarGasto={handleLancarDespesa}
          onNovaVenda={handleNovaVenda}
          exportDespesas={{
            data: periodoExportDespesas,
            columns: EXPENSES_EXPORT_COLUMNS,
            filename: arquivoPeriodo("despesas"),
            title: comUnidade("Despesas", modeloPeriodo.periodo.rotulo),
            evento: "planilha_despesas",
            nomeAba: "Despesas",
          }}
          exportVendas={{
            count: modeloPeriodo.recorte.sales.length,
            data: periodoExportVendas,
            columns: exportColumns,
            filename: arquivoPeriodo("vendas"),
            title: comUnidade("Vendas", modeloPeriodo.periodo.rotulo),
            evento: "planilha_resultado",
            abas: [
              { nome: "Resumo", data: resumoPeriodoExport, columns: RESUMO_EXPORT_COLUMNS, titulo: comUnidade("Resultado", modeloPeriodo.periodo.rotulo), filtro: false },
              { nome: "Vendas", data: periodoExportVendas, columns: exportColumns },
              { nome: "Despesas", data: periodoExportDespesas, columns: EXPENSES_EXPORT_COLUMNS },
            ],
          }}
          auditLogs={auditLogs}
          carregarProdutosDoPeriodo={carregarProdutosDoPeriodo}
          mostrarDicaClientes={!hideFranchiseeLinks}
          pedidosNaoConferidos={false}
          onEscolherModo={handleEscolherModo}
          onIrParaMes={handleIrParaMes}
          dono={dono}
          nomeUnidade={nomeUnidade}
        />
        {dialogos}
        {folhaDatas}
      </>
    );
  }

  return (
    <>
      <ResultadoV2
        modelo={modeloV2}
        hasData={hasData}
        mes={selectedMonth}
        monthLabel={monthLabel}
        isCurrentMonth={isCurrentMonth}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        onBaixarRelatorio={sales.length > 0 || expenses.length > 0 ? handleBaixarRelatorio : null}
        gerandoRelatorio={gerandoRelatorio}
        estoque={estoqueResumo}
        paradosCount={paradosCount}
        onClickEstoque={handleClickEstoque}
        despesas={monthExpensesSorted}
        onEditarDespesa={handleEditExpense}
        onRegistrarGasto={handleLancarDespesa}
        onNovaVenda={handleNovaVenda}
        exportDespesas={{
          data: expensesExportData,
          columns: EXPENSES_EXPORT_COLUMNS,
          filename: arquivoMes("despesas"),
          title: comUnidade("Despesas", monthLabel),
          evento: "planilha_despesas",
          nomeAba: "Despesas",
        }}
        exportVendas={{
          count: monthSales.length,
          data: exportData,
          columns: exportColumns,
          filename: arquivoMes("vendas"),
          title: comUnidade("Vendas", monthLabel),
          evento: "planilha_resultado",
          abas: [
            { nome: "Resumo", data: resumoMesExport, columns: RESUMO_EXPORT_COLUMNS, titulo: comUnidade("Resultado", monthLabel), filtro: false },
            { nome: "Vendas", data: exportData, columns: exportColumns },
            { nome: "Despesas", data: expensesExportData, columns: EXPENSES_EXPORT_COLUMNS },
          ],
        }}
        auditLogs={auditLogs}
        carregarProdutosDoPeriodo={carregarProdutosDoPeriodo}
        mostrarDicaClientes={!hideFranchiseeLinks}
        pedidosNaoConferidos={pedidosFalharam}
        onEscolherModo={handleEscolherModo}
        onIrParaMes={handleIrParaMes}
        dono={dono}
        nomeUnidade={nomeUnidade}
      />
      {dialogos}
      {folhaDatas}
    </>
  );

}
