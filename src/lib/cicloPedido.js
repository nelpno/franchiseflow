// Ciclo semanal do pedido à fábrica (regra da Maxi, CLAUDE.md raiz "Ciclo semanal de pedido"):
// os pedidos da semana fecham no DOMINGO às 21h (horário de Brasília) e chegam em ATÉ 10 DIAS depois
// do fechamento. É a promessa (Nelson, 29/11/2026: "não pode errar"); a mediana medida foi de 4,7 dias
// em 136 pedidos de out-nov/2026, mas a tela promete o prazo que vale para todas as unidades.
// Puro, sem React. Brasília não tem horário de verão desde 2019: UTC-3 fixo.

export const ENTREGA_TEXTO = "em até 10 dias depois do fechamento";

// Tamanho da rede nos textos de boas-vindas (Nelson, 29/11/2026: "70 unidades", fixo; 73 cadastradas,
// 69 vendendo pelo app). Mudou? Troque aqui e no e-mail (supabase/email-templates/convite.html).
export const UNIDADES_NA_REDE = 70;
const OFFSET_BRT_MS = 3 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

// Próximo fechamento (instante real) a partir de `agora`. Domingo depois das 21h = o domingo seguinte.
export function proximoCorte(agora = new Date()) {
  const brt = new Date(agora.getTime() - OFFSET_BRT_MS); // relógio de Brasília lido em UTC
  const diasAteDomingo = (7 - brt.getUTCDay()) % 7;
  const corte = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate() + diasAteDomingo, 21, 0, 0);
  let instante = corte + OFFSET_BRT_MS;
  if (instante <= agora.getTime()) instante += 7 * DIA_MS;
  return new Date(instante);
}

// Pedido ainda não entregue e sem previsão da fábrica: a promessa de sempre, sem data (no pico a rota muda).
// Passou o prazo máximo (fechamento + 10 dias), a frase some: repetir a promessa vencida seria mentira.
export const PRAZO_MAXIMO_DIAS = 10;
export function textoPrazoDoPedido(pedidoEm, agora = new Date()) {
  const feito = new Date(pedidoEm);
  if (!pedidoEm || Number.isNaN(feito.getTime())) return "";
  if (agora.getTime() > proximoCorte(feito).getTime() + PRAZO_MAXIMO_DIAS * DIA_MS) return "";
  return "Chega em até 10 dias depois do fechamento de domingo";
}

// "fecha hoje às 21h" | "fecha amanhã (domingo) às 21h" | "fecha domingo às 21h, daqui a 4 dias"
export function textoCorte(agora = new Date()) {
  const corte = proximoCorte(agora);
  const hojeBrt = Math.floor((agora.getTime() - OFFSET_BRT_MS) / DIA_MS);
  const corteBrt = Math.floor((corte.getTime() - OFFSET_BRT_MS) / DIA_MS);
  const dias = corteBrt - hojeBrt;
  if (dias === 0) return "fecha hoje às 21h";
  if (dias === 1) return "fecha amanhã (domingo) às 21h";
  return `fecha domingo às 21h, daqui a ${dias} dias`;
}
