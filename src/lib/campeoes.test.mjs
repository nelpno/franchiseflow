// node src/lib/campeoes.test.mjs — avisos de estoque da Início
import assert from "node:assert/strict";
import { test } from "node:test";
import { avisoDeEstoque, campeoesZerados, diasDesdeUltimaEntrega, nomesResumidos } from "./campeoes.js";

const AGORA = new Date("2026-12-24T18:00:00-03:00");
const venda = (id, quantity, created_at = "2026-12-01T12:00:00-03:00", sale_date = created_at.slice(0, 10)) => ({ inventory_item_id: id, quantity, created_at, sale_date });
const zero = (id, zerado_desde = "2026-12-10T10:00:00-03:00") => ({ id, product_name: `Massa ${id}`, zerado_desde });
const entregue = (d) => ({ status: "entregue", delivered_at: `${d}T15:00:00-03:00` });
const campeao = (n, vendeuDepois = false) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, nome: `Massa ${i}`, vendeuDepois }));

test("campeão é o que mais saiu na unidade: soma das vendas, mínimo de 3, só os 15 primeiros", () => {
  const vendidos = Array.from({ length: 16 }, (_, i) => venda(`m${i}`, 20 - i)).concat(venda("pouco", 2), venda("somado", 2), venda("somado", 30));
  const r = campeoesZerados({ vendidos, zerados: [zero("m0"), zero("m15"), zero("pouco"), zero("somado"), zero("nuncavendeu")] });
  assert.deepEqual(r.map((x) => x.id), ["somado", "m0"]); // m15 é o 17º; "pouco" vendeu 2
});

test("produto só da unidade não entra na conta dos campeões", () => {
  const r = campeoesZerados({ vendidos: [venda("bolo", 50), venda("massa", 5)], zerados: [zero("bolo"), zero("massa")], daFabrica: new Set(["massa"]) });
  assert.deepEqual(r.map((x) => x.id), ["massa"]);
});

test("vendeu depois de zerar = número do app errado; a venda que zerou e a antiga lançada tarde não contam", () => {
  const um = (v) => campeoesZerados({ vendidos: [venda("a", 5), v], zerados: [zero("a")] })[0].vendeuDepois;
  assert.equal(um(venda("a", 1, "2026-12-12T09:00:00-03:00")), true);
  assert.equal(um(venda("a", 1, "2026-12-10T10:01:00-03:00")), false); // a própria venda que zerou
  assert.equal(um(venda("a", 1, "2026-12-12T09:00:00-03:00", "2026-12-05")), false); // venda do dia 5 lançada no dia 12
  assert.equal(campeoesZerados({ vendidos: [venda("a", 5)], zerados: [zero("a", null)] })[0].vendeuDepois, false);
});

test("dias desde a última entrega, pelo dia de Brasília", () => {
  assert.equal(diasDesdeUltimaEntrega([entregue("2026-11-01"), entregue("2026-11-19")], AGORA), 35);
  assert.equal(diasDesdeUltimaEntrega([{ status: "entregue", delivered_at: "2026-12-24T01:00:00Z" }], AGORA), 1); // 22h do dia 23
  assert.equal(diasDesdeUltimaEntrega([{ status: "cancelado", delivered_at: null }], AGORA), null);
});

test("um aviso por vez: acabaram > sem pedido > conferir", () => {
  const tipo = (x) => avisoDeEstoque({ agora: AGORA, pedidos: [entregue("2026-12-10")], ...x })?.tipo ?? null;
  assert.equal(tipo({ campeoes: campeao(3) }), "acabaram");
  assert.equal(tipo({ campeoes: campeao(2) }), null);
  assert.equal(tipo({ campeoes: campeao(4, true) }), "conferir");
  assert.equal(tipo({ campeoes: [...campeao(2), ...campeao(1, true)] }), "conferir");
  assert.equal(tipo({ pedidos: [entregue("2026-11-19")] }), "sem_pedido"); // 35 dias
  assert.equal(tipo({ pedidos: [entregue("2026-11-20")] }), null); // 34
  assert.equal(tipo({ campeoes: campeao(3), pedidos: [entregue("2026-10-01")] }), "acabaram");
  assert.equal(tipo({ campeoes: campeao(4, true), pedidos: [entregue("2026-10-01")] }), "sem_pedido");
});

test("pedido aberto cala o aviso; unidade que nunca recebeu fica com a trilha", () => {
  for (const status of ["pendente", "confirmado", "em_rota"]) {
    assert.equal(avisoDeEstoque({ agora: AGORA, campeoes: campeao(5), pedidos: [{ status }, entregue("2026-10-01")] }), null);
  }
  assert.equal(avisoDeEstoque({ agora: AGORA, campeoes: campeao(5), pedidos: [] }), null);
  assert.equal(avisoDeEstoque({ agora: AGORA, campeoes: campeao(5), pedidos: [{ status: "cancelado" }] }), null);
});

test("nomes: até três por extenso, depois 'e mais N', sem repetir tamanho", () => {
  const n = (...x) => nomesResumidos(x.map((nome) => ({ nome })), (s) => s.replace(/ \d+g$/, ""));
  assert.equal(n("A 500g"), "A");
  assert.equal(n("A 500g", "A 1000g", "B"), "A e B");
  assert.equal(n("A", "B", "C"), "A, B e C");
  assert.equal(n("A", "B", "C", "D"), "A, B e mais 2");
});
