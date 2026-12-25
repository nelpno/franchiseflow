// Leitura do aviso de estoque da Início (lib/campeoes.js). Leve de propósito: primeiro os zerados (poucas linhas);
// o que foi vendido só é lido quando há 3 ou mais zerados, que é quando o aviso pode existir.
import { supabase } from "@/api/supabaseClient";
import { campeoesZerados, JANELA_CAMPEOES_DIAS, MINIMO_ZERADOS } from "@/lib/campeoes";

const PAGINA = 1000; // teto de linhas por resposta do banco
const MAX_PAGINAS = 4;

export async function lerCampeoesZerados(franchiseId, hoje, { signal } = {}) {
  const { data: fabrica, error } = await supabase
    .from("inventory_items")
    .select("id, product_name, quantity, zerado_desde, active")
    .eq("franchise_id", franchiseId)
    .or("created_by_franchisee.is.null,created_by_franchisee.eq.false")
    .gt("cost_price", 0)
    .abortSignal(signal);
  if (error) throw error;
  const zerados = (fabrica || []).filter((i) => i.active !== false && (Number(i.quantity) || 0) <= 0);
  if (zerados.length < MINIMO_ZERADOS) return [];

  const desde = new Date(Date.parse(hoje) - JANELA_CAMPEOES_DIAS * 86400000).toISOString().slice(0, 10);
  const vendidos = [];
  for (let n = 0; n < MAX_PAGINAS; n++) {
    const { data, error: erro } = await supabase
      .from("sale_items")
      .select("id, inventory_item_id, quantity, created_at, sales!inner(sale_date)")
      .eq("sales.franchise_id", franchiseId)
      .gt("sales.sale_date", desde)
      .lte("sales.sale_date", hoje)
      .order("id")
      .range(n * PAGINA, (n + 1) * PAGINA - 1)
      .abortSignal(signal);
    if (erro) throw erro;
    for (const v of data || []) vendidos.push({ ...v, sale_date: v.sales?.sale_date });
    if ((data || []).length < PAGINA) break;
  }
  return campeoesZerados({ zerados, vendidos, daFabrica: new Set((fabrica || []).filter((i) => i.active !== false).map((i) => i.id)) });
}
