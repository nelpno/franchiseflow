-- 2026-11-30 — get_bi_trafego_admin: BI de tráfego pago, SÓ ADMIN/GERENTE (prévia; NÃO aplicada)
--
-- POR QUE
--   O que o gestor de tráfego mede (R$ por comprador em 7 dias, por unidade, por massa, por tipo de
--   anúncio, anúncio por anúncio, rastreio quebrado) hoje só sai de script. `meta_ad_dia` e `meta_adset`
--   são tabelas só da service role (sem RLS para o app), então a tela só lê por RPC SECURITY DEFINER
--   que confere o admin no corpo. Proposta: marketing/bi-trafego/PROPOSTA.md.
--
-- O QUE DEVOLVE (um jsonb; a tela e o motor de ações em src/lib/biTrafegoAcoes.js só leem isto)
--   periodo   { ini, ate, fim_mes, parcial, vazio }  ate = o menor entre o fim do mês e HOJE-8 (BRT):
--             comprador conta 7 dias depois do clique, então clique mais novo que isso não tem venda fechada.
--   rede      gasto do Meta, gasto sem unidade, conversas, contatos de anúncio, compradores, receita em 7 dias,
--             compradores ligados a anúncio que o Meta não devolveu ("fora")
--   unidades  por unidade (franchise_id = evolution_instance_id): gasto, conversas, contatos, compradores, rec7
--   massas    por massa (lida do NOME do anúncio, regra única abaixo)
--   tipos     vídeo × imagem
--   anuncios  por anúncio (ad_id): unidade, nome, massa, tipo, gasto, conversas, contatos, compradores, rec7
--   alertas   últimos 3 dias da rotina gestor-trafego (A7 robô fora, A2 rastreio, S1 caro, S2 barata sem comprador)
--
-- COMO CONTA (igual à análise de 17/11 e à skill gestor-trafego-maxi)
--   contato de anúncio = contacts.meta_ad_id; clique = meta_referral_at, senão created_at (BRT);
--   comprador em 7 dias = venda da MESMA unidade, mesmos 8 últimos dígitos do telefone, de D0 a D0+7;
--   receita = value - discount_amount + delivery_fee. Por telefone dá ~20% mais compradores que por
--   contact_id (318 × 261 em nov/2026): é o número do gestor, NÃO o do get_marketing_attribution (último
--   clique, recompra inclusa). A tela rotula os dois.
--   Massa e tipo vêm do nome do anúncio: nome fora do padrão cai em "Outro"; `[IMG` no início = imagem,
--   o resto = vídeo. A massa é a do anúncio que trouxe o contato, não a que ele comprou.
--
-- CUSTO: lê meta_ad_dia do mês (~20 mil linhas), contatos do mês (~12 mil) e vendas do mês + 7 dias.
--   Rodar o SELECT equivalente em 30/11/2026 (mês 2026-11, até 22/11) levou poucos segundos.
--
-- ROLLBACK
--   drop function if exists public.get_bi_trafego_admin(text);
create or replace function public.get_bi_trafego_admin(p_month text)  -- 'AAAA-MM'
returns jsonb
language plpgsql
stable
security definer
set search_path = 'public'
as $$
begin
  -- só admin ou gerente (mesmo helper do get_marketing_attribution); sem permissão = nada
  if not coalesce((select public.is_admin_or_manager()), false) then
    return null;
  end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    return null;
  end if;

  return (
  with
  per as (
    select to_date(p_month || '-01', 'YYYY-MM-DD') as ini,
           (to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date as fim_mes,
           least((to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month - 1 day')::date,
                 (now() at time zone 'America/Sao_Paulo')::date - 8) as ate
  ),
  -- regra única de massa e tipo (nome do anúncio); o nome mais recente de cada ad_id
  info as (
    select ad_id, anuncio,
      case when upper(anuncio) like '%CONCHIGLIONE%' then 'Conchiglione'
           when upper(anuncio) like '%RONDELLI%'     then 'Rondelli'
           when upper(anuncio) like '%SOFIOLI%'      then 'Sofioli'
           when upper(anuncio) like '%CANELONE%'     then 'Canelone'
           when upper(anuncio) like '%NHOQUE%'       then 'Nhoque'
           else 'Outro' end as massa,
      case when upper(anuncio) like '[IMG%' then 'imagem' else 'video' end as tipo
    from (
      select ad_id, (array_agg(anuncio order by dia desc))[1] as anuncio
      from meta_ad_dia where anuncio is not null group by ad_id
    ) x
  ),
  meta0 as (
    select d.ad_id, d.gasto, d.conversas, a.franchise_id as fid
    from meta_ad_dia d
    join per on d.dia between per.ini and per.ate
    left join meta_adset a on a.adset_id = d.adset_id
  ),
  ct as (
    select c.id, c.franchise_id as fid, c.meta_ad_id as ad_id,
           right(regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g'), 8) as p8,
           (coalesce(c.meta_referral_at, c.created_at) at time zone 'America/Sao_Paulo')::date as d0
    from contacts c, per
    where c.meta_ad_id is not null
      and (coalesce(c.meta_referral_at, c.created_at) at time zone 'America/Sao_Paulo')::date between per.ini and per.ate
  ),
  -- anúncio de conjunto sem unidade no cadastro (meta_adset.franchise_id nulo) herda a unidade em que
  -- a maioria dos contatos dele caiu (mesma regra da rotina gestor-trafego)
  ad_un as (
    select ad_id, mode() within group (order by fid) as fid from ct where fid is not null group by ad_id
  ),
  meta as (
    select m.ad_id, m.gasto, m.conversas, coalesce(m.fid, u.fid) as fid
    from meta0 m left join ad_un u on u.ad_id = m.ad_id
  ),
  sv as (
    select s.franchise_id as fid,
           right(regexp_replace(coalesce(s.contact_phone, ''), '\D', '', 'g'), 8) as p8,
           s.sale_date,
           s.value - coalesce(s.discount_amount, 0) + coalesce(s.delivery_fee, 0) as liq
    from sales s, per
    where s.sale_date between per.ini and per.ate + 7
  ),
  cb as (
    select ct.id, ct.fid, ct.ad_id, count(sv.sale_date)::int as n7, coalesce(sum(sv.liq), 0) as rec7
    from ct
    left join sv on sv.fid = ct.fid and length(ct.p8) = 8 and sv.p8 = ct.p8
                and sv.sale_date between ct.d0 and ct.d0 + 7
    group by ct.id, ct.fid, ct.ad_id
  ),
  u_meta as (
    select fid, sum(gasto) as gasto, sum(conversas) as conversas from meta where fid is not null group by fid
  ),
  u_ct as (
    select fid, count(*) as contatos, count(*) filter (where n7 > 0) as compradores, sum(rec7) as rec7
    from cb where fid is not null group by fid
  ),
  unidades as (
    select coalesce(m.fid, c.fid) as fid,
           coalesce(m.gasto, 0) as gasto, coalesce(m.conversas, 0) as conversas,
           coalesce(c.contatos, 0) as contatos, coalesce(c.compradores, 0) as compradores, coalesce(c.rec7, 0) as rec7
    from u_meta m full join u_ct c on c.fid = m.fid
  ),
  m_meta as (
    select coalesce(i.massa, 'Outro') as massa, sum(m.gasto) as gasto, sum(m.conversas) as conversas
    from meta m left join info i on i.ad_id = m.ad_id group by 1
  ),
  m_ct as (
    select i.massa, count(*) as contatos, count(*) filter (where b.n7 > 0) as compradores, sum(b.rec7) as rec7
    from cb b join info i on i.ad_id = b.ad_id group by 1
  ),
  massas as (
    select coalesce(a.massa, b.massa) as massa,
           coalesce(a.gasto, 0) as gasto, coalesce(a.conversas, 0) as conversas,
           coalesce(b.contatos, 0) as contatos, coalesce(b.compradores, 0) as compradores, coalesce(b.rec7, 0) as rec7
    from m_meta a full join m_ct b on b.massa = a.massa
  ),
  t_meta as (
    select coalesce(i.tipo, 'video') as tipo, sum(m.gasto) as gasto, sum(m.conversas) as conversas
    from meta m left join info i on i.ad_id = m.ad_id group by 1
  ),
  t_ct as (
    select i.tipo, count(*) as contatos, count(*) filter (where b.n7 > 0) as compradores, sum(b.rec7) as rec7
    from cb b join info i on i.ad_id = b.ad_id group by 1
  ),
  tipos as (
    select coalesce(a.tipo, b.tipo) as tipo,
           coalesce(a.gasto, 0) as gasto, coalesce(a.conversas, 0) as conversas,
           coalesce(b.contatos, 0) as contatos, coalesce(b.compradores, 0) as compradores, coalesce(b.rec7, 0) as rec7
    from t_meta a full join t_ct b on b.tipo = a.tipo
  ),
  a_meta as (
    select ad_id, max(fid) as fid, sum(gasto) as gasto, sum(conversas) as conversas from meta group by ad_id
  ),
  a_ct as (
    select ad_id, count(*) as contatos, count(*) filter (where n7 > 0) as compradores, sum(rec7) as rec7
    from cb group by ad_id
  ),
  anuncios as (
    select a.ad_id, a.fid, i.anuncio, coalesce(i.massa, 'Outro') as massa, coalesce(i.tipo, 'video') as tipo,
           a.gasto, a.conversas, coalesce(c.contatos, 0) as contatos,
           coalesce(c.compradores, 0) as compradores, coalesce(c.rec7, 0) as rec7
    from a_meta a
    left join info i on i.ad_id = a.ad_id
    left join a_ct c on c.ad_id = a.ad_id
    where a.gasto >= 20 or coalesce(c.compradores, 0) > 0
  ),
  al as (
    select distinct on (codigo, franchise_id) codigo, franchise_id, dia, mensagem
    from ads_alerta
    where dia >= (now() at time zone 'America/Sao_Paulo')::date - 3
      and codigo in ('A7', 'A2', 'S1', 'S2')
    order by codigo, franchise_id, dia desc
  )
  select jsonb_build_object(
    'periodo', (select jsonb_build_object('ini', ini, 'ate', ate, 'fim_mes', fim_mes,
                                          'parcial', ate < fim_mes, 'vazio', ate < ini) from per),
    'rede', jsonb_build_object(
      'gasto', coalesce((select sum(gasto) from meta), 0),
      'gasto_sem_unidade', coalesce((select sum(gasto) from meta where fid is null), 0),
      'conversas', coalesce((select sum(conversas) from meta), 0),
      'contatos', (select count(*) from cb),
      'compradores', (select count(*) from cb where n7 > 0),
      'rec7', coalesce((select sum(rec7) from cb), 0),
      'compradores_fora', (select count(*) from cb where n7 > 0 and ad_id not in (select ad_id from info))
    ),
    'unidades', coalesce((select jsonb_agg(jsonb_build_object(
        'franchise_id', fid, 'gasto', round(gasto, 2), 'conversas', conversas, 'contatos', contatos,
        'compradores', compradores, 'rec7', round(rec7, 2)) order by gasto desc) from unidades), '[]'::jsonb),
    'massas', coalesce((select jsonb_agg(jsonb_build_object(
        'massa', massa, 'gasto', round(gasto, 2), 'conversas', conversas, 'contatos', contatos,
        'compradores', compradores, 'rec7', round(rec7, 2)) order by gasto desc) from massas), '[]'::jsonb),
    'tipos', coalesce((select jsonb_agg(jsonb_build_object(
        'tipo', tipo, 'gasto', round(gasto, 2), 'conversas', conversas, 'contatos', contatos,
        'compradores', compradores, 'rec7', round(rec7, 2)) order by gasto desc) from tipos), '[]'::jsonb),
    'anuncios', coalesce((select jsonb_agg(jsonb_build_object(
        'ad_id', ad_id, 'franchise_id', fid, 'anuncio', anuncio, 'massa', massa, 'tipo', tipo,
        'gasto', round(gasto, 2), 'conversas', conversas, 'contatos', contatos,
        'compradores', compradores, 'rec7', round(rec7, 2)) order by gasto desc) from anuncios), '[]'::jsonb),
    'alertas', coalesce((select jsonb_agg(jsonb_build_object(
        'codigo', codigo, 'franchise_id', franchise_id, 'dia', dia, 'mensagem', mensagem)) from al), '[]'::jsonb)
  )
  );
end;
$$;

revoke all on function public.get_bi_trafego_admin(text) from public, anon;
grant execute on function public.get_bi_trafego_admin(text) to authenticated;
