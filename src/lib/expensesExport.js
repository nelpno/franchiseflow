// Despesas do mês (Gestão › Resultado): ordem da lista e planilha.
// Pedido da unidade de Ubatuba (28/09/2026): a lista saía na ordem do `id` (aleatória) e não
// havia como exportar. Ordem = data da despesa, mais recente primeiro; no mesmo dia, a lançada
// por último primeiro. A planilha usa o mesmo formato tipado da de vendas (número e data de verdade).
import { getCategoryMeta, ehEstoqueInicial } from "./expenseCategories.js";
import { sanitizeCSVCell } from "./csvSanitize.js";
import { dataHoraBR, formatExportDate, formatExportDateTime, formatExportMoney } from "./salesExport.js";

const ORIGEM = {
  manual: "Lançada à mão",
  purchase_order: "Pedido à fábrica",
  marketing_payment: "Verba de anúncio",
  external_purchase: "Compra para revender",
  asaas_subscription: "Mensalidade",
};

function parseDateOnlyLocal(value) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function sortExpenses(expenses) {
  return [...(expenses || [])].sort((a, b) => {
    const da = String(a?.expense_date || a?.created_at || "").slice(0, 10);
    const db = String(b?.expense_date || b?.created_at || "").slice(0, 10);
    if (da !== db) return db.localeCompare(da);
    return String(b?.created_at || "").localeCompare(String(a?.created_at || ""));
  });
}

const formatText = (v) => (v == null ? "" : String(v));

export const EXPENSES_EXPORT_COLUMNS = [
  { key: "expense_date", header: "Data", type: "date", format: formatExportDate },
  { key: "categoria", header: "Categoria", type: "text", format: formatText },
  { key: "descricao", header: "Descrição", type: "text", format: formatText },
  { key: "fornecedor", header: "Fornecedor", type: "text", format: formatText },
  { key: "origem", header: "Origem", type: "text", format: formatText },
  { key: "amount", header: "Valor (R$)", type: "brl", format: formatExportMoney },
  // só no Excel: no PDF a folha fica com o que se lê (16/12/2026)
  { key: "lancado_em", header: "Lançado em", type: "datetime", format: formatExportDateTime, pdf: false },
];

// TOTAL = o "Saiu" da tela: o estoque inicial (pedido de abertura, investimento) fica FORA, como no
// Sobrou (16/12/2026; antes o total do arquivo somava os R$ 4.811 da abertura e não batia com a tela).
// A linha dele continua na lista e o valor aparece à parte, embaixo.
export function buildExpensesExportRows(expenses, { includeTotalsRow = false } = {}) {
  const ordered = sortExpenses(expenses);
  const r2 = (n) => Math.round(n * 100) / 100;
  const rows = ordered.map((e) => ({
    expense_date: parseDateOnlyLocal(e?.expense_date || e?.created_at),
    categoria: getCategoryMeta(e?.category)?.label || formatText(e?.category),
    descricao: sanitizeCSVCell(e?.description || ""),
    fornecedor: sanitizeCSVCell(e?.supplier || ""),
    origem: ORIGEM[e?.source] || "",
    amount: Math.round((parseFloat(e?.amount) || 0) * 100) / 100,
    lancado_em: dataHoraBR(e?.created_at),
  }));
  if (includeTotalsRow && rows.length > 0) {
    const vazia = { expense_date: null, descricao: "", fornecedor: "", origem: "", lancado_em: null, __resumo: true };
    const fora = ordered.map((e, i) => (ehEstoqueInicial(e) ? rows[i].amount : 0));
    const totalFora = r2(fora.reduce((s, v) => s + v, 0));
    const temFora = ordered.some(ehEstoqueInicial);
    // Sem estoque inicial, o TOTAL é a soma da coluna: no Excel vira SUBTOTAL e acompanha o filtro.
    // Com ele, fica o número fixo (a fórmula somaria a linha da abertura junto).
    rows.push({ ...vazia, categoria: temFora ? "TOTAL (sem o estoque inicial)" : "TOTAL", amount: r2(rows.reduce((s, r, i) => s + (fora[i] ? 0 : r.amount), 0)), __soma: !temFora });
    if (temFora) rows.push({ ...vazia, categoria: "Estoque inicial, fora do total", amount: totalFora });
  }
  return rows;
}
