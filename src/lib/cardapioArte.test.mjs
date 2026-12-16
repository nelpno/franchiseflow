// node src/lib/cardapioArte.test.mjs
import assert from "node:assert/strict";
import * as A from "./cardapioArte.js";
const { grafia, saborDe, linhasPorPreco, nomeDaUnidade, linhaAtendimento, RECHEADAS } = A;
// o peso sai com espaço fixo ( , para "500 g" não quebrar na arte); o teste compara com espaço comum
const semNb = (f) => (...a) => JSON.parse(JSON.stringify(f(...a) ?? null).replaceAll(" ", " "));
const pesoDe = semNb(A.pesoDe), montarCardapio = semNb(A.montarCardapio), dadosDoCardapio = semNb(A.dadosDoCardapio);

let n = 0; const t = (nome, f) => { f(); n++; };
const AGORA = new Date("2026-11-12T15:00:00Z");
const P = (produto, preco, extra = {}) => ({ produto, preco, visivel: true, zerado: false, zerado_desde: null, ...extra });

t("principais traz os pesos de cada linha (do nome do produto; sem peso vale 700 g)", () => {
  const c = montarCardapio([P("Rondelli 4 Queijos - 700g", 45.8), P("Rondelli Presunto e Mussarela", 39.8), P("Rondelli 4 Queijos - 500g Fatiado", 30)], { agora: AGORA });
  assert.deepEqual(c.principais.find((x) => x.chave === "rondelli").pesos, ["700 g"]);
  const k = montarCardapio([P("Canelone Frango - 700g", 41.9)], { agora: AGORA });
  assert.deepEqual(k.principais[0].pesos, ["700 g"]);
});

t("peso: g, kg, kl, ml, sem peso", () => {
  assert.equal(A.pesoDe("Nhoque de Batata - 1kg").texto, "1 kg", "espaço fixo entre número e unidade");
  assert.deepEqual(pesoDe("Sofioli 4 Queijos - 700g")?.gramas, 700);
  assert.equal(pesoDe("Nhoque de Batata - 1kg")?.texto, "1 kg");
  assert.equal(pesoDe("LASANHA A BOLONHESA - 1 KL")?.gramas, 1000);
  assert.equal(pesoDe("Molho de Tomate Sugo - 500ML")?.texto, "500 ml");
  assert.equal(pesoDe("Lasanha à Bolonhesa - 1,2kg")?.texto, "1,2 kg");
  assert.equal(pesoDe("Pão de queijo chocolate"), null);
});

t("grafia: muçarela, requeijão, só a 1ª maiúscula", () => {
  assert.equal(grafia("Brócolis e Mussarela"), "Brócolis e muçarela");
  assert.equal(grafia("Frango e Requeijao"), "Frango e requeijão");
  assert.equal(grafia("4 Queijos"), "4 queijos");
});

t("sabor: tira família, peso, rolo/fatiado e conectivo", () => {
  const nh = RECHEADAS.find((f) => f.chave === "nhoque_recheado").re;
  assert.equal(saborDe("Nhoque Recheado com Presunto e Mussarela - 700g", nh), "Presunto e muçarela");
  const ro = RECHEADAS.find((f) => f.chave === "rondelli").re;
  assert.equal(saborDe("Rondelli Brócolis e Mussarela - 700g Rolo", ro), "Brócolis e muçarela");
  assert.equal(saborDe("Rondelli 4 Queijos - 500g Fatiado", ro), "4 queijos");
});

t("linhas por preço: junta os de mesmo preço, 4 queijos por último, mais barato antes", () => {
  const l = linhasPorPreco([
    { sabor: "4 queijos", preco: 45.8 }, { sabor: "Presunto e muçarela", preco: 39.8 },
    { sabor: "Brócolis e muçarela", preco: 39.8 }, { sabor: "Frango e requeijão", preco: 39.8 },
  ]);
  assert.deepEqual(l, [
    { rotulo: "Brócolis e muçarela, frango e requeijão, presunto e muçarela", preco: "39,80" },
    { rotulo: "4 queijos", preco: "45,80" },
  ]);
});

// Estoque de Uberaba em 12/11/2026 (o cardápio feito à mão para a Verônica é o gabarito)
const UBERABA = [
  P("Canelone 4 Queijos - 700g", 45.8), P("Canelone Brócolis e Mussarela - 700g", 39.8), P("Canelone Frango e Requeijão - 700g", 39.8),
  P("Canelone Presunto e Mussarela - 700g", 39.8), P("Conchiglione 4 Queijos - 700g", 45.8), P("Conchiglione Brócolis e Mussarela - 700g", 39.8),
  P("Conchiglione Frango e Requeijão - 700g", 39.8), P("Conchiglione Presunto e Mussarela - 700g", 39.8), P("Massa de Lasanha - 500g", 15),
  P("Massa de Pastel - 1kg (rolo)", 25.8), P("Massa de Pastel - 500g (rolo)", 13.8), P("Nhoque de Batata - 1kg", 27), P("Nhoque de Batata - 500g", 13.8),
  P("Nhoque Recheado com 4 Queijos - 700g", 45.8), P("Nhoque Recheado com Calabresa - 700g", 39.8), P("Nhoque Recheado com Mussarela - 700g", 45.8),
  P("Nhoque Recheado com Presunto e Mussarela - 700g", 39.8), P("Rondelli 4 Queijos - 500g Fatiado", 35), P("Rondelli 4 Queijos - 700g Rolo", 45.8),
  P("Rondelli Brócolis e Mussarela - 700g Rolo", 39.8), P("Rondelli Frango e Requeijão - 700g Rolo", 39.8), P("Rondelli Presunto e Mussarela - 500g Fatiado", 31.8),
  P("Rondelli Presunto e Mussarela - 700g Rolo", 39.8), P("Sofioli 4 Queijos - 700g", 45.8), P("Sofioli Brócolis e Mussarela - 700g", 39.8),
  P("Sofioli Frango e Requeijão - 700g", 39.8), P("Sofioli Presunto e Mussarela - 700g", 39.8), P("Molho de Tomate Sugo - 250g", 12.4),
  P("Pão de Queijo Tradicional - 1kg", 27.9),
];

t("Uberaba: 5 recheadas na ordem, com as linhas do cardápio feito à mão", () => {
  const c = montarCardapio(UBERABA, { agora: AGORA });
  assert.deepEqual(c.principais.map((p) => p.nome), ["Sofioli", "Rondelli", "Canelone", "Conchiglione", "Nhoque recheado"]);
  const nh = c.principais.find((p) => p.chave === "nhoque_recheado");
  assert.deepEqual(nh.linhas, [{ rotulo: "Calabresa, presunto e muçarela", preco: "39,80" }, { rotulo: "Muçarela, 4 queijos", preco: "45,80" }]);
  assert.equal(c.principais[1].linhas[0].rotulo, "Brócolis e muçarela, frango e requeijão, presunto e muçarela");
  assert.equal(c.total, UBERABA.length);
  assert.equal(c.outros, 0);
});

t("Uberaba: fatiado, nhoque de batata, pastel, lasanha, molho e pão de queijo embaixo", () => {
  const c = montarCardapio(UBERABA, { agora: AGORA });
  assert.deepEqual(c.grupos.map((g) => g.titulo), ["Rondelli fatiado 500 g", "Nhoque de batata", "Massa de pastel", "Massa de lasanha"]);
  assert.deepEqual(c.grupos[0].linhas, [{ rotulo: "Presunto e muçarela", preco: "31,80" }, { rotulo: "4 queijos", preco: "35,00" }]);
  assert.deepEqual(c.grupos[1].linhas, [{ rotulo: "1 kg", preco: "27,00" }, { rotulo: "500 g", preco: "13,80" }]);
  // destaques da fábrica: pão de queijo (Dugab) e o sugo, que é o Mariolla
  assert.deepEqual(c.destaques.map((d) => d.chave), ["pao", "mariolla"]);
  assert.deepEqual(c.destaques[0].linhas, [{ rotulo: "Tradicional 1 kg", preco: "27,90" }]);
  assert.equal(c.destaques[0].texto, "Com queijo de verdade e pronto para assar.");
  assert.deepEqual(c.destaques[1].linhas, [{ rotulo: "250 g", preco: "12,40" }]);
  assert.match(c.destaques[1].texto, /sem conservantes e sem corantes/);
});

t("fora do cardápio: escondido, sem preço, zerado há mais de 30 dias; zerado recente fica", () => {
  const c = montarCardapio([
    P("Sofioli 4 Queijos - 700g", 45.8, { visivel: false }),
    P("Sofioli Frango e Requeijão - 700g", 0),
    P("Pão de queijo goiaba", 43, { zerado: true, zerado_desde: "2026-09-16T13:06:26Z" }),
    P("Pão de queijo chocolate", 43, { zerado: true, zerado_desde: "2026-11-07T13:06:26Z" }),
  ], { agora: AGORA });
  assert.equal(c.principais.length, 0);
  assert.deepEqual(c.grupos, []);
  assert.deepEqual(c.destaques.map((d) => d.linhas.map((l) => l.rotulo)), [["Chocolate"]]);
  assert.equal(c.destaques[0].texto, "", "sem o tradicional da Dugab, sem a frase da embalagem");
});

t("produto próprio da unidade: fora por padrão, conta em 'outros', entra com incluirOutros", () => {
  const lista = [P("Coca Cola 2 litros", 14), P("Açaí 1kg", 30), P("Sofioli 4 Queijos - 700g", 45.8)];
  const a = montarCardapio(lista, { agora: AGORA });
  assert.equal(a.outros, 2);
  assert.ok(!a.grupos.some((g) => g.chave === "outros"));
  const b = montarCardapio(lista, { agora: AGORA, incluirOutros: true });
  assert.deepEqual(b.grupos.find((g) => g.chave === "outros").linhas.map((l) => l.rotulo), ["Açaí 1kg", "Coca Cola 2 litros"]);
});

t("recheada fora dos 700 g vira grupo próprio; queijo ralado e pão de queijo de vários sabores", () => {
  const c = montarCardapio([
    P("Sofioli de Costela 500g", 32), P("Queijo Parmesão Ralado President 50g", 9.9),
    P("Pão de queijo palito/ tradicional", 30), P("Pão de queijo chocolate", 43), P("Pão de Queijo Recheado com Requeijão - 1Kg", 43),
  ], { agora: AGORA });
  assert.equal(c.principais.length, 0);
  assert.deepEqual(c.grupos.map((g) => g.titulo), ["Sofioli 500 g", "Queijo ralado"]);
  assert.deepEqual(c.grupos[0].linhas, [{ rotulo: "Costela", preco: "32,00" }]);
  assert.equal(c.grupos[1].linhas[0].rotulo, "Parmesão Ralado President 50 g");
  assert.deepEqual(c.destaques[0].linhas.map((l) => l.rotulo), ["Palito/ tradicional", "Chocolate", "Requeijão 1 kg"]);
  assert.ok(c.destaques[0].texto, "tem o tradicional: leva a frase da embalagem");
});

t("recheada sem sabor no nome vira 'Tradicional'; zerado sem data de quando zerou fica fora", () => {
  const c = montarCardapio([P("Sofioli 700g", 39.9), P("Rondelli 4 Queijos - 700g Rolo", 45, { zerado: true, zerado_desde: null })], { agora: AGORA });
  assert.deepEqual(c.principais.map((p) => [p.nome, p.linhas]), [["Sofioli", [{ rotulo: "Tradicional", preco: "39,90" }]]]);
});

t("Mariolla: pelo nome ou pelo sugo da fábrica; molho de outra marca fica em Molhos", () => {
  const c = montarCardapio([P("Molho de Tomate Mariolla - 250g", 9.8), P("Molho ao sugo 500g c/ Manjericão", 15), P("Molho Bolonhesa 500g (Angeli)", 18)], { agora: AGORA });
  assert.deepEqual(c.destaques.map((d) => [d.chave, d.linhas.map((l) => l.rotulo)]), [["mariolla", ["250 g", "500 g"]]]);
  assert.deepEqual(c.grupos.map((g) => [g.titulo, g.linhas.map((l) => l.rotulo)]), [["Molhos", ["Bolonhesa (angeli) 500 g"]]]);
});

t("nome da unidade e linha de atendimento (endereço só de loja)", () => {
  assert.equal(nomeDaUnidade("Maxi Massas Cordeiro e Iracemápolis"), "Cordeiro e Iracemápolis");
  assert.equal(nomeDaUnidade("Maxi Massas", "Uberaba"), "Uberaba");
  assert.equal(linhaAtendimento({ temEntrega: true, temRetirada: true, ehLoja: false, rua: "Rua da Casa, 10" }), "Entrega e retirada");
  assert.equal(linhaAtendimento({ temEntrega: true, temRetirada: true, ehLoja: true, rua: "R. José Bonifácio, 364", bairro: "Leblon" }), "Entrega · Retirada na R. José Bonifácio, 364, Leblon");
  assert.equal(linhaAtendimento({ temEntrega: true, temRetirada: false }), "Entrega");
  assert.equal(linhaAtendimento({ temEntrega: false, temRetirada: true }), "Retirada");
});

t("dados: telefone, link e QR do cardápio digital ligado; sem cardápio o QR abre o WhatsApp", () => {
  const cfg = { franchise_name: "Maxi Massas Uberaba", has_pickup: true, pickup_is_store: true, street_address: "R. José Bonifácio, 364", neighborhood: "Leblon" };
  const a = dadosDoCardapio({ nome: "Maxi Massas Uberaba", ativo: true, url: "https://pedido.maximassas.com.br/uberaba/", whatsapp_pedido: "5534992387278", tem_entrega: true, produtos: UBERABA }, cfg, { agora: AGORA });
  assert.equal(a.unidade, "Uberaba");
  assert.equal(a.whatsapp, "(34) 99238-7278");
  assert.equal(a.link, "pedido.maximassas.com.br/uberaba");
  assert.equal(a.qrUrl, "https://pedido.maximassas.com.br/uberaba/?utm_source=folheto");
  assert.equal(a.atendimento, "Entrega · Retirada na R. José Bonifácio, 364, Leblon");
  const b = dadosDoCardapio({ nome: "Maxi Massas X", ativo: false, url: "https://pedido.maximassas.com.br/x/", whatsapp_pedido: "19999142001", produtos: [] }, {}, { agora: AGORA });
  assert.equal(b.link, "");
  assert.equal(b.qrUrl, "https://wa.me/5519999142001");
  const c = dadosDoCardapio({ produtos: [] }, {}, { agora: AGORA });
  assert.equal(c.qrUrl, ""); assert.equal(c.whatsapp, "");
});

t("escondidos que ficaram fora da arte: só os que entrariam visíveis, da linha da Maxi (Jaraguá 13/11)", () => {
  const ontem = "2026-11-11T13:00:00Z", velho = "2026-09-01T13:00:00Z";
  const prods = [
    P("Sofioli 4 Queijos - 700g", 46, { visivel: false, zerado: true, zerado_desde: ontem }),
    P("Canelone 4 Queijos - 700g", 46),
    P("Rondelli Brócolis - 700g", 41, { visivel: false }),
    P("Conchiglione Frango - 700g", 41, { visivel: false, zerado: true, zerado_desde: velho }), // fora há +30 dias
    P("Nhoque de batata - 1kg", 0, { visivel: false }), // sem preço
    P("Bolo de pote", 15, { visivel: false }), // produto próprio
  ];
  assert.deepEqual(A.escondidosDaArte(prods, { agora: AGORA }), ["Rondelli Brócolis - 700g", "Sofioli 4 Queijos - 700g"]);
  assert.deepEqual(A.escondidosDaArte(prods, { agora: AGORA, incluirOutros: true }),
    ["Bolo de pote", "Rondelli Brócolis - 700g", "Sofioli 4 Queijos - 700g"]);
  assert.deepEqual(A.escondidosDaArte(null), []);
  // com id, para o botão Mostrar do Gerar cardápio
  assert.deepEqual(A.escondidosDaArteItens([P("Rondelli Brócolis - 700g", 41, { id: "x1", visivel: false })], { agora: AGORA }),
    [{ id: "x1", nome: "Rondelli Brócolis - 700g" }]);
  // controle: visível de novo, o Sofioli 4 queijos entra na arte
  const vis = montarCardapio(prods.map((p) => ({ ...p, visivel: true })), { agora: AGORA });
  assert.match(JSON.stringify(vis.principais.find((x) => x.chave === "sofioli")), /4 queijos/);
});

t("produto da unidade (propria) nunca vira sabor Maxi nem ganha foto da Maxi (16/11/2026)", () => {
  const prods = [
    P("Rondelli 4 Queijos - 700g Rolo", 45), // fábrica
    P("Rondelli de Quatro Queijos molho parisiense - 500g", 35, { propria: true }), // prato pronto (Guarulhos)
    P("Sofioli de Costela 500g", 47.9, { propria: true }), // outra marca (Piratininga)
    P("Nhoque de Batata molho ao sugo - 500g", 18, { propria: true }),
    P("Molho de Tomate Sugo - 500g", 16, { propria: true }), // não é o Mariolla
    P("Pão de Queijo Tradicional Premium 1 kg", 33.9, { propria: true }), // outra marca: sem destaque/foto da Dugab
  ];
  const c = montarCardapio(prods, { agora: AGORA });
  const txt = JSON.stringify(c);
  assert.doesNotMatch(txt, /parisiense|costela/i, "prato pronto e outra marca fora da linha Maxi");
  assert.equal(c.principais.find((x) => x.chave === "rondelli").linhas.length, 1, "só o rondelli da fábrica");
  assert.equal(c.destaques.find((d) => d.chave === "mariolla"), undefined, "molho da unidade não vira Mariolla");
  assert.equal(c.destaques.find((d) => d.chave === "pao"), undefined, "pão de outra marca não ganha o destaque com foto");
  assert.match(JSON.stringify(c.grupos.find((g) => g.chave === "pao")), /premium/i, "pão de outra marca fica em lista simples");
  assert.equal(c.outros, 3, "prato pronto, Sofioli de Costela e nhoque ao sugo vão para Outros produtos");
  const comOutros = montarCardapio(prods, { agora: AGORA, incluirOutros: true });
  assert.match(JSON.stringify(comOutros.grupos.find((g) => g.chave === "outros")), /parisiense/);
  // controle: o mesmo nome vindo da fábrica (propria ausente) continua sabor Maxi
  const fab = montarCardapio([P("Sofioli de Costela 500g", 47.9)], { agora: AGORA });
  assert.match(JSON.stringify(fab.grupos.concat(fab.principais)), /costela/i);
  // pão da fábrica junto com o de outra marca: destaque mantido
  const ambos = montarCardapio([P("Pão de Queijo Tradicional - 1kg", 29.9), P("Pão de Queijo Tradicional Premium 1 kg", 33.9, { propria: true })], { agora: AGORA });
  const dPao = ambos.destaques.find((d) => d.chave === "pao");
  assert.ok(dPao);
  assert.doesNotMatch(JSON.stringify(dPao.linhas), /premium/i, "pão de outra marca não fica sob a foto da Dugab");
  assert.match(JSON.stringify(ambos.grupos.find((g) => g.chave === "pao-outros")), /Outros pães de queijo.*premium/i);
  assert.equal(A.escondidosDaArte([P("Rondelli ao sugo - 500g", 30, { visivel: false, propria: true })], { agora: AGORA }).length, 0);
  // queijo ralado da unidade entra na arte (seção por tipo): escondido, aparece no aviso
  assert.deepEqual(A.escondidosDaArte([P("Queijo Ralado Vigor 50g", 9, { visivel: false, propria: true })], { agora: AGORA }), ["Queijo Ralado Vigor 50g"]);
});

console.log(`cardapioArte: ${n} testes ok`);
