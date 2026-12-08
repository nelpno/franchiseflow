-- Dinheiro do dono: aporte (dinheiro seu que entrou para cobrir o caixa) e retirada (dinheiro que
-- você tirou da loja para você). Pedido do Marcos (Eng. Coelho, 08/12/2026): "lançar uma entrada
-- que não fosse venda". Fica FORA do Sobrou (não é venda nem gasto): nenhuma conta da rede, do
-- relatório do mês ou do CS lê esta tabela. Só a Gestão › Resultado mostra.
--
-- ROLLBACK: drop table if exists public.dono_movimentos; drop function if exists public.dono_movimentos_autor();

create table if not exists public.dono_movimentos (
  id uuid primary key default gen_random_uuid(),
  franchise_id text not null,
  tipo text not null check (tipo in ('aporte', 'retirada')),
  valor numeric(12,2) not null check (valor > 0 and valor < 10000000),
  data date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  descricao text check (descricao is null or char_length(descricao) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dono_movimentos_franquia_data on public.dono_movimentos (franchise_id, data);

drop trigger if exists set_updated_at on public.dono_movimentos;
create trigger set_updated_at before update on public.dono_movimentos
  for each row execute function public.update_updated_at();

-- Autor = quem está logado (o front não escolhe) e não muda na edição.
create or replace function public.dono_movimentos_autor()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_by := old.created_by;
    new.franchise_id := old.franchise_id;
  end if;
  return new;
end $$;
drop trigger if exists dono_movimentos_autor on public.dono_movimentos;
create trigger dono_movimentos_autor before insert or update on public.dono_movimentos
  for each row execute function public.dono_movimentos_autor();

alter table public.dono_movimentos enable row level security;

drop policy if exists dono_movimentos_select on public.dono_movimentos;
create policy dono_movimentos_select on public.dono_movimentos for select
  using ((select public.is_admin_or_manager()) or franchise_id = any ((select public.managed_franchise_ids())::text[]));
drop policy if exists dono_movimentos_insert on public.dono_movimentos;
create policy dono_movimentos_insert on public.dono_movimentos for insert
  with check ((select public.is_admin_or_manager()) or franchise_id = any ((select public.managed_franchise_ids())::text[]));
drop policy if exists dono_movimentos_update on public.dono_movimentos;
create policy dono_movimentos_update on public.dono_movimentos for update
  using ((select public.is_admin_or_manager()) or franchise_id = any ((select public.managed_franchise_ids())::text[]))
  with check ((select public.is_admin_or_manager()) or franchise_id = any ((select public.managed_franchise_ids())::text[]));
drop policy if exists dono_movimentos_delete on public.dono_movimentos;
create policy dono_movimentos_delete on public.dono_movimentos for delete
  using ((select public.is_admin_or_manager()) or franchise_id = any ((select public.managed_franchise_ids())::text[]));

-- Tabela criada depois de 30/10/2026 some da Data API sem o grant (CLAUDE.md raiz). O anon não tem
-- uso aqui: sem grant, GET anônimo = 401 (como cliente_creditos), não só a RLS devolvendo vazio.
grant select, insert, update, delete on table public.dono_movimentos to authenticated, service_role;
revoke all on table public.dono_movimentos from anon;
