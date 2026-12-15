-- Assistente da franqueada (15/12/2026, revisão): o log passa a ser gravado só pela Edge, com a service role.
-- Antes, a policy de insert deixava a franqueada logada gravar linha com custo_usd qualquer pelo PostgREST
-- (travava o teto diário da rede inteira e sujava o log de afinação).
--
-- ROLLBACK:
--   grant insert on table public.assistente_log to authenticated;
--   create policy assistente_log_insert on public.assistente_log for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists assistente_log_insert on public.assistente_log;
revoke insert on table public.assistente_log from authenticated;
