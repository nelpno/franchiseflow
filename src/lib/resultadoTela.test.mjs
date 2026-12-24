// P3 S17 (itens 2 e 4): regras de exibição da tela nova do Resultado. node src/lib/resultadoTela.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { textoComparacaoSobrou, blocosDoResultado, fraseDeCada100, chaveDoGrupoDeGasto } from "./resultadoTela.js";
import { montarResultadoMes } from "./monthlyReport.js";

const nb = (s) => s.replace(/ /g, " ");

// Setembro com uma venda de data FUTURA (dia 30): conta no total do mês, não no trecho até hoje.
const sales = [
  { id: "a", sale_date: "2026-08-10", value: 300, delivery_fee: 0, discount_amount: 0, card_fee_amount: 0 },
  { id: "b", sale_date: "2026-09-10", value: 400, delivery_fee: 0, discount_amount: 0, card_fee_amount: 0 },
  { id: "c", sale_date: "2026-09-30", value: 1000, delivery_fee: 0, discount_amount: 0, card_fee_amount: 0 },
];
const HOJE = new Date(2026, 8, 28);
const m = montarResultadoMes({ sales, saleItems: [], expenses: [], mesSelecionado: HOJE, hoje: HOJE });

test("item 2: número grande = total do mês; a comparação diz a base (até o dia X) com os dois valores", () => {
  assert.equal(m.sobrou, 1400); // inclui a venda do dia 30
  const t = nb(textoComparacaoSobrou(m.comparacao, m.diaCorte, m.sobrou));
  assert.equal(t, "33% a mais que agosto até o dia 28 (R$ 400,00 contra R$ 300,00)");
  // o texto nunca pode sugerir que a diferença é sobre o total mostrado
  assert.ok(!t.includes("1.400"));
});

test("comparação: sem repetir o número grande, com os dois lados, empate e mês anterior no vermelho", () => {
  const c = (agora, antes, extra = {}) => ({ mesAnterior: "novembro", agora, antes, diff: agora - antes, pct: antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null, mesmoTrecho: true, ...extra });
  const t = (...a) => nb(textoComparacaoSobrou(...a));
  assert.equal(t(c(3659.1, 4306), 24, 3659.1), "15% a menos que novembro até o dia 24 (R$ 4.306,00)");
  assert.equal(t(c(5000, 4000), 24, 5000), "25% a mais que novembro até o dia 24 (R$ 4.000,00)");
  assert.equal(t(c(4000, 4000), 24, 4000), "Igual a novembro até o dia 24");
  assert.equal(t(c(4000, 4000), 24, 4500), "Igual a novembro até o dia 24 (R$ 4.000,00)");
  // novembro no vermelho ou zerado: diferença em reais, nunca porcentagem
  assert.equal(t(c(500, -300), 24, 500), "R$ 800,00 a mais que novembro até o dia 24 (-R$ 300,00)");
  assert.equal(t(c(500, 0), 24, 500), "R$ 500,00 a mais que novembro até o dia 24 (R$ 0,00)");
  // diferença pequena demais para virar 1% e salto grande demais para fazer sentido
  assert.equal(t(c(4010, 4000), 24, 4010), "R$ 10,00 a mais que novembro até o dia 24 (R$ 4.000,00)");
  assert.equal(t(c(4000, 400), 24, 4000), "R$ 3.600,00 a mais que novembro até o dia 24 (R$ 400,00)");
  assert.equal(t(c(800, 1000, { mesmoTrecho: false }), 24, 800), "20% a menos que novembro (R$ 1.000,00)");
  // sobrava e agora falta: diz quanto sobrava, sem porcentagem acima de 100
  assert.equal(t(c(-2140.9, 4306), 24, -2140.9), "Em novembro, até o dia 24, tinham sobrado R$ 4.306,00");
  assert.equal(t(c(-10, 4306, { mesmoTrecho: false }), 24, -10), "Em novembro tinham sobrado R$ 4.306,00");
  assert.equal(t(c(-200, 4306), 24, 300), "Em novembro, até o dia 24, tinham sobrado R$ 4.306,00 (agora faltam R$ 200,00)");
});

test("item 2: mês fechado compara o mês inteiro e mostra a base do anterior", () => {
  const out = montarResultadoMes({ sales, saleItems: [], expenses: [], mesSelecionado: HOJE, hoje: new Date(2026, 9, 2) });
  assert.equal(nb(textoComparacaoSobrou(out.comparacao, out.diaCorte)), "R$ 1.100,00 a mais que agosto (R$ 300,00)");
  assert.equal(textoComparacaoSobrou(null, 28), null);
});

test("item 4: mês vazio troca só os blocos do mês; Estoque, O que mudou, por mês e gastos ficam", () => {
  const vazio = blocosDoResultado({ hasData: false });
  for (const b of ["topo", "avisoFabrica", "vazio", "oQueMudou", "estoque", "porMes", "gastos"]) assert.ok(vazio.includes(b), b);
  assert.ok(!vazio.includes("doMes"));
  const cheio = blocosDoResultado({ hasData: true });
  assert.ok(cheio.includes("doMes") && !cheio.includes("vazio"));
});

test("frase de cada R$ 100: lucro, empate, prejuízo e mês sem entrada", () => {
  assert.equal(fraseDeCada100({ entrou: 1000, sobrou: 180 }), "De cada R$ 100 que entraram, sobraram R$ 18.");
  assert.equal(fraseDeCada100({ entrou: 1000, sobrou: 2 }), "Tudo o que entrou saiu de novo: não sobrou nada.");
  assert.equal(nb(fraseDeCada100({ entrou: 1000, sobrou: -250 })), "Saiu mais do que entrou: faltaram R$ 250,00.");
  assert.equal(fraseDeCada100({ entrou: 0, sobrou: -50 }), null);
});

test("grupo do gasto: pedido à fábrica junta, o resto pela categoria", () => {
  assert.equal(chaveDoGrupoDeGasto({ source: "purchase_order", category: "compra_produto" }), "__fabrica__");
  assert.equal(chaveDoGrupoDeGasto({ source: "manual", category: "aluguel" }), "aluguel");
  assert.equal(chaveDoGrupoDeGasto({ source: "manual" }), "outros");
});
