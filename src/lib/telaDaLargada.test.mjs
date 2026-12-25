// node src/lib/telaDaLargada.test.mjs
import assert from "node:assert/strict";
import { telaDaLargada } from "./telaDaLargada.js";
import { entradaDe } from "./menuApp.js";

const armazem = (o) => ({ length: Object.keys(o).length, key: (i) => Object.keys(o)[i], getItem: (k) => o[k] ?? null });
const dentro = (papel) => armazem({ "sb-abc-auth-token": "{}", ...(papel ? { "ff:papel": papel } : {}) });

assert.deepEqual(telaDaLargada("/", armazem({})), ["Login"]);
assert.deepEqual(telaDaLargada("/Vendas", armazem({ "ff:papel": "franchisee" })), ["Login"]); // saiu da conta
assert.deepEqual(telaDaLargada("/login", dentro("franchisee")), ["Login"]);
assert.deepEqual(telaDaLargada("/set-password", armazem({})), ["SetPassword"]);
assert.deepEqual(telaDaLargada("/", dentro("franchisee")), ["Dashboard", "FranchiseeDashboard"]);
assert.deepEqual(telaDaLargada("/Dashboard", dentro("admin")), ["Dashboard", "AdminHoje"]);
assert.deepEqual(telaDaLargada("/", dentro(null)), ["Dashboard"]);
assert.deepEqual(telaDaLargada("/Vendas", dentro("franchisee")), ["Vendas"]);
assert.deepEqual(telaDaLargada("/Gestao", dentro("franchisee")), ["Gestao"]);
assert.deepEqual(telaDaLargada("/", { get length() { throw new Error("bloqueado"); } }), ["Login"]);
// a porta de entrada da equipe é a mesma do app
for (const papel of ["customer_success", "manager"]) {
  assert.deepEqual(telaDaLargada("/", dentro(papel)), ["CustomerSuccess"]);
  assert.match(String(entradaDe(papel, { pathname: "/", search: "" })), /CustomerSuccess/);
}
assert.ok(!entradaDe("franchisee", { pathname: "/", search: "" }));
console.log("telaDaLargada: ok");
