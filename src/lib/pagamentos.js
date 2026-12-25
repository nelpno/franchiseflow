// S11.1 (28/09/2026) — tela Mais › Pagamentos e faixa da Início.
// Regras puras, testadas em pagamentos.test.mjs.
import { classifySubscription, dataCivilBRT, SITUACAO } from "./subscriptionStatus.js";
import { parseDateOnly } from "./dateOnly.js";
import { formatBRL, formatBRLInteger } from "./formatters.js";

// Faixa na Início: de 3 dias antes até o dia do vencimento, com a fatura em aberto.
// Depois do vencimento quem avisa é a faixa vermelha da carência (S5.3).
export const FAIXA_DIAS_ANTES = 3;

// Verba do anúncio, mínimo por mês: R$ 200 na rede; R$ 250 para quem entrou desde dezembro de 2026 (a mesma virada do pacote),
// valendo da verba de janeiro de 2027 em diante (Nelson, 25/12/2026). O banco repete a regra em cs_unit_motives.
export const VERBA_MINIMA = 200;
export const VERBA_MINIMA_NOVA = 250;
export const TEXTO_VERBA_MINIMA = "R$ 200 (R$ 250 para quem entrou desde dezembro)";
const ENTROU_DESDE = "2026-12-01";
const VALE_DO_MES = "2027-01";

/** `unidade` = linha de franchises (created_at) ou da visão da rede (age_days); `mes` = 'YYYY-MM' da verba. */
export function verbaMinima(unidade, mes, hoje = new Date()) {
  const porIdade = !unidade?.created_at && Number.isFinite(unidade?.age_days);
  if (!unidade?.created_at && !porIdade) return VERBA_MINIMA;
  const dia = dataCivilBRT(porIdade ? hoje : new Date(unidade.created_at)); // data de Brasília, em partes
  if (porIdade) dia.setDate(dia.getDate() - unidade.age_days);
  const entrou = [dia.getFullYear(), dia.getMonth() + 1, dia.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return entrou >= ENTROU_DESDE && String(mes || "") >= VALE_DO_MES ? VERBA_MINIMA_NOVA : VERBA_MINIMA;
}
// Chave Pix da Maxi Massas (verba do anúncio e pedidos à fábrica).
export const CNPJ_PIX_MAXI = "00.494.317/0001-21";

/**
 * O que gravar quando a franqueada corrige um registro de verba: só o que mudou. Recusado volta para a
 * conferência. Valor de registro em conferência ou recusado: gatilho guard_marketing_payment_approval,
 * supabase/2026-12-24-verba-corrigir-registro.sql (antes dele, mudar o valor dava "Sem permissão").
 */
export function edicaoDaVerba(pagamento, { valor, comprovante = null } = {}) {
  const muda = {};
  if (Number(pagamento?.amount) !== Number(valor)) muda.amount = Number(valor);
  if (comprovante) muda.proof_url = comprovante;
  if (pagamento?.status === "rejected") {
    muda.status = "pending";
    muda.rejection_reason = null;
  }
  return muda;
}

function ddmm(dateOnly) {
  const d = parseDateOnly(dateOnly);
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * @returns {null | {dias: number, vencimento: string, texto: string}}
 */
export function faixaMensalidade(sub, { hoje = new Date() } = {}) {
  const c = classifySubscription(sub, { hoje });
  if (c.situacao !== SITUACAO.PENDENTE || !c.vencimento) return null;
  const venc = parseDateOnly(c.vencimento);
  if (!venc || Number.isNaN(venc.getTime())) return null;
  const alvo = new Date(venc.getFullYear(), venc.getMonth(), venc.getDate());
  const dias = Math.round((alvo - dataCivilBRT(hoje)) / 86400000);
  if (dias < 0 || dias > FAIXA_DIAS_ANTES) return null;
  const quando = dias === 0 ? `vence hoje (${ddmm(c.vencimento)})` : `vence dia ${ddmm(c.vencimento)}`;
  return { dias, vencimento: c.vencimento, texto: `A mensalidade da Equipe Digital Maxi ${quando}.` };
}

/**
 * "O que sua Equipe Digital fez no mês" — só números reais da unidade; linha sem número
 * não aparece (nada de "0 vendas pelo anúncio" soando como cobrança).
 * @param {{atribuicao?: object|null, funil?: object|null}} dados
 *   atribuicao = linha de get_marketing_attribution (mês, unidade)
 *   funil      = linha de get_franchise_funnel_stats (mês, unidade)
 * @returns {Array<{chave: string, icone: string, texto: string, rotulo: string, numero: string, detalhe: string}>}
 *   texto = frase do PDF; rotulo/numero/detalhe = o quadro da tela.
 */
export function resumoEquipeDigital({ atribuicao = null, funil = null } = {}) {
  const linhas = [];
  const n = (v) => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  };

  if (atribuicao && n(atribuicao.verba_bruta) > 0) {
    const verba = formatBRLInteger(n(atribuicao.verba_bruta));
    linhas.push({ chave: "anuncio", icone: "campaign", texto: `Anúncio no ar com ${verba} de verba`, rotulo: "Verba do anúncio", numero: verba, detalhe: "o que você pagou" });
  }
  if (atribuicao && n(atribuicao.vendas_anuncio) > 0) {
    const v = n(atribuicao.vendas_anuncio);
    linhas.push({
      chave: "vendas_anuncio",
      icone: "point_of_sale",
      texto: `${v} ${v === 1 ? "venda" : "vendas"} de quem chegou pelo anúncio (${formatBRL(n(atribuicao.receita_anuncio))})`,
      rotulo: "Vendas do anúncio",
      numero: String(v),
      detalhe: `${formatBRL(n(atribuicao.receita_anuncio))} no total`,
    });
  }
  if (atribuicao && n(atribuicao.clientes_novos_anuncio) > 0) {
    const c = n(atribuicao.clientes_novos_anuncio);
    linhas.push({ chave: "clientes_novos", icone: "people", texto: `${c} ${c === 1 ? "cliente novo veio" : "clientes novos vieram"} do anúncio`, rotulo: "Clientes novos", numero: String(c), detalhe: `${c === 1 ? "veio" : "vieram"} do anúncio` });
  }
  if (funil && funil.has_bot_data === true && n(funil.reached) > 0) {
    const r = n(funil.reached);
    const conv = n(funil.converted);
    const compraram = conv > 0 ? `; ${conv} ${conv === 1 ? "comprou" : "compraram"}` : "";
    linhas.push({
      chave: "robo",
      icone: "smart_toy",
      texto: `O robô atendeu ${r} ${r === 1 ? "pessoa" : "pessoas"}${compraram}`,
      rotulo: "Atendidos pelo robô",
      numero: r.toLocaleString("pt-BR"),
      detalhe: conv > 0 ? `${conv.toLocaleString("pt-BR")} ${conv === 1 ? "comprou" : "compraram"}` : r === 1 ? "pessoa" : "pessoas",
    });
  }
  return linhas;
}

/** Primeiro e último dia do mês de `hoje` (em Brasília) no formato yyyy-MM-dd, e a chave yyyy-MM. */
export function mesAtualBRT({ hoje = new Date() } = {}) {
  return mesBRT({ hoje });
}

/**
 * Mês de Brasília deslocado de `deslocamento` meses (0 = atual, -1 = anterior...). O atual vai
 * até hoje; mês passado vai até o último dia (pergunta da Vila Formosa, 01/10/2026: "e setembro?").
 */
export function mesBRT({ hoje = new Date(), deslocamento = 0 } = {}) {
  const d = dataCivilBRT(hoje);
  const alvo = new Date(d.getFullYear(), d.getMonth() + deslocamento, 1);
  const y = alvo.getFullYear();
  const mm = String(alvo.getMonth() + 1).padStart(2, "0");
  const ultimo = deslocamento >= 0 ? d.getDate() : new Date(y, alvo.getMonth() + 1, 0).getDate();
  return { chave: `${y}-${mm}`, inicio: `${y}-${mm}-01`, ate: `${y}-${mm}-${String(ultimo).padStart(2, "0")}` };
}
