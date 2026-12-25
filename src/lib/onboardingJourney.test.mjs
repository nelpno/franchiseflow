// node src/lib/onboardingJourney.test.mjs
// Casos com as unidades REAIS medidas em 16/09/2026 (ver plano
// ~/.claude/plans/buzzing-jumping-mango.md, "O que os dados mostraram") — dados fiscais
// completos em todas as unidades novas, então FRANCHISE_OK/CONFIG_COMPLETA valem para
// todos os cenários abaixo (só o que muda é `facts`/`items`/completude do wizard).
import assert from "node:assert/strict";
import { montarJornada, proximoGanho, CHAVES_MAXI_V2 } from "./onboardingJourney.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    console.error(`FALHOU: ${name}`);
    throw error;
  }
}

const FRANCHISE_OK = {
  billing_email: "unidade@maximassas.com.br",
  cpf_cnpj: "12345678000199",
  address_number: "100",
  neighborhood: "Centro",
  city: "Teste - SP",
  state_uf: "SP",
};

// Linha de franchise_configurations: tem tanto os campos fiscais (cep/street_address)
// quanto os do wizard "Meu Vendedor" (has_delivery, agent_name...) — é a mesma tabela.
const CONFIG_COMPLETA = {
  cep: "12345678",
  street_address: "Rua Teste, 100",
  franchise_name: "Maxi Massas Teste",
  neighborhood: "Centro",
  city: "Teste - SP",
  has_delivery: true,
  has_pickup: false,
  max_delivery_radius_km: 20,
  delivery_schedule: [{ days: ["mon"], delivery_start: "18:00", delivery_end: "21:00" }],
  payment_delivery: ["pix"],
  agent_name: "Roberta",
  catalog_image_url: "https://exemplo.com/catalogo.jpg",
  cardapio_digital_ativo: true,
  cardapio_link_bio_em: "2026-12-11T12:00:00Z",
};

// Mesma base, mas sem nada do wizard (só o fiscal) — para os cenários "nada feito ainda".
const CONFIG_SO_FISCAL = {
  cep: "12345678",
  street_address: "Rua Teste, 100",
  neighborhood: "Centro",
  city: "Teste - SP",
};

test("CHAVES_MAXI_V2 batem com journeySteps.js", () => {
  assert.deepEqual(CHAVES_MAXI_V2, [
    "maxi_redes", "maxi_grupo", "maxi_anuncios",
  ]);
});

test("Santa Isabel: robô respondeu e cardápio prontos, sem pedido -> agora = 1º pedido (passo 2, desde 29/11/2026)", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_COMPLETA, // "config do Meu Vendedor completa"
    facts: {
      stock_now: false,
      has_catalog: true,
      first_bot_reply_at: "2026-09-10T16:11:11Z",
      first_order_at: null,
      first_delivered_at: null,
      first_sale_at: null,
      first_sale_with_contact_at: null,
    },
    items: {},
  });

  const passoRobo = jornada.passos.find((p) => p.id === "robo");
  const cardapio = passoRobo.tarefas.find((t) => t.id === "cardapio");
  const roboRespondeu = passoRobo.tarefas.find((t) => t.id === "robo_respondeu");
  assert.equal(cardapio.feita, true);
  assert.equal(roboRespondeu.feita, true);
  assert.equal(passoRobo.pronto, true, "robô atendendo fecha o passo sem nenhum toque");

  const passoPedido = jornada.passos.find((p) => p.id === "pedido");
  assert.equal(passoPedido.tarefas.find((t) => t.id === "pedido_enviado").feita, false);

  assert.ok(jornada.agora, "deveria ter uma tarefa 'agora'");
  assert.equal(jornada.agora.passoId, "pedido");
  assert.equal(jornada.agora.passoNumero, 2);
  assert.equal(jornada.agora.tarefaId, "pedido_enviado");
});

test("Pedido enviado, robô ainda não: agora = passo 3 (robô), preencher o Meu robô primeiro", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_SO_FISCAL,
    facts: { first_order_at: "2026-11-29T20:00:00Z" },
    items: {},
  });
  assert.equal(jornada.passos.find((p) => p.id === "pedido").pronto, true);
  assert.equal(jornada.agora.passoId, "robo");
  assert.equal(jornada.agora.passoNumero, 3);
  assert.equal(jornada.agora.tarefaId, "vendedor");
});

test("Robô e espaço prontos, pedido a caminho: agora = esperar a entrega (passo 4)", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_COMPLETA,
    facts: { has_catalog: true, first_bot_reply_at: "2026-11-30T12:00:00Z", first_order_at: "2026-11-29T20:00:00Z" },
    items: {},
  });
  assert.equal(jornada.agora.passoId, "espaco");
  assert.equal(jornada.agora.passoNumero, 4);
  assert.equal(jornada.agora.tarefaId, "pedido_entregue");
  assert.equal(jornada.agora.espera, true);
});

test("ordem dos passos: dados, pedido, robô, espaço e chegada, lançamento", () => {
  const jornada = montarJornada({ franchise: {}, config: {}, facts: {}, items: {} });
  assert.deepEqual(jornada.passos.map((p) => `${p.numero}:${p.id}`), ["1:dados", "2:pedido", "3:robo", "4:espaco", "5:lancamento"]);
});

test("Uberaba: pedido enviado, ainda não entregue", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_COMPLETA,
    facts: {
      stock_now: false,
      has_catalog: true,
      first_order_at: "2026-09-12T14:06:20Z",
      first_bot_reply_at: "2026-09-12T15:43:29Z",
      first_delivered_at: null,
      first_sale_at: null,
      first_sale_with_contact_at: null,
    },
    items: {},
  });

  const passoPedido = jornada.passos.find((p) => p.id === "pedido");
  assert.equal(passoPedido.tarefas.find((t) => t.id === "pedido_enviado").feita, true);
  // A chegada do pedido mora no passo 4 desde 29/11/2026.
  const passoEspaco = jornada.passos.find((p) => p.id === "espaco");
  assert.equal(passoEspaco.tarefas.find((t) => t.id === "pedido_entregue").feita, false);
});

test("Itapevi: primeira venda feita mas robô não; aviso de vincular cliente; agora aponta pro passo 3 (robô)", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_SO_FISCAL, // wizard incompleto, sem catálogo subido no app
    facts: {
      stock_now: true,
      has_catalog: false,
      first_sale_at: "2026-09-15T14:01:26Z",
      first_order_at: "2026-08-23T23:21:41Z",
      first_delivered_at: "2026-08-27T22:44:33Z",
      first_bot_reply_at: null,
      first_sale_with_contact_at: null,
    },
    items: {},
  });

  const passoLancamento = jornada.passos.find((p) => p.id === "lancamento");
  assert.equal(passoLancamento.tarefas.find((t) => t.id === "primeira_venda").feita, true);

  const passoRobo = jornada.passos.find((p) => p.id === "robo");
  assert.equal(passoRobo.tarefas.find((t) => t.id === "robo_respondeu").feita, false);

  assert.equal(jornada.avisos.length, 1);
  assert.match(jornada.avisos[0], /vincul/i);

  assert.ok(jornada.agora);
  assert.equal(jornada.agora.passoNumero, 3);
});

test("SP20: tudo null/false com fiscal INCOMPLETO -> agora = passo 1 (fiscal)", () => {
  const franchiseIncompleta = { ...FRANCHISE_OK, billing_email: null };
  const jornada = montarJornada({
    franchise: franchiseIncompleta,
    config: CONFIG_SO_FISCAL,
    facts: {},
    items: {},
  });

  assert.ok(jornada.agora);
  assert.equal(jornada.agora.passoId, "dados");
  assert.equal(jornada.agora.tarefaId, "fiscal");
});

test("SP20: tudo null/false com fiscal completo -> agora = 1º pedido (passo 2)", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_SO_FISCAL, // fiscal ok, mas nada do wizard/catálogo
    facts: {},
    items: {},
  });

  const passoDados = jornada.passos.find((p) => p.id === "dados");
  assert.equal(passoDados.pronto, true);

  assert.ok(jornada.agora);
  assert.equal(jornada.agora.passoNumero, 2);
  assert.equal(jornada.agora.tarefaId, "pedido_enviado");
});

test("legado: maxi_grupo entra pela chave antiga 4-4, marcado como legado", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_COMPLETA,
    facts: {},
    items: { "4-4": true },
  });
  const passoRobo = jornada.passos.find((p) => p.id === "robo");
  const maxiGrupo = passoRobo.maxi.find((m) => m.id === "maxi_grupo");
  assert.equal(maxiGrupo.feito, true);
  assert.equal(maxiGrupo.legado, true);

  const maxiRedes = passoRobo.maxi.find((m) => m.id === "maxi_redes");
  assert.equal(maxiRedes.feito, false);
});

test("maxi direto (chave nova) marca feito com data, sem legado", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_COMPLETA,
    facts: {},
    items: { maxi_redes: "2026-09-01T10:00:00Z" },
  });
  const passoRobo = jornada.passos.find((p) => p.id === "robo");
  const maxiRedes = passoRobo.maxi.find((m) => m.id === "maxi_redes");
  assert.equal(maxiRedes.feito, true);
  assert.equal(maxiRedes.legado, false);
  assert.equal(maxiRedes.feitoEm, "2026-09-01T10:00:00Z");
});

test("tudo feito: completo=true, agora=null, porcentagem=100, sem aviso", () => {
  const jornada = montarJornada({
    franchise: FRANCHISE_OK,
    config: CONFIG_COMPLETA,
    facts: {
      stock_now: true,
      has_catalog: true,
      first_order_at: "2026-09-12T11:06:00Z",
      first_delivered_at: "2026-09-21T00:00:00Z",
      first_bot_reply_at: "2026-09-12T15:43:29Z",
      first_sale_at: "2026-09-15T14:01:26Z",
      first_sale_with_contact_at: "2026-09-15T14:05:00Z",
    },
    items: {},
  });

  assert.equal(jornada.completo, true);
  assert.equal(jornada.agora, null);
  assert.equal(jornada.porcentagem, 100);
  assert.equal(jornada.prontos, 5);
  assert.equal(jornada.avisos.length, 0);
});

test("cardápio digital (11/12/2026): só conta ligado E com o link na bio", () => {
  const base = { franchise: FRANCHISE_OK, facts: {}, items: {} };
  const tarefa = (config) =>
    montarJornada({ ...base, config }).passos.find((p) => p.id === "lancamento").tarefas.find((t) => t.id === "cardapio_digital");
  assert.equal(tarefa({ ...CONFIG_COMPLETA, cardapio_digital_ativo: false }).feita, false);
  assert.equal(tarefa({ ...CONFIG_COMPLETA, cardapio_link_bio_em: null }).feita, false);
  assert.equal(tarefa(CONFIG_COMPLETA).feita, true);
  const lanc = montarJornada({ ...base, config: CONFIG_SO_FISCAL }).passos.find((p) => p.id === "lancamento");
  assert.deepEqual(lanc.tarefas.map((t) => t.id), ["meta_business", "posts_do_mes", "cardapio_digital", "avise_conhecidos", "primeira_venda"]);
  assert.equal(lanc.total, 2);
});

test("cardápio ligado sem o link na bio: a trilha pede só a bio", () => {
  const cardapio = (config) =>
    montarJornada({ franchise: FRANCHISE_OK, facts: {}, items: {}, config }).passos.find((p) => p.id === "lancamento").tarefas.find((t) => t.id === "cardapio_digital");
  const soBio = cardapio({ ...CONFIG_COMPLETA, cardapio_link_bio_em: null });
  assert.match(soBio.titulo, /bio/);
  assert.equal(soBio.destinos[0].rotulo, "Pegar o meu link");
  assert.equal(soBio.destinos[0].href, "/CardapioDigital?de=primeiros-passos");
  assert.match(cardapio({ ...CONFIG_COMPLETA, cardapio_digital_ativo: false }).titulo, /^Ligar/);
  assert.match(cardapio(CONFIG_COMPLETA).titulo, /^Ligar/);
});

test("nenhuma tarefa depende de toque: só o dado do sistema marca, e p_* gravado não muda nada", () => {
  const base = { franchise: FRANCHISE_OK, config: CONFIG_SO_FISCAL, facts: {} };
  const semToque = montarJornada({ ...base, items: {} });
  const comToque = montarJornada({ ...base, items: { p_whatsapp_ok: "2026-12-01T10:00:00Z", p_espaco_ok: true, p_pedido_ok: true } });
  assert.deepEqual(comToque, semToque);
  assert.equal(semToque.passos.reduce((n, p) => n + p.total, 0), 8);
});

test("a Maxi faz: página criada e campanha no ar marcam sozinhas; sem elas segue com a Maxi", () => {
  const base = { franchise: FRANCHISE_OK, facts: {}, items: {} };
  const item = (jornada, id) => jornada.passos.flatMap((p) => p.maxi).find((m) => m.id === id);
  const sem = montarJornada({ ...base, config: CONFIG_COMPLETA });
  assert.equal(item(sem, "maxi_redes").feito, false);
  assert.equal(item(sem, "maxi_anuncios").feito, false);
  const com = montarJornada({ ...base, config: { ...CONFIG_COMPLETA, facebook_page_id: "1" }, anuncioDesde: "2026-12-18T12:00:00Z" });
  assert.equal(item(com, "maxi_redes").feito, true);
  assert.equal(item(com, "maxi_redes").automatico, true);
  assert.equal(item(com, "maxi_anuncios").feitoEm, "2026-12-18T12:00:00Z");
  assert.equal(item(com, "maxi_grupo").feito, false);
});

test("espera do pedido: no prazo mostra o pedido; passou do prazo, o botão é falar com a Maxi", () => {
  const base = {
    franchise: FRANCHISE_OK, config: CONFIG_COMPLETA, items: {},
    facts: { has_catalog: true, first_bot_reply_at: "2026-11-30T12:00:00Z", first_order_at: "2026-11-29T20:00:00Z" },
  };
  const noPrazo = montarJornada({ ...base, hoje: new Date("2026-12-05T12:00:00Z") }).agora;
  assert.equal(noPrazo.atrasou, false);
  assert.equal(noPrazo.destinos[0].tipo, "app");
  const passou = montarJornada({ ...base, hoje: new Date("2026-12-12T12:00:00Z") }).agora;
  assert.equal(passou.atrasou, true);
  assert.equal(passou.destinos[0].tipo, "whatsapp");
  assert.match(passou.destinos[0].href, /^https:\/\/wa\.me\//);
});

test("próximo ganho: singular, plural e vazio", () => {
  const robo = montarJornada({ franchise: FRANCHISE_OK, config: CONFIG_SO_FISCAL, facts: { first_order_at: "2026-11-29T20:00:00Z" }, items: {} });
  assert.equal(proximoGanho(robo), "Faltam 3 tarefas para o robô atender.");
  const quase = montarJornada({ franchise: FRANCHISE_OK, config: CONFIG_COMPLETA, facts: { first_order_at: "2026-11-29T20:00:00Z" }, items: {} });
  assert.equal(proximoGanho(quase), "Falta 1 tarefa para o robô atender.");
  assert.equal(proximoGanho({ passos: [], agora: null }), "");
  assert.equal(proximoGanho(null), "");
});

test("toda tarefa tem resumo curto (a tela mostra só ele; o texto longo fica em Como fazer)", () => {
  const jornada = montarJornada({ franchise: {}, config: {}, facts: {}, items: {} });
  for (const passo of jornada.passos) {
    for (const tarefa of passo.tarefas) {
      assert.ok(tarefa.resumo, `sem resumo: ${tarefa.id}`);
      assert.ok(tarefa.resumo.length <= 80, `resumo longo (${tarefa.resumo.length}): ${tarefa.id}`);
      assert.doesNotMatch(tarefa.resumo + tarefa.titulo, /franqueador|[Cc]lique/, `texto antigo em ${tarefa.id}`);
    }
  }
  const comAgora = montarJornada({ franchise: {}, config: {}, facts: {}, items: {} });
  if (comAgora.agora) assert.ok(comAgora.agora.resumo, "agora sem resumo");
});

console.log(`${passed} testes de onboardingJourney passaram.`);
