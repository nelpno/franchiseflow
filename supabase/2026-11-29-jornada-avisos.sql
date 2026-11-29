-- Jornada da franqueada nova (29/11/2026, docs/claude/jornada-onboarding-2026-11.md):
--   1) avisar_equipe_jornada: aviso no sino para admin E gerente (o Celso é manager), não só admin;
--   2) handle_new_user: conta de franqueada que nasce SEM convite que bata avisa na hora
--      (GRU Vila Augusta ficou 3 dias num app vazio sem ninguém saber);
--   3) jornada_avisos_diarios (cron 9h de Brasília): convite > 24 h sem senha; criou a senha e não
--      voltou em 48 h sem 1º pedido; sábado sem 1º pedido (o pedido fecha domingo 21h);
--   4) get_convites_status: status do convite e do 1º acesso por unidade, para o cartão em Franquias.
--
-- ROLLBACK:
--   select cron.unschedule('jornada-avisos');
--   aplicar supabase/2026-11-29-convite-email-minuscula.sql (handle_new_user sem o aviso);
--   drop function public.jornada_avisos_diarios(); drop function public.get_convites_status();
--   drop function public.avisar_equipe_jornada(text, text, text);
--   (o front só esconde a linha do status se a RPC sumir: Promise.allSettled)

create or replace function public.avisar_equipe_jornada(p_title text, p_message text, p_link text default '/Franchises')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- O mesmo aviso não se repete em 3 dias (a rotina é diária).
  if exists (select 1 from public.notifications n
             where n.title = p_title and n.message = p_message and n.created_at > now() - interval '3 days') then
    return;
  end if;
  insert into public.notifications (user_id, title, message, type, icon, link)
  select p.id, p_title, p_message, 'warning', 'warning', p_link
  from public.profiles p
  where p.role in ('admin', 'manager', 'customer_success'); -- o Celso é manager
end;
$$;
revoke execute on function public.avisar_equipe_jornada(text, text, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  invite RECORD;
  franchise_ids TEXT[] := '{}';
  evo_ids TEXT[] := '{}';
  user_role TEXT := '';
  user_name TEXT := '';
  evo TEXT;
BEGIN
  -- Auto-link: check franchise_invites for pending invites
  -- 29/11/2026: compara sem maiuscula/minuscula (o Auth grava o e-mail em minuscula;
  -- convite "Maximassas.vilaaugusta@" deixou GRU Vila Augusta sem unidade).
  FOR invite IN
    SELECT fi.id as invite_id, fi.franchise_id as evo_id, f.id as franchise_uuid, f.owner_name
    FROM public.franchise_invites fi
    JOIN public.franchises f ON f.evolution_instance_id = fi.franchise_id
    WHERE lower(trim(fi.email)) = lower(NEW.email) AND fi.status = 'pending'
  LOOP
    franchise_ids := array_append(franchise_ids, invite.franchise_uuid::TEXT);
    franchise_ids := array_append(franchise_ids, invite.evo_id);
    evo_ids := array_append(evo_ids, invite.evo_id);
    IF user_name = '' AND invite.owner_name IS NOT NULL AND invite.owner_name != '' THEN
      user_name := invite.owner_name;
    END IF;
    UPDATE public.franchise_invites SET status = 'accepted', accepted_at = now() WHERE id = invite.invite_id;
  END LOOP;

  -- 29/11/2026: conta de FRANQUEADA sem convite que bata = avisa a equipe na hora. O convite de
  -- equipe manda o papel no metadado (manager) e fica de fora; o papel em si nunca vem daqui.
  IF array_length(franchise_ids, 1) IS NULL
     AND coalesce(NEW.raw_user_meta_data->>'role', 'franchisee') = 'franchisee' THEN
    -- O aviso nunca pode derrubar a criação da conta.
    BEGIN
      PERFORM public.avisar_equipe_jornada(
        'Conta criada sem unidade',
        format('A conta %s foi criada, mas nenhum convite pendente tem esse e-mail. Ligue a conta à unidade em Franquias (Editar permissões).', NEW.email),
        '/Franchises');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  -- Fase 0 (16/09/2026): o papel NUNCA vem do metadado. Qualquer pessoa com a chave
  -- publica conseguia mandar data.role = 'admin' no cadastro e virar admin. Todo usuario
  -- nasce franqueado; gerente e promovido pelo workflow staff-invite (chave service),
  -- que grava profiles.role depois do convite.
  user_role := 'franchisee';

  -- Use franchise owner_name, then user metadata, then email as fallback
  IF user_name = '' THEN
    user_name := COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email);
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, managed_franchise_ids)
  VALUES (NEW.id, NEW.email, user_name, user_role, franchise_ids);

  -- Auto-create onboarding checklist for each franchise (new franchisees only)
  IF user_role = 'franchisee' THEN
    FOREACH evo IN ARRAY evo_ids LOOP
      INSERT INTO public.onboarding_checklists (franchise_id, status, items, completed_count, completion_percentage)
      VALUES (evo, 'in_progress', '{"1-1": true, "1-2": true}'::jsonb, 2, 7)
      ON CONFLICT (franchise_id) DO NOTHING;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

-- Último uso de verdade: o last_sign_in_at do Auth só muda em login novo (sessão dura semanas;
-- Vila Siqueira tem login de 22/10 e usa o app todo dia). Usa o último evento do app.
create or replace function public.get_convites_status()
returns table (
  franchise_id text, email text, invited_at timestamptz,
  conta_criada_em timestamptz, ultimo_acesso_em timestamptz, primeiro_pedido_em timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not coalesce((select p.role in ('admin', 'manager', 'customer_success') from public.profiles p where p.id = auth.uid()), false) then
    return;
  end if;
  -- Só unidade aberta há até 60 dias: as antigas não têm o que acompanhar aqui.
  -- Conta antiga (antes do password_set existir) que já entrou conta como criada.
  return query
  select distinct on (fi.franchise_id)
    fi.franchise_id, fi.email, fi.invited_at,
    case when au.raw_user_meta_data->>'password_set' = 'true' or au.last_sign_in_at is not null
         then coalesce(au.email_confirmed_at, au.created_at) end,
    coalesce((select max(e.criado_em) from public.app_eventos e where e.user_id = au.id), au.last_sign_in_at),
    (select min(coalesce(po.ordered_at, po.created_at)) from public.purchase_orders po where po.franchise_id = fi.franchise_id)
  from public.franchise_invites fi
  join public.franchises f on f.evolution_instance_id = fi.franchise_id
  left join auth.users au on lower(au.email) = lower(trim(fi.email))
  where f.created_at > now() - interval '60 days'
  order by fi.franchise_id, fi.invited_at desc;
end;
$$;
revoke execute on function public.get_convites_status() from public, anon;
grant execute on function public.get_convites_status() to authenticated;

create or replace function public.jornada_avisos_diarios()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n integer := 0;
  hoje_brt date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  -- a) convite com mais de 24 h e sem senha criada (link do Auth vence em 24 h)
  for r in
    select distinct on (f.id) f.name, fi.email
    from public.franchise_invites fi
    join public.franchises f on f.evolution_instance_id = fi.franchise_id
    left join auth.users au on lower(au.email) = lower(trim(fi.email))
    where not coalesce(f.is_test, false)
      and f.created_at > now() - interval '14 days'
      and fi.invited_at < now() - interval '24 hours'
      and coalesce(au.raw_user_meta_data->>'password_set', 'false') <> 'true'
      -- unidade que já tem franqueada entrando (2º gestor convidado depois) fica de fora
      and not exists (select 1 from public.profiles p2 where p2.role = 'franchisee'
                      and f.evolution_instance_id = any(p2.managed_franchise_ids))
    order by f.id, fi.invited_at desc
  loop
    perform public.avisar_equipe_jornada('Convite sem senha há mais de 24 h',
      format('%s: o convite para %s ainda não virou senha, e o link já venceu. Reenvie pelo Convidar, em Franquias.', r.name, r.email));
    n := n + 1;
  end loop;

  -- b) criou a senha, não usa o app há 48 h e ainda não fez o 1º pedido (Sertãozinho, 27/11)
  for r in
    select distinct on (f.id) f.name, au.email
    from public.franchises f
    join public.profiles p on p.role = 'franchisee' and f.evolution_instance_id = any(p.managed_franchise_ids)
    join auth.users au on au.id = p.id
    where not coalesce(f.is_test, false)
      and f.created_at > now() - interval '14 days'
      and au.raw_user_meta_data->>'password_set' = 'true'
      and coalesce((select max(e.criado_em) from public.app_eventos e where e.user_id = au.id), au.last_sign_in_at) < now() - interval '48 hours'
      and not exists (select 1 from public.purchase_orders po where po.franchise_id = f.evolution_instance_id)
  loop
    perform public.avisar_equipe_jornada('Unidade nova parada',
      format('%s: %s criou a senha, mas não abre o app há mais de 2 dias e ainda não fez o 1º pedido.', r.name, r.email));
    n := n + 1;
  end loop;

  -- c) sábado: unidade nova sem 1º pedido (o pedido da semana fecha domingo às 21h)
  if extract(isodow from hoje_brt) = 6 then
    for r in
      select f.name
      from public.franchises f
      where not coalesce(f.is_test, false)
        and f.created_at > now() - interval '30 days'
        and exists (select 1 from public.franchise_invites fi where fi.franchise_id = f.evolution_instance_id)
        and not exists (select 1 from public.purchase_orders po where po.franchise_id = f.evolution_instance_id)
    loop
      perform public.avisar_equipe_jornada('Sábado sem 1º pedido',
        format('%s ainda não fez o 1º pedido. O pedido da semana fecha amanhã, domingo, às 21h.', r.name));
      n := n + 1;
    end loop;
  end if;

  return n;
end;
$$;
revoke execute on function public.jornada_avisos_diarios() from public, anon, authenticated;

-- 9h de Brasília = 12h UTC, todo dia (reaplicar o arquivo troca o agendamento, não duplica)
select cron.unschedule(jobid) from cron.job where jobname = 'jornada-avisos';
select cron.schedule('jornada-avisos', '0 12 * * *', 'select public.jornada_avisos_diarios();');
