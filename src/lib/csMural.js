// Mural do CS — fonte única de rótulos PT-BR + helpers puros de agrupamento/formatação.
// O Progresso do CS (agente separado) importa os rótulos daqui (contrato Onda 2).
// Puro, sem alias "@/": roda em `node src/lib/csMural.test.mjs`.
import { formatBRLInteger } from "./formatters.js";
import { montarMensagemFranqueado } from "./mensagemFranqueado.js";

// ---------- Rótulos (contrato Onda 2, seção 2) ----------

export const CANAL_LABEL = {
  mensagem: "Mensagem",
  ligacao: "Ligação",
  reuniao: "Reunião feita",
};

export const RESULTADO_LABEL = {
  vai_fazer: "Respondeu e vai fazer",
  recusou: "Respondeu e recusou",
  // Celso (27/10/2026): ele marca isto logo que manda a mensagem, antes de dar tempo de resposta.
  nao_respondeu: "Enviei, sem resposta ainda",
  causa_conhecida: "Causa conhecida, sem ação agora",
  resolvido: "Resolvido",
};

export const DESFECHO_LABEL = {
  resolvido: "Resolvido",
  combinado_feito: "Combinado feito",
  recusou: "Franqueado recusou",
  nao_responde: "Não responde",
  vai_para_nelson: "Vai para o Nelson",
  resolveu_sozinho: "Resolveu sozinho",
};

export const MOTIVO_LABEL = {
  sem_venda: "Sem venda",
  caiu: "Caiu",
  nao_lanca: "Não lança venda",
  robo_parado: "Robô parado",
  sem_comprar: "Sem comprar da fábrica",
  sem_verba: "Sem verba",
  manual: "Cartão manual",
};

// Ordem de prioridade dentro de "Falar hoje" (seção 1 do contrato — usada só como
// desempate no front; a RPC já entrega ordenado, isto é só para agrupar por motivo na UI).
export const ORDEM_MOTIVOS = ["sem_venda", "caiu", "nao_lanca", "robo_parado", "sem_comprar", "sem_verba", "manual"];

// "Voltar em": chips do passo 3 da folha Registrar.
export const VOLTAR_EM_OPCOES = [
  { key: "3d", label: "3 dias", dias: 3 },
  { key: "1s", label: "1 semana", dias: 7 },
  { key: "2s", label: "2 semanas", dias: 14 },
  { key: "1m", label: "1 mês", dias: 30 },
  { key: "data", label: "Escolher data", dias: null },
];
export const VOLTAR_EM_PADRAO = "1s";

// Volta padrão conforme o resultado (feedback do Celso, 27/10/2026): quem não respondeu
// volta logo; causa conhecida (viagem, família) só volta em 1 mês, ou antes se piorar.
const VOLTAR_POR_RESULTADO = { nao_respondeu: "3d", causa_conhecida: "1m" };
export function voltarEmPadrao(outcome) {
  return VOLTAR_POR_RESULTADO[outcome] || VOLTAR_EM_PADRAO;
}

// ---------- Raias do Mural ----------

export const RAIAS = [
  { key: "falar_hoje", label: "Falar hoje" },
  { key: "esperando", label: "Esperando resposta" },
  { key: "resolvidos", label: "Resolvidos" },
];
export const RAIAS_EXTRA = [
  { key: "com_nelson", label: "Com o Nelson" },
  { key: "estacionado", label: "Estacionado" },
];

/**
 * Agrupa os cartões da RPC get_cs_mural (campo `lane` de cada card) nas raias fixas.
 * `resolveu_sozinho` some da lista "Resolvidos" e vira grupo à parte (nunca vitória do CS).
 */
export function agruparPorRaia(cards, agora = new Date()) {
  const porRaia = { falar_hoje: [], esperando: [], resolvidos: [], resolveu_sozinho: [], com_nelson: [], estacionado: [] };
  juntarPorUnidade(cards).forEach((c) => {
    if (c.lane === "resolvidos" && c.closed_reason === "resolveu_sozinho") {
      porRaia.resolveu_sozinho.push(c);
      return;
    }
    if (porRaia[c.lane]) porRaia[c.lane].push(c);
  });
  // Cartão manual criado HOJE vai para o topo de "Falar hoje" (Celso, 04/12/2026: "abri o cartão
  // e não apareceu"). Sem R$ em risco, ele caía no fim da raia, atrás do "Ver mais".
  const hoje = hojeSP(agora);
  const novoHoje = (c) => [c, ...(c.extras || [])].some((x) => ehCartaoManual(x) && x.created_at && hojeSP(new Date(x.created_at)) === hoje);
  porRaia.falar_hoje = [...porRaia.falar_hoje.filter(novoHoje), ...porRaia.falar_hoje.filter((c) => !novoHoje(c))];
  return porRaia;
}

// Mural aberto a partir da ficha da unidade (Celso, 07/12/2026: "Abrir o cartão" voltava ao Mural
// inteiro). `?cartao=<id>` mostra só esse cartão (ou o cartão juntado que o tem nos `extras`);
// `?unidade=<evo>` mostra todos os cartões da unidade, abertos e resolvidos. Sem nenhum: null.
export function cartoesEmFoco(cards, { task, unidade } = {}) {
  if (!task && !unidade) return null;
  return juntarPorUnidade(cards).filter((c) =>
    task
      ? c.id === task || (c.extras || []).some((x) => x.id === task)
      : c.franchise_id === unidade);
}

// Raia em que o cartão aparece no foco (resolveu sozinho entra como resolvido: só leitura).
export function raiaDoCartao(c) {
  return c?.lane === "resolvidos" || !c?.lane ? "resolvidos" : c.lane;
}

// Um cartão por unidade (Celso, 18/11/2026: "tem cartões duplicados"). Unidade com 2+ cartões
// ABERTOS (ex.: o automático "Cuidar da…" + o pedido "Oferecer o cardápio digital") vira um só:
// fica o da raia mais urgente (empate: o automático, depois o mais antigo) e os outros entram
// nele como `extras`, cada um com Registrar e Concluir próprios. Resolvidos não se juntam.
const ORDEM_RAIA = { falar_hoje: 0, esperando: 1, com_nelson: 2, estacionado: 3 };
export function juntarPorUnidade(cards) {
  const lista = cards || [];
  const abertosPorUnidade = new Map();
  lista.forEach((c) => {
    if (!c?.franchise_id || !(c.lane in ORDEM_RAIA)) return;
    const g = abertosPorUnidade.get(c.franchise_id) || [];
    g.push(c);
    abertosPorUnidade.set(c.franchise_id, g);
  });
  const principalDe = new Map();
  abertosPorUnidade.forEach((g, fid) => {
    if (g.length < 2) return;
    const [principal, ...extras] = [...g].sort((a, b) =>
      ORDEM_RAIA[a.lane] - ORDEM_RAIA[b.lane]
      // cartão de tráfego vem na frente: traz a causa e a mensagem pronta (01/12/2026)
      || (lerCartaoTrafego(b) ? 1 : 0) - (lerCartaoTrafego(a) ? 1 : 0)
      || (ehCartaoManual(a) ? 1 : 0) - (ehCartaoManual(b) ? 1 : 0)
      || String(a.created_at || "").localeCompare(String(b.created_at || "")));
    principalDe.set(fid, { ...principal, extras });
  });
  const out = [];
  lista.forEach((c) => {
    const p = c?.franchise_id && principalDe.get(c.franchise_id);
    if (!p || !(c.lane in ORDEM_RAIA)) { out.push(c); return; }
    if (c.id === p.id) out.push(p); // mantém a posição do principal (a ordem vem do banco)
  });
  return out;
}

// ---------- Data "hoje" (SP) para o vencimento de combinado ----------

// "Hoje" em America/Sao_Paulo, não no fuso do aparelho (o CS pode estar viajando) — mesma
// regra do banco: (now() at time zone 'America/Sao_Paulo')::date.
function hojeSP(agora) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora); // "YYYY-MM-DD"
}

// Soma dias em cima de um 'YYYY-MM-DD' usando UTC puro (sem hora nenhuma envolvida),
// então não tem DST/fuso do aparelho para errar a conta.
function somaDias(isoDate, dias) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dias);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Chave da opção "voltar em" (contrato) → 'YYYY-MM-DD' a partir de hoje EM SP. Para "data" usa `dataEscolhida`. */
export function calcularNextAt(chave, dataEscolhida, agora = new Date()) {
  const opc = VOLTAR_EM_OPCOES.find((o) => o.key === chave);
  if (!opc) return null;
  if (opc.dias === null) return dataEscolhida || null;
  return somaDias(hojeSP(agora), opc.dias);
}

// ---------- Texto do cartão ----------

/**
 * "vendia R$ 900/mês · nos últimos 28 dias R$ 300/mês" a partir dos campos da RPC.
 * Desde 10/11/2026 a RPC manda `base_mes` (a base do cartão; no manual, a da régua de hoje) e
 * `ritmo_mes` (28 dias levados a 30): é a MESMA conta do "em risco", então os números batem
 * na tela. Sem eles (resposta antiga) cai no mês até hoje, como antes.
 */
export function linhaVenda(card) {
  const antes = Number(card?.base_mes ?? card?.rev_month_before);
  const antesTxt = Number.isFinite(antes) && antes > 0 ? `vendia ${formatBRLInteger(antes)}/mês` : null;
  if (!antesTxt) return null;
  if (card?.ritmo_mes !== undefined && card?.ritmo_mes !== null) {
    const ritmo = Number(card.ritmo_mes);
    if (Number.isFinite(ritmo)) {
      return `${antesTxt} · ${ritmo > 0 ? `nos últimos 28 dias ${formatBRLInteger(ritmo)}/mês` : "sem venda em 28 dias"}`;
    }
  }
  const mtd = card?.rev_mtd;
  const agora = Number(mtd);
  const agoraTxt = Number.isFinite(agora) ? (agora > 0 ? `agora ${formatBRLInteger(agora)}` : "agora sem vendas") : null;
  return agoraTxt ? `${antesTxt} · ${agoraTxt}` : antesTxt;
}

/** "volta em DD/MM" a partir de `next_at` ('YYYY-MM-DD'). */
export function rotuloVoltaEm(nextAt) {
  if (!nextAt) return "";
  const s = String(nextAt).slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return `volta em ${m[3]}/${m[2]}`;
}

/** "DD/MM" simples, para combinados/fechamentos. */
export function dataDDMM(iso) {
  if (!iso) return "";
  const s = String(iso).slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : "";
}

/** Frase "fechado em DD/MM como 'X'; o motivo continua" para cartão reaberto (reopen_count > 0). */
export function fraseReabertura(card) {
  if (!card?.last_closed_at || !card?.last_closed_reason) return null;
  const data = dataDDMM(card.last_closed_at);
  const motivo = DESFECHO_LABEL[card.last_closed_reason] || card.last_closed_reason;
  return data ? `Fechado em ${data} como "${motivo}"; o motivo continua.` : null;
}

/**
 * Por que o cartão voltou (11/12/2026, Celso: "a unidade apareceu de novo mesmo já tendo falado"):
 * o reconcile grava o motivo na nota do auto_open ("Voltou antes dos 14 dias: a venda piorou desde o
 * fechamento de 08/12, de -22% para -35% em 28 dias · <alarme>"). Mostra só a 1ª parte, até alguém registrar.
 */
/**
 * "Angela respondeu no WhatsApp 14/12 08:37: «...»" (14/12/2026): a resposta da unidade que o detector
 * (cs-celso/resposta-unidade) achou no grupo depois de um "Enviei, sem resposta". Olha o cartão e os extras da Pauta.
 */
/** extras que a Pauta mostra: sem os que já saíram da regra (fecham sozinhos em 3 dias). */
export function extrasDaPauta(card) {
  return (card?.extras || []).filter((x) => !x?.out_of_rule_since);
}

export function linhaResposta(card) {
  if (!card || card.lane === "resolvidos" || card.column_status === "feito") return null;
  const evs = [card.last_event, ...extrasDaPauta(card).map((x) => x?.last_event)]
    .filter((e) => e?.event_type === "resposta" && e.note)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return evs[0]?.note || null;
}

export function linhaVoltou(card) {
  if (!card || card.lane === "resolvidos" || card.column_status === "feito") return null;
  const e = card.last_event;
  if (e?.event_type !== "auto_open" || !String(e.note || "").startsWith("Voltou")) return null;
  return String(e.note).split(" · ")[0];
}

/** "Combinado: <texto> · revisar em DD/MM" (acordo) ou "Combinado em DD/MM: <texto>" (último evento). */
export function linhaAcordo(agreement) {
  if (!agreement?.reason) return null;
  const revisar = agreement.review_at ? ` · revisar em ${dataDDMM(agreement.review_at)}` : "";
  return `Acordo: ${agreement.reason}${revisar}`;
}

export function linhaUltimoCombinado(lastEvent) {
  if (!lastEvent?.commitment) return null;
  const data = dataDDMM(lastEvent.created_at);
  return data ? `Combinado em ${data}: ${lastEvent.commitment}` : `Combinado: ${lastEvent.commitment}`;
}

// ---------- Validação da folha "Registrar" ----------

/**
 * Valida o formulário de registro antes de chamar a RPC.
 * Devolve string de erro (para toast.error) ou null se ok.
 */
export function validarRegistro({ channel, outcome, commitment, nextAtChave, nextAtData, note }) {
  if (!channel || !CANAL_LABEL[channel]) return "Escolha como você falou com a unidade.";
  if (!outcome || !RESULTADO_LABEL[outcome]) return "Escolha o resultado da conversa.";
  if (outcome === "causa_conhecida" && (commitment || "").trim().length < 3) {
    return "Escreva a causa. Ela aparece no cartão.";
  }
  if (outcome !== "resolvido" && nextAtChave === "data" && !nextAtData) {
    return "Escolha a data de voltar.";
  }
  if (note && note.length > 1000) return "A nota pode ter no máximo 1000 caracteres.";
  return null;
}

// ---------- Mural enxuto (pedido do Celso, reunião de 29/09/2026) ----------

/**
 * "Falar hoje" em blocos por motivo, na ordem de gravidade (ORDEM_MOTIVOS: sem venda
 * primeiro, depois caiu...). Motivo desconhecido vai para o fim, sem sumir. Bloco vazio não entra.
 * → [{ motivo, label, cards }]
 */
export function agruparPorMotivo(cards) {
  const grupos = new Map();
  (cards || []).forEach((c) => {
    const k = MOTIVO_LABEL[c.motive_key] ? c.motive_key : "outros";
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(c);
  });
  const ordem = [...ORDEM_MOTIVOS, "outros"];
  return ordem
    .filter((k) => grupos.has(k))
    .map((k) => ({ motivo: k, label: MOTIVO_LABEL[k] || "Outros", cards: grupos.get(k) }));
}

/**
 * Última conversa registrada pelo CS em cada unidade (para o Nelson ver na lista de quedas o
 * que o Celso já anotou, feedback de 27/10/2026). Recebe os eventos de getUltimasConversasCs;
 * só conta registro de pessoa (contato ou reunião), evento do sistema não é conversa.
 * → Map(franchise_id → { data: 'DD/MM', texto, voltaEm: 'DD/MM' | '', resultado })
 */
export function notaCsPorUnidade(eventos) {
  const melhor = new Map();
  (eventos || []).forEach((e) => {
    if (!e?.franchise_id || !["contact", "meeting"].includes(e.event_type)) return;
    const atual = melhor.get(e.franchise_id);
    if (!atual || String(e.created_at) > String(atual.created_at)) melhor.set(e.franchise_id, e);
  });
  const out = new Map();
  melhor.forEach((e, fid) => {
    out.set(fid, {
      data: dataDDMM(e.created_at),
      texto: (e.commitment || e.note || RESULTADO_LABEL[e.outcome] || "").trim(),
      voltaEm: e.outcome === "resolvido" ? "" : dataDDMM(e.next_at),
      resultado: e.outcome || null,
    });
  });
  return out;
}

/**
 * A frase que aparece no cartão fechado: a prova do motivo; sem ela, a venda; sem ela, o título.
 * Cartão MANUAL de unidade com alarme na régua (10/11/2026, D5: Limeira "sem venda há 10 dias"
 * num cartão "Cobrar Marketing") mostra primeiro o alarme mais grave de hoje.
 */
export function linhaCurta(card) {
  if (ehCartaoManual(card) && card?.top_motivo_texto) return card.top_motivo_texto;
  return card?.motive_evidence || linhaVenda(card) || card?.title || card?.description || null;
}

// ---------- Mural por R$ em risco (10/11/2026, revisão de 10/11 seção 2.5) ----------

/** Quantos cartões de "Falar hoje" aparecem antes do "Ver mais". O banco não corta nada. */
export const FALAR_HOJE_VISIVEIS = 8;

/** 3 dias seguidos de "Enviei, sem resposta" na UNIDADE = trocar de canal (get_cs_mural, 09/12/2026; o 4º no mesmo cartão vai sozinho ao Nelson). */
export const SEM_RESPOSTA_LIGAR = 3;

export function ehCartaoManual(card) {
  return card?.motive_key === "manual" || card?.source === "manual";
}

// ---------- Cartão de tráfego (01/12/2026, cs-celso/cartoes-trafego/gerar-cartoes.mjs) ----------
// A descrição vem no formato "Por quê: …\nO que o sistema viu: …\n1. …\n2. …\n---mensagem---\n<balões>".
// Reconhecido pela marca (a RPC não devolve signal_key). Devolve null para qualquer outro cartão.
export const MARCA_MENSAGEM = "---mensagem---";
export function lerCartaoTrafego(card) {
  const d = String(card?.description || "").replace(/\r\n/g, "\n");
  const i = d.indexOf(`\n${MARCA_MENSAGEM}\n`);
  if (i < 0) return null;
  const linhas = d.slice(0, i).split("\n").map((l) => l.trim()).filter(Boolean);
  const baloes = d.slice(i + MARCA_MENSAGEM.length + 2).split("\n").map((l) => l.trim()).filter(Boolean);
  const campo = (rot) => (linhas.find((l) => l.startsWith(rot)) || "").slice(rot.length).trim() || null;
  return {
    porque: campo("Por quê:"),
    viu: campo("O que o sistema viu:"),
    tarefas: linhas.filter((l) => /^\d+\.\s/.test(l)).map((l) => l.replace(/^\d+\.\s+/, "")),
    baloes,
    mensagem: baloes.join("\n\n"),
  };
}

// ---------- Mensagem do cartão: Mural, Pauta e Ficha falam a MESMA coisa ----------
// 16/12/2026 (Celso: "no mural aparece uma coisa, na ficha aparece outra"): até aqui só a Pauta
// conhecia as frases dos pedidos em lote, o Mural mandava a mensagem genérica do motivo e a Ficha a
// do próprio diagnóstico. Pedido em lote do Nelson = cartão manual com o mesmo título em várias unidades.
export const MENSAGEM_LOTE = {
  "Oferecer o cardápio digital":
    "Seu cardápio digital já está pronto no app, é só ligar em Cardápio digital. Quer que eu te ajude agora?",
  "Preencher o prazo de entrega no Meu robô":
    "Quando o cliente pergunta em quanto tempo chega, o robô hoje só fala a janela do dia. Se você entrega em até um tempo depois do pedido, dá para marcar no Meu robô, em Entrega. Te ajudo?",
  "Sem pedido na fábrica há mais de 5 semanas":
    "Faz umas semanas do último pedido à fábrica. Como está o estoque aí? Posso te ajudar a montar o próximo?",
  "Parar de mandar a mesma mensagem para muitos clientes":
    "Mandar a mesma mensagem para muitos clientes no mesmo dia pode bloquear o número da unidade. Link e arte vão na bio, no status e na resposta para quem chamar. Para cliente antigo, um por vez e com mensagem pessoal, combinado?",
  "Tocar Recebido nas vendas pagas na entrega":
    "Tem venda paga na entrega ainda como a receber no app. Quando receber, é só tocar em Recebido na venda, assim o caixa fica certo.",
};
const MOTIVO_PARA_MENSAGEM = { sem_venda: "sem_venda", caiu: "caiu", robo_parado: "robo_parado", sem_comprar: "stopped_buying", sem_verba: "sem_verba" };
const mesEmSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());

/** O cartão tem frase própria? (tráfego com mensagem pronta ou pedido em lote) */
export function temFraseDoCartao(card) {
  return !!(lerCartaoTrafego(card)?.mensagem || MENSAGEM_LOTE[String(card?.title || "").trim()]);
}

/**
 * A mensagem pronta do cartão. `card` = linha do get_cs_mural (owner_name, franchise_name,
 * days_since_last_sale, marketing_month, extras = outros cartões da unidade juntados).
 */
export function mensagemDoCartao(card) {
  const trafego = lerCartaoTrafego(card);
  if (trafego?.mensagem) return trafego.mensagem;
  const primeiro = String(card?.owner_name || "").trim().split(/\s+/)[0];
  const oi = primeiro ? `Oi, ${primeiro}!` : "Oi!";
  const lote = MENSAGEM_LOTE[String(card?.title || "").trim()];
  const base = lote
    ? `${oi} ${lote}`
    : montarMensagemFranqueado({
        motivo: MOTIVO_PARA_MENSAGEM[motivoDoCartao(card)] || "default",
        nome: card?.owner_name,
        franchiseName: card?.franchise_name,
        dias: card?.days_since_last_sale,
        // mês da verba: o Mural não traz; o do calendário em SP serve (nos últimos 5 dias o alvo é o seguinte, raro aqui)
        mes: card?.marketing_month || mesEmSP(),
      });
  const outras = (card?.extras || []).map((x) => MENSAGEM_LOTE[String(x?.title || "").trim()]).filter(Boolean);
  return [base, ...outras.map((t) => `Outra coisa: ${t}`)].join("\n\n");
}

/**
 * Ficha da unidade: os cartões abertos que pedem algo escrito (pedido em lote, tráfego, tarefa
 * manual) com o pedido deles. O automático ("Cuidar da ...", source auto) é o diagnóstico da
 * própria Ficha e não se repete. Manual = `ehCartaoManual` (source manual ou motive_key "manual"),
 * a mesma regra do Mural. `tasks` = linhas de cs_tasks (id, title, description, motive_key, source).
 */
export function cartoesParaFicha(tasks) {
  return (tasks || [])
    .filter((t) => t && ehCartaoManual(t) && String(t.title || "").trim())
    .map((t) => {
      const tr = lerCartaoTrafego(t);
      const texto = tr ? tr.porque : String(t.description || "").replace(/\r\n/g, "\n").split(MARCA_MENSAGEM)[0].trim();
      return { id: t.id, titulo: String(t.title).trim(), texto: texto || null };
    });
}

/** Motivo que manda no chip: no manual com alarme, o alarme mais grave de hoje (D5). */
export function motivoDoCartao(card) {
  if (ehCartaoManual(card) && card?.top_motivo_key && MOTIVO_LABEL[card.top_motivo_key]) return card.top_motivo_key;
  return card?.motive_key || null;
}

export function precisaLigar(card) {
  // 09/12/2026 (Celso): também quando a unidade não respondeu no prazo de volta que ele escolheu ao registrar
  return card?.sem_resposta_venceu === true || Number(card?.sem_resposta_seguidas) >= SEM_RESPOSTA_LIGAR;
}

/** "sem resposta desde 08/12" para o selo Ligar (data da última mensagem sem resposta, horário de SP). */
export function linhaSemResposta(card) {
  const d = card?.sem_resposta_em ? new Date(card.sem_resposta_em) : null;
  if (!d || Number.isNaN(d.getTime())) return `${Number(card?.sem_resposta_seguidas) || 0} sem resposta`;
  return `sem resposta desde ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })}`;
}

/** "R$ 2.849/mês em risco" (base do cartão − ritmo dos últimos 28 dias); null se não há perda. */
export function linhaRisco(card) {
  const r = Number(card?.risco_mes);
  return Number.isFinite(r) && r > 0 ? `${formatBRLInteger(r)}/mês em risco` : null;
}

function pctTexto(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return `${n > 0 ? "+" : ""}${n.toFixed(1).replace(".", ",")}%`;
}

/**
 * Leitura DE HOJE ao lado da prova de abertura (D2): o cartão automático guarda a prova do dia
 * em que abriu ("-55% até 19/10") e a unidade pode já estar +46%. Devolve null quando a leitura
 * de hoje é a mesma da abertura (cartão aberto hoje) ou o cartão é manual/sem unidade.
 * `out_of_rule_since` + 3 dias = quando o sistema fecha sozinho.
 */
export function linhaHoje(card) {
  if (!card?.franchise_id || ehCartaoManual(card) || !card?.motive_evidence) return null;
  if (card.lane === "resolvidos" || card.column_status === "feito") return null; // fechado: a prova basta
  let txt;
  if (card.hoje_motivo) {
    if (String(card.motive_evidence).startsWith(card.hoje_motivo)) return null;
    txt = card.hoje_motivo;
  } else if (card.motive_key === "caiu" && pctTexto(card.hoje_queda_pct)) {
    // "fora da regra" só com out_of_rule_since: é a mesma verdade do reconcile (cartão que ele
    // ainda segura, nos dias 1 a 9 ou com a medida de base caindo, não está fora).
    const janela = card.hoje_queda_metodo === "56d" ? "8 semanas" : "28 dias";
    txt = `${pctTexto(card.hoje_queda_pct)} em ${janela}${card.out_of_rule_since ? ", fora da regra" : ""}`;
  } else if (card.top_motivo_texto) {
    txt = card.top_motivo_texto;
  } else {
    txt = "o motivo não aparece mais";
  }
  const fecha = card.out_of_rule_since && card.lane !== "com_nelson"
    ? ` · sai sozinho em ${dataDDMM(somaDias(String(card.out_of_rule_since).slice(0, 10), 3))}`
    : "";
  return `Hoje: ${txt}${fecha}`;
}

/** Cor/tom do chip de motivo (classes do padrão visual — tokens, sem cor crua). */
export function motivoChipClasse(motivo) {
  if (motivo === "sem_venda" || motivo === "caiu" || motivo === "sem_verba") return "border-err/40 bg-err/10 text-err";
  if (motivo === "robo_parado" || motivo === "nao_lanca") return "border-warn/40 bg-warn-soft text-warn-ink";
  return "border-surface-line bg-surface text-ink-2";
}

// ---------- Pauta do dia (07/12/2026) ----------
// Medido em 07/12: "Falar hoje" com 61 cartões em 29 unidades, o Celso faz ~5 por dia e pergunta
// "O que faço hoje?" ao Assessor em 6 manhãs. A pauta = até 8 unidades de "Falar hoje" (ordem do
// banco), uma por linha; quem ele já trabalhou hoje fica marcado e a vaga vai para a próxima da fila.
export const PAUTA_TAMANHO = 8;
/** A unidade (cartão juntado) teve evento de gente ou cartão concluído por gente hoje (SP)?
 * O Mural traz só o último evento do cartão: conta qualquer um feito por pessoa (registro, estacionar,
 * concluir), não só contact/meeting, para um "estacionei depois de falar" não tirar a unidade das feitas. */
export function feitoHoje(card, agora = new Date()) {
  const hoje = hojeSP(agora);
  const ehHoje = (iso) => !!iso && hojeSP(new Date(iso)) === hoje;
  return [card, ...(card?.extras || [])].some((x) => {
    const e = x?.last_event;
    if (e && e.author_name && e.author_name !== "Sistema" && ehHoje(e.created_at)) return true;
    return x?.lane === "resolvidos" && !!x.closed_reason && x.closed_reason !== "resolveu_sozinho" && ehHoje(x.resolved_at);
  });
}

/** { pendentes, feitos, fila }: pendentes na ordem de "Falar hoje", feitos = unidades trabalhadas hoje. */
export function montarPauta(cards, agora = new Date(), tamanho = PAUTA_TAMANHO) {
  const juntos = juntarPorUnidade(cards);
  const feitos = [];
  const vistos = new Set();
  // o cartão aberto da unidade representa ela (resolvido só se não houver outro)
  const ordenados = [...juntos].sort((a, b) => (a.lane === "resolvidos") - (b.lane === "resolvidos"));
  for (const c of ordenados) {
    if (!c?.franchise_id || vistos.has(c.franchise_id) || !feitoHoje(c, agora)) continue;
    vistos.add(c.franchise_id);
    feitos.push(c);
  }
  const falarHoje = agruparPorRaia(cards, agora).falar_hoje.filter((c) => c.franchise_id && !vistos.has(c.franchise_id));
  // quem não responde mensagem há 3+ dias vem primeiro, para ligar (09/12/2026: 84% dos registros eram "sem resposta")
  const pendentes = falarHoje.slice(0, Math.max(0, tamanho - feitos.length))
    .map((c, i) => [c, i]).sort((x, y) => precisaLigar(y[0]) - precisaLigar(x[0]) || x[1] - y[1]).map(([c]) => c);
  return { pendentes, feitos, fila: falarHoje.length - pendentes.length };
}

/** Os assuntos da unidade numa lista curta: o do cartão principal e o título de cada cartão junto. */
export function assuntosDaUnidade(card) {
  const principal = lerCartaoTrafego(card) || ehCartaoManual(card)
    ? card?.title
    : linhaHoje(card) || linhaCurta(card);
  // 14/12/2026 (print do Celso, Jd. Duprat): cartão extra que já saiu da regra fecha sozinho em 3 dias; na Pauta ele
  // aparecia só com o título ("Cuidar da Maxi Massas Jd. Duprat") como se fosse assunto de hoje
  return [principal, ...extrasDaPauta(card).map((x) => x?.title)].filter(Boolean);
}
