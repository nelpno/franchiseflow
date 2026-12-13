-- 13/12/2026 (Renato/Ribeirao): cancelar o pedido a fabrica deixava as encomendas somadas a ele
-- em "pedida" presas ao pedido cancelado; no pedido novo elas nao apareciam para somar.
-- Agora, quando o pedido vira 'cancelado', as encomendas dele voltam a 'aberta'.
-- Rollback: drop trigger purchase_orders_soltar_encomendas on public.purchase_orders;
--           drop function public.soltar_encomendas_do_pedido_cancelado();
create or replace function public.soltar_encomendas_do_pedido_cancelado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.encomendas
     set status = 'aberta', purchase_order_id = null, pedida_em = null
   where purchase_order_id = new.id and status = 'pedida';
  return new;
end;
$$;

create or replace trigger purchase_orders_soltar_encomendas
  after update of status on public.purchase_orders
  for each row
  when (new.status = 'cancelado' and old.status is distinct from 'cancelado')
  execute function public.soltar_encomendas_do_pedido_cancelado();
