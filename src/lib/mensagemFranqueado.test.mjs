// node src/lib/mensagemFranqueado.test.mjs
import assert from "node:assert/strict";
import {
  MOTIVOS_MENSAGEM, PALAVRAS_PROIBIDAS, mensagemDaFicha, mensagemParaUnidade, montarMensagemFranqueado, mensagemPelosPontos,
  temPalavraProibida, montarAvisoEntrega, quandoEntrega, montarPedidoPix, CONFERENCIA_AVISO, CNPJ_PIX_MAXI,
} from "./mensagemFranqueado.js";
import { isValidCpfCnpj } from "./documentUtils.js";
import { checar } from "file:///C:/Users/nelpn/.claude/skills/whatsapp-zuck/guard.mjs";
import { montarMensagemUnidade } from "./fichaUnidade.js";
// Aviso de entrega e Pix são recibo (linha por valor, data entre parênteses): as regras de forma do balão de conversa não valem aqui.
const checarRecibo = (m) => checar(m).filter((x) => !String(x).startsWith("cara de IA:"));
import { montarMensagemVerba } from "../components/marketing/admin/verbaHelpers.js";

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

// Emoji (pictográficos + variação) e travessão/meia-risca.
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}]/u;
const TRAVESSAO = /[—–]/;

const base = { nome: "Maria Aparecida Prado", franchiseName: "Maxi Massas Vila Maria", mes: "2026-09", dias: 12, vencimento: "2026-09-05" };

test("todo motivo: saudação com 1º nome, nome curto, sem emoji, sem travessão, sem palavra proibida", () => {
  for (const motivo of [...MOTIVOS_MENSAGEM, "stopped_selling", "marketing_late", "marketing_unpaid",
    "subscription_overdue", "bot_silent", "revenue_drop", "margin_negative", "xyz", undefined]) {
    const msg = montarMensagemFranqueado({ ...base, motivo });
    assert.ok(msg.startsWith("Oi, Maria! "), `${motivo}: ${msg}`);
    assert.ok(msg.includes("Vila Maria"), `${motivo}: ${msg}`);
    assert.ok(!msg.includes("Maxi Massas Vila"), `${motivo}: nome longo`);
    assert.ok(!EMOJI.test(msg), `${motivo}: emoji em "${msg}"`);
    assert.ok(!TRAVESSAO.test(msg), `${motivo}: travessão em "${msg}"`);
    assert.equal(temPalavraProibida(msg), null, `${motivo}: "${msg}"`);
    assert.ok(!/faz 2 meses/i.test(msg), `${motivo}: afirma o que não conferiu`);
  }
});

test("sem nome: 'Oi!'; sem unidade: 'sua unidade'", () => {
  const msg = montarMensagemFranqueado({ motivo: "nova" });
  assert.ok(msg.startsWith("Oi! "));
  assert.match(msg, /sua unidade/);
});

test("verba nomeia o mês; comprovante e adiantar também", () => {
  assert.match(montarMensagemFranqueado({ ...base, motivo: "sem_verba" }), /verba de anúncio de setembro/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "sem_verba" }), /R\$ 200/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "verba_adiantar", mes: "2026-10" }), /outubro/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "pedir_comprovante" }), /comprovante da verba de setembro/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "mensalidade" }), /desde 05\/09/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "mensalidade" }), /link de pagamento de novo\?$/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "sem_venda" }), /sem venda há 12 dias/);
  assert.match(montarMensagemFranqueado({ ...base, motivo: "sem_venda", dias: null }), /ainda não registrou venda/);
});

test("mensalidade com link: 1 frase coerente, sem 'posso mandar' emendado ao link", () => {
  const msg = montarMensagemFranqueado({ ...base, motivo: "mensalidade", link: "https://asaas.com/i/abc123" });
  assert.match(msg, /desde 05\/09/);
  assert.match(msg, /Segue o link para pagar: https:\/\/asaas\.com\/i\/abc123\./);
  assert.ok(!/Posso te mandar/.test(msg), `não deve mais perguntar se pode mandar: "${msg}"`);
});

test("PALAVRAS_PROIBIDAS é a lista do Quem chamar hoje", () => {
  assert.ok(PALAVRAS_PROIBIDAS.includes("reservar"));
  assert.equal(temPalavraProibida("Vou reservar pra você"), "reservar");
});

// Unidade de cidade compartilhada: a mensagem usa o nome da unidade, nunca a cidade.
const unit = {
  franchise_id: "franquiavilamariasp",
  franchise_name: "Maxi Massas Vila Maria",
  owner_name: "Ricardo Alves",
  city: "São Paulo - SP",
  age_days: 300,
  is_new: false,
  sales: { days_since_last_sale: 9, rev_delta_pct: -40 },
  bot: { days_since_last_conversation: 1 },
  marketing: { calendar_month: "2026-09", target_month: "2026-10", months: [{ month: "2026-09", status: "confirmed", amount: 300 }] },
  subscription: { payment_status: "CONFIRMED" },
  onboarding: { status: "approved", pct: 100 },
  health: { tier: "healthy", flags: [] },
};

test("Ficha: motivo pela régua única e nome curto (não a cidade)", () => {
  const msg = mensagemDaFicha(unit);
  assert.match(msg, /^Oi, Ricardo! Vi que a unidade Vila Maria está sem venda há 9 dias/);
  assert.ok(!msg.includes("São Paulo"));
  assert.equal(montarMensagemUnidade(unit), msg, "reexport fino da Ficha");
});

test("Ficha: 26/09 com setembro pago não cobra outubro", () => {
  const ok = { ...unit, sales: { days_since_last_sale: 1, rev_delta_pct: 5 } };
  const msg = mensagemDaFicha(ok);
  assert.ok(!/verba/.test(msg), msg);
});

test("Ficha: nada na régua → motivo reserva do cache; sem nada → genérica", () => {
  const ok = { ...unit, sales: { days_since_last_sale: 1, rev_delta_pct: 5 } };
  assert.match(mensagemDaFicha(ok, { motivoReserva: "key_stock_zero" }), /zerados no estoque/);
  assert.match(mensagemDaFicha(ok), /como estão as coisas na unidade Vila Maria/);
  const comFlag = { ...ok, health: { flags: [{ key: "pix_missing", sev: "med" }] } };
  assert.match(montarMensagemUnidade(comFlag), /chave ainda não foi cadastrada/);
});

test("Ficha: unidade nova na trilha recebe a mensagem dos Primeiros passos", () => {
  const nova = { ...unit, age_days: 20, is_new: true, sales: { days_since_last_sale: null }, onboarding: { status: "in_progress", pct: 30 } };
  assert.match(mensagemDaFicha(nova), /Primeiros passos da unidade Vila Maria/);
});

test("linha da overview também serve", () => {
  const row = { franchise_name: "Maxi Massas Itatiba", owner_name: "Gustavo", days_since_last_sale: 1,
    marketing_month: "2026-09", marketing_month_paid: false, marketing_target_paid: false };
  assert.match(mensagemParaUnidade(row), /^Oi, Gustavo! Passando para lembrar da verba de anúncio de setembro da unidade Itatiba/);
  assert.equal(mensagemParaUnidade(null), "");
});

test("montarMensagemVerba (reexport do Marketing) usa o mesmo gerador", () => {
  const msg = montarMensagemVerba("2026-09", { owner_name: "Karina Souza", franchise_name: "Maxi Massas Itápolis" });
  assert.equal(msg, montarMensagemFranqueado({ motivo: "sem_verba", mes: "2026-09", nome: "Karina Souza", franchiseName: "Maxi Massas Itápolis" }));
  assert.ok(!EMOJI.test(montarMensagemVerba("2026-10")));
});

test("aviso de entrega: um pedido com frete, amanhã", () => {
  const m = montarAvisoEntrega({ nome: "Maria Aparecida", pedidos: [{ total: 3600.8, frete: 350 }], data: "2026-09-28", hoje: "2026-09-27" });
  assert.ok(m.startsWith("Oi, Maria! Seu pedido da Maxi sai para entrega amanhã, segunda (28/09)."), m);
  assert.ok(m.includes("Produtos: R$\u00a03.600,80") && m.includes("Frete: R$\u00a0350,00") && m.includes("Total: R$\u00a03.950,80"), m);
  assert.ok(!EMOJI.test(m) && !TRAVESSAO.test(m) && !temPalavraProibida(m) && !m.includes("**"));
});

test("aviso de entrega: acréscimo soma, frete zero vira Valor, sem nome", () => {
  const m = montarAvisoEntrega({ pedidos: [{ total: "100" }, { total: 50.5, frete: 0 }], data: "2026-10-03", hoje: "2026-09-27" });
  assert.ok(m.startsWith("Oi! Seus 2 pedidos da Maxi saem para entrega no sábado (03/10)."), m);
  assert.ok(m.includes("Valor: R$\u00a0150,50") && !m.includes("Frete"), m);
});

test("sem alerta: a mensagem sai do número (campeão zerado, depois o que subiu); sem nenhum dos dois, null", () => {
  const estoque = { chave: "estoque", produtos: ["Lasanha Bolonhesa", "Nhoque 1kg", "Rondelli"] };
  const bom = { chave: "bom", bom: true, produto: "Lasanha Bolonhesa", antes: 3, agora: 12 };
  const dois = mensagemPelosPontos([bom, estoque], { nome: "Ana Souza" });
  assert.ok(dois.startsWith("Oi, Ana! ") && dois.includes("Lasanha Bolonhesa e Nhoque 1kg estão zerados") && !dois.includes("Rondelli"), dois);
  assert.match(mensagemPelosPontos([{ ...estoque, produtos: ["Rondelli"] }]), /^Oi! Vi no app que Rondelli está zerado/);
  assert.match(mensagemPelosPontos([bom], { nome: "Ana" }), /subiu de 3 para 12/);
  assert.equal(mensagemPelosPontos([{ chave: "posicao" }]), null);
  assert.equal(mensagemPelosPontos(null), null);
  for (const m of [dois, mensagemPelosPontos([bom])]) assert.ok(!EMOJI.test(m) && !TRAVESSAO.test(m) && !temPalavraProibida(m), m);
});

test("aviso de entrega (L3): pede a conferência no fim, sem o fecho antigo", () => {
  const m = montarAvisoEntrega({ nome: "Ana", pedidos: [{ total: 1000, frete: 250 }], data: "2026-10-06", hoje: "2026-10-05" });
  assert.ok(m.endsWith(CONFERENCIA_AVISO), m);
  assert.ok(!m.includes("Qualquer dúvida"), m);
  assert.deepEqual(checarRecibo(m), []);
});

test("pix: um pedido com frete", () => {
  const m = montarPedidoPix({ nome: "Maria Aparecida", pedidos: [{ total: 2564.2, frete: 256.42, data: "2026-09-27T19:59:24Z" }] });
  assert.ok(m.startsWith("Oi, Maria! Dei baixa no seu pedido de 27/09, já está no seu estoque."), m);
  assert.ok(m.includes("Produtos: R$ 2.564,20") && m.includes("Frete: R$ 256,42") && m.includes("Total do Pix: R$ 2.820,62"), m);
  assert.ok(m.includes(`CNPJ ${CNPJ_PIX_MAXI}`) && m.includes("me manda o comprovante aqui") && !m.includes("app"), m);
  assert.ok(!EMOJI.test(m) && !TRAVESSAO.test(m) && !temPalavraProibida(m) && !m.includes("**"));
  assert.deepEqual(checarRecibo(m), []);
  assert.ok(m.length <= 600, `longo: ${m.length}`);
});

test("pix: dois pedidos somam, frete zero vira só Total, sem nome", () => {
  const m = montarPedidoPix({ pedidos: [{ total: "1000", data: "2026-09-27" }, { total: 200.5, frete: 0, data: "2026-09-29" }] });
  assert.ok(m.startsWith("Oi! Dei baixa nos seus 2 pedidos de 27/09 e 29/09,"), m);
  assert.ok(m.includes("Total do Pix: R$ 1.200,50") && !m.includes("Frete") && !m.includes("Produtos"), m);
});

test("pix: CNPJ da mensagem é válido", () => {
  assert.ok(isValidCpfCnpj(CNPJ_PIX_MAXI));
});

test("quando entrega: hoje / dia útil com artigo", () => {
  assert.equal(quandoEntrega("2026-09-27", "2026-09-27"), "hoje, domingo (27/09)");
  assert.equal(quandoEntrega("2026-09-30", "2026-09-27"), "na quarta (30/09)");
  assert.equal(quandoEntrega("", "2026-09-27"), "");
});

test("pontos: produto novo e pedido a caminho têm frase própria", () => {
  const novo = mensagemPelosPontos([{ chave: "bom", bom: true, produto: "Lasanha A", antes: 0, agora: 26 }], { nome: "Ana" });
  assert.ok(novo.includes("começou a vender") && !novo.includes("de 0"), novo);
  const estoque = [{ chave: "estoque", produtos: ["Lasanha A", "Nhoque B"] }];
  assert.ok(mensagemPelosPontos(estoque, { nome: "Ana", pedidoEm: "23/12" }).endsWith("Eles vêm no pedido de 23/12 ou falta acertar a contagem?"));
  assert.ok(mensagemPelosPontos(estoque, { nome: "Ana" }).includes("falta acertar a contagem"));
  assert.match(mensagemPelosPontos(estoque, { nome: "Ana", chegouEm: "23/12" }), /Eles não vieram na entrega de 23\/12 ou falta acertar a contagem\?$/);
  assert.match(mensagemPelosPontos(estoque, { nome: "Ana", diasSemPedir: 38 }), /há 38 dias\. Quer ajuda para montar o próximo\?$/);
  assert.ok(montarMensagemFranqueado({ motivo: "key_stock_zero", nome: "Ana", franchiseName: "Maxi Massas Unidade A", pedidoEm: "23/12" }).endsWith("Eles entraram no pedido de 23/12?"));
});

console.log(`mensagemFranqueado: ${passed} testes ok`);
