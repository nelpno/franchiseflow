// Vitórias e direção com o dado da própria unidade (24/12/2026): melhor mês, melhor dia do mês, dia mais forte
// da semana. Só o que aconteceu de verdade, comparando a unidade com ela mesma; sem base, devolve null e a tela cala.
// Testes: node src/lib/vitorias.test.mjs
import { getSaleNetValue } from "./financialCalcs.js";

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SEMANAS_DIA_FORTE = 8;
const VENDAS_MIN_DIA_FORTE = 20;
const FOLGA_DIA_FORTE = 1.25; // o 1º dia precisa vender 25% mais que o 2º, senão é empate
const DIAS_MIN_MES = 5;

const paraDia = (str) => new Date(`${str}T12:00:00`);
const chave = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somaDias = (str, n) => { const d = paraDia(str); d.setDate(d.getDate() + n); return chave(d); };

/** O dia da semana que mais vende nas últimas 8 semanas fechadas: { dia: 0..6, nome } ou null. */
export function diaMaisForte(sales = [], hoje) {
  if (!hoje) return null;
  const de = somaDias(hoje, -7 * SEMANAS_DIA_FORTE);
  const total = Array(7).fill(0);
  let n = 0;
  for (const s of sales) {
    if (!s?.sale_date || s.sale_date < de || s.sale_date >= hoje) continue;
    total[paraDia(s.sale_date).getDay()] += getSaleNetValue(s);
    n++;
  }
  if (n < VENDAS_MIN_DIA_FORTE) return null;
  const [um, dois] = total.map((v, dia) => ({ v, dia })).sort((a, b) => b.v - a.v);
  return um.v > 0 && um.v >= dois.v * FOLGA_DIA_FORTE ? { dia: um.dia, nome: SEMANA[um.dia] } : null;
}

/** Aviso do dia forte, só quando ajuda: hoje ou amanhã. */
export function avisoDiaForte(sales, hoje) {
  const forte = diaMaisForte(sales, hoje);
  if (!forte) return null;
  const agora = paraDia(hoje).getDay();
  if (agora === forte.dia) return `Hoje é ${forte.nome}, o dia em que você mais vende.`;
  if ((agora + 1) % 7 === forte.dia) return `Amanhã é ${forte.nome}, o dia em que você mais vende. Confira o estoque hoje.`;
  return null;
}

/** `meses` = montarEvolucao (do mais antigo ao atual). Quantos meses o atual já passou, ou null. */
export function melhorMesDe(meses = []) {
  const atual = meses.find((m) => m.atual);
  const antes = meses.filter((m) => !m.atual && m.vendas > 0);
  if (!atual || antes.length < 3 || antes.some((m) => m.valor >= atual.valor)) return null;
  return antes.length + 1;
}

/**
 * O que dizer depois de registrar a venda. `brl` = formatador de reais.
 * "Melhor dia do mês" só na venda que faz o dia passar o recorde, para não repetir a cada venda.
 */
export function resumoDaVendaNova({ sales = [], nova, hoje, brl }) {
  if (!nova || nova.sale_date !== hoje) return null;
  const mes = hoje.slice(0, 7);
  const dias = new Map();
  let vendasHoje = 0;
  for (const s of sales) {
    if (!s?.sale_date?.startsWith(mes) || s.sale_date > hoje) continue;
    if (s.sale_date === hoje) vendasHoje++;
    dias.set(s.sale_date, (dias.get(s.sale_date) || 0) + getSaleNetValue(s));
  }
  const total = dias.get(hoje) || 0;
  dias.delete(hoje);
  const recorde = Math.max(0, ...dias.values());
  if (dias.size >= DIAS_MIN_MES && total > recorde && total - getSaleNetValue(nova) <= recorde) {
    return `É o seu melhor dia do mês até agora: ${brl(total)}.`;
  }
  return `Hoje: ${vendasHoje} ${vendasHoje === 1 ? "venda" : "vendas"}, ${brl(total)}.`;
}
