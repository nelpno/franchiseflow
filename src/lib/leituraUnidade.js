// Leitura da unidade pela IA (25/12/2026): o que falar e a mensagem pronta, no lugar do texto fixo, no Mural e na Ficha.
// Aqui ficam as regras puras: quando pedir, o que vai (só números já calculados no banco) e a conferência do que volta.
// Quem escreve é a Edge `cs-assessor` (acao "leitura"). Não pediu, demorou ou não passou na conferência = texto fixo.
// Teste cego de 24/12/2026, 20 unidades: a leitura venceu 18, o texto fixo 1, 1 empate.
import { conduzidaPeloNelson, cartoesVivos, linhaResposta, raiaDoCartao, temFraseDoCartao } from "./csMural.js";
import { momentoDoPedido } from "./fichaUnidade.js";
import { PALAVRAS_PROIBIDAS } from "./mensagemFranqueado.js";
import { nomeCurto } from "./networkOverview.js";
import { STATUS_PEDIDO_ABERTO } from "./reposicao.js";

const SP = { timeZone: "America/Sao_Paulo" };
const diaISO = (d) => new Date(d).toLocaleDateString("en-CA", SP);
const diaMes = (d) => new Date(d).toLocaleDateString("pt-BR", { ...SP, day: "2-digit", month: "2-digit" });

/** Pede leitura? Não quando a equipe já escreveu o assunto, a unidade respondeu, está com o Nelson ou é ele quem conduz. */
export function pedeLeitura({ card = null, acordo = null } = {}) {
  if (conduzidaPeloNelson(card?.agreement || acordo)) return false;
  if (!card) return true;
  if (!card.franchise_id || ["com_nelson", "resolvidos"].includes(raiaDoCartao(card))) return false;
  return !linhaResposta(card) && !cartoesVivos(card).some(temFraseDoCartao);
}

const mediana = (linhas, campo) => {
  const v = (linhas || []).map((r) => r?.[campo]).filter((x) => x !== null && x !== undefined && Number.isFinite(Number(x))).map(Number).sort((a, b) => a - b);
  return v.length ? Math.round(v[Math.floor(v.length / 2)] * 10) / 10 : null;
};

function pedidoAgora(unit, agora) {
  const m = momentoDoPedido(unit, agora);
  const todos = (unit.purchase_orders?.recent || []).filter((p) => p?.ordered_at);
  const ultimo = todos.filter((p) => p.status !== "cancelado").map((p) => p.ordered_at).sort().at(-1);
  const cancelado = todos.filter((p) => p.status === "cancelado").map((p) => p.ordered_at).sort().at(-1);
  const entrega = todos.filter((p) => p.status === "entregue" && p.delivered_at).map((p) => p.delivered_at).sort().at(-1);
  return {
    a_caminho_pedido_de: m.pedidoEm,
    chegou_em: m.chegouEm,
    dias_desde_a_ultima_entrega: entrega ? Math.floor((agora - new Date(entrega)) / 86400000) : null,
    dias_desde_o_ultimo_pedido: ultimo ? Math.floor((agora - new Date(ultimo)) / 86400000) : null,
    cancelado_sem_refazer: cancelado && (!ultimo || cancelado > ultimo) ? diaMes(cancelado) : null,
  };
}

/**
 * Por campeão zerado: quanto veio na última entrega, quanto saiu desde então e quanto está a caminho. É o que troca
 * "ele veio nesse pedido?" por "não estava no pedido, quer incluir?" (95 de 189 campeões zerados nem tinham sido pedidos).
 * @param {{pedidos: Array, vendidos: Array}|null} movimento de entities/pedidosDaLeitura.js; null = não leu, não afirma nada
 */
export function campeoesComPedido(campeoes = [], movimento = null) {
  if (!movimento) return campeoes.map(({ id: _id, ...c }) => c);
  const pedidos = movimento.pedidos || [];
  const entregue = pedidos.filter((p) => p.status === "entregue" && p.delivered_at).sort((a, b) => String(b.delivered_at).localeCompare(String(a.delivered_at)))[0];
  const abertos = pedidos.filter((p) => STATUS_PEDIDO_ABERTO.includes(p.status));
  const itens = (ps) => ps.flatMap((p) => p.purchase_order_items || []);
  // pelo id: o nome no pedido e na venda é o do dia em que foram gravados
  const soma = (lista, id) => lista.filter((i) => i.inventory_item_id === id).reduce((t, i) => t + (Number(i.received_quantity ?? i.quantity) || 0), 0);
  return campeoes.map(({ id, ...c }) => (!id ? c : {
    ...c,
    veio_na_ultima_entrega: entregue ? soma(itens([entregue]), id) : null,
    vendidos_desde_essa_entrega: entregue ? soma(movimento.vendidos || [], id) : null,
    vem_no_pedido_a_caminho: abertos.length ? soma(itens(abertos), id) : null,
  }));
}

// O que vai escrito à mão (anotação e cartão) sai sem telefone e sem @ de contato.
const semContato = (t) => String(t || "").replace(/@\d{8,}|\+?\(?\d[\d\s().-]{8,}\d/g, (m) => (m.replace(/\D/g, "").length >= 10 ? "[contato]" : m)); // data tem 8 dígitos

/** O que a IA recebe: os números da Ficha e o que o CS anotou (o trecho da resposta da unidade vai junto). Nenhuma conversa de cliente. */
export function dadosDaLeitura({ unit, gestao, card = null, acordo = null, conversas = [], overview = [], movimento = null, agora = new Date() }) {
  const linha = overview.find((r) => r.franchise_id === unit.franchise_id) || {};
  const regra = card?.agreement || acordo;
  return {
    unidade: nomeCurto(unit.franchise_name),
    dona: String(unit.owner_name || "").trim().split(/\s+/)[0] || null,
    idade_dias: unit.age_days ?? null,
    hoje: diaISO(agora),
    rede: {
      unidades: overview.length || null,
      mediana_vendido_no_mes: mediana(overview, "rev_mtd"),
      mediana_variacao_pct_contra_mesmo_periodo_do_mes_passado: mediana(overview, "rev_delta_pct"),
      mediana_pessoas_que_escreveram_7d: mediana(overview, "people_7d"),
    },
    acordo_do_dono: regra ? [{ sobre: regra.signal_key === "*" ? "tudo" : regra.signal_key, motivo: regra.reason }] : [],
    vendas: { ...unit.sales, weeks: (unit.sales?.weeks || []).slice(-6) },
    robo: unit.bot ?? null,
    clientes: unit.customers ?? null,
    momento_do_pedido: pedidoAgora(unit, agora),
    pedidos_a_fabrica: (unit.purchase_orders?.recent || []).slice(0, 5).map(({ status, ordered_at, delivered_at, total_amount }) => ({ status, pedido_em: ordered_at ? diaISO(ordered_at) : null, entregue_em: delivered_at ? diaISO(delivered_at) : null, total: total_amount })),
    verba_anuncio: (unit.marketing?.months || []).slice(0, 3),
    saude: unit.health?.signals ?? null,
    meses: (gestao?.meses || []).slice(-4),
    estoque: gestao?.estoque ? { ...gestao.estoque, campeoes_de_venda_zerados: campeoesComPedido(gestao.estoque.campeoes_de_venda_zerados || [], movimento) } : null,
    produtos: gestao?.produtos ?? null,
    posicao_na_rede: gestao?.posicao_na_rede ?? null,
    primeiros_passos_pct: linha.onboarding_pct ?? null,
    ultimas_conversas_do_cs: (conversas || []).map((e) => ({ dia: diaISO(e.created_at), tipo: e.event_type, resultado: e.outcome || null, nota: semContato(e.commitment || e.note).slice(0, 300) })).filter((e) => e.nota).slice(0, 6),
    cartao_aberto: card ? { titulo: card.title, descricao: semContato(card.description).slice(0, 600) } : null,
  };
}

// ---------- conferência do que voltou ----------

const LIMITE = { situacao: 260, por_que: 380, mensagem: 480 };
const NUMERO = /\d+(?:\.\d{3})*(?:,\d+)?/g;
const paraNumero = (t) => Number(t.replace(/\./g, "").replace(",", "."));

/** Todo número que existe nos dados, do jeito que pode aparecer no texto (inteiro, com uma casa, dia e mês das datas). */
function numerosDosDados(dados) {
  const vistos = new Set();
  const anda = (v) => {
    if (typeof v === "number") {
      const n = Math.abs(v);
      for (const x of [n, Math.round(n), Math.floor(n), Math.round(n * 10) / 10, Math.round(n * 100) / 100]) vistos.add(x);
    } else if (typeof v === "string") {
      for (const m of v.matchAll(/(\d{4})-(\d{2})(?:-(\d{2}))?/g)) for (const p of m.slice(1)) if (p) vistos.add(Number(p));
      for (const m of v.match(NUMERO) || []) vistos.add(paraNumero(m));
    } else if (v && typeof v === "object") {
      // O período mora no nome do campo ("vendidos_60d"): "em 60 dias" é dado, não invenção.
      if (!Array.isArray(v)) for (const k of Object.keys(v)) for (const m of k.match(/\d+/g) || []) vistos.add(Number(m));
      Object.values(v).forEach(anda);
    }
  };
  anda(dados);
  return vistos;
}

/** A leitura pode ir para a tela? → { situacao, por_que, mensagem } limpos, ou null (fica o texto fixo). */
export function conferirLeitura(leitura, dados) {
  const campos = ["situacao", "por_que", "mensagem"];
  if (!leitura || campos.some((c) => typeof leitura[c] !== "string")) return null;
  const r = Object.fromEntries(campos.map((c) => [c, leitura[c].trim()]));
  if (!r.situacao || campos.some((c) => r[c].length > LIMITE[c])) return null;
  const conhecidos = numerosDosDados(dados);
  const inventou = (t) => (t.match(NUMERO) || []).some((n) => !conhecidos.has(paraNumero(n)));
  if (campos.some((c) => inventou(r[c]))) return null;
  const m = r.mensagem.toLowerCase();
  if (m && (!m.startsWith("oi") || /[—–]|\p{Extended_Pictographic}/u.test(m) || PALAVRAS_PROIBIDAS.some((p) => m.includes(p)))) return null;
  return r;
}
