// Testes puros (node:assert, sem framework) — regras da tela Meu Vendedor.
// Rodar: node src/lib/vendedorValidation.test.mjs
import assert from "node:assert";
import { validarEtapa, validarTudo, nomeDeRobo } from "./vendedorValidation.js";

const base = {
  franchise_name: "Maxi Massas Centro", street_address: "Rua Nove, 94", neighborhood: "Vila Zilda", city: "Guarujá",
  personal_phone_for_summary: "13974088382",
  has_delivery: true, has_pickup: false, max_delivery_radius_km: 15,
  delivery_schedule: [{ days: ["seg", "ter", "qua", "qui", "sex"], delivery_start: "16:00", delivery_end: "19:00", order_cutoff: "16:00", charges_fee: true,
    fee_rules: [{ max_km: "5", fee: "8" }, { max_km: "10", fee: "12" }] }],
  payment_delivery: ["pix", "credit"], payment_pickup: [],
  pix_key_type: "cpf", pix_key_data: "123.456.789-00", charges_card_fee_to_customer: false, payment_fees: null,
  agent_name: "Ana",
};
const ok = (r) => r.erros.length === 0 && r.avisos.length === 0;

// ── uma configuração boa passa inteira; a Bauru (corte = início da entrega) passa ──
assert.ok(ok(validarTudo(base, Object.keys(base))), JSON.stringify(validarTudo(base, Object.keys(base))));

// ── nome da atendente: palavra inteira ──
for (const n of ["Ana", "Roberta", "Maria", "Iara", "Bianca"]) assert.equal(nomeDeRobo(n), false, n);
for (const n of ["Robô Ana", "Ana IA", "Assistente Virtual", "Bot Maxi", "ana (ia)", "Robo"]) assert.equal(nomeDeRobo(n), true, n);

// ── problema antigo que a tela não mexeu = aviso; mexeu = erro; configuração nova = erro ──
const robo = { ...base, agent_name: "Assistente Maxi" };
assert.deepEqual(validarEtapa(4, robo, []).erros, []);
assert.equal(validarEtapa(4, robo, []).avisos.length, 1);
assert.equal(validarEtapa(4, robo, ["agent_name"]).erros.length, 1);
assert.equal(validarEtapa(4, robo, [], { novo: true }).erros.length, 1);
// mexer em OUTRA coisa não transforma o aviso em erro
assert.deepEqual(validarEtapa(4, robo, ["promotions_combo"]).erros, []);

// ── entrega e retirada ──
assert.equal(validarEtapa(2, { ...base, has_delivery: false, has_pickup: false }, ["has_delivery"]).erros[0],
  "Ligue a entrega ou a retirada: sem nenhuma, o robô não tem como vender.");
assert.match(validarEtapa(2, { ...base, max_delivery_radius_km: 0 }, ["max_delivery_radius_km"]).erros[0], /entre 1 e 60/);
assert.match(validarEtapa(2, { ...base, max_delivery_radius_km: 70 }, ["max_delivery_radius_km"]).erros[0], /entre 1 e 60/);
assert.match(validarEtapa(2, { ...base, max_delivery_radius_km: 8 }, ["max_delivery_radius_km"]).erros[0], /menor que a maior faixa de frete \(10 km\)/);
assert.match(validarEtapa(2, { ...base, delivery_schedule: [] }, ["delivery_schedule"]).erros[0], /Defina os dias e o horário/);
// corte depois do fim barra; corte igual ao início (Bauru) não
const corteTarde = [{ ...base.delivery_schedule[0], order_cutoff: "20:00" }];
assert.match(validarEtapa(2, { ...base, delivery_schedule: corteTarde }, ["delivery_schedule"]).erros[0], /passa do fim da entrega/);
// linha de frete pela metade (regra do configSave, agora dentro da etapa)
const metade = [{ ...base.delivery_schedule[0], fee_rules: [{ max_km: "5", fee: "8" }, { max_km: "10", fee: "" }] }];
assert.match(validarEtapa(2, { ...base, delivery_schedule: metade }, ["delivery_schedule"]).erros[0], /^Seg a Sex, faixa 2: falta o valor\./);
// frete em texto livre ("por modalidade") segue no editor antigo, com a regra antiga
const modal = [{ ...base.delivery_schedule[0], fee_rules: { mode: "modality", rules: [{ label: "Centro", fee: "" }] } }];
assert.match(validarEtapa(2, { ...base, delivery_schedule: modal }, ["delivery_schedule"]).erros[0], /^Frete: Seg a Sex, linha 1: falta o valor/);
// cartão novo: o que a tela mostra (modelo em edição) é o que vale
const editando = { ...base, _frete_modelo: { raio_km: 15, zonas: [], grupos: [{ dias: ["seg"], tipos: [{ nome: "Entrega", inicio: "10:00", fim: "18:00", corte: "", promessa: "minutos", minutos: "", taxa: { modo: "fixa", valor: 8 } }] }] } };
assert.match(validarEtapa(2, editando, ["_frete_modelo"]).erros[0], /^Seg: diga em até quantos minutos/);
// frete calculado: bairro sem valor barra
const calculado = { ...base, delivery_pricing: { raio_km: 15, grupos: editando._frete_modelo.grupos.map((g) => ({ ...g, tipos: [{ ...g.tipos[0], promessa: "janela" }] })), zonas: [{ nomes: ["Centro"], valor: "" }] } };
assert.match(validarEtapa(2, calculado, ["delivery_pricing"]).erros[0], /^Bairros com preço próprio, Centro: falta o valor/);
// retirada que fecha antes de abrir
const retirada = { ...base, has_pickup: true, has_custom_pickup_hours: true, payment_pickup: ["pix"], pickup_schedule: [{ days: ["sab"], open: "14:00", close: "12:00" }] };
assert.match(validarEtapa(2, retirada, ["pickup_schedule"]).erros[0], /fechamento tem de ser depois/);
// Imirim 16/09: apagou o horário da terça ("--:--") para dizer que não entrega. A mensagem tem de dizer QUAL dia e
// como fechar, e não o genérico "Defina os dias" (que ela lia na etapa 1 sem ver nada errado).
const semTerca = [base.delivery_schedule[0], { ...base.delivery_schedule[0], days: ["ter"], delivery_start: "", delivery_end: "" }]
  .map((g, i) => (i === 0 ? { ...g, days: ["seg", "qua", "qui", "sex"] } : g));
const imirim = validarEtapa(2, { ...base, delivery_schedule: semTerca }, ["delivery_schedule", "_frete_modelo"]);
assert.equal(imirim.erros.length, 1, JSON.stringify(imirim.erros));
assert.match(imirim.erros[0], /^Ter: preencha o horário de entrega/);
assert.match(imirim.erros[0], /Remover estes dias/);
assert.equal(validarTudo({ ...base, delivery_schedule: semTerca }, ["delivery_schedule"]).etapaErro, 2);
// grupo único sem horário: não existe o botão "Remover estes dias", então a dica não aparece
const unicoSemHora = validarEtapa(2, { ...base, delivery_schedule: [{ ...base.delivery_schedule[0], delivery_start: "" }] }, ["delivery_schedule"]);
assert.equal(unicoSemHora.erros.length, 1, JSON.stringify(unicoSemHora.erros));
assert.doesNotMatch(unicoSemHora.erros[0], /Remover/);
// frete por modalidade (editor antigo) continua com a regra genérica
assert.match(validarEtapa(2, { ...base, delivery_schedule: [{ ...modal[0], delivery_start: "" }] }, ["delivery_schedule"]).erros[0], /Defina os dias e o horário/);
// sem erro, etapaErro vem nulo
assert.equal(validarTudo(base, Object.keys(base)).etapaErro, null);
// só retirada, sem entrega: raio e horário de entrega não importam
assert.ok(ok(validarEtapa(2, { ...base, has_delivery: false, has_pickup: true, max_delivery_radius_km: null, delivery_schedule: [] }, ["has_delivery"])));

// ── pagamento ──
assert.match(validarEtapa(3, { ...base, pix_key_data: "" }, ["pix_key_data"]).erros[0], /Pix marcado/);
assert.match(validarEtapa(3, { ...base, payment_delivery: [] }, ["payment_delivery"]).erros[0], /na entrega/);
// repassar taxa: 0 vale; vazio não
assert.match(validarEtapa(3, { ...base, charges_card_fee_to_customer: true }, ["charges_card_fee_to_customer"]).erros[0], /percentual de Crédito/);
assert.ok(ok(validarEtapa(3, { ...base, charges_card_fee_to_customer: true, payment_fees: { credit: 0 } }, ["charges_card_fee_to_customer"])));
// formato da chave e do link: só aviso, nunca barra
const pixEstranho = validarEtapa(3, { ...base, pix_key_data: "1234" }, ["pix_key_data"]);
assert.equal(pixEstranho.erros.length, 0);
assert.match(pixEstranho.avisos[0], /não parece CPF/);
assert.ok(ok(validarEtapa(3, { ...base, pix_key_type: "random", pix_key_data: "123e4567-e89b-12d3-a456-426614174000" }, ["pix_key_data"])));
assert.ok(ok(validarEtapa(3, { ...base, pix_key_type: "phone", pix_key_data: "+55 (13) 97408-8382" }, ["pix_key_data"])));
// Pix no cardápio (retirada): faltando titular/tipo = só aviso; desligado, sem Pix na retirada ou "na hora da retirada" = nada
const pixCard = { ...base, has_pickup: true, payment_pickup: ["pix"], pix_no_cardapio: true, pix_holder_name: "Maria Silva" };
assert.ok(ok(validarEtapa(3, pixCard, ["pix_no_cardapio"])));
const semTitular = validarEtapa(3, { ...pixCard, pix_holder_name: "" }, ["pix_holder_name"]);
assert.equal(semTitular.erros.length, 0);
assert.match(semTitular.avisos[0], /Pix no cardápio.*titular/);
assert.match(validarEtapa(3, { ...pixCard, pix_key_type: "" }, ["pix_key_type"]).avisos.join(" "), /tipo da chave/);
assert.ok(ok(validarEtapa(3, { ...pixCard, pix_holder_name: "", pix_no_cardapio: false }, ["pix_holder_name"])));
// 15/11/2026: quem recebe na hora também mostra o Pix no cardápio (opcional para o cliente): o aviso do titular vale igual
assert.match(validarEtapa(3, { ...pixCard, pix_holder_name: "", pickup_pay_on_pickup: true }, ["pix_holder_name"]).avisos.join(" "), /titular/);
assert.match(validarEtapa(3, { ...pixCard, pix_holder_name: "", pix_on_delivery: true }, ["pix_holder_name"]).avisos.join(" "), /titular/);
assert.ok(ok(validarEtapa(3, { ...pixCard, pix_holder_name: "", payment_pickup: ["cash"] }, ["pix_holder_name"])));
assert.equal(validarEtapa(3, { ...base, payment_link: "meu link" }, ["payment_link"]).erros.length, 0);
assert.equal(validarEtapa(3, { ...base, payment_link: "meu link" }, ["payment_link"]).avisos.length, 1);
assert.ok(ok(validarEtapa(3, { ...base, payment_link: "mpago.la/abc123" }, ["payment_link"])));

// ── telefone ──
assert.ok(ok(validarEtapa(1, { ...base, personal_phone_for_summary: "5513974088382" }, ["personal_phone_for_summary"])));
assert.match(validarEtapa(1, { ...base, personal_phone_for_summary: "9740883" }, ["personal_phone_for_summary"]).erros[0], /DDD \+ número/);
// 2º WhatsApp: opcional; preenchido precisa de DDD e ser diferente do primeiro
assert.ok(ok(validarEtapa(1, { ...base, personal_phone_extra: "" }, ["personal_phone_extra"])));
assert.ok(ok(validarEtapa(1, { ...base, personal_phone_extra: "(11) 98765-4321" }, ["personal_phone_extra"])));
assert.match(validarEtapa(1, { ...base, personal_phone_extra: "98765" }, ["personal_phone_extra"]).erros[0], /2º WhatsApp precisa/);
assert.match(validarEtapa(1, { ...base, personal_phone_extra: "5513974088382" }, ["personal_phone_extra"]).erros[0], /igual ao primeiro/);

// ── cada mensagem diz o bloco da tela em que se conserta (24/12/2026) ──
{
  const r = validarTudo({ ...base, agent_name: "Robô Ana", street_address: "", pix_key_data: "" }, ["street_address", "agent_name"]);
  assert.deepEqual(r.itens.map((i) => [i.etapa, i.bloco, i.barra]), [[1, "endereco", true], [3, "pix", false], [4, "atendente", true]]);
  assert.deepEqual(r.itens.filter((i) => i.barra).map((i) => i.msg), r.erros);
  assert.deepEqual(r.itens.filter((i) => !i.barra).map((i) => i.msg), r.avisos);
  const tudo = validarTudo({ has_delivery: true, has_pickup: true }, [], { novo: true });
  assert.ok(tudo.itens.every((i) => i.bloco), "nenhuma regra sem bloco");
  assert.equal(r.etapaErro, 1);
}

console.log("vendedorValidation: ok");

// ── entrega só "Dentro do horário" com horário longo = aviso (23/11/2026); 3 h (Bauru) ou "Em até X min" = nada ──
{
  const longa = { ...base, delivery_schedule: [{ ...base.delivery_schedule[0], delivery_start: "09:00", delivery_end: "18:00", order_cutoff: "17:00" }] };
  const r = validarEtapa(2, longa, Object.keys(longa));
  assert.equal(r.erros.length, 0, JSON.stringify(r));
  assert.equal(r.avisos.length, 1, JSON.stringify(r));
  assert.ok(r.avisos[0].includes("das 9h às 18h") && r.avisos[0].includes("Em até X min"), r.avisos[0]);
  assert.ok(ok(validarEtapa(2, { ...longa, avg_prep_time_minutes: 60 }, [])), "com prazo em minutos não avisa");
  assert.ok(ok(validarEtapa(2, { ...longa, has_delivery: false, has_pickup: true, payment_pickup: ["pix"] }, [])), "sem entrega não avisa");
  assert.ok(ok(validarEtapa(2, base, [])), "janela de 3 h não avisa");
  const meia = { ...base, delivery_schedule: [{ ...base.delivery_schedule[0], delivery_start: "09:30", delivery_end: "17:45", order_cutoff: "17:00" }] };
  assert.ok(validarEtapa(2, meia, []).avisos[0].includes("das 9h30 às 17h45"));
}
console.log("ok: janela longa");
