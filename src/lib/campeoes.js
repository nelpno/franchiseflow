// Avisos da Início sobre o estoque da unidade (24/12/2026): "os que você mais vende acabaram" e "faz N dias que
// chegou seu último pedido". Os dois existiam no PriorityAction e nunca apareciam: ninguém passava os dados.
// Puro, sem React. Leitura em entities/estoqueInicio.js.
import { STATUS_PEDIDO_ABERTO } from "./reposicao.js";

export const JANELA_CAMPEOES_DIAS = 42; // seis semanas: o que zerou há pouco ainda aparece entre os mais vendidos
export const QUANTOS_CAMPEOES = 15;
export const MINIMO_VENDIDO = 3; // vendeu 1 ou 2 em seis semanas não é campeão, mesmo na unidade pequena
export const MINIMO_ZERADOS = 3;
export const DIAS_SEM_PEDIDO = 35; // dali em diante a venda cai 22% (290 entregas, 62 unidades, jun a nov/2026)

const DIA_MS = 86400000;
const FOLGA_MS = 5 * 60 * 1000; // a própria venda que zerou o item é gravada junto
const diaBRT = (instante) => new Date(new Date(instante).getTime() - 3 * 3600000).toISOString().slice(0, 10);

/**
 * Os mais vendidos DESTA unidade que estão zerados no app.
 * @param {Array<{id, product_name, zerado_desde}>} zerados produtos da fábrica, à vista, com estoque 0 ou menos
 * @param {Array<{inventory_item_id, quantity, created_at, sale_date}>} vendidos itens vendidos na janela
 * @param {Set<string>|null} daFabrica ids que contam na classificação (null = todos)
 * `vendeuDepois`: saiu venda desse item depois de zerar, então quem está errado é o número do app.
 */
export function campeoesZerados({ zerados = [], vendidos = [], daFabrica = null } = {}) {
  const porItem = new Map();
  for (const v of vendidos) {
    if (!v?.inventory_item_id || (daFabrica && !daFabrica.has(v.inventory_item_id))) continue;
    const it = porItem.get(v.inventory_item_id) || { id: v.inventory_item_id, quantidade: 0, vendas: [] };
    it.quantidade += Number(v.quantity) || 0;
    it.vendas.push(v);
    porItem.set(v.inventory_item_id, it);
  }
  const campeoes = [...porItem.values()]
    .filter((i) => i.quantidade >= MINIMO_VENDIDO)
    .sort((a, b) => b.quantidade - a.quantidade || String(a.id).localeCompare(String(b.id)))
    .slice(0, QUANTOS_CAMPEOES);
  const zerado = new Map(zerados.map((z) => [z.id, z]));
  return campeoes.filter((c) => zerado.has(c.id)).map((c) => {
    const z = zerado.get(c.id);
    const desde = z.zerado_desde ? new Date(z.zerado_desde).getTime() : NaN;
    // venda antiga lançada só agora não conta: o DIA da venda também tem de ser o de zerar ou depois
    const vendeuDepois = Number.isFinite(desde) && c.vendas.some((v) =>
      new Date(v.created_at).getTime() > desde + FOLGA_MS && (v.sale_date || "") >= diaBRT(desde));
    return { id: c.id, nome: z.product_name, quantidade: c.quantidade, vendeuDepois };
  });
}

/** Dias desde a última entrega da fábrica; null = nunca recebeu (unidade nova: quem cuida é a trilha). */
export function diasDesdeUltimaEntrega(pedidos = [], agora = new Date()) {
  const ultima = pedidos
    .filter((p) => p?.status === "entregue" && p.delivered_at)
    .reduce((m, p) => Math.max(m, new Date(p.delivered_at).getTime()), 0);
  if (!ultima) return null;
  return Math.round((Date.parse(diaBRT(agora)) - Date.parse(diaBRT(ultima))) / DIA_MS);
}

/**
 * O aviso (um só) ou null. Pedido aberto cala tudo: ela já fez a parte dela.
 *   { tipo: "acabaram", itens } → repor · { tipo: "sem_pedido", dias } → pedir · { tipo: "conferir", itens } → contar
 */
export function avisoDeEstoque({ campeoes = [], pedidos = [], agora = new Date() } = {}) {
  if (pedidos.some((p) => STATUS_PEDIDO_ABERTO.includes(p?.status))) return null;
  const dias = diasDesdeUltimaEntrega(pedidos, agora);
  if (dias === null) return null;
  const acabaram = campeoes.filter((c) => !c.vendeuDepois);
  if (acabaram.length >= MINIMO_ZERADOS) return { tipo: "acabaram", itens: acabaram };
  if (dias >= DIAS_SEM_PEDIDO) return { tipo: "sem_pedido", dias };
  if (campeoes.length >= MINIMO_ZERADOS) return { tipo: "conferir", itens: campeoes.filter((c) => c.vendeuDepois) };
  return null;
}

/** "Rondelli 4 Queijos, Canelone de Frango e mais 3" (dois tamanhos do mesmo produto contam um nome só). */
export function nomesResumidos(itens, nomeCurto = (n) => n, max = 2) {
  const nomes = [...new Set(itens.map((i) => nomeCurto(i.nome) || i.nome).filter(Boolean))];
  if (nomes.length <= max + 1) return nomes.length < 2 ? nomes[0] || "" : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
  return `${nomes.slice(0, max).join(", ")} e mais ${nomes.length - max}`;
}
