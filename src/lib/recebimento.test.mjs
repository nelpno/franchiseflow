// node src/lib/recebimento.test.mjs — contrato do recebimento (S6.2)
import assert from "node:assert/strict";
import { nasceRecebida, patchRecebimento } from "./recebimento.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

test("chave desligada: nada muda, venda nasce a receber", () => {
  assert.equal(nasceRecebida({ uiV2: false, isEditing: false, aindaVouReceber: false }), false);
  assert.equal(nasceRecebida({ uiV2: false, isEditing: false, aindaVouReceber: true }), false);
});

test("chave ligada: venda nova nasce recebida", () => {
  assert.equal(nasceRecebida({ uiV2: true, isEditing: false, aindaVouReceber: false }), true);
});

test("'ainda vou receber' segura a venda como a receber", () => {
  assert.equal(nasceRecebida({ uiV2: true, isEditing: false, aindaVouReceber: true }), false);
});

test("editar nunca mexe no recebimento", () => {
  assert.equal(nasceRecebida({ uiV2: true, isEditing: true, aindaVouReceber: false }), false);
  assert.equal(nasceRecebida({ uiV2: true, isEditing: true, aindaVouReceber: true }), false);
});

test("patch de recebido e de estorno", () => {
  const agora = new Date("2026-09-28T15:00:00Z");
  assert.deepEqual(patchRecebimento(true, agora), {
    payment_confirmed: true,
    confirmed_at: "2026-09-28T15:00:00.000Z",
  });
  assert.deepEqual(patchRecebimento(false, agora), { payment_confirmed: false, confirmed_at: null });
});

test("reserva paga na entrega com data futura: Recebi traz a venda para hoje (Mogi 16/12)", () => {
  const agora = new Date("2026-12-16T20:42:00Z"); // 17h42 em Brasília
  const sale = { sale_date: "2026-12-17", observacoes: "RESERVA sem pagamento — pagar Cartão na entrega" };
  assert.equal(patchRecebimento(true, agora, sale).sale_date, "2026-12-16");
  const ret = { sale_date: "2026-12-24", observacoes: "RESERVA sem pagamento — pagar Crédito na retirada" };
  assert.equal(patchRecebimento(true, agora, ret).sale_date, "2026-12-16");
});

test("data de hoje em Brasília, não em UTC (23h de Brasília já é amanhã em UTC)", () => {
  const agora = new Date("2026-12-17T02:30:00Z"); // 16/12 23h30 em Brasília
  const sale = { sale_date: "2026-12-17", observacoes: "RESERVA sem pagamento — pagar Cartão na entrega" };
  assert.equal(patchRecebimento(true, agora, sale).sale_date, "2026-12-16");
});

test("segura a data: Pix antes, venda sem reserva, data de hoje ou passada", () => {
  const agora = new Date("2026-12-16T20:42:00Z");
  const pixNoDia = { sale_date: "2026-12-21", observacoes: "RESERVA sem pagamento — pagar Pix no dia, até a saída da entrega" };
  assert.equal("sale_date" in patchRecebimento(true, agora, pixNoDia), false);
  assert.equal("sale_date" in patchRecebimento(true, agora, { sale_date: "2026-12-24", observacoes: null }), false);
  assert.equal("sale_date" in patchRecebimento(true, agora, { sale_date: "2026-12-24", observacoes: "entregar na entrega da tarde" }), false);
  const hoje = { sale_date: "2026-12-16", observacoes: "RESERVA sem pagamento — pagar Cartão na entrega" };
  assert.equal("sale_date" in patchRecebimento(true, agora, hoje), false);
  assert.equal("sale_date" in patchRecebimento(true, agora), false);
});

test("desfazer devolve a data original; voltar sem data original não mexe na data", () => {
  const agora = new Date("2026-12-16T20:42:00Z");
  const sale = { sale_date: "2026-12-17", observacoes: "RESERVA sem pagamento — pagar Cartão na entrega" };
  assert.deepEqual(patchRecebimento(false, agora, sale, "2026-12-17"), { payment_confirmed: false, confirmed_at: null, sale_date: "2026-12-17" });
  assert.equal("sale_date" in patchRecebimento(false, agora, sale), false);
});

console.log(`\n${passed} testes ok`);
