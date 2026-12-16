-- Código de barras (EAN-13) dos pacotes da Maxi, para bipar o produto na venda (pedido do Paulo, Embu, 16/12/2026).
-- Global (o mesmo pacote em todas as unidades); liga no inventory_items da unidade pelo product_name.
-- Fonte: aba "Códigos de barra" da planilha "Maxi - Gestão.xlsx" (28 EAN, dígito verificador conferido).
-- Sem EAN nosso: os 2 molhos de 250 g e o pão de queijo (revenda, código do fabricante) e os produtos da unidade.
-- Escrita só pela service role (nenhuma policy de escrita); leitura para quem está logado; anon sem grant (401).
--
-- ROLLBACK:
--   drop table if exists public.produto_codigo_barras;

create table if not exists public.produto_codigo_barras (
  ean          text primary key check (ean ~ '^[0-9]{8,14}$'),
  product_name text not null,
  created_at   timestamptz not null default now()
);

alter table public.produto_codigo_barras enable row level security;

drop policy if exists produto_codigo_barras_ler on public.produto_codigo_barras;
create policy produto_codigo_barras_ler on public.produto_codigo_barras
  for select to authenticated using (true);

revoke all on table public.produto_codigo_barras from anon, public;
grant select on table public.produto_codigo_barras to authenticated;
grant select, insert, update, delete on table public.produto_codigo_barras to service_role;

insert into public.produto_codigo_barras (ean, product_name) values
  ('7898232120015', 'Massa de Lasanha - 500g'),
  ('7898232120022', 'Nhoque de Batata - 1kg'),
  ('7898232120237', 'Nhoque de Batata - 500g'),
  ('7898232120244', 'Massa de Pastel - 500g (rolo)'),
  ('7898232120251', 'Massa de Pastel - 1kg (rolo)'),
  ('7898232120039', 'Rondelli 4 Queijos - 700g Rolo'),
  ('7898232120053', 'Rondelli Presunto e Mussarela - 700g Rolo'),
  ('7898232120046', 'Rondelli Frango e Requeijão - 700g Rolo'),
  ('7898232120220', 'Rondelli Brócolis e Mussarela - 700g Rolo'),
  ('7898232120268', 'Rondelli 4 Queijos - 500g Fatiado'),
  ('7898232120275', 'Rondelli Presunto e Mussarela - 500g Fatiado'),
  ('7898232120060', 'Canelone 4 Queijos - 700g'),
  ('7898232120077', 'Canelone Presunto e Mussarela - 700g'),
  ('7898232120084', 'Canelone Frango e Requeijão - 700g'),
  ('7898232120282', 'Canelone Brócolis e Mussarela - 700g'),
  ('7898232120121', 'Conchiglione 4 Queijos - 700g'),
  ('7898232120114', 'Conchiglione Presunto e Mussarela - 700g'),
  ('7898232120138', 'Conchiglione Frango e Requeijão - 700g'),
  ('7898232120299', 'Conchiglione Brócolis e Mussarela - 700g'),
  ('7898232120183', 'Sofioli 4 Queijos - 700g'),
  ('7898232120367', 'Sofioli Presunto e Mussarela - 700g'),
  ('7898232120374', 'Sofioli Frango e Requeijão - 700g'),
  ('7898232120350', 'Sofioli Brócolis e Mussarela - 700g'),
  ('7898232120312', 'Nhoque Recheado com Mussarela - 700g'),
  ('7898232120329', 'Nhoque Recheado com Presunto e Mussarela - 700g'),
  ('7898232120381', 'Nhoque Recheado com 4 Queijos - 700g'),
  ('7898232120336', 'Nhoque Recheado com Calabresa - 700g'),
  ('7898232120398', 'Sofioli Ricota, Nozes e Uva-passa - 700g')
on conflict (ean) do update set product_name = excluded.product_name;
