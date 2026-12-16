// Mural do CS — wrappers das RPCs novas da Onda 2 (contrato `.tmp/onda2/CONTRATO.md`).
// NÃO mexer em src/entities/all.js — o orquestrador reexporta depois.
import { supabase } from "@/api/supabaseClient";

// Timeout local (mesma lógica de entities/all.js; withTimeout não é exportada de lá).
function withTimeout(promise, ms = 15000) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("Tempo limite excedido")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

/**
 * Lista de trabalho do dia do CS.
 * Devolve { hoje: 'YYYY-MM-DD', cards: [...], counts: {...} } — null se a RPC não devolver nada.
 */
export async function getCsMural() {
  const { data, error } = await withTimeout(supabase.rpc("get_cs_mural"), 20000);
  if (error) throw error;
  return data ?? null;
}

/**
 * Registra uma conversa/reunião. Sem `taskId`, o banco usa o cartão aberto da unidade
 * (ou grava só o evento, se não houver nenhum). `nextAt` em 'YYYY-MM-DD'.
 */
export async function registrarCsConversa(franchiseId, taskId, channel, outcome, commitment, nextAt, note, driveUrl) {
  const { data, error } = await withTimeout(
    supabase.rpc("registrar_cs_conversa", {
      p_franchise_id: franchiseId,
      p_task_id: taskId || null,
      p_channel: channel,
      p_outcome: outcome,
      p_commitment: commitment || null,
      p_next_at: nextAt || null,
      p_note: note || null,
      p_drive_url: driveUrl || null,
    }),
    30000
  );
  if (error) throw error;
  return data ?? null;
}

/**
 * Fecha o cartão (desfecho: resolvido | combinado_feito | recusou | nao_responde) ou
 * manda para o Nelson (desfecho: vai_para_nelson — não fecha, só marca escalated_at).
 */
export async function concluirCsCartao(taskId, desfecho, note) {
  const { data, error } = await withTimeout(
    supabase.rpc("concluir_cs_cartao", {
      p_task_id: taskId,
      p_desfecho: desfecho,
      p_note: note || null,
    }),
    30000
  );
  if (error) throw error;
  return data ?? null;
}

/**
 * Conversas registradas pelo CS (contato/reunião) nos últimos 60 dias, mais nova primeiro.
 * Lido direto do log (e não do last_event do Mural) porque evento do sistema depois da
 * conversa esconderia a anotação. RLS: is_cs_or_admin.
 */
export async function getUltimasConversasCs() {
  const desde = new Date(Date.now() - 60 * 86400000).toISOString();
  const { data, error } = await withTimeout(
    supabase
      .from("cs_worklist_events")
      .select("franchise_id, event_type, outcome, commitment, note, next_at, created_at")
      .in("event_type", ["contact", "meeting"])
      .not("franchise_id", "is", null)
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(1000),
    20000
  );
  if (error) throw error;
  return data || [];
}

/** `ate` = null desestaciona. */
export async function estacionarCsCartao(taskId, ate, motivo) {
  const { data, error } = await withTimeout(
    supabase.rpc("estacionar_cs_cartao", {
      p_task_id: taskId,
      p_ate: ate || null,
      p_motivo: motivo || null,
    }),
    30000
  );
  if (error) throw error;
  return data ?? null;
}

/**
 * Cartões abertos de UMA unidade, com título e descrição (a get_unit_360 só traz o título).
 * Ficha da unidade (16/12/2026): mostra o pedido do cartão do Mural no topo. RLS de cs_tasks (equipe).
 */
export async function getCartoesAbertosDaUnidade(franchiseId, { signal } = {}) {
  if (!franchiseId) return [];
  let query = supabase
    .from("cs_tasks")
    .select("id, title, description, motive_key, source, created_at")
    .eq("franchise_id", franchiseId)
    .is("resolved_at", null)
    .is("archived_at", null)
    .order("created_at", { ascending: true });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await withTimeout(query);
  if (error) throw error;
  return data ?? [];
}
