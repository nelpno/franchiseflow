// node src/lib/codigoBarras.test.mjs
import assert from "node:assert/strict";
import { ehCodigoBarras, acharPorCodigo, somarBipado } from "./codigoBarras.js";

let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log("ok -", name); }

const MAPA = { "7898232120015": "Massa de Lasanha - 500g", "7898232120022": "Nhoque de Batata - 1kg" };
const PRODUTOS = [
  { id: "a", product_name: "Massa de Lasanha - 500g", sale_price: 12.9, cost_price: 6.2, active: true },
  { id: "b", product_name: "Nhoque de Batata - 1kg", sale_price: 19.9, cost_price: 9, active: false },
];

test("só número de 8 a 14 dígitos é código", () => {
  assert.equal(ehCodigoBarras("7898232120015"), true);
  assert.equal(ehCodigoBarras(" 78982321 "), true);
  assert.equal(ehCodigoBarras("1234567"), false);
  assert.equal(ehCodigoBarras("123456789012345"), false);
  assert.equal(ehCodigoBarras("lasanha"), false);
  assert.equal(ehCodigoBarras("789823212001a"), false);
  assert.equal(ehCodigoBarras(""), false);
});

test("acha o produto da unidade; código desconhecido e produto oculto avisam", () => {
  assert.equal(acharPorCodigo("7898232120015", MAPA, PRODUTOS).produto.id, "a");
  assert.deepEqual(acharPorCodigo("7891000100103", MAPA, PRODUTOS), { erro: "sem_codigo" });
  assert.deepEqual(acharPorCodigo("7898232120022", MAPA, PRODUTOS), { erro: "fora_da_unidade", nome: "Nhoque de Batata - 1kg" });
  assert.deepEqual(acharPorCodigo("7898232120015", MAPA, []), { erro: "fora_da_unidade", nome: "Massa de Lasanha - 500g" });
});

test("somar: +1 na linha que já tem, senão a 1ª vazia, senão linha nova", () => {
  const p = PRODUTOS[0];
  const vazio = [{ inventory_item_id: "", product_name: "", quantity: 1, unit_price: 0, cost_price: 0 }];
  const um = somarBipado(vazio, p);
  assert.equal(um.length, 1);
  assert.deepEqual(um[0], { inventory_item_id: "a", product_name: "Massa de Lasanha - 500g", quantity: 1, unit_price: 12.9, cost_price: 6.2 });
  const dois = somarBipado(um, p);
  assert.equal(dois.length, 1);
  assert.equal(dois[0].quantity, 2);
  const outro = { id: "c", product_name: "Molho", sale_price: 5 };
  const tres = somarBipado(dois, outro);
  assert.equal(tres.length, 2);
  assert.equal(tres[1].inventory_item_id, "c");
  assert.equal(tres[0].quantity, 2, "a linha de antes não muda");
  assert.equal(somarBipado([{ inventory_item_id: "a", quantity: "3" }], p)[0].quantity, 4, "quantidade digitada como texto");
});

console.log(`\n${passed} testes ok`);
