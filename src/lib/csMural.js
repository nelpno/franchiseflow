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

// Os 5 resultados na ordem em que são usados (60 dias até 24/12/2026: 115, 33, 30, 21 e 2 registros).
export const RESULTADOS_POR_USO = ["nao_respondeu", "resolvido", "vai_fazer", "causa_conhecida", "recusou"];

/** Rótulo curto dos botões do registro (o histórico usa RESULTADO_LABEL, por extenso). */
export const RESULTADO_CURTO = {
  nao_respondeu: "Enviei, sem resposta",
  resolvido: "Resolvido",
  vai_fazer: "Vai fazer",
  causa_conhecida: "Causa conhecida",
  recusou: "Recusou",
};

/** O campo de texto do registro, conforme o resultado. */
export const TEXTO_DO_RESULTADO = {
  nao_respondeu: { rotulo: "O que você mandou", exemplo: "Ex.: mandei mensagem sobre a verba de janeiro" },
  resolvido: { rotulo: "Como resolveu", exemplo: "Ex.: já fez o pedido e chega na quinta" },
  vai_fazer: { rotulo: "O que ficou combinado", exemplo: "Ex.: vai pagar a verba até sexta" },
  causa_conhecida: { rotulo: "Qual é a causa (obrigatório)", exemplo: "Ex.: Valéria em Portugal até 10/11" },
  recusou: { rotulo: "Por que recusou", exemplo: "Ex.: ainda tem massa e não vai pedir agora" },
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

/** O dono devolveu o cartão com uma orientação (devolver_cs_cartao) e ninguém falou com a unidade depois. */
const PREFIXO_ORIENTACAO = "Orientação do Nelson:";
export function linhaOrientacao(card) {
  if (!card || card.lane === "resolvidos" || card.column_status === "feito") return null;
  const e = [card, ...(card.extras || [])].map((x) => x?.last_event)
    .find((ev) => ev?.event_type === "note" && String(ev.note || "").startsWith(PREFIXO_ORIENTACAO));
  return e ? e.note.slice(PREFIXO_ORIENTACAO.length).trim() : null;
}

export function linhaVoltou(card) {
  if (!card || card.lane === "resolvidos" || card.column_status === "feito") return null;
  const e = card.last_event;
  if (e?.event_type !== "auto_open" || !String(e.note || "").startsWith("Voltou")) return null;
  return String(e.note).split(" · ")[0];
}

/** Acordo do dono com a unidade (cs_agreements): "<motivo> · revisar em DD/MM"; data passada vira "era para revisar". */
export function linhaAcordo(agreement, agora = new Date()) {
  if (!agreement?.reason) return null;
  const rever = agreement.review_at ? String(agreement.review_at).slice(0, 10) : null;
  if (!rever) return agreement.reason;
  return `${agreement.reason} · ${rever < hojeSP(agora) ? "era para revisar em" : "revisar em"} ${dataDDMM(rever)}`;
}

/** Acordo que vale para tudo ("*"): o dono conduz a unidade e ninguém cobra compra nem venda dela. */
export function conduzidaPeloNelson(agreement) {
  return agreement?.signal_key === "*";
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
const MOTIVO_PARA_MENSAGEM = { sem_venda: "sem_venda", caiu: "caiu", nao_lanca: "nao_lanca", robo_parado: "robo_parado", sem_comprar: "stopped_buying", sem_verba: "sem_verba" };
const mesEmSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());

// ---------- O pedido do cartão em partes (24/12/2026) ----------
// Os cartões que a equipe escreve seguem "Pedir: … Por quê: … Conversas para ler antes: …". Até aqui o
// Mural mostrava só o título e o texto inteiro ficava na Ficha: 165 idas e voltas por mês entre as duas telas.
const limpaPonto = (t) => String(t || "").trim().replace(/[.;,\s]+$/, "");
export function partesDoPedido(descricao) {
  const t = String(descricao || "").replace(/\r\n/g, "\n").split(MARCA_MENSAGEM)[0].trim();
  if (!t) return { antes: null, pedir: null, porque: null, ler: null };
  const pega = (re) => { const m = t.match(re); return m ? m[1].trim() || null : null; };
  const pedir = pega(/(?:^|\s)Pedir:\s*([\s\S]*?)(?=\s+Por quê:|\s+Conversas para ler|$)/);
  const porque = pega(/(?:^|\s)Por quê:\s*([\s\S]*?)(?=\s+Pedir:|\s+Conversas para ler|$)/);
  const ler = pega(/Conversas para ler(?: antes)?:\s*([\s\S]*)$/);
  const corte = t.search(/(?:^|\s)(?:Pedir:|Por quê:|Conversas para ler)/);
  const antes = (corte < 0 ? t : t.slice(0, corte)).trim() || null;
  return { antes, pedir, porque, ler };
}

/** A frase do assunto que vai na mensagem: pedido em lote ou o "Pedir:" do cartão. null = não tem. */
function fraseDoAssunto(card) {
  const lote = MENSAGEM_LOTE[String(card?.title || "").trim()];
  if (lote) return lote;
  if (lerCartaoTrafego(card)) return null;
  const pedir = limpaPonto(partesDoPedido(card?.description).pedir);
  // "que a Fulana feche…" ou "marcar hora com ela" é recado para o CS, não frase para mandar à unidade
  if (!pedir || /^que\s/i.test(pedir) || /\b(ela|ele|dela|dele|franquead[ao])\b/i.test(pedir)) return null;
  const corpo = pedir.replace(/;\s*/g, ", e ").replace(/^[A-ZÀ-Ú](?=[a-zà-ú])/, (l) => l.toLowerCase());
  // quase todo pedido começa no infinitivo ("marcar hora…"); o resto entra depois de dois-pontos
  return /^(?!por\s)\S*[aeiô]r\s/.test(corpo)
    ? `Queria te pedir para ${corpo}. Dá para fazer assim?`
    : `Queria te pedir uma coisa: ${corpo}. Dá para fazer assim?`;
}

// Cartão escrito à mão sem frase: o título diz o assunto ("Cobrar marketing", "Unidade nova: …").
function motivoPeloTitulo(card) {
  if (!ehCartaoManual(card)) return null;
  const t = String(card?.title || "").toLowerCase();
  if (/^unidade nova\b/.test(t)) return "nova";
  if (/(cobrar|pagar|pagamento|verba).*(marketing|an[úu]ncio)|^verba\b/.test(t)) return "sem_verba";
  return null;
}

// O cartão de tráfego é escrito num dia; se depois a unidade parou de vender ou o robô parou, o texto dele
// ("ouvir as conversas de hoje") ficou falso e quem manda é o alarme (24/12/2026).
const PARADA = new Set(["sem_venda", "robo_parado"]);
/** Sem vender ou com o robô parado hoje, pelo alarme mais grave da unidade. */
export const unidadeParada = (card) => PARADA.has(card?.top_motivo_key);

/** O cartão tem frase própria? (tráfego com mensagem pronta, pedido em lote ou "Pedir:") */
export function temFraseDoCartao(card) {
  return !!((!unidadeParada(card) && lerCartaoTrafego(card)?.mensagem) || fraseDoAssunto(card));
}

/**
 * Um assunto pronto para a tela: título, o que pedir, por quê, o que ler antes e os passos.
 * Vale para o cartão manual, o de tráfego e o automático (motivo da régua + leitura de hoje).
 */
export function assuntoDoCartao(card) {
  const base = { id: card?.id || null, manual: ehCartaoManual(card), titulo: null, pedir: null, porque: null, ler: null, texto: null, passos: [] };
  const trafego = lerCartaoTrafego(card);
  if (trafego && unidadeParada(card)) return { ...base, manual: true, titulo: TITULO_DO_MOTIVO[card.top_motivo_key], motivo: card.top_motivo_key, texto: card.top_motivo_texto || null };
  if (trafego) return { ...base, manual: true, titulo: card.title, porque: trafego.porque, texto: trafego.viu, passos: trafego.tarefas };
  if (base.manual) {
    const p = partesDoPedido(card?.description);
    return { ...base, titulo: card?.title || "Assunto", pedir: p.pedir, porque: p.porque, ler: p.ler, texto: p.antes };
  }
  const motivo = motivoDoCartao(card);
  const hoje = linhaHoje(card);
  const texto = hoje ? hoje.replace(/^Hoje:\s*/, "").replace(/^./, (c) => c.toUpperCase()) : linhaCurta(card);
  // o motivo passou: nada a cobrar da unidade (sem roteiro e sem mensagem), o cartão fecha sozinho
  if (card?.out_of_rule_since) return { ...base, titulo: "O motivo já passou", texto: `Era: ${(TITULO_DO_MOTIVO[motivo] || "cartão automático").toLowerCase()}. ${texto || ""}`.trim() };
  return { ...base, titulo: TITULO_DO_MOTIVO[motivo] || card?.title || "Assunto", texto, motivo };
}

const TITULO_DO_MOTIVO = {
  sem_venda: "Sem venda",
  caiu: "A venda caiu",
  nao_lanca: "Compra mais do que lança de venda",
  robo_parado: "Robô parado",
  sem_comprar: "Sem comprar da fábrica",
  sem_verba: "Sem a verba do anúncio",
};

// Cartão com o Nelson ou guardado para uma data não entra na conversa de hoje: ela não cobra, não fecha
// e não adia o que está nele (24/12/2026: 12 pedidos guardados para janeiro na mesma unidade de um aberto).
const FORA_DA_CONVERSA = new Set(["com_nelson", "estacionado"]);
const extrasDeHoje = (card) => (card?.extras || []).filter((c) => !FORA_DA_CONVERSA.has(c?.lane));

/** Os outros cartões da unidade que estão com o Nelson ou guardados para uma data. */
export function cartoesGuardados(card) {
  return (card?.extras || []).filter((c) => FORA_DA_CONVERSA.has(c?.lane));
}

/** Os cartões da unidade que ainda pedem algo hoje; se nenhum pede, o próprio cartão. */
export function cartoesVivos(card) {
  if (!card) return [];
  const vivos = [card, ...extrasDeHoje(card)].filter((c) => ehCartaoManual(c) || !c.out_of_rule_since);
  return vivos.length ? vivos : [card];
}

/** A mensagem que cabe agora: null quando a unidade já respondeu ou o motivo passou e não há pedido escrito. */
export function mensagemDeAgora(card) {
  const [primeiro, ...extras] = cartoesVivos(card);
  if (!primeiro?.franchise_id) return null; // tarefa geral não tem a quem mandar
  if ((primeiro.out_of_rule_since || linhaResposta(card) || conduzidaPeloNelson(card.agreement)) && !temFraseDoCartao(primeiro)) return null;
  return mensagemDoCartao({ ...primeiro, extras });
}

/** Todos os assuntos abertos da unidade (principal + extras que ainda valem). */
export function assuntosAbertos(card) {
  if (!card || raiaDoCartao(card) === "resolvidos") return [];
  return cartoesVivos(card).map(assuntoDoCartao);
}

/**
 * A mensagem pronta do cartão. `card` = linha do get_cs_mural (owner_name, franchise_name,
 * days_since_last_sale, marketing_month, extras = outros cartões da unidade juntados).
 */
export function mensagemDoCartao(card) {
  const trafego = lerCartaoTrafego(card);
  if (trafego?.mensagem && !unidadeParada(card)) return trafego.mensagem;
  const primeiro = String(card?.owner_name || "").trim().split(/\s+/)[0];
  const oi = primeiro ? `Oi, ${primeiro}!` : "Oi!";
  const frase = fraseDoAssunto(card);
  const base = frase
    ? `${oi} ${frase}`
    : montarMensagemFranqueado({
        motivo: MOTIVO_PARA_MENSAGEM[motivoDoCartao(card)] || motivoPeloTitulo(card) || (ehCartaoManual(card) ? "conversar" : "default"),
        nome: card?.owner_name,
        franchiseName: card?.franchise_name,
        dias: card?.days_since_last_sale,
        // mês da verba: o Mural não traz; o do calendário em SP serve (nos últimos 5 dias o alvo é o seguinte, raro aqui)
        mes: card?.marketing_month || mesEmSP(),
        minimo: Number(/mínimo R\$ (\d+)/.exec(card?.motive_evidence || "")?.[1]) || undefined, // vem do banco, por unidade
      });
  const outras = extrasDaPauta(card).map(fraseDoAssunto).filter(Boolean);
  return [base, ...outras.map((t) => `Outra coisa: ${t}`)].join("\n\n");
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
    const doDono = e?.event_type === "note" && String(e.note || "").startsWith(PREFIXO_ORIENTACAO); // é tarefa nova, não feita
    if (e && e.author_name && e.author_name !== "Sistema" && !doDono && ehHoje(e.created_at)) return true;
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
  const raias = agruparPorRaia(cards, agora);
  // 24/12/2026: quem respondeu no WhatsApp volta para a pauta mesmo com o prazo de volta aberto (a bola
  // está com o CS), e o cartão que saiu da regra fica fora dela (3 das 8 vagas de 24/12 eram desses).
  const candidatos = [...raias.falar_hoje.filter((c) => !saiSozinho(c)), ...raias.esperando.filter((c) => linhaResposta(c))]
    .filter((c) => c.franchise_id && !vistos.has(c.franchise_id));
  // ordem: o Nelson orientou ou a unidade respondeu → não respondeu no prazo (ligar, 09/12/2026) → a ordem do banco (R$ em risco)
  const peso = (c) => (linhaResposta(c) || linhaOrientacao(c) ? 0 : precisaLigar(c) ? 1 : 2);
  const ordem = candidatos.map((c, i) => [c, i]).sort((x, y) => peso(x[0]) - peso(y[0]) || x[1] - y[1]).map(([c]) => c);
  const pendentes = ordem.slice(0, Math.max(0, tamanho - feitos.length));
  return { pendentes, feitos, depois: ordem.slice(pendentes.length), fila: ordem.length - pendentes.length };
}

/** Automático fora da regra (o sistema fecha em 3 dias) e sem outro assunto valendo na unidade. */
export function saiSozinho(card) {
  return !!card?.out_of_rule_since && !ehCartaoManual(card) && !linhaResposta(card) && extrasDeHoje(card).every((x) => x.out_of_rule_since);
}

/** "Ligue em vez de mandar mensagem": só para quem está na fila de hoje e não vai sair sozinha. */
export function deveLigar(card) {
  return raiaDoCartao(card) === "falar_hoje" && precisaLigar(card) && !saiSozinho(card);
}

/** Chave da linha na lista: a unidade; cartão sem unidade (tarefa geral) usa o próprio id. */
export function chaveDaLinha(card) {
  return card?.franchise_id || card?.id || null;
}

/**
 * A lista da esquerda do Mural, uma linha por unidade em cada parte (24/12/2026).
 * → { pauta, feitos, partes: [{ key, label, dica, cards }] } (parte vazia não entra)
 */
export function montarLista(cards, agora = new Date()) {
  const { pendentes, feitos, depois } = montarPauta(cards, agora);
  const raias = agruparPorRaia(cards, agora);
  const usados = new Set([...pendentes, ...feitos, ...depois].map(chaveDaLinha));
  const resto = (lista) => lista.filter((c) => !usados.has(chaveDaLinha(c)));
  const gerais = raias.falar_hoje.filter((c) => !c.franchise_id);
  const partes = [
    { key: "depois", label: "Depois da pauta", cards: [...depois, ...gerais] },
    { key: "esperando", label: "Esperando resposta", dica: "Voltam sozinhas para a pauta na data.", cards: resto(raias.esperando) },
    { key: "com_nelson", label: "Com o Nelson", dica: "Esperando a decisão dele.", cards: resto(raias.com_nelson) },
    { key: "estacionado", label: "Causa conhecida", dica: "Fora da lista até a data, ou antes se a venda piorar.", cards: resto(raias.estacionado) },
    { key: "sozinhas", label: "Saem sozinhas", dica: "O motivo já passou. Não precisa fazer nada.", cards: resto(raias.falar_hoje.filter(saiSozinho)) },
    { key: "resolvidos", label: "Resolvidos em 30 dias", cards: raias.resolvidos },
  ];
  return { pauta: pendentes, feitos, partes: partes.filter((p) => p.cards.length > 0) };
}

/** A próxima da pauta depois de `atual` (volta ao começo se a atual era a última). null = acabou. */
export function proximaDaPauta(pauta, atual) {
  const chaves = (pauta || []).map(chaveDaLinha);
  const i = chaves.indexOf(atual);
  const ordem = i < 0 ? chaves : [...chaves.slice(i + 1), ...chaves.slice(0, i)];
  return ordem.find((k) => k !== atual) || null;
}

/** O aviso curto da linha: respondeu, ligar, risco, volta em… → { texto, tom: "ok"|"warn"|"err"|"neutro" } */
export function sinalDaLinha(card) {
  const raia = raiaDoCartao(card);
  if (raia !== "resolvidos" && linhaResposta(card)) return { texto: "Respondeu", tom: "ok" };
  if (raia === "falar_hoje" && linhaOrientacao(card)) return { texto: "Nelson respondeu", tom: "ok" };
  if (deveLigar(card)) return { texto: "Ligue", tom: "warn" };
  if (raia === "resolvidos") return { texto: dataDDMM(card?.resolved_at), tom: "neutro" };
  if (raia === "estacionado") return { texto: rotuloVoltaEm(card?.next_at || card?.parked_until), tom: "neutro" };
  if (raia === "esperando") return { texto: rotuloVoltaEm(card?.next_at), tom: "neutro" };
  if (raia === "com_nelson") return { texto: "", tom: "neutro" };
  const risco = Number(card?.risco_mes);
  return Number.isFinite(risco) && risco > 0 ? { texto: `${formatBRLInteger(risco)}/mês`, tom: "err" } : { texto: "", tom: "neutro" };
}

/**
 * Texto que já vem no registro de "Enviei, sem resposta": o Celso escrevia "Mensagem enviada para…" à mão
 * em 115 dos 201 registros de 60 dias. Corta em 300 (limite do banco).
 */
export function textoEnviei(assuntos, canal = "mensagem") {
  const nomes = (assuntos || []).map((a) => limpaPonto(a?.titulo)).filter(Boolean);
  const [inicio, liga] = canal === "ligacao" ? ["Liguei e não atendeu", ". Assunto: "] : canal === "reuniao" ? ["Chamei para uma reunião", " sobre: "] : ["Mensagem enviada", " sobre: "];
  if (!nomes.length) return `${inicio}.`;
  return `${inicio}${liga}${nomes.join("; ")}.`.slice(0, 300);
}

/** "Ana respondeu no WhatsApp 21/12 10:46: «oi»" → { quem, quando, texto }; null se não é esse formato. */
export function respostaEmPartes(nota) {
  const m = String(nota || "").match(/^(.+?) respondeu no WhatsApp (\d{2}\/\d{2}) (\d{2}:\d{2}): «([\s\S]*)»$/);
  // menção do WhatsApp chega como @número: não diz nada a quem lê
  return m ? { quem: m[1].trim(), quando: `${m[2]} ${m[3]}`, texto: m[4].replace(/@\d{6,}\s*/g, "").trim() } : null;
}

/** 2ª linha da unidade na lista: o que chegou de novo (resposta dela ou do Nelson); sem novidade, os assuntos. */
export function resumoDaLinha(card) {
  if (raiaDoCartao(card) === "resolvidos") return linhaCurta(card) || card?.title || "";
  const orientacao = linhaOrientacao(card);
  const resposta = respostaEmPartes(linhaResposta(card))?.texto;
  if (orientacao || resposta) return orientacao || `“${resposta}”`;
  return assuntosAbertos(card).map((a) => a.titulo).filter(Boolean).join(" · ");
}

/** Uma linha do histórico: "22/12 · Celso · Mensagem · Respondeu e vai fazer" + o texto. */
export function linhaConversa(e) {
  const tipo = e?.event_type;
  if (tipo === "resposta") {
    const r = respostaEmPartes(e?.note);
    if (r) return { cabecalho: `${r.quando} · ${r.quem} respondeu`, texto: r.texto };
  }
  const partes = [dataDDMM(e?.created_at)];
  if (e?.author_name) partes.push(e.author_name);
  if (tipo === "contact" || tipo === "meeting") {
    if (e.channel && e.channel !== "mensagem") partes.push(CANAL_LABEL[e.channel] || e.channel);
    if (e.outcome) partes.push(e.channel === "ligacao" && e.outcome === "nao_respondeu" ? "Não atendeu" : RESULTADO_LABEL[e.outcome] || e.outcome);
  } else if (tipo === "resposta") partes.push("Resposta no WhatsApp");
  else if (tipo === "escalate") partes.push("Mandado para o Nelson");
  else if (tipo === "note") partes.push("Anotação");
  return { cabecalho: partes.filter(Boolean).join(" · "), texto: [e?.commitment, e?.note].filter(Boolean).join(" · ") };
}
