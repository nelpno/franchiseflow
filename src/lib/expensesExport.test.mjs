// node src/lib/expensesExport.test.mjs — ordem e planilha das despesas (pedido de Ubatuba, 28/09/2026)
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { sortExpenses, buildExpensesExportRows, EXPENSES_EXPORT_COLUMNS } from "./expensesExport.js";
import { buildExportWorksheet } from "./exportSheet.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

// ids "aleatórios" de propósito: a ordem antiga era a do id
const despesas = [
  { id: "f1", expense_date: "2026-09-05", created_at: "2026-09-05T13:00:00Z", category: "marketing", description: "Verba", amount: "500", source: "marketing_payment" },
  { id: "a2", expense_date: "2026-09-20", created_at: "2026-09-21T02:30:00Z", category: "outros", description: "=cmd", supplier: "Mercado", amount: 12.5, source: "manual" },
  { id: "c3", expense_date: "2026-09-20", created_at: "2026-09-20T10:00:00Z", category: "transporte", description: "Frete", amount: "30", source: "purchase_order" },
  { id: "b4", expense_date: "2026-09-01", created_at: "2026-09-01T09:00:00Z", category: "pacote_sistema", description: "Mensalidade", amount: 150, source: "asaas_subscription" },
];

test("mais recente primeiro; no mesmo dia, a lançada por último primeiro", () => {
  assert.deepEqual(sortExpenses(despesas).map((e) => e.id), ["a2", "c3", "f1", "b4"]);
});

test("não muda a lista original", () => {
  sortExpenses(despesas);
  assert.equal(despesas[0].id, "f1");
});

test("linhas com número, data, origem e anti-fórmula", () => {
  const rows = buildExpensesExportRows(despesas, { includeTotalsRow: true });
  assert.equal(rows[0].amount, 12.5);
  assert.equal(rows[0].expense_date.getDate(), 20);
  assert.equal(rows[0].origem, "Lançada à mão");
  assert.ok(!rows[0].descricao.startsWith("="));
  // 02:30 UTC do dia 21 = 23:30 do dia 20 em Brasília
  assert.equal(rows[0].lancado_em.getDate(), 20);
  assert.equal(rows[0].lancado_em.getHours(), 23);
  const total = rows[rows.length - 1];
  assert.equal(total.categoria, "TOTAL");
  assert.equal(total.amount, 692.5);
});

test("estoque inicial fica fora do TOTAL, como no Sobrou da tela (16/12/2026)", () => {
  const comAbertura = [
    ...despesas,
    { id: "e5", expense_date: "2026-09-02", created_at: "2026-09-02T12:00:00Z", category: "estoque_inicial", description: "Pedido de abertura", amount: "4811.30", source: "purchase_order" },
  ];
  const rows = buildExpensesExportRows(comAbertura, { includeTotalsRow: true });
  const [total, fora] = rows.slice(-2);
  assert.equal(total.categoria, "TOTAL (sem o estoque inicial)");
  assert.equal(total.amount, 692.5);
  assert.equal(fora.categoria, "Estoque inicial, fora do total");
  assert.equal(fora.amount, 4811.3);
  assert.ok(rows.some((r) => !r.__resumo && r.categoria === "Estoque inicial (investimento)"), "a linha da abertura segue na lista");
  // sem abertura: só o TOTAL
  const sem = buildExpensesExportRows(despesas, { includeTotalsRow: true });
  assert.equal(sem.filter((r) => r.__resumo).length, 1);
  assert.equal(sem[sem.length - 1].categoria, "TOTAL");
});

test("data e hora gravadas no arquivo são as de Brasília, sem o fuso de 1899 (16/12/2026)", () => {
  const rows = buildExpensesExportRows(despesas, { includeTotalsRow: true });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildExportWorksheet(XLSX, rows, EXPENSES_EXPORT_COLUMNS), "Dados");
  const sh = XLSX.read(XLSX.write(wb, { bookType: "xlsx", type: "array" }), { type: "array" }).Sheets.Dados;
  const at = (k) => sh[XLSX.utils.encode_cell({ r: 1, c: EXPENSES_EXPORT_COLUMNS.findIndex((c) => c.key === k) })];
  assert.equal(at("expense_date").v, 46285); // 20/09/2026, inteiro
  assert.ok(Math.abs(at("lancado_em").v - (46285 + 23.5 / 24)) < 1e-9, `23:30 do dia 20, veio ${at("lancado_em").v}`);
  assert.equal(at("lancado_em").w, "20/09/2026 23:30");
});

test("o .xlsx sai com valor numérico e data (lido de volta)", () => {
  const rows = buildExpensesExportRows(despesas, { includeTotalsRow: true });
  const ws = buildExportWorksheet(XLSX, rows, EXPENSES_EXPORT_COLUMNS);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Dados");
  const back = XLSX.read(XLSX.write(wb, { bookType: "xlsx", type: "array" }), { type: "array", cellDates: true });
  const sh = back.Sheets.Dados;
  const col = (k) => EXPENSES_EXPORT_COLUMNS.findIndex((c) => c.key === k);
  const at = (r, k) => sh[XLSX.utils.encode_cell({ r, c: col(k) })];
  assert.equal(at(1, "amount").t, "n");
  assert.equal(at(1, "amount").v, 12.5);
  assert.equal(at(1, "expense_date").t, "d");
  assert.notEqual(at(1, "lancado_em").t, "s");
  assert.equal(at(5, "amount"), undefined); // linha em branco antes do total
  assert.equal(at(6, "amount").v, 692.5);
  // sem estoque inicial o TOTAL é SUBTOTAL da coluna (acompanha o filtro) e guarda o valor
  const L = XLSX.utils.encode_col(col("amount"));
  assert.equal(ws[XLSX.utils.encode_cell({ r: 6, c: col("amount") })].f, `SUBTOTAL(109,${L}2:${L}5)`);
  assert.equal(at(6, "amount").f, `SUBTOTAL(109,${L}2:${L}5)`, "a fórmula vai para o arquivo");
});

test("com estoque inicial o TOTAL fica número fixo (a fórmula somaria a abertura junto)", () => {
  const comAbertura = [
    ...despesas,
    { id: "e5", expense_date: "2026-09-02", created_at: "2026-09-02T12:00:00Z", category: "estoque_inicial", description: "Pedido de abertura", amount: "4811.30", source: "purchase_order" },
  ];
  const ws = buildExportWorksheet(XLSX, buildExpensesExportRows(comAbertura, { includeTotalsRow: true }), EXPENSES_EXPORT_COLUMNS);
  const c = EXPENSES_EXPORT_COLUMNS.findIndex((x) => x.key === "amount");
  const total = ws[XLSX.utils.encode_cell({ r: 7, c })];
  assert.equal(total.v, 692.5);
  assert.equal(total.f, undefined);
});

test("no PDF, \"Lançado em\" fica de fora; no Excel, fica", () => {
  const lancado = EXPENSES_EXPORT_COLUMNS.find((c) => c.key === "lancado_em");
  assert.equal(lancado.pdf, false);
  const ws = buildExportWorksheet(XLSX, buildExpensesExportRows(despesas), EXPENSES_EXPORT_COLUMNS);
  assert.equal(ws.G1.v, "Lançado em");
});

console.log(`\n${passed} testes ok`);
