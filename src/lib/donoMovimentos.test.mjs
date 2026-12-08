// node src/lib/donoMovimentos.test.mjs
import assert from "node:assert/strict";
import { resumirDono, validarMovimento, ordenarMovimentos, lerValorBR } from "./donoMovimentos.js";

const movs = [
  { id: "a", tipo: "aporte", valor: 3000, data: "2026-10-05", created_at: "2026-10-05T10:00:00Z" },
  { id: "b", tipo: "aporte", valor: "1500.50", data: "2026-11-10", created_at: "2026-11-10T10:00:00Z" },
  { id: "c", tipo: "retirada", valor: 500, data: "2026-12-02", created_at: "2026-12-02T10:00:00Z" },
  { id: "d", tipo: "aporte", valor: 200, data: "2026-12-07", created_at: "2026-12-07T10:00:00Z" },
  { id: "x", tipo: "outro", valor: 999, data: "2026-12-07" },
];

// acumulado desde o começo, recorte = dezembro
const r = resumirDono(movs, { de: "2026-12-01", ate: "2026-12-31" });
assert.equal(r.aportado, 4700.5);
assert.equal(r.retirado, 500);
assert.equal(r.faltaVoltar, 4200.5);
assert.equal(r.voltouAMais, 0);
assert.equal(r.pctVoltou, 11);
assert.equal(r.aportadoNoRecorte, 200);
assert.equal(r.retiradoNoRecorte, 500);
assert.deepEqual(r.noRecorte.map((m) => m.id), ["d", "c"]);

// sem recorte = tudo
const t = resumirDono(movs);
assert.equal(t.noRecorte.length, 4);

// tirou mais do que pôs
const m = resumirDono([{ tipo: "aporte", valor: 100, data: "2026-01-01" }, { tipo: "retirada", valor: 250, data: "2026-02-01" }]);
assert.equal(m.faltaVoltar, 0);
assert.equal(m.voltouAMais, 150);
assert.equal(m.pctVoltou, 100);

// vazio
const v = resumirDono([]);
assert.equal(v.temAlgum, false);
assert.equal(v.pctVoltou, null);

// validação
assert.equal(validarMovimento({ tipo: "aporte", valor: "150,50", data: "2026-12-08" }), null);
assert.match(validarMovimento({ tipo: "", valor: 10, data: "2026-12-08" }), /Escolha/);
assert.match(validarMovimento({ tipo: "aporte", valor: "0", data: "2026-12-08" }), /maior que zero/);
assert.match(validarMovimento({ tipo: "aporte", valor: "20000000", data: "2026-12-08" }), /alto/);
assert.match(validarMovimento({ tipo: "retirada", valor: 10, data: "" }), /data/);

// valor no jeito brasileiro
assert.equal(lerValorBR("1.500"), 1500);
assert.equal(lerValorBR("1.500,50"), 1500.5);
assert.equal(lerValorBR("1500,5"), 1500.5);
assert.equal(lerValorBR("150.75"), 150.75);
assert.equal(lerValorBR("12.345.678"), 12345678);
assert.equal(lerValorBR("R$ 2.000,00"), 2000);
assert.ok(Number.isNaN(lerValorBR("1.5.0")));
assert.ok(Number.isNaN(lerValorBR("1,500,00")));
assert.match(validarMovimento({ tipo: "aporte", valor: "1.5.0", data: "2026-12-08" }), /inválido/);

// ordem
assert.deepEqual(ordenarMovimentos(movs.slice(0, 3)).map((x) => x.id), ["c", "b", "a"]);

console.log("donoMovimentos: ok");
