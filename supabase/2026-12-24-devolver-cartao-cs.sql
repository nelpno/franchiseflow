-- O dono devolve ao CS um cartão que está "Com o Nelson", com a orientação dele (24/12/2026).
-- Limpa a escalada, o cartão volta para "Falar hoje" e a orientação vira um evento 'note' com o prefixo
-- "Orientação do Nelson: " (o histórico da unidade não mostra o autor; por isso o teto é 970, não 1000).
--
-- A contagem de "Enviei, sem resposta" (cs_sem_resposta_seguidas) já zera no evento 'escalate' que
-- levou o cartão ao dono: ele só volta sozinho depois de outros 4 registros sem resposta.
--
-- ROLLBACK:
--   drop function if exists public.devolver_cs_cartao(uuid, text);

create or replace function public.devolver_cs_cartao(p_task_id uuid, p_orientacao text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid  uuid := (select auth.uid());
  v_now  timestamptz := now();
  v_task public.cs_tasks%rowtype;
  v_txt  text := btrim(coalesce(p_orientacao, ''), E' \t\r\n');
  v_lane text;
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Mural: Só o administrador devolve cartão ao CS' using errcode = '42501';
  end if;
  if char_length(v_txt) < 3 or char_length(v_txt) > 970 then
    raise exception 'Mural: Escreva a orientação com 3 a 970 caracteres' using errcode = '22023';
  end if;

  select * into v_task from public.cs_tasks where id = p_task_id for update;
  if not found then
    raise exception 'Mural: Cartão não encontrado' using errcode = 'P0002';
  end if;
  if v_task.column_status = 'feito' or v_task.archived_at is not null then
    raise exception 'Mural: Este cartão já está fechado' using errcode = '22023';
  end if;
  if v_task.escalated_at is null then
    raise exception 'Mural: Este cartão não está esperando a sua decisão' using errcode = '22023';
  end if;

  -- out_of_rule_since zera para o reconcile não fechar o cartão antes de o CS ler (conta 3 dias de novo)
  update public.cs_tasks
     set escalated_at = null, escalated_note = null,
         column_status = 'a_fazer', next_at = null,
         parked_until = null, parked_reason = null,
         espera_valor = null, espera_sem_venda = null, espera_dias = null,
         out_of_rule_since = null,
         moved_to_column_at = v_now, updated_at = v_now
   where id = v_task.id;

  insert into public.cs_worklist_events (task_id, franchise_id, event_type, note, created_by)
  values (v_task.id, v_task.franchise_id, 'note', 'Orientação do Nelson: ' || v_txt, v_uid);

  -- acordo "*" segura cartão automático com o dono mesmo sem escalada: melhor recusar que sumir da lista
  select l.lane into v_lane from public.cs_card_lanes() l where l.task_id = v_task.id;
  if v_lane is distinct from 'falar_hoje' then
    raise exception 'Mural: Este cartão continuaria com você (acordo ativo com a unidade). Encerre o cartão ou revise o acordo' using errcode = '22023';
  end if;

  return jsonb_build_object('task_id', v_task.id, 'lane', v_lane);
end;
$function$;

revoke execute on function public.devolver_cs_cartao(uuid, text) from public, anon;
grant execute on function public.devolver_cs_cartao(uuid, text) to authenticated;
