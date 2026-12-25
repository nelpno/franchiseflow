// O que a leitura da unidade precisa saber dos campeões zerados: veio na última entrega? saiu quanto depois? está no
// pedido a caminho? Leitura leve (os últimos pedidos e as vendas desde a última entrega). A conta fica em lib/leituraUnidade.js.
import { supabase } from "@/api/supabaseClient";

const ITENS = "inventory_item_id, product_name, quantity";

/** `ids` = inventory_item_id dos campeões zerados (get_gestao_unidade). Sem nenhum, não há o que ler. */
export async function lerPedidosDaLeitura(evo, ids, { signal } = {}) {
  if (!ids?.length) return { pedidos: [], vendidos: [] };
  const { data: pedidos, error } = await supabase
    .from("purchase_orders")
    .select(`id, status, ordered_at, delivered_at, purchase_order_items(${ITENS}, received_quantity)`)
    .eq("franchise_id", evo)
    .neq("status", "cancelado")
    .order("ordered_at", { ascending: false })
    .limit(5)
    .abortSignal(signal);
  if (error) throw error;
  const entrega = (pedidos || []).filter((p) => p.status === "entregue" && p.delivered_at).map((p) => p.delivered_at).sort().at(-1);
  if (!entrega) return { pedidos: pedidos || [], vendidos: [] };
  const { data: vendidos, error: erro } = await supabase
    .from("sale_items")
    .select(`${ITENS}, sales!inner(sale_date)`)
    .eq("sales.franchise_id", evo)
    .in("inventory_item_id", ids)
    .gte("sales.sale_date", new Date(entrega).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))
    .limit(1000)
    .abortSignal(signal);
  if (erro) throw erro;
  return { pedidos: pedidos || [], vendidos: vendidos || [] };
}
