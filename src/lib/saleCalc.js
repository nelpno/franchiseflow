/**
 * A conta da venda manual — subtotal, desconto, taxa de cartão e valor líquido.
 *
 * Por que existe: essas quatro contas viviam soltas dentro do JSX do SaleForm, em quatro
 * useMemo, e a regra de "quais métodos têm taxa" estava copiada em QUATRO lugares do mesmo
 * arquivo (o cálculo, dois campos do payload e a linha do resumo). Nenhuma tinha teste, e é
 * a conta que grava `sales.value`, `net_value`, `card_fee_amount` e `discount_amount` —
 * o que o DRE do franqueado lê depois.
 *
 * Regras que estão aqui porque foram decididas e podem ser esquecidas:
 *  - a base da taxa de cartão é (subtotal − desconto + frete), a MESMA nos dois modos
 *    (repassada e absorvida) e a mesma que o bot V4 e o Pedido_Checkout1 usam;
 *  - desconto nunca passa do subtotal, seja em reais ou em porcentagem;
 *  - taxa REPASSADA soma no líquido (o cliente paga), taxa ABSORVIDA subtrai;
 *  - frete só entra quando a entrega é delivery — em retirada ele é zero, mesmo que o
 *    campo tenha valor digitado.
 *
 * Testes: node src/lib/saleCalc.test.mjs
 */

/**
 * Métodos que cobram taxa quando a franquia NÃO tem a tabela `payment_fees` configurada.
 * Com a tabela, quem manda é o percentual dela (cardFeePercent > 0), não esta lista.
 * `card_machine` saiu da UI e por isso não está aqui.
 */
export const FEEABLE_METHODS = ["credit", "debit", "nfc", "payment_link", "meal_voucher", "food_voucher"];

/** A venda cobra taxa de cartão? Com tabela de taxas, o percentual decide; sem ela, o método. */
export function chargesCardFee({ paymentMethod, cardFeePercent, hasPaymentFeesConfig }) {
  if (hasPaymentFeesConfig) return Number(cardFeePercent) > 0;
  return FEEABLE_METHODS.includes(paymentMethod);
}

/** Soma dos itens. Quantidade ou preço inválido conta como zero, nunca como NaN. */
export function calcSubtotal(items = []) {
  return items.reduce(
    (soma, it) => soma + (Number(it?.quantity) || 0) * (Number(it?.unit_price) || 0),
    0
  );
}

/** Frete só existe em delivery. */
export function calcDeliveryFee({ deliveryMethod, deliveryFee }) {
  return deliveryMethod === "delivery" ? Number(deliveryFee) || 0 : 0;
}

/** Desconto em reais ou em %, sempre limitado ao subtotal. */
export function calcDiscountAmount({ discountInput, discountType, subtotal }) {
  const entrada = Number(discountInput) || 0;
  if (entrada <= 0 || subtotal <= 0) return 0;
  if (discountType === "percent") return Math.min(subtotal * (entrada / 100), subtotal);
  return Math.min(entrada, subtotal);
}

/** Taxa de cartão sobre (subtotal − desconto + frete). */
export function calcCardFeeAmount({
  subtotal,
  discountAmount,
  deliveryFee,
  paymentMethod,
  cardFeePercent,
  hasPaymentFeesConfig,
}) {
  if (!chargesCardFee({ paymentMethod, cardFeePercent, hasPaymentFeesConfig })) return 0;
  const percentual = Number(cardFeePercent) || 0;
  if (percentual <= 0) return 0;
  const base = subtotal - discountAmount + deliveryFee;
  return base * (percentual / 100);
}

/** Repassada soma; absorvida subtrai. */
export function calcNetValue({
  subtotal,
  discountAmount,
  cardFeeAmount,
  deliveryFee,
  feePassedToCustomer,
}) {
  const semTaxa = subtotal - discountAmount + deliveryFee;
  return feePassedToCustomer ? semTaxa + cardFeeAmount : semTaxa - cardFeeAmount;
}

/**
 * Entrada única: recebe o estado do formulário e devolve a conta inteira.
 * `cobraTaxa` sai junto porque o payload e o resumo da tela precisam da MESMA decisão —
 * era essa duplicação que fazia a regra divergir entre o que aparece e o que é gravado.
 */
export function calcSale({
  items = [],
  discountInput = 0,
  discountType = "fixed",
  deliveryMethod = "pickup",
  deliveryFee = 0,
  paymentMethod = "pix",
  cardFeePercent = 0,
  hasPaymentFeesConfig = false,
  feePassedToCustomer = false,
  // Crédito do cliente (23/11/2026) que a venda PODE usar (0 = não usar). Entra no desconto, depois do desconto
  // digitado, com teto no subtotal (nunca paga frete). `creditoUsado` diz quanto do discountAmount é crédito.
  creditoDisponivel = 0,
  // Pagamento dividido (09/12/2026): { metodo, valorPrimeira, cardFeePercent } ou null. valorPrimeira = quanto
  // foi na 1ª forma (paymentMethod); o resto da base vai na 2ª (metodo). Cada parte paga a taxa DELA.
  divisao = null,
} = {}) {
  const subtotal = calcSubtotal(items);
  const frete = calcDeliveryFee({ deliveryMethod, deliveryFee });
  const descontoManual = calcDiscountAmount({ discountInput, discountType, subtotal });
  const creditoUsado = Math.max(
    0,
    Math.min(Math.round((Number(creditoDisponivel) || 0) * 100) / 100, Math.round((subtotal - descontoManual) * 100) / 100)
  );
  const discountAmount = creditoUsado > 0 ? Math.round((descontoManual + creditoUsado) * 100) / 100 : descontoManual;
  const cobraTaxa = chargesCardFee({ paymentMethod, cardFeePercent, hasPaymentFeesConfig });
  const pagamento = calcDivisao({ subtotal, discountAmount, deliveryFee: frete, divisao });
  const cardFee1 = calcCardFeeAmount({
    subtotal: pagamento.parte1,
    discountAmount: 0,
    deliveryFee: 0,
    paymentMethod,
    cardFeePercent,
    hasPaymentFeesConfig,
  });
  const cobraTaxa2 = pagamento.dividido
    ? chargesCardFee({ paymentMethod: divisao.metodo, cardFeePercent: divisao.cardFeePercent, hasPaymentFeesConfig })
    : false;
  const cardFee2 = pagamento.dividido
    ? calcCardFeeAmount({
        subtotal: pagamento.parte2,
        discountAmount: 0,
        deliveryFee: 0,
        paymentMethod: divisao.metodo,
        cardFeePercent: divisao.cardFeePercent,
        hasPaymentFeesConfig,
      })
    : 0;
  const cardFeeAmount = cardFee1 + cardFee2;
  const netValue = calcNetValue({
    subtotal,
    discountAmount,
    cardFeeAmount,
    deliveryFee: frete,
    feePassedToCustomer,
  });
  return {
    subtotal, effectiveDeliveryFee: frete, discountAmount, descontoManual, creditoUsado, cardFeeAmount, netValue, cobraTaxa,
    // pagamento dividido: parte1/parte2 sem taxa; cardFee1/cardFee2 = taxa de cada parte; divisaoErro = texto p/ a tela
    ...pagamento, cardFee1, cardFee2, cobraTaxa2,
  };
}

/**
 * Divide a base (subtotal − desconto + frete) em 2 partes. Sem divisão, tudo na 1ª.
 * valorPrimeira vazio, zero ou maior/igual à base = divisão inválida: `divisaoErro` diz o porquê
 * e a venda não grava (a tela mostra o texto embaixo do campo).
 */
export function calcDivisao({ subtotal, discountAmount, deliveryFee, divisao }) {
  const base = Math.round((subtotal - discountAmount + deliveryFee) * 100) / 100;
  if (!divisao || !divisao.metodo) return { dividido: false, parte1: base, parte2: 0, divisaoErro: null };
  const primeira = Math.round((Number(divisao.valorPrimeira) || 0) * 100) / 100;
  let divisaoErro = null;
  if (primeira <= 0) divisaoErro = "Digite quanto foi na 1ª forma.";
  else if (primeira >= base) divisaoErro = "Tem que ser menos que o total da venda.";
  if (divisaoErro) return { dividido: true, parte1: base, parte2: 0, divisaoErro };
  return { dividido: true, parte1: primeira, parte2: Math.round((base - primeira) * 100) / 100, divisaoErro: null };
}

/**
 * Taxa do crédito por bandeira (Suzano, 10/12/2026: a maquininha cobra diferente no Elo e ela
 * corrigia o % à mão em toda venda). Mora em `franchise_configurations.card_brand_fees`, FORA do
 * `payment_fees`: o prompt do robô V5 imprime o `payment_fees` inteiro, e a bandeira só se sabe
 * na hora de passar o cartão. Só o caixa usa; o robô segue com a taxa geral do crédito.
 */
export const BANDEIRAS_CREDITO = [
  { chave: "visa", label: "Visa" },
  { chave: "master", label: "Master" },
  { chave: "elo", label: "Elo" },
  { chave: "amex", label: "Amex" },
];

/** Bandeiras com taxa preenchida (> 0), na ordem de BANDEIRAS_CREDITO. Vazio = a unidade não usa. */
export function taxasPorBandeira(cardBrandFees) {
  let fees = cardBrandFees;
  if (typeof fees === "string") { try { fees = JSON.parse(fees); } catch { fees = null; } }
  if (!fees || typeof fees !== "object") return [];
  return BANDEIRAS_CREDITO
    .map((b) => ({ ...b, pct: Number(fees[b.chave]) }))
    .filter((b) => Number.isFinite(b.pct) && b.pct > 0);
}
