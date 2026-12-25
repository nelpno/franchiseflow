// node src/lib/csProgresso.test.mjs
import assert from "node:assert/strict";
import { hojeSP, trechosDaSemana, numerosDaSemana, linhaDaSemana, linhaDesfechos, linhasDoImpacto, trechoDoImpacto } from "./csProgresso.js";

// hoje em São Paulo: 01h UTC de sexta ainda é quinta aqui
assert.equal(hojeSP(new Date("2026-12-25T01:00:00Z")), "2026-12-24");

// quinta: segunda até hoje e o mesmo trecho da semana anterior
assert.deepEqual(trechosDaSemana(new Date("2026-12-24T15:00:00Z")), {
  ini: "2026-12-21", fim: "2026-12-24", iniAnt: "2026-12-14", fimAnt: "2026-12-17",
});
// segunda e domingo (borda da semana) e virada de ano
assert.deepEqual(trechosDaSemana(new Date("2026-12-21T15:00:00Z")).ini, "2026-12-21");
assert.equal(trechosDaSemana(new Date("2026-12-27T15:00:00Z")).ini, "2026-12-21");
assert.deepEqual(trechosDaSemana(new Date("2027-01-01T15:00:00Z")), {
  ini: "2026-12-28", fim: "2027-01-01", iniAnt: "2026-12-21", fimAnt: "2026-12-25",
});

const progresso = {
  atividade: { conversas: 14, unidades_faladas: 12, combinados_vencidos: 0 },
  desfechos: { resolvido: 1, combinado_feito: 0, resolveu_sozinho: 10 },
};
assert.equal(linhaDaSemana(numerosDaSemana(progresso)), "14 conversas, 12 unidades, 1 resolvido, 0 vencidos");
assert.equal(linhaDaSemana(numerosDaSemana(null)), "0 conversas, 0 unidades, 0 resolvidos, 0 vencidos");
assert.equal(linhaDesfechos(progresso.desfechos), "1 resolvido · 10 resolveram sozinhos (sistema)");
assert.equal(linhaDesfechos({}), "nenhum");

// efeito da conversa: poucos casos sai avisado, grupo vazio não aparece
assert.deepEqual(linhasDoImpacto({ grupos: [{ tipo: "reuniao", n: 2, acima_do_controle: 2 }, { tipo: "mensagem", n: 23, acima_do_controle: 9 }, { tipo: "x", n: 0 }] }).map((l) => l.texto), [
  "Depois de reunião, 2 de 2 unidades venderam mais que as não chamadas (poucos casos para concluir).",
  "Depois de mensagem, 9 de 23 unidades venderam mais que as não chamadas.",
]);
assert.deepEqual(linhasDoImpacto(null), []);
assert.deepEqual(trechoDoImpacto(new Date("2026-12-24T15:00:00Z")), { ini: "2026-10-25", fim: "2026-12-24" });

console.log("OK csProgresso");
