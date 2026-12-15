-- Assistente da franqueada (15/12/2026): chat da tela Ajuda que tira dúvida do app e da rede.
-- A Edge `assistente-franqueada` grava com o JWT de quem perguntou (sem service role).
-- O log é a fonte para afinar o assistente: a equipe (CS/admin) lê tudo; a franqueada só as linhas dela.
-- Teto diário somado por `assistente_gasto_hoje()` (SECURITY DEFINER, devolve só o total).
-- 👍/👎 por `assistente_feedback()` (só na linha do próprio usuário).
-- Tabela criada depois de 30/10/2026 precisa de grant explícito.
--
-- ROLLBACK:
--   drop function public.assistente_feedback(uuid, smallint);
--   drop function public.assistente_gasto_hoje();
--   drop table public.assistente_log;
create table if not exists public.assistente_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null,
  franchise_evo text,
  pergunta text not null,
  resposta text,
  guias jsonb not null default '[]'::jsonb,
  modelo text,
  tokens_in integer not null default 0,
  tokens_cached integer not null default 0,
  tokens_out integer not null default 0,
  custo_usd numeric(10,6) not null default 0,
  ms integer,
  erro text,
  nota smallint,
  feedback_em timestamptz
);

create index if not exists assistente_log_created_at_idx on public.assistente_log (created_at desc);

alter table public.assistente_log enable row level security;

drop policy if exists assistente_log_select on public.assistente_log;
create policy assistente_log_select on public.assistente_log
  for select to authenticated
  using ((select public.is_cs_or_admin()) or user_id = (select auth.uid()));

drop policy if exists assistente_log_insert on public.assistente_log;
create policy assistente_log_insert on public.assistente_log
  for insert to authenticated
  with check (user_id = (select auth.uid()));

revoke all on table public.assistente_log from anon, authenticated;
grant select, insert on table public.assistente_log to authenticated;
grant select, insert, update, delete on table public.assistente_log to service_role;

create or replace function public.assistente_gasto_hoje()
returns numeric
language plpgsql
stable
security definer
set search_path = 'public'
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Assistente: sem login' using errcode = '42501';
  end if;
  return coalesce((
    select sum(custo_usd) from public.assistente_log
    where created_at >= (((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo')
  ), 0);
end;
$$;

revoke all on function public.assistente_gasto_hoje() from public, anon;
grant execute on function public.assistente_gasto_hoje() to authenticated, service_role;

create or replace function public.assistente_feedback(p_log_id uuid, p_nota smallint)
returns void
language plpgsql
security definer
set search_path = 'public'
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Assistente: sem login' using errcode = '42501';
  end if;
  if p_nota not in (-1, 1) then
    raise exception 'nota inválida' using errcode = '22023';
  end if;
  update public.assistente_log
     set nota = p_nota, feedback_em = now()
   where id = p_log_id and user_id = (select auth.uid());
end;
$$;

revoke all on function public.assistente_feedback(uuid, smallint) from public, anon;
grant execute on function public.assistente_feedback(uuid, smallint) to authenticated, service_role;
