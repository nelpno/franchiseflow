-- Avisos da jornada para a equipe: apontam para a tela que existe hoje (Unidades), já na unidade certa.
-- Antes: "Ligue a conta à unidade em Franquias (Editar permissões)" e "Reenvie pelo Convidar, em Franquias",
-- com o link /Franchises, que hoje só cai na lista. A tela Franquias saiu em 12/2026.
-- Depois: texto com o caminho de hoje e o link abre a unidade do aviso. Regra de quem recebe: igual.
-- PROPOSTA, NÃO APLICADA.
-- ROLLBACK: reaplicar os três arquivos de docs/db-backups/ (corpo vivo lido do banco em 24/12/2026):
--   handle_new_user.2026-12-24-antes.sql, avisar_equipe_jornada.2026-12-24-antes.sql, jornada_avisos_diarios.2026-12-24-antes.sql

begin;

CREATE OR REPLACE FUNCTION public.avisar_equipe_jornada(p_title text, p_message text, p_link text DEFAULT '/Unidades'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.jornada_avisos_diarios()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  n integer := 0;
  hoje_brt date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  -- a) convite com mais de 24 h e sem senha criada (link do Auth vence em 24 h)
  for r in
    select distinct on (f.id) f.name, f.evolution_instance_id as evo, fi.email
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
      format('%s: o convite para %s ainda não virou senha, e o link já venceu. Mande de novo no Cadastro da unidade, em Quem entra no app.', r.name, r.email),
      '/Unidade?id=' || r.evo || '&aba=cadastro');
    n := n + 1;
  end loop;

  -- b) criou a senha, não usa o app há 48 h e ainda não fez o 1º pedido (Sertãozinho, 27/11)
  for r in
    select distinct on (f.id) f.name, f.evolution_instance_id as evo,
           coalesce(nullif(initcap(split_part(trim(p.full_name), ' ', 1)), ''), au.email) as quem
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
      format('%s: %s criou a senha, mas não abre o app há mais de 2 dias e ainda não fez o 1º pedido.', r.name, r.quem),
      '/Unidade?id=' || r.evo);
    n := n + 1;
  end loop;

  -- c) sábado: unidade nova sem 1º pedido (o pedido da semana fecha domingo às 21h)
  if extract(isodow from hoje_brt) = 6 then
    for r in
      select f.name, f.evolution_instance_id as evo
      from public.franchises f
      where not coalesce(f.is_test, false)
        and f.created_at > now() - interval '30 days'
        and exists (select 1 from public.franchise_invites fi where fi.franchise_id = f.evolution_instance_id)
        and not exists (select 1 from public.purchase_orders po where po.franchise_id = f.evolution_instance_id)
    loop
      perform public.avisar_equipe_jornada('Sábado sem 1º pedido',
        format('%s ainda não fez o 1º pedido. O pedido da semana fecha amanhã, domingo, às 21h.', r.name),
        '/Unidade?id=' || r.evo);
      n := n + 1;
    end loop;
  end if;

  return n;
end;
$function$;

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
        format('A conta %s foi criada, mas nenhum convite pendente tem esse e-mail. Para ligar: em Unidades, abra a unidade, Cadastro, Quem entra no app, Já tem conta.', NEW.email),
        '/Unidades');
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

commit;
