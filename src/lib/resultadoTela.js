// Regras de EXIBIÇÃO da tela nova do Resultado (S17, chave ui_v2), fora do JSX para testar.
import { formatBRL } from "./formatters.js";

/**
 * Linha de comparação do Sobrou (P3 S17, item 2; encurtada em 24/12/2026). O número grande é o TOTAL
 * do mês (contrato: venda com data futura dentro do mês conta). A comparação do mês em andamento corta
 * no dia de hoje, então ela diz a BASE: "15% a menos que novembro até o dia 24 (R$ 4.306,00)".
 * O valor de agora só aparece quando é diferente do número grande (`sobrou`), para ninguém achar que a
 * porcentagem é sobre o total. Mês fechado: mês inteiro contra mês inteiro.
 */
export function textoComparacaoSobrou(c, diaCorte, sobrou = c?.agora) {
  if (!c) return null;
  const ate = c.mesmoTrecho ? ` até o dia ${diaCorte}` : "";
  const outroValor = Math.abs((sobrou ?? c.agora) - c.agora) >= 0.005;
  const base = outroValor ? `${formatBRL(c.agora)} contra ${formatBRL(c.antes)}` : formatBRL(c.antes);
  if (Math.abs(c.diff) < 0.005) return `Igual a ${c.mesAnterior}${ate}${outroValor ? ` (${formatBRL(c.antes)})` : ""}`;
  // Sobrou antes e faltou agora: porcentagem passaria de 100% ("150% a menos") e não diz nada.
  if (c.agora < 0 && c.antes > 0) {
    return `Em ${c.mesAnterior}${c.mesmoTrecho ? `, até o dia ${diaCorte},` : ""} tinham sobrado ${formatBRL(c.antes)}${outroValor ? ` (agora faltam ${formatBRL(-c.agora)})` : ""}`;
  }
  const lado = c.diff > 0 ? "a mais" : "a menos";
  // Sem porcentagem quando o mês anterior não sobrou nada (a conta não faz sentido), quando ela arredonda
  // para zero e quando passa de 200% (mês anterior quase zerado): aí a diferença em reais diz mais.
  if (!c.pct || Math.abs(c.pct) > 200) return `${formatBRL(Math.abs(c.diff))} ${lado} que ${c.mesAnterior}${ate} (${base})`;
  return `${Math.abs(c.pct)}% ${lado} que ${c.mesAnterior}${ate} (${base})`;
}

/**
 * Blocos da tela, na ordem (P3 S17, item 4). Mês sem venda nem gasto troca SÓ os blocos do mês
 * (De onde veio, Para onde foi, Mais vendidos) pelo aviso "vazio"; Estoque, O que mudou,
 * Quanto sobrou por mês e Gastos do mês continuam (cada um tem o seu próprio vazio). Os arquivos (relatório,
 * planilhas) saem do botão Baixar, no alto da tela (24/12/2026).
 */
export function blocosDoResultado({ hasData }) {
  return [
    "topo",
    "avisoFabrica",
    hasData ? "doMes" : "vazio",
    "oQueMudou",
    "estoque",
    "porMes",
    "gastos",
    "historico",
  ];
}

/**
 * A conta em uma frase, para quem não é de gestão (08/12/2026, Nelson: "fácil para quem não
 * entende de gestão"). "De cada R$ 100 que entraram, sobraram R$ 18." Sem "margem" (palavra da
 * casa é markup, e aqui nem é isso). Entrou zero: sem frase.
 */
export function fraseDeCada100({ entrou, sobrou }) {
  if (!(entrou > 0)) return null;
  if (sobrou < -0.005) return `Saiu mais do que entrou: faltaram ${formatBRL(-sobrou)}.`;
  const cada = Math.round((sobrou / entrou) * 100);
  if (cada <= 0) return "Tudo o que entrou saiu de novo: não sobrou nada.";
  return `De cada R$ 100 que entraram, sobraram R$ ${cada}.`;
}

/** Chave do grupo de um gasto no "Saiu", igual à de `resumirLinhas` (monthlyReport). */
export function chaveDoGrupoDeGasto(e) {
  return e?.source === "purchase_order" ? "__fabrica__" : e?.category || "outros";
}
