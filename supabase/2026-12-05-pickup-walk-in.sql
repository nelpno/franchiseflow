-- Loja: "Cliente pode vir comprar sem pedir antes" (pickup_walk_in), pedido da Nathallie (São Miguel), 05/12/2026.
-- Só vale com pickup_is_store=true (o app zera a caixa ao desmarcar Loja); padrão false = nenhuma unidade muda.
-- O robô V5 lê pela vw_dadosunidade (linha da Retirada no systemMessage do Cerebro Enxuto CB).
--
-- ROLLBACK: a coluna desligada não tem efeito. Para tirar de vez (só se nada mais ler):
--   1) recriar a view sem a última coluna: drop view public.vw_dadosunidade; + create view ... with (security_invoker = true)
--      com a definição de docs/db-backups/vw_dadosunidade.2026-12-05-antes-walk-in.sql (+ grants de antes);
--   2) alter table public.franchise_configurations drop column pickup_walk_in;

alter table public.franchise_configurations
  add column if not exists pickup_walk_in boolean not null default false;

comment on column public.franchise_configurations.pickup_walk_in is
  'Loja (pickup_is_store): cliente pode vir comprar na hora sem pedir antes pelo WhatsApp. Robô diz que pode vir e escolher o que tiver. 05/12/2026.';

-- Acrescenta a coluna no FIM da view (create or replace aceita), mantendo security_invoker.
do $$
declare
  def text := pg_get_viewdef('public.vw_dadosunidade'::regclass, true);
  novo text;
begin
  if def ~ 'pickup_walk_in' then
    raise notice 'vw_dadosunidade já tem pickup_walk_in';
    return;
  end if;
  novo := regexp_replace(def, '(\s+vale_bandeiras)\s+FROM franchise_configurations fc;?\s*$',
                         '\1,' || chr(10) || '    COALESCE(pickup_walk_in, false) AS pickup_walk_in' || chr(10) || '   FROM franchise_configurations fc');
  if novo = def then
    raise exception 'âncora "vale_bandeiras FROM franchise_configurations fc" não achada no fim da view';
  end if;
  execute 'create or replace view public.vw_dadosunidade with (security_invoker = true) as ' || novo;
end $$;
