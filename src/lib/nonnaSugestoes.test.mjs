// node src/lib/nonnaSugestoes.test.mjs
import assert from "node:assert/strict";
import { sugestoesDaTela, chaveDaTela, continuacoes, blocosDaResposta, textoParaCopiar } from "./nonnaSugestoes.js";

const textos = (l) => l.map((x) => x.texto);
let n = 0;
const teste = (nome, fn) => { fn(); n++; console.log("ok", nome); };

const TELAS = [
  ["/", "", "inicio"], ["/Dashboard", "", "inicio"], ["/Vendas", "?action=nova-venda", "vendas"], ["/Gestao", "", "gestao"],
  ["/Gestao", "?tab=resultado", "gestao"], ["/Gestao", "?tab=estoque", "estoque"], ["/gestao/", "?tab=reposicao", "reposicao"],
  ["/MyContacts", "", "clientes"], ["/CardapioDigital", "", "cardapio"], ["/FranchiseSettings", "", "robo"],
  ["/Marketing", "", "marketing"], ["/Pagamentos", "", "pagamentos"], ["/Tutoriais", "", "ajuda"], ["/Onboarding", "", "padrao"],
];

teste("cada tela tem 4 sugestões próprias e sem repetir", () => {
  for (const [pathname, search, chave] of TELAS) {
    assert.equal(chaveDaTela(pathname, search), chave, pathname + search);
    const l = sugestoesDaTela({ pathname, search });
    assert.equal(l.length, 4, chave);
    assert.equal(new Set(textos(l)).size, 4, chave);
    assert.ok(l.every((x) => x.icone && x.texto), chave);
  }
  assert.ok(textos(sugestoesDaTela({ pathname: "/FranchiseSettings" })).includes("Como desligo o robô?"));
  assert.deepEqual(textos(sugestoesDaTela({ pathname: "/Onboarding" })), [
    "Quanto eu vendi este mês?", "Faz uma análise do meu mês", "O que está acabando no estoque?", "Até quando posso fazer o pedido da semana?",
  ]);
});

teste("equipe: com e sem unidade, sem depender da tela", () => {
  const com = textos(sugestoesDaTela({ pathname: "/Vendas", equipe: true, comUnidade: true }));
  const sem = textos(sugestoesDaTela({ pathname: "/Vendas", equipe: true }));
  assert.equal(com.length, 4);
  assert.equal(sem.length, 4);
  assert.ok(com.some((t) => /unidade/.test(t)));
  assert.ok(sem.every((t) => !/meu|minha|estoque dela/i.test(t)), "sem unidade não pergunta por número");
});

teste("continuação segue a ferramenta usada", () => {
  assert.deepEqual(continuacoes({ pergunta: "Quanto eu vendi?", ferramentas: ["vendas_do_mes"] }),
    ["Como foi meu faturamento nos últimos 6 meses?", "Qual o melhor dia da semana de venda?"]);
  assert.equal(continuacoes({ ferramentas: ["vendas_do_mes", "resultado_do_mes", "estoque"] })[0], "O que eu vendo menos?");
  assert.equal(continuacoes({ pergunta: "Por que o nhoque não aparece no cardápio?", ferramentas: ["estoque"] })[0], "Como crio um cupom de desconto?");
  assert.equal(continuacoes({ pergunta: "preciso desligar o robô" })[0], "Posso mudar as mensagens do robô?");
  assert.equal(continuacoes({ guias: ["pedido-fabrica"] })[0], "Como a Reposição calcula o que pedir?");
  assert.deepEqual(continuacoes({ pergunta: "oi" }), ["Faz uma análise do meu mês", "O que está acabando no estoque?"]);
});

teste("continuação não repete o que já foi perguntado e completa com o padrão", () => {
  const r = continuacoes({
    ferramentas: ["a_receber"],
    jaPerguntadas: ["como marco que recebi o pix de uma venda", "Quanto eu vendi este mês?"],
  });
  assert.deepEqual(r, ["Faz uma análise do meu mês", "O que está acabando no estoque?"]);
});

teste("texto pronto: sempre oferece reescrever", () => {
  const r = continuacoes({ temTexto: true, jaPerguntadas: ["Faz uma versão mais curta"] });
  assert.deepEqual(r, ["Faz uma versão mais curta", "Faz outra com uma ideia diferente"]);
});

teste("equipe fala da unidade, não em primeira pessoa", () => {
  for (const f of ["vendas_do_mes", "resultado_do_mes", "estoque", "anuncio_do_mes", "clientes_do_mes", "a_receber", "pedidos_fabrica"]) {
    for (const comUnidade of [true, false]) {
      const r = continuacoes({ ferramentas: [f], equipe: true, comUnidade });
      assert.equal(r.length, 2, f);
      assert.ok(r.every((t) => !/\bmeu\b|\bminha\b|\beu\b/i.test(t)), `${f}: ${r}`);
    }
  }
});

teste("equipe sem unidade escolhida não recebe pergunta sobre \"ela\"", () => {
  for (const pergunta of ["o que falta no estoque?", "como foi o anúncio?", "quantos clientes?", "e o frete?"]) {
    const r = continuacoes({ pergunta, equipe: true, comUnidade: false });
    assert.ok(r.every((t) => !/\bela\b|\bdela\b|esta unidade/i.test(t)), `${pergunta}: ${r}`);
  }
});

teste("pergunta sobre o produto continua no produto, não no cliente", () => {
  for (const equipe of [false, true]) {
    const r = continuacoes({ pergunta: "Minha cliente tem alergia a ovo, pode comer o rondelli?", equipe });
    assert.deepEqual(r, ["Quantas pessoas serve um canelone?", "Quanto tempo a massa dura na geladeira?"]);
  }
  const r = continuacoes({ pergunta: "1 canelone serve quantas pessoas?", jaPerguntadas: ["Quantas pessoas serve um canelone?"] });
  assert.ok(!r.includes("Quantas pessoas serve um canelone?"));
});

teste("separa o texto pronto da explicação", () => {
  const b = blocosDaResposta("Segue a mensagem:\n\n> Oi, [nome]!\n> Temos **lasanha**.\n\n> Quer pedir?\n\nMande uma por vez.");
  assert.deepEqual(b.map((x) => x.tipo), ["texto", "pronto", "texto"]);
  assert.equal(b[1].texto, "Oi, [nome]!\nTemos **lasanha**.\n\nQuer pedir?");
  assert.equal(textoParaCopiar(b[1].texto), "Oi, [nome]!\nTemos lasanha.\n\nQuer pedir?");
  assert.deepEqual(blocosDaResposta("Só texto, com 2 > 1."), [{ tipo: "texto", texto: "Só texto, com 2 > 1." }]);
  assert.deepEqual(blocosDaResposta("> um\n\nmeio\n\n> dois").map((x) => x.tipo), ["pronto", "texto", "pronto"]);
  assert.deepEqual(blocosDaResposta(""), []);
});

console.log(`${n} testes ok`);
