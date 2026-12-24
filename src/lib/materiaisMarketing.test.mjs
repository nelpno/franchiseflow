// Testes puros (node:assert). Rodar: node src/lib/materiaisMarketing.test.mjs
// Fuso do processo em UTC: o mês sai de Brasília, não do aparelho.
process.env.TZ = "UTC";

import assert from "node:assert";
import { detectFileType, linkDoMaterial, mesAtualBR, rotuloDoMaterial, separarMateriais, valeOAnoTodo } from "./materiaisMarketing.js";

const pasta = (id) => `https://drive.google.com/drive/folders/${id}`;
const m = (over = {}) => ({ id: over.title, title: "Postagem", category: "posts", campaign: null, franchise_id: null, file_type: "link", file_path: pasta("x"), month: "2026-12", created_at: "2026-11-30T12:00:00Z", ...over });

// ── link do Drive: tira a conta do navegador de quem copiou ──
assert.equal(linkDoMaterial("https://drive.google.com/drive/u/1/folders/abc?usp=sharing"), "https://drive.google.com/drive/folders/abc?usp=sharing");
assert.equal(linkDoMaterial("https://drive.google.com/drive/u/12/folders/abc"), "https://drive.google.com/drive/folders/abc");
assert.equal(linkDoMaterial(pasta("abc")), pasta("abc"), "link limpo fica como está");
assert.equal(linkDoMaterial("https://exemplo.com/drive/u/1/x"), "https://exemplo.com/drive/u/1/x", "só mexe em link do Drive");
assert.equal(linkDoMaterial(null), null);

// ── tipo e rótulo ──
assert.equal(detectFileType("https://youtu.be/abc"), "video");
assert.equal(detectFileType("https://x.supabase.co/a/b.PDF"), "pdf");
assert.equal(rotuloDoMaterial(m()).onde, "Pasta no Google Drive");
assert.equal(rotuloDoMaterial(m()).abrir, "Abrir a pasta");
assert.equal(rotuloDoMaterial(m({ file_path: "https://drive.google.com/file/d/abc/view" })).abrir, "Abrir o arquivo");
assert.equal(rotuloDoMaterial(m({ file_path: "https://youtu.be/abc", file_type: "video" })).abrir, "Assistir");
assert.equal(rotuloDoMaterial(m({ file_path: "https://x.supabase.co/a/arte.jpg", file_type: null })).tipo, "image");
assert.equal(rotuloDoMaterial(m({ file_path: "https://exemplo.com/a", file_type: "link" })).onde, "Link");

// ── o que vale o ano todo ──
assert.equal(valeOAnoTodo(m()), false);
assert.equal(valeOAnoTodo(m({ campaign: "Institucional" })), true);
assert.equal(valeOAnoTodo(m({ category: "outros" })), true);
assert.equal(valeOAnoTodo(m({ category: "stories" })), false);

// ── a biblioteca como estava em 24/12/2026 ──
const real = [
  m({ title: "Postagem Dezembro", month: "2026-12" }),
  m({ title: "Cardápio digital: artes", month: "2026-12", campaign: "Institucional" }),
  m({ title: "Fichas de produto", month: "2026-12", campaign: "Institucional" }),
  m({ title: "Postagem Novembro", month: "2026-11" }),
  m({ title: "Postagem Outubro", month: "2026-10" }),
  m({ title: "Drive Franqueado", month: "2026-03", category: "outros" }),
  m({ title: "Só da outra unidade", month: "2026-12", franchise_id: "maxioutra" }),
];
const dez = separarMateriais(real, { mesAtual: "2026-12", evoId: "maxijardim" });
assert.deepEqual(dez.doMes.map((f) => f.title), ["Postagem Dezembro"]);
assert.deepEqual(dez.fixos.map((f) => f.title), ["Cardápio digital: artes", "Fichas de produto", "Drive Franqueado"]);
assert.deepEqual(dez.anteriores.map((f) => f.title), ["Postagem Novembro", "Postagem Outubro"]);
assert.equal(dez.atrasado, false);

// virou o mês e a arte nova não chegou: mostra a última e diz que atrasou; as da casa seguem visíveis
const jan = separarMateriais(real, { mesAtual: "2027-01", evoId: "maxijardim" });
assert.equal(jan.atrasado, true);
assert.deepEqual(jan.doMes.map((f) => f.title), ["Postagem Dezembro"]);
assert.equal(jan.fixos.length, 3);
assert.deepEqual(jan.anteriores.map((f) => f.title), ["Postagem Novembro", "Postagem Outubro"]);

// a de janeiro chegou em 30/12: as duas ficam em cima, a nova primeiro
const vesp = separarMateriais([...real, m({ title: "Postagem Janeiro", month: "2027-01" })], { mesAtual: "2026-12", evoId: "maxijardim" });
assert.deepEqual(vesp.doMes.map((f) => f.title), ["Postagem Janeiro", "Postagem Dezembro"]);

// material de outra unidade nunca aparece; o da própria aparece
assert.ok(!JSON.stringify(dez).includes("outra unidade"));
assert.deepEqual(separarMateriais(real, { mesAtual: "2026-12", evoId: "maxioutra" }).doMes.map((f) => f.title), ["Postagem Dezembro", "Só da outra unidade"]);
// sem unidade resolvida: só o que é da rede
assert.equal(separarMateriais(real, { mesAtual: "2026-12" }).doMes.length, 1);

// vazio e lixo
assert.deepEqual(separarMateriais(null), { doMes: [], fixos: [], anteriores: [], atrasado: false });
assert.equal(separarMateriais([m({ month: null })], { mesAtual: "2026-12" }).atrasado, true);

// ── mês de Brasília ──
assert.equal(mesAtualBR(new Date("2027-01-01T02:00:00Z")), "2026-12", "23h de 31/12 em Brasília ainda é dezembro");
assert.equal(mesAtualBR(new Date("2027-01-01T03:30:00Z")), "2027-01");

console.log("materiaisMarketing.test.mjs: ok");
