// Ao EDITAR uma venda, digitar só um nome no campo Cliente é corrigir o nome de quem já está na venda, não trocar
// de cliente: a venda do robô nasce com o WhatsApp de quem pediu, quase sempre sem nome, e a unidade completa o nome.
// Antes, esse nome criava um contato NOVO sem telefone e a venda perdia o WhatsApp (38 vendas de 16/11 a 23/12/2026;
// em todas as conferidas era a mesma pessoa): o cliente ficava sem histórico e a venda saía do funil do cardápio.

import { isValidPhone } from "./whatsappUtils.js";

/** Telefone digitado no campo Cliente (8 dígitos ou mais) procura outro contato; nome sozinho, não. */
const temTelefoneNoTexto = (texto) => String(texto || "").replace(/\D/g, "").length >= 8;

/**
 * O WhatsApp da venda manda sobre o nome digitado? Vale para a venda do robô e para a venda de cliente sem nome.
 * Venda lançada à mão com cliente nomeado fica de fora: ali um nome diferente pode mesmo ser outra pessoa.
 */
export function whatsappDaVendaManda(sale) {
  if (!sale?.contact_id) return false;
  return sale.source === "bot" || !String(sale.customer_name || "").trim();
}

/** Texto digitado, sem contato escolhido, que só troca o nome do cliente da venda (o contato continua o mesmo). */
export function soTrocaNomeDoCliente({ sale, contactId, texto }) {
  if (contactId || !whatsappDaVendaManda(sale)) return false;
  const nome = String(texto || "").trim();
  return nome.length >= 2 && !temTelefoneNoTexto(nome);
}

/** Contato SEM telefone escolhido na lista de uma venda dessas: aproveita só o nome dele. */
export function aproveitaSoONome({ sale, contato }) {
  return whatsappDaVendaManda(sale) && contato?.id !== sale.contact_id && !!contato?.nome && !isValidPhone(contato?.telefone || "");
}
