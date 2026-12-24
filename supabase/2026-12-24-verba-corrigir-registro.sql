-- Verba do anúncio: a franqueada corrige o próprio registro enquanto a Maxi não confirmou (24/12/2026).
-- Antes: a tela deixava editar, mas o banco recusava mudar o valor ("Sem permissão", caso Ubatuba R$ 400,09) e
-- recusado era beco sem saída (não reenviava, e o índice único do mês impedia registrar de novo).
-- Agora: em conferência ou recusado = muda valor e comprovante; recusado volta para conferência.
-- Segue só da franqueadora: confirmar, recusar, marcar campanha, unidade, mês e tipo. Confirmado não muda valor.
-- Tela: src/components/marketing/MarketingPaymentSection.jsx (edicaoDaVerba em src/lib/pagamentos.js).
-- ROLLBACK: reaplicar docs/db-backups/guard_marketing_payment_approval.2026-12-24-antes.sql

create or replace function public.guard_marketing_payment_approval()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or public.is_admin_or_manager() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if coalesce(new.status, 'pending') <> 'pending' then
      raise exception 'Pagamento de marketing entra como pendente; a confirmacao e da franqueadora'
        using errcode = '42501';
    end if;
    if new.campaign_raised_at is not null or new.campaign_raised_by is not null then
      raise exception 'Marcar campanha como subida e exclusivo da franqueadora'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Recusado volta para a conferência quando ela corrige; o resto do status é da franqueadora.
  if new.status is distinct from old.status
     and not (old.status = 'rejected' and new.status = 'pending') then
    raise exception 'Confirmar ou recusar pagamento de marketing e exclusivo da franqueadora'
      using errcode = '42501';
  end if;

  if new.campaign_raised_at is distinct from old.campaign_raised_at
     or new.campaign_raised_by is distinct from old.campaign_raised_by then
    raise exception 'Marcar campanha como subida e exclusivo da franqueadora'
      using errcode = '42501';
  end if;

  -- Valor: corrige enquanto a franqueadora não confirmou.
  if new.amount is distinct from old.amount and old.status = 'confirmed' then
    raise exception 'O valor nao pode ser alterado depois de confirmado'
      using errcode = '42501';
  end if;

  if new.franchise_id is distinct from old.franchise_id
     or new.reference_month is distinct from old.reference_month
     or new.kind is distinct from old.kind then
    raise exception 'Unidade, mes e tipo nao podem ser alterados apos o registro'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;
