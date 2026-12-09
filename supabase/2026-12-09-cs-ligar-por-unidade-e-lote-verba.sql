-- 09/12/2026: duas mudanças nos critérios do Mural do CS, medidas no uso de 08 e 09/12.
-- 1) "Ligar" por UNIDADE: get_cs_mural conta os dias seguidos de "Enviei, sem resposta" da unidade inteira.
--    Antes contava por cartão e cartão novo zerava: Sorocaba Vila Lucy (4 dias), Lapa de Baixo (4) e Santa Isabel (3)
--    seguiam como "mandar mensagem". A ida automática ao Nelson (registrar_cs_conversa, 4º no MESMO cartão) não mudou.
-- 2) Lote de verba fecha sozinho: fecha_quando = 'verba_mes' (marketing_payments do mês do cartão, não recusado).
--    Aplicado aos 5 cartões "Verba de marketing de dezembro" de 08/12.
-- ROLLBACK:
--   \i 2026-12-09-get_cs_mural-ANTES.sql   (função como estava)
--   update cs_tasks set fecha_quando = null where fecha_quando = 'verba_mes';
--   e reaplicar a função e o check de 2026-12-07-cs-lote-fecha-sozinho.sql

alter table public.cs_tasks drop constraint if exists cs_tasks_fecha_quando_check;
alter table public.cs_tasks add constraint cs_tasks_fecha_quando_check
  check (fecha_quando is null or fecha_quando in ('cardapio_ativo', 'pedido_fabrica', 'prazo_entrega', 'verba_mes'));

create or replace function public.cs_fechar_lotes_cumpridos(p_dry_run boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_now timestamptz := now();
  v_out jsonb;
begin
  drop table if exists _cumpridos;
  create temp table _cumpridos on commit drop as
  select t.id, t.franchise_id, t.fecha_quando,
         case t.fecha_quando
           when 'cardapio_ativo' then 'Fechou sozinho: cardápio digital ligado'
           when 'pedido_fabrica' then 'Fechou sozinho: pedido à fábrica em ' ||
             (select to_char(min(po.created_at) at time zone 'America/Sao_Paulo', 'DD/MM') from purchase_orders po
               where po.franchise_id = t.franchise_id and po.created_at > t.created_at and coalesce(po.status, '') <> 'cancelado')
           when 'verba_mes' then 'Fechou sozinho: verba de ' || to_char(t.created_at at time zone 'America/Sao_Paulo', 'MM/YYYY') || ' enviada pela unidade'
           when 'prazo_entrega' then case when fc.has_delivery = false
             then 'Fechou sozinho: unidade não faz entrega (só retirada)'
             else 'Fechou sozinho: prazo de entrega preenchido no Meu robô' end
         end as nota,
         exists (select 1 from cs_worklist_events e
                  where e.franchise_id = t.franchise_id and e.event_type in ('contact', 'meeting')
                    and e.created_at > t.created_at) as cs_falou
    from cs_tasks t
    left join franchise_configurations fc on fc.franchise_evolution_instance_id = t.franchise_id
   where t.source = 'manual' and t.archived_at is null and t.column_status <> 'feito'
     and t.fecha_quando is not null
     and case t.fecha_quando
           when 'cardapio_ativo' then coalesce(fc.cardapio_digital_ativo, false)
           when 'pedido_fabrica' then exists (select 1 from purchase_orders po
                                               where po.franchise_id = t.franchise_id
                                                 and po.created_at > t.created_at and coalesce(po.status, '') <> 'cancelado')
           when 'verba_mes' then exists (select 1 from marketing_payments mp
                                          where mp.franchise_id = t.franchise_id
                                            and mp.reference_month = to_char(t.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM')
                                            and coalesce(mp.status, '') <> 'rejected')
           when 'prazo_entrega' then fc.has_delivery = false
             or (fc.delivery_pricing is not null and exists (
                   select 1 from jsonb_array_elements(coalesce(fc.delivery_pricing->'grupos', '[]'::jsonb)) g,
                                 jsonb_array_elements(coalesce(g->'tipos', '[]'::jsonb)) tp
                    where tp->>'promessa' = 'minutos'))
             or (fc.delivery_pricing is null and coalesce(fc.avg_prep_time_minutes, 0) > 0)
           else false
         end;

  select coalesce(jsonb_agg(jsonb_build_object('task_id', id, 'franquia', franchise_id, 'lote', fecha_quando,
                                                'como', case when cs_falou then 'combinado_feito' else 'resolveu_sozinho' end,
                                                'nota', nota)), '[]'::jsonb)
    into v_out from _cumpridos;

  if not p_dry_run then
    update cs_tasks t set column_status = 'feito',
           closed_reason = case when c.cs_falou then 'combinado_feito' else 'resolveu_sozinho' end,
           resolved_at = v_now, moved_to_column_at = v_now, next_at = null, updated_at = v_now,
           parked_until = null, parked_reason = null, espera_valor = null, espera_sem_venda = null, espera_dias = null
      from _cumpridos c where c.id = t.id;
    insert into cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
    select id, franchise_id, 'auto_resolve', nota, null from _cumpridos;
  end if;
  return v_out;
end;
$function$;

revoke execute on function public.cs_fechar_lotes_cumpridos(boolean) from public, anon, authenticated;

update public.cs_tasks set fecha_quando = 'verba_mes'
 where source = 'manual' and fecha_quando is null and archived_at is null and title ilike 'Verba de marketing de %';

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
  nr as (
    select x.franchise_id,
           count(distinct (x.created_at at time zone 'America/Sao_Paulo')::date)
             filter (where x.event_type in ('contact', 'meeting') and x.outcome = 'nao_respondeu'
                       and x.created_at > coalesce(x.corte, '-infinity'::timestamptz))::int as n
    from (select e.franchise_id, e.event_type, e.outcome, e.created_at,
                 max(e.created_at) filter (where (e.event_type in ('contact', 'meeting') and e.outcome is distinct from 'nao_respondeu')
                                              or e.event_type = 'escalate')
                   over (partition by e.franchise_id) as corte
          from public.cs_worklist_events e
          where e.franchise_id in (select t2.franchise_id from ln l2 join public.cs_tasks t2 on t2.id = l2.task_id)) x
    group by x.franchise_id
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
