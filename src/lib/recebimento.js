// Contrato do recebimento da venda (S6.2, 28/09/2026).
//
// - Venda NOVA com a chave ui_v2 ligada nasce RECEBIDA, a não ser que a franqueada marque
//   "Ainda vou receber". Com a chave desligada, nada muda: nasce "a receber" e ela toca
//   "Recebido" na lista (como sempre foi).
// - Gravação: o formulário manda payment_confirmed no p_sale_data e a RPC save_sale_with_items
//   grava no INSERT (mesma transação; a nova tentativa pelo client_id não mexe no recebimento).
// - Editar uma venda NUNCA mexe no recebimento (é o botão da lista que muda).
// - "Recebido em" = `confirmed_at`, gravado pelo relógio do SERVIDOR
//   (trigger trg_sales_confirmed_at_servidor); o que o aparelho manda é só compatibilidade.
// - O evento do anúncio (CAPI) sai quando a venda vira recebida, uma vez só por venda
//   (o workflow pula se capi_sent=true).

/**
 * @param {{ uiV2: boolean, isEditing: boolean, aindaVouReceber: boolean }} p
 * @returns {boolean} true = mandar payment_confirmed:true para a RPC
 */
export function nasceRecebida({ uiV2, isEditing, aindaVouReceber }) {
  if (!uiV2 || isEditing) return false;
  return !aindaVouReceber;
}

// Reserva do robô paga na entrega/retirada (observação "RESERVA sem pagamento — pagar Cartão na
// entrega"). "Pix no dia, até a saída da entrega" NÃO entra: esse o cliente pode pagar antes
// e a entrega segue no dia marcado.
const PAGA_NA_ENTREGA = /^\s*RESERVA sem pagamento\b.*\bna (entrega|retirada)\b/i;

export function hojeBRT(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

/**
 * Patch que marca/desmarca o recebimento. `confirmed_at` vai só por compatibilidade
 * (sem o trigger no banco); com o trigger, vale a hora do servidor.
 *
 * Mogi 16/12/2026: reserva paga na entrega com data futura e "Recebi" hoje = entregou hoje
 * (adiantou a entrega). A data da venda vem para hoje, senão a venda some das de hoje.
 * Venda paga adiantado (Pix antes) segura a data da entrega.
 * `dataOriginal` (no desfazer) devolve a data que a venda tinha antes do "Recebi".
 */
export function patchRecebimento(recebida, agora = new Date(), sale = null, dataOriginal = null) {
  const patch = {
    payment_confirmed: !!recebida,
    confirmed_at: recebida ? agora.toISOString() : null,
  };
  const hoje = hojeBRT(agora);
  if (recebida && sale?.sale_date && sale.sale_date > hoje && PAGA_NA_ENTREGA.test(sale.observacoes || "")) {
    patch.sale_date = hoje;
  } else if (!recebida && dataOriginal) {
    patch.sale_date = dataOriginal;
  }
  return patch;
}
