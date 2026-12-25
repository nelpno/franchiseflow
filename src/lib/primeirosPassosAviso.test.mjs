// node src/lib/primeirosPassosAviso.test.mjs
import assert from "node:assert/strict";
import { tarefasFeitas, mensagemPronto, uniao, chaveFeitas } from "./primeirosPassosAviso.js";
import { montarJornada } from "./onboardingJourney.js";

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

const jornada = (feitas, agoraTitulo = "Fazer o primeiro pedido") => ({
  agora: agoraTitulo ? { titulo: agoraTitulo } : null,
  passos: [
    {
      tarefas: [
        { id: "fiscal", tipo: "auto", titulo: "Confirmar os dados", feita: feitas.includes("fiscal") },
        { id: "dica_x", tipo: "dica", titulo: "Uma dica", feita: null },
        { id: "cardapio", tipo: "auto", titulo: "Cardápio pronto", feita: feitas.includes("cardapio") },
      ],
    },
    {
      tarefas: [
        { id: "vendedor", tipo: "auto", titulo: "Preencher o Meu Vendedor", feita: feitas.includes("vendedor") },
        { id: "material_y", tipo: "material", titulo: "Drive", feita: null },
      ],
    },
  ],
});

test("só as tarefas que o dado marca contam", () => {
  assert.deepEqual(tarefasFeitas(jornada(["fiscal", "cardapio", "dica_x"])), ["fiscal", "cardapio"]);
  assert.deepEqual(tarefasFeitas(null), []);
});

test("sem base (null) não avisa", () => {
  assert.equal(mensagemPronto(jornada(["fiscal"]), null), null);
});

test("base vazia avisa a primeira tarefa feita (unidade que começou do zero)", () => {
  assert.equal(
    mensagemPronto(jornada(["fiscal"]), []),
    "Pronto: Confirmar os dados. Próximo: Fazer o primeiro pedido"
  );
});

test("nada novo não avisa", () => {
  assert.equal(mensagemPronto(jornada(["fiscal", "vendedor"]), ["fiscal", "vendedor"]), null);
});

test("tarefa desfeita não avisa", () => {
  assert.equal(mensagemPronto(jornada(["fiscal"]), ["fiscal", "vendedor"]), null);
});

test("última tarefa: sem 'Próximo'", () => {
  assert.equal(mensagemPronto(jornada(["fiscal", "vendedor"], null), ["fiscal"]), "Pronto: Preencher o Meu Vendedor");
});

test("união não repete e aceita null", () => {
  assert.deepEqual(uniao(["a", "b"], ["b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(uniao(null, ["a"]), ["a"]);
});

test("chave por unidade", () => {
  assert.equal(chaveFeitas("maxiexemplo"), "primeiros_passos_feitas_maxiexemplo");
});

test("formato real do montarJornada: o pedido enviado entra, e o aviso usa o título dele", () => {
  const antes = montarJornada({ franchise: {}, config: {}, facts: {}, items: {} });
  const depois = montarJornada({ franchise: {}, config: {}, facts: { first_order_at: "2026-09-17T10:00:00Z" }, items: {} });
  assert.ok(!tarefasFeitas(antes).includes("pedido_enviado"));
  assert.ok(tarefasFeitas(depois).includes("pedido_enviado"));
  const msg = mensagemPronto(depois, tarefasFeitas(antes));
  assert.match(msg, /^Pronto: Fazer o primeiro pedido/);
  assert.match(msg, /Próximo: /);
});

console.log(`${passed} testes de primeirosPassosAviso passaram.`);
