-- 01/12/2026 · Celso (Jardim Ipê): "registro a conversa e o cartão não sai de Falar hoje".
-- Causa: a tela junta os cartões abertos da unidade em um só (juntarPorUnidade, 18/11), mas
-- registrar_cs_conversa só remarcava o cartão clicado. O outro (automático, volta vencida em 19/11)
-- seguia em "Falar hoje" e puxava o cartão juntado para lá.
-- Conserto: conversa com a unidade (vai fazer, recusou, sem resposta) remarca também os outros
-- cartões abertos dela que voltariam antes. Resolvido e causa conhecida seguem só no cartão clicado.
-- Não mexe em cartão estacionado nem com o Nelson. Fora isso, a função é a mesma de antes.
-- ROLLBACK: node supabase/cs-cockpit/_aplica-lf.mjs docs/db-backups/registrar_cs_conversa.2026-12-01-antes.sql
--   (o conserto retroativo do fim tocou só o cartão automático do Jardim Ipê 9dfd29dd: next_at 19/11 -> 04/12)
CREATE OR REPLACE FUNCTION public.registrar_cs_conversa(p_franchise_id text, p_task_id uuid, p_channel text, p_outcome text, p_commitment text DEFAULT NULL::text, p_next_at date DEFAULT NULL::date, p_note text DEFAULT NULL::text, p_drive_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid   uuid := (select auth.uid());
  v_hoje  date := (now() at time zone 'America/Sao_Paulo')::date;
  v_now   timestamptz := now();
  v_fid   text := nullif(trim(p_franchise_id), '');
  v_task  public.cs_tasks%rowtype;
  v_note  text := nullif(trim(p_note), '');
  v_comm  text := nullif(trim(p_commitment), '');
  v_url   text := nullif(trim(p_drive_url), '');
  v_type  text;
  v_next  date;
  v_ev    uuid;
  v_lane  text := null;
  v_seg   int := 0;
begin
  if not coalesce((select public.is_cs_or_admin()), false) then
    raise exception 'Mural: Sem permissão para registrar conversa' using errcode = '42501';
  end if;
  if p_channel is null or p_channel not in ('mensagem', 'ligacao', 'reuniao') then
    raise exception 'Mural: Canal inválido: use mensagem, ligacao ou reuniao' using errcode = '22023';
  end if;
  if p_outcome is null or p_outcome not in ('vai_fazer', 'recusou', 'nao_respondeu', 'causa_conhecida', 'resolvido') then
    raise exception 'Mural: Resultado inválido: use vai_fazer, recusou, nao_respondeu, causa_conhecida ou resolvido' using errcode = '22023';
  end if;
  if p_outcome = 'causa_conhecida' and char_length(coalesce(v_comm, '')) < 3 then
    raise exception 'Mural: Escreva a causa (aparece no cartão)' using errcode = '22023';
  end if;
  if p_outcome = 'causa_conhecida' and p_next_at > v_hoje + 183 then
    raise exception 'Mural: Rever em no máximo 6 meses' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 1000 then
    raise exception 'Mural: Nota com mais de 1000 caracteres' using errcode = '22023';
  end if;
  if char_length(coalesce(v_comm, '')) > 300 then
    raise exception 'Mural: Combinado com mais de 300 caracteres' using errcode = '22023';
  end if;
  if v_url is not null and (v_url !~* '^https://' or char_length(v_url) > 500) then
    raise exception 'Mural: Link da reunião precisa começar com https://' using errcode = '22023';
  end if;
  if p_next_at is not null and p_next_at < v_hoje then
    raise exception 'Mural: A data de voltar não pode ser no passado' using errcode = '22023';
  end if;

  if p_task_id is not null then
    select * into v_task from public.cs_tasks where id = p_task_id;
    if not found then
      raise exception 'Mural: Cartão não encontrado' using errcode = 'P0002';
    end if;
    if v_fid is not null and v_task.franchise_id is distinct from v_fid then
      raise exception 'Mural: O cartão é de outra unidade' using errcode = '22023';
    end if;
    v_fid := v_task.franchise_id;
  else
    if v_fid is null then
      raise exception 'Mural: Informe a unidade ou o cartão' using errcode = '22023';
    end if;
    -- cartao aberto da unidade: o automatico primeiro, depois o mexido mais recente
    select * into v_task from public.cs_tasks
     where franchise_id = v_fid and archived_at is null and column_status <> 'feito'
     order by (source = 'auto') desc, moved_to_column_at desc
     limit 1;
  end if;

  -- unidade so e obrigatoria sem cartao (cartao manual pode nao ter unidade — conserto M2)
  if v_task.id is null
     and (v_fid is null or not exists (select 1 from public.franchises f where f.evolution_instance_id = v_fid)) then
    raise exception 'Mural: Unidade não encontrada' using errcode = 'P0002';
  end if;

  v_type := case when p_channel = 'reuniao' then 'meeting' else 'contact' end;
  v_next := case when p_outcome = 'resolvido' then null
                 else coalesce(p_next_at, v_hoje + case p_outcome when 'causa_conhecida' then 30
                                                                  when 'nao_respondeu' then 3 else 7 end) end;

  insert into public.cs_worklist_events
    (task_id, franchise_id, event_type, note, created_by, channel, outcome, commitment, next_at, drive_url)
  values
    (v_task.id, v_fid, v_type, v_note, v_uid, p_channel, p_outcome, v_comm, v_next, v_url)
  returning id into v_ev;

  if v_task.id is not null and v_task.column_status <> 'feito' then
    if p_outcome = 'resolvido' then
      update public.cs_tasks
         set column_status = 'feito', closed_reason = 'resolvido', resolved_at = v_now,
             moved_to_column_at = v_now, next_at = null, updated_at = v_now,
             parked_until = case when espera_sem_venda is not null then null else parked_until end,
             parked_reason = case when espera_sem_venda is not null then null else parked_reason end,
             espera_valor = null, espera_sem_venda = null, espera_dias = null
       where id = v_task.id;
      v_lane := 'resolvidos';
    else
      update public.cs_tasks
         set column_status = 'aguardando_retorno', next_at = v_next,
             moved_to_column_at = v_now, updated_at = v_now,
             parked_until = case when p_outcome = 'causa_conhecida'
                                 then (v_next::timestamp at time zone 'America/Sao_Paulo')
                                 when espera_sem_venda is not null then null else parked_until end,
             parked_reason = case when p_outcome = 'causa_conhecida' then v_comm
                                  when espera_sem_venda is not null then null else parked_reason end,
             espera_valor = case when p_outcome = 'causa_conhecida' then motive_value end,
             espera_dias = case when p_outcome = 'causa_conhecida'
                                then coalesce((select (c.signals->>'days_since_last_sale')::int
                                                 from public.franchise_health_cache c
                                                where c.franchise_id = cs_tasks.franchise_id), 0) end,
             espera_sem_venda = case when p_outcome = 'causa_conhecida' then true end
       where id = v_task.id;
      -- 01/12/2026: a conversa é com a unidade; os outros cartões abertos dela que voltariam antes vão para a mesma data
      if p_outcome in ('vai_fazer', 'recusou', 'nao_respondeu') and v_fid is not null then
        update public.cs_tasks o
           set column_status = 'aguardando_retorno', next_at = v_next,
               moved_to_column_at = v_now, updated_at = v_now
         where o.franchise_id = v_fid and o.id <> v_task.id
           and o.archived_at is null and o.column_status <> 'feito'
           and o.escalated_at is null
           and (o.parked_until is null or o.parked_until <= v_now)
           and (o.column_status <> 'aguardando_retorno' or o.next_at is null or o.next_at < v_next);
      end if;
      v_lane := case when p_outcome = 'causa_conhecida' then 'estacionado'
                     when v_next > v_hoje then 'esperando' else 'falar_hoje' end;
      if p_outcome = 'nao_respondeu' then
        v_seg := public.cs_sem_resposta_seguidas(v_task.id);
        if v_seg >= 4 and v_task.escalated_at is null then
          update public.cs_tasks
             set escalated_at = v_now,
                 escalated_note = 'Sistema: ' || v_seg || ' registros seguidos de "Enviei, sem resposta" neste cartão. Decidir o próximo passo.',
                 updated_at = v_now
           where id = v_task.id;
          insert into public.cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
          values (v_task.id, v_fid, 'escalate',
                  'Vai para o Nelson sozinho: ' || v_seg || 'º "Enviei, sem resposta" seguido neste cartão', null);
          v_lane := 'com_nelson';
        end if;
      end if;
    end if;
  end if;

  return jsonb_build_object('event_id', v_ev, 'task_id', v_task.id, 'franchise_id', v_fid,
                            'next_at', v_next, 'lane', v_lane, 'sem_resposta_seguidas', v_seg);
end;
$function$;

-- Conserta as unidades que já ficaram presas assim (registro no outro cartão depois da volta vencida deste)
update public.cs_tasks o
   set column_status = 'aguardando_retorno', next_at = x.next_at, moved_to_column_at = now(), updated_at = now()
  from (select distinct on (t.franchise_id) t.franchise_id, t.id, t.next_at, t.moved_to_column_at
          from public.cs_tasks t
         where t.archived_at is null and t.column_status = 'aguardando_retorno' and t.next_at > (now() at time zone 'America/Sao_Paulo')::date
           and t.parked_until is null and t.escalated_at is null
         order by t.franchise_id, t.moved_to_column_at desc) x
 where o.franchise_id = x.franchise_id and o.id <> x.id
   and o.archived_at is null and o.column_status <> 'feito' and o.escalated_at is null
   and (o.parked_until is null or o.parked_until <= now())
   and o.moved_to_column_at < x.moved_to_column_at
   and (o.column_status <> 'aguardando_retorno' or o.next_at is null or o.next_at < x.next_at)
   and exists (select 1 from public.cs_worklist_events e where e.task_id = x.id and e.created_by is not null
                 and e.outcome in ('vai_fazer', 'recusou', 'nao_respondeu') and e.created_at >= x.moved_to_column_at - interval '1 minute');
