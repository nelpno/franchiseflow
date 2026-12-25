-- Nonna: o histórico de perguntas e respostas (assistente_log) fica 6 meses (decisão do Nelson, 24/12/2026).
-- Por quê: guarda o que a franqueada escreveu; 6 meses bastam para afinar as respostas e comparar períodos.
-- O registro mais antigo é de 15/12/2026: nada sai antes de junho de 2027. Mesmo padrão das outras retenções (pg_cron).
-- ROLLBACK: select cron.unschedule('assistente-log-retencao-6m');
select cron.schedule('assistente-log-retencao-6m', '35 4 * * *',
  $$delete from public.assistente_log where created_at < now() - interval '6 months'$$);
