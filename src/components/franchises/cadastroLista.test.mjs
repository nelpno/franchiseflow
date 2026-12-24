// node src/components/franchises/cadastroLista.test.mjs
import assert from "node:assert/strict";
import { montarLinha, contarCadastro, filtrarCadastro, getDisplayName } from "./cadastroLista.js";

const users = [
  { id: "u0", role: "admin", email: "dono@x.com", managed_franchise_ids: ["a"] },
  { id: "u1", role: "franchisee", email: "ana@x.com", full_name: "Ana Souza", managed_franchise_ids: ["evo-a"] },
  { id: "u2", role: "franchisee", email: "bia@x.com", managed_franchise_ids: ["b"] },
];
const ctx = {
  users,
  convitesMap: { "evo-b": { email: "bia@x.com", invited_at: "2026-12-01T10:00:00Z" } },
  onboardingMap: { "evo-b": { pct: 40, status: "in_progress" }, "evo-a": { pct: 100, status: "approved" } },
};
const linhas = [
  { id: "c", evolution_instance_id: "evo-c", city: "Zeta", is_test: true },
  { id: "b", evolution_instance_id: "evo-b", name: "Maxi Massas Bauru", owner_name: "Bia" },
  { id: "a", evolution_instance_id: "evo-a", name: "Maxi Massas Águas", owner_name: "Ana", city: "Águas" },
  { id: "d", evolution_instance_id: "evo-d", name: "Maxi Massas Dourado" },
].map((f) => montarLinha(f, ctx));

assert.equal(getDisplayName({ name: "Maxi Massas Bauru" }), "Bauru");
assert.deepEqual(contarCadastro(linhas), { todas: 3, convite: 1, passos: 1, sem_email: 1 });
// ordem por nome (acento não atrapalha), teste no fim
assert.deepEqual(filtrarCadastro(linhas, "todas", "").map((l) => l.nome), ["Águas", "Bauru", "Dourado", "Zeta"]);
assert.deepEqual(filtrarCadastro(linhas, "sem_email", "").map((l) => l.nome), ["Dourado"]);
assert.deepEqual(filtrarCadastro(linhas, "convite", "").map((l) => l.nome), ["Bauru"]);
// busca: sem acento, por pessoa e por e-mail; franqueado vem antes do admin na linha
assert.deepEqual(filtrarCadastro(linhas, "todas", "aguas").map((l) => l.nome), ["Águas"]);
assert.deepEqual(filtrarCadastro(linhas, "todas", "souza").map((l) => l.nome), ["Águas"]);
assert.deepEqual(filtrarCadastro(linhas, "todas", "bia@x").map((l) => l.nome), ["Bauru"]);
assert.equal(filtrarCadastro(linhas, "todas", "aguas")[0].vinculados[0].email, "ana@x.com");
// filtro desconhecido na URL cai em "Todas"
assert.equal(filtrarCadastro(linhas, "qualquer", "").length, 4);

console.log("OK cadastroLista");
