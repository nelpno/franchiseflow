// node src/lib/gestaoUnidade.test.mjs
import assert from "node:assert/strict";
import { mesesDaGestao, nomeProduto, pontosDaGestao, posicaoFechada, retornoDoAnuncio } from "./gestaoUnidade.js";

let n = 0;
const test = (nome, fn) => { fn(); n++; };

const rel = {
  meses: [
    { mes: "2026-11", faturamento: 4000, vendas: 28, ticket_medio: 128.5, compras_a_fabrica: 0, verba_anuncio_bruta: 350, pessoas_que_escreveram: 100, vieram_do_anuncio: { compraram: 9 }, escreveram_por_conta: { compraram: 16 }, parcial: false },
    { mes: "2026-12", faturamento: 2000, vendas: 25, pessoas_que_escreveram: 0, parcial: true, robo_disse_que_acabou: 60, chegaram_ao_pagamento_e_nao_compraram: 3 },
  ],
  estoque: { campeoes_de_venda_zerados: [{ produto: "Sofioli 4 Queijos - 700g", vendidos_60d: 18 }, { produto: "Nhoque - 1kg", vendidos_60d: 9 }] },
  comprovantes: { imagens_depois_do_pix_sem_venda_lancada: 2, datas: ["23/12", "23/12", "22/12"] },
  compras_a_fabrica: { dias_desde_o_ultimo_entregue: 41 },
  posicao_na_rede: [
    { mes: "2026-11", faturamento: { de: 70, posicao: 42, mediana_rede: 4682.18 } },
    { mes: "2026-12", faturamento: { de: 72, posicao: 58, mediana_rede: 6809 } },
  ],
  produtos: { mais_vendidos_30d: [{ produto: "Conchiglione - 700g", unidades_30d: 10, unidades_30d_anteriores: 2 }, { produto: "Rondelli", unidades_30d: 9, unidades_30d_anteriores: 9 }] },
};

test("mesesDaGestao: mais novo primeiro, barra pelo maior mês, conversão das duas origens", () => {
  const m = mesesDaGestao(rel);
  assert.deepEqual(m.map((x) => x.mes), ["2026-12", "2026-11"]);
  assert.deepEqual(m.map((x) => x.barra), [50, 100]);
  assert.equal(m[1].conversao, 25);
  assert.equal(m[0].conversao, null); // ninguém escreveu: não é 0%
  assert.equal(m[0].parcial, true);
  assert.deepEqual(mesesDaGestao(null), []);
});

test("posicaoFechada: usa o último mês FECHADO, nunca o parcial", () => {
  const p = posicaoFechada(rel);
  assert.equal(p.mes, "2026-11");
  assert.equal(p.texto, "42ª de 70 em novembro");
  assert.equal(p.abaixo, true);
  assert.equal(posicaoFechada({ meses: [], posicao_na_rede: [] }), null);
});

test("pontosDaGestao: ordem do que segura venda, no máximo 5, com um ponto bom no fim", () => {
  const p = pontosDaGestao(rel);
  assert.equal(p.length, 5);
  assert.deepEqual(p.map((x) => x.chave), ["estoque", "faltou", "pagamento", "comprovante", "bom"]);
  assert.ok(p[0].texto.startsWith("Sofioli 4 Queijos 700g (18), Nhoque 1kg (9)."));
  assert.ok(p[3].texto.includes("23/12, 22/12")); // data repetida aparece uma vez
  assert.equal(p[4].bom, true);
  const todos = pontosDaGestao(rel, { max: 9 }).map((x) => x.chave);
  assert.deepEqual(todos, ["estoque", "faltou", "pagamento", "comprovante", "pedido", "posicao", "bom"]);
});

test("pontosDaGestao: unidade sem problema não inventa ponto", () => {
  assert.deepEqual(pontosDaGestao({ meses: [{ mes: "2026-12", faturamento: 9000 }] }), []);
  assert.deepEqual(pontosDaGestao(null), []);
  assert.equal(nomeProduto("Massa de Pastel - 1kg (rolo)"), "Massa de Pastel 1kg (rolo)");
});

test("retornoDoAnuncio: verba líquida, igual ao quadro Retorno do anúncio; sem verba não inventa número", () => {
  const r = retornoDoAnuncio({ verba_anuncio_bruta: 1000, anuncio: { vendas: 40, receita: 4300 } });
  assert.equal(r.texto, "voltou 5,0×");
  assert.ok(r.dica.includes("Cada venda custou R$ 21,50"));
  assert.equal(retornoDoAnuncio({ verba_anuncio_bruta: null, anuncio: { vendas: 3, receita: 300 } }), null);
  assert.equal(retornoDoAnuncio({ verba_anuncio_bruta: 350, anuncio: { vendas: 0, receita: 0 } }).custoPorVenda, null);
  assert.equal(mesesDaGestao(rel)[0].retorno, null);
});

test("pontosDaGestao: anúncio, variedade e margem só quando fogem do normal", () => {
  const m = { mes: "2026-11", faturamento: 9000, verba_anuncio_bruta: 1000, anuncio: { vendas: 10, receita: 860 } };
  const base = { meses: [m], retorno_rede: { mes: "2026-11", mediana_por_real_bruto: 3.44 } };
  const [p] = pontosDaGestao(base);
  assert.equal(p.chave, "anuncio");
  assert.equal(p.titulo, "Cada R$ 1 de anúncio voltou R$ 1,00 em venda");
  assert.ok(p.texto.includes("R$ 4,00 ou mais"));
  assert.deepEqual(pontosDaGestao({ ...base, meses: [{ ...m, anuncio: { vendas: 30, receita: 2000 } }] }), []);
  const chaves = (sinais) => pontosDaGestao({ meses: [{ mes: "2026-12" }] }, { sinais }).map((x) => x.chave);
  assert.deepEqual(chaves({ mix_distinct_30d: 8, mix_distinct_prev: 15, gross_margin_pct_30d: 77.5 }), ["variedade", "margem"]);
  assert.deepEqual(chaves({ mix_distinct_30d: 0, mix_distinct_prev: 24, gross_margin_pct_30d: 49.8 }), []);
});

test("nome de produto: sem grito e sem item de acerto", () => {
  assert.equal(nomeProduto("COOKIE TRADICIONAL"), "Cookie tradicional");
  assert.equal(nomeProduto("Molho ao Sugo - 500G"), "Molho ao Sugo 500G");
  const [p] = pontosDaGestao({ meses: [{ mes: "2026-12" }], estoque: { campeoes_de_venda_zerados: [{ produto: "Varios", vendidos_60d: 30 }, { produto: "Lasanha A", vendidos_60d: 9 }] } });
  assert.deepEqual(p.produtos, ["Lasanha A"]);
});

test("produto novo não 'subiu de 0'; com pedido a caminho ninguém cobra pedido", () => {
  const [p] = pontosDaGestao({ meses: [{ mes: "2026-12" }], produtos: { mais_vendidos_30d: [{ produto: "Lasanha A", unidades_30d: 26, unidades_30d_anteriores: 0 }] } });
  assert.equal(p.titulo, "Lasanha A começou a vender: 26 em 30 dias");
  const rel = { meses: [{ mes: "2026-12" }], compras_a_fabrica: { dias_desde_o_ultimo_entregue: 40 } };
  assert.deepEqual(pontosDaGestao(rel).map((x) => x.chave), ["pedido"]);
  assert.deepEqual(pontosDaGestao(rel, { pedidoAberto: { data: "20/12" } }), []);
});

console.log(`gestaoUnidade.test.mjs: ${n} testes OK`);
