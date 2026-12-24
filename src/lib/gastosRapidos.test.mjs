// node src/lib/gastosRapidos.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { avisoEntraSozinho, categoriaPeloNome, sugerirCategoria, gastosFrequentes, valorParaCampo } from "./gastosRapidos.js";
import { lerValorBR } from "./donoMovimentos.js";
import { CATEGORY_BY_VALUE } from "./expenseCategories.js";

test("categoria pelo nome: descrições reais das unidades", () => {
  const casos = {
    transporte: ["Frete", "motoboy ubafree", "Pagamento de Uber", "99", "Combustível", "Entregador próprio", "entrega"],
    pessoal: ["Comissão Souza Carnes", "Pró-labore", "prolabore", "Mão de obra", "Salário ajudante", "camiseta uniforme"],
    impostos: ["DAS", "das/luzia", "Pagamento de DAS", "Guia do DAS", "MEI", "INSS"],
    energia: ["Conta de luz", "Enel", "CPFL", "Energia elétrica"],
    internet_telefone: ["Vivo", "recarga celular", "Internet", "Telefone"],
    compra_embalagem: ["Sacolas plásticas", "embalagem/molho", "Lacre", "Bolsa térmica (Natal) 2/2", "Etiquetas para bolsas"],
    compra_insumo: ["Gás", "gelo", "insumo para molho", "Conta de água", "carne"],
    compra_produto: ["Pão de queijo", "queijo ralado", "Molhos"],
    aluguel: ["Aluguel loja", "ponto comercial"],
    marketing: ["Panfletos", "Folders 10x14"],
  };
  for (const [cat, nomes] of Object.entries(casos)) {
    assert.ok(CATEGORY_BY_VALUE[cat], `categoria existe: ${cat}`);
    for (const n of nomes) assert.equal(categoriaPeloNome(n), cat, n);
  }
});

test("nome que não diz a categoria fica sem sugestão", () => {
  for (const n of ["", "  ", "Contador", "Freezer 5/6", "Degustação", "Taxa das maquininhas", "acerto ponto de entrega", "Compra das bandejas", "Gasto diverso"]) {
    assert.equal(categoriaPeloNome(n), null, n || "(vazio)");
  }
});

test("a escolha que a unidade já fez para o mesmo nome vence a regra, e vale a mais recente", () => {
  const g = [
    { description: "Motoboy", category: "outros", expense_date: "2026-11-02", source: "manual" },
    { description: "motoboy ", category: "pessoal", expense_date: "2026-12-01", source: "manual" },
    { description: "Molho", category: "compra_insumo", expense_date: "2026-12-01", source: "external_purchase" },
  ];
  assert.equal(sugerirCategoria("MOTOBOY", g), "pessoal");
  assert.equal(sugerirCategoria("Molho", g), "compra_produto"); // o que entrou sozinho não é escolha dela
  assert.equal(sugerirCategoria("Coisa nova", g), null);
  assert.equal(sugerirCategoria("Uber", undefined), "transporte");
});

test("atalhos: só o que repete, à mão, recente e com nome curto; do mais usado ao menos", () => {
  const hoje = new Date(2026, 11, 24);
  const linha = (description, expense_date, extra = {}) => ({ description, expense_date, category: "transporte", source: "manual", ...extra });
  const g = [
    linha("Frete", "2026-12-20"), linha("frete", "2026-12-10"), linha("FRETE ", "2026-11-10"),
    linha("Gás", "2026-12-01", { category: "compra_insumo", supplier: "Depósito A" }),
    linha("gas", "2026-12-22", { category: "compra_insumo", supplier: "Depósito B" }),
    linha("Uma vez só", "2026-12-20"),
    linha("Antigo", "2026-01-10"), linha("Antigo", "2026-02-10"),
    linha("Pedido à fábrica", "2026-12-10", { source: "purchase_order" }), linha("Pedido à fábrica", "2026-12-11", { source: "purchase_order" }),
    linha("Compra de cem sacolas vermelhas na loja", "2026-12-10"), linha("Compra de cem sacolas vermelhas na loja", "2026-12-12"),
    linha("Abertura", "2026-12-10", { category: "estoque_inicial" }), linha("Abertura", "2026-12-12", { category: "estoque_inicial" }),
  ];
  assert.deepEqual(gastosFrequentes(g, { hoje }), [
    { descricao: "Frete", categoria: "transporte", fornecedor: "" },
    { descricao: "gas", categoria: "compra_insumo", fornecedor: "Depósito B" }, // o jeito mais recente de escrever
  ]);
  assert.equal(gastosFrequentes(g, { hoje, limite: 1 }).length, 1);
  assert.deepEqual(gastosFrequentes([], { hoje }), []);
});

test("avisa só o que o app já lança sozinho; gasto dela com nome parecido passa", () => {
  for (const d of ["Pedido à fábrica", "pedido da Maxi Massas", "Pedido #8acf5856", "compra na fábrica"]) assert.match(avisoEntraSozinho(d) || "", /^O pedido à fábrica/, d);
  for (const d of ["Mensalidade", "mensalidade da Maxi", "Pacote"]) assert.match(avisoEntraSozinho(d) || "", /^A mensalidade/, d);
  for (const d of ["Marketing", "marketing - 2026-08", "Tráfego pago", "verba do anúncio", "marketing do sistema"]) assert.match(avisoEntraSozinho(d) || "", /^A verba/, d);
  for (const d of ["mensalidade canva", "motoboy mensalidade", "facebook", "frete pedido", "buscar mercadoria na fabrica", "instagram de publi", "Frete", "", null]) assert.equal(avisoEntraSozinho(d), null, String(d));
});

test("valor gravado volta igual depois de passar pelo campo", () => {
  for (const v of [1480, 0.5, 86.9, 12345.67]) assert.equal(lerValorBR(valorParaCampo(v)), v);
  assert.equal(valorParaCampo("120.00"), "120,00");
  for (const v of [null, undefined, "", 0, "abc"]) assert.equal(valorParaCampo(v), "");
});
