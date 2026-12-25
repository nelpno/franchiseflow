// "Seu primeiro mês": o depois da trilha Primeiros passos (24/12/2026). Quatro marcos, todos lidos do dado da
// própria unidade; nada é marcado à mão e nada promete resultado. Puro, sem React.
//
// Aparece por 30 dias depois da 1ª venda e some 3 dias depois de tudo cumprido.
const JANELA_DIAS = 30;
const FESTA_DIAS = 3;
const META_VENDAS = 10;

const diaBrasilia = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
};
const diasEntre = (de, ate) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);

/**
 * @param {object} args
 * @param {object} args.facts   get_onboarding_facts (usa first_sale_at)
 * @param {object} args.config  franchise_configurations (cardápio ligado e link na bio)
 * @param {Array}  args.sales   vendas da unidade: { sale_date: "AAAA-MM-DD", contact_id }
 * @param {string} args.hoje    "AAAA-MM-DD" em Brasília
 * @returns {null | { marcos: Array, feitos: number, proximo: object|null }}
 */
export function marcosIniciais({ facts, config, sales, hoje } = {}) {
  const primeira = facts?.first_sale_at ? diaBrasilia(facts.first_sale_at) : null;
  if (!primeira || !hoje || !Array.isArray(sales)) return null;
  const idade = diasEntre(primeira, hoje);
  if (idade < 0 || idade > JANELA_DIAS) return null;

  const datas = sales.map((s) => s?.sale_date).filter(Boolean).sort();
  const decima = datas[META_VENDAS - 1] || null;

  // Voltou = o mesmo cliente comprou em dois dias diferentes. Vale o dia da 2ª compra mais antiga.
  const diasPorCliente = new Map();
  for (const s of sales) {
    if (!s?.contact_id || !s.sale_date) continue;
    if (!diasPorCliente.has(s.contact_id)) diasPorCliente.set(s.contact_id, new Set());
    diasPorCliente.get(s.contact_id).add(s.sale_date);
  }
  const voltas = [...diasPorCliente.values()].filter((d) => d.size > 1).map((d) => [...d].sort()[1]).sort();

  const naBio = config?.cardapio_digital_ativo && config?.cardapio_link_bio_em ? diaBrasilia(config.cardapio_link_bio_em) : null;

  const marcos = [
    { id: "primeira_venda", titulo: "Primeira venda", em: primeira },
    {
      id: "cardapio_bio", titulo: "Cardápio na bio do Instagram", em: naBio,
      detalhe: "O cliente vê os produtos e pede pelo link.", to: "/CardapioDigital", acao: config?.cardapio_digital_ativo ? "Pegar o link" : "Ligar o cardápio",
    },
    {
      id: "dez_vendas", titulo: `${META_VENDAS} vendas`, em: decima,
      detalhe: `${Math.min(datas.length, META_VENDAS)} de ${META_VENDAS} até agora.`, to: "/Vendas?action=nova-venda", acao: "Nova venda",
    },
    {
      id: "cliente_voltou", titulo: "Primeiro cliente que voltou", em: voltas[0] || null,
      detalhe: "Quem já comprou costuma gostar de um oi.", to: "/MyContacts?aba=hoje", acao: "Ver quem chamar",
    },
  ].map((m) => ({ ...m, feito: Boolean(m.em) }));

  const feitos = marcos.filter((m) => m.feito).length;
  const proximo = marcos.find((m) => !m.feito) || null;
  if (!proximo) {
    const ultimo = marcos.map((m) => m.em).sort().at(-1);
    if (diasEntre(ultimo, hoje) > FESTA_DIAS) return null;
  }
  return { marcos, feitos, proximo };
}
