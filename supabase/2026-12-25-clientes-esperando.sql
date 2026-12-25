-- Clientes que esperam resposta da unidade (Inicio da franqueada).
-- O robo avisa a unidade (bot_avisos_unidade) quando o cliente precisa de gente. Esta funcao devolve so os avisos
-- das ultimas 48 h em que ninguem da unidade respondeu, nao houve venda e o cliente nao se despediu.
-- Leitura pura. Franqueada so ve a propria unidade; a equipe ve qualquer uma; anon nao chama.
-- ROLLBACK: drop function if exists public.get_clientes_esperando(text);  (a tela esconde a linha quando a funcao falta)
create or replace function public.get_clientes_esperando(p_evo text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with pode as materialized (
  select 1 as ok
  where p_evo is not null
    and ((select public.is_cs_or_admin()) or p_evo = any (select unnest(public.managed_franchise_ids())::text))
),
fone as materialized (
  select distinct normalize_phone_key(trim(x)) as k
  from pode, franchise_configurations c,
       unnest(string_to_array(coalesce(c.personal_phone_for_summary, '') || ',' || coalesce(c.personal_phone_extra, ''), ',')) x
  where c.franchise_evolution_instance_id = p_evo and normalize_phone_key(trim(x)) is not null
),
av as materialized (
  select normalize_phone_key(a.cliente_chat) as ck,
         min(a.created_at) as desde, max(a.created_at) as ultimo,
         (array_agg(a.corpo order by a.id desc))[1] as corpo,
         (array_agg(regexp_replace(a.cliente_chat, '\D', '', 'g') order by a.id desc))[1] as tel
  from bot_avisos_unidade a
  where a.created_at > now() - interval '48 hours'
    and normalize_phone_key(a.fone_destino) in (select k from fone)
    and normalize_phone_key(a.cliente_chat) is not null
  group by 1
),
esp as (
  select av.*, ult.content as fala, ult.created_at as fala_em
  from av
  cross join lateral (
    select m.content, m.created_at from conversation_messages m
    where m.franchise_id = p_evo and normalize_phone_key(m.contact_phone) = av.ck and m.direction = 'in'
      and m.created_at > av.desde - interval '30 minutes'
    order by m.created_at desc limit 1
  ) ult
  where not exists (
      select 1 from conversation_messages m
      where m.franchise_id = p_evo and normalize_phone_key(m.contact_phone) = av.ck and m.direction = 'human'
        and m.created_at > av.ultimo - interval '1 hour')
    and not exists (
      select 1 from sales s
      where s.franchise_id = p_evo and normalize_phone_key(s.contact_phone) = av.ck
        and s.created_at > av.desde - interval '24 hours')
)
select case when exists (select 1 from pode) then coalesce(
  (select jsonb_agg(jsonb_build_object(
      'tel', e.tel,
      'nome', (select nullif(trim(c.nome), '') from contacts c
               where c.franchise_id = p_evo and normalize_phone_key(c.telefone) = e.ck order by c.updated_at desc nulls last limit 1),
      'motivo', left(trim(regexp_replace(regexp_replace(e.corpo, '\s*(https?://)?wa\.me/\S*', '', 'g'), '\s+', ' ', 'g')), 240),
      'desde', e.desde, 'ultimo', e.ultimo) order by e.ultimo desc)
   from esp e
   -- despedida curta nao e espera ("ok obrigada", "vou ver e retorno")
   where not (length(coalesce(e.fala, '')) < 60 and e.fala ~* '(obrigad|vou ver|retorno|combinado|at[eé] logo|chamo novamente)')
     -- aviso que pede conferencia ou registro, nao resposta
     and e.corpo !~* '(comprovante|lance no painel|a caminho|chega em \d)'
  ), '[]'::jsonb) end
$$;
revoke all on function public.get_clientes_esperando(text) from public, anon;
grant execute on function public.get_clientes_esperando(text) to authenticated, service_role;
