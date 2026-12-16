-- Nonna (assistente da franqueada), 16/12/2026: quais ferramentas de dados cada resposta usou (afinação do eval).
-- ROLLBACK: alter table public.assistente_log drop column if exists ferramentas;
alter table public.assistente_log add column if not exists ferramentas text[] not null default '{}';
