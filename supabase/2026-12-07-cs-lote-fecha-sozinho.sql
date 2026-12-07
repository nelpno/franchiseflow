-- 2026-12-07: pedido em lote do Nelson (cartão manual) fecha sozinho quando a unidade cumpre.
-- Medido em 07/12: 37 de 41 cartões manuais em "Falar hoje" nunca tocados; 9 de 13 do cardápio já ligados.
-- Condições (cs_tasks.fecha_quando):
--   cardapio_ativo  = franchise_configurations.cardapio_digital_ativo
--   pedido_fabrica  = purchase_orders não cancelado criado depois do cartão
--   prazo_entrega   = sem entrega, ou "Em até X min" no frete estruturado, ou avg_prep_time_minutes > 0 no legado
-- Fecha como 'combinado_feito' se o CS falou com a unidade depois do cartão; senão 'resolveu_sozinho'.
-- ROLLBACK:
--   select cron.unschedule('cs-lotes-fecha-sozinho');
--   drop function public.cs_fechar_lotes_cumpridos(boolean);
--   alter table public.cs_tasks drop column fecha_quando;
--   (reabrir os fechados: update cs_tasks set column_status='a_fazer', closed_reason=null, resolved_at=null
--    where id in (select task_id from cs_worklist_events where event_type='auto_resolve' and note like 'Fechou sozinho:%'));

alter table public.cs_tasks add column if not exists fecha_quando text
  check (fecha_quando is null or fecha_quando in ('cardapio_ativo', 'pedido_fabrica', 'prazo_entrega'));

update public.cs_tasks set fecha_quando = case title
    when 'Oferecer o cardápio digital' then 'cardapio_ativo'
    when 'Sem pedido na fábrica há mais de 5 semanas' then 'pedido_fabrica'
    when 'Preencher o prazo de entrega no Meu robô' then 'prazo_entrega' end
 where source = 'manual' and fecha_quando is null
   and title in ('Oferecer o cardápio digital', 'Sem pedido na fábrica há mais de 5 semanas', 'Preencher o prazo de entrega no Meu robô');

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

-- LIGAR (depois do OK do Nelson à prévia): de hora em hora, das 7h às 20h de Brasília (10 a 23 UTC)
-- select public.cs_fechar_lotes_cumpridos(false);
-- select cron.schedule('cs-lotes-fecha-sozinho', '5 10-23 * * *', 'select public.cs_fechar_lotes_cumpridos(false);');
