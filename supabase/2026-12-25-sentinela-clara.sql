-- Avisos automáticos da manhã (Sentinela), revisados em 25/12/2026.
-- Pedido do Nelson: "fica mostrando uns erros que eu não entendo; vê se estão corretos".
-- Medido em 90 dias, antes de mudar:
--   * venda repetida: 10 de 14 pares tinham os mesmos produtos e NENHUM foi corrigido, porque o aviso ia só ao
--     admin. Agora vai à unidade, que é quem pode excluir, e só quando os produtos batem (ou é a mesma entrega,
--     no mesmo dia, com o mesmo total);
--   * marketing duplicado: acusava qualquer gasto de marketing com o valor da verba (contrato de influenciadora).
--     Agora o texto da despesa precisa falar da verba;
--   * sem cobrança: era verdade, mas repetia todo dia e incluía quem nem abriu. Agora só quem já vende (ou passou
--     de 60 dias) e diz onde resolver;
--   * parou de vender: saiu. A tela Hoje ("sem venda há 7 dias ou mais") e o Mural (motivo sem_venda) já mostram;
--     aqui disparava em segunda e terça parada e em unidade que lança atrasado;
--   * rotina que falhou: só se a última tentativa falhou (tropeço que se resolveu sozinho não avisa).
-- O mesmo aviso, com o mesmo texto, não se repete em 7 dias (30 para a unidade).
-- ROLLBACK: reaplicar docs/db-backups/sentinela_diaria.2026-12-25-antes.sql e
--   docs/db-backups/sentinela_marketing_duplicado.2026-12-25-antes.sql; depois
--   drop function if exists public.sentinela_avisar_unidades(timestamptz);
--   drop function if exists public.sentinela_vendas_repetidas(timestamptz);
--   drop function if exists public.sentinela_nome(text); drop function if exists public.sentinela_reais(numeric);

begin;

create or replace function public.sentinela_nome(p text) returns text
language sql immutable set search_path to 'public' as $function$
  select regexp_replace(coalesce(p, '?'), '^maxi massas +', '', 'i');
$function$;

create or replace function public.sentinela_reais(v numeric) returns text
language sql immutable set search_path to 'public' as $function$
  select 'R$ ' || translate(to_char(coalesce(v, 0), 'FM999,999,990.00'), ',.', '.,');
$function$;

-- Verba do anúncio lançada duas vezes: a automática e uma à mão que FALA da verba.
create or replace function public.sentinela_marketing_duplicado()
returns table(franquia text, mes text, valor numeric, descricoes text)
language sql stable security definer set search_path to 'public' as $function$
  select
    coalesce(f.name, m.franchise_id) as franquia,
    to_char(date_trunc('month', m.expense_date), 'MM/YYYY') as mes,
    m.amount as valor,
    m.description || ' | ' || string_agg(distinct a.description, ' | ') as descricoes
  from expenses m
  join expenses a
    on a.franchise_id = m.franchise_id
   and a.amount = m.amount
   and a.category = 'marketing'
   and a.source = 'marketing_payment'
  left join marketing_payments mp on mp.id = a.source_id
  left join franchises f on f.evolution_instance_id = m.franchise_id
  where m.category = 'marketing'
    and coalesce(m.source, 'manual') = 'manual'
    and (coalesce(m.description, '') || ' ' || coalesce(m.supplier, ''))
        ~* '(ads|an[uú]ncio|facebook|instagram|meta |tr[aá]fego|verba|impulsion|maxi|sistema|marketing)'
    and (date_trunc('month', m.expense_date) = date_trunc('month', a.expense_date)
         or abs(extract(epoch from (m.created_at - coalesce(mp.created_at, a.created_at)))) <= 3 * 86400
         or abs(m.expense_date - a.expense_date) <= 5)
  group by m.id, f.name, m.franchise_id, m.expense_date, m.amount, m.description;
$function$;

-- A mesma venda lançada mais de uma vez (robô + à mão, ou robô duas vezes). Leitura pura.
create or replace function public.sentinela_vendas_repetidas(p_desde timestamptz default now() - interval '24 hours')
returns table(franchise_id text, contato uuid, cliente text, valor numeric, total numeric,
              do_robo int[], a_mao int[], mesmos_produtos boolean)
language sql stable security definer set search_path to 'public' as $function$
  with par as (
    select a.franchise_id, a.id as a_id, b.id as b_id, a.sale_number as a_num, b.sale_number as b_num,
           (b.source = 'manual') as b_mao, coalesce(a.contact_id, b.contact_id) as contato,
           coalesce(nullif(trim(a.customer_name), ''), nullif(trim(b.customer_name), '')) as cliente,
           a.value as valor, a.sale_date as a_dia,
           a.value - coalesce(a.discount_amount, 0) + coalesce(a.delivery_fee, 0) as a_total,
           b.value - coalesce(b.discount_amount, 0) + coalesce(b.delivery_fee, 0) as b_total,
           a.sale_date = b.sale_date as mesmo_dia,
           coalesce(a.delivery_fee, 0) > 0 and coalesce(a.delivery_fee, 0) = coalesce(b.delivery_fee, 0) as mesma_entrega
    from sales a
    join sales b on b.franchise_id = a.franchise_id
                and b.id <> a.id
                and (b.contact_id = a.contact_id or nullif(b.contact_phone, '') = nullif(a.contact_phone, ''))
    join franchises f on f.evolution_instance_id = a.franchise_id
    where a.source is distinct from 'manual'
      and not coalesce(f.is_test, false)
      and (a.created_at >= p_desde or b.created_at >= p_desde)
      and (
        -- robô + à mão: o robô grava a data da entrega e a unidade a do lançamento (até 1 dia de diferença)
        (b.source = 'manual'
         and b.sale_date between a.sale_date - 1 and a.sale_date + 1
         -- a lançada à mão que já estava paga antes de o robô gravar é outra compra (cliente que voltou e pediu igual)
         and not coalesce(b.payment_confirmed and b.confirmed_at < a.created_at - interval '12 hours', false)
         and (abs((a.value - coalesce(a.discount_amount, 0)) - (b.value - coalesce(b.discount_amount, 0))) <= 1
              or abs((a.value + coalesce(a.delivery_fee, 0) - coalesce(a.discount_amount, 0))
                     - (b.value + coalesce(b.delivery_fee, 0) - coalesce(b.discount_amount, 0))) <= 1
              or abs((a.value + coalesce(a.delivery_fee, 0)) - b.value) <= 1))
        -- robô duas vezes: troca de cartão por Pix, ou comprovante de uma reserva
        or (b.source is distinct from 'manual'
            and b.created_at > a.created_at
            and b.sale_date = a.sale_date
            and abs(b.value - a.value) < 0.01
            and abs(coalesce(b.delivery_fee, 0) - coalesce(a.delivery_fee, 0)) < 0.01)
      )
  ), com_itens as (
    select p.*, i.a_itens, coalesce(i.a_itens = i.b_itens, false) as iguais
    from par p
    cross join lateral (
      select
        (select string_agg(x.k || '=' || x.q, ';' order by x.k)
           from (select coalesce(si.inventory_item_id::text, si.product_name) as k, sum(si.quantity)::numeric(12, 2) as q
                   from sale_items si where si.sale_id = p.a_id group by 1) x) as a_itens,
        (select string_agg(x.k || '=' || x.q, ';' order by x.k)
           from (select coalesce(si.inventory_item_id::text, si.product_name) as k, sum(si.quantity)::numeric(12, 2) as q
                   from sale_items si where si.sale_id = p.b_id group by 1) x) as b_itens
    ) i
  ), valem as (
    select c.*, coalesce(c.contato::text, c.a_id::text) as quem
    from com_itens c
    where c.iguais or (c.mesmo_dia and c.mesma_entrega and abs(c.a_total - c.b_total) < 0.01)
  ), passo as (
    -- cada compra repetida é um aviso: outros produtos, ou os mesmos em outra semana, não se misturam
    select v.*, case when v.a_dia - lag(v.a_dia) over w > 2 then 1 else 0 end as pulou
    from valem v window w as (partition by v.franchise_id, v.quem, v.a_itens order by v.a_dia, v.a_num)
  ), grupo as (
    select t.*, sum(t.pulou) over (partition by t.franchise_id, t.quem, t.a_itens order by t.a_dia, t.a_num) as vez from passo t
  )
  select c.franchise_id, c.contato, min(c.cliente), max(c.valor), max(c.a_total),
         (select array_agg(distinct n order by n) from unnest(array_agg(c.a_num) || array_agg(c.b_num) filter (where not c.b_mao)) n),
         array_agg(distinct c.b_num order by c.b_num) filter (where c.b_mao),
         bool_and(c.iguais)
  from grupo c
  group by c.franchise_id, c.contato, c.quem, c.a_itens, c.vez;
$function$;

-- Avisa a UNIDADE no sino dela. O link abre Vendas já com as compras desse cliente na tela.
create or replace function public.sentinela_avisar_unidades(p_desde timestamptz default now() - interval '24 hours')
returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare
  r record;
  v_nums int[];
  v_lista text;
  v_msg text;
  v_encomenda int;
  k int;
  n integer := 0;
begin
  for r in select * from public.sentinela_vendas_repetidas(p_desde) loop
    select array_agg(x order by x) into v_nums
      from unnest(coalesce(r.do_robo, '{}'::int[]) || coalesce(r.a_mao, '{}'::int[])) x where x is not null;
    continue when coalesce(array_length(v_nums, 1), 0) < 2;
    v_lista := (select string_agg('#' || x, ', ' order by x) from unnest(v_nums[1:array_length(v_nums, 1) - 1]) x)
               || ' e #' || v_nums[array_length(v_nums, 1)];
    v_msg := format('As vendas %s são de %s, %s. ', v_lista,
      coalesce(initcap(split_part(r.cliente, ' ', 1)), 'um cliente só'),
      case when r.mesmos_produtos then 'com os mesmos produtos (' || sentinela_reais(r.valor) || ')'
           else 'no mesmo dia e com o mesmo total (' || sentinela_reais(r.total) || ')' end);
    v_msg := v_msg || case
      when r.a_mao is null then 'Se for uma venda só, exclua uma delas.'
      when array_length(v_nums, 1) = 2 then format('Se for uma venda só, exclua a #%s. A #%s é a do robô, que conta para o seu anúncio.', r.a_mao[1], r.do_robo[1])
      else format('Se for uma venda só, fique com a #%s, a do robô, e exclua as outras.', r.do_robo[1]) end;

    -- venda que nasceu de encomenda: excluída, a aba Encomendas volta a oferecer "Lançar venda"
    select min(s.sale_number) into v_encomenda from encomendas e join sales s on s.id = e.sale_id
      where s.franchise_id = r.franchise_id and s.sale_number = any (r.a_mao);
    if v_encomenda is not null then
      v_msg := v_msg || format(' A #%s veio de uma encomenda: depois de excluir, não lance de novo.', v_encomenda);
    end if;

    -- quem cuida de duas ou mais unidades precisa saber em qual abrir
    insert into notifications (user_id, title, message, type, icon, link)
    select q.id, 'Venda lançada duas vezes?', q.texto, 'warning', 'warning',
           '/Vendas' || coalesce('?cliente=' || r.contato::text, '')
    from (
      select p.id, case when (select count(*) from franchises f where f.evolution_instance_id = any (p.managed_franchise_ids::text[])) > 1
                        then (select sentinela_nome(f.name) from franchises f where f.evolution_instance_id = r.franchise_id) || ': ' else '' end || v_msg as texto
      from profiles p
      where p.role = 'franchisee' and r.franchise_id = any (p.managed_franchise_ids::text[])
    ) q
    where not exists (select 1 from notifications x where x.user_id = q.id and x.title = 'Venda lançada duas vezes?'
                        and x.message = q.texto and x.created_at > now() - interval '30 days');
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  return n;
end;
$function$;

create or replace function public.sentinela_diaria()
returns text
language plpgsql security definer set search_path to 'public' as $function$
declare
  titulos text[] := '{}';
  achados text[] := '{}';
  links   text[] := '{}';
  falhas  text[] := '{}';
  n int;
  n2 int;
  i int;
  detalhe text;
  v_evo text;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  tecnico constant text := ' É assunto técnico: cole este aviso numa sessão do Claude.';
begin
  -- 1) rotina que falhou e NÃO voltou (vale a última tentativa de cada uma)
  begin
    with ultima as (
      select distinct on (d.jobid) d.jobid, d.status, d.start_time
      from cron.job_run_details d
      where d.start_time > now() - interval '26 hours'
      order by d.jobid, d.start_time desc
    )
    select count(*), string_agg(case j.jobname
             when 'aggregate-daily-data' then 'fechamento do dia (ranking e números de ontem)'
             when 'sync-asaas-subscriptions' then 'leitura das mensalidades no ASAAS'
             when 'reconcile-cs-auto-tasks' then 'cartões do Mural do Celso'
             when 'cs-rede-mes' then 'relatórios das unidades'
             when 'contatos-dia' then 'resumo dos Canais de venda'
             when 'cardapio-promocao-vencida' then 'fim das promoções vencidas do cardápio'
             when 'cardapio-visitas-guardar' then 'visitas do cardápio'
             when 'jornada-avisos' then 'avisos de unidade nova'
             else j.jobname end, ', ' order by j.jobname)
      into n, detalhe
    from ultima u join cron.job j on j.jobid = u.jobid
    where u.status = 'failed' and j.active;
    if n > 0 then
      titulos := titulos || 'Rotina automática parada'::text;
      achados := achados || ('Não rodou e ainda não voltou: ' || detalhe || '.' || tecnico);
      links   := links   || '/Dashboard'::text;
    end if;
  exception when others then falhas := falhas || ('1 ' || sqlstate); end;

  -- 2) o fechamento de ontem entrou?
  begin
    select count(*) into n from daily_summaries where date = hoje - 1;
    if n = 0 then
      titulos := titulos || 'Fechamento de ontem não entrou'::text;
      achados := achados || (format('O ranking e as médias de 7 e 30 dias estão sem o dia %s.', to_char(hoje - 1, 'DD/MM')) || tecnico);
      links   := links   || '/Dashboard'::text;
    end if;
  exception when others then falhas := falhas || ('2 ' || sqlstate); end;

  -- 3) "parou de vender" saiu em 25/12/2026: a tela Hoje e o Mural já mostram.

  -- 4) verba do anúncio lançada duas vezes (mês atual e anterior)
  begin
    select count(*), string_agg(sentinela_nome(d.franquia) || ' (' || d.mes || ', ' || sentinela_reais(d.valor) || ')', ', ' order by d.franquia),
           min(f.evolution_instance_id)
      into n, detalhe, v_evo
    from public.sentinela_marketing_duplicado() d
    left join franchises f on f.name = d.franquia
    where to_date(d.mes, 'MM/YYYY') >= date_trunc('month', hoje - interval '1 month')::date;
    if n > 0 then
      titulos := titulos || 'Verba do anúncio lançada duas vezes'::text;
      achados := achados || format('%s. O app já lança a verba sozinho; a despesa digitada à mão sobra e diminui o Sobrou da unidade.', detalhe);
      links   := links   || ('/Financeiro?tab=porunidade' || case when n = 1 and v_evo is not null then '&franchise=' || v_evo else '' end);
    end if;
  exception when others then falhas := falhas || ('4 ' || sqlstate); end;

  -- 5) já vende (ou passou de 60 dias) e ninguém criou a mensalidade
  begin
    with sem as (
      select f.name, f.evolution_instance_id as evo, v.primeira
      from franchises f
      left join lateral (select min(s.sale_date) as primeira from sales s where s.franchise_id = f.evolution_instance_id) v on true
      where f.status = 'active'
        and not coalesce(f.is_test, false)
        and not exists (select 1 from system_subscriptions ss
                        where ss.franchise_id in (f.id::text, f.evolution_instance_id)
                          and (ss.asaas_subscription_id is not null or ss.subscription_status = 'CANCELLED'))
        and (v.primeira <= hoje or f.created_at < now() - interval '60 days')
    )
    select count(*), string_agg(sentinela_nome(name) || coalesce(' (vende desde ' || to_char(primeira, 'DD/MM') || ')', ''), ', ' order by name)
      into n, detalhe
    from sem;
    if n > 0 then
      titulos := titulos || (case when n = 1 then 'Unidade sem mensalidade criada' else 'Unidades sem mensalidade criada' end)::text;
      achados := achados || format('%s. Crie em Financeiro, Mensalidades: botão Resolver, "Criar assinaturas".', detalhe);
      links   := links   || '/Financeiro?tab=mensalidades&situacao=aguardando'::text;
    end if;
  exception when others then falhas := falhas || ('5 ' || sqlstate); end;

  -- 6) venda do robô com valor diferente da soma dos produtos (ou sem produto nenhum), 24 h
  begin
    with div as (
      select s.franchise_id, f.name, s.sale_number, s.value, i.soma
      from sales s
      join franchises f on f.evolution_instance_id = s.franchise_id
      left join lateral (select sum(si.quantity * si.unit_price) as soma from sale_items si where si.sale_id = s.id) i on true
      where s.created_at > now() - interval '24 hours'
        and s.source is distinct from 'manual'
        and not coalesce(f.is_test, false)
        and (i.soma is null or s.value is null or abs(s.value - i.soma) > 0.05)
    )
    select count(*), string_agg(format('%s #%s (venda %s, produtos %s)', sentinela_nome(name), coalesce(sale_number::text, '?'),
             sentinela_reais(value), case when soma is null then 'nenhum' else sentinela_reais(soma) end), ', ' order by name, sale_number),
           min(franchise_id), count(distinct franchise_id)
      into n, detalhe, v_evo, n2
    from div;
    if n > 0 then
      titulos := titulos || 'Venda do robô com valor que não bate'::text;
      achados := achados || (detalhe || '.' || tecnico);
      links   := links   || case when n2 = 1 then '/Unidade?id=' || v_evo else '/Dashboard' end;
    end if;
  exception when others then falhas := falhas || ('6 ' || sqlstate); end;

  -- 7) venda lançada duas vezes: quem resolve é a unidade, então o aviso vai para ela
  -- (chave aviso_venda_repetida). Desligada: só o admin vê, com os números, e a unidade não recebe nada.
  begin
    if public.feature_flag_enabled('aviso_venda_repetida', null) then
      perform public.sentinela_avisar_unidades(now() - interval '24 hours');
    else
      select count(*), string_agg(sentinela_nome(f.name) || ' ' ||
               (select string_agg('#' || x, ' e ' order by x) from unnest(coalesce(r.do_robo, '{}'::int[]) || coalesce(r.a_mao, '{}'::int[])) x)
               || ' (' || sentinela_reais(r.valor) || ')', ', ' order by f.name)
        into n, detalhe
      from public.sentinela_vendas_repetidas(now() - interval '24 hours') r
      join franchises f on f.evolution_instance_id = r.franchise_id;
      if n > 0 then
        titulos := titulos || 'Venda que parece lançada duas vezes'::text;
        achados := achados || format('%s. A unidade ainda não foi avisada.', detalhe);
        links   := links   || '/Unidades'::text;
      end if;
    end if;
  exception when others then falhas := falhas || ('7 ' || sqlstate); end;

  -- 8) entrega do robô sem endereço (nem na venda nem no cadastro do cliente), 24 h
  begin
    with ent as (
      select s.franchise_id, f.name,
             (coalesce(trim(s.customer_address), '') = '' and coalesce(trim(c.endereco), '') = '') as sem
      from sales s
      join franchises f on f.evolution_instance_id = s.franchise_id
      left join contacts c on c.id = s.contact_id and c.franchise_id = s.franchise_id
      where s.created_at > now() - interval '24 hours'
        and s.source is distinct from 'manual'
        and s.delivery_method = 'delivery'
        and not coalesce(f.is_test, false)
    )
    select count(*) filter (where sem), count(*),
           (select string_agg(sentinela_nome(x.name) || ' (' || x.c || ')', ', ' order by x.c desc, x.name)
              from (select name, count(*) c from ent where sem group by name) x),
           min(franchise_id) filter (where sem), count(distinct franchise_id) filter (where sem)
      into n, i, detalhe, v_evo, n2
    from ent;
    if n > 0 then
      titulos := titulos || 'Entrega do robô sem endereço'::text;
      achados := achados || format('%s de %s entregas de ontem para hoje: %s. A unidade precisa pedir o endereço ao cliente.', n, i, detalhe);
      links   := links   || case when n2 = 1 then '/Unidade?id=' || v_evo else '/Dashboard' end;
    end if;
  exception when others then falhas := falhas || ('8 ' || sqlstate); end;

  if array_length(falhas, 1) > 0 then
    titulos := titulos || 'Uma conferência da manhã não rodou'::text;
    achados := achados || ('Conferência ' || array_to_string(falhas, ', ') || '.' || tecnico);
    links   := links   || '/Dashboard'::text;
  end if;

  if array_length(achados, 1) is null then
    return 'sentinela: nada a relatar';
  end if;

  -- um aviso por achado; o mesmo texto não volta em 7 dias
  for i in 1 .. array_length(achados, 1) loop
    if not exists (select 1 from notifications x join profiles p on p.id = x.user_id and p.role = 'admin'
                   where x.title = titulos[i] and x.message = achados[i] and x.created_at > now() - interval '7 days') then
      perform notify_admins(titulos[i], achados[i], 'warning', 'monitor_heart', links[i]);
    end if;
  end loop;

  return array_to_string(achados, E'\n');
end;
$function$;

revoke execute on function public.sentinela_nome(text) from public, anon;
revoke execute on function public.sentinela_reais(numeric) from public, anon;
revoke execute on function public.sentinela_vendas_repetidas(timestamptz) from public, anon, authenticated;
revoke execute on function public.sentinela_avisar_unidades(timestamptz) from public, anon, authenticated;
revoke execute on function public.sentinela_diaria() from public, anon, authenticated;
revoke execute on function public.sentinela_marketing_duplicado() from public, anon, authenticated;

commit;
