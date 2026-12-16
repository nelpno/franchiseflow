// Aba "Resumo" do Excel do Resultado (16/12/2026, auditoria dos relatórios B6). O quadro "Planilha das
// vendas" da Gestão baixava só a lista de vendas; quem esperava a conta da tela (Entrou − Saiu = Sobrou)
// não achava. Agora o Excel dali sai com 3 abas: Resumo, Vendas e Despesas.
// Mesmos números da tela e do relatório do mês (resumirLinhas, em monthlyReport.js), no desenho do PDF:
// de onde veio o dinheiro, para onde foi, quanto sobrou. Total em MAIÚSCULA no lugar do negrito (o xlsx
// gratuito não grava estilo de célula) e os itens com recuo.
import { linhasDeOndeVeio } from "./monthlyReport.js";
import { formatExportDate, formatExportMoney } from "./salesExport.js";

const formatText = (v) => (v == null ? "" : String(v));
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const RECUO = "   ";

export const RESUMO_EXPORT_COLUMNS = [
  { key: "conta", header: "Conta", type: "text", format: formatText },
  { key: "valor", header: "Valor (R$)", type: "brl", format: formatExportMoney },
  { key: "detalhe", header: "Detalhe", type: "text", format: formatText },
];

function detalheDoGasto(g) {
  if (g.chave === "__taxas__") return "só a que a unidade pagou";
  if (g.chave === "__fabrica__" && g.pedidos > 0) return quantos(g.pedidos, "pedido", "pedidos");
  return g.n > 0 ? quantos(g.n, "lançamento", "lançamentos") : "";
}

/**
 * Linhas da aba Resumo.
 * @param r resumo de `resumirLinhas`/`resumirMes` (o `mes` do modelo da tela, no mês ou no período)
 * @param opcoes `hoje`: data do "Gerado em" (teste)
 */
export function buildResumoExportRows(r, { hoje = new Date() } = {}) {
  if (!r) return [];
  const linha = (conta, valor = null, detalhe = "") => ({ conta, valor: valor == null ? null : round2(valor), detalhe });
  const aReceber = r.aReceber || { n: 0, valor: 0 };
  const rows = [linha("DE ONDE VEIO O DINHEIRO")];
  for (const l of linhasDeOndeVeio(r)) {
    const detalhe = l.chave === "vendas" ? quantos(l.n, "venda", "vendas") : l.chave === "frete" ? quantos(l.n, "entrega", "entregas") : "";
    rows.push(linha(RECUO + l.rotulo, l.valor, detalhe));
  }
  rows.push(linha("ENTROU", r.faturamento));
  rows.push(linha(RECUO + "Já recebido", r.faturamento - aReceber.valor));
  if (aReceber.n > 0) {
    rows.push(linha(RECUO + "Ainda a receber", aReceber.valor, `${quantos(aReceber.n, "venda", "vendas")}, já conta no Entrou`));
  }
  rows.push(linha(""));
  rows.push(linha("PARA ONDE FOI"));
  for (const g of r.paraOndeFoi || []) rows.push(linha(RECUO + g.rotulo, g.valor, detalheDoGasto(g)));
  rows.push(linha("SAIU", r.saiu));
  rows.push(linha(""));
  // Como na tela: "Faltou" com o valor sem sinal quando saiu mais do que entrou.
  rows.push(linha(r.lucroCaixa >= 0 ? "SOBROU" : "FALTOU", Math.abs(r.lucroCaixa), "Entrou − Saiu"));
  if (r.estoqueInicial > 0) rows.push(linha("Estoque inicial", r.estoqueInicial, "pedido de abertura, fora da conta"));
  rows.push({ __resumo: true, __nota: `As mesmas contas da tela Resultado. Gerado em ${formatExportDate(hoje)}.` });
  return rows;
}
