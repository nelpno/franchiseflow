// node src/lib/convitesStatus.test.mjs
import assert from "node:assert/strict";
import { statusDoConvite, normalizarEmailConvite, primeiroNome } from "./convitesStatus.js";

const agora = new Date("2026-11-29T21:00:00Z"); // 29/11 18h BRT

assert.equal(statusDoConvite(null, agora), null);
assert.equal(statusDoConvite({ email: null }, agora), null);

// Sertãozinho: criou a senha 27/11 e não voltou -> alerta
let s = statusDoConvite({ email: "a@b.com", invited_at: "2026-11-27T12:55:00Z", conta_criada_em: "2026-11-27T13:01:00Z", ultimo_acesso_em: "2026-11-27T13:01:00Z" }, agora);
assert.equal(s.texto, "Criou a senha 27/11 · último acesso 27/11 · sem 1º pedido");
assert.equal(s.tom, "alerta");

// Convite de ontem sem senha, link vencido
s = statusDoConvite({ email: "a@b.com", invited_at: "2026-11-28T12:00:00Z" }, agora);
assert.equal(s.texto, "Convite enviado 28/11 · ainda não criou a senha (link vencido: reenvie)");
assert.equal(s.tom, "alerta");

// Convite de hoje, ainda no prazo
s = statusDoConvite({ email: "a@b.com", invited_at: "2026-11-29T18:00:00Z" }, agora);
assert.equal(s.texto, "Convite enviado 29/11 · ainda não criou a senha");

// Entrou hoje, sem pedido -> neutro
s = statusDoConvite({ email: "a@b.com", invited_at: "2026-11-29T12:00:00Z", conta_criada_em: "2026-11-29T12:10:00Z", ultimo_acesso_em: "2026-11-29T20:00:00Z" }, agora);
assert.equal(s.tom, "neutro");

// Já pediu -> ok
s = statusDoConvite({ email: "a@b.com", conta_criada_em: "2026-11-08T20:00:00Z", primeiro_pedido_em: "2026-11-09T18:53:00Z" }, agora);
assert.deepEqual(s, { texto: "1º pedido enviado 09/11", tom: "ok" });

assert.equal(normalizarEmailConvite("  Maximassas.VilaAugusta@Gmail.com "), "maximassas.vilaaugusta@gmail.com");
assert.equal(primeiroNome("Danilo Souza"), "Danilo");
assert.equal(primeiroNome("maria@x.com"), "");
assert.equal(primeiroNome(""), "");
console.log("convitesStatus: ok");
