import assert from "node:assert/strict";
import { soTrocaNomeDoCliente, aproveitaSoONome, whatsappDaVendaManda } from "./clienteDaVenda.js";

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

console.log("clienteDaVenda: ok");
