-- Gestão da unidade (Ficha): consulta própria e leve, no lugar de get_cs_relatorio_unidade (24/12/2026).
-- Por quê: a Ficha usava 6 dos 11 blocos do relatório do Assessor, e os outros varrem 21 a 30 dias de conversas. Em unidade
-- grande com o banco frio passava dos 8 s do statement_timeout e a tela abria com erro.
-- O que muda: a Ficha chama get_gestao_unidade (só tabelas pequenas) e, à parte, get_gestao_comprovantes (lê conversas; se
-- demorar ou falhar, só aquele ponto não aparece). O Assessor segue com get_cs_relatorio_unidade, sem alteração.
-- Novo no retorno: anuncio {vendas, receita} por mês e, em get_gestao_rede, a mediana da rede, na MESMA régua do quadro
-- "Retorno da verba" (get_marketing_attribution: venda ligada a contato que chegou por anúncio ÷ verba líquida).
-- Ordem: este SQL antes do front. O índice roda fora de transação e fora do horário de pico.
-- ROLLBACK: drop function if exists public.get_gestao_unidade(text); drop function if exists public.get_gestao_rede(); drop function if exists public.get_gestao_comprovantes(text); drop index concurrently if exists public.idx_conv_msg_in_imagem;

-- 1) Só as imagens que o cliente mandou: a conferência de comprovante deixa de ler todas as mensagens do mês.
create index concurrently if not exists idx_conv_msg_in_imagem
  on public.conversation_messages (franchise_id, created_at)
  where direction = 'in' and message_type = 'image';

-- 2) A consulta
create or replace function public.get_gestao_unidade(p_evo text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_m0 date;
  v_m1 date;
  v_ini date;
  r jsonb;
begin
  if not coalesce((select public.is_cs_or_admin()) or (select public.is_admin_or_manager()), false) then
    return null;
  end if;
  if p_evo is null or not exists (select 1 from public.franchises where evolution_instance_id = p_evo) then
    return jsonb_build_object('erro', 'unidade não encontrada');
  end if;
  v_m0 := date_trunc('month', v_hoje)::date;
  v_m1 := (v_m0 - interval '1 month')::date;
  v_ini := (v_m0 - interval '5 months')::date;

  with
  ms as (
    select to_char(g, 'YYYY-MM') as mes, g::date as d0
      from generate_series(v_ini::timestamp, v_m0::timestamp, interval '1 month') g
  ),
  po as (
    select to_char(ordered_at at time zone 'America/Sao_Paulo', 'YYYY-MM') as mes, round(sum(total_amount), 2) as compras, count(*) as n
      from public.purchase_orders
     where franchise_id = p_evo and status <> 'cancelado' and ordered_at >= v_ini::timestamp at time zone 'America/Sao_Paulo'
     group by 1
  ),
  mk as (
    select reference_month as mes, round(sum(amount), 2) as bruto
      from public.marketing_payments
     where franchise_id = p_evo and status = 'confirmed' and reference_month >= to_char(v_ini, 'YYYY-MM')
     group by 1
  ),
  -- venda até HOJE, direto das vendas: a cs_rede_mes soma também a venda lançada com data futura (encomenda) e dava outro
  -- número para o mesmo mês na mesma tela
  vd as (
    select to_char(s.sale_date, 'YYYY-MM') as mes, count(*) as vendas,
           sum(s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0)) as receita,
           count(c.id) as an_vendas,
           coalesce(sum(s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0)) filter (where c.id is not null), 0) as an_receita
      from public.sales s
      left join public.contacts c on c.id = s.contact_id and (c.ctwa_clid is not null or c.meta_ad_id is not null)
     where s.franchise_id = p_evo and s.sale_date >= v_ini and s.sale_date <= v_hoje
     group by 1
  ),
  meses as (
    select jsonb_agg(jsonb_build_object(
             'mes', ms.mes,
             'parcial', ms.d0 = v_m0,
             'pessoas_que_escreveram', coalesce(c.escreveram, 0),
             'vendas', coalesce(vd.vendas, 0),
             'faturamento', round(coalesce(vd.receita, 0), 2),
             'ticket_medio', round(vd.receita / nullif(vd.vendas, 0), 2),
             'chegaram_ao_pagamento_e_nao_compraram', coalesce(c.pagto_sem_compra, 0),
             'robo_disse_que_acabou', coalesce(c.acabou, 0),
             'vieram_do_anuncio', jsonb_build_object('pessoas', coalesce(c.anuncio_pessoas, 0), 'compraram', coalesce(c.anuncio_compraram, 0)),
             'escreveram_por_conta', jsonb_build_object('pessoas', coalesce(c.espont_pessoas, 0), 'compraram', coalesce(c.espont_compraram, 0)),
             'compras_a_fabrica', coalesce(po.compras, 0),
             'pedidos_a_fabrica', coalesce(po.n, 0),
             'verba_anuncio_bruta', mk.bruto,
             'anuncio', jsonb_build_object('vendas', coalesce(vd.an_vendas, 0), 'receita', round(coalesce(vd.an_receita, 0), 2))
           ) order by ms.mes) as j
      from ms
      left join public.cs_rede_mes c on c.franchise_id = p_evo and c.mes = ms.mes
      left join po on po.mes = ms.mes
      left join mk on mk.mes = ms.mes
      left join vd on vd.mes = ms.mes
  ),
  -- mês fechado da rede: posição em venda e metade da rede
  rf as (
    select r1.franchise_id, r1.faturamento, rank() over (order by r1.faturamento desc) as pos, count(*) over () as de
      from public.cs_rede_mes r1 where r1.mes = to_char(v_m1, 'YYYY-MM') and r1.faturamento > 0
  ),
  posicao as (
    select jsonb_build_array(jsonb_build_object(
             'mes', to_char(v_m1, 'YYYY-MM'),
             'faturamento', jsonb_build_object(
               'posicao', (select pos from rf where franchise_id = p_evo),
               'de', (select max(de) from rf),
               'mediana_rede', (select round(percentile_cont(0.5) within group (order by faturamento)::numeric, 2) from rf)))) as j
  ),
  inv as (
    select id, product_name, quantity from public.inventory_items where franchise_id = p_evo and active
  ),
  v60 as (
    select si.inventory_item_id, si.product_name,
           coalesce(sum(si.quantity) filter (where s.sale_date > v_hoje - 30), 0) as q30,
           coalesce(sum(si.quantity) filter (where s.sale_date <= v_hoje - 30), 0) as q_ant
      from public.sales s
      join public.sale_items si on si.sale_id = s.id
     where s.franchise_id = p_evo and s.sale_date > v_hoje - 60 and s.sale_date <= v_hoje
     group by 1, 2
  )
  select jsonb_build_object(
           'hoje', v_hoje,
           'meses', (select j from meses),
           'posicao_na_rede', (select j from posicao),
           'estoque', jsonb_build_object('campeoes_de_venda_zerados',
              (select jsonb_agg(jsonb_build_object('produto', t.product_name, 'vendidos_60d', t.tot) order by t.tot desc)
                 from (select v60.product_name, v60.q30 + v60.q_ant as tot from v60 join inv on inv.id = v60.inventory_item_id
                        where inv.quantity <= 0 order by 2 desc limit 5) t)),
           'produtos', jsonb_build_object(
              'mais_vendidos_30d', (select jsonb_agg(jsonb_build_object('produto', t.product_name, 'unidades_30d', t.q30, 'unidades_30d_anteriores', t.q_ant) order by t.q30 desc)
                                      from (select product_name, sum(q30) as q30, sum(q_ant) as q_ant from v60 group by 1 having sum(q30) > 0 order by 2 desc limit 8) t),
              'que_cairam', (select jsonb_agg(jsonb_build_object('produto', t.product_name, 'unidades_30d_anteriores', t.q_ant, 'unidades_30d', t.q30) order by t.q_ant - t.q30 desc)
                               from (select product_name, sum(q30) as q30, sum(q_ant) as q_ant from v60 group by 1
                                      having sum(q_ant) >= 5 and sum(q30) <= 0.5 * sum(q_ant) order by sum(q_ant) - sum(q30) desc limit 5) t)),
           'compras_a_fabrica', jsonb_build_object('dias_desde_o_ultimo_entregue',
              (select v_hoje - max(delivered_at at time zone 'America/Sao_Paulo')::date from public.purchase_orders where franchise_id = p_evo and status = 'entregue'))
         )
    into r;
  return r;
end
$function$;

revoke all on function public.get_gestao_unidade(text) from public, anon;
grant execute on function public.get_gestao_unidade(text) to authenticated, service_role;

-- 3) Metade da rede no retorno do anúncio do último mês fechado. À parte porque é igual para todas as fichas e era 3/4 da
-- leitura: o app pede uma vez e guarda por 12 horas.
create or replace function public.get_gestao_rede()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_m0 date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_m1 date := (date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '1 month')::date;
  r jsonb;
begin
  if not coalesce((select public.is_cs_or_admin()) or (select public.is_admin_or_manager()), false) then
    return null;
  end if;
  with
  ret as (
    select vb.franchise_id, coalesce(v.receita, 0) / nullif(vb.bruto, 0) as por_real_bruto
      from (select franchise_id, sum(amount) as bruto from public.marketing_payments
             where status = 'confirmed' and reference_month = to_char(v_m1, 'YYYY-MM') group by 1) vb
      left join (select s.franchise_id, sum(s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0)) as receita
                   from public.sales s
                   join public.contacts c on c.id = s.contact_id and (c.ctwa_clid is not null or c.meta_ad_id is not null)
                  where s.sale_date >= v_m1 and s.sale_date < v_m0 group by 1) v on v.franchise_id = vb.franchise_id
  )
  select jsonb_build_object('mes', to_char(v_m1, 'YYYY-MM'),
                            'mediana_por_real_bruto', round(percentile_cont(0.5) within group (order by por_real_bruto)::numeric, 2))
    into r
    from ret;
  return r;
end
$function$;

revoke all on function public.get_gestao_rede() from public, anon;
grant execute on function public.get_gestao_rede() to authenticated, service_role;

-- 4) Imagem que o cliente mandou depois do Pix e que não virou venda lançada (30 dias). Mesma regra do relatório do Assessor.
create or replace function public.get_gestao_comprovantes(p_evo text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  r jsonb;
begin
  if not coalesce((select public.is_cs_or_admin()) or (select public.is_admin_or_manager()), false) then
    return null;
  end if;
  with
  img as (
    select distinct on (x.conversation_id) x.conversation_id, x.created_at, public.normalize_phone_key(x.contact_phone) as tel
      from public.conversation_messages x
     where x.franchise_id = p_evo and x.direction = 'in' and x.message_type = 'image' and x.created_at > now() - interval '30 days'
       and exists (select 1 from public.conversation_messages o
                    where o.conversation_id = x.conversation_id and o.direction = 'out' and o.created_at < x.created_at and o.content ~* 'pix')
     order by x.conversation_id, x.created_at
  )
  select jsonb_build_object('imagens_depois_do_pix_sem_venda_lancada', count(*),
                            'datas', jsonb_agg(to_char(i.created_at at time zone 'America/Sao_Paulo', 'DD/MM') order by i.created_at desc))
    into r
    from img i
   where i.tel is not null
     and not exists (select 1 from public.sales s
                      where s.franchise_id = p_evo and public.normalize_phone_key(s.contact_phone) = i.tel
                        and s.sale_date between (i.created_at at time zone 'America/Sao_Paulo')::date - 1
                                            and (i.created_at at time zone 'America/Sao_Paulo')::date + 3);
  return r;
end
$function$;

revoke all on function public.get_gestao_comprovantes(text) from public, anon;
grant execute on function public.get_gestao_comprovantes(text) to authenticated, service_role;
