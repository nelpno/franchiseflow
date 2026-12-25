// Contas puras do resumo semanal do acompanhamento (get_cs_progresso), usadas por ResumoSemanaCS.
// Sem alias "@/": roda em `node src/lib/csProgresso.test.mjs`.

const DIA_MS = 86400000;

/** Hoje em São Paulo, 'YYYY-MM-DD'. */
export function hojeSP(agora = new Date()) {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

// Conta em UTC puro: a data já vem resolvida em São Paulo.
const somarDias = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);

/** Segunda até hoje e o MESMO trecho da semana anterior (semana parcial não compara com semana inteira). */
export function trechosDaSemana(agora = new Date()) {
  const fim = hojeSP(agora);
  const desdeSegunda = (new Date(`${fim}T00:00:00Z`).getUTCDay() + 6) % 7;
  const ini = somarDias(fim, -desdeSegunda);
  return { ini, fim, iniAnt: somarDias(ini, -7), fimAnt: somarDias(fim, -7) };
}

const num = (v) => Number(v) || 0;

export function numerosDaSemana(progresso) {
  const a = progresso?.atividade || {};
  const d = progresso?.desfechos || {};
  return {
    conversas: num(a.conversas),
    unidades: num(a.unidades_faladas),
    resolvidos: num(d.resolvido) + num(d.combinado_feito),
    vencidos: num(a.combinados_vencidos),
  };
}

const plural = (v, um, varios) => `${v} ${v === 1 ? um : varios}`;

export function linhaDaSemana(x) {
  return [
    plural(x.conversas, "conversa", "conversas"),
    plural(x.unidades, "unidade", "unidades"),
    plural(x.resolvidos, "resolvido", "resolvidos"),
    plural(x.vencidos, "vencido", "vencidos"),
  ].join(", ");
}

const TIPO_IMPACTO = { reuniao: "reunião", mensagem: "mensagem" };

/** Últimos 60 dias: menos que isso quase não há unidade com "depois" para medir. */
export function trechoDoImpacto(agora = new Date()) {
  const fim = hojeSP(agora);
  return { ini: somarDias(fim, -60), fim };
}

/** "Depois de mensagem, 9 de 23 unidades venderam mais que as não chamadas." Com menos de 5 casos, diz que é pouco. */
export function linhasDoImpacto(impacto) {
  return (impacto?.grupos || []).filter((g) => num(g.n) > 0).map((g) => ({
    tipo: g.tipo,
    texto: `Depois de ${TIPO_IMPACTO[g.tipo] || g.tipo}, ${num(g.acima_do_controle)} de ${num(g.n)} ${num(g.n) === 1 ? "unidade vendeu" : "unidades venderam"} mais que as não chamadas${num(g.n) < 5 ? " (poucos casos para concluir)" : ""}.`,
  }));
}

const DESFECHOS = [
  ["resolvido", "resolvido", "resolvidos"],
  ["combinado_feito", "combinado feito", "combinados feitos"],
  ["recusou", "recusou", "recusaram"],
  ["nao_responde", "não responde", "não respondem"],
  ["vai_para_nelson", "foi para o Nelson", "foram para o Nelson"],
  // fechado pelo sistema: nunca conta como resultado de quem acompanha
  ["resolveu_sozinho", "resolveu sozinho (sistema)", "resolveram sozinhos (sistema)"],
];

/** "1 resolvido · 10 resolveram sozinhos (sistema)"; sem nada = "nenhum". */
export function linhaDesfechos(desfechos) {
  const partes = DESFECHOS.filter(([k]) => num(desfechos?.[k]) > 0).map(([k, um, varios]) => plural(num(desfechos[k]), um, varios));
  return partes.length ? partes.join(" · ") : "nenhum";
}
