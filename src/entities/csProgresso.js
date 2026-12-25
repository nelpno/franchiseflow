// Números do acompanhamento das unidades para o resumo da semana. RPC SECURITY DEFINER, só admin.
import { supabase } from "@/api/supabaseClient";

export const getCsProgresso = (pIni, pFim, opcoes) => lerPeriodo("get_cs_progresso", pIni, pFim, opcoes);

/** Venda das unidades depois da conversa × unidades com quem ninguém falou no mesmo período. */
export const getCsImpacto = (pIni, pFim, opcoes) => lerPeriodo("get_cs_impacto", pIni, pFim, opcoes);

async function lerPeriodo(nome, pIni, pFim, { signal } = {}) {
  let query = supabase.rpc(nome, { p_ini: pIni, p_fim: pFim });
  if (signal) query = query.abortSignal(signal);
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("Tempo limite excedido")), 15000);
  });
  const { data, error } = await Promise.race([query, timeout]).finally(() => clearTimeout(timeoutId));
  if (error) throw error;
  return data;
}
