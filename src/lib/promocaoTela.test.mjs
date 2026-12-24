// node src/lib/promocaoTela.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atalhosDeData, campoDoErro, dataDaOcasiao, emFaltaNaPromocao, nomeSugerido, sugestoesDePreco } from "./promocaoTela.js";
import { erroDaRegra } from "./promocaoRegras.js";

// ---------- preço sugerido ----------
assert.deepEqual(sugestoesDePreco(97.7), [{ preco: 92.9, pct: 5 }, { preco: 87.9, pct: 10 }, { preco: 82.9, pct: 15 }]);
assert.deepEqual(sugestoesDePreco(null), []);
assert.deepEqual(sugestoesDePreco(0), []);
for (let n = 1; n <= 600; n += 0.37) {
  const s = sugestoesDePreco(n);
  assert.equal(new Set(s.map((x) => x.preco)).size, s.length, `repetido em ${n}`);
  for (const x of s) {
    assert.ok(x.preco < n && x.preco > 0, `${x.preco} de ${n}`);
    assert.ok(Math.round((x.preco % 1) * 100) === 90, `termina em ,90: ${x.preco}`);
    const produtos = [{ produto: "A", preco: n, visivel: true }];
    const r = { tipo: "kit", nome: "Kit X", itens: [{ product_name: "A", qtd: 2 }], preco: x.preco * 2 };
    assert.equal(erroDaRegra(r, produtos, "2026-12-24"), null, `o banco aceitaria ${x.preco} de ${n}`);
  }
}
console.log("promocaoTela: preço sugerido sempre abaixo do normal, em ,90 e dentro do teto ok");

// ---------- datas ----------
assert.deepEqual(atalhosDeData("2026-12-24"), [{ data: "2026-12-27", rotulo: "Domingo 27/12" }, { data: "2026-12-31", rotulo: "Até 31/12" }]);
assert.deepEqual(atalhosDeData("2026-12-27"), [{ data: "2027-01-03", rotulo: "Domingo 03/01" }, { data: "2026-12-31", rotulo: "Até 31/12" }], "domingo: o próximo");
assert.deepEqual(atalhosDeData("2026-12-28"), [{ data: "2027-01-03", rotulo: "Domingo 03/01" }, { data: "2027-01-31", rotulo: "Até 31/01" }], "fim do mês perto: o do mês que vem");
assert.deepEqual(atalhosDeData("2027-01-25"), [{ data: "2027-01-31", rotulo: "Domingo 31/01" }], "domingo é o fim do mês: uma vez só");
assert.deepEqual(dataDaOcasiao("Kit Natal 1 🎄", "2026-12-24"), { nome: "Natal", data: "2026-12-25" });
assert.equal(dataDaOcasiao("Kit Natal 1", "2026-12-26"), null, "já passou");
assert.deepEqual(dataDaOcasiao("Combo da virada", "2026-12-26"), { nome: "Ano-Novo", data: "2026-12-31" });
assert.equal(dataDaOcasiao("Kit 1", "2026-12-24"), null);
console.log("promocaoTela: atalhos de data e ocasião ok");

// ---------- nome ----------
const kit = (...itens) => ({ tipo: "kit", itens: itens.map((i) => (typeof i === "string" ? { product_name: i, qtd: 1 } : i)) });
assert.equal(nomeSugerido(kit("Canelone 4 Queijos - 700g", "Molho Sugo - 500g")), "Kit canelone e molho");
assert.equal(nomeSugerido(kit("Nhoque de Batata - 1kg", "Nhoque Recheado Presunto e Mussarela - 700g")), "Kit nhoque");
assert.equal(nomeSugerido(kit("Massa de Lasanha - 500g", "Molho Sugo - 500g", "Rondelli 4 Queijos - 700g")), "Kit lasanha, molho e rondelli");
assert.equal(nomeSugerido(kit("Canelone 4 Queijos - 700g", { escolha: true, rotulo: "Massa", opcoes: ["Rondelli 4 Queijos - 700g", "Sofioli 4 Queijos - 700g"], qtd: 1 })), "Kit canelone e massa à escolha");
assert.equal(nomeSugerido(kit("Bolsa térmica", "Canelone 4 Queijos - 700g")), "", "produto que não conhece: não inventa");
assert.equal(nomeSugerido({ tipo: "percentual", itens: [] }), "");
const leve = (min_qtd, ...n) => ({ tipo: "percentual", min_qtd, itens: n.map((product_name) => ({ product_name, qtd: 1 })) });
assert.equal(nomeSugerido(leve(4, "Nhoque de Batata - 1kg", "Nhoque Recheado 4 Queijos - 700g")), "Leve 4 pacotes de nhoque");
assert.equal(nomeSugerido(leve(3, "Rondelli 4 Queijos - 700g", "Canelone 4 Queijos - 700g")), "Leve 3 pacotes de massa");
assert.equal(nomeSugerido(leve(2, "Massa de Lasanha - 500g")), "Leve 2 pacotes de massa de lasanha");
assert.equal(nomeSugerido(leve(3, "Molho Sugo - 500g", "Molho de Tomate Mariolla - 250g")), "Leve 3 molhos");
assert.equal(nomeSugerido(leve(3, "Molho Sugo - 500g", "Rondelli 4 Queijos - 700g")), "", "massa com molho: não inventa");
assert.equal(nomeSugerido(leve(3, "Bolsa térmica")), "", "produto que não conhece: não inventa");
const comBrinde = (b, min_qtd = 3) => ({ ...leve(min_qtd, "Canelone 4 Queijos - 700g"), tipo: "brinde", brinde: b && { product_name: b } });
assert.equal(nomeSugerido(comBrinde("Molho de Tomate Mariolla - 250g")), "Molho de presente");
assert.equal(nomeSugerido(comBrinde("Massa de Pastel - 500g (rolo)")), "Massa de pastel de presente");
assert.equal(nomeSugerido(comBrinde("Bolsa térmica", 4)), "Compre 4 e ganhe 1 brinde");
assert.equal(nomeSugerido(comBrinde(null)), "");
assert.equal(nomeSugerido({ ...comBrinde("Molho Sugo - 500g"), itens: [] }), "");
for (const f of ["Massa de Lasanha - 500g", "Conchiglione 4 Queijos - 700g"]) assert.ok(nomeSugerido(leve(10, f)).length <= 40);
assert.equal(nomeSugerido(kit()), "");
console.log("promocaoTela: nome sugerido ok");

// ---------- cada mensagem de erro aponta um campo ----------
const fonte = readFileSync(new URL("./promocaoRegras.js", import.meta.url), "utf8");
const corpo = fonte.slice(fonte.indexOf("export function erroDaRegra"), fonte.indexOf("function ddmmaaaa"));
const mensagens = [...corpo.matchAll(/return (?:"([^"]+)"|`([^`]+)`)/g)].map((m) => m[1] || m[2]);
assert.ok(mensagens.length >= 25, `achou só ${mensagens.length}`);
const semCampo = mensagens.filter((m) => !campoDoErro(m));
assert.deepEqual([...new Set(semCampo)].sort(), ["Escolha o tipo da promoção.", "No máximo 3 promoções ao mesmo tempo. Encerre uma para criar outra.", "Promoção em formato inválido."].sort());
const quer = {
  "O nome da promoção precisa ter de 3 a 40 letras.": "nome", "Duas promoções com o mesmo nome. Dê um nome diferente a cada uma.": "nome",
  "Escolha pelo menos um produto.": "itens", "O kit precisa de pelo menos 2 itens.": "itens", "Digite o preço do kit.": "preco",
  "O preço do kit precisa ser menor que o preço normal.": "preco", "O desconto passou de 35%.": "preco", "Escolha o produto do brinde.": "brinde",
  "O brinde passou de 35% da compra mínima.": "brinde", "A data de validade já passou.": "ate", "Quantas: de 2 a 10.": "min",
  "Desconto: de 1% a 35%, número inteiro.": "pct", "Dê um nome ao item à escolha (ex.: Massa recheada 700g).": "itens",
};
for (const [m, campo] of Object.entries(quer)) {
  assert.ok(mensagens.includes(m), `a mensagem mudou em promocaoRegras: ${m}`);
  assert.equal(campoDoErro(m), campo, m);
}
assert.equal(campoDoErro("Escreva o que o cliente lê no cardápio."), "cliente");
assert.equal(campoDoErro("A frase e os detalhes para o robô passaram de 1500 letras: encurte os detalhes."), "robo");
console.log(`promocaoTela: ${mensagens.length} mensagens de erro com o campo certo ok`);

// ---------- em falta ----------
const P = [{ produto: "A - 1kg", zerado: true }, { produto: "B", zerado: false }, { produto: "C", zerado: true }];
assert.deepEqual(emFaltaNaPromocao(kit("A - 1kg", "B"), P), ["A 1kg"]);
assert.deepEqual(emFaltaNaPromocao(kit("B", { escolha: true, rotulo: "Massa", opcoes: ["A - 1kg", "B"], qtd: 1 }), P), [], "ainda tem uma opção");
assert.deepEqual(emFaltaNaPromocao(kit("B", { escolha: true, rotulo: "Massa", opcoes: ["A - 1kg", "C"], qtd: 1 }), P), ["Massa"]);
assert.deepEqual(emFaltaNaPromocao({ ...kit("A - 1kg", "B"), tipo: "percentual" }, P), [], "sobrou um que conta");
assert.deepEqual(emFaltaNaPromocao({ ...kit("A - 1kg", "C"), tipo: "percentual" }, P), ["A 1kg", "C"]);
assert.deepEqual(emFaltaNaPromocao({ ...kit("B"), tipo: "brinde", brinde: { product_name: "C" } }, P), ["C"]);
console.log("promocaoTela: em falta ok");
