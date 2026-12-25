// node src/lib/csMural.test.mjs
import assert from "node:assert/strict";
import {
  CANAL_LABEL,
  RESULTADO_LABEL,
  DESFECHO_LABEL,
  MOTIVO_LABEL,
  VOLTAR_EM_OPCOES,
  agruparPorRaia,
  linhaCurta,
  calcularNextAt,
  linhaVenda,
  rotuloVoltaEm,
  dataDDMM,
  fraseReabertura,
  linhaVoltou,
  linhaAcordo,
  deveLigar,
  linhaUltimoCombinado,
  validarRegistro,
  voltarEmPadrao,
  notaCsPorUnidade,
  linhaHoje,
  linhaRisco,
  precisaLigar,
  linhaSemResposta,
  motivoDoCartao,
  mensagemDoCartao,
  temFraseDoCartao,
  MENSAGEM_LOTE,
  SEM_RESPOSTA_LIGAR,
  lerCartaoTrafego,
  cartoesEmFoco,
  raiaDoCartao,
  feitoHoje,
  montarPauta,
  linhaResposta,
  RESULTADOS_POR_USO,
  RESULTADO_CURTO,
  TEXTO_DO_RESULTADO,
  assuntosAbertos,
  cartoesGuardados,
  linhaOrientacao,
  chaveDaLinha,
  linhaConversa,
  mensagemDeAgora,
  montarLista,
  partesDoPedido,
  proximaDaPauta,
  respostaEmPartes,
  saiSozinho,
  resumoDaLinha,
  sinalDaLinha,
  textoEnviei,
} from "./csMural.js";
import { formatBRLInteger } from "./formatters.js";

let n = 0;
const test = (name, fn) => { fn(); n++; };

test("rótulos têm as chaves do contrato", () => {
  assert.equal(CANAL_LABEL.mensagem, "Mensagem");
  assert.equal(CANAL_LABEL.reuniao, "Reunião feita");
  assert.equal(RESULTADO_LABEL.vai_fazer, "Respondeu e vai fazer");
  assert.equal(DESFECHO_LABEL.vai_para_nelson, "Vai para o Nelson");
  assert.equal(MOTIVO_LABEL.sem_venda, "Sem venda");
  assert.equal(Object.keys(MOTIVO_LABEL).length, 7); // + sem_verba (04/12/2026)
});

test("agruparPorRaia separa resolveu_sozinho de resolvidos", () => {
  const cards = [
    { id: "1", lane: "falar_hoje" },
    { id: "2", lane: "esperando" },
    { id: "3", lane: "resolvidos", closed_reason: "resolvido" },
    { id: "4", lane: "resolvidos", closed_reason: "resolveu_sozinho" },
    { id: "5", lane: "com_nelson" },
    { id: "6", lane: "estacionado" },
  ];
  const g = agruparPorRaia(cards);
  assert.equal(g.falar_hoje.length, 1);
  assert.equal(g.esperando.length, 1);
  assert.equal(g.resolvidos.length, 1);
  assert.equal(g.resolvidos[0].id, "3");
  assert.equal(g.resolveu_sozinho.length, 1);
  assert.equal(g.resolveu_sozinho[0].id, "4");
  assert.equal(g.com_nelson.length, 1);
  assert.equal(g.estacionado.length, 1);
});

test("agruparPorRaia ignora lane desconhecida sem quebrar", () => {
  const g = agruparPorRaia([{ id: "x", lane: "desconhecida" }]);
  assert.equal(g.falar_hoje.length, 0);
});

test("calcularNextAt: 3 dias / 1 semana / 2 semanas / 1 mês somam a partir de 'agora'", () => {
  const agora = new Date(2026, 8, 26); // 26/09/2026 (mês 0-based)
  assert.equal(calcularNextAt("3d", null, agora), "2026-09-29");
  assert.equal(calcularNextAt("1m", null, agora), "2026-10-26");
  assert.equal(calcularNextAt("1s", null, agora), "2026-10-03");
  assert.equal(calcularNextAt("2s", null, agora), "2026-10-10");
});

test("calcularNextAt usa o dia em America/Sao_Paulo, não o fuso do aparelho", () => {
  // 01:00 UTC de 26/09 é 22:00 de 25/09 em SP (UTC-3) — se a conta usasse o dia UTC
  // (ou o fuso local da máquina, quando não for SP), "hoje" viraria 26/09 em vez de 25/09
  // e a soma de dias saía adiantada em 1 dia.
  const agoraUtcNoite = new Date("2026-09-26T01:00:00Z");
  assert.equal(calcularNextAt("3d", null, agoraUtcNoite), "2026-09-28");
  assert.equal(calcularNextAt("1s", null, agoraUtcNoite), "2026-10-02");
});

test("calcularNextAt: 'data' usa a data escolhida, sem chave inválida usa null", () => {
  const agora = new Date(2026, 8, 26);
  assert.equal(calcularNextAt("data", "2026-10-15", agora), "2026-10-15");
  assert.equal(calcularNextAt("data", null, agora), null);
  assert.equal(calcularNextAt("nao-existe", null, agora), null);
});

test("VOLTAR_EM_OPCOES tem as 5 opções na ordem", () => {
  assert.deepEqual(VOLTAR_EM_OPCOES.map((o) => o.key), ["3d", "1s", "2s", "1m", "data"]);
});

test("voltarEmPadrao: não respondeu 3 dias, causa conhecida 1 mês, resto 1 semana", () => {
  assert.equal(voltarEmPadrao("nao_respondeu"), "3d");
  assert.equal(voltarEmPadrao("causa_conhecida"), "1m");
  assert.equal(voltarEmPadrao("vai_fazer"), "1s");
  assert.equal(voltarEmPadrao(null), "1s");
});

test("validarRegistro: causa conhecida exige a causa", () => {
  assert.equal(validarRegistro({ channel: "mensagem", outcome: "causa_conhecida" }), "Escreva a causa. Ela aparece no cartão.");
  assert.equal(validarRegistro({ channel: "mensagem", outcome: "causa_conhecida", commitment: "Valéria em Portugal" }), null);
});

test("notaCsPorUnidade: último registro de pessoa por unidade, sem evento do sistema", () => {
  const m = notaCsPorUnidade([
    { franchise_id: "a", event_type: "contact", outcome: "resolvido", note: "antigo", created_at: "2026-10-01T12:00:00Z" },
    { franchise_id: "a", event_type: "contact", outcome: "causa_conhecida", commitment: "Sogro, tudo parado", created_at: "2026-10-27T12:00:00Z", next_at: "2026-11-10" },
    { franchise_id: "a", event_type: "auto_open", note: "Voltou antes", created_at: "2026-10-29T12:00:00Z" },
    { franchise_id: "b", event_type: "auto_open", note: "Reaberto", created_at: "2026-10-27T12:00:00Z" },
    { franchise_id: "c", event_type: "meeting", outcome: "nao_respondeu", created_at: "2026-10-23T12:00:00Z", next_at: "2026-10-26" },
    { franchise_id: "d", event_type: "contact", outcome: "resolvido", note: "ok", created_at: "2026-10-23T12:00:00Z", next_at: null },
  ]);
  assert.equal(m.get("d").voltaEm, "");
  assert.deepEqual(m.get("a"), { data: "27/10", texto: "Sogro, tudo parado", voltaEm: "10/11", resultado: "causa_conhecida" });
  assert.equal(m.has("b"), false);
  assert.equal(m.get("c").texto, "Enviei, sem resposta ainda");
  assert.equal(m.get("c").voltaEm, "26/10");
});

test("linhaVenda: com antes e depois", () => {
  assert.equal(
    linhaVenda({ rev_month_before: 900, rev_mtd: 300 }),
    `vendia ${formatBRLInteger(900)}/mês · agora ${formatBRLInteger(300)}`
  );
});

test("linhaVenda: sem venda no mês (0) diz 'agora sem vendas'", () => {
  assert.equal(
    linhaVenda({ rev_month_before: 900, rev_mtd: 0 }),
    `vendia ${formatBRLInteger(900)}/mês · agora sem vendas`
  );
});

test("linhaVenda: sem baseline (rev_month_before ausente/zero) devolve null", () => {
  assert.equal(linhaVenda({ rev_month_before: 0, rev_mtd: 300 }), null);
  assert.equal(linhaVenda({}), null);
});

test("rotuloVoltaEm formata 'volta em DD/MM'", () => {
  assert.equal(rotuloVoltaEm("2026-10-03"), "volta em 03/10");
  assert.equal(rotuloVoltaEm(null), "");
  assert.equal(rotuloVoltaEm("data-invalida"), "");
});

test("dataDDMM", () => {
  assert.equal(dataDDMM("2026-09-15T10:00:00Z"), "15/09");
  assert.equal(dataDDMM(null), "");
});

test("fraseReabertura monta a frase com desfecho traduzido", () => {
  const f = fraseReabertura({ last_closed_at: "2026-09-11", last_closed_reason: "combinado_feito" });
  assert.equal(f, 'Fechado em 11/09 como "Combinado feito"; o motivo continua.');
});

test("fraseReabertura devolve null sem histórico de fechamento", () => {
  assert.equal(fraseReabertura({}), null);
  assert.equal(fraseReabertura(null), null);
});

test("linhaAcordo e linhaUltimoCombinado", () => {
  assert.equal(
    linhaAcordo({ reason: "Nelson conduz desde 11/09", review_at: "2026-10-01" }, new Date("2026-09-20T12:00:00Z")),
    "Nelson conduz desde 11/09 · revisar em 01/10"
  );
  assert.equal(linhaAcordo({ reason: "x", review_at: "2026-10-01" }, new Date("2026-10-02T12:00:00Z")), "x · era para revisar em 01/10");
  assert.equal(linhaAcordo({ reason: "x", review_at: null }), "x");
  assert.equal(linhaAcordo(null), null);
  assert.equal(
    linhaUltimoCombinado({ commitment: "Carla volta com a rotina até 29/09", created_at: "2026-09-15" }),
    "Combinado em 15/09: Carla volta com a rotina até 29/09"
  );
  assert.equal(linhaUltimoCombinado({}), null);
});

test("validarRegistro exige canal e resultado", () => {
  assert.equal(validarRegistro({}), "Escolha como você falou com a unidade.");
  assert.equal(validarRegistro({ channel: "mensagem" }), "Escolha o resultado da conversa.");
  assert.equal(validarRegistro({ channel: "mensagem", outcome: "vai_fazer" }), null);
});

test("validarRegistro exige data quando 'voltar em' = escolher data (fora de resolvido)", () => {
  assert.equal(
    validarRegistro({ channel: "mensagem", outcome: "vai_fazer", nextAtChave: "data", nextAtData: null }),
    "Escolha a data de voltar."
  );
  assert.equal(
    validarRegistro({ channel: "mensagem", outcome: "vai_fazer", nextAtChave: "data", nextAtData: "2026-10-01" }),
    null
  );
  // "resolvido" não precisa de data de voltar
  assert.equal(
    validarRegistro({ channel: "mensagem", outcome: "resolvido", nextAtChave: "data", nextAtData: null }),
    null
  );
});

test("validarRegistro limita a nota a 1000 caracteres", () => {
  const nota = "a".repeat(1001);
  assert.equal(
    validarRegistro({ channel: "mensagem", outcome: "vai_fazer", note: nota }),
    "A nota pode ter no máximo 1000 caracteres."
  );
});

test("linhaCurta: prova do motivo > venda > título", () => {
  assert.equal(linhaCurta({ motive_evidence: "9 dias sem venda", title: "x" }), "9 dias sem venda");
  assert.match(linhaCurta({ rev_month_before: 900, rev_mtd: 0 }), /^vendia R\$\s?900\/mês · agora sem vendas$/);
  assert.equal(linhaCurta({ title: "Ligar para a Ana" }), "Ligar para a Ana");
  assert.equal(linhaCurta({}), null);
});

// ---- 10/11/2026: leitura de hoje, R$ em risco, "Ligar", manual com alarme (casos reais do Mural) ----

test("linhaVenda: com ritmo de 28 dias (RPC nova) usa base_mes e ritmo_mes, não o mês até hoje", () => {
  assert.equal(
    linhaVenda({ rev_month_before: 3722, base_mes: 3722, ritmo_mes: 8278, rev_mtd: 100 }),
    `vendia ${formatBRLInteger(3722)}/mês · nos últimos 28 dias ${formatBRLInteger(8278)}/mês`
  );
  // manual: sem rev_month_before no cartão, a base vem da régua de hoje
  assert.match(linhaVenda({ rev_month_before: null, base_mes: 12918, ritmo_mes: 0 }), /sem venda em 28 dias$/);
});

test("linhaHoje: Bragança abriu com -55% e hoje está +46,7% (fora da regra, fecha em 3 dias)", () => {
  const card = {
    franchise_id: "x", source: "auto", motive_key: "caiu", lane: "falar_hoje",
    motive_evidence: "Venda -55,2% no mês até 19/10 (rede 1,7%) · vendia R$ 3.722/mês",
    hoje_motivo: null, hoje_queda_pct: 46.7, hoje_queda_metodo: "28d", out_of_rule_since: "2026-11-10",
  };
  assert.equal(linhaHoje(card), "Hoje: +46,7% em 28 dias, fora da regra · sai sozinho em 13/11");
});

test("linhaHoje: unidade pequena lê em 8 semanas; motivo vivo diferente da abertura aparece", () => {
  assert.equal(
    linhaHoje({ franchise_id: "x", source: "auto", motive_key: "caiu", motive_evidence: "Venda -44,2% no mês até 26/09",
      hoje_queda_pct: -9.5, hoje_queda_metodo: "56d", out_of_rule_since: "2026-11-10" }),
    "Hoje: -9,5% em 8 semanas, fora da regra · sai sozinho em 13/11"
  );
  // revisão de código: cartão que o reconcile ainda segura (out_of_rule_since nulo) NÃO é "fora da regra"
  assert.equal(
    linhaHoje({ franchise_id: "x", source: "auto", motive_key: "caiu", motive_evidence: "Venda -25% no mês até 30/10",
      hoje_queda_pct: -30.2, hoje_queda_metodo: "28d", out_of_rule_since: null }),
    "Hoje: -30,2% em 28 dias"
  );
  assert.equal(
    linhaHoje({ franchise_id: "x", source: "auto", motive_key: "caiu", motive_evidence: "Venda -26,9% nos últimos 28 dias até 13/10",
      hoje_motivo: "Venda -48,3% nos últimos 28 dias até 10/11 (rede 2,2%)" }),
    "Hoje: Venda -48,3% nos últimos 28 dias até 10/11 (rede 2,2%)"
  );
});

test("linhaHoje: null no cartão aberto hoje (mesma leitura), no manual e sem unidade", () => {
  const t = "Venda -24,1% no mês até 10/11 (rede -3,5%)";
  assert.equal(linhaHoje({ franchise_id: "x", source: "auto", motive_key: "caiu", motive_evidence: t + " · vendia R$ 1/mês", hoje_motivo: t }), null);
  assert.equal(linhaHoje({ franchise_id: "x", source: "manual", motive_key: "manual", title: "Cobrar" }), null);
  assert.equal(linhaHoje({ franchise_id: null, motive_key: "caiu", motive_evidence: "x" }), null);
  // fechado pelo sistema guarda out_of_rule_since: não pode dizer "sai sozinho em" uma data passada
  assert.equal(linhaHoje({ franchise_id: "x", source: "auto", motive_key: "caiu", motive_evidence: "x", lane: "resolvidos", column_status: "feito", out_of_rule_since: "2026-11-01" }), null);
  // com o Nelson não fecha sozinho: sem a data de saída
  assert.equal(
    linhaHoje({ franchise_id: "x", source: "auto", motive_key: "sem_comprar", motive_evidence: "Sem comprar desde 01/10", lane: "com_nelson", out_of_rule_since: "2026-11-10" }),
    "Hoje: o motivo não aparece mais"
  );
});

test("linhaRisco: só perda positiva", () => {
  assert.equal(linhaRisco({ risco_mes: 2849 }), `${formatBRLInteger(2849)}/mês em risco`);
  assert.equal(linhaRisco({ risco_mes: 0 }), null);
  assert.equal(linhaRisco({}), null);
});

test("precisaLigar: a partir do 3º 'Enviei, sem resposta' seguido (Piratininga e Sorocaba Éden em 10/11)", () => {
  assert.equal(SEM_RESPOSTA_LIGAR, 3);
  assert.equal(precisaLigar({ sem_resposta_seguidas: 2 }), false);
  assert.equal(precisaLigar({ sem_resposta_seguidas: 3 }), true);
  assert.equal(precisaLigar({}), false);
  // 09/12 (Celso): prazo de volta vencido sem resposta já pede ligação
  assert.equal(precisaLigar({ sem_resposta_seguidas: 1, sem_resposta_venceu: true }), true);
  assert.equal(precisaLigar({ sem_resposta_seguidas: 1, sem_resposta_venceu: false }), false);
  assert.equal(linhaSemResposta({ sem_resposta_em: "2026-12-08T10:29:00Z" }), "sem resposta desde 08/12");
  assert.equal(linhaSemResposta({ sem_resposta_seguidas: 2 }), "2 sem resposta");
});

test("manual com alarme (Limeira): chip e frase curta = alarme mais grave de hoje", () => {
  const card = { source: "manual", motive_key: "manual", title: "Cobrar Marketing Novembro", top_motivo_key: "sem_venda", top_motivo_texto: "Sem venda desde 31/10 (10 dias)" };
  assert.equal(motivoDoCartao(card), "sem_venda");
  assert.equal(linhaCurta(card), "Sem venda desde 31/10 (10 dias)");
  const semAlarme = { source: "manual", motive_key: "manual", title: "Cobrar marketing" };
  assert.equal(motivoDoCartao(semAlarme), "manual");
  assert.equal(linhaCurta(semAlarme), "Cobrar marketing");
  // automático segue o motivo congelado
  assert.equal(motivoDoCartao({ source: "auto", motive_key: "caiu", top_motivo_key: "sem_venda" }), "caiu");
});

test("Falar hoje mostra 8 antes do 'Ver mais'", () => {
});

test("um cartão por unidade: Jardim Ipê com automático + pedido do cardápio vira um só (Celso 18/11)", () => {
  const cards = [
    { id: "x1", franchise_id: "outra", lane: "falar_hoje", source: "auto" },
    { id: "m1", franchise_id: "sp1", lane: "falar_hoje", source: "manual", title: "Oferecer o cardápio digital", created_at: "2026-11-17" },
    { id: "a1", franchise_id: "sp1", lane: "esperando", source: "auto", created_at: "2026-07-13" },
    { id: "r1", franchise_id: "sp1", lane: "resolvidos", source: "auto" },
    { id: "a2", franchise_id: "soro", lane: "esperando", source: "auto", created_at: "2026-09-07" },
    { id: "m2", franchise_id: "soro", lane: "esperando", source: "manual", created_at: "2026-11-17" },
  ];
  const g = agruparPorRaia(cards);
  // raia mais urgente manda: o pedido em Falar hoje leva o automático junto
  assert.deepEqual(g.falar_hoje.map((c) => c.id), ["x1", "m1"]);
  assert.deepEqual(g.falar_hoje[1].extras.map((c) => c.id), ["a1"]);
  // mesma raia: o automático é o principal
  assert.deepEqual(g.esperando.map((c) => c.id), ["a2"]);
  assert.deepEqual(g.esperando[0].extras.map((c) => c.id), ["m2"]);
  // resolvido não se junta; unidade com 1 cartão fica sem extras
  assert.deepEqual(g.resolvidos.map((c) => c.id), ["r1"]);
  assert.equal(g.falar_hoje[0].extras, undefined);
});

test("lerCartaoTrafego lê causa, tarefas e mensagem; cartão comum = null; tráfego vira principal", () => {
  const description = "Por quê: Gastou R$ 659 e só 4 compraram.\r\nO que o sistema viu: 50% sem resposta.\n1. Mandar a mensagem\n2. Combinar horários\n---mensagem---\nOlá Orlando, tudo bem?\nDá para combinarmos?";
  const t = lerCartaoTrafego({ description });
  assert.equal(t.porque, "Gastou R$ 659 e só 4 compraram.");
  assert.equal(t.viu, "50% sem resposta.");
  assert.deepEqual(t.tarefas, ["Mandar a mensagem", "Combinar horários"]);
  assert.equal(t.mensagem, "Olá Orlando, tudo bem?\n\nDá para combinarmos?");
  assert.equal(lerCartaoTrafego({ description: "Oferecer o cardápio digital" }), null);
  assert.equal(lerCartaoTrafego({}), null);
  const g = agruparPorRaia([
    { id: "a", franchise_id: "sp19", lane: "falar_hoje", source: "auto", created_at: "2026-11-01" },
    { id: "t", franchise_id: "sp19", lane: "falar_hoje", source: "manual", description, created_at: "2026-12-01" },
  ]);
  assert.deepEqual(g.falar_hoje.map((c) => c.id), ["t"]);
  assert.deepEqual(g.falar_hoje[0].extras.map((c) => c.id), ["a"]);
});

test("agruparPorRaia: manual criado hoje sobe ao topo de Falar hoje (Celso 04/12)", () => {
  const agora = new Date("2026-12-04T11:00:00Z");
  const g = agruparPorRaia([
    { id: "risco", franchise_id: "a", lane: "falar_hoje", source: "auto", created_at: "2026-12-01T11:00:00Z" },
    { id: "ontem", franchise_id: "b", lane: "falar_hoje", source: "manual", created_at: "2026-12-03T17:40:00Z" },
    { id: "novo", franchise_id: "c", lane: "falar_hoje", source: "manual", created_at: "2026-12-04T10:52:00Z" },
    // 23h30 de 03/12 em SP = 02h30 UTC de 04/12: é ONTEM, não sobe
    { id: "noite", franchise_id: "d", lane: "falar_hoje", source: "manual", created_at: "2026-12-04T02:30:00Z" },
    // novo de hoje dentro do cartão de outra unidade: o cartão junto sobe
    { id: "auto_e", franchise_id: "e", lane: "falar_hoje", source: "auto", created_at: "2026-11-01T11:00:00Z" },
    { id: "extra_e", franchise_id: "e", lane: "falar_hoje", source: "manual", created_at: "2026-12-04T10:49:00Z" },
    { id: "esp", franchise_id: "f", lane: "esperando", source: "manual", created_at: "2026-12-04T10:00:00Z" },
  ], agora);
  assert.deepEqual(g.falar_hoje.map((c) => c.id), ["novo", "auto_e", "risco", "ontem", "noite"]);
  assert.deepEqual(g.esperando.map((c) => c.id), ["esp"]);
});

test("cartoesEmFoco: ?task abre só o cartão, ?unidade todos da unidade (Celso 07/12)", () => {
  const cards = [
    { id: "a1", franchise_id: "araras", lane: "esperando", created_at: "2026-12-03T17:40:00Z" },
    { id: "a0", franchise_id: "araras", lane: "resolvidos", created_at: "2026-10-07T11:15:00Z" },
    { id: "b1", franchise_id: "maua", lane: "falar_hoje", source: "auto", created_at: "2026-11-01T11:00:00Z" },
    { id: "b2", franchise_id: "maua", lane: "esperando", source: "manual", created_at: "2026-12-01T11:00:00Z" },
  ];
  assert.equal(cartoesEmFoco(cards, {}), null);
  assert.deepEqual(cartoesEmFoco(cards, { task: "a1" }).map((c) => c.id), ["a1"]);
  // o cartão pedido foi juntado no de outra raia: abre o principal que o tem
  assert.deepEqual(cartoesEmFoco(cards, { task: "b2" }).map((c) => c.id), ["b1"]);
  assert.deepEqual(cartoesEmFoco(cards, { unidade: "araras" }).map((c) => c.id), ["a1", "a0"]);
  assert.deepEqual(cartoesEmFoco(cards, { task: "sumiu" }), []);
  assert.equal(raiaDoCartao({ lane: "esperando" }), "esperando");
  assert.equal(raiaDoCartao({ lane: "resolvidos", closed_reason: "resolveu_sozinho" }), "resolvidos");
});

test("montarPauta: até 8 de Falar hoje, trabalhada hoje marca feita e libera a vaga (07/12)", () => {
  const agora = new Date("2026-12-07T13:00:00Z"); // 10h em SP
  const hojeCedo = "2026-12-07T12:00:00Z";
  const ontem = "2026-12-06T12:00:00Z";
  const cards = [];
  for (let i = 0; i < 10; i++) cards.push({ id: "f" + i, franchise_id: "u" + i, lane: "falar_hoje", source: "auto", created_at: ontem });
  // u20 registrou hoje e foi para Esperando; u21 concluída hoje pelo Celso; u22 fechou sozinha hoje (não conta)
  cards.push({ id: "e", franchise_id: "u20", lane: "esperando", source: "auto", created_at: ontem, last_event: { event_type: "contact", created_at: hojeCedo, author_name: "Celso" } });
  cards.push({ id: "r", franchise_id: "u21", lane: "resolvidos", closed_reason: "resolvido", resolved_at: hojeCedo, created_at: ontem });
  cards.push({ id: "s", franchise_id: "u22", lane: "resolvidos", closed_reason: "resolveu_sozinho", resolved_at: hojeCedo, created_at: ontem });
  // evento automático de hoje não conta
  cards.push({ id: "a", franchise_id: "u23", lane: "esperando", source: "auto", created_at: ontem, last_event: { event_type: "auto_open", created_at: hojeCedo, author_name: "Sistema" } });
  const p = montarPauta(cards, agora);
  assert.deepEqual(p.feitos.map((c) => c.franchise_id).sort(), ["u20", "u21"]);
  assert.equal(p.pendentes.length, 6);
  assert.equal(p.pendentes[0].franchise_id, "u0");
  assert.equal(p.fila, 4);
  assert.equal(feitoHoje({ last_event: { event_type: "contact", created_at: "2026-12-07T02:30:00Z", author_name: "Celso" } }, agora), false); // 23h30 de ontem em SP
  // 8 feitas: nenhuma pendente
  const muitos = Array.from({ length: 8 }, (_, i) => ({ id: "d" + i, franchise_id: "d" + i, lane: "esperando", created_at: ontem, last_event: { event_type: "contact", created_at: hojeCedo, author_name: "Celso" } }));
  assert.equal(montarPauta([...cards, ...muitos], agora).pendentes.length, 0);
  // 09/12: quem precisa de ligação sobe dentro da pauta, sem trocar quem entra nela
  const comLigar = cards.map((c) => (c.franchise_id === "u4" ? { ...c, sem_resposta_seguidas: 3 } : c));
  const pl = montarPauta(comLigar, agora);
  assert.equal(pl.pendentes[0].franchise_id, "u4");
  assert.equal(pl.pendentes[1].franchise_id, "u0");
  assert.deepEqual(pl.pendentes.map((c) => c.franchise_id).sort(), p.pendentes.map((c) => c.franchise_id).sort());
});

test("linhaResposta: a resposta mais nova do cartão ou dos extras; nada em fechado", () => {
  const r1 = { event_type: "resposta", note: "Angela respondeu no WhatsApp 17/11 11:30", created_at: "2026-11-17T14:30:00Z" };
  const r2 = { event_type: "resposta", note: "Angela respondeu no WhatsApp 14/12 08:37: «Ainda tá devagar.»", created_at: "2026-12-14T11:37:00Z" };
  assert.equal(linhaResposta({ last_event: r1, extras: [{ last_event: r2 }] }), r2.note);
  assert.equal(linhaResposta({ last_event: { event_type: "contact", outcome: "nao_respondeu" } }), null);
  assert.equal(linhaResposta({ last_event: r2, column_status: "feito" }), null);
  assert.equal(linhaResposta(null), null);
  // extra fora da regra não empresta a resposta dele (revisão Astra 14/12)
  assert.equal(linhaResposta({ last_event: r1, extras: [{ out_of_rule_since: "2026-12-13", last_event: r2 }] }), r1.note);
});


test("linhaVoltou: motivo da volta até alguém registrar", () => {
  const nota = "Voltou antes dos 14 dias: a venda piorou desde o fechamento de 08/12, de -22% para -35% em 28 dias · Venda -39% no mês";
  assert.equal(linhaVoltou({ lane: "falar_hoje", last_event: { event_type: "auto_open", note: nota } }),
    "Voltou antes dos 14 dias: a venda piorou desde o fechamento de 08/12, de -22% para -35% em 28 dias");
  assert.equal(linhaVoltou({ lane: "falar_hoje", last_event: { event_type: "contact", note: nota } }), null);
  assert.equal(linhaVoltou({ lane: "falar_hoje", last_event: { event_type: "auto_open", note: "Venda -30% em 28 dias" } }), null);
  assert.equal(linhaVoltou({ lane: "resolvidos", last_event: { event_type: "auto_open", note: nota } }), null);
  assert.equal(linhaVoltou(null), null);
});

test("mensagemDoCartao: Mural, Pauta e Ficha com a mesma frase (16/12, Celso)", () => {
  const prazo = "Preencher o prazo de entrega no Meu robô";
  const card = { title: prazo, source: "manual", owner_name: "Bianca Souza", franchise_name: "Maxi Massas Campo Limpo" };
  assert.equal(mensagemDoCartao(card), `Oi, Bianca! ${MENSAGEM_LOTE[prazo]}`);
  // outros cartões juntados da unidade entram como "Outra coisa"
  const junto = mensagemDoCartao({ ...card, extras: [{ title: "Oferecer o cardápio digital" }, { title: "Tarefa sem frase" }] });
  assert.equal(junto, `Oi, Bianca! ${MENSAGEM_LOTE[prazo]}\n\nOutra coisa: ${MENSAGEM_LOTE["Oferecer o cardápio digital"]}`);
  // sem nome: "Oi!"
  assert.ok(mensagemDoCartao({ title: prazo }).startsWith("Oi! Quando o cliente"));
  // tráfego: a mensagem pronta do cartão, sem saudação extra
  const trafego = { title: "Muita conversa e pouca venda", description: "Por quê: x\nO que o sistema viu: y\n---mensagem---\nOi, Ana!\nOuvi 3 conversas." };
  assert.equal(mensagemDoCartao(trafego), "Oi, Ana!\n\nOuvi 3 conversas.");
  // manual sem frase: cai na mensagem do motivo (nunca vazia)
  assert.ok(mensagemDoCartao({ title: "Acompanhar a volta do robô", source: "manual", owner_name: "Rita" }).length > 10);
  // controle: temFraseDoCartao separa quem tem frase própria
  assert.equal(temFraseDoCartao(card), true);
  assert.equal(temFraseDoCartao(trafego), true);
  assert.equal(temFraseDoCartao({ title: "Acompanhar a volta do robô" }), false);
  assert.equal(temFraseDoCartao(null), false);
});

// ---------- 24/12/2026: lista + painel numa tela só ----------

const COM_PEDIDO = {
  id: "r1", franchise_id: "unid1", lane: "falar_hoje", source: "manual", motive_key: "manual", owner_name: "Ana", franchise_name: "Maxi Massas Jardim",
  title: "Reclamações: ter alguém na hora da retirada",
  description: "Pedir: marcar hora para a retirada e ter alguém lá nessa hora; mandar o pedido por escrito antes de cobrar. Por quê: em 19 e 20/12 o cliente não achou ninguém. São 17 reclamações. Conversas para ler antes: 24/10 12h09 e 21/11 11h19.",
};

test("partesDoPedido: Pedir / Por quê / Conversas para ler; texto solto fica inteiro", () => {
  const p = partesDoPedido(COM_PEDIDO.description);
  assert.equal(p.pedir, "marcar hora para a retirada e ter alguém lá nessa hora; mandar o pedido por escrito antes de cobrar.");
  assert.equal(p.porque, "em 19 e 20/12 o cliente não achou ninguém. São 17 reclamações.");
  assert.equal(p.ler, "24/10 12h09 e 21/11 11h19.");
  assert.equal(p.antes, null);
  assert.deepEqual(partesDoPedido("Pedido do Nelson 17/11. É só ela ligar."), { antes: "Pedido do Nelson 17/11. É só ela ligar.", pedir: null, porque: null, ler: null });
  assert.deepEqual(partesDoPedido(null), { antes: null, pedir: null, porque: null, ler: null });
});

test("mensagem do cartão com Pedir: usa o pedido, nunca a genérica do motivo (24/12)", () => {
  assert.equal(mensagemDoCartao(COM_PEDIDO), "Oi, Ana! Queria te pedir para marcar hora para a retirada e ter alguém lá nessa hora, e mandar o pedido por escrito antes de cobrar. Dá para fazer assim?");
  // "Pedir: que a Fulana…" é recado para o CS: não vai na mensagem
  assert.ok(!mensagemDoCartao({ ...COM_PEDIDO, title: "Combinar", description: "Pedir: que a Giuliana feche o pedido até domingo." }).includes("que a Giuliana"));
  // título que fala de verba usa a frase da verba; tarefa solta pede um horário
  assert.ok(mensagemDoCartao({ ...COM_PEDIDO, title: "Cobrar marketing", description: "" }).includes("verba de anúncio"));
  assert.ok(mensagemDoCartao({ ...COM_PEDIDO, title: "Alinhamento de ações", description: "" }).includes("melhor horário"));
});

test("assuntosAbertos e mensagemDeAgora: motivo que passou não vira cobrança (24/12)", () => {
  const passou = { id: "a", franchise_id: "unid2", lane: "falar_hoje", source: "auto", motive_key: "caiu", motive_evidence: "Venda -32% no mês", hoje_queda_pct: 14.4, out_of_rule_since: "2026-12-23", owner_name: "Luis", franchise_name: "Maxi Massas Centro" };
  const [so] = assuntosAbertos(passou);
  assert.equal(so.titulo, "O motivo já passou");
  assert.equal(so.motivo, undefined); // sem motivo = sem roteiro na tela
  assert.equal(mensagemDeAgora(passou), null);
  // com outro assunto valendo, só ele aparece e a mensagem é a dele
  const junto = { ...passou, extras: [COM_PEDIDO] };
  assert.deepEqual(assuntosAbertos(junto).map((a) => a.id), ["r1"]);
  assert.ok(mensagemDeAgora(junto).includes("marcar hora"));
  assert.deepEqual(assuntosAbertos({ ...COM_PEDIDO, lane: "resolvidos" }), []);
});

test("cartão com o Nelson ou guardado para uma data fica fora da conversa de hoje (24/12)", () => {
  const hoje = { ...COM_PEDIDO, id: "hoje" };
  const guardado = { ...COM_PEDIDO, id: "guardado", lane: "estacionado", title: "Contar o freezer", description: "Pedir: contar o freezer." };
  const nelson = { ...COM_PEDIDO, id: "nelson", lane: "com_nelson", title: "Devolver massa", description: "Pedir: devolver a massa." };
  const outro = { ...COM_PEDIDO, id: "outro", lane: "esperando", title: "Outro", description: "Pedir: mandar a foto." };
  const junto = { ...hoje, extras: [outro, guardado, nelson] };
  // resolver ou adiar a conversa mexe só nestes dois
  assert.deepEqual(assuntosAbertos(junto).map((a) => a.id), ["hoje", "outro"]);
  assert.deepEqual(cartoesGuardados(junto).map((c) => c.id), ["guardado", "nelson"]);
  assert.ok(mensagemDeAgora(junto).includes("mandar a foto"));
  assert.ok(!/freezer|devolver/.test(mensagemDeAgora(junto)));
  // sozinho na unidade, o próprio cartão guardado é o assunto
  assert.deepEqual(assuntosAbertos({ ...guardado, extras: [] }).map((a) => a.id), ["guardado"]);
  // o automático que já passou não ocupa vaga na pauta por causa de um guardado
  const passou = { id: "p", franchise_id: "unid1", lane: "falar_hoje", source: "auto", motive_key: "caiu", out_of_rule_since: "2026-12-23" };
  assert.equal(saiSozinho({ ...passou, extras: [guardado] }), true);
  assert.equal(saiSozinho({ ...passou, extras: [outro] }), false);
});

test("mensagem pronta: recado interno e tarefa sem unidade não viram mensagem (24/12)", () => {
  const com = (pedir, x = {}) => mensagemDoCartao({ ...COM_PEDIDO, title: "Combinar", description: `Pedir: ${pedir}`, ...x });
  assert.ok(!com("marcar hora com ela.").includes("com ela"));
  assert.ok(com("Marcar uma hora na sexta.").includes("Queria te pedir para marcar uma hora na sexta."));
  assert.ok(!com("Por favor mandar a foto.").includes("pedir para"));
  assert.equal(mensagemDeAgora({ ...COM_PEDIDO, franchise_id: null, description: "" }), null);
});

test("resumoDaLinha: a resposta da unidade vale mais que o assunto (24/12)", () => {
  assert.equal(resumoDaLinha(COM_PEDIDO), "Reclamações: ter alguém na hora da retirada");
  const nota = "Bia respondeu no WhatsApp 22/12 08:53: «Olá @54481710481428 ! Tudo bem»";
  assert.equal(resumoDaLinha({ ...COM_PEDIDO, last_event: { event_type: "resposta", note: nota, created_at: "2026-12-22T11:53:00Z" } }), "“Olá ! Tudo bem”");
  assert.equal(resumoDaLinha({ ...COM_PEDIDO, last_event: { event_type: "note", note: "Orientação do Nelson: pode fechar", created_at: "2026-12-22T11:53:00Z" } }), "pode fechar");
});

test("mensagemDeAgora: quem já respondeu não recebe abertura automática", () => {
  const vivo = { id: "v", franchise_id: "x", lane: "falar_hoje", source: "auto", motive_key: "sem_venda", days_since_last_sale: 9, owner_name: "Ana", franchise_name: "Maxi Massas X" };
  assert.ok(mensagemDeAgora(vivo).includes("sem venda há 9 dias"));
  assert.equal(mensagemDeAgora({ ...vivo, last_event: { event_type: "resposta", note: "Ana respondeu", created_at: "2026-12-24T10:00:00Z" } }), null);
});

test("montarLista: respondeu → ligar → risco; o que sai sozinho fica fora da pauta", () => {
  const agora = new Date("2026-12-24T13:00:00Z");
  const ontem = "2026-12-20T12:00:00Z";
  const c = (id, extra = {}) => ({ id, franchise_id: "u-" + id, lane: "falar_hoje", source: "auto", motive_key: "caiu", created_at: ontem, ...extra });
  const resposta = { event_type: "resposta", note: "Bia respondeu no WhatsApp 22/12 08:53: «oi»", created_at: "2026-12-22T11:53:00Z", author_name: "Sistema" };
  const cards = [
    c("risco"), c("some", { out_of_rule_since: "2026-12-22" }), c("ligar", { sem_resposta_seguidas: 3 }),
    c("voltou", { lane: "esperando", last_event: resposta }), c("espera", { lane: "esperando", next_at: "2026-12-27" }),
    c("nelson", { lane: "com_nelson" }), c("viagem", { lane: "estacionado" }), c("fim", { lane: "resolvidos", closed_reason: "resolvido", resolved_at: ontem }),
    { id: "geral", franchise_id: null, lane: "falar_hoje", source: "manual", title: "Tarefa da rede", created_at: ontem },
  ];
  const l = montarLista(cards, agora);
  assert.deepEqual(l.pauta.map((x) => x.id), ["voltou", "ligar", "risco"]);
  const parte = Object.fromEntries(l.partes.map((p) => [p.key, p.cards.map((x) => x.id)]));
  assert.deepEqual(parte, { depois: ["geral"], esperando: ["espera"], com_nelson: ["nelson"], estacionado: ["viagem"], sozinhas: ["some"], resolvidos: ["fim"] });
  assert.equal(saiSozinho(cards[1]), true);
  assert.equal(saiSozinho({ ...cards[1], extras: [{ id: "m", source: "manual" }] }), false);
  assert.deepEqual(sinalDaLinha(l.pauta[0]), { texto: "Respondeu", tom: "ok" });
  assert.equal(sinalDaLinha(l.pauta[1]).texto, "Ligue");
  assert.equal(chaveDaLinha(cards[8]), "geral");
});

test("montarLista: nenhuma unidade some e nenhuma aparece em duas partes", () => {
  const agora = new Date("2026-12-24T13:00:00Z");
  const cards = Array.from({ length: 20 }, (_, i) => ({ id: "k" + i, franchise_id: "k" + i, lane: ["falar_hoje", "esperando", "com_nelson", "estacionado"][i % 4], source: "auto", motive_key: "caiu", created_at: "2026-12-01T12:00:00Z", ...(i % 8 === 0 ? { out_of_rule_since: "2026-12-23" } : {}) }));
  const l = montarLista(cards, agora);
  const todas = [...l.pauta, ...l.feitos, ...l.partes.flatMap((p) => p.cards)].map((c) => c.id);
  assert.equal(todas.length, 20);
  assert.equal(new Set(todas).size, 20);
});

test("orientação do Nelson: abre a pauta e não conta como feito hoje", () => {
  const agora = new Date("2026-12-24T18:00:00Z");
  const base = { source: "manual", motive_key: "manual", title: "Pedido", lane: "falar_hoje" };
  const nota = { event_type: "note", note: "Orientação do Nelson: Ligue amanhã cedo.", author_name: "Nelson", created_at: "2026-12-24T15:00:00Z" };
  const devolvido = { ...base, id: "n1", franchise_id: "u1", last_event: nota };
  assert.equal(linhaOrientacao(devolvido), "Ligue amanhã cedo.");
  assert.equal(feitoHoje(devolvido, agora), false);
  assert.deepEqual(sinalDaLinha(devolvido), { texto: "Nelson respondeu", tom: "ok" });
  const { pauta, feitos } = montarLista([{ ...base, id: "n0", franchise_id: "u0" }, devolvido], agora);
  assert.deepEqual(pauta.map((c) => c.id), ["n1", "n0"]);
  assert.equal(feitos.length, 0);
  // depois que o CS registra, o aviso sai
  assert.equal(linhaOrientacao({ ...devolvido, last_event: { event_type: "contact", note: null, created_at: "2026-12-24T16:00:00Z" } }), null);
});

test("proximaDaPauta: a seguinte, volta ao começo e acaba em null", () => {
  const p = [{ franchise_id: "a" }, { franchise_id: "b" }, { franchise_id: "c" }];
  assert.equal(proximaDaPauta(p, "a"), "b");
  assert.equal(proximaDaPauta(p, "c"), "a");
  assert.equal(proximaDaPauta(p, "fora"), "a");
  assert.equal(proximaDaPauta([{ franchise_id: "a" }], "a"), null);
  assert.equal(proximaDaPauta([], "a"), null);
});

test("textoEnviei: já vem escrito e cabe no limite do banco", () => {
  assert.equal(textoEnviei([{ titulo: "A venda caiu" }, { titulo: "Cobrar marketing." }]), "Mensagem enviada sobre: A venda caiu; Cobrar marketing.");
  assert.equal(textoEnviei([]), "Mensagem enviada.");
  assert.ok(textoEnviei(Array.from({ length: 9 }, () => ({ titulo: "x".repeat(60) }))).length <= 300);
});

test("linhaConversa e respostaEmPartes: o texto do CS vem do commitment", () => {
  assert.deepEqual(linhaConversa({ event_type: "contact", channel: "ligacao", outcome: "vai_fazer", commitment: "Paga até sexta", created_at: "2026-12-17T17:52:00Z" }),
    { cabecalho: "17/12 · Ligação · Respondeu e vai fazer", texto: "Paga até sexta" });
  const nota = "Maíra respondeu no WhatsApp 21/12 15:25: «Olá @54481710481428 ! Boa tarde!»";
  assert.deepEqual(respostaEmPartes(nota), { quem: "Maíra", quando: "21/12 15:25", texto: "Olá ! Boa tarde!" });
  assert.equal(linhaConversa({ event_type: "resposta", note: nota }).cabecalho, "21/12 15:25 · Maíra respondeu");
  assert.equal(respostaEmPartes("outra coisa"), null);
});

test("RESULTADOS_POR_USO cobre os 5 resultados do banco, cada um com rótulo e campo", () => {
  assert.deepEqual([...RESULTADOS_POR_USO].sort(), Object.keys(RESULTADO_LABEL).sort());
  RESULTADOS_POR_USO.forEach((r) => { assert.ok(RESULTADO_CURTO[r]); assert.ok(TEXTO_DO_RESULTADO[r].rotulo); });
});

test("acordo '*' (o dono conduz): cartão automático não manda cobrar; pedido escrito à mão continua com a frase", () => {
  const base = { id: "1", franchise_id: "f1", franchise_name: "Maxi Massas Unidade A", owner_name: "Ana Souza", lane: "falar_hoje", motive_key: "sem_venda", motive_evidence: "Sem venda" };
  assert.ok(mensagemDeAgora(base).startsWith("Oi, Ana!"));
  assert.equal(mensagemDeAgora({ ...base, agreement: { signal_key: "*", reason: "x" } }), null);
  assert.ok(mensagemDeAgora({ ...base, agreement: { signal_key: "bot_silent", reason: "x" } }));
  const manual = { ...base, motive_key: "manual", source: "manual", title: "Horário", description: "Pedir: marcar um horário para a conferência.", agreement: { signal_key: "*", reason: "x" } };
  assert.ok(mensagemDeAgora(manual).includes("marcar um horário"));
});

test("cartão de tráfego numa unidade que depois parou: a mensagem e o assunto são os do alarme de hoje", () => {
  const card = { id: "1", franchise_id: "f1", franchise_name: "Maxi Massas Unidade A", owner_name: "Ana Souza", lane: "falar_hoje", motive_key: "manual", source: "manual",
    title: "Muita conversa e pouca venda", days_since_last_sale: 23, description: "Por quê: x\nO que o sistema viu: y\n1. Ouvir\n---mensagem---\nOi, Ana!\nOlhei o anúncio." };
  assert.ok(mensagemDeAgora(card).includes("Olhei o anúncio"));
  const parada = { ...card, top_motivo_key: "sem_venda", top_motivo_texto: "Sem venda desde 01/12 (23 dias)" };
  assert.ok(!mensagemDeAgora(parada).includes("anúncio") && mensagemDeAgora(parada).includes("sem venda há 23 dias"));
  const [a] = assuntosAbertos(parada);
  assert.equal(a.titulo, "Sem venda");
  assert.equal(a.motivo, "sem_venda");
});

test("deveLigar: quem vai sair sozinho não pede ligação", () => {
  const card = { id: "1", franchise_id: "f1", lane: "falar_hoje", motive_key: "caiu", sem_resposta_seguidas: 4 };
  assert.equal(deveLigar(card), true);
  assert.equal(deveLigar({ ...card, out_of_rule_since: "2026-12-23" }), false);
  assert.equal(sinalDaLinha({ ...card, out_of_rule_since: "2026-12-23" }).texto, "");
  assert.equal(deveLigar({ ...card, lane: "esperando" }), false);
  assert.equal(deveLigar(null), false);
});

test("texto do registro segue o canal: ligação sem resposta não diz 'mensagem enviada'", () => {
  assert.equal(textoEnviei([{ titulo: "A venda caiu" }], "ligacao"), "Liguei e não atendeu. Assunto: A venda caiu.");
  assert.equal(textoEnviei([], "ligacao"), "Liguei e não atendeu.");
  assert.equal(textoEnviei([{ titulo: "A venda caiu" }], "reuniao"), "Chamei para uma reunião sobre: A venda caiu.");
  assert.equal(linhaConversa({ event_type: "contact", channel: "ligacao", outcome: "nao_respondeu", created_at: "2026-12-17T17:52:00Z" }).cabecalho, "17/12 · Ligação · Não atendeu");
});

console.log(`csMural.test.mjs: ${n} testes OK`);
