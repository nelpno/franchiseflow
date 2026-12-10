-- Taxa do crédito por bandeira (Suzano, 10/12/2026). Fora de payment_fees de propósito:
-- o prompt do robô V5 imprime payment_fees inteiro; a bandeira só o caixa sabe (saleCalc.taxasPorBandeira).
-- Formato: {"visa": 3.1, "master": 3.1, "elo": 4.2, "amex": 4.5}; null = a unidade não usa.
ALTER TABLE public.franchise_configurations
  ADD COLUMN IF NOT EXISTS card_brand_fees jsonb DEFAULT NULL;
COMMENT ON COLUMN public.franchise_configurations.card_brand_fees IS
  'Taxa (%) do crédito por bandeira, só para o caixa do app (visa/master/elo/amex). O robô usa payment_fees.credit.';
