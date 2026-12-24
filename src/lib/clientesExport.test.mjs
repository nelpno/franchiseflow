// node src/lib/clientesExport.test.mjs
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { buildClientesExportRows, CLIENTES_EXPORT_COLUMNS } from "./clientesExport.js";
import { buildExportWorksheet, colunasDoPdf, montarTabelaPdf } from "./exportSheet.js";

const contatos = [
  { nome: "Rosângela Ferreira", telefone: "19900001000", purchase_count: 6, total_spent: "612.40", last_purchase_at: "2026-12-05T02:30:00Z", last_contact_at: "2026-12-20T12:00:00Z", created_at: "2026-03-10T12:00:00Z", source: "bot", bairro: "Centro", endereco: "Rua A, 1", notas: "=cuidado" },
  { nome: null, telefone: null, purchase_count: null, total_spent: null, last_purchase_at: null, last_contact_at: null, created_at: null, source: null, do_not_contact_at: "2026-12-01T00:00:00Z" },
];
const linhas = buildClientesExportRows(contatos);

// número é número, data é data (no fuso do Brasil: 05/12 02:30 UTC ainda é dia 04)
assert.equal(linhas[0].compras, 6);
assert.equal(linhas[0].total, 612.4);
assert.deepEqual([linhas[0].ultima_compra.getDate(), linhas[0].ultima_compra.getMonth()], [4, 11]);
assert.equal(linhas[0].tipo, "Fiel");
assert.equal(linhas[0].origem, "Robô");
// sem dado = vazio, nunca "null" nem data de 1970
assert.deepEqual([linhas[1].nome, linhas[1].telefone, linhas[1].ultima_compra, linhas[1].compras, linhas[1].total], ["", "", null, 0, 0]);
assert.equal(linhas[1].tipo, "Nunca comprou");
assert.equal(linhas[1].nao_chamar, "Sim");

// no Excel: célula numérica e texto que não vira fórmula
const ws = buildExportWorksheet(XLSX, linhas, CLIENTES_EXPORT_COLUMNS);
const col = (key) => XLSX.utils.encode_col(CLIENTES_EXPORT_COLUMNS.findIndex((c) => c.key === key));
assert.equal(ws[`${col("total")}2`].t, "n");
assert.equal(ws[`${col("ultima_compra")}2`].z, "dd/mm/yyyy");
assert.equal(ws[`${col("observacoes")}2`].v, "=cuidado");
assert.equal(ws[`${col("observacoes")}2`].f, undefined);

// no PDF só o que cabe na folha, sem quebrar telefone no meio
assert.equal(colunasDoPdf(CLIENTES_EXPORT_COLUMNS).length, 7);
assert.equal(montarTabelaPdf(linhas, CLIENTES_EXPORT_COLUMNS).body[0][5], "04/12/2026");
assert.deepEqual(buildClientesExportRows(null), []);
console.log("clientesExport ok");
