// node src/lib/avisosSino.test.mjs
import assert from "node:assert/strict";
import { avisosDoSino } from "./avisosSino.js";

const a = (id, title, read = false) => ({ id, title, read });
const lista = [
  a(1, "Estoque baixo", true),
  a(2, "Pedido entregue"),
  a(3, "Estoque baixo"),
  a(4, "Pedido confirmado"),
  a(5, "Pedido entregue"),
  a(6, "Estoque baixo"),
];
const visiveis = avisosDoSino(lista);
assert.deepEqual(visiveis.map((n) => n.id), [1, 2, 4, 5], "só o estoque mais novo; pedido nunca se junta");
assert.equal(visiveis.filter((n) => !n.read).length, 3, "estoque antigo sem ler não segura o número");
assert.deepEqual(avisosDoSino([a(1, "Sentinela: marketing duplicado"), a(2, "Venda lançada duas vezes?"), a(3, null)]).map((n) => n.id), [2, 3], "os antigos da Sentinela somem");
const parada = (id, message) => ({ ...a(id, "Unidade nova parada"), message });
assert.deepEqual(avisosDoSino([parada(1, "A"), parada(2, "B"), parada(3, "A")]).map((n) => n.id), [1, 2], "unidade parada: uma linha por unidade");
assert.deepEqual(avisosDoSino([]), []);
assert.deepEqual(avisosDoSino(null), []);
assert.equal(lista.length, 6, "não mexe na lista de entrada");
console.log("avisosSino: ok");
