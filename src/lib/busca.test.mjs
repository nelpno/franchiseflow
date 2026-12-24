import test from "node:test";
import assert from "node:assert/strict";
import { casaBusca, casaPessoa } from "./busca.js";

test("acha sem acento, sem maiúscula e com as palavras fora de ordem", () => {
  const nome = "Canelone Brócolis e Mussarela - 700g";
  for (const t of ["brocolis", "BRÓCOLIS", "canelone broc", "broc cane", " 700 canelone "]) assert.ok(casaBusca(nome, t), t);
  for (const t of ["frango", "canelone frango"]) assert.ok(!casaBusca(nome, t), t);
});
test("termo vazio casa com tudo; nome vazio só casa com termo vazio", () => {
  assert.ok(casaBusca("x", "")); assert.ok(casaBusca(null, "  ")); assert.ok(!casaBusca(null, "a"));
});
test("vários campos: a palavra pode estar no nome ou na categoria", () => {
  assert.ok(casaBusca(["Molho Branco", "Molhos"], "molhos branco"));
});
test("pessoa: nome sem acento ou telefone com qualquer pontuação", () => {
  const c = { nome: "João Assunção", telefone: "5511987654321" };
  for (const t of ["joao", "assuncao joao", "(11) 98765", "98765-4321", "4321"]) assert.ok(casaPessoa(c, t), t);
  for (const t of ["maria", "99999", "apto 4321"]) assert.ok(!casaPessoa(c, t), t);
});
test("pessoa sem nome não casa com qualquer busca", () => {
  assert.ok(!casaPessoa({ nome: null, telefone: "5511987654321" }, "ana"));
});
