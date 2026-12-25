// node src/lib/erroEntrada.test.mjs
import assert from "node:assert/strict";
import { erroEntrada } from "./erroEntrada.js";

const casos = [
  [{ code: "invalid_credentials", message: "Invalid login credentials", status: 400 }, "senha"],
  [{ message: "Email not confirmed" }, "senha"],
  [{ message: "Failed to fetch", status: 0 }, "rede"],
  [{ message: "Load failed" }, "rede"],
  [{ message: "NetworkError when attempting to fetch resource." }, "rede"],
  [{ code: "over_email_send_rate_limit", status: 429, message: "For security purposes, you can only request this after 41 seconds." }, "limite"],
  [{ status: 429, message: "Request rate limit reached" }, "limite"],
  [{ message: "Auth session missing!", status: 400 }, "sessao"],
  [{ code: "weak_password", message: "Password is known to be weak" }, "fraca"],
  [{ status: 502, message: "Bad gateway" }, "outro"],
  [null, "outro"],
];
for (const [erro, tipo] of casos) {
  const r = erroEntrada(erro);
  assert.equal(r.tipo, tipo, JSON.stringify(erro));
  assert.doesNotMatch(r.texto, /—|supabase|password|fetch/i);
}
assert.match(erroEntrada(casos[5][0]).texto, /41 segundos/);
console.log(`${casos.length} casos de erroEntrada passaram.`);
