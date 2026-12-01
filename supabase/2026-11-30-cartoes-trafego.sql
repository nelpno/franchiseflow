-- 2026-11-30 — Cartões de tráfego no Mural do CS (aplicada em 01/12/2026)
--
-- ROLLBACK (desfaz tudo o que este arquivo cria)
--   drop index if exists public.ads_recomendacao_cs_task;
--   alter table public.ads_recomendacao drop column if exists cs_task_id;
--
-- POR QUE
--   O cartão do Mural (cs_tasks) e a previsão do gestor de tráfego (ads_recomendacao) precisam se achar:
--   o cartão concluído pelo Celso vira "executada" na previsão, e o veredito de 14 dias volta como nota no cartão.
--   Uma coluna nova, só isso. O cartão em si usa o que já existe (cs_tasks, source='manual', signal_key='trafego:<sinal>',
--   created_by = Nelson, due_date = prazo), igual ao pedido-cartao.mjs: não muda o Mural, o get_cs_mural nem o reconcile.
--
-- O QUE NÃO ESTÁ AQUI, DE PROPÓSITO
--   * Tabela nova: não precisa. ads_recomendacao já tem tipo, métrica, direção, efeito, janela, data_leitura, resultado, leitura e lote.
--     Tipos novos (texto livre): cs_atendimento, cs_verba, cs_robo. autor = 'rotina' (já aceito pelo check).
--   * RLS/grant: ads_recomendacao já é só da service_role (RLS ligada, anon/authenticated sem acesso); a coluna herda.
--
-- DEPENDÊNCIA DE TELA (fora do banco): o Mural corta a descrição do cartão manual em 3 linhas e monta a mensagem do WhatsApp
--   sozinho. Para mostrar checklist e mensagem pronta, MuralCard.jsx / ExtraDoCartao precisam ler a descrição no formato
--   "Número: ...\n1. ...\n2. ...\n3. ...\n---mensagem---\n<balões>" quando signal_key começa com 'trafego:'.
--   Só com o OK do Celso sobre o plano e os exemplos (regra do Nelson para mudança no Mural).

alter table public.ads_recomendacao
  add column if not exists cs_task_id uuid references public.cs_tasks (id) on delete set null;

create index if not exists ads_recomendacao_cs_task on public.ads_recomendacao (cs_task_id) where cs_task_id is not null;

-- ---------------------------------------------------------------------------------------------------------------------
-- PASSO 2 (separado; só se o Celso aprovar; exige a função inteira + prova de paridade, ver customer-success.md)
--   reconcile_cs_auto_tasks(), passo 2b: "cartão MANUAL em aguardando_retorno com a volta vencida e unidade sem alarme
--   fecha sozinho como resolveu_sozinho". Para cartão de tráfego isso está errado: quem fecha é a conferência de 14 dias.
--   Acrescentar ao WHERE do update do 2b (supabase/2026-11-10-cs-mural-consertos.sql, ~linha 505):
--       and coalesce(t.signal_key, '') not like 'trafego:%'
--   Sem este passo o risco é pequeno: o cartão nasce em a_fazer e só vai a aguardando_retorno se o Celso registrar
--   "Enviei, sem resposta"; aí, se a unidade não tiver alarme de saúde, o sistema fecharia o cartão antes da conferência.
-- ---------------------------------------------------------------------------------------------------------------------

-- Conferência pós-aplicação (só leitura):
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'ads_recomendacao' and column_name = 'cs_task_id';
