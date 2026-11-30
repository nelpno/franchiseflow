/**
 * BI de tráfego pago (admin): leitura por unidade/massa/tipo e o motor de "O que fazer agora".
 *
 * Função pura, sem import do app (roda em Node: marketing/bi-trafego/previa/gera-acoes.mjs usa este
 * mesmo arquivo). Recebe o que a RPC `get_bi_trafego_admin` devolve + as linhas de
 * `get_marketing_attribution` (verba paga por unidade) e devolve números prontos para a tela.
 *
 * As regras vêm da skill gestor-trafego-maxi (raio-x de 26/11/2026). O que o motor NÃO faz, de propósito:
 *  - não tira campeão para pôr novo (novo entra ao lado; anúncio com comprador nunca é recomendado para pausa);
 *  - não ranqueia nem pausa por R$ por conversa (só por R$ por comprador em 7 dias);
 *  - não conclui com menos de 30 compradores no grupo (unidade, massa ou tipo): vira "poucos dados";
 *  - não lê unidade com rastreio fraco (menos de metade das conversas viram contato de anúncio): vira selo;
 *  - não mexe em unidade/anúncio com decisão em andamento (EM_ANDAMENTO) nem em anúncio de teste.
 */

export const MIN_COMPRADORES = 30;
const FATOR_BOM = 0.8;
const FATOR_CARO = 1.25;
const COBERTURA_MIN = 0.5; // abaixo disso o rastreio é "incompleto" (alerta A2 da rotina)

/**
 * Decisões em andamento (marketing/CLAUDE.md § Estado vivo, 30/11/2026). Na versão real isto deveria
 * morar numa tabela editada pelo gestor; na prévia é uma constante. `bloqueia` = tipos de ação que não
 * entram para a unidade enquanto durar (robô, rastreio e atendimento nunca são bloqueados).
 */
export const NATAL_DEZ26 = [
  "franquiacajamarsp", "franquiacampinassp1", "franquiacotiasp", "franquiaindaiatubasp", "franquiaitapevisp",
  "franquiaitusp", "franquiajundiaisp", "franquiaosascosp", "franquiasantoandresp", "franquiasaopaulosp13",
  "franquiasaopaulosp15", "franquiasaopaulosp16", "franquiasaopaulosp22", "franquiasaopaulosp4",
  "franquiasaopaulosp8", "franquiauberabamg", "franquiavargemgrandedosulsp",
];
export const EM_ANDAMENTO = [
  { ids: ["franquiaguarujasp"], bloqueia: ["mix", "pausar", "verba"], motivo: "só 2 anúncios em dezembro (temporada); leitura em 05/12" },
  { ids: ["franquiasuzanosp"], bloqueia: ["mix", "pausar", "verba"], motivo: "Natal entrou em 30/11 e a previsão de 26/11 é lida em 04/12" },
  { ids: ["franquiasaopaulosp14"], bloqueia: ["mix", "pausar", "verba"], motivo: "2 conjuntos (canelone separado), leitura em 03/12" },
  { ids: NATAL_DEZ26, bloqueia: ["mix", "pausar", "verba"], motivo: "anúncios de Natal ao lado dos campeões desde 30/11; leitura em 15/12" },
];
// anúncio de teste em leitura (imagem e perguntas 17/11, laboratório, troca de novembro, Natal): nunca entra em ação
const ANUNCIO_DE_TESTE = /\[(IMG|PERGUNTAS|LAB|TROCA|MSG)|CEIA/i;

// ---------- formatação (sem depender do app) ----------
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
export const brl0 = (n) => `R$ ${nf0.format(Math.round(n || 0))}`;
const pct0 = (x) => `${nf0.format(Math.round((x || 0) * 100))}%`;
const x1 = (n) => `${(Math.round(n * 10) / 10).toFixed(1).replace(".", ",")}×`;
const nomeCurtoDoAnuncio = (s) => (s || "").replace(/\s+/g, " ").slice(0, 48);
export const tiraMarca = (s) => String(s || "").replace(/^\s*maxi\s*massas\s*[-–:]?\s*/i, "").trim() || String(s || "");

const mediana = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

// ---------- leitura (cor só com amostra) ----------
/** 'poucos' | 'bom' | 'media' | 'caro' */
export function leituraDoCusto(rpc, compradores, ref) {
  if (compradores < MIN_COMPRADORES || rpc == null || !ref) return "poucos";
  if (rpc <= ref * FATOR_BOM) return "bom";
  if (rpc >= ref * FATOR_CARO) return "caro";
  return "media";
}

export const ROTULO_LEITURA = {
  poucos: "Poucos dados",
  bom: "Custa menos que a média",
  media: "Na média da rede",
  caro: "Custa mais que a média",
};

function calc(o) {
  const gasto = Number(o.gasto) || 0;
  const compradores = Number(o.compradores) || 0;
  const contatos = Number(o.contatos) || 0;
  const conversas = Number(o.conversas) || 0;
  const rec7 = Number(o.rec7) || 0;
  return {
    ...o,
    gasto, compradores, contatos, conversas, rec7,
    rpc: compradores > 0 ? gasto / compradores : null,
    volta7: gasto > 0 ? rec7 / gasto : null,
    cobertura: conversas > 0 ? contatos / conversas : null,
  };
}

/** Referência de custo da rede (gasto ÷ compradores do mesmo período). */
export function refDaRede(bi) {
  const g = Number(bi?.rede?.gasto) || 0;
  const c = Number(bi?.rede?.compradores) || 0;
  return c > 0 ? g / c : null;
}

/** Linhas por unidade, já com nome, verba paga, selo de rastreio e leitura. */
export function prepararUnidades(bi, atribuicao = []) {
  const ref = refDaRede(bi);
  const porId = new Map((bi?.unidades || []).map((u) => [u.franchise_id, u]));
  const ids = new Set([...porId.keys(), ...atribuicao.map((a) => a.franchise_id)]);
  const attr = new Map(atribuicao.map((a) => [a.franchise_id, a]));
  const lista = [];
  for (const id of ids) {
    const u = calc(porId.get(id) || { franchise_id: id });
    const a = attr.get(id);
    const verbaBruta = a ? parseFloat(a.verba_bruta) || 0 : 0;
    let rastreio = "ok";
    if (verbaBruta > 0 && u.gasto === 0) rastreio = "sem";
    else if (u.conversas >= 30 && u.cobertura != null && u.cobertura < COBERTURA_MIN) rastreio = "incompleto";
    lista.push({
      ...u,
      franchise_id: id,
      nome: tiraMarca(a?.franchise_name || id),
      verbaBruta,
      rastreio,
      leitura: rastreio === "ok" ? leituraDoCusto(u.rpc, u.compradores, ref) : "rastreio",
    });
  }
  return lista;
}

export function linhasPorGrupo(itens, bi) {
  const ref = refDaRede(bi);
  return (itens || []).map((o) => {
    const c = calc(o);
    return { ...c, leitura: leituraDoCusto(c.rpc, c.compradores, ref) };
  });
}

export function diasDoPeriodo(bi) {
  const ini = bi?.periodo?.ini, ate = bi?.periodo?.ate;
  if (!ini || !ate) return 0;
  return Math.max(0, Math.round((new Date(ate + "T12:00:00") - new Date(ini + "T12:00:00")) / 86400000) + 1);
}

// ---------- motor de ações ----------
function bloqueios(emAndamento) {
  const m = new Map(); // franchise_id -> [{tipo, motivo}]
  for (const e of emAndamento) {
    for (const id of e.ids) {
      if (!m.has(id)) m.set(id, []);
      m.get(id).push(e);
    }
  }
  return (id, tipo) => (m.get(id) || []).find((e) => e.bloqueia.includes(tipo)) || null;
}

function previsao(base) {
  return { janela_dias: 14, ...base };
}

/**
 * @returns {{ acoes: Array, deixadasDeFora: Array<{unidade, motivo}>, totalCandidatas: number }}
 */
export function gerarAcoes(bi, atribuicao = [], { emAndamento = EM_ANDAMENTO, max = 8, maxPorTipo = 3 } = {}) {
  if (!bi || bi?.periodo?.vazio) return { acoes: [], deixadasDeFora: [], totalCandidatas: 0 };
  const ref = refDaRede(bi);
  const dias = diasDoPeriodo(bi) || 1;
  const mes = 30 / dias; // período -> mês
  const unidades = prepararUnidades(bi, atribuicao);
  const porId = new Map(unidades.map((u) => [u.franchise_id, u]));
  const bloqueado = bloqueios(emAndamento);
  const deixadas = [];
  const candidatas = [];
  const nome = (id) => porId.get(id)?.nome || id;
  const alerta = (cod, id) => (bi.alertas || []).find((a) => a.codigo === cod && a.franchise_id === id);
  const comRobo = new Set((bi.alertas || []).filter((a) => a.codigo === "A7").map((a) => a.franchise_id));

  // 1) Robô fora com anúncio gastando (alerta A7 da rotina)
  for (const a of (bi.alertas || []).filter((x) => x.codigo === "A7")) {
    const u = porId.get(a.franchise_id);
    if (!u) continue;
    const porDia = u.gasto / dias;
    candidatas.push({
      tipo: "robo",
      franchise_id: u.franchise_id,
      unidade: u.nome,
      quem: "Nelson",
      titulo: `${u.nome}: religar o robô ou pausar o anúncio`,
      motivos: [
        a.mensagem,
        `No período a unidade gastou ${brl0(u.gasto)} em anúncio (cerca de ${brl0(porDia)} por dia): o anúncio traz a pessoa, mas sem o robô ninguém responde na hora.`,
      ],
      ganho: `Para de gastar cerca de ${brl0(porDia * 30)} por mês sem atendimento, ou volta a vender.`,
      valor: porDia * 30,
      registro: previsao({
        tipo: "robo_fora", franchise_id: u.franchise_id, metrica: "rpcomp", direcao: "down", efeito_esperado: -0.3,
        acao: "Religar o robô (ou pausar o anúncio até religar)",
        hipotese: "Com o robô atendendo, a cobertura de rastreio volta a 70% ou mais e o R$ por comprador cai para perto da rede.",
      }),
    });
  }

  // 2) Rastreio fraco: não dá para julgar o anúncio (selo, não número)
  for (const u of unidades) {
    if (comRobo.has(u.franchise_id)) continue;
    if (u.rastreio === "incompleto" && u.gasto >= 150) {
      candidatas.push({
        tipo: "rastreio",
        franchise_id: u.franchise_id,
        unidade: u.nome,
        quem: "Celso",
        titulo: `${u.nome}: consertar o rastreio antes de julgar o anúncio`,
        motivos: [
          `Só ${pct0(u.cobertura)} das conversas viraram contato de anúncio no banco (a rede está em ${pct0((bi.rede.contatos || 0) / (bi.rede.conversas || 1))}); o número real de compradores é maior que o da tela.`,
          `${brl0(u.gasto)} de anúncio no período sem como medir o retorno.`,
        ],
        ganho: `Passa a enxergar o retorno de cerca de ${brl0(u.gasto * mes)} de verba por mês, hoje no escuro.`,
        valor: u.gasto * mes * 0.5,
        registro: previsao({
          tipo: "rastreio", franchise_id: u.franchise_id, metrica: "rpcomp", direcao: "down", efeito_esperado: 0,
          acao: "Conferir robô e número da unidade; religar o rastreio do anúncio",
          hipotese: "Com o rastreio consertado a cobertura volta a 70% ou mais e o R$ por comprador da unidade passa a ser confiável (sem efeito esperado no custo; é conserto de medição).",
        }),
      });
    } else if (u.rastreio === "sem" && u.verbaBruta >= 200) {
      candidatas.push({
        tipo: "rastreio",
        franchise_id: u.franchise_id,
        unidade: u.nome,
        quem: "Gestor de tráfego",
        titulo: `${u.nome}: ligar o anúncio à unidade no Meta`,
        motivos: [
          `Pagou ${brl0(u.verbaBruta)} de verba em ${bi.periodo.ini.slice(0, 7).split("-").reverse().join("/")}, mas nenhum gasto do Meta aparece ligado a esta unidade.`,
          "Sem essa ligação não há custo por comprador, e a unidade pode estar pagando sem ninguém olhar.",
        ],
        ganho: "Passa a medir a verba da unidade (hoje nem o gasto aparece).",
        valor: u.verbaBruta * 0.4,
        registro: previsao({
          tipo: "rastreio", franchise_id: u.franchise_id, metrica: "rpcomp", direcao: "down", efeito_esperado: 0,
          acao: "Cadastrar o conjunto da unidade em meta_adset e conferir o robô",
          hipotese: "Com o conjunto ligado à unidade, o gasto e o R$ por comprador passam a aparecer (conserto de medição, sem efeito esperado no custo).",
        }),
      });
    }
  }
  const semUn = Number(bi.rede.gasto_sem_unidade) || 0;
  if (semUn >= 300) {
    candidatas.push({
      tipo: "rastreio",
      franchise_id: null,
      unidade: "Rede",
      quem: "Gestor de tráfego",
      titulo: `Rede: ${brl0(semUn)} de anúncio sem unidade`,
      motivos: [
        `${pct0(semUn / (bi.rede.gasto || 1))} do gasto do Meta no período está em anúncio que não se liga a nenhuma unidade (conjunto sem cadastro e sem contato rastreado).`,
        "É dinheiro que ninguém acompanha: pode ser conjunto antigo ligado ou anúncio de unidade sem robô.",
      ],
      ganho: `Dá dono a cerca de ${brl0(semUn * mes)} de verba por mês.`,
      valor: semUn * mes * 0.3,
      registro: previsao({
        tipo: "rastreio", franchise_id: null, metrica: "rpcomp", direcao: "down", efeito_esperado: 0,
        acao: "Achar os conjuntos sem unidade e ligá-los ou pausá-los",
        hipotese: "Cada conjunto sem unidade ganha dono ou é pausado; nenhum efeito esperado no custo da rede (conserto de medição).",
      }),
    });
  }

  // 3) Caro por comprador com rastreio bom: problema depois do clique (CS), não do anúncio
  for (const u of unidades) {
    if (comRobo.has(u.franchise_id) || u.rastreio !== "ok") continue;
    if (ref && u.gasto >= 250 && u.cobertura != null && u.cobertura >= 0.6 && u.compradores > 0 && u.rpc >= ref * 2) {
      const comMedia = u.gasto / ref;
      const queimou = u.gasto - u.compradores * ref;
      const s2 = alerta("S2", u.franchise_id);
      candidatas.push({
        tipo: "atendimento",
        franchise_id: u.franchise_id,
        unidade: u.nome,
        quem: "Celso",
        titulo: `${u.nome}: olhar atendimento e cardápio, não o anúncio`,
        motivos: [
          `${brl0(u.rpc)} por comprador, ${x1(u.rpc / ref)} o da rede (${brl0(ref)}). Só ${u.compradores} ${u.compradores === 1 ? "comprador" : "compradores"} para ${brl0(u.gasto)} gastos.`,
          `A medição é boa (${pct0(u.cobertura)} das conversas viraram contato de anúncio): o clique chega, a venda é que não acontece.`,
          s2 ? s2.mensagem : "A conversa vem barata e quase ninguém compra: problema depois do clique.",
        ],
        ganho: `Na média da rede, os mesmos ${brl0(u.gasto)} teriam trazido cerca de ${Math.round(comMedia)} compradores em vez de ${u.compradores}. Não subir a verba antes de consertar.`,
        valor: queimou,
        registro: previsao({
          tipo: "atendimento", franchise_id: u.franchise_id, metrica: "rpcomp", direcao: "down", efeito_esperado: -0.3,
          acao: "Celso olha atendimento, preço e cardápio da unidade; anúncio fica como está",
          hipotese: `Se o gargalo está depois do clique, o R$ por comprador cai 30% ou mais (de ${brl0(u.rpc)} para perto de ${brl0(u.rpc * 0.7)}) sem mexer no anúncio.`,
        }),
      });
    }
  }

  // 4) Anúncio que gasta e não traz comprador (nunca o campeão: anúncio com comprador não entra)
  const minGasto = Math.max(100, 3 * (ref || 0));
  for (const a of bi.anuncios || []) {
    if (!a.franchise_id || a.compradores > 0 || a.gasto < minGasto || a.contatos < 20) continue;
    const u = porId.get(a.franchise_id);
    if (!u || u.rastreio !== "ok" || (u.cobertura != null && u.cobertura < 0.6) || comRobo.has(u.franchise_id)) continue;
    if (ANUNCIO_DE_TESTE.test(a.anuncio || "")) continue;
    const b = bloqueado(u.franchise_id, "pausar");
    if (b) { deixadas.push({ unidade: u.nome, motivo: `anúncio sem comprador, mas ${b.motivo}` }); continue; }
    const outros = (bi.anuncios || []).filter((x) => x.franchise_id === u.franchise_id && x.ad_id !== a.ad_id);
    const gOut = outros.reduce((s, x) => s + x.gasto, 0);
    const cOut = outros.reduce((s, x) => s + x.compradores, 0);
    if (cOut < 3) continue; // sem para onde a verba ir com sentido
    const rpcOut = gOut / cOut;
    if (ref && rpcOut > ref * 1.5) continue; // a unidade toda vende mal: o problema não é este anúncio (vira ação de atendimento)
    const gMes = a.gasto * mes;
    const extra = gMes / rpcOut;
    const rpcAntes = u.rpc;
    const rpcDepois = u.gasto * mes / (u.compradores * mes + extra);
    const efeito = rpcAntes ? rpcDepois / rpcAntes - 1 : -0.1;
    candidatas.push({
      tipo: "pausar",
      franchise_id: u.franchise_id,
      unidade: u.nome,
      quem: "Gestor de tráfego",
      titulo: `${u.nome}: pausar o anúncio "${nomeCurtoDoAnuncio(a.anuncio)}"`,
      motivos: [
        `Gastou ${brl0(a.gasto)} e trouxe ${a.contatos} pessoas; nenhuma comprou em 7 dias.`,
        `Para a rede, ${brl0(minGasto)} de anúncio já traz ~3 compradores: chegar a zero com essa verba acontece em cerca de 1 caso em 20.`,
        `Os outros anúncios da unidade custam ${brl0(rpcOut)} por comprador (${cOut} compradores). Anúncio com comprador não sai: só este.`,
      ],
      ganho: `A verba de cerca de ${brl0(gMes)} por mês passa para os anúncios que vendem: ≈ +${Math.max(1, Math.round(extra))} ${Math.round(extra) <= 1 ? "comprador" : "compradores"} por mês.${Math.abs(efeito) < 0.3 ? " Efeito pequeno na unidade: vale como conserto, não como teste." : ""}`,
      valor: a.gasto,
      registro: previsao({
        tipo: "pausar_sem_comprador", franchise_id: u.franchise_id, ad_ids: [a.ad_id], metrica: "rpcomp", direcao: "down",
        efeito_esperado: Math.round(efeito * 100) / 100,
        acao: `Pausar o anúncio "${nomeCurtoDoAnuncio(a.anuncio)}"`,
        hipotese: `Se o anúncio não traz comprador, tirar ${brl0(gMes)}/mês dele e deixar a verba nos outros baixa o R$ por comprador da unidade em ${Math.round(Math.abs(efeito) * 100)}%.`,
      }),
    });
  }

  // 5) Mix: unidade com muita verba em canelone (rede: canelone custa mais por comprador)
  const massas = linhasPorGrupo(bi.massas, bi);
  const mNhoque = massas.find((m) => m.massa === "Nhoque");
  const mCanelone = massas.find((m) => m.massa === "Canelone");
  if (mNhoque && mCanelone && mNhoque.compradores >= MIN_COMPRADORES && mCanelone.compradores >= MIN_COMPRADORES &&
      mCanelone.rpc >= mNhoque.rpc * 1.25) {
    for (const u of unidades) {
      if (u.rastreio !== "ok" || comRobo.has(u.franchise_id) || u.gasto < 150) continue;
      const ads = (bi.anuncios || []).filter((x) => x.franchise_id === u.franchise_id);
      const gCan = ads.filter((x) => x.massa === "Canelone").reduce((s, x) => s + x.gasto, 0);
      const gNho = ads.filter((x) => x.massa === "Nhoque").reduce((s, x) => s + x.gasto, 0);
      if (gCan < 150 || gCan / u.gasto < 0.35) continue;
      const b = bloqueado(u.franchise_id, "mix");
      if (b) { deixadas.push({ unidade: u.nome, motivo: `muita verba em canelone, mas ${b.motivo}` }); continue; }
      const parte = 0.55; // nhoque novo pega ~55% do conjunto em 7 dias (skill §3)
      const gMes = gCan * mes;
      const extra = gMes * (parte / mNhoque.rpc + (1 - parte) / mCanelone.rpc - 1 / mCanelone.rpc);
      candidatas.push({
        tipo: "mix",
        franchise_id: u.franchise_id,
        unidade: u.nome,
        quem: "Gestor de tráfego",
        titulo: `${u.nome}: pôr um anúncio de NHOQUE ao lado do canelone`,
        motivos: [
          `${pct0(gCan / u.gasto)} da verba (${brl0(gCan)}) vai para canelone, que na rede custa ${brl0(mCanelone.rpc)} por comprador contra ${brl0(mNhoque.rpc)} do nhoque (${mCanelone.compradores} e ${mNhoque.compradores} compradores).`,
          gNho > 0 ? "A unidade já roda nhoque; o novo entra ao lado, o campeão dela fica." : "A unidade ainda não roda nhoque; entra ao lado do canelone, que fica.",
          "O nhoque novo pega cerca de 55% da verba em 7 dias: vigiar com o alerta de anúncio novo nesses dias.",
        ],
        ganho: `≈ +${Math.max(1, Math.round(extra))} ${Math.round(extra) <= 1 ? "comprador" : "compradores"} por mês (efeito pequeno: só vale se a franqueada topar e sem trocar o campeão).`,
        valor: gCan * 0.3,
        registro: previsao({
          tipo: "mix_nhoque_ao_lado", franchise_id: u.franchise_id, metrica: "rpcomp", direcao: "down", efeito_esperado: -0.1,
          acao: "Subir anúncio de nhoque ao lado do canelone (sem pausar o que roda)",
          hipotese: `Nhoque novo pega ~55% da verba do conjunto e custa ${brl0(mNhoque.rpc)} por comprador contra ${brl0(mCanelone.rpc)} do canelone: R$ por comprador da unidade cai ~10%.`,
          janela_dias: 14,
        }),
      });
    }
  }

  // 6) Verba: oferecer +20% a quem já provou (amostra mínima, custo baixo, retorno bom, rastreio bom)
  for (const u of unidades) {
    if (u.rastreio !== "ok" || comRobo.has(u.franchise_id)) continue;
    if (!ref || u.compradores < MIN_COMPRADORES || u.rpc > ref * 0.75 || (u.volta7 || 0) < 3.3 || (u.cobertura || 0) < 0.8) continue;
    const b = bloqueado(u.franchise_id, "verba");
    if (b) { deixadas.push({ unidade: u.nome, motivo: `${b.motivo}` }); continue; }
    const mais = u.gasto * mes * 0.2;
    candidatas.push({
      tipo: "verba",
      franchise_id: u.franchise_id,
      unidade: u.nome,
      quem: "Nelson",
      titulo: `${u.nome}: oferecer +20% de verba à franqueada`,
      motivos: [
        `${brl0(u.rpc)} por comprador contra ${brl0(ref)} da rede, com ${u.compradores} compradores (amostra mínima atingida) e ${pct0(u.cobertura)} de rastreio.`,
        `Cada R$ 1 voltou ${x1(u.volta7)} em vendas nos 7 dias seguintes ao clique.`,
        "Na faixa usada hoje não há retorno decrescente: subidas de 15% a 50% mudaram o custo em +8,5% (de −6% a +25%). Degrau de 20% por vez.",
      ],
      ganho: `+${brl0(mais)} por mês trazem cerca de +${Math.max(1, Math.round(mais / (u.rpc * 1.085)))} compradores, se o custo se mantiver. A verba é paga pela franqueada: é oferta, não ordem.`,
      valor: mais * 0.6,
      registro: previsao({
        tipo: "verba_mais_20", franchise_id: u.franchise_id, metrica: "rpcomp", direcao: "up", efeito_esperado: 0.085,
        acao: "Oferecer +20% de verba e subir o conjunto se a franqueada aceitar",
        hipotese: "Subir 20% mantém o R$ por comprador dentro de +8,5% (faixa do raio-x): os compradores sobem quase na mesma proporção.",
        janela_dias: 14,
      }),
    });
  }

  // seleção: a melhor de cada tipo primeiro (a tela não pode ser só "atendimento"), depois o que mais vale,
  // no máximo maxPorTipo por tipo e max no total; na tela, por R$ em jogo
  candidatas.sort((a, b) => b.valor - a.valor);
  const escolhidas = [];
  const porTipo = {};
  const pega = (c) => { escolhidas.push(c); porTipo[c.tipo] = (porTipo[c.tipo] || 0) + 1; };
  for (const c of candidatas) if (!porTipo[c.tipo] && escolhidas.length < max) pega(c);
  for (const c of candidatas) {
    if (escolhidas.includes(c) || escolhidas.length >= max || (porTipo[c.tipo] || 0) >= maxPorTipo) continue;
    pega(c);
  }
  const acoes = escolhidas
    .sort((a, b) => b.valor - a.valor)
    .map((c) => ({ ...c, id: `${c.tipo}:${c.franchise_id || "rede"}:${(c.registro.ad_ids || [""])[0]}` }));
  const unicas = [];
  const vistas = new Set();
  for (const d of deixadas) {
    const k = d.unidade + d.motivo;
    if (!vistas.has(k)) { vistas.add(k); unicas.push(d); }
  }
  return { acoes, deixadasDeFora: unicas, totalCandidatas: candidatas.length };
}

/**
 * Quem "precisa de atenção" na tabela de unidades: rastreio fraco ou ação de conserto (robô, atendimento,
 * pausar, rastreio) = grave; ação de crescimento (mix, verba) = só "tem ação sugerida", sem alarme.
 * @returns {Map<string, {rotulo: string, grave: boolean}>}
 */
export function unidadesComAtencao(unidades, acoes) {
  const out = new Map();
  for (const a of acoes) {
    if (!a.franchise_id) continue;
    const grave = !["mix", "verba"].includes(a.tipo);
    const atual = out.get(a.franchise_id);
    if (!atual || (grave && !atual.grave)) out.set(a.franchise_id, { rotulo: grave ? "Precisa de atenção" : "Tem ação sugerida", grave });
  }
  for (const u of unidades) {
    if (u.rastreio !== "ok") out.set(u.franchise_id, { rotulo: "Precisa de atenção", grave: true });
  }
  return out;
}
