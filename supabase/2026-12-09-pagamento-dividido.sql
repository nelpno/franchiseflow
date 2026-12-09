-- 09/12/2026: pagamento dividido em 2 formas na venda manual (Suzano, Mogi; Cajamar e Americana já anotavam na observação).
-- payment_method = 1ª forma; payment_method_2 / payment_value_2 = 2ª forma e quanto foi nela (base sem taxa:
-- subtotal - desconto + frete); 1ª parte = base - payment_value_2. card_fee_percent = % da 1ª parte,
-- card_fee_percent_2 = % da 2ª; card_fee_amount continua sendo a taxa TOTAL (o DRE não muda).
--
-- ROLLBACK:
--   1) aplicar docs/db-backups/save_sale_with_items.2026-12-09-antes-pagamento-dividido.sql
--   2) alter table public.sales drop constraint if exists sales_pagamento_2_check,
--        drop column if exists payment_method_2, drop column if exists payment_value_2, drop column if exists card_fee_percent_2;

alter table public.sales
  add column if not exists payment_method_2 text,
  add column if not exists payment_value_2 numeric(12,2),
  add column if not exists card_fee_percent_2 numeric;

alter table public.sales drop constraint if exists sales_pagamento_2_check;
alter table public.sales add constraint sales_pagamento_2_check check (
  (payment_method_2 is null and payment_value_2 is null)
  or (payment_method_2 is not null and payment_value_2 > 0)
);

comment on column public.sales.payment_method_2 is '2ª forma de pagamento da venda (null = uma forma só). 09/12/2026';
comment on column public.sales.payment_value_2 is 'Quanto foi na 2ª forma, sem taxa (base = value - discount_amount + delivery_fee). 09/12/2026';
comment on column public.sales.card_fee_percent_2 is 'Taxa (%) da 2ª forma; card_fee_amount já soma as duas. 09/12/2026';

CREATE OR REPLACE FUNCTION public.save_sale_with_items(p_sale_id uuid DEFAULT NULL::uuid, p_sale_data jsonb DEFAULT '{}'::jsonb, p_items jsonb DEFAULT '[]'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sale_id UUID;
  v_client_id UUID;
  v_item JSONB;
BEGIN
  IF p_sale_id IS NOT NULL THEN
    UPDATE sales SET
      value = (p_sale_data->>'value')::numeric,
      contact_id = CASE WHEN p_sale_data->>'contact_id' IS NOT NULL AND p_sale_data->>'contact_id' != ''
                        THEN (p_sale_data->>'contact_id')::uuid ELSE NULL END,
      source = COALESCE(p_sale_data->>'source', 'manual'),
      payment_method = p_sale_data->>'payment_method',
      -- 09/12/2026 pagamento dividido em 2 formas (sem a chave = tela antiga: mantém)
      payment_method_2 = CASE WHEN p_sale_data ? 'payment_method_2' THEN NULLIF(p_sale_data->>'payment_method_2', '') ELSE sales.payment_method_2 END,
      payment_value_2 = CASE WHEN p_sale_data ? 'payment_method_2' THEN NULLIF(p_sale_data->>'payment_value_2', '')::numeric ELSE sales.payment_value_2 END,
      card_fee_percent_2 = CASE WHEN p_sale_data ? 'payment_method_2' THEN NULLIF(p_sale_data->>'card_fee_percent_2', '')::numeric ELSE sales.card_fee_percent_2 END,
      card_fee_percent = (p_sale_data->>'card_fee_percent')::numeric,
      card_fee_amount = (p_sale_data->>'card_fee_amount')::numeric,
      fee_passed_to_customer = NULLIF(p_sale_data->>'fee_passed_to_customer', '')::boolean,
      delivery_method = p_sale_data->>'delivery_method',
      delivery_fee = COALESCE((p_sale_data->>'delivery_fee')::numeric, 0),
      discount_amount = COALESCE((p_sale_data->>'discount_amount')::numeric, 0),
      discount_type = p_sale_data->>'discount_type',
      discount_input = (p_sale_data->>'discount_input')::numeric,
      -- 23/11 crédito: parte do discount_amount que é crédito do cliente (sem a chave = tela antiga: mantém)
      credito_usado = CASE WHEN p_sale_data ? 'credito_usado' THEN round(COALESCE(NULLIF(p_sale_data->>'credito_usado', '')::numeric, 0), 2) ELSE LEAST(sales.credito_usado, COALESCE((p_sale_data->>'discount_amount')::numeric, 0)) END,
      -- 11b: motivo do desconto (só muda se a tela mandar; tela antiga não apaga)
      desconto_origem = CASE WHEN p_sale_data ? 'desconto_origem' THEN NULLIF(p_sale_data->>'desconto_origem', '') ELSE sales.desconto_origem END,
      desconto_codigo = CASE WHEN p_sale_data ? 'desconto_codigo' THEN NULLIF(upper(btrim(p_sale_data->>'desconto_codigo')), '') ELSE sales.desconto_codigo END,
      net_value = (p_sale_data->>'net_value')::numeric,
      sale_date = (p_sale_data->>'sale_date')::date,
      observacoes = p_sale_data->>'observacoes',
      customer_address = CASE WHEN p_sale_data ? 'customer_address'
                              THEN NULLIF(p_sale_data->>'customer_address', '')
                              ELSE sales.customer_address END,
      customer_neighborhood = CASE WHEN p_sale_data ? 'customer_neighborhood'
                                   THEN NULLIF(p_sale_data->>'customer_neighborhood', '')
                                   ELSE sales.customer_neighborhood END
    WHERE id = p_sale_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Venda % nao encontrada ou sem permissao', p_sale_id;
    END IF;

    DELETE FROM sale_items WHERE sale_id = p_sale_id;
    v_sale_id := p_sale_id;
  ELSE
    v_client_id := NULLIF(p_sale_data->>'client_id', '')::uuid;

    INSERT INTO sales (id, franchise_id, value, contact_id, source, payment_method,
      card_fee_percent, card_fee_amount, fee_passed_to_customer, delivery_method, delivery_fee,
      discount_amount, discount_type, discount_input, net_value, sale_date, observacoes,
      customer_address, customer_neighborhood, payment_confirmed, confirmed_at, desconto_origem, desconto_codigo, credito_usado,
      payment_method_2, payment_value_2, card_fee_percent_2)
    VALUES (
      COALESCE(v_client_id, gen_random_uuid()),
      p_sale_data->>'franchise_id',
      (p_sale_data->>'value')::numeric,
      CASE WHEN p_sale_data->>'contact_id' IS NOT NULL AND p_sale_data->>'contact_id' != ''
           THEN (p_sale_data->>'contact_id')::uuid ELSE NULL END,
      COALESCE(p_sale_data->>'source', 'manual'),
      p_sale_data->>'payment_method',
      (p_sale_data->>'card_fee_percent')::numeric,
      (p_sale_data->>'card_fee_amount')::numeric,
      NULLIF(p_sale_data->>'fee_passed_to_customer', '')::boolean,
      p_sale_data->>'delivery_method',
      COALESCE((p_sale_data->>'delivery_fee')::numeric, 0),
      COALESCE((p_sale_data->>'discount_amount')::numeric, 0),
      p_sale_data->>'discount_type',
      (p_sale_data->>'discount_input')::numeric,
      (p_sale_data->>'net_value')::numeric,
      (p_sale_data->>'sale_date')::date,
      p_sale_data->>'observacoes',
      NULLIF(p_sale_data->>'customer_address', ''),
      NULLIF(p_sale_data->>'customer_neighborhood', ''),
      -- S6.2: venda que nasce recebida grava o recebimento NA MESMA transação (só no INSERT;
      -- a nova tentativa que cai no ON CONFLICT não mexe no recebimento; editar também não).
      COALESCE(NULLIF(p_sale_data->>'payment_confirmed', '')::boolean, false),
      CASE WHEN COALESCE(NULLIF(p_sale_data->>'payment_confirmed', '')::boolean, false) THEN now() END,
      NULLIF(p_sale_data->>'desconto_origem', ''),
      NULLIF(upper(btrim(p_sale_data->>'desconto_codigo')), ''),
      -- 23/11 crédito
      round(COALESCE(NULLIF(p_sale_data->>'credito_usado', '')::numeric, 0), 2),
      -- 09/12/2026 pagamento dividido
      NULLIF(p_sale_data->>'payment_method_2', ''),
      NULLIF(p_sale_data->>'payment_value_2', '')::numeric,
      NULLIF(p_sale_data->>'card_fee_percent_2', '')::numeric
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO v_sale_id;

    IF v_sale_id IS NULL THEN
      -- Ja gravada numa tentativa anterior: devolve o id, sem duplicar venda nem itens.
      SELECT id INTO v_sale_id FROM sales WHERE id = v_client_id;
      IF v_sale_id IS NULL THEN
        RAISE EXCEPTION 'Venda % nao encontrada ou sem permissao', v_client_id;
      END IF;
      RETURN v_sale_id;
    END IF;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO sale_items (sale_id, inventory_item_id, product_name, quantity, unit_price, cost_price)
    VALUES (
      v_sale_id,
      (v_item->>'inventory_item_id')::uuid,
      v_item->>'product_name',
      COALESCE((v_item->>'quantity')::int, 1),
      (v_item->>'unit_price')::numeric,
      (v_item->>'cost_price')::numeric
    );
  END LOOP;

  RETURN v_sale_id;
END;
$function$
;
