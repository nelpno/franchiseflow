// node src/lib/resultadoExport.test.mjs — aba Resumo do Excel do Resultado (16/12/2026, auditoria B6):
// a conta da tela (Entrou − Saiu = Sobrou) com os mesmos números do resumirLinhas.
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { resumirLinhas } from "./monthlyReport.js";
import { buildResumoExportRows, RESUMO_EXPORT_COLUMNS } from "./resultadoExport.js";
import { buildExportWorkbook } from "./exportSheet.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const mSales = [
  // recebida, com frete e taxa paga pela unidade
  { id: "s1", sale_date: "2026-12-02", value: 200, discount_amount: 0, delivery_fee: 10, card_fee_amount: 6, fee_passed_to_customer: false, payment_confirmed: true, payment_method: "credit", source: "manual" },
  // a receber, com desconto, do robô
  { id: "s2", sale_date: "2026-12-05", value: 100, discount_amount: 10, delivery_fee: 0, card_fee_amount: 0, payment_confirmed: false, payment_method: "pix", source: "bot" },
  // taxa paga pelo cliente: não sai do Sobrou
  { id: "s3", sale_date: "2026-12-06", value: 50, discount_amount: 0, delivery_fee: 0, card_fee_amount: 2, fee_passed_to_customer: true, payment_confirmed: true, payment_method: "credit" },
];
const mExp = [
  { expense_date: "2026-12-03", category: "compra_produto", amount: 120, source: "purchase_order", source_id: "po1" },
  { expense_date: "2026-12-03", category: "transporte", amount: 30, source: "purchase_order", source_id: "po1" },
  { expense_date: "2026-12-04", category: "aluguel", amount: 40, source: "manual" },
  { expense_date: "2026-12-01", category: "estoque_inicial", amount: 900, source: "purchase_order", source_id: "po0" },
];
const r = resumirLinhas({ mSales, mItems: [], mExp });
const HOJE = new Date(2026, 11, 16);
const rows = buildResumoExportRows(r, { hoje: HOJE });
const achar = (conta) => rows.find((x) => x.conta === conta);

test("de onde veio: vendas, frete, descontos e o Entrou, com o já recebido e o a receber", () => {
  assert.equal(rows[0].conta, "DE ONDE VEIO O DINHEIRO");
  assert.deepEqual(achar("   Vendas"), { conta: "   Vendas", valor: 350, detalhe: "3 vendas" });
  assert.deepEqual(achar("   Frete cobrado"), { conta: "   Frete cobrado", valor: 10, detalhe: "1 entrega" });
  assert.equal(achar("   Descontos dados").valor, -10);
  assert.equal(achar("ENTROU").valor, 350); // 210 + 90 + 50
  assert.equal(achar("   Já recebido").valor, 260);
  assert.deepEqual(achar("   Ainda a receber"), { conta: "   Ainda a receber", valor: 90, detalhe: "1 venda, já conta no Entrou" });
});

test("para onde foi: pedido à fábrica numa linha, categoria, taxa só a da unidade; estoque inicial à parte", () => {
  assert.deepEqual(achar("   Pedidos à fábrica"), { conta: "   Pedidos à fábrica", valor: 150, detalhe: "1 pedido" });
  assert.equal(achar("   Taxas de cartão").valor, 6, "a taxa paga pelo cliente (R$ 2) não entra");
  assert.equal(achar("   Taxas de cartão").detalhe, "só a que a unidade pagou");
  assert.equal(achar("SAIU").valor, 196); // 150 + 40 + 6
  assert.equal(achar("SOBROU").valor, 154);
  assert.equal(achar("SOBROU").valor, round2(achar("ENTROU").valor - achar("SAIU").valor));
  assert.deepEqual(achar("Estoque inicial"), { conta: "Estoque inicial", valor: 900, detalhe: "pedido de abertura, fora da conta" });
  assert.ok(!rows.some((x) => /Estoque inicial \(investimento\)/.test(x.conta)), "a abertura não entra no Para onde foi");
  const nota = rows[rows.length - 1];
  assert.equal(nota.__resumo, true);
  assert.equal(nota.__nota, "As mesmas contas da tela Resultado. Gerado em 16/12/2026.");
});

test("saiu mais do que entrou: FALTOU, com o valor sem sinal (como na tela)", () => {
  const ruim = resumirLinhas({ mSales: [mSales[2]], mItems: [], mExp: [{ expense_date: "2026-12-04", category: "aluguel", amount: 400 }] });
  const linhas = buildResumoExportRows(ruim, { hoje: HOJE });
  assert.equal(linhas.find((x) => x.conta === "SOBROU"), undefined);
  assert.equal(linhas.find((x) => x.conta === "FALTOU").valor, 350);
  assert.equal(linhas.find((x) => x.conta === "   Ainda a receber"), undefined, "nada a receber: sem a linha");
  assert.equal(linhas.find((x) => x.conta === "Estoque inicial"), undefined);
});

test("aba no arquivo: título, cabeçalho, recuo guardado, valor como número, sem filtro", () => {
  const wb = buildExportWorkbook(XLSX, [{ nome: "Resumo", data: rows, columns: RESUMO_EXPORT_COLUMNS, titulo: "Resultado — Jardim (dezembro 2026)", filtro: false }]);
  const back = XLSX.read(XLSX.write(wb, { bookType: "xlsx", type: "array" }), { type: "array" });
  const sh = back.Sheets.Resumo;
  assert.equal(sh.A1.v, "Resultado — Jardim (dezembro 2026)");
  assert.equal(sh.A3.v, "Conta");
  assert.equal(sh.B3.v, "Valor (R$)");
  assert.equal(sh.A4.v, "DE ONDE VEIO O DINHEIRO");
  assert.equal(sh.A5.v, "   Vendas", "o recuo do item fica no arquivo");
  assert.equal(sh.B5.t, "n");
  assert.equal(sh.B5.v, 350);
  assert.equal(sh["!autofilter"], undefined);
  const ultima = XLSX.utils.decode_range(sh["!ref"]).e.r;
  assert.match(sh[XLSX.utils.encode_cell({ r: ultima, c: 0 })].v, /^As mesmas contas/);
});

test("sem resumo (tela ainda carregando): nenhuma linha", () => {
  assert.deepEqual(buildResumoExportRows(null), []);
});

function round2(n) {
  return Math.round(n * 100) / 100;
}

console.log(`\n${passed} testes ok`);
