// Venda com os itens e o nome do cliente na MESMA leitura (25/12/2026, Resultado).
// Antes: vendas, depois os itens em pedaços de 500 ids na URL (19,7 mil letras num endereço só; o cabeçalho da
// resposta passava de 16 KB) e, antes de tudo, a lista inteira de clientes só para o nome na planilha. Unidade
// grande: 13 idas ao banco em fila. Agora o PostgREST traz junto, pelas chaves estrangeiras: 2 idas.
// Puro, sem React. Teste: node src/lib/vendasComItens.test.mjs

/** Para juntar às colunas de `Sale.filter`. O `id` do item é a ordem do lançamento na planilha (produtosPorVenda). */
export const ITENS_DA_VENDA = "sale_items(id, inventory_item_id, quantity, unit_price, product_name)";
export const CLIENTE_DA_VENDA = "contacts(nome, telefone)";

/**
 * Desfaz a resposta aninhada no formato que as contas já usam.
 * @returns {{ sales: Array, saleItems: Array<{sale_id:string}>, contatos: Record<string,{nome?:string,telefone?:string}> }}
 */
export function separarVendas(linhas) {
  const sales = [];
  const saleItems = [];
  const contatos = {};
  for (const { sale_items: itens, contacts: contato, ...venda } of linhas || []) {
    sales.push(venda);
    for (const item of itens || []) saleItems.push({ ...item, sale_id: venda.id });
    if (contato && venda.contact_id) contatos[venda.contact_id] = contato;
  }
  // Mesma ordem da leitura antiga (id do item): decide o empate nos mais vendidos e a ordem na planilha.
  saleItems.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { sales, saleItems, contatos };
}
