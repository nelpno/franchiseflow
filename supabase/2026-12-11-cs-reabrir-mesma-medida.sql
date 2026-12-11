-- 11/12/2026 (Nelson: aplicar as duas e avisar o Celso). Mural do CS:
--  1) o "piorou 10 p.p." (volta antes dos 14 dias / acorda o estacionado) compara SEMPRE a mesma medida de base
--     (28 dias ou 8 semanas), guardada no cartao (motive_base_*) e no estacionamento (espera_base_*). Antes comparava
--     o valor do fechamento (28 dias) com o do MES ate hoje, que no dia 10 tem 10 dias de venda (Santo Andre 10/12).
--     Cartao sem a base guardada (antigo) nao volta antes por queda: volta nos 14 dias ou por alarme mais grave.
--  2) a nota da reabertura diz o porque ("Voltou antes dos 14 dias: a venda piorou desde o fechamento de 08/12,
--     de -22% para -35% em 28 dias"); a tela mostra essa linha (linhaVoltou, csMural.js).
-- Rollback: rodar 2026-12-11-cs-reabrir-mesma-medida-ANTES.sql (funcao antiga); colunas e gatilho podem ficar.

alter table public.cs_tasks
  add column if not exists motive_base_value numeric,
  add column if not exists motive_base_metodo text,
  add column if not exists espera_base_valor numeric,
  add column if not exists espera_base_metodo text;

-- fotografa a medida de base quando o cartao e estacionado com espera (registrar/estacionar gravam espera_sem_venda)
create or replace function public.cs_tasks_espera_base() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.espera_sem_venda is null then
    new.espera_base_valor := null; new.espera_base_metodo := null;
  elsif old.espera_sem_venda is null or new.espera_valor is distinct from old.espera_valor then
    new.espera_base_valor := new.motive_base_value; new.espera_base_metodo := new.motive_base_metodo;
  end if;
  return new;
end $$;
revoke execute on function public.cs_tasks_espera_base() from public, anon, authenticated;

drop trigger if exists cs_tasks_espera_base on public.cs_tasks;
create trigger cs_tasks_espera_base before update of espera_sem_venda, espera_valor on public.cs_tasks
  for each row execute function public.cs_tasks_espera_base();

CREATE OR REPLACE FUNCTION public.reconcile_cs_auto_tasks()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_now  timestamptz := public.cs_agora();
  v_hoje date := public.cs_hoje();
begin
  if not coalesce((select public.is_cs_or_admin()), false) then raise exception 'forbidden'; end if;

  -- 0) cache da saude da rede (igual ao admin-03: as telas Hoje/Unidades/Ficha leem daqui)
  drop table if exists _h;
  create temp table _h on commit drop as select * from public.get_franchise_health_signals();

  insert into public.franchise_health_cache
    (franchise_id, tier, flags, is_standout, signals, buyers, repeat_buyers, computed_at)
  select h.franchise_id, h.tier, coalesce(h.flags, '[]'::jsonb), coalesce(h.is_standout, false),
         to_jsonb(h) - 'flags' - 'tier' - 'is_standout',
         ct.buyers, ct.repeat_buyers, v_now
  from _h h
  left join lateral (
    select count(*)::int as buyers,
           count(*) filter (where c.purchase_count >= 2)::int as repeat_buyers
    from public.contacts c
    where c.franchise_id = h.franchise_id and c.purchase_count >= 1
  ) ct on true
  where h.franchise_id is not null
  on conflict (franchise_id) do update
    set tier = excluded.tier, flags = excluded.flags, is_standout = excluded.is_standout,
        signals = excluded.signals, buyers = excluded.buyers,
        repeat_buyers = excluded.repeat_buyers, computed_at = excluded.computed_at;

  delete from public.franchise_health_cache c
  where not exists (select 1 from _h h where h.franchise_id = c.franchise_id);

  -- regua do Mural (motivos por unidade; top_key nulo = nenhum motivo que vire cartao)
  drop table if exists _m;
  create temp table _m on commit drop as
    select m.*,
           (select string_agg(x->>'text', ' · ' order by ord)
              from jsonb_array_elements(m.motives) with ordinality as a(x, ord)) as alarmes,
           case when m.top_key is not null
                then m.top_text || case when coalesce(m.rev_month_before, 0) >= 1
                                        then ' · vendia ' || public.cs_money(m.rev_month_before) || '/mês' else '' end end as evidencia,
           -- fora da regra = a unidade nao tem NENHUM motivo (nem os que tem acordo: acordo nao e
           -- "resolveu sozinho", conserto B2). Unidade que saiu da regua (teste/inativa) tambem.
           (jsonb_array_length(m.motives) = 0) as sem_motivo
    from public.cs_unit_motives() m;

  -- 1) cartao AUTO aberto: motivo fica congelado; atualiza os alarmes vivos (description),
  --    o numero do motivo (se o MESMO motivo ainda vale) e o relogio "fora da regra".
  --    Cartao auto antigo (antes da Onda 2, motive_key nulo) congela o motivo aqui, 1 vez.
  --    Cartao 'caiu' que ainda cai na MEDIDA DE BASE (28x28; unidade pequena: 8x8 semanas
  --    confirmada pelo 28x28) nao conta como fora da regra. Desde 10/11/2026 o "mes ate hoje"
  --    sozinho nao segura (abria e segurava cartao que o 28x28 desmentia) e unidade sem leitura
  --    nenhuma fecha (antes ficava presa para sempre). Nos dias 1 a 9 o cartao 'caiu' nao arma
  --    o fechamento de jeito nenhum: cai no mais cedo no dia 12.
  with alvo as (
    select t.id, m.franchise_id as mfid, m.top_key, m.top_value, m.evidencia, m.alarmes,
           m.baseline_rev_day, m.rev_month_before, m.motives, m.caiu_base_delta, m.caiu_base_metodo,
           ( m.franchise_id is null
             or (m.sem_motivo and not (coalesce(t.motive_key, '') = 'caiu'
                                       and (m.caiu_base_medida
                                            or extract(day from v_hoje) <= 9))) ) as fora
    from cs_tasks t
    left join _m m on m.franchise_id = t.franchise_id
    where t.source = 'auto' and t.archived_at is null and t.column_status <> 'feito'
  )
  update cs_tasks t set
      motive_key       = coalesce(t.motive_key, a.top_key),
      motive_evidence  = coalesce(t.motive_evidence, a.evidencia),
      baseline_rev_day = coalesce(t.baseline_rev_day, case when t.motive_key is null and a.top_key is not null then a.baseline_rev_day end),
      rev_month_before = coalesce(t.rev_month_before, case when t.motive_key is null and a.top_key is not null then a.rev_month_before end),
      motive_value     = coalesce((select (x->>'value')::numeric
                                     from jsonb_array_elements(coalesce(a.motives, '[]'::jsonb)) x
                                    where x->>'key' = coalesce(t.motive_key, a.top_key)
                                      and not (x->>'blocked')::boolean
                                    limit 1), t.motive_value),
      description      = coalesce(a.alarmes, t.description),
      out_of_rule_since = case when a.fora then coalesce(t.out_of_rule_since, v_hoje) end,
      -- medida de BASE (28d ou 8 semanas) do cartao 'caiu', atualizada enquanto aberto: o "piorou" compara
      -- sempre a mesma medida (11/12/2026: Santo Andre fechou com -22% em 28 dias e voltou 2 dias depois
      -- por -39% no MES ate dia 10, com os 28 dias parados em -25%)
      motive_base_value  = case when coalesce(t.motive_key, a.top_key) = 'caiu' and a.caiu_base_delta is not null then a.caiu_base_delta else t.motive_base_value end,
      motive_base_metodo = case when coalesce(t.motive_key, a.top_key) = 'caiu' and a.caiu_base_delta is not null then a.caiu_base_metodo else t.motive_base_metodo end,
      updated_at       = v_now
  from alvo a
  where a.id = t.id
    and ( t.motive_key is null
       or t.description is distinct from coalesce(a.alarmes, t.description)
       or a.fora is distinct from (t.out_of_rule_since is not null)
       or t.motive_value is distinct from coalesce((select (x->>'value')::numeric
                                     from jsonb_array_elements(coalesce(a.motives, '[]'::jsonb)) x
                                    where x->>'key' = coalesce(t.motive_key, a.top_key)
                                      and not (x->>'blocked')::boolean
                                    limit 1), t.motive_value)
       or (coalesce(t.motive_key, a.top_key) = 'caiu' and a.caiu_base_delta is not null
           and (t.motive_base_value is distinct from a.caiu_base_delta or t.motive_base_metodo is distinct from a.caiu_base_metodo)) );

  -- 1b) causa conhecida (estacionado pelo Registrar) volta antes se PIOROU desde a anotacao:
  --     queda 10 p.p. maior (cartao auto 'caiu') ou 7+ dias a mais sem venda do que na anotacao
  --     (qualquer cartao, auto ou manual; dias vem da regua, nao do texto do alarme).
  with acorda as (
    update cs_tasks t set parked_until = null, parked_reason = null,
        espera_valor = null, espera_sem_venda = null, espera_dias = null,
        column_status = 'a_fazer', next_at = null, moved_to_column_at = v_now, updated_at = v_now
    where t.archived_at is null and t.column_status <> 'feito'
      and t.parked_until > v_now and t.espera_sem_venda is not null
      and ( (t.source = 'auto' and t.motive_key = 'caiu'
             and exists (select 1 from _m m where m.franchise_id = t.franchise_id
                           and m.caiu_base_metodo = t.espera_base_metodo and m.caiu_base_delta <= t.espera_base_valor - 10))
         or exists (select 1 from _m m where m.franchise_id = t.franchise_id
                      and coalesce(m.days_since_last_sale, 0) >= coalesce(t.espera_dias, 0) + 7) )
    returning t.id, t.franchise_id, t.description
  )
  insert into cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
  select id, franchise_id, 'auto_open', left('Voltou antes da data: piorou desde a causa anotada · ' || coalesce(description, ''), 1000), null from acorda;

  -- 2) fechar sozinho: so depois de 3 dias seguidos fora da regra (acaba o pisca-pisca de 1-2
  --    dias). Cartao que foi para o Nelson nao fecha sozinho. Nao arma espera nenhuma.
  with res as (
    update cs_tasks t set column_status = 'feito', closed_reason = 'resolveu_sozinho',
        resolved_at = v_now, moved_to_column_at = v_now, updated_at = v_now,
        parked_until = case when t.espera_sem_venda is not null then null else t.parked_until end,
        parked_reason = case when t.espera_sem_venda is not null then null else t.parked_reason end,
        espera_valor = null, espera_sem_venda = null, espera_dias = null
    where t.source = 'auto' and t.archived_at is null and t.column_status <> 'feito'
      and t.escalated_at is null
      and t.out_of_rule_since is not null and t.out_of_rule_since <= v_hoje - 3
    returning t.id, t.franchise_id
  )
  insert into cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
  select id, franchise_id, 'auto_resolve', 'Fechado pelo sistema: 3 dias sem motivo para cartão', null from res;

  -- 2b) cartao MANUAL ja conversado (aguardando retorno) com a volta vencida e unidade SEM
  --     nenhum alarme hoje: fecha como 'resolveu_sozinho' em vez de voltar para Falar hoje
  --     (pedido do Celso, 27/10/2026). Se a unidade voltar a ter motivo, o automatico abre na
  --     hora (fechado pelo sistema nao segura os 14 dias). Nao mexe em a_fazer, em andamento,
  --     estacionado nem cartao com o Nelson.
  with fm as (
    update cs_tasks t set column_status = 'feito', closed_reason = 'resolveu_sozinho',
        resolved_at = v_now, moved_to_column_at = v_now, next_at = null, updated_at = v_now
    where t.source = 'manual' and t.archived_at is null and t.column_status = 'aguardando_retorno'
      and t.escalated_at is null
      and (t.parked_until is null or t.parked_until <= v_now)
      and coalesce(t.next_at, (t.moved_to_column_at at time zone 'America/Sao_Paulo')::date + 7) <= v_hoje
      and exists (select 1 from _m m where m.franchise_id = t.franchise_id and m.sem_motivo
                    and (m.mkt_paid or m.nova_trilha) and not coalesce(m.sub_overdue, false))
    returning t.id, t.franchise_id
  )
  insert into cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
  select id, franchise_id, 'auto_resolve', 'Fechado pelo sistema: unidade sem alarme hoje (cartão manual)', null from fm;

  -- 3) REABRIR o cartao auto da unidade (o mais recente fechado nos ultimos 60 dias, mesmo
  --    arquivado) quando ela volta a ter motivo e nao tem cartao aberto nem estacionado:
  --    - fechado pelo SISTEMA (resolveu_sozinho): volta no dia;
  --    - fechado por PESSOA: volta depois de 14 dias, ou antes se piorou (queda 10 p.p. maior;
  --      ou 7+ dias a mais sem venda) ou se apareceu um motivo MAIS GRAVE que o do fechamento e
  --      que nao estava nos alarmes quando fechou (conserto M3: motivo de prioridade menor, ou que
  --      ja estava la, nao reabre antes dos 14 dias).
  --    Guarda o fechamento anterior (last_closed_reason/at) e soma reopen_count.
  with ult as (
    select distinct on (t.franchise_id) t.*
    from cs_tasks t
    where t.source = 'auto' and t.column_status = 'feito'
      and t.resolved_at > v_now - interval '60 days'
    order by t.franchise_id, t.resolved_at desc
  ),
  cand as (
    select u.id, u.franchise_id, m.top_key, m.top_value, m.evidencia, m.alarmes,
           m.baseline_rev_day, m.rev_month_before, m.caiu_base_delta, m.caiu_base_metodo,
           -- o porque de voltar, para o CS nao achar que e defeito (11/12/2026)
           case
             when u.closed_reason = 'resolveu_sozinho'
               then 'Voltou: o alarme voltou depois que o sistema fechou o cartão em ' || to_char(u.resolved_at at time zone 'America/Sao_Paulo', 'DD/MM')
             when u.resolved_at <= v_now - interval '14 days'
               then 'Voltou: 14 dias depois do fechamento de ' || to_char(u.resolved_at at time zone 'America/Sao_Paulo', 'DD/MM') || ', o alarme continua'
             when u.motive_key = 'caiu' and m.top_key = 'caiu' and m.caiu_base_metodo = u.motive_base_metodo
                  and m.caiu_base_delta <= u.motive_base_value - 10
               then 'Voltou antes dos 14 dias: a venda piorou desde o fechamento de ' || to_char(u.resolved_at at time zone 'America/Sao_Paulo', 'DD/MM')
                    || ', de ' || round(u.motive_base_value)::int || '% para ' || round(m.caiu_base_delta)::int || '% em '
                    || case when m.caiu_base_metodo = '56d' then '8 semanas' else '28 dias' end
             when u.motive_key = 'sem_venda' and m.top_key = 'sem_venda' and m.top_value >= u.motive_value + 7
               then 'Voltou antes dos 14 dias: ' || round(m.top_value)::int || ' dias sem venda, eram ' || round(u.motive_value)::int
                    || ' no fechamento de ' || to_char(u.resolved_at at time zone 'America/Sao_Paulo', 'DD/MM')
             else 'Voltou antes dos 14 dias: apareceu um alarme mais grave desde o fechamento de ' || to_char(u.resolved_at at time zone 'America/Sao_Paulo', 'DD/MM')
           end as nota
    from ult u
    join _m m on m.franchise_id = u.franchise_id and m.top_key is not null
    where not exists (select 1 from cs_tasks o where o.franchise_id = u.franchise_id
                        and o.archived_at is null and o.column_status <> 'feito')
      and not exists (select 1 from cs_tasks o where o.franchise_id = u.franchise_id
                        and o.parked_until > v_now)
      and not exists (select 1 from cs_tasks o where o.franchise_id = u.franchise_id
                        and o.source = 'manual' and o.column_status = 'feito'
                        and coalesce(o.closed_reason, '') <> 'resolveu_sozinho'
                        and o.resolved_at > v_now - interval '14 days')
      and ( u.closed_reason = 'resolveu_sozinho'
         or u.resolved_at <= v_now - interval '14 days'
         or ( u.motive_key is not null
              and public.cs_motive_ord(m.top_key) < public.cs_motive_ord(u.motive_key)
              and position(public.cs_motive_prefix(m.top_key) in coalesce(u.description, '')) = 0 )
         or (u.motive_key = 'caiu' and m.top_key = 'caiu' and m.caiu_base_metodo = u.motive_base_metodo
             and m.caiu_base_delta <= u.motive_base_value - 10)
         or (u.motive_key = 'sem_venda' and m.top_key = 'sem_venda' and m.top_value >= u.motive_value + 7) )
  ),
  reopened as (
    update cs_tasks t set
        column_status = 'a_fazer', resolved_at = null, archived_at = null,
        moved_to_column_at = v_now, updated_at = v_now,
        reopen_count = t.reopen_count + 1,
        last_closed_reason = t.closed_reason, last_closed_at = t.resolved_at,
        closed_reason = null, next_at = null, out_of_rule_since = null,
        escalated_at = null, escalated_note = null,
        motive_key = c.top_key, motive_value = c.top_value, motive_evidence = c.evidencia,
        baseline_rev_day = c.baseline_rev_day, rev_month_before = c.rev_month_before,
        motive_base_value = case when c.top_key = 'caiu' then c.caiu_base_delta end,
        motive_base_metodo = case when c.top_key = 'caiu' then c.caiu_base_metodo end,
        description = c.alarmes,
        assignee = coalesce(t.assignee, public.cs_default_assignee())
    from cand c
    where t.id = c.id
    returning t.id, t.franchise_id, t.motive_evidence, c.nota
  )
  insert into cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
  select id, franchise_id, 'auto_open', left(nota || ' · ' || coalesce(motive_evidence, ''), 1000), null from reopened;

  -- 4) CRIAR cartao auto para unidade com motivo, sem cartao aberto (manual ou auto), sem
  --    cartao estacionado, sem cartao auto fechado nos ultimos 60 dias (esse e reaberto no
  --    passo 3, ou esta na espera de 14 dias) e sem cartao manual fechado por pessoa nos
  --    ultimos 14 dias. Unidade de teste e nova na trilha ja estao fora da regua.
  with cand as (
    select m.*
    from _m m
    where m.top_key is not null
      and not exists (select 1 from cs_tasks t where t.franchise_id = m.franchise_id
                        and t.archived_at is null and t.column_status <> 'feito')
      and not exists (select 1 from cs_tasks t where t.franchise_id = m.franchise_id
                        and t.parked_until > v_now)
      and not exists (select 1 from cs_tasks t where t.franchise_id = m.franchise_id
                        and t.source = 'auto' and t.column_status = 'feito'
                        and t.resolved_at > v_now - interval '60 days')
      and not exists (select 1 from cs_tasks t where t.franchise_id = m.franchise_id
                        and t.source = 'manual' and t.column_status = 'feito'
                        and coalesce(t.closed_reason, '') <> 'resolveu_sozinho'
                        and t.resolved_at > v_now - interval '14 days')
  ),
  ins as (
    insert into cs_tasks (franchise_id, title, description, column_status, source, signal_key, priority,
                          created_by, motive_key, motive_evidence, motive_value, baseline_rev_day, rev_month_before,
                          motive_base_value, motive_base_metodo)
    select c.franchise_id, 'Cuidar da ' || coalesce(c.franchise_name, c.franchise_id),
           c.alarmes, 'a_fazer', 'auto', 'auto:' || c.franchise_id, 'alta', null,
           c.top_key, c.evidencia, c.top_value, c.baseline_rev_day, c.rev_month_before,
           case when c.top_key = 'caiu' then c.caiu_base_delta end, case when c.top_key = 'caiu' then c.caiu_base_metodo end
    from cand c
    on conflict (franchise_id) where source = 'auto' and archived_at is null and column_status <> 'feito'
    do nothing
    returning id, franchise_id, motive_evidence
  )
  insert into cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
  select id, franchise_id, 'auto_open', motive_evidence, null from ins;

  -- 5) arquivar 'feito' com +14 dias se a unidade esta sem motivo (o Mural ainda mostra os
  --    resolvidos de 30 dias, arquivados ou nao). Estacionado nao arquiva.
  update cs_tasks t set archived_at = v_now
  where t.column_status = 'feito' and t.archived_at is null
    and coalesce(t.resolved_at, t.moved_to_column_at) < v_now - interval '14 days'
    and (t.parked_until is null or t.parked_until <= v_now)
    and not exists (select 1 from _m m where m.franchise_id = t.franchise_id and m.top_key is not null);
end $function$;

-- carga inicial: cartao 'caiu' aberto ou fechado nos ultimos 14 dias recebe a base de hoje (a de 28 dias anda devagar)
update public.cs_tasks t set motive_base_value = m.caiu_base_delta, motive_base_metodo = m.caiu_base_metodo
from public.cs_unit_motives() m
where m.franchise_id = t.franchise_id and t.source = 'auto' and t.motive_key = 'caiu'
  and t.motive_base_value is null and m.caiu_base_delta is not null
  and (t.column_status <> 'feito' or t.resolved_at > now() - interval '14 days');
update public.cs_tasks t set espera_base_valor = t.motive_base_value, espera_base_metodo = t.motive_base_metodo
where t.espera_sem_venda is not null and t.espera_base_valor is null and t.motive_base_value is not null;
