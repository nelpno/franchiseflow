import assert from "node:assert/strict";
import { mediana, ordenarRetorno, resumoDoRetorno } from "./retornoVerba.js";

const l = (id, verba, vendas, receita, novos = 0, total = receita) => ({
  franchise_id: id, franchise_name: id, verba_bruta: String(verba), vendas_anuncio: vendas, receita_anuncio: String(receita), receita_total: String(total), clientes_novos_anuncio: novos,
});
const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} ≠ ${b}`);

assert.equal(mediana([]), null);
assert.equal(mediana([3, 1, 2]), 2);
assert.equal(mediana([4, 1, 2, 3]), 2.5);

// verba líquida = bruta − 14%: 500 → 430
const r = resumoDoRetorno([l("a", 500, 10, 4300, 30, 8000), l("b", 500, 20, 2150, 10, 2150), l("c", 500, 2, 430, 5, 430), l("d", 500, 0, 0, 0, 100), l("sem", 0, 3, 900, 2, 900)]);
assert.equal(r.unidades.length, 4, "sem verba fica fora da lista");
assert.equal(r.semVerba, 1);
perto(r.unidades[0].porReal, 10);
perto(r.unidades[0].custoPorVenda, 43);
assert.equal(r.unidades[3].custoPorVenda, null, "sem venda não inventa custo");
perto(r.rede.meio, 3);
assert.deepEqual(r.unidades.map((u) => u.baixo), [false, false, true, true]);
assert.equal(r.baixos, 2);
perto(r.rede.porReal, 6880 / 1720);
perto(r.rede.custoPorVenda, 1720 / 32);
perto(r.rede.parteDaVenda, (100 * 7780) / 11580);
assert.equal(r.rede.novos, 45);

assert.deepEqual(ordenarRetorno(r.unidades, "menor").map((u) => u.evo), ["d", "c", "b", "a"]);
assert.deepEqual(ordenarRetorno(r.unidades, "maior").map((u) => u.evo), ["a", "b", "c", "d"]);
assert.deepEqual(ordenarRetorno(r.unidades, "receita").map((u) => u.evo), ["a", "b", "c", "d"]);
assert.deepEqual(ordenarRetorno(r.unidades, "xyz").map((u) => u.evo), ["d", "c", "b", "a"]);

const vazio = resumoDoRetorno([]);
assert.equal(vazio.rede.porReal, null);
assert.equal(vazio.rede.meio, null);
assert.equal(vazio.baixos, 0);

// ninguém registrado pelo anúncio, com a rede registrando: sai do "baixo" e da conta da metade
const s = resumoDoRetorno([l("a", 500, 10, 4300, 30), l("b", 500, 10, 2150, 40), l("c", 500, 1, 43, 25), l("desligada", 700, 1, 74, 0, 9000)]);
assert.deepEqual(s.unidades.map((u) => [u.semRegistro, u.baixo]), [[false, false], [false, false], [false, true], [true, false]]);
perto(s.rede.meio, 5);
assert.equal(s.semRegistro, 1);
assert.equal(resumoDoRetorno([l("a", 500, 1, 43, 0), l("b", 500, 0, 0, 1)]).semRegistro, 0, "começo do mês não acusa ninguém");
console.log("retornoVerba: ok");
