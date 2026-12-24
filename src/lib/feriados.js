/**
 * Feriado nacional e a pergunta "sua unidade vai atender?" da Início (24/12/2026). Funções puras, testadas em
 * feriados.test.mjs. Por que existe: em 23/12/2026, 32 unidades não tinham dito se abriam no Natal e em 24 delas o
 * cardápio aceitava pedido para o dia 25 como num dia comum. A resposta vira `horario_especial` (robô e cardápio leem).
 */
import { hojeBRT, normalizarHorarioEspecial } from "./horarioEspecial.js";

export const DIAS_ANTES = 7;
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const iso = (a, m, d) => new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10);
const diaDaSemana = (data) => DIAS[new Date(`${data}T12:00:00Z`).getUTCDay()];
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/** Domingo de Páscoa (calendário gregoriano), [mês, dia]. */
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}

/** Feriados nacionais por lei (sem ponto facultativo: Carnaval e Corpus Christi ficam fora). */
export function feriadosNacionais(ano) {
  const [mp, dp] = pascoa(ano);
  return [
    { data: iso(ano, 1, 1), nome: "Ano-Novo" },
    { data: iso(ano, mp, dp - 2), nome: "Sexta-feira Santa" },
    { data: iso(ano, 4, 21), nome: "Tiradentes" },
    { data: iso(ano, 5, 1), nome: "Dia do Trabalho" },
    { data: iso(ano, 9, 7), nome: "Independência" },
    { data: iso(ano, 10, 12), nome: "Nossa Senhora Aparecida" },
    { data: iso(ano, 11, 2), nome: "Finados" },
    { data: iso(ano, 11, 15), nome: "Proclamação da República" },
    { data: iso(ano, 11, 20), nome: "Consciência Negra" },
    { data: iso(ano, 12, 25), nome: "Natal" },
  ];
}

/**
 * Próximos feriados que ainda não estão na lista de horário especial (atalhos do Meu robô): até `quantos`, em `ate` dias.
 * @returns {{data: string, nome: string}[]}
 */
export function proximosFeriadosLivres(lista, { hoje = hojeBRT(), ate = 60, quantos = 3 } = {}) {
  const ano = Number(hoje.slice(0, 4));
  const marcado = (data) => (Array.isArray(lista) ? lista : []).some((x) => x?.de && x.de <= data && (x.ate || x.de) >= data);
  return [...feriadosNacionais(ano), ...feriadosNacionais(ano + 1)]
    .filter((f) => { const d = diasEntre(hoje, f.data); return d >= 0 && d <= ate && !marcado(f.data); })
    .slice(0, quantos);
}

/** Dias da semana em que a unidade atende (horário, entrega ou retirada); vazio = não dá para saber. */
function diasDeAtendimento(config) {
  const achados = new Set();
  const olhar = (v) => String(v || "").toLowerCase().split(/[^a-z]+/).forEach((x) => { if (DIAS.includes(x)) achados.add(x); });
  olhar(config?.working_days);
  olhar(config?.opening_hours);
  for (const lista of [config?.delivery_schedule, config?.pickup_schedule]) {
    if (Array.isArray(lista)) lista.forEach((r) => (Array.isArray(r?.days) ? r.days : []).forEach(olhar));
  }
  return achados;
}

/**
 * O próximo feriado (até DIAS_ANTES dias, hoje incluso) em que a unidade normalmente abre e ainda não disse nada.
 * `respondidos` = datas em que ela já tocou em "Abro normal" neste aparelho.
 * @returns {{data: string, nome: string, dias: number}|null}
 */
export function feriadoAPerguntar(config, { hoje = hojeBRT(), respondidos = [] } = {}) {
  if (!config) return null;
  const ano = Number(hoje.slice(0, 4));
  const abre = diasDeAtendimento(config);
  const especiais = Array.isArray(config.horario_especial) ? config.horario_especial : [];
  for (const f of [...feriadosNacionais(ano), ...feriadosNacionais(ano + 1)]) {
    const dias = diasEntre(hoje, f.data);
    if (dias < 0 || dias > DIAS_ANTES) continue;
    if (abre.size > 0 && !abre.has(diaDaSemana(f.data))) continue;
    if (especiais.some((x) => x?.de && x.de <= f.data && (x.ate || x.de) >= f.data)) continue;
    if (respondidos.includes(f.data)) continue;
    return { ...f, dias };
  }
  return null;
}

/** "Vou fechar": a lista como vai ao banco. Se a data já tem horário especial, a lista volta igual (vale o que ela fez). */
export function comFeriadoFechado(lista, data, { hoje = hojeBRT(), hasDelivery = true, hasPickup = true } = {}) {
  const atual = Array.isArray(lista) ? lista : [];
  if (atual.some((x) => x?.de && x.de <= data && (x.ate || x.de) >= data)) return atual;
  return normalizarHorarioEspecial([...atual, { de: data, ate: data, tipo: "fechado", vale: "ambos", motivo: "Feriado" }], hoje, { hasDelivery, hasPickup });
}

/** Desfazer: tira só o "fechado, Feriado" daquele dia. */
export function semFeriadoFechado(lista, data) {
  return (Array.isArray(lista) ? lista : []).filter((x) => !(x?.de === data && (x.ate || x.de) === data && x.tipo === "fechado" && x.motivo === "Feriado"));
}
