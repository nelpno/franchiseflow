// Os números de hoje da unidade, na mesma régua de Unidades (unidadeDisplay) e do Hoje. Painel do Mural
// e Ficha usam a mesma lista. `row` = linha da overview ou linhaDaFicha(get_unit_360).
import { dataCurta, nomeMes } from "@/lib/adminFormat";
import { formatPct } from "@/lib/formatters";
import { ehNova, linhaDaFicha, mensalidadeVencida } from "@/lib/networkOverview";
import { faturamentoInfo, pedidoLabel, roboLabel, semVendaLabel, verbaInfo } from "@/components/unidades/unidadeDisplay";

const VERBA_TOM = { nao_pagou: "text-err", sem_campanha: "text-warn-ink", paga: "text-ok-ink" };

export function numerosDaUnidade(row) {
  if (!row) return [];
  const fat = faturamentoInfo(row);
  const venda = semVendaLabel(row);
  const robo = roboLabel(row);
  const pedido = pedidoLabel(row);
  const verba = verbaInfo(row);
  const mes = nomeMes(row.marketing_month, { maiuscula: true });
  const dias = row.days_since_last_sale;
  return [
    { rotulo: mes ? `${mes} até hoje` : "Mês até hoje", valor: fat.valor, detalhe: fat.deltaLabel, tomDetalhe: fat.tone, dica: "Comparado com o mesmo trecho do mês passado" },
    {
      rotulo: "Última venda",
      valor: dias == null ? venda.texto : Number(dias) === 0 ? "hoje" : `há ${venda.texto}`,
      tom: venda.destaque ? "text-err" : "",
    },
    { rotulo: "Robô", valor: robo.texto, tom: robo.destaque ? "text-err" : "" },
    { rotulo: "Pedido à fábrica", valor: pedido.texto === "nunca" && ehNova(row) ? "ainda não fez" : pedido.texto, detalhe: pedido.extra, tomDetalhe: "text-brand-dark" },
    { rotulo: mes ? `Verba de ${mes.toLowerCase()}` : "Verba", valor: verba.texto, detalhe: verba.secundario, tom: VERBA_TOM[verba.status] || "" },
  ];
}

// Só na Ficha (get_unit_360 traz a cobrança e a recompra).
export function numerosDaFicha(unit) {
  const row = linhaDaFicha(unit);
  const sub = unit.subscription;
  const cancelada = sub?.payment_status === "CANCELLED" || sub?.subscription_status === "CANCELLED";
  const vencida = !cancelada && mensalidadeVencida(row);
  const semCobranca = !sub || (!sub.payment_status && !sub.due_date);
  const c = unit.customers || {};
  const da = unit.daily_actions || {};
  const bot = unit.bot || {};
  // Robô que já conversa ganha a comparação com a rede; parado ou sem conversa, o aviso basta.
  const comRede = (i) => (i.rotulo === "Robô" && !i.tom && bot.network_median_people_7d != null && Number(bot.people_7d) > 0
    ? { ...i, detalhe: `metade da rede: ${bot.network_median_people_7d}` } : i);
  return [
    ...numerosDaUnidade(row).map(comRede),
    {
      rotulo: "Mensalidade",
      valor: cancelada ? "cancelada" : vencida ? `vencida${sub.due_date ? ` desde ${dataCurta(sub.due_date)}` : ""}` : semCobranca ? "sem cobrança" : "em dia",
      tom: vencida ? "text-err" : cancelada || semCobranca ? "text-ink-3" : "text-ok-ink",
    },
    {
      rotulo: "Clientes que voltam",
      valor: c.buyers ? formatPct(c.repeat_rate_pct ?? 0) : "sem compras ainda",
      detalhe: c.buyers && c.top_quartile_repeat_rate_pct != null ? `quem mais vende: ${formatPct(c.top_quartile_repeat_rate_pct)}` : null,
      dica: c.buyers ? `${c.repeat_buyers ?? 0} de ${c.buyers} clientes compraram 2 vezes ou mais` : undefined,
    },
    {
      rotulo: "Quem chamar hoje",
      valor: (da.sent_7d ?? 0) > 0 ? `${da.sent_7d} em 7 dias` : da.last_sent_date ? `usou em ${dataCurta(da.last_sent_date)}` : "nunca usou",
      dica: "Clientes antigos chamados pela lista do app",
    },
  ];
}
