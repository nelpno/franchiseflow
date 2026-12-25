import assert from "node:assert/strict";
import { ITENS_DA_VENDA, CLIENTE_DA_VENDA, separarVendas } from "./vendasComItens.js";
import { getTopProducts } from "./financialCalcs.js";
import { produtosPorVenda, buildSalesExportRows } from "./salesExport.js";

const linhas = [
  { id: "v1", contact_id: "c1", value: 30, customer_name: "Nome antigo", sale_items: [{ id: "b", quantity: 1, unit_price: 10, product_name: "Molho" }, { id: "a", quantity: 2, unit_price: 10, product_name: "Lasanha" }], contacts: { nome: "Ana", telefone: "11" } },
  { id: "v2", contact_id: null, value: 5, customer_name: "Balcão", sale_items: [], contacts: null },
];
const r = separarVendas(linhas);
assert.deepEqual(r.sales.map((s) => s.id), ["v1", "v2"]);
assert.ok(r.sales.every((s) => !("sale_items" in s) && !("contacts" in s)), "a venda sai sem os aninhados");
assert.deepEqual(r.saleItems.map((i) => [i.id, i.sale_id]), [["a", "v1"], ["b", "v1"]], "todo item leva a venda dele, na ordem do id");
assert.deepEqual(r.contatos, { c1: { nome: "Ana", telefone: "11" } });

// as contas da tela comem o resultado como antes
assert.deepEqual(getTopProducts(r.saleItems, 5).map((p) => [p.name, p.quantity, p.revenue]), [["Lasanha", 2, 20], ["Molho", 1, 10]]);
assert.equal(produtosPorVenda(r.saleItems).v1, "2x Lasanha, 1x Molho");
const planilha = buildSalesExportRows(r.sales, r.contatos);
assert.equal(planilha[0].customer, "Ana", "nome de hoje do cadastro ganha da cópia da venda");
assert.equal(planilha[1].customer, "Balcão", "sem cadastro, a cópia da venda");

assert.deepEqual(separarVendas(null), { sales: [], saleItems: [], contatos: {} });
assert.ok(/^sale_items\(/.test(ITENS_DA_VENDA) && /^contacts\(/.test(CLIENTE_DA_VENDA));
console.log("vendasComItens: ok");
