// node src/lib/biTrafegoAcoes.test.mjs : regras do motor do BI de tráfego (skill gestor-trafego-maxi)
import assert from "node:assert/strict";
import { gerarAcoes, leituraDoCusto, prepararUnidades } from "./biTrafegoAcoes.js";

// leitura: sem cor com menos de 30 compradores
assert.equal(leituraDoCusto(10, 29, 37), "poucos");
assert.equal(leituraDoCusto(10, 30, 37), "bom");
assert.equal(leituraDoCusto(37, 40, 37), "media");
assert.equal(leituraDoCusto(60, 40, 37), "caro");

const base = (extra = {}) => ({
  periodo: { ini: "2026-11-01", ate: "2026-11-22", parcial: true, vazio: false },
  rede: { gasto: 3700, gasto_sem_unidade: 0, conversas: 1500, contatos: 1300, compradores: 100, rec7: 9000 },
  unidades: [{ franchise_id: "u1", gasto: 600, conversas: 200, contatos: 170, compradores: 30, rec7: 1500 }],
  massas: [], tipos: [], alertas: [],
  anuncios: [],
  ...extra,
});
const attr = [{ franchise_id: "u1", franchise_name: "Maxi Massas Um", verba_bruta: "700" }];

// anúncio COM comprador nunca é recomendado para pausa (campeão não sai), mesmo gastando muito
let r = gerarAcoes(base({ anuncios: [
  { ad_id: "a", franchise_id: "u1", anuncio: "NHOQUE RECHEADO", massa: "Nhoque", gasto: 400, contatos: 120, compradores: 20 },
  { ad_id: "b", franchise_id: "u1", anuncio: "SOFIOLI", massa: "Sofioli", gasto: 200, contatos: 50, compradores: 10 },
] }), attr);
assert.ok(!r.acoes.some((a) => a.tipo === "pausar"));

// anúncio sem comprador, caro e fora de teste: pausa (e a verba vai para os outros)
r = gerarAcoes(base({ unidades: [{ franchise_id: "u1", gasto: 700, conversas: 200, contatos: 170, compradores: 30, rec7: 1500 }], anuncios: [
  { ad_id: "a", franchise_id: "u1", anuncio: "NHOQUE RECHEADO", massa: "Nhoque", gasto: 500, contatos: 120, compradores: 30 },
  { ad_id: "z", franchise_id: "u1", anuncio: "CANELONE", massa: "Canelone", gasto: 150, contatos: 40, compradores: 0 },
] }), attr);
assert.equal(r.acoes.filter((a) => a.tipo === "pausar").length, 1);

// anúncio de teste e unidade com decisão em andamento ficam de fora
r = gerarAcoes(base({ anuncios: [
  { ad_id: "a", franchise_id: "u1", anuncio: "NHOQUE RECHEADO", massa: "Nhoque", gasto: 500, contatos: 120, compradores: 30 },
  { ad_id: "t", franchise_id: "u1", anuncio: "[IMG-PRECO] SOFIOLI 18/11/26", massa: "Sofioli", gasto: 150, contatos: 40, compradores: 0 },
] }), attr);
assert.ok(!r.acoes.some((a) => a.tipo === "pausar"));
r = gerarAcoes(base({ anuncios: [
  { ad_id: "a", franchise_id: "u1", anuncio: "NHOQUE RECHEADO", massa: "Nhoque", gasto: 500, contatos: 120, compradores: 30 },
  { ad_id: "z", franchise_id: "u1", anuncio: "CANELONE", massa: "Canelone", gasto: 150, contatos: 40, compradores: 0 },
] }), attr, { emAndamento: [{ ids: ["u1"], bloqueia: ["pausar"], motivo: "leitura em andamento" }] });
assert.ok(!r.acoes.some((a) => a.tipo === "pausar"));
assert.equal(r.deixadasDeFora.length, 1);

// rastreio fraco vira selo, não número: unidade com 40% de cobertura e 300 conversas
const u = prepararUnidades(base({ unidades: [{ franchise_id: "u1", gasto: 600, conversas: 300, contatos: 120, compradores: 30, rec7: 1500 }] }), attr)[0];
assert.equal(u.rastreio, "incompleto");
assert.equal(u.leitura, "rastreio");

// verba só com 30+ compradores
r = gerarAcoes(base({ unidades: [{ franchise_id: "u1", gasto: 300, conversas: 200, contatos: 190, compradores: 25, rec7: 1500 }] }), attr);
assert.ok(!r.acoes.some((a) => a.tipo === "verba"));
console.log("biTrafegoAcoes: ok");
