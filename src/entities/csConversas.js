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

/** Acordo do dono com a unidade ("não cobrar", "atende na mão"): o que vale para tudo ("*") vem primeiro. null = não tem. */
export async function getAcordoDaUnidade(franchiseId, { signal } = {}) {
  let query = supabase.from("cs_agreements").select("signal_key, reason, review_at").eq("franchise_id", franchiseId).is("revoked_at", null).order("signal_key").limit(1);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data?.[0] ?? null;
}

async function lerRpc(nome, franchiseId, signal) {
  let query = franchiseId ? supabase.rpc(nome, { p_evo: franchiseId }) : supabase.rpc(nome);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? null;
}

/** Gestão da unidade: 6 meses, retorno do anúncio, estoque, produtos e posição na rede. Só tabelas pequenas. */
export const getGestaoUnidade = (franchiseId, { signal } = {}) => lerRpc("get_gestao_unidade", franchiseId, signal);

/** Metade da rede no retorno do anúncio do último mês fechado: { mes, mediana_por_real_bruto }. Igual para todas as fichas. */
export const getGestaoRede = ({ signal } = {}) => lerRpc("get_gestao_rede", null, signal);

/** Imagens depois do Pix sem venda lançada. Lê conversas: pode demorar, por isso vem à parte. */
export const getGestaoComprovantes = (franchiseId, { signal } = {}) => lerRpc("get_gestao_comprovantes", franchiseId, signal);
