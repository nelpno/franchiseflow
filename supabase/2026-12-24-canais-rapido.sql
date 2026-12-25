-- Canais de venda rápido: resumo diário de quem escreveu para cada unidade (24/12/2026).
-- Por quê: "Este mês" lia 175 mil mensagens a cada abertura (190 MB, quase toda a memória do banco). Levava 3,6 s em média,
-- estourava os 8 s no fim do mês (5 erros em 21/12, 1 em 23/12) e, ao tomar a memória, atrasava robô, cardápio e as outras telas.
-- O que muda: contatos_dia guarda 1 linha por contato, unidade e dia fechado; a função soma os dias e lê mensagens só de hoje.
-- O resultado é o mesmo (mesmo JSON, mesma régua). Se a carga da madrugada falhar, a função lê das mensagens os dias que faltam.
-- Ordem: 1) este arquivo; 2) a primeira carga, um mês por vez, fora do pico (comandos no fim); 3) conferir (select no fim).
-- ROLLBACK: select cron.unschedule('contatos-dia'); aplicar docs/db-backups/get_admin_canais_venda.2026-12-24-antes.sql;
--           drop function if exists public.contatos_dia_atualizar(date, date); drop table if exists public.contatos_dia;

create table if not exists public.contatos_dia (
  dia date not null,              -- dia de Brasília
  franchise_id text not null,     -- evolution_instance_id
  tel text not null,              -- normalize_phone_key(contact_phone)
  primeira timestamptz not null,  -- primeira mensagem do contato naquele dia
  primary key (dia, franchise_id, tel) include (primeira)
);
alter table public.contatos_dia enable row level security;   -- sem política: ninguém lê pela API, só as funções
revoke all on table public.contatos_dia from public, anon, authenticated;
grant select on table public.contatos_dia to service_role;

-- Sem datas: do último dia carregado (refeito) até ontem. Com datas: aquele trecho.
create or replace function public.contatos_dia_atualizar(p_de date default null, p_ate date default null)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_ontem date := (now() at time zone 'America/Sao_Paulo')::date - 1;
  v_de date := coalesce(p_de, (select max(dia) from public.contatos_dia));
  v_ate date := least(coalesce(p_ate, v_ontem), v_ontem);
  n integer;
begin
  if v_de is null then raise exception 'primeira carga: informe a data de início'; end if;
  insert into public.contatos_dia (dia, franchise_id, tel, primeira)
  select b.dia, b.franchise_id, public.normalize_phone_key(b.contact_phone), min(b.primeira)
    from (select (m.created_at at time zone 'America/Sao_Paulo')::date dia, m.franchise_id, m.contact_phone, min(m.created_at) primeira
            from public.conversation_messages m
           where m.direction = 'in' and m.franchise_id is not null
             and m.created_at >= v_de::timestamp at time zone 'America/Sao_Paulo'
             and m.created_at < (v_ate + 1)::timestamp at time zone 'America/Sao_Paulo'
           group by 1, 2, 3) b
   where public.normalize_phone_key(b.contact_phone) is not null
   group by 1, 2, 3
  on conflict (dia, franchise_id, tel) do update set primeira = excluded.primeira where contatos_dia.primeira <> excluded.primeira;
  get diagnostics n = row_count;
  return n;
end
$function$;
revoke all on function public.contatos_dia_atualizar(date, date) from public, anon, authenticated;
grant execute on function public.contatos_dia_atualizar(date, date) to service_role;

CREATE OR REPLACE FUNCTION public.get_admin_canais_venda(p_periodo text DEFAULT NULL::text, p_dias integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_per text := case when p_periodo in ('7d', 'mes', 'mes_anterior') then p_periodo when p_dias = 30 then 'mes' else '7d' end;
  v_agora timestamp := now() at time zone 'America/Sao_Paulo';
  v_hoje date := v_agora::date;
  v_ini date;
  v_fim date;
  v_pini date;
  v_pfim date;
  v_corta boolean;
  t_pini timestamptz;
  t_ini timestamptz;
  t_fim timestamptz;
  t_pfim timestamptz;
  v_carga date;       -- último dia fechado em contatos_dia
  t_msg timestamptz;  -- daqui em diante lê as mensagens (hoje, ou o que a carga da madrugada ainda não trouxe)
  v jsonb;
begin
  -- SQL direto (MCP, sem claims) também lê; pelo app só admin/gerente/CS.
  if not coalesce(nullif(current_setting('request.jwt.claims', true), '') is null
                  or (select public.is_cs_or_admin())
                  or nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' = 'service_role', false) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  if v_per = '7d' then
    v_ini := v_hoje - 6; v_fim := v_hoje; v_pini := v_hoje - 13; v_pfim := v_hoje - 7; v_corta := true;
  elsif v_per = 'mes' then
    v_ini := date_trunc('month', v_hoje)::date; v_fim := v_hoje;
    v_pini := (v_ini - interval '1 month')::date;
    v_pfim := least(v_pini + (v_hoje - v_ini), v_ini - 1);   -- 31/03 contra fevereiro = fevereiro inteiro
    v_corta := (v_pini + (v_hoje - v_ini)) <= v_ini - 1;
  else
    v_ini := (date_trunc('month', v_hoje) - interval '1 month')::date; v_fim := date_trunc('month', v_hoje)::date - 1;
    v_pini := (v_ini - interval '1 month')::date; v_pfim := v_ini - 1; v_corta := false;
  end if;
  t_pini := v_pini::timestamp at time zone 'America/Sao_Paulo';
  t_ini  := v_ini::timestamp at time zone 'America/Sao_Paulo';
  t_fim  := (v_fim + 1)::timestamp at time zone 'America/Sao_Paulo';
  -- período anterior que termina "hoje" cortado na MESMA hora de agora (hoje está pela metade: dia inteiro contra meio dia
  -- puxava tudo para baixo); sem corte, vai até o fim do último dia
  t_pfim := case when v_corta then (v_pfim + v_agora::time)::timestamp at time zone 'America/Sao_Paulo'
                 else (v_pfim + 1)::timestamp at time zone 'America/Sao_Paulo' end;

  select max(dia) into v_carga from contatos_dia having min(dia) <= v_pini;   -- resumo sem o começo do período: lê tudo das mensagens
  v_carga := coalesce(v_carga, v_pini - 1);
  t_msg := greatest(t_pini, (v_carga + 1)::timestamp at time zone 'America/Sao_Paulo');

  with u as (
    select f.id fid, f.evolution_instance_id evo, f.name nome, fc.cardapio_digital_slug slug,
           (fc.franchise_evolution_instance_id is not null) tem_config, coalesce(fc.cardapio_digital_ativo, false) ativo,
           fc.cardapio_primeira_vez_em, fc.cardapio_ativo_mudou_em
      from franchises f
      left join franchise_configurations fc on fc.franchise_evolution_instance_id = f.evolution_instance_id
     where f.status = 'active' and not coalesce(f.is_test, false) and f.evolution_instance_id is not null
  ),
  ad as materialized (
    select u.evo,
           case when not u.tem_config then 'sem_config'
                when not public.feature_flag_enabled('cardapio_digital', u.evo) then 'pausado_maxi'
                when u.ativo then 'ligado'
                when u.cardapio_primeira_vez_em is not null then 'pausado'
                when not exists (select 1 from jsonb_array_elements(coalesce(public.cardapio_checklist(u.evo), '[]'::jsonb)) c
                                  where c->>'nivel' = 'trava' and not (c->>'ok')::boolean) then 'pronto'
                when exists (select 1 from app_eventos a where a.franquia_id = u.fid and a.evento = 'cardapio_tela_aberta'
                                                          and a.papel = 'franchisee') then 'falta'
                else 'nao_abriu' end estado,
           case when u.ativo or u.cardapio_primeira_vez_em is not null then u.cardapio_ativo_mudou_em end desde
      from u
  ),
  -- mensagens de entrada com #PED- (índice idx_conv_msg_in_ped); até 3 dias antes, para casar venda do começo do período
  msg as (
    select m.franchise_id evo, public.normalize_phone_key(m.contact_phone) k, m.created_at,
           (regexp_match(m.content, '#(PED-[A-Z2-9]{4})'))[1] cod
      from conversation_messages m
     where m.direction = 'in' and m.content like '%#PED-%'
       and m.created_at >= t_pini - interval '3 days' and m.created_at < t_fim
       and m.franchise_id in (select evo from u)
  ),
  enviados as (
    select u.evo, e.codigo cod, min(e.criado_em) criado_em
      from cardapio_eventos e join u on u.slug = e.unidade
     where e.evento = 'enviou' and e.codigo is not null
       and e.criado_em >= t_pini - interval '4 days' and e.criado_em < t_fim
     group by 1, 2
  ),
  chegou as (
    select distinct on (m.evo, m.cod) m.evo, m.cod, m.k, m.created_at
      from msg m join enviados e on e.evo = m.evo and e.cod = m.cod
     where m.cod is not null and m.k is not null
     order by m.evo, m.cod, m.created_at
  ),
  vendas as (
    select s.id, s.franchise_id evo, s.source, s.sale_date, s.created_at,
           case when length(n2.y) in (10, 11) then left(n2.y, 2) || right(n2.y, 8) end k,
           s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0) receita
      from sales s
     -- = public.normalize_phone_key(contact_phone) escrita aqui dentro: a função (SQL com CTE) não é
     -- "inlined" e custa ~45 µs por linha (1,4 s em 30 mil contatos). Mudou lá? Mude aqui e em contato.
     cross join lateral (select ltrim(regexp_replace(coalesce(s.contact_phone, ''), '\D', '', 'g'), '0') x) n1
     cross join lateral (select case when length(n1.x) in (12, 13) and n1.x like '55%' then substr(n1.x, 3) else n1.x end y) n2
     where s.franchise_id in (select evo from u)
       and (s.sale_date between v_pini and v_fim
            or (s.created_at >= t_pini - interval '3 days' and s.created_at < t_fim + interval '3 days'))
  ),
  casada as (
    select c.evo, c.cod, c.created_at chegou_em, vv.id venda_id
      from chegou c
      left join lateral (
        select v2.id from vendas v2
         where v2.evo = c.evo and v2.k = c.k
           and v2.created_at between c.created_at and c.created_at + interval '72 hours'
         order by v2.created_at limit 1) vv on true
  ),
  venda_card as (select distinct venda_id id from casada where venda_id is not null),
  vendas_per as (
    -- venda do período anterior: dias inteiros, e no último dia (o "hoje" de N dias atrás) só a lançada até a mesma hora
    select v.*, case when v.sale_date >= v_ini then 'cur' else 'prev' end per,
           case when vc.id is not null then 'cardapio' when v.source = 'bot' then 'robo' else 'manual' end canal
      from vendas v left join venda_card vc on vc.id = v.id
     where (v.sale_date between v_ini and v_fim or v.sale_date between v_pini and v_pfim)
       and not (v_corta and v.sale_date = v_pfim and v.created_at >= t_pfim)
  ),
  -- contatos que escreveram, por período: dias fechados saem do resumo diário (contatos_dia); só hoje lê as mensagens
  -- (índice idx_conv_msg_in_cover; normaliza o telefone DEPOIS de agrupar, é a parte cara)
  contato_bruto as materialized (
    select m.franchise_id evo, m.contact_phone ph, case when m.created_at >= t_ini then 'cur' when m.created_at < t_pfim then 'prev' end per,
           min(m.created_at) primeira
      from conversation_messages m
     where m.direction = 'in' and m.created_at >= t_msg and m.created_at < t_fim
       and (m.created_at >= t_ini or m.created_at < t_pfim)
       and m.franchise_id in (select evo from u)
     group by 1, 2, 3
  ),
  -- só código que o cardápio da unidade enviou (o mesmo critério do funil)
  ped_contato as (
    select distinct m.evo, m.k, case when m.created_at >= t_ini then 'cur' when m.created_at < t_pfim then 'prev' end per
      from msg m join enviados e on e.evo = m.evo and e.cod = m.cod
     where m.k is not null and m.created_at >= t_pini and (m.created_at >= t_ini or m.created_at < t_pfim)
  ),
  contato as (
    select c.evo, c.k, c.per, min(c.primeira) primeira, bool_or(pc.k is not null) mandou_ped
      from (select cb.evo, case when length(n2.y) in (10, 11) then left(n2.y, 2) || right(n2.y, 8) end k,
                   cb.per, min(cb.primeira) primeira
              from contato_bruto cb
             cross join lateral (select ltrim(regexp_replace(coalesce(cb.ph, ''), '\D', '', 'g'), '0') x) n1
             cross join lateral (select case when length(n1.x) in (12, 13) and n1.x like '55%' then substr(n1.x, 3) else n1.x end y) n2
             group by 1, 2, 3
            union all
            select cd.franchise_id, cd.tel, case when cd.primeira >= t_ini then 'cur' when cd.primeira < t_pfim then 'prev' end, cd.primeira
              from contatos_dia cd
             where cd.dia between v_pini and least(v_fim, v_carga) and (cd.primeira >= t_ini or cd.primeira < t_pfim)
               and cd.franchise_id in (select evo from u)) c
      left join ped_contato pc on pc.evo = c.evo and pc.k = c.k and pc.per = c.per
     where c.k is not null
     group by 1, 2, 3
  ),
  robo_comprou as (
    select distinct c.evo, c.k, c.per
      from contato c
      join vendas v on v.evo = c.evo and v.k = c.k
     where not c.mandou_ped and v.created_at >= c.primeira
       and v.created_at < case when c.per = 'cur' then t_fim else t_pfim end
  ),
  robo as (
    select c.evo, c.per, count(*) contatos, count(rc.k) compraram
      from contato c
      left join robo_comprou rc on rc.evo = c.evo and rc.k = c.k and rc.per = c.per
     where not c.mandou_ped
     group by 1, 2
  ),
  -- visita única: mesmo aparelho na mesma unidade = 1 por dia (cardapio_visitas_unicas, 26/11/2026); aberturas = abas
  visitas as (
    select u.evo, case when s.primeira_em >= t_ini then 'cur' when s.primeira_em < t_pfim then 'prev' end per,
           count(*) n, sum(s.aberturas) ab
      from public.cardapio_visitas_unicas(t_pini, t_fim) s join u on u.slug = s.unidade
     where (s.primeira_em >= t_ini or s.primeira_em < t_pfim)
     group by 1, 2
  ),
  env as (
    select evo, case when criado_em >= t_ini then 'cur' when criado_em < t_pfim then 'prev' end per, count(*) n
      from enviados where criado_em >= t_pini and (criado_em >= t_ini or criado_em < t_pfim) group by 1, 2
  ),
  cheg as (
    -- distinct: dois códigos do mesmo telefone em 72 h podem casar a MESMA venda
    select evo, case when chegou_em >= t_ini then 'cur' when chegou_em < t_pfim then 'prev' end per,
           count(*) chegaram, count(distinct venda_id) viraram_venda
      from casada where chegou_em >= t_pini and (chegou_em >= t_ini or chegou_em < t_pfim) group by 1, 2
  ),
  vend as (
    select evo, per,
           count(*) filter (where canal = 'cardapio') n_cardapio,
           coalesce(sum(receita) filter (where canal = 'cardapio'), 0) rs_cardapio,
           count(*) filter (where canal = 'cardapio' and source = 'bot') n_cardapio_robo,
           count(*) filter (where canal = 'robo') n_robo,
           coalesce(sum(receita) filter (where canal = 'robo'), 0) rs_robo,
           count(*) filter (where canal = 'manual') n_manual,
           coalesce(sum(receita) filter (where canal = 'manual'), 0) rs_manual
      from vendas_per group by 1, 2
  ),
  pers as (select unnest(array['cur', 'prev']) per),
  linha as (
    select u.evo, u.nome, (u.slug is not null) tem_slug, ad.estado, ad.desde, p.per,
           jsonb_build_object(
             'robo_contatos', coalesce(r.contatos, 0), 'robo_compraram', coalesce(r.compraram, 0),
             'visitas', coalesce(vi.n, 0), 'aberturas', coalesce(vi.ab, 0), 'pedidos_enviados', coalesce(en.n, 0),
             'pedidos_chegaram', coalesce(ch.chegaram, 0), 'pedidos_viraram_venda', coalesce(ch.viraram_venda, 0),
             'vendas_cardapio', coalesce(vd.n_cardapio, 0), 'rs_cardapio', round(coalesce(vd.rs_cardapio, 0), 2),
             'vendas_cardapio_robo', coalesce(vd.n_cardapio_robo, 0),
             'vendas_robo', coalesce(vd.n_robo, 0), 'rs_robo', round(coalesce(vd.rs_robo, 0), 2),
             'vendas_manual', coalesce(vd.n_manual, 0), 'rs_manual', round(coalesce(vd.rs_manual, 0), 2)
           ) m
      from u cross join pers p
      left join ad on ad.evo = u.evo
      left join robo r on r.evo = u.evo and r.per = p.per
      left join visitas vi on vi.evo = u.evo and vi.per = p.per
      left join env en on en.evo = u.evo and en.per = p.per
      left join cheg ch on ch.evo = u.evo and ch.per = p.per
      left join vend vd on vd.evo = u.evo and vd.per = p.per
  ),
  por_unidade as (
    select evo, nome, tem_slug, estado, desde,
           max(m::text) filter (where per = 'cur')::jsonb atual,
           max(m::text) filter (where per = 'prev')::jsonb anterior
      from linha group by 1, 2, 3, 4, 5
  ),
  rede as (
    select per, jsonb_object_agg(chave, total) m
      from (select l.per, kv.key chave, sum((kv.value)::numeric) total
              from linha l, jsonb_each(l.m) kv group by 1, 2) q
     group by 1
  )
  select jsonb_build_object(
    'periodo', v_per, 'hoje', v_hoje,
    'inicio', v_ini, 'fim', v_fim, 'inicio_anterior', v_pini, 'fim_anterior', v_pfim,
    'corte_anterior', case when v_corta then t_pfim end,
    'gerado_em', now(),
    'rede', jsonb_build_object('atual', (select m from rede where per = 'cur'), 'anterior', (select m from rede where per = 'prev')),
    -- todas as unidades da lista (u), inclusive sem configuração: o total bate com a lista por unidade
    'adesao', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb)
                 from (select coalesce(ad.estado, 'sem_config') estado, count(*) n from u left join ad on ad.evo = u.evo group by 1) q),
    'unidades', coalesce((select jsonb_agg(jsonb_build_object('evo', evo, 'nome', nome, 'tem_slug', tem_slug, 'estado', estado, 'cardapio_desde', desde,
                                                              'atual', atual, 'anterior', anterior) order by nome)
                            from por_unidade), '[]'::jsonb)
  ) into v;
  return v;
end;
$function$;

-- Todo dia às 4h20 de Brasília, antes da carga da cs_rede_mes (4h40)
select cron.schedule('contatos-dia', '20 7 * * *', 'select public.contatos_dia_atualizar()');

-- O resumo de quem escreveu também vale para as leituras por índice: com a tabela crescendo 5 mil linhas por dia, a faxina
-- automática só passava a cada 340 mil e cada leitura voltava à tabela para conferir as linhas novas.
alter table public.conversation_messages set (autovacuum_vacuum_insert_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
alter table public.bot_conversations set (autovacuum_vacuum_insert_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);

-- PRIMEIRA CARGA (uma por vez, fora do pico):
--   select public.contatos_dia_atualizar('2026-10-01', '2026-10-31');
--   select public.contatos_dia_atualizar('2026-11-01', '2026-11-30');
--   select public.contatos_dia_atualizar('2026-12-01');
-- CONFERIR: select min(dia), max(dia), count(*) from public.contatos_dia;   e abrir Canais de venda nos 3 períodos.
