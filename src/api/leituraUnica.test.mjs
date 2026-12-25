// node src/api/leituraUnica.test.mjs
import assert from "node:assert/strict";
import { criarLeituraUnica, ehLeitura } from "./leituraUnica.js";

const B = "https://x.supabase.co/rest/v1/";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const caso = async (nome, f) => { await f(); n += 1; console.log("ok", nome); };
// banco falso: devolve o valor que existia quando o pedido CHEGOU, depois de `ms`
function banco(ms = 20) {
  const b = { valor: 1, idas: 0, canceladas: 0, falhar: false };
  b.fetch = (url, o = {}) => new Promise((ok, erro) => {
    b.idas += 1;
    const lido = b.valor;
    if ((o.method || "GET") !== "GET" && !/rpc\/get_/.test(url)) b.valor += 1;
    o.signal?.addEventListener("abort", () => { b.canceladas += 1; erro(new DOMException("Aborted", "AbortError")); });
    setTimeout(() => (b.falhar ? erro(new TypeError("Failed to fetch")) : ok(new Response(JSON.stringify({ v: lido }), { status: 200, headers: { "content-range": "0-0/1" } }))), ms);
  });
  b.ler = criarLeituraUnica(b.fetch);
  return b;
}
const v = async (p) => (await (await p).json()).v;

await caso("dois pedidos iguais ao mesmo tempo = uma ida, os dois leem o corpo", async () => {
  const b = banco();
  assert.deepEqual(await Promise.all([v(b.ler(B + "sales?a=1")), v(b.ler(B + "sales?a=1")), v(b.ler(B + "sales?a=1"))]), [1, 1, 1]);
  assert.equal(b.idas, 1);
});
await caso("pedido depois que terminou vai ao banco de novo (não é cache)", async () => {
  const b = banco();
  await v(b.ler(B + "sales?a=1")); b.valor = 9;
  assert.equal(await v(b.ler(B + "sales?a=1")), 9);
  assert.equal(b.idas, 2);
});
await caso("url, sessão, página ou corpo diferente não se misturam", async () => {
  const b = banco();
  await Promise.all([
    b.ler(B + "sales?a=1"), b.ler(B + "sales?a=2"),
    b.ler(B + "sales?a=1", { headers: { Authorization: "Bearer A" } }), b.ler(B + "sales?a=1", { headers: { Authorization: "Bearer B" } }),
    b.ler(B + "sales?a=1", { headers: { Range: "0-9" } }),
    b.ler(B + "rpc/get_x", { method: "POST", body: '{"u":1}' }), b.ler(B + "rpc/get_x", { method: "POST", body: '{"u":2}' }),
    b.ler(B + "rpc/get_x", { method: "POST", body: '{"u":2}' }),
  ]);
  assert.equal(b.idas, 7);
});
await caso("gravou no meio: a leitura de depois não recebe a resposta de antes", async () => {
  const b = banco();
  const antes = v(b.ler(B + "sales?a=1"));
  await b.ler(B + "sales", { method: "POST", body: "{}" });
  const depois = v(b.ler(B + "sales?a=1"));
  assert.equal(await antes, 1);
  assert.equal(await depois, 2);
});
await caso("leitura que saiu durante a gravação também não é reaproveitada depois dela", async () => {
  let soltar; const b = banco(40); const lento = b.fetch;
  b.ler = criarLeituraUnica((u, o) => ((o.method || "GET") === "PATCH" ? new Promise((r) => { soltar = () => { b.valor = 5; r(new Response("[]")); }; }) : lento(u, o)));
  const grava = b.ler(B + "sales?id=eq.1", { method: "PATCH", body: "{}" });
  const durante = v(b.ler(B + "sales?a=1"));
  soltar(); await grava;
  assert.equal(await v(b.ler(B + "sales?a=1")), 5);
  assert.equal(await durante, 1);
});
await caso("um desiste, o outro recebe", async () => {
  const b = banco(); const c = new AbortController();
  const a = b.ler(B + "sales?a=1", { signal: c.signal }); const o = v(b.ler(B + "sales?a=1"));
  c.abort();
  await assert.rejects(a, { name: "AbortError" });
  assert.equal(await o, 1); assert.equal(b.idas, 1); assert.equal(b.canceladas, 0);
});
await caso("cancelou e pediu igual logo depois: aproveita a mesma ida", async () => {
  const b = banco(80); const c = new AbortController();
  const a = b.ler(B + "rpc/get_y", { method: "POST", body: "{}", signal: c.signal }).catch((e) => e.name); c.abort();
  assert.equal(await a, "AbortError");
  assert.equal(await v(b.ler(B + "rpc/get_y", { method: "POST", body: "{}" })), 1); assert.equal(b.idas, 1);
});
await caso("todos desistiram: a ida é cancelada depois da folga", async () => {
  const b = banco(2000); const c = new AbortController();
  b.ler(B + "sales?a=1", { signal: c.signal }).catch(() => {}); c.abort();
  await espera(400); assert.equal(b.canceladas, 1);
  assert.equal(b.idas, 1);
});
await caso("sinal já cancelado nem sai", async () => {
  const b = banco(); const c = new AbortController(); c.abort();
  await assert.rejects(b.ler(B + "sales", { signal: c.signal }), { name: "AbortError" }); assert.equal(b.idas, 0);
});
await caso("falha chega a todos e a próxima tentativa vai de novo", async () => {
  const b = banco(); b.falhar = true;
  const r = await Promise.allSettled([b.ler(B + "sales"), b.ler(B + "sales")]);
  assert.ok(r.every((x) => x.status === "rejected")); b.falhar = false;
  assert.equal(await v(b.ler(B + "sales")), 1); assert.equal(b.idas, 2);
});
await caso("pedido travado não segura quem chega depois de 3 s", async () => {
  let t = 0; let idas = 0;
  const ler = criarLeituraUnica(() => { idas += 1; return idas === 1 ? new Promise(() => {}) : Promise.resolve(new Response('{"v":7}')); }, { agora: () => t });
  ler(B + "sales"); t = 3001;
  assert.equal(await v(ler(B + "sales")), 7);
});
await caso("login, arquivo e RPC que grava passam direto", () => {
  assert.equal(ehLeitura("https://x.supabase.co/auth/v1/user", "GET"), false);
  assert.equal(ehLeitura("https://x.supabase.co/storage/v1/object/a", "GET"), false);
  assert.equal(ehLeitura(B + "rpc/save_sale_with_items", "POST"), false);
  assert.equal(ehLeitura(B + "rpc/get_feature_flags", "POST"), true);
  assert.equal(ehLeitura(B + "sales?select=id", "GET"), true);
});
console.log(`leituraUnica: ${n} casos ok`);
