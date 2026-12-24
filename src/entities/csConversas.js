// Histórico de conversas do CS com UMA unidade (24/12/2026). Lido do log cs_worklist_events, porque a
// get_unit_360 só devolve a coluna `note` e o CS escreve no `commitment` (201 de 201 registros em 60 dias):
// a Ficha mostrava as conversas sem o que foi dito. RLS: is_cs_or_admin.
import { supabase } from "@/api/supabaseClient";

const TIPOS = ["contact", "meeting", "note", "resposta", "escalate"];

export async function getConversasDaUnidade(franchiseId, { signal, limite = 30 } = {}) {
  if (!franchiseId) return [];
  let query = supabase
    .from("cs_worklist_events")
    .select("id, event_type, channel, outcome, commitment, note, next_at, drive_url, created_at, created_by")
    .eq("franchise_id", franchiseId)
    .in("event_type", TIPOS)
    .order("created_at", { ascending: false })
    .limit(limite);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/** Relatório de gestão da unidade (6 meses, estoque, produtos, posição na rede). ~3 s: carregar à parte. */
export async function getRelatorioUnidade(franchiseId, { signal } = {}) {
  let query = supabase.rpc("get_cs_relatorio_unidade", { p_evo: franchiseId });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? null;
}
