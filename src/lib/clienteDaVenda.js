// Ao EDITAR uma venda, digitar só um nome no campo Cliente é corrigir o nome de quem já está na venda, não trocar
// de cliente: a venda do robô nasce com o WhatsApp de quem pediu, quase sempre sem nome, e a unidade completa o nome.
// Antes, esse nome criava um contato NOVO sem telefone e a venda perdia o WhatsApp (38 vendas de 16/11 a 23/12/2026;
// em todas as conferidas era a mesma pessoa): o cliente ficava sem histórico e a venda saía do funil do cardápio.

import { casaPessoa, semAcento } from "./busca.js";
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

/**
 * Busca do cliente na Nova venda, na lista da unidade que a tela já tem: sem acento, palavras em qualquer ordem,
 * pedaço do telefone. Antes ia ao banco com a frase exata, só 8 e os cadastros mais novos na frente: "joao silva"
 * não achava "João da Silva" e virava cadastro repetido.
 * Ordem: nome que COMEÇA com o que foi digitado, depois quem já comprou (a compra mais recente primeiro).
 */
export function buscarClientes(contatos, termo, limite = 20) {
  const digitado = String(termo || "").trim();
  if (!digitado) return [];
  const t = /\p{L}/u.test(digitado) ? digitado : digitado.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "") || digitado;
  const comeco = semAcento(t);
  const comeca = (c) => (semAcento(c.nome).startsWith(comeco) ? 1 : 0);
  const compra = (c) => (Number(c.purchase_count) > 0 ? c.last_purchase_at || "0" : "");
  return (contatos || [])
    .filter((c) => casaPessoa(c, t))
    .map((c) => ({ c, inicio: comeca(c), ultima: compra(c) }))
    .sort((a, b) => b.inicio - a.inicio || b.ultima.localeCompare(a.ultima) || semAcento(a.c.nome).localeCompare(semAcento(b.c.nome)))
    .slice(0, limite)
    .map((x) => x.c);
}
