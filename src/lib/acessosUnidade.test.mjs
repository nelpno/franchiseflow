// node src/lib/acessosUnidade.test.mjs
import assert from "node:assert/strict";
import { comConvites, contasParaLigar, conviteParado, usuariosDaUnidade } from "./acessosUnidade.js";

const f = { id: "a", evolution_instance_id: "evo-a" };
const users = [
  { id: "0", role: "admin", email: "dono@x.com", managed_franchise_ids: ["a"] },
  { id: "1", role: "franchisee", email: "ana@x.com", full_name: "Ana Souza", managed_franchise_ids: ["evo-a"] },
  { id: "2", role: "franchisee", email: "bia@x.com", full_name: "Bía Lima", managed_franchise_ids: ["evo-b"] },
  { id: "3", role: "franchisee", email: "solta@x.com", managed_franchise_ids: null },
  { id: "4", role: "manager", email: "bia.gerente@x.com", managed_franchise_ids: [] },
];
assert.deepEqual(usuariosDaUnidade(users, f).map((u) => u.id), ["1", "0"]);
assert.deepEqual(usuariosDaUnidade(null, f), []);
assert.deepEqual(contasParaLigar(users, f, "bia").map((u) => u.id), ["2"]); // sem acento, sem a equipe
assert.deepEqual(contasParaLigar(users, f, "solta@").map((u) => u.id), ["3"]);
assert.deepEqual(contasParaLigar(users, f, "ana"), []); // já entra
assert.deepEqual(contasParaLigar(users, f, "b"), []);
assert.equal(conviteParado({ email: "x@x.com" }), true);
assert.equal(conviteParado({ email: "x@x.com", conta_criada_em: "2026-12-01" }), false);
assert.equal(conviteParado(null), false);
const linhas = comConvites([{ franchise_id: "evo-a" }, { franchise_id: "evo-b" }], [{ franchise_id: "evo-b", email: "b@x.com" }]);
assert.deepEqual(linhas.map((l) => l.convite_parado), [false, true]);
assert.equal(comConvites([{ franchise_id: "evo-a" }], undefined)[0].convite_parado, false);
console.log("OK acessosUnidade");
