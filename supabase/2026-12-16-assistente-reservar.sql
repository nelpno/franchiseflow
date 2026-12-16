-- Nonna (Edge assistente-franqueada): limites só contra uso ANORMAL, no lugar do limite de 40 perguntas/dia
-- (Nelson, 16/12/2026: "tira o limite de 40, deixa apenas limites que evitem qualquer coisa anormal e brechas").
--
-- A Edge chama esta função ANTES da IA. Ela trava por usuário (advisory lock), conta as perguntas recentes e, se
-- estiver tudo normal, já grava a linha da pergunta em assistente_log com erro = 'em andamento' (a Edge completa a
-- mesma linha no fim). Contar e reservar na mesma transação fecha a brecha de disparar muitas chamadas juntas:
-- sem a trava, todas leriam "0 perguntas" antes de a primeira gravar.
-- Limite nulo = sem limite (a Edge manda limites altos para a equipe Maxi). Bloqueio grava uma linha 'bloqueio: <motivo>' no máximo a cada 10 min
-- por usuário (para a equipe ver sem que um ataque encha a tabela); essas linhas não contam como pergunta.
-- Só a service role executa (a Edge); franqueada não chama direto.
--
-- ROLLBACK:
--   drop function if exists public.assistente_reservar(uuid, text, text, text, int, int, int, int);
--   drop index if exists public.assistente_log_user_created;
--   (e voltar a Edge para a versão anterior: git revert do commit que a usa)

create index if not exists assistente_log_user_created on public.assistente_log (user_id, created_at desc);

create or replace function public.assistente_reservar(
  p_user uuid, p_evo text, p_pergunta text, p_modelo text,
  p_max_andamento int, p_max_minuto int, p_max_hora int, p_max_dia int
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inicio_dia timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo';
  v_andamento int;
  v_minuto int;
  v_hora int;
  v_dia int;
  v_motivo text;
  v_id uuid;
begin
  if p_user is null then
    raise exception 'assistente_reservar: sem usuário' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('assistente_reservar:' || p_user::text, 0));
  -- Pergunta cuja Edge caiu no meio (timeout da plataforma, deploy) não fica "em andamento" para sempre.
  update assistente_log set erro = 'interrompida (sem resposta)'
   where user_id = p_user and erro = 'em andamento' and created_at < now() - interval '10 minutes';

  select count(*) filter (where erro = 'em andamento' and created_at > now() - interval '3 minutes'),
         count(*) filter (where created_at > now() - interval '1 minute'),
         count(*) filter (where created_at > now() - interval '1 hour'),
         count(*) filter (where created_at >= v_inicio_dia)
    into v_andamento, v_minuto, v_hora, v_dia
    from assistente_log
   where user_id = p_user
     and created_at >= least(v_inicio_dia, now() - interval '1 hour')
     and (erro is null or erro not like 'bloqueio:%');

  v_motivo := case
    when p_max_andamento is not null and v_andamento >= p_max_andamento then 'andamento'
    when p_max_minuto is not null and v_minuto >= p_max_minuto then 'minuto'
    when p_max_hora is not null and v_hora >= p_max_hora then 'hora'
    when p_max_dia is not null and v_dia >= p_max_dia then 'dia'
  end;

  if v_motivo is not null then
    if not exists (select 1 from assistente_log
                    where user_id = p_user and erro like 'bloqueio:%' and created_at > now() - interval '10 minutes') then
      insert into assistente_log (user_id, franchise_evo, pergunta, modelo, erro)
      values (p_user, p_evo, coalesce(left(p_pergunta, 2000), ''), p_modelo,
              format('bloqueio: %s (andamento %s, minuto %s, hora %s, dia %s)', v_motivo, v_andamento, v_minuto, v_hora, v_dia));
    end if;
    return jsonb_build_object('ok', false, 'motivo', v_motivo);
  end if;

  insert into assistente_log (user_id, franchise_evo, pergunta, modelo, erro)
  values (p_user, p_evo, coalesce(left(p_pergunta, 2000), ''), p_modelo, 'em andamento')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke execute on function public.assistente_reservar(uuid, text, text, text, int, int, int, int) from public, anon, authenticated;
grant execute on function public.assistente_reservar(uuid, text, text, text, int, int, int, int) to service_role;
