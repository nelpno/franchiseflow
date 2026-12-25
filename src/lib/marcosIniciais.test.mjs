// node src/lib/marcosIniciais.test.mjs
import assert from "node:assert/strict";
import { marcosIniciais } from "./marcosIniciais.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    console.error(`FALHOU: ${name}`);
    throw error;
  }
}

const HOJE = "2026-12-24";
const facts = { first_sale_at: "2026-12-10T15:00:00Z" };
const naBio = { cardapio_digital_ativo: true, cardapio_link_bio_em: "2026-12-12T12:00:00Z" };
const vendas = (n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({ sale_date: `2026-12-${String(10 + i).padStart(2, "0")}`, contact_id: `c${i}`, ...extra }));
const marco = (r, id) => r.marcos.find((m) => m.id === id);

test("sem primeira venda, sem data ou sem vendas carregadas: nada", () => {
  assert.equal(marcosIniciais({ facts: {}, config: {}, sales: [], hoje: HOJE }), null);
  assert.equal(marcosIniciais({ facts: null, sales: [], hoje: HOJE }), null);
  assert.equal(marcosIniciais({ facts, config: {}, sales: null, hoje: HOJE }), null);
  assert.equal(marcosIniciais(), null);
});

test("só nos 30 dias depois da primeira venda", () => {
  assert.ok(marcosIniciais({ facts, config: {}, sales: vendas(1), hoje: "2027-01-09" }));
  assert.equal(marcosIniciais({ facts, config: {}, sales: vendas(1), hoje: "2027-01-10" }), null);
});

test("venda tarde da noite conta no dia de Brasília", () => {
  const r = marcosIniciais({ facts: { first_sale_at: "2026-12-11T01:30:00Z" }, config: {}, sales: vendas(1), hoje: HOJE });
  assert.equal(marco(r, "primeira_venda").em, "2026-12-10");
});

test("próximo = o primeiro que falta, na ordem", () => {
  const semBio = marcosIniciais({ facts, config: {}, sales: vendas(3), hoje: HOJE });
  assert.equal(semBio.proximo.id, "cardapio_bio");
  assert.equal(semBio.proximo.acao, "Ligar o cardápio");
  assert.equal(marcosIniciais({ facts, config: { cardapio_digital_ativo: true }, sales: vendas(3), hoje: HOJE }).proximo.acao, "Pegar o link");
  const comBio = marcosIniciais({ facts, config: naBio, sales: vendas(3), hoje: HOJE });
  assert.equal(comBio.proximo.id, "dez_vendas");
  assert.equal(comBio.proximo.detalhe, "3 de 10 até agora.");
  assert.equal(comBio.feitos, 2);
});

test("voltou = o mesmo cliente em dois dias; duas vendas no mesmo dia não contam", () => {
  const mesmoDia = [{ sale_date: "2026-12-10", contact_id: "a" }, { sale_date: "2026-12-10", contact_id: "a" }];
  assert.equal(marco(marcosIniciais({ facts, config: {}, sales: mesmoDia, hoje: HOJE }), "cliente_voltou").feito, false);
  const semCliente = [{ sale_date: "2026-12-10", contact_id: null }, { sale_date: "2026-12-12", contact_id: null }];
  assert.equal(marco(marcosIniciais({ facts, config: {}, sales: semCliente, hoje: HOJE }), "cliente_voltou").feito, false);
  const voltou = [...mesmoDia, { sale_date: "2026-12-15", contact_id: "a" }];
  assert.equal(marco(marcosIniciais({ facts, config: {}, sales: voltou, hoje: HOJE }), "cliente_voltou").em, "2026-12-15");
});

test("tudo cumprido: fica 3 dias e some", () => {
  const todas = [...vendas(10), { sale_date: "2026-12-20", contact_id: "c0" }];
  const args = { facts, config: naBio, sales: todas };
  const r = marcosIniciais({ ...args, hoje: "2026-12-23" });
  assert.equal(r.feitos, 4);
  assert.equal(r.proximo, null);
  assert.equal(marcosIniciais({ ...args, hoje: "2026-12-24" }), null);
});

console.log(`${passed} testes de marcosIniciais passaram.`);
