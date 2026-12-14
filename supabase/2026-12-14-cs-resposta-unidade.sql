-- 14/12/2026 (print do Celso, Jd. Duprat): resposta da unidade no WhatsApp corta o "Ligar" + Ficha sabe do cartão de tráfego.
-- 1) cs_worklist_events aceita event_type 'resposta' (gravado por cs-celso/resposta-unidade/detectar.mjs, created_by null).
-- 2) get_cs_mural: 'resposta' corta sem_resposta_seguidas e sem_resposta_venceu.
-- 3) get_unit_360: open_tasks ganha signal_key e out_of_rule_since (UnidadeHeader esconde o DESTAQUE com cartão de tráfego).
-- ROLLBACK: docs/db-backups/get_cs_mural.2026-12-14-antes.sql e get_unit_360.2026-12-14-antes.sql; a constraint volta
--   depois de apagar os eventos 'resposta' (ordem do Nelson).
alter table public.cs_worklist_events drop constraint cs_worklist_events_event_type_check;
alter table public.cs_worklist_events add constraint cs_worklist_events_event_type_check
  check (event_type = any (array['contact','meeting','note','resolve','reopen','move','auto_open','auto_resolve','escalate','park','resposta']));

CREATE OR REPLACE FUNCTION public.get_cs_mural()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_hoje date := public.cs_hoje();
  v_out  jsonb;
begin
  if not coalesce((select public.is_cs_or_admin()), false) then
    raise exception 'Mural: sem permissão' using errcode = '42501';
  end if;

  with
  ln as (select * from public.cs_card_lanes()),
  mm as (select * from public.cs_unit_motives()),
  -- 09/12/2026: "Enviei, sem resposta" contado POR UNIDADE e por dia (antes por cartão: cartão novo zerava a conta
  -- e unidade com 4-5 mensagens sem resposta nunca virava "Ligar"). Corta quando a unidade respondeu ou foi ao Nelson.
  -- 14/12/2026: 'resposta' = a unidade respondeu no WhatsApp (gravado pelo cs-celso/resposta-unidade/detectar.mjs);
  -- corta a conta e o "sem resposta no prazo" (o Celso marca "Enviei, sem resposta" na hora de mandar e não volta).
  nr as (
    select x.franchise_id,
           count(distinct (x.created_at at time zone 'America/Sao_Paulo')::date)
             filter (where x.event_type in ('contact', 'meeting') and x.outcome = 'nao_respondeu'
                       and x.created_at > coalesce(x.corte, '-infinity'::timestamptz))::int as n,
           min(x.created_at) filter (where x.event_type in ('contact', 'meeting') and x.outcome = 'nao_respondeu'
                       and x.created_at > coalesce(x.corte, '-infinity'::timestamptz)) as desde
    from (select e.franchise_id, e.event_type, e.outcome, e.created_at,
                 max(e.created_at) filter (where (e.event_type in ('contact', 'meeting') and e.outcome is distinct from 'nao_respondeu')
                                              or e.event_type in ('escalate', 'resposta'))
                   over (partition by e.franchise_id) as corte
          from public.cs_worklist_events e
          where e.franchise_id in (select t2.franchise_id from ln l2 join public.cs_tasks t2 on t2.id = l2.task_id)) x
    group by x.franchise_id
  ),
  -- 09/12/2026 (Celso): "Ligar" também quando a unidade não respondeu no prazo de volta que ele escolheu ao registrar
  -- (última conversa da unidade = "Enviei, sem resposta" e o "volta em" já chegou).
  ult as (
    select distinct on (e.franchise_id) e.franchise_id, e.outcome, e.next_at, e.created_at
    from public.cs_worklist_events e
    where e.event_type in ('contact', 'meeting') and e.created_by is not null
      and e.franchise_id in (select t3.franchise_id from ln l3 join public.cs_tasks t3 on t3.id = l3.task_id)
      -- foi ao Nelson ou algum cartão da unidade fechou depois desse contato = não pede mais ligação (revisão 09/12)
      and not exists (select 1 from public.cs_worklist_events x where x.franchise_id = e.franchise_id
                        and x.event_type in ('escalate', 'resolve', 'auto_resolve', 'resposta') and x.created_at > e.created_at)
    order by e.franchise_id, e.created_at desc
  ),
  meses as (select array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto',
                         'setembro','outubro','novembro','dezembro'] as nomes),
  cards as (
    select
      l.lane, l.lane_since, l.volta_vencida, l.motive_rank, t.created_at as t_created, r.risco_mes, t.out_of_rule_since as t_oor,
      jsonb_build_object(
        'id', t.id,
        'franchise_id', t.franchise_id,
        'franchise_name', f.name,
        'owner_name', f.owner_name,
        'phone', nullif(regexp_replace(coalesce(nullif(f.phone_number, ''), nullif(fc.personal_phone_for_summary, '')), '\D', '', 'g'), ''),
        'lane', l.lane,
        'lane_since', l.lane_since,
        'volta_vencida', l.volta_vencida,
        'source', t.source,
        'column_status', t.column_status,
        'motive_key', coalesce(t.motive_key, case when t.source = 'manual' then 'manual' end),
        'motive_evidence', t.motive_evidence,
        'title', t.title,
        'description', t.description,
        'rev_month_before', t.rev_month_before,
        'baseline_rev_day', t.baseline_rev_day,
        'rev_mtd', m.rev_mtd,
        'rev_delta_pct', m.rev_delta_pct,
        'rede_delta_pct', m.rede_delta_pct,
        'days_since_last_sale', m.days_since_last_sale,
        'next_at', t.next_at,
        'moved_to_column_at', t.moved_to_column_at,
        'created_at', t.created_at,
        'resolved_at', t.resolved_at,
        'closed_reason', t.closed_reason,
        'escalated_at', t.escalated_at,
        'escalated_note', t.escalated_note,
        'parked_until', t.parked_until,
        'parked_reason', t.parked_reason,
        'reopen_count', t.reopen_count,
        'last_closed_reason', t.last_closed_reason,
        'last_closed_at', t.last_closed_at,
        'assignee_name', pa.full_name,
        'agreement', m.agreement,
        'base_mes', r.base_mes,
        'rev_28d', m.rev_28d,
        'ritmo_mes', r.ritmo_mes,
        'risco_mes', r.risco_mes,
        'out_of_rule_since', t.out_of_rule_since,
        'top_motivo_key', m.top_key,
        'top_motivo_texto', m.top_text,
        'hoje_motivo', (select x->>'text' from jsonb_array_elements(coalesce(m.motives, '[]'::jsonb)) x
                         where x->>'key' = t.motive_key and not coalesce((x->>'blocked')::boolean, false) limit 1),
        'hoje_queda_pct', m.caiu_base_delta,
        'hoje_queda_metodo', m.caiu_base_metodo,
        'sem_resposta_seguidas', coalesce(nr.n, 0),
        'sem_resposta_venceu', coalesce(ult.outcome = 'nao_respondeu' and ult.next_at <= v_hoje, false),
        'sem_resposta_em', case when ult.outcome = 'nao_respondeu' then coalesce(nr.desde, ult.created_at) end,
        'alarms', coalesce((
            select jsonb_agg(x.txt order by x.o)
            from (
              select (a.elem->>'text') || case when (a.elem->>'blocked')::boolean then ' (tem acordo)' else '' end as txt, a.ord as o
                from jsonb_array_elements(coalesce(m.motives, '[]'::jsonb)) with ordinality as a(elem, ord)
              union all
              select 'Verba de ' || (select nomes[extract(month from v_hoje)::int] from meses) || ' não paga', 100
               where m.franchise_id is not null and not m.mkt_paid and not m.nova_trilha
              union all
              select 'Mensalidade vencida', 101 where coalesce(m.sub_overdue, false)
            ) x), '[]'::jsonb),
        'last_event', (
            select jsonb_build_object('event_type', e.event_type, 'channel', e.channel, 'outcome', e.outcome,
                                      'note', e.note, 'commitment', e.commitment, 'next_at', e.next_at,
                                      'drive_url', e.drive_url, 'created_at', e.created_at,
                                      'author_name', coalesce(pe.full_name, case when e.created_by is null then 'Sistema' end))
            from public.cs_worklist_events e
            left join public.profiles pe on pe.id = e.created_by
            where e.task_id = t.id
            order by e.created_at desc
            limit 1)
      ) as card,
      t.rev_month_before
    from ln l
    join public.cs_tasks t on t.id = l.task_id
    left join public.franchises f on f.evolution_instance_id = t.franchise_id
    left join public.franchise_configurations fc on fc.franchise_evolution_instance_id = t.franchise_id
    left join mm m on m.franchise_id = t.franchise_id
    left join public.profiles pa on pa.id = t.assignee
    left join nr on nr.franchise_id = t.franchise_id
    left join ult on ult.franchise_id = t.franchise_id
    left join lateral (
      select b.base_mes, b.ritmo_mes,
             case when b.base_mes > 0 and b.ritmo_mes is not null
                  then greatest(0, b.base_mes - b.ritmo_mes) end as risco_mes
      from (select round(coalesce(t.rev_month_before, m.rev_month_before)) as base_mes,
                   round(m.rev_28d * 30 / 28.0) as ritmo_mes) b
    ) r on true
  )
  select jsonb_build_object(
    'hoje', v_hoje,
    'cards', coalesce((
        select jsonb_agg(c.card order by
          case c.lane when 'falar_hoje' then 1 when 'esperando' then 2 when 'com_nelson' then 3
                      when 'estacionado' then 4 else 5 end,
          case when c.lane = 'falar_hoje' then (c.t_oor is not null)::int end,
          case when c.lane = 'falar_hoje' then c.risco_mes end desc nulls last,
          case when c.lane = 'falar_hoje' then (not c.volta_vencida)::int end,
          case when c.lane = 'falar_hoje' then c.motive_rank end,
          case when c.lane = 'falar_hoje' then c.rev_month_before end desc nulls last,
          case when c.lane = 'esperando' then c.lane_since end,
          case when c.lane = 'resolvidos' then c.lane_since end desc,
          c.t_created)
        from cards c), '[]'::jsonb),
    'counts', jsonb_build_object(
        'falar_hoje',       (select count(*) from cards where lane = 'falar_hoje'),
        'esperando',        (select count(*) from cards where lane = 'esperando'),
        'com_nelson',       (select count(*) from cards where lane = 'com_nelson'),
        'estacionado',      (select count(*) from cards where lane = 'estacionado'),
        'resolvidos',       (select count(*) from cards where lane = 'resolvidos'
                               and coalesce(card->>'closed_reason', '') <> 'resolveu_sozinho'),
        'resolveu_sozinho', (select count(*) from cards where lane = 'resolvidos'
                               and card->>'closed_reason' = 'resolveu_sozinho'))
  ) into v_out;

  return v_out;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_unit_360(p_evo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not coalesce((select public.is_cs_or_admin()) or (select public.is_admin_or_manager()), false) then
    return null;
  end if;
  if p_evo is null or btrim(p_evo) = '' then
    return null;
  end if;

  return (
    select z.r from (
  with
  d as (
    select x.hoje,
           date_trunc('month', x.hoje)::date as mes_ini,
           (date_trunc('month', x.hoje) - interval '1 month')::date as ant_ini,
           (x.hoje - interval '1 month')::date as ant_fim,
           date_trunc('week', x.hoje)::date as semana_ini,
           to_char(x.hoje, 'YYYY-MM') as mkt_mes,
           case when extract(day from x.hoje)
                     > extract(day from (date_trunc('month', x.hoje) + interval '1 month - 1 day')) - 5
                then to_char(x.hoje + interval '1 month', 'YYYY-MM')
                else to_char(x.hoje, 'YYYY-MM') end as mkt_alvo
    from (select (now() at time zone 'America/Sao_Paulo')::date as hoje) x
  ),
  u as (
    select f.evolution_instance_id as fid, f.id as uuid, f.name, f.owner_name, f.city, f.state_uf::text as uf,
           f.status, coalesce(f.is_test, false) as is_test, f.created_at,
           nullif(regexp_replace(coalesce(nullif(f.phone_number, ''), nullif(fc.personal_phone_for_summary, '')), '\D', '', 'g'), '') as phone
    from public.franchises f
    left join public.franchise_configurations fc on fc.franchise_evolution_instance_id = f.evolution_instance_id
    where f.evolution_instance_id = p_evo
  ),
  sv as (
    select
      coalesce(sum(s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0))
               filter (where s.sale_date >= d.mes_ini and s.sale_date <= d.hoje), 0) as rev_mtd,
      coalesce(sum(s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0))
               filter (where s.sale_date >= d.ant_ini and s.sale_date <= d.ant_fim), 0) as rev_prev_same,
      (count(*) filter (where s.sale_date >= d.mes_ini and s.sale_date <= d.hoje))::int as sales_mtd
    from d
    left join public.sales s on s.franchise_id = p_evo and s.sale_date >= d.ant_ini and s.sale_date <= d.hoje
    group by d.hoje
  ),
  ult as (
    select max(s.sale_date) as last_sale
    from public.sales s, d
    where s.franchise_id = p_evo and s.sale_date <= d.hoje
  ),
  sem as (
    select g.ini::date as ini,
           coalesce(sum(s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0)), 0) as valor,
           count(s.id)::int as vendas
    from d
    cross join generate_series((d.semana_ini - 77)::timestamp, d.semana_ini::timestamp, interval '7 days') as g(ini)
    left join public.sales s
      on s.franchise_id = p_evo
     and s.sale_date >= g.ini::date and s.sale_date < g.ini::date + 7 and s.sale_date <= d.hoje
    group by g.ini
  ),
  bot as (
    select
      (select count(distinct b.contact_phone)::int from public.vw_bot_conversations b
        where b.franchise_id = p_evo and b.started_at >= now() - interval '7 days') as people_7d,
      (select (max(b.started_at) at time zone 'America/Sao_Paulo')::date from public.vw_bot_conversations b
        where b.franchise_id = p_evo) as last_bot
  ),
  bot_rede as (
    select percentile_cont(0.5) within group (order by n) as mediana
    from (
      select f.evolution_instance_id,
             (select count(distinct b.contact_phone) from public.vw_bot_conversations b
               where b.franchise_id = f.evolution_instance_id and b.started_at >= now() - interval '7 days') as n
      from public.franchises f
      where f.status = 'active' and not coalesce(f.is_test, false)
    ) t
  ),
  cli as (
    select count(*)::int as buyers,
           (count(*) filter (where c.purchase_count >= 2))::int as repeat_buyers
    from public.contacts c
    where c.franchise_id = p_evo and c.purchase_count >= 1
  ),
  cli_rede as (
    select round(avg(100.0 * hc.repeat_buyers / hc.buyers), 1) as top_repeat_rate_pct
    from (
      select hc.*, ntile(4) over (order by coalesce((hc.signals->>'revenue_30d')::numeric, 0) desc) as q
      from public.franchise_health_cache hc
      where hc.buyers >= 20
    ) hc
    where hc.q = 1
  ),
  acoes as (
    select (count(*) filter (where ca.status = 'sent' and ca.action_date > d.hoje - 7))::int as sent_7d,
           max(ca.action_date) filter (where ca.status = 'sent') as last_sent
    from d
    left join public.contact_actions ca on ca.franchise_id = p_evo
    group by d.hoje
  ),
  acoes_rede as (
    select count(*)::int as top_n,
           (count(*) filter (where exists (
              select 1 from public.contact_actions ca, d
               where ca.franchise_id = hc.franchise_id and ca.status = 'sent' and ca.action_date > d.hoje - 7)))::int as top_usam
    from (
      select hc.franchise_id, ntile(4) over (order by coalesce((hc.signals->>'revenue_30d')::numeric, 0) desc) as q
      from public.franchise_health_cache hc
    ) hc
    where hc.q = 1
  ),
  mkt as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'month', mp.reference_month, 'amount', mp.amount, 'status', mp.status,
             'campaign_raised_at', mp.campaign_raised_at) order by mp.reference_month desc), '[]'::jsonb) as meses
    from public.marketing_payments mp, d
    where mp.franchise_id = p_evo
      and mp.reference_month >= to_char(d.hoje - interval '4 months', 'YYYY-MM')
  ),
  pos as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', x.id, 'ordered_at', x.ordered_at, 'status', x.status,
             'total_amount', x.total_amount, 'delivered_at', x.delivered_at) order by x.ordered_at desc), '[]'::jsonb) as ultimos,
           -- último pedido que valeu (cancelado não conta como "último pedido")
           (select jsonb_build_object(
                     'id', pu.id, 'ordered_at', pu.ordered_at, 'status', pu.status,
                     'total_amount', pu.total_amount, 'delivered_at', pu.delivered_at)
              from public.purchase_orders pu
             where pu.franchise_id = p_evo and pu.status <> 'cancelado'
             order by pu.ordered_at desc nulls last
             limit 1) as ultimo
    from (
      select p.id, p.ordered_at, p.status, p.total_amount, p.delivered_at
      from public.purchase_orders p
      where p.franchise_id = p_evo
      order by p.ordered_at desc
      limit 5
    ) x
  ),
  pend as (
    select count(*)::int as n from public.purchase_orders p where p.franchise_id = p_evo and p.status = 'pendente'
  ),
  tasks as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'title', t.title, 'column_status', t.column_status, 'source', t.source,
             'assignee', t.assignee, 'assignee_name', pr.full_name, 'priority', t.priority,
             'moved_to_column_at', t.moved_to_column_at, 'parked_until', t.parked_until,
             'created_at', t.created_at, 'signal_key', t.signal_key, 'out_of_rule_since', t.out_of_rule_since)
             order by t.moved_to_column_at desc), '[]'::jsonb) as abertos
    from public.cs_tasks t
    left join public.profiles pr on pr.id = t.assignee
    where t.franchise_id = p_evo and t.archived_at is null and t.column_status <> 'feito'
  ),
  tasks_feitas as (
    select count(*)::int as n from public.cs_tasks t where t.franchise_id = p_evo and t.column_status = 'feito'
  ),
  eventos as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', e.id, 'task_id', e.task_id, 'event_type', e.event_type, 'note', e.note,
             'created_at', e.created_at, 'created_by_name', e.autor) order by e.created_at desc), '[]'::jsonb) as ultimos
    from (
      select ev.id, ev.task_id, ev.event_type, ev.note, ev.created_at, pr.full_name as autor
      from public.cs_worklist_events ev
      left join public.profiles pr on pr.id = ev.created_by
      where ev.franchise_id = p_evo
      order by ev.created_at desc
      limit 10
    ) e
  )
  select jsonb_build_object(
    'franchise_id', u.fid,
    'franchise_uuid', u.uuid,
    'franchise_name', u.name,
    'owner_name', u.owner_name,
    'phone', u.phone,
    'city', u.city,
    'state_uf', u.uf,
    'status', u.status,
    'is_test', u.is_test,
    'created_at', u.created_at,
    'age_days', (d.hoje - (u.created_at at time zone 'America/Sao_Paulo')::date),
    'is_new', (d.hoje - (u.created_at at time zone 'America/Sao_Paulo')::date) < 60,
    'today', d.hoje,
    'health', jsonb_build_object(
      'tier', hc.tier, 'flags', coalesce(hc.flags, '[]'::jsonb), 'is_standout', hc.is_standout,
      'signals', hc.signals, 'computed_at', hc.computed_at),
    'sales', jsonb_build_object(
      'rev_mtd', sv.rev_mtd,
      'rev_prev_same', sv.rev_prev_same,
      'rev_delta_pct', case when sv.rev_prev_same >= 3000
                            then round(100.0 * (sv.rev_mtd - sv.rev_prev_same) / sv.rev_prev_same, 1) end,
      'sales_mtd', sv.sales_mtd,
      'last_sale_date', ult.last_sale,
      'days_since_last_sale', d.hoje - ult.last_sale,
      'weeks', (select jsonb_agg(jsonb_build_object('week_start', sem.ini, 'revenue', sem.valor, 'sales', sem.vendas) order by sem.ini) from sem)),
    'bot', jsonb_build_object(
      'people_7d', bot.people_7d,
      'last_conversation_date', bot.last_bot,
      'days_since_last_conversation', d.hoje - bot.last_bot,
      'network_median_people_7d', (select round(mediana::numeric, 0) from bot_rede)),
    'customers', jsonb_build_object(
      'buyers', cli.buyers,
      'repeat_buyers', cli.repeat_buyers,
      'repeat_rate_pct', case when cli.buyers >= 20 then round(100.0 * cli.repeat_buyers / cli.buyers, 1) end,
      'top_quartile_repeat_rate_pct', (select top_repeat_rate_pct from cli_rede)),
    'daily_actions', jsonb_build_object(
      'sent_7d', acoes.sent_7d,
      'last_sent_date', acoes.last_sent,
      'top_quartile_units', (select top_n from acoes_rede),
      'top_quartile_using', (select top_usam from acoes_rede)),
    'marketing', jsonb_build_object(
      'calendar_month', d.mkt_mes,
      'target_month', d.mkt_alvo,
      'months', mkt.meses),
    'purchase_orders', jsonb_build_object(
      'pending_count', pend.n,
      'last', pos.ultimo,
      'days_since_last', d.hoje - ((pos.ultimo ->> 'ordered_at')::timestamptz at time zone 'America/Sao_Paulo')::date,
      'recent', pos.ultimos),
    'subscription', (select jsonb_build_object(
      'subscription_status', ss.subscription_status, 'payment_status', ss.current_payment_status,
      'due_date', ss.current_payment_due_date, 'value', ss.current_payment_value,
      'payment_url', ss.current_payment_url, 'last_synced_at', ss.last_synced_at)
      from public.system_subscriptions ss where ss.franchise_id = p_evo),
    'onboarding', (select jsonb_build_object('status', ob.status, 'pct', ob.completion_percentage, 'approved_at', ob.approved_at)
      from public.onboarding_checklists ob where ob.franchise_id = p_evo),
    'cs', jsonb_build_object(
      'open_tasks', tasks.abertos,
      'resolved_count', tasks_feitas.n,
      'recent_events', eventos.ultimos)
  )
  from u
  cross join d
  cross join sv
  cross join ult
  cross join bot
  cross join cli
  cross join acoes
  cross join mkt
  cross join pos
  cross join pend
  cross join tasks
  cross join tasks_feitas
  cross join eventos
  left join public.franchise_health_cache hc on hc.franchise_id = u.fid
    ) z(r)
  );
end;
$function$
;

-- 4) revisão GPT-6.3 Astra (14/12): unicidade da resposta gravada (o detector usa ON CONFLICT DO NOTHING)
create unique index if not exists cs_worklist_events_resposta_uniq on public.cs_worklist_events (franchise_id, created_at) where event_type = 'resposta';
