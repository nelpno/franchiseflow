// Gasto lançado em menos toques (24/12/2026): atalhos com o que a unidade já lança e categoria pelo nome.
// Medido em 90 dias: 723 gastos à mão, 68% lançados em sequência (um atrás do outro), mais da metade com
// uma descrição que a unidade já tinha usado e 38% parados em "Outros gastos" (boa parte era frete e motoboy).
import { CATEGORIA_ESTOQUE_INICIAL } from "./expenseCategories.js";

const normal = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const MANUAL = (e) => !e?.source || e.source === "manual";

// A primeira que casa vale: "comissão Souza Carnes" é Pessoal, "insumo para molho" é Insumos.
// Sem lookbehind de propósito: iPhone antigo não lê e a tela inteira ficaria em branco.
const REGRAS = [
  ["pessoal", /\b(comissao|comissoes|salarios?|ajudante|diaria|diarias|funcionari[oa]s?|pro[- ]?labore|mao de obra|freela|freelancer|ferias|uniformes?)\b/],
  ["impostos", /^((pagamento|pagto|pgto|guia) )?(d[eoa] )?das\b|\b(mei|inss|iss|imposto|impostos|simples nacional|darf|alvara)\b/],
  ["energia", /\b(energia|luz|enel|cpfl|cemig|elektro|eletropaulo)\b/],
  ["internet_telefone", /\b(internet|wi-?fi|telefone|celular|vivo|claro|tim)\b/],
  ["aluguel", /\b(aluguel|condominio|ponto comercial)\b/],
  ["transporte", /\b(fretes?|motoboys?|moto boy|uber|99|entregador|entregadora|entregas?|combustivel|gasolina|etanol|pedagio|estacionamento|transportes?|correios?|sedex)\b/],
  ["marketing", /\b(panfletos?|folders?|flyers?|banner|banners|adesivos?|anuncios?|trafego pago|propaganda|impulsionamento|mkt|marketing|facebook|instagram)\b/],
  ["compra_embalagem", /\b(sacolas?|embalagem|embalagens|etiquetas?|lacres?|filme|bolsas? termicas?|descartave[il]s?|descartavel)\b/],
  ["compra_insumo", /\b(insumos?|gas|gelo|temperos?|oleo|agua|aguas|carnes?)\b/],
  ["compra_produto", /\b(pao de queijo|queijos? ralados?|massas?|molhos?|vinhos?|salgados?|sobremesas?|sorvetes?)\b/],
];

/** Categoria pelo que a pessoa escreveu, ou null quando o nome não diz. */
export function categoriaPeloNome(descricao) {
  const t = normal(descricao);
  if (!t || /ponto de entrega/.test(t)) return null;
  const regra = REGRAS.find(([, re]) => re.test(t));
  return regra ? regra[0] : null;
}

/** O que a unidade já usou para a mesma descrição vale mais que a regra; sem nada, null. */
export function sugerirCategoria(descricao, gastos = []) {
  const t = normal(descricao);
  if (!t) return null;
  let ultimo = null;
  for (const e of gastos) {
    if (!MANUAL(e) || e.category === CATEGORIA_ESTOQUE_INICIAL || normal(e.description) !== t) continue;
    if (!ultimo || String(e.expense_date || "") >= String(ultimo.expense_date || "")) ultimo = e;
  }
  return ultimo?.category || categoriaPeloNome(descricao);
}

// O que o app já lança sozinho. Só casa o nome inteiro ("marketing", "mensalidade da Maxi"): "mensalidade canva"
// e "facebook" são gastos dela mesma.
const AUTOMATICOS = [
  [/^(pedidos?|compras?) (a|da|na|de|do) (fabrica|maxi( massas)?)$|\bpedido #?[0-9a-f]{8}\b/, "O pedido à fábrica entra sozinho quando chega."],
  [/^(mensalidade|pacote)( (da|do|de) (maxi( massas)?|franquia|sistema|app))?$/, "A mensalidade da Maxi entra sozinha quando é paga."],
  [/^(verba|anuncios?|marketing|trafego( pago)?)( (da|do|de) (anuncio|marketing|maxi( massas)?|sistema))?( ?-? ?\d{4}-\d{2})?$/, "A verba do anúncio entra sozinha quando a Maxi confirma."],
];

/** Aviso para quem está digitando à mão algo que o app já lança; null quando não é o caso. */
export function avisoEntraSozinho(descricao) {
  const t = normal(descricao);
  const achou = t && AUTOMATICOS.find(([re]) => re.test(t));
  return achou ? achou[1] : null;
}

const LETRAS_DO_ATALHO = 28; // nome comprido não vira atalho: ocuparia a linha inteira

const chaveDoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * O que a unidade mais lança à mão (2 vezes ou mais em `dias`), do mais usado para o menos usado.
 * Devolve [{ descricao, categoria, fornecedor }]. O valor fica de fora: ele muda a cada vez.
 */
export function gastosFrequentes(gastos = [], { hoje = new Date(), limite = 6, dias = 150 } = {}) {
  const desde = chaveDoDia(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - dias));
  const grupos = new Map();
  for (const e of gastos) {
    if (!MANUAL(e) || e?.category === CATEGORIA_ESTOQUE_INICIAL) continue;
    const descricao = String(e?.description ?? "").trim();
    const data = String(e?.expense_date || "");
    if (!descricao || descricao.length > LETRAS_DO_ATALHO || data < desde) continue;
    const chave = normal(descricao);
    const g = grupos.get(chave) || { vezes: 0, ultima: "" };
    g.vezes += 1;
    if (data >= g.ultima) Object.assign(g, { ultima: data, descricao, categoria: e.category || "outros", fornecedor: e.supplier || "" });
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .filter((g) => g.vezes >= 2)
    .sort((a, b) => b.vezes - a.vezes || b.ultima.localeCompare(a.ultima) || a.descricao.localeCompare(b.descricao))
    .slice(0, limite)
    .map(({ descricao, categoria, fornecedor }) => ({ descricao, categoria, fornecedor }));
}

/** 1480 → "1480,00": o valor gravado, do jeito que se digita aqui (lerValorBR lê de volta). */
export function valorParaCampo(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n.toFixed(2).replace(".", ",") : "";
}
