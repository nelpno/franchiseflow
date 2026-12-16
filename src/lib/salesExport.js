import { getSaleNetValue } from "./financialCalcs.js";
import { pagamentoDaVenda } from "./franchiseUtils.js";
import { sanitizeCSVCell } from "./csvSanitize.js";
import { linhasDesconto } from "./cupom.js";

const DELIVERY_LABEL = {
  delivery: "Entrega",
  retirada: "Retirada",
  pickup: "Retirada",
};

// As linhas do export guardam o valor CRU (número, data, fração do dia) e cada coluna diz
// o seu `type`: o Excel recebe célula de número/data de verdade (soma, filtra e ordena sem
// "converter texto em número") e o PDF usa o `format` da coluna. Antes tudo saía como
// texto "12,50" e "05/09/2026" (S6.3, 28/09/2026).

// sale_date é DATE puro: vira meia-noite LOCAL, nunca `new Date("2026-09-05")` (UTC, que
// no Brasil cai no dia anterior).
function parseDateOnlyLocal(value) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

// Hora em que a venda foi lançada (created_at é TIMESTAMPTZ em UTC), fixada em
// America/Sao_Paulo para não depender do fuso do aparelho. Devolve a fração do dia
// (o formato de hora do Excel): 14:30 = 0,604166…
function timeFractionBR(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  const min = Number(parts.find((p) => p.type === "minute")?.value);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return (h * 60 + min) / 1440;
}

/**
 * Data e hora de um TIMESTAMPTZ (UTC) em Brasília, como Date "local" para o Excel
 * (created_at da despesa, confirmed_at da venda). null se vazio ou inválido.
 */
export function dataHoraBR(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return new Date(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pad2 = (n) => String(n).padStart(2, "0");

export function formatExportDate(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "";
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatExportDateTime(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "";
  return `${formatExportDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatExportTime(fraction) {
  if (typeof fraction !== "number" || !Number.isFinite(fraction)) return "";
  const total = Math.round(fraction * 1440);
  return `${pad2(Math.floor(total / 60) % 24)}:${pad2(total % 60)}`;
}

export function formatExportMoney(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const formatText = (v) => (v == null ? "" : String(v));
const formatInt = (v) => (typeof v === "number" && Number.isFinite(v) ? String(v) : "");

/**
 * Definição única das colunas exportadas para vendas.
 * Importada por TabLancar (tela Vendas) e TabResultado (Gestão > Resultado, que o admin
 * também abre em Financeiro › Por unidade). Adicionar/renomear coluna aqui propaga para os
 * exports automaticamente. `type` ∈ date | datetime | time | int | brl | text.
 *
 * 16/12/2026 (auditoria B2/B3): o PDF leva só as 8 colunas que cabem na folha (`pdf: false` fica só
 * no Excel) e o Excel ganhou o que a tela já sabia: forma e valor de cada pagamento (a venda em 2
 * formas era um texto que não somava), taxa de cartão e quem pagou, de onde veio o desconto, quem
 * lançou e quando foi recebida. O texto "PIX R$ 85,00 + Crédito R$ 76,60" fica só no PDF.
 */
export const SALES_EXPORT_COLUMNS = [
  { key: "sale_date", header: "Data", type: "date", format: formatExportDate },
  { key: "hora", header: "Hora do lançamento", type: "time", format: formatExportTime, pdf: false },
  { key: "sale_number", header: "Nº do pedido", type: "int", format: formatInt },
  { key: "customer", header: "Cliente", type: "text", format: formatText },
  // O que o cliente levou (16/12/2026, pedido de Suzano): "2x Lasanha 4 Queijos, 1x Molho Branco".
  { key: "produtos", header: "Produtos", type: "text", format: formatText },
  { key: "phone", header: "Telefone", type: "text", format: formatText, pdf: false },
  { key: "payment_method", header: "Pagamento", type: "text", format: formatText, excel: false },
  { key: "forma_1", header: "Pagamento 1", type: "text", format: formatText, pdf: false },
  { key: "valor_1", header: "Valor 1 (R$)", type: "brl", format: formatExportMoney, pdf: false },
  { key: "forma_2", header: "Pagamento 2", type: "text", format: formatText, pdf: false },
  { key: "valor_2", header: "Valor 2 (R$)", type: "brl", format: formatExportMoney, pdf: false },
  { key: "value", header: "Valor bruto (R$)", type: "brl", format: formatExportMoney, pdf: false },
  { key: "discount_amount", header: "Desconto (R$)", type: "brl", format: formatExportMoney },
  { key: "desconto_origem", header: "Origem do desconto", type: "text", format: formatText, pdf: false },
  { key: "delivery_fee", header: "Frete (R$)", type: "brl", format: formatExportMoney },
  // "Total da venda" (16/12/2026): era "Valor Recebido" e somava também o que está A RECEBER (a coluna
  // Status do lado dizia o contrário). O que já entrou e o que falta vêm nas linhas de baixo.
  { key: "net_value", header: "Total da venda (R$)", type: "brl", format: formatExportMoney },
  // A taxa total da venda (as 2 formas juntas). Paga pelo cliente = já estava no total e não sai do Sobrou.
  { key: "card_fee", header: "Taxa de cartão (R$)", type: "brl", format: formatExportMoney, pdf: false },
  { key: "taxa_paga_por", header: "Taxa paga por", type: "text", format: formatText, pdf: false },
  { key: "status", header: "Status", type: "text", format: formatText, semQuebra: true },
  { key: "recebido_em", header: "Recebido em", type: "datetime", format: formatExportDateTime, pdf: false },
  { key: "delivery_method", header: "Tipo", type: "text", format: formatText, pdf: false },
  { key: "quem_lancou", header: "Quem lançou", type: "text", format: formatText, pdf: false },
  { key: "observacoes", header: "Observações", type: "text", format: formatText, pdf: false },
];

/**
 * Colunas que a CONSULTA de vendas precisa trazer para o export sair completo. Sem
 * nº do pedido, nome e telefone do cliente no select o PostgREST omite o campo e a
 * planilha sai com Nº vazio e Cliente "—" em silêncio (era o caso do Resultado e do admin).
 * Valor, desconto, frete e taxa vêm do SALE_PNL_COLUMNS e a origem da venda (Quem lançou) do próprio select
 * do Resultado, que já os pede para a conta da tela (repetir coluna no select do PostgREST, não).
 */
export const SALES_EXPORT_QUERY_COLUMNS =
  "sale_number, customer_name, contact_phone, created_at, payment_confirmed, confirmed_at, payment_method, payment_method_2, payment_value_2, delivery_method, observacoes, discount_type, discount_input, desconto_origem, desconto_codigo, credito_usado";

function resolveCustomerName(sale, contactsMap) {
  const contact = sale?.contact_id ? contactsMap?.[sale.contact_id] : null;
  const raw = contact?.nome || sale?.customer_name || "—";
  return sanitizeCSVCell(raw);
}

function resolveCustomerPhone(sale, contactsMap) {
  const contact = sale?.contact_id ? contactsMap?.[sale.contact_id] : null;
  const raw = contact?.telefone || sale?.contact_phone || "";
  return sanitizeCSVCell(raw);
}

// De onde veio o desconto, pela mesma regra da lista e do recibo (linhasDesconto): "Cupom MAXI10",
// "Promoção", "Desconto (10%)"... Com 2 origens (desconto + crédito do cliente) vai o valor de cada.
function origemDoDesconto(sale) {
  const linhas = linhasDesconto(sale);
  if (linhas.length <= 1) return linhas[0]?.rotulo || "";
  return linhas.map((l) => `${l.rotulo} R$ ${formatExportMoney(round2(l.valor))}`).join(" + ");
}

/** Itens de uma venda em uma linha: soma a quantidade do mesmo produto e mantém a ordem do lançamento. */
export function textoProdutos(itens) {
  const soma = new Map();
  for (const it of Array.isArray(itens) ? itens : []) {
    const nome = String(it?.product_name || "").trim() || "Produto";
    soma.set(nome, (soma.get(nome) || 0) + (parseFloat(it?.quantity) || 0));
  }
  return [...soma].map(([nome, q]) => `${Number.isInteger(q) ? q : String(q).replace(".", ",")}x ${nome}`).join(", ");
}

/** sale_items soltos → { sale_id: "2x Lasanha, 1x Molho" }, para o `produtosPorVenda` do buildSalesExportRows. */
export function produtosPorVenda(itens) {
  const porVenda = {};
  for (const it of Array.isArray(itens) ? itens : []) {
    if (!it?.sale_id) continue;
    (porVenda[it.sale_id] = porVenda[it.sale_id] || []).push(it);
  }
  return Object.fromEntries(Object.entries(porVenda).map(([id, lista]) => [id, textoProdutos(lista)]));
}

function buildRow(sale, contactsMap, produtos = null) {
  const saleNumber = Number(sale?.sale_number);
  const pg = pagamentoDaVenda(sale);
  const total = round2(getSaleNetValue(sale));
  const taxa = round2(parseFloat(sale?.card_fee_amount));
  return {
    sale_date: parseDateOnlyLocal(sale?.sale_date || sale?.created_at),
    hora: timeFractionBR(sale?.created_at),
    sale_number: sale?.sale_number != null && Number.isFinite(saleNumber) ? saleNumber : null,
    customer: resolveCustomerName(sale, contactsMap),
    produtos: produtos?.[sale?.id] || "",
    phone: resolveCustomerPhone(sale, contactsMap),
    // dividido (09/12/2026): "PIX R$ 85,00 + Crédito R$ 76,60" (PDF)
    payment_method: pg.detalhe,
    // Excel: cada forma com o seu valor (venda numa forma só = o total nela), para somar por forma
    forma_1: pg.partes[0].rotulo,
    valor_1: pg.dividido ? round2(pg.partes[0].valor) : total,
    forma_2: pg.dividido ? pg.partes[1].rotulo : "",
    valor_2: pg.dividido ? round2(pg.partes[1].valor) : null,
    value: round2(parseFloat(sale?.value)),
    discount_amount: round2(parseFloat(sale?.discount_amount)),
    desconto_origem: origemDoDesconto(sale),
    delivery_fee: round2(parseFloat(sale?.delivery_fee)),
    net_value: total,
    card_fee: taxa > 0 ? taxa : null,
    taxa_paga_por: taxa > 0 ? (sale?.fee_passed_to_customer ? "Cliente" : "Unidade") : "",
    status: sale?.payment_confirmed ? "Recebido" : "A receber",
    recebido_em: sale?.payment_confirmed ? dataHoraBR(sale?.confirmed_at) : null,
    delivery_method: DELIVERY_LABEL[sale?.delivery_method] || "—",
    quem_lancou: sale?.source === "bot" ? "Robô" : "À mão",
    observacoes: sanitizeCSVCell(sale?.observacoes || ""),
  };
}

const LINHA_VAZIA = Object.fromEntries(
  SALES_EXPORT_COLUMNS.map((c) => [c.key, c.type === "text" ? "" : null])
);

// TOTAL + "Já recebido" + "Falta receber" (linhas de resumo: no Excel ficam abaixo da lista, fora
// do filtro; no PDF, no rodapé). Recebido = venda com payment_confirmed, a mesma regra do Status.
// O TOTAL leva `__soma`: no Excel cada número dele é um SUBTOTAL da coluna (acompanha o filtro);
// "Já recebido" e "Falta receber" são da lista inteira.
function buildTotalsRows(sales) {
  let value = 0;
  let discount = 0;
  let fee = 0;
  let net = 0;
  let recebido = 0;
  let taxa = 0;
  for (const s of sales) {
    value += parseFloat(s?.value) || 0;
    discount += parseFloat(s?.discount_amount) || 0;
    fee += parseFloat(s?.delivery_fee) || 0;
    const card = round2(parseFloat(s?.card_fee_amount));
    if (card > 0) taxa += card;
    const liquido = getSaleNetValue(s);
    net += liquido;
    if (s?.payment_confirmed) recebido += liquido;
  }
  return [
    {
      ...LINHA_VAZIA,
      customer: "TOTAL",
      value: round2(value),
      discount_amount: round2(discount),
      delivery_fee: round2(fee),
      net_value: round2(net),
      card_fee: taxa > 0 ? round2(taxa) : null,
      __resumo: true,
      __soma: true,
    },
    { ...LINHA_VAZIA, customer: "Já recebido", net_value: round2(recebido), __resumo: true },
    { ...LINHA_VAZIA, customer: "Falta receber", net_value: round2(round2(net) - round2(recebido)), __resumo: true },
  ];
}

/**
 * Monta as linhas de export prontas para `<ExportButtons>`.
 * Aceita tanto Map/objeto-indexado quanto array de contacts (converte internamente).
 */
export function buildSalesExportRows(sales, contactsMap = {}, options = {}) {
  const safeSales = Array.isArray(sales) ? sales : [];
  const map = Array.isArray(contactsMap)
    ? Object.fromEntries(contactsMap.map((c) => [c.id, c]))
    : contactsMap || {};

  const rows = safeSales.map((s) => buildRow(s, map, options.produtosPorVenda || null));
  if (options.includeTotalsRow && safeSales.length > 0) {
    rows.push(...buildTotalsRows(safeSales));
  }
  return rows;
}
