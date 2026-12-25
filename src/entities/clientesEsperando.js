// Clientes que o robô passou para a unidade e que ninguém respondeu (RPC get_clientes_esperando, só leitura).
import { supabase } from "@/api/supabaseClient";

/** Devolve a lista ([] quando ninguém espera). Função ainda não publicada ou sem acesso = [] também: a linha só some. */
export async function getClientesEsperando(franchiseId, { signal } = {}) {
  let query = supabase.rpc("get_clientes_esperando", { p_evo: franchiseId });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return [];
    throw error;
  }
  return Array.isArray(data) ? data : [];
}
