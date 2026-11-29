// node src/lib/cicloPedido.test.mjs
import assert from "node:assert/strict";
import { proximoCorte, textoCorte } from "./cicloPedido.js";

// Datas em UTC; Brasília = UTC-3. 29/11/2026 é domingo.
const t = (iso) => new Date(iso);
const casos = [
  // [agora UTC, próximo corte UTC esperado, texto]
  ["2026-11-29T21:20:00Z", "2026-11-30T00:00:00Z", "fecha hoje às 21h"], // dom 18h20 BRT
  ["2026-11-29T23:59:00Z", "2026-11-30T00:00:00Z", "fecha hoje às 21h"], // dom 20h59 BRT
  ["2026-11-30T00:00:00Z", "2026-12-07T00:00:00Z", "fecha domingo às 21h, daqui a 7 dias"], // dom 21h00 BRT: já fechou
  ["2026-11-30T02:30:00Z", "2026-12-07T00:00:00Z", "fecha domingo às 21h, daqui a 7 dias"], // dom 23h30 BRT (seg em UTC)
  ["2026-11-28T12:00:00Z", "2026-11-30T00:00:00Z", "fecha amanhã (domingo) às 21h"], // sáb 9h BRT
  ["2026-11-26T15:00:00Z", "2026-11-30T00:00:00Z", "fecha domingo às 21h, daqui a 3 dias"], // qui 12h BRT
  ["2026-12-01T02:00:00Z", "2026-12-07T00:00:00Z", "fecha domingo às 21h, daqui a 6 dias"], // seg 23h BRT
];
for (const [agora, esperado, texto] of casos) {
  assert.equal(proximoCorte(t(agora)).toISOString(), t(esperado).toISOString(), `corte de ${agora}`);
  assert.equal(textoCorte(t(agora)), texto, `texto de ${agora}`);
}
console.log(`cicloPedido: ${casos.length} casos ok`);
