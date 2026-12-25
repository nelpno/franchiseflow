import assert from "node:assert/strict";
import { diaMaisForte, avisoDiaForte, melhorMesDe, resumoDaVendaNova } from "./vitorias.js";

const brl = (v) => `R$ ${Math.round(v)}`;
const v = (sale_date, value) => ({ sale_date, value, discount_amount: 0, delivery_fee: 0 });
// 8 semanas até 24/12/2026 (quinta): toda sexta vende 100, toda terça e quarta 40
const base = [];
for (let i = 1; i <= 56; i++) {
  const d = new Date(2026, 11, 24 - i, 12);
  const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (d.getDay() === 5) base.push(v(s, 100));
  if (d.getDay() === 2 || d.getDay() === 3) base.push(v(s, 40));
}
assert.equal(diaMaisForte(base, "2026-12-24").nome, "sexta");
assert.match(avisoDiaForte(base, "2026-12-24"), /^Amanhã é sexta/);
assert.match(avisoDiaForte(base, "2026-12-25"), /^Hoje é sexta/);
assert.equal(avisoDiaForte(base, "2026-12-21"), null); // segunda: não ajuda, não aparece
assert.equal(diaMaisForte(base.slice(0, 10), "2026-12-24"), null); // pouca venda
assert.equal(diaMaisForte(base.map((s) => ({ ...s, value: 50 })), "2026-12-24"), null); // empate

const mes = (valor, atual = false) => ({ valor, vendas: valor ? 3 : 0, atual });
assert.equal(melhorMesDe([mes(10), mes(20), mes(30), mes(40, true)]), 4);
assert.equal(melhorMesDe([mes(10), mes(50), mes(30), mes(40, true)]), null);
assert.equal(melhorMesDe([mes(0), mes(10), mes(30), mes(40, true)]), null); // só 2 meses com venda

const dez = [v("2026-12-01", 100), v("2026-12-02", 80), v("2026-12-03", 60), v("2026-12-04", 90), v("2026-12-05", 70)];
const n1 = v("2026-12-24", 60), n2 = v("2026-12-24", 70), n3 = v("2026-12-24", 10);
assert.equal(resumoDaVendaNova({ sales: [...dez, n1], nova: n1, hoje: "2026-12-24", brl }), "Hoje: 1 venda, R$ 60.");
assert.equal(resumoDaVendaNova({ sales: [...dez, n1, n2], nova: n2, hoje: "2026-12-24", brl }), "É o seu melhor dia do mês até agora: R$ 130.");
assert.equal(resumoDaVendaNova({ sales: [...dez, n1, n2, n3], nova: n3, hoje: "2026-12-24", brl }), "Hoje: 3 vendas, R$ 140."); // não repete
assert.equal(resumoDaVendaNova({ sales: [...dez], nova: dez[0], hoje: "2026-12-24", brl }), null); // venda de outro dia
console.log("vitorias: ok");
