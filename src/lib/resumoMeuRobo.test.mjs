// Testes puros (node:assert, sem framework): o que cada bloco do Meu robô mostra fechado.
// Rodar: node src/lib/resumoMeuRobo.test.mjs
import assert from "node:assert";
import {
  resumoAtendente, resumoAvisos, resumoCardapio, resumoEndereco, resumoEntrega, resumoHorarioEspecial, resumoLink,
  resumoNome, resumoPix, resumoQuandoPaga, resumoRetirada, resumoTaxas, resumoVale, telefoneNaTela,
} from "./resumoMeuRobo.js";

// ── telefone: com e sem 55, celular e fixo; número pela metade não vira máscara errada ──
assert.equal(telefoneNaTela("5513974088382"), "(13) 97408-8382");
assert.equal(telefoneNaTela("13974088382"), "(13) 97408-8382");
assert.equal(telefoneNaTela("1633334444"), "(16) 3333-4444");
assert.equal(telefoneNaTela("5531987654321"), "(31) 98765-4321");
assert.equal(telefoneNaTela("5512345678"), "(55) 1234-5678", "DDD 55 com 10 números não perde o DDD");
assert.equal(telefoneNaTela("98765"), "98765");
assert.equal(telefoneNaTela(null), "");

// ── Sua unidade ──
assert.equal(resumoEndereco({ street_address: "Rua Nove, 94", neighborhood: "Vila Zilda", city: "Guarujá" }), "Rua Nove, 94, Vila Zilda, Guarujá");
assert.equal(resumoEndereco({}), "Falta o endereço da unidade.");
assert.equal(resumoNome({ franchise_name: "Jardim", social_media_links: { instagram: "https://www.instagram.com/maximassas.jardim/" } }), "Jardim · @maximassas.jardim");
assert.equal(resumoNome({ franchise_name: "Jardim" }), "Jardim");
assert.equal(resumoNome({}), "Falta o nome da unidade.");
assert.equal(resumoAvisos({ personal_phone_for_summary: "5513974088382", personal_phone_extra: "11987654321" }), "(13) 97408-8382 e (11) 98765-4321");
assert.equal(resumoAvisos({ personal_phone_extra: "11987654321" }), "Falta o seu WhatsApp.");

// ── Entrega: frete por km, valor único, grátis, calculado, texto livre, desligada, sem horário ──
const simples = {
  has_delivery: true, max_delivery_radius_km: 15, avg_prep_time_minutes: 60,
  delivery_schedule: [
    { days: ["seg", "ter", "qua", "qui", "sex"], delivery_start: "10:00", delivery_end: "19:00", order_cutoff: "17:00", charges_fee: true, fee_rules: [{ max_km: "5", fee: "8" }, { max_km: "15", fee: "12.50" }] },
    { days: ["sab"], delivery_start: "10:00", delivery_end: "14:30", order_cutoff: "12:00", charges_fee: true, fee_rules: [{ max_km: "5", fee: "8" }, { max_km: "15", fee: "12.50" }] },
  ],
};
assert.deepEqual(resumoEntrega(simples), ["Seg a Sex, das 10h às 19h · Sáb, das 10h às 14h30", "Até 15 km · frete de R$ 8 a R$ 12,50"]);
assert.deepEqual(resumoEntrega({ ...simples, delivery_schedule: [{ ...simples.delivery_schedule[0], fee_rules: [{ max_km: "15", fee: "10" }] }] })[1], "Até 15 km · frete de R$ 10");
assert.deepEqual(resumoEntrega({ ...simples, delivery_schedule: [{ ...simples.delivery_schedule[0], charges_fee: false }] })[1], "Até 15 km · frete grátis");
// o que a pessoa acabou de mudar na tela (_frete_modelo) vence o que estava gravado
assert.deepEqual(resumoEntrega({ ...simples, _frete_modelo: { versao: 1, raio_km: 7.5, zonas: [], grupos: [{ dias: ["dom"], tipos: [{ inicio: "09:00", fim: "12:00", promessa: "janela", taxa: { modo: "fixa", valor: 5 } }] }] } }),
  ["Dom, das 9h às 12h", "Até 7,5 km · frete de R$ 5"]);
const calculado = { has_delivery: true, max_delivery_radius_km: 20, delivery_pricing: { versao: 1, raio_km: 10,
  zonas: [{ nomes: ["Centro"], valor: 6 }, { nomes: ["Serra"], nao_atende: true }, { nomes: ["Ilha"], especial: true, valor: 90 }],
  grupos: [{ dias: ["seg", "ter"], tipos: [
    { nome: "Expressa", inicio: "11:00", fim: "20:00", promessa: "minutos", minutos: 60, taxa: { modo: "faixas", faixas: [{ ate: 5, valor: 12 }, { ate: 10, valor: 18 }, { ate: "", valor: "" }] } },
    { nome: "Programada", inicio: "09:00", fim: "18:00", promessa: "janela", taxa: { modo: "fixa", valor: 8 } }] }] } };
assert.deepEqual(resumoEntrega(calculado), ["Seg e Ter, das 9h às 20h", "Até 10 km · frete de R$ 6 a R$ 18"], "junta os tipos do dia; bairro que não atende e bairro especial ficam fora do preço");
const livre = { has_delivery: true, max_delivery_radius_km: 12, delivery_schedule: [{ days: ["sab", "dom"], delivery_start: "10:00", delivery_end: "13:00", charges_fee: true, fee_rules: { mode: "modality", rules: [{ label: "Bairro X", fee: "15" }] } }] };
assert.deepEqual(resumoEntrega(livre), ["Sáb e Dom, das 10h às 13h", "Até 12 km · frete em texto livre"]);
assert.deepEqual(resumoEntrega({ has_delivery: false }), ["Desligada"]);
assert.deepEqual(resumoEntrega({ has_delivery: true, delivery_schedule: [] }), ["Falta o dia e o horário de entrega."]);
assert.deepEqual(resumoEntrega(null), ["Falta o dia e o horário de entrega."]);

// ── Retirada ──
assert.deepEqual(resumoRetirada({ has_pickup: false }), ["Desligada"]);
assert.deepEqual(resumoRetirada({ has_pickup: true }), ["Com hora combinada · no endereço da unidade"]);
assert.deepEqual(resumoRetirada({ has_pickup: true, pickup_is_store: true, pickup_requires_scheduling: false, pickup_address: "Av. Brasil, 10",
  has_custom_pickup_hours: true, pickup_schedule: [{ days: ["seg", "ter", "qua"], open: "09:00", close: "18:30" }] }),
["Loja, é só chegar no horário · Av. Brasil, 10", "Seg a Qua, das 9h às 18h30"]);

// ── Horário especial: só o que ainda vale, na ordem das datas ──
const hoje = "2026-12-24";
assert.equal(resumoHorarioEspecial({}, hoje), "Nenhum dia marcado");
assert.equal(resumoHorarioEspecial({ horario_especial: [{ de: "2026-12-20", ate: "2026-12-20", tipo: "fechado" }] }, hoje), "Nenhum dia marcado", "vencido não aparece");
assert.equal(resumoHorarioEspecial({ horario_especial: [
  { de: "2026-12-31", ate: "2026-12-31", tipo: "horario", abre: "09:00", fecha: "13:00", vale: "ambos" },
  { de: "2026-12-25", ate: "2026-12-25", tipo: "fechado", vale: "ambos" },
] }, hoje), "25/12 fechado · 31/12 das 9h às 13h");
assert.equal(resumoHorarioEspecial({ horario_especial: [
  { de: "2027-01-02", ate: "2027-01-10", tipo: "fechado", vale: "entrega" }, { de: "2026-12-25", ate: "2026-12-25", tipo: "fechado" },
  { de: "2027-01-01", ate: "2027-01-01", tipo: "fechado" }, { de: "2027-02-16", ate: "2027-02-16", tipo: "fechado" },
] }, hoje), "25/12 fechado · 01/01 fechado · 02/01 a 10/01 fechado (só entrega) · e mais 1");

// ── Pagamento ──
assert.equal(resumoVale({ vale_bandeiras: ["Alelo", "VR", ""] }), "Alelo, VR");
assert.equal(resumoVale({}), "Nenhuma bandeira marcada");
assert.equal(resumoQuandoPaga({ has_delivery: true, has_pickup: true, pix_on_delivery: true, pickup_pay_on_pickup: true, accepts_reservation_without_payment: true }),
  "Pix pode ser pago na entrega · retirada paga ao buscar · pedido para outro dia sem pagar antes");
assert.equal(resumoQuandoPaga({ has_delivery: true, has_pickup: false }), "Pix pago antes da entrega");
assert.equal(resumoQuandoPaga({ has_delivery: false, has_pickup: true }), "Retirada paga antes");
assert.equal(resumoQuandoPaga({ has_delivery: true, has_pickup: false }, { temPix: false }), "");
assert.deepEqual(resumoPix({ pix_key_data: " ana@exemplo.com ", pix_holder_name: "Ana Exemplo", pix_bank: "Inter" }), ["ana@exemplo.com", "Ana Exemplo, Inter"]);
assert.deepEqual(resumoPix({ pix_key_data: "ana@exemplo.com" }), ["ana@exemplo.com"]);
assert.deepEqual(resumoPix({}), ["Falta a chave Pix."]);
assert.equal(resumoLink({}), "Você manda o link na hora");
assert.equal(resumoLink({ payment_link: "mpago.la/abc" }), "mpago.la/abc");
const metodos = [{ value: "credit", label: "Crédito" }, { value: "debit", label: "Débito" }, { value: "nfc", label: "Aproximação/NFC" }];
assert.equal(resumoTaxas({ payment_fees: { credit: 3.5, debit: "1.5", nfc: 0 } }, metodos), "Você paga a taxa · crédito 3,5%, débito 1,5%");
assert.equal(resumoTaxas({ charges_card_fee_to_customer: true }, metodos), "O cliente paga a taxa");

// ── Vendedor ──
assert.equal(resumoAtendente({ agent_name: " Ana " }), "Ana");
assert.equal(resumoAtendente({}), "Falta o nome da atendente.");
assert.equal(resumoCardapio({ catalog_image_url: "https://x/y.jpg" }), "Imagem pronta para o robô mandar");
assert.equal(resumoCardapio({}), "Sem cardápio para mandar ao cliente");

console.log("resumoMeuRobo: ok");
