// Números do acompanhamento das unidades para o resumo da semana. RPC SECURITY DEFINER, só admin.
import { supabase } from "@/api/supabaseClient";

export async function getCsProgresso(pIni, pFim, { signal } = {}) {
  let query = supabase.rpc("get_cs_progresso", { p_ini: pIni, p_fim: pFim });
  if (signal) query = query.abortSignal(signal);
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("Tempo limite excedido")), 15000);
  });
  const { data, error } = await Promise.race([query, timeout]).finally(() => clearTimeout(timeoutId));
  if (error) throw error;
  return data;
}
