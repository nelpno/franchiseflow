// node src/lib/leituraUnidade.test.mjs
import assert from "node:assert/strict";
import { campeoesComPedido, conferirLeitura, dadosDaLeitura, pedeLeitura } from "./leituraUnidade.js";

let ok = 0;
const test = (nome, fn) => { try { fn(); ok++; } catch (e) { console.error(`FALHOU: ${nome}`); console.error(e); process.exitCode = 1; } };
const agora = new Date("2026-12-24T15:00:00Z");
const unit = {
  franchise_id: "franquiaa", franchise_name: "Maxi Massas Unidade A", owner_name: "Ana Souza", age_days: 200, phone: "11999990000",
  sales: { rev_mtd: 9219.9, weeks: [] }, bot: { people_7d: 41 },
  purchase_orders: { recent: [{ id: "x", status: "cancelado", ordered_at: "2026-12-13T12:00:00Z" }, { id: "y", status: "entregue", ordered_at: "2026-11-16T12:00:00Z", delivered_at: "2026-11-29T12:00:00Z", total_amount: 5705 }] },
};
const auto = { id: "c1", franchise_id: "franquiaa", title: "Cuidar da unidade", source: "auto", motive_key: "sem_venda", lane: "falar_hoje" };

test("pede: sem cartão e cartão automático sim; pedido escrito, resposta, Nelson e acordo não", () => {
  assert.equal(pedeLeitura({}), true);
  assert.equal(pedeLeitura({ card: auto }), true);
  assert.equal(pedeLeitura({ card: { ...auto, source: "manual", motive_key: "manual", title: "Reclamações", description: "Pedir: avisar a hora da entrega. Por quê: atrasou." } }), false);
  assert.equal(pedeLeitura({ card: { ...auto, last_event: { event_type: "resposta", note: "ok", created_at: "2026-12-24" } } }), false);
  assert.equal(pedeLeitura({ card: { ...auto, lane: "com_nelson" } }), false);
  assert.equal(pedeLeitura({ card: { ...auto, agreement: { signal_key: "*", reason: "conduz" } } }), false);
  assert.equal(pedeLeitura({ acordo: { signal_key: "*" } }), false);
  assert.equal(pedeLeitura({ acordo: { signal_key: "bot_silent" } }), true);
  assert.equal(pedeLeitura({ card: { ...auto, franchise_id: null } }), false);
});

test("dados: momento do pedido, mediana da rede, só o primeiro nome e nenhum telefone", () => {
  const d = dadosDaLeitura({ unit, gestao: { meses: [{ mes: "2026-12", vendas: 70 }] }, overview: [{ franchise_id: "franquiaa", rev_mtd: 10, onboarding_pct: 91 }, { rev_mtd: 30 }, { rev_mtd: 20 }, { rev_mtd: null }], conversas: [{ created_at: "2026-12-20T12:00:00Z", event_type: "contact", outcome: "vai_fazer", commitment: "vai pedir no domingo (2026-12-27), ligar no (11) 98765-4321" }, { created_at: "2026-12-19T12:00:00Z", event_type: "note" }], agora });
  assert.deepEqual(d.momento_do_pedido, { a_caminho_pedido_de: null, chegou_em: null, dias_desde_a_ultima_entrega: 25, dias_desde_o_ultimo_pedido: 38, cancelado_sem_refazer: "13/12" });
  assert.equal(d.rede.mediana_vendido_no_mes, 20);
  assert.equal(d.dona, "Ana");
  assert.equal(d.primeiros_passos_pct, 91);
  assert.deepEqual(d.ultimas_conversas_do_cs, [{ dia: "2026-12-20", tipo: "contact", resultado: "vai_fazer", nota: "vai pedir no domingo (2026-12-27), ligar no [contato]" }]);
  assert.ok(!JSON.stringify(d).includes("11999990000") && !JSON.stringify(d).includes("Souza"));
});

test("campeões zerados: veio na última entrega, saiu depois e vem no pedido a caminho", () => {
  const item = (inventory_item_id, quantity, received_quantity = null) => ({ inventory_item_id, product_name: "nome antigo", quantity, received_quantity });
  const pedidos = [
    { status: "pendente", ordered_at: "2026-12-23", purchase_order_items: [item("Sofioli", 20)] },
    { status: "entregue", ordered_at: "2026-12-06", delivered_at: "2026-12-11", purchase_order_items: [item("Nhoque", 10, 8), item("Sofioli", 5)] },
    { status: "entregue", ordered_at: "2026-11-20", delivered_at: "2026-11-25", purchase_order_items: [item("Lasanha", 9)] },
  ];
  const campeoes = ["Nhoque", "Sofioli", "Lasanha"].map((n) => ({ id: n, produto: `${n} 700g`, vendidos_60d: 9 }));
  const r = campeoesComPedido(campeoes, { pedidos, vendidos: [item("Nhoque", 5), item("Nhoque", 4), item("Lasanha", 2)] });
  assert.deepEqual(r.map((c) => [c.veio_na_ultima_entrega, c.vendidos_desde_essa_entrega, c.vem_no_pedido_a_caminho]), [[8, 9, 0], [5, 0, 20], [0, 2, 0]]);
  assert.deepEqual(campeoesComPedido([{ id: "Nhoque", produto: "Nhoque" }], { pedidos: [], vendidos: [] })[0], { produto: "Nhoque", veio_na_ultima_entrega: null, vendidos_desde_essa_entrega: null, vem_no_pedido_a_caminho: null });
  assert.deepEqual(campeoesComPedido(campeoes, null)[0], { produto: "Nhoque 700g", vendidos_60d: 9 }, "não leu os pedidos: não afirma nada");
});

test("confere: número inventado, travessão, palavra proibida e campo faltando voltam ao texto fixo", () => {
  const dados = { vendas: { rev_mtd: 9219.9 }, pedidos: [{ entregue_em: "2026-12-23" }], anuncio: 101.8, pessoas: 5 };
  const boa = { situacao: "Vendeu R$ 9.219,90 em dezembro.", por_que: "A rede cresceu 101,8%; o pedido chegou em 23/12.", mensagem: "Oi, Ana! Chamou as 5 pessoas?" };
  assert.deepEqual(conferirLeitura(boa, dados), boa);
  assert.ok(conferirLeitura({ ...boa, mensagem: "" }, dados), "sem mensagem pode: há motivo para não falar");
  assert.equal(conferirLeitura({ ...boa, por_que: "Negou 47 vezes." }, dados), null);
  assert.equal(conferirLeitura({ ...boa, mensagem: "Oi, Ana — tudo bem?" }, dados), null);
  assert.equal(conferirLeitura({ ...boa, mensagem: "Oi, Ana! Quer dar desconto?" }, dados), null);
  assert.equal(conferirLeitura({ ...boa, mensagem: "Ana, tudo bem?" }, dados), null);
  assert.equal(conferirLeitura({ situacao: "x" }, dados), null);
  // O período está no nome do campo, não no valor (16 de 55 leituras boas caíam por "em 60 dias", 25/12/2026).
  assert.ok(conferirLeitura({ ...boa, por_que: "Vendeu 23 em 60 dias." }, { ...dados, itens: [{ vendidos_60d: 23 }] }));
  assert.equal(conferirLeitura(null, dados), null);
});

console.log(`leituraUnidade: ${ok} testes ok`);
