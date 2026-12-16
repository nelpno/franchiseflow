// Bipar o código de barras na venda (pedido do Paulo, Embu, 16/12/2026).
// O leitor USB/Bluetooth digita como teclado: os números e um Enter no campo de busca do produto.
// Os EAN são globais (tabela produto_codigo_barras, 28 pacotes da Maxi) e ligam no inventory_items
// da unidade pelo product_name. Produto cadastrado pela unidade ainda não tem código (etapa 2, se usarem).

/** Texto que veio do leitor: só dígitos, de 8 a 14 (EAN-8, UPC, EAN-13, GTIN-14). */
export function ehCodigoBarras(texto) {
  return /^[0-9]{8,14}$/.test(String(texto ?? "").trim());
}

/**
 * Acha o produto da unidade pelo código.
 * @param {string} codigo
 * @param {Record<string,string>} nomePorCodigo  { ean: product_name }
 * @param {Array} produtosDaUnidade  inventory_items da unidade
 * @returns {{ produto: object } | { erro: "sem_codigo" | "fora_da_unidade", nome?: string }}
 */
export function acharPorCodigo(codigo, nomePorCodigo, produtosDaUnidade) {
  const ean = String(codigo ?? "").trim();
  const nome = nomePorCodigo?.[ean];
  if (!nome) return { erro: "sem_codigo" };
  const produto = (produtosDaUnidade || []).find((p) => p.product_name === nome && p.active !== false);
  if (!produto) return { erro: "fora_da_unidade", nome };
  return { produto };
}

/**
 * Soma 1 do produto bipado na venda: se já está numa linha, +1 na quantidade; senão ocupa a
 * primeira linha vazia; senão abre uma linha nova. Não muda as outras linhas.
 */
export function somarBipado(itens, produto) {
  const lista = Array.isArray(itens) ? itens : [];
  const i = lista.findIndex((it) => it.inventory_item_id === produto.id);
  if (i >= 0) {
    return lista.map((it, k) => (k === i ? { ...it, quantity: (Number(it.quantity) || 0) + 1 } : it));
  }
  const linha = {
    inventory_item_id: produto.id,
    product_name: produto.product_name,
    quantity: 1,
    unit_price: produto.sale_price || 0,
    cost_price: produto.cost_price || 0,
  };
  const vazia = lista.findIndex((it) => !it.inventory_item_id);
  if (vazia >= 0) return lista.map((it, k) => (k === vazia ? { ...it, ...linha } : it));
  return [...lista, linha];
}
