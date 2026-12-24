// node src/lib/feriados.test.mjs — pergunta do feriado na Início (24/12/2026)
import assert from "node:assert/strict";
import { feriadosNacionais, feriadoAPerguntar, comFeriadoFechado, proximosFeriadosLivres, semFeriadoFechado } from "./feriados.js";
import { problemasHorarioEspecial } from "./horarioEspecial.js";

let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }
const seisDias = { working_days: "seg,ter,qua,qui,sex,sab", horario_especial: [] };
const data = (ano, nome) => feriadosNacionais(ano).find((f) => f.nome === nome).data;

test("Sexta-feira Santa bate com o calendário (2026, 2027, 2028, 2030)", () => {
  assert.equal(data(2026, "Sexta-feira Santa"), "2026-04-03");
  assert.equal(data(2027, "Sexta-feira Santa"), "2027-03-26");
  assert.equal(data(2028, "Sexta-feira Santa"), "2028-04-14");
  assert.equal(data(2030, "Sexta-feira Santa"), "2030-04-19");
});

test("pergunta o Natal de 7 dias antes até o próprio dia, e depois passa ao Ano-Novo", () => {
  assert.equal(feriadoAPerguntar(seisDias, { hoje: "2026-12-17" }), null);
  assert.deepEqual(feriadoAPerguntar(seisDias, { hoje: "2026-12-18" }), { data: "2026-12-25", nome: "Natal", dias: 7 });
  assert.equal(feriadoAPerguntar(seisDias, { hoje: "2026-12-25" }).nome, "Natal");
  assert.deepEqual(feriadoAPerguntar(seisDias, { hoje: "2026-12-26" }), { data: "2027-01-01", nome: "Ano-Novo", dias: 6 });
});

test("não pergunta em dia que a unidade já não abre", () => {
  // 15/11/2026 é domingo
  assert.equal(feriadoAPerguntar(seisDias, { hoje: "2026-11-14" })?.nome, "Consciência Negra");
  assert.equal(feriadoAPerguntar({ ...seisDias, working_days: "seg,ter,qua,qui,sex,sab,dom" }, { hoje: "2026-11-14" }).nome, "Proclamação da República");
});

test("domingo só na retirada ou só na entrega também conta como dia que abre", () => {
  const retirada = { ...seisDias, pickup_schedule: [{ days: ["dom"] }] };
  assert.equal(feriadoAPerguntar(retirada, { hoje: "2026-11-14" }).nome, "Proclamação da República");
});

test("não pergunta quando já há horário especial na data (inclusive dentro de férias) nem quando já respondeu", () => {
  const de = (x) => ({ ...seisDias, horario_especial: [x] });
  assert.equal(feriadoAPerguntar(de({ de: "2026-12-25", ate: "2026-12-25", tipo: "fechado" }), { hoje: "2026-12-24" }), null);
  assert.equal(feriadoAPerguntar(de({ de: "2026-12-20", ate: "2027-01-05", tipo: "fechado" }), { hoje: "2026-12-24" }), null);
  assert.equal(feriadoAPerguntar(de({ de: "2026-12-25", tipo: "horario", abre: "09:00", fecha: "12:00" }), { hoje: "2026-12-24" }), null);
  assert.equal(feriadoAPerguntar(seisDias, { hoje: "2026-12-24", respondidos: ["2026-12-25"] }), null);
  assert.equal(feriadoAPerguntar(null, { hoje: "2026-12-24" }), null);
});

test("sem horário cadastrado, pergunta (na dúvida, melhor confirmar)", () => {
  assert.equal(feriadoAPerguntar({ horario_especial: null }, { hoje: "2026-12-24" }).nome, "Natal");
});

test("Vou fechar grava um dia só, passa na regra do salvar, e o Desfazer devolve a lista de antes", () => {
  const antes = [{ de: "2027-01-10", ate: "2027-01-12", tipo: "fechado", vale: "ambos", motivo: "Férias" }];
  const depois = comFeriadoFechado(antes, "2026-12-25", { hoje: "2026-12-24" });
  assert.deepEqual(depois[0], { de: "2026-12-25", ate: "2026-12-25", tipo: "fechado", vale: "ambos", motivo: "Feriado" });
  assert.equal(depois.length, 2);
  assert.deepEqual(problemasHorarioEspecial(depois, "2026-12-24"), []);
  assert.deepEqual(semFeriadoFechado(depois, "2026-12-25"), antes);
});

test("Vou fechar não mexe quando a data já tem horário especial gravado por outra pessoa", () => {
  const dela = [{ de: "2026-12-24", ate: "2026-12-26", tipo: "horario", abre: "09:00", fecha: "12:00", vale: "ambos" }];
  assert.equal(comFeriadoFechado(dela, "2026-12-25", { hoje: "2026-12-24" }), dela);
  assert.deepEqual(semFeriadoFechado(dela, "2026-12-25"), dela);
});

test("atalhos do Meu robô: só os próximos, na ordem, sem os que já estão na lista (nem dentro de um período)", () => {
  const nomes = (lista, hoje, opc) => proximosFeriadosLivres(lista, { hoje, ...opc }).map((f) => f.nome);
  assert.deepEqual(nomes([], "2026-12-24"), ["Natal", "Ano-Novo"], "60 dias não chegam à Sexta-feira Santa");
  assert.deepEqual(nomes([{ de: "2026-12-25", ate: "2026-12-25", tipo: "fechado" }], "2026-12-24"), ["Ano-Novo"]);
  assert.deepEqual(nomes([{ de: "2026-12-24", ate: "2027-01-10", tipo: "fechado" }], "2026-12-24"), []);
  assert.deepEqual(nomes(null, "2026-10-01"), ["Nossa Senhora Aparecida", "Finados", "Proclamação da República"], "no máximo três");
  assert.deepEqual(nomes([], "2026-12-25"), ["Natal", "Ano-Novo"], "o próprio dia ainda conta");
  assert.deepEqual(nomes([], "2026-12-26"), ["Ano-Novo"]);
});

console.log(`\n${passed} testes ok`);
