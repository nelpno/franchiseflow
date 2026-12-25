import assert from "node:assert/strict";
import { soTrocaNomeDoCliente, aproveitaSoONome, buscarClientes, whatsappDaVendaManda } from "./clienteDaVenda.js";

const robo = { id: "v1", source: "bot", contact_id: "c1", customer_name: null, contact_phone: "11987654321" };
const roboComNome = { ...robo, customer_name: "Gabi" };
const manual = { id: "v2", source: "manual", contact_id: "c2", customer_name: "João", contact_phone: "11911112222" };
const manualSemNome = { ...manual, customer_name: "  " };

// nome digitado numa venda do robô: mesmo cliente, só muda o nome
assert.equal(soTrocaNomeDoCliente({ sale: robo, contactId: null, texto: "Elisa da Silva" }), true);
assert.equal(soTrocaNomeDoCliente({ sale: roboComNome, contactId: null, texto: "Gabriela Cordeiro" }), true);
// venda à mão de cliente sem nome: também
assert.equal(soTrocaNomeDoCliente({ sale: manualSemNome, contactId: null, texto: "Maria" }), true);
// venda à mão de cliente com nome: outro nome pode ser outra pessoa, continua como era
assert.equal(soTrocaNomeDoCliente({ sale: manual, contactId: null, texto: "Maria" }), false);
// escolheu um contato na lista, digitou telefone, apagou o campo ou mal começou: não é troca de nome
assert.equal(soTrocaNomeDoCliente({ sale: robo, contactId: "c9", texto: "Elisa" }), false);
assert.equal(soTrocaNomeDoCliente({ sale: robo, contactId: null, texto: "(11) 91234-5678" }), false);
assert.equal(soTrocaNomeDoCliente({ sale: robo, contactId: null, texto: "" }), false);
assert.equal(soTrocaNomeDoCliente({ sale: robo, contactId: null, texto: "E" }), false);
// nome com número de casa ou turma não é telefone
assert.equal(soTrocaNomeDoCliente({ sale: robo, contactId: null, texto: "Silvia Cmm1300" }), true);
// venda sem cliente gravado (removido do cadastro): não há o que manter
assert.equal(soTrocaNomeDoCliente({ sale: { ...robo, contact_id: null }, contactId: null, texto: "Elisa" }), false);
assert.equal(whatsappDaVendaManda(null), false);

// contato sem telefone escolhido na lista: só o nome; com telefone = troca de cliente de verdade
assert.equal(aproveitaSoONome({ sale: robo, contato: { id: "c7", nome: "Taty Furtado", telefone: null } }), true);
assert.equal(aproveitaSoONome({ sale: robo, contato: { id: "c8", nome: "Taty Furtado", telefone: "11955554444" } }), false);
assert.equal(aproveitaSoONome({ sale: robo, contato: { id: "c1", nome: "Elisa", telefone: null } }), false);
assert.equal(aproveitaSoONome({ sale: manual, contato: { id: "c7", nome: "Taty", telefone: null } }), false);
assert.equal(aproveitaSoONome({ sale: robo, contato: { id: "c7", nome: null, telefone: null } }), false);

// busca do cliente na Nova venda: na lista da tela, sem acento, palavras soltas, pedaço do telefone
const carteira = [
  { id: "lead", nome: "Joana Prado", telefone: "5511911110000", purchase_count: 0, last_purchase_at: null },
  { id: "antiga", nome: "João da Silva", telefone: "11922223333", purchase_count: 2, last_purchase_at: "2026-08-02T15:00:00+00:00" },
  { id: "recente", nome: "JOÃO SILVA NETO", telefone: "11933334444", purchase_count: 9, last_purchase_at: "2026-12-20T15:00:00+00:00" },
  { id: "meio", nome: "Maria João", telefone: null, purchase_count: 1, last_purchase_at: "2026-12-22T15:00:00+00:00" },
  { id: "semNome", nome: null, telefone: "5511944445555", purchase_count: 0 },
];
const achados = (t) => buscarClientes(carteira, t).map((c) => c.id);
assert.deepEqual(achados("joao silva"), ["recente", "antiga"]);
assert.deepEqual(achados("joao"), ["recente", "antiga", "meio"]); // começa com o nome; compra mais nova primeiro
assert.deepEqual(achados("joa"), ["recente", "antiga", "lead", "meio"]);
assert.deepEqual(achados("2222-33"), ["antiga"]);
assert.deepEqual(achados("+55 11 94444-5555"), ["semNome"]);
assert.deepEqual(achados("11 1"), ["lead"]);
assert.deepEqual(achados("  "), []);
assert.deepEqual(achados("(, %"), []); // sinal solto não quebra nem traz a carteira inteira
assert.equal(buscarClientes(carteira, "a", 2).length, 2);
assert.deepEqual(buscarClientes(undefined, "ana"), []);


console.log("clienteDaVenda: ok");
