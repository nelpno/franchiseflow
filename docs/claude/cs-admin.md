# CS e admin: Mural, Unidades, Ficha, excluir franquia

> Shard do CLAUDE.md do dashboard (movido VERBATIM em 29/09/2026 para enxugar o que carrega em toda sessão). O CLAUDE.md aponta para cá por sintoma.

### Mural do CS v2 (26/09/2026, `51e7e5a`) → detalhe em [docs/claude/customer-success.md](docs/claude/customer-success.md)
- Colunas (falar_hoje/esperando/com_nelson/estacionado/resolvidos) vêm PRONTAS de `get_cs_mural()`. Registro só por `registrar_cs_conversa`/`concluir_cs_cartao`/`estacionar_cs_cartao`; nunca `addCsTaskEvent` com nota nula.
- Acordo (`cs_agreements`) nunca cala alarme; só segura o CARTÃO se tiver `review_at` futuro.
- Reconcile fecha sozinho só após 3 dias fora da regra, sem cooldown. "caiu" do dia 1 ao 9 usa 28 dias × 28 dias anteriores (o mês até hoje sem base fechava cartão todo dia 1º).
- Simular data no reconcile: `set_config('cs.sim_agora', …, true)` na transação (`cs_hoje()`/`cs_agora()`). Venda futura não serve: `tr_sales_data_futura` barra até em rollback.
- Progresso do CS saiu (24/12/2026; `/ProgressoCS` redireciona ao Mural). Sobraram, só admin: `ResumoSemanaCS` (RPC `get_cs_progresso`) e `DecisoesDoNelson` (Hoje e Mural): responder = `devolver_cs_cartao` (`supabase/2026-12-24-devolver-cartao-cs.sql`, volta a "Falar hoje"), encerrar = `concluir_cs_cartao`.
- **Unidade em um lugar só (24/12/2026):** lista única em `/Unidades` (`Franchises.jsx` só redireciona; "Nova unidade" abre em `NovaUnidade.jsx`) e, na unidade, duas abas: **Como está** (ficha + gestão) e **Cadastro** (`components/unidade/CadastroUnidade.jsx`, `?aba=cadastro&editar=<campo>`): dados, contato, endereço, fiscal, robô, mensalidade e equipe, cada bloco com Editar no lugar. Saíram `FranchiseDetailSheet`, `EditFiscalDialog`, `PermissionsDialog` e `FranchiseRow`. Conta de usuário (ligar, desligar, excluir) e excluir unidade = só admin; gerente edita o cadastro (o RLS deixa).
- **Gestão da unidade** (`GestaoUnidade.jsx`, conta em `lib/gestaoUnidade.js`): 6 meses lado a lado, o que subiu e caiu, retorno do anúncio e "Pontos para a conversa". RPCs `get_gestao_unidade`, `get_gestao_rede` (mediana da rede, validade de 12 h no app) e `get_gestao_comprovantes`: `supabase/2026-12-24-gestao-unidade.sql`.
- **Retorno do anúncio** (Marketing da equipe, `RetornoDoAnuncio.jsx`, conta em `lib/retornoVerba.js`, dado `get_marketing_attribution`): só quem pagou verba; "retorno baixo" = menos da metade da unidade do meio; "sem registro" = pagou e o robô não registrou ninguém (robô desligado ou anúncio levando a outro número). A mesma régua do ponto "anúncio" da ficha. Franqueada nunca vê.
- Comparar DIA com dia: mesmo dia da semana 4 semanas antes (dia − 28), nunca o mesmo número do mês anterior (sábado contra quarta dava "+R$ 10 mil" falso). Total do mês continua contra o mesmo trecho do mês anterior (`get_faturamento_por_dia`, `4b14fa5`).
- Nota fiscal pré-pronta no branch `wip/nfe-cadastro`: rebase no main e aplicar `fiscal-01` ANTES do deploy (o front manda colunas novas → 400).

### Health Score — REMOVIDO 03/07/2026
- O health score e a página **Acompanhamento** foram **REMOVIDOS** (Nelson: não usava mais; o **Mural do Customer Success** substituiu). Apagados: `pages/Acompanhamento.jsx`, `lib/healthScore.js`, `components/acompanhamento/` inteiro (`FranchiseHealthDetail`, `HealthScoreBar`, `FranchiseNotes`, `InventorySheet`). **NÃO recriar.** A `AlertsPanel` (Painel Geral) agora leva ao **Customer Success**, não ao Acompanhamento. Deploy `1b3eff1`.
### Customer Success Cockpit / Mural (papel `customer_success`)
> 📄 Detalhe (tiers, `cs_tasks`, reconcile, sinais do radar, calibração, pinos de não-regressão): [docs/claude/customer-success.md](docs/claude/customer-success.md). Movido do arquivo em 11/09/2026.
- Página `CustomerSuccess.jsx` (board Kanban + aba Radar); acesso via `CsRoute`/`CS_PAGES`; helper `is_cs_or_admin()` — NÃO incluir CS em `is_admin_or_manager()`.
- 🔴 **Rodar RPC com guard pelo MCP:** `with ctx as materialized (select set_config('request.jwt.claims', json_build_object('sub','<uuid admin>')::text, true)), h as materialized (select s.* from ctx, lateral <rpc>() s)` — os DOIS `materialized` são obrigatórios, senão volta 0 linhas calado.
- Antes de `CREATE OR REPLACE` em função do cockpit, provar paridade arquivo × produção (`_verifica-paridade-live.mjs`); o fonte vivo do radar é `supabase/cs-cockpit/10-*.sql`. Cartão MANUAL nunca é reescrito pelo reconcile.

## Excluir franquia e verificar o que você mesmo fez (09/09/2026)
> 📄 Como a exclusão funciona, o que ela NÃO faz e o checklist manual: [docs/claude/excluir-franquia.md](docs/claude/excluir-franquia.md). Movido do arquivo em 11/09/2026.
- 🔴 **`DROP TABLE` arma bomba em toda função plpgsql que cita a tabela** (só explode em runtime) — antes: `select proname from pg_proc where prokind='f' and prosrc ilike '%tabela%'`.
- 🔴 **`evolution_instance_id` deriva da cidade e é REUTILIZADO** — resíduo vira herança da unidade nova. `delete_franchise_cascade` (com `p_dry_run`) apaga tudo ou nada; a instância do Zuck sai só por `node supabase/scripts/limpar-instancia-zuck.mjs <evo> --apply` (ANTES de recriar na mesma cidade); Instagram/Facebook da unidade é à mão.
- **Não confie no relatório da própria função destrutiva** — conte de fora no mesmo bloco (`do $$ … raise exception $$` desfaz o teste e traz o número).
- **Classe Tailwind com token inexistente** (`text-ink-1`) não pinta e passa em todo lint — conferir o token no `tailwind.config.js`.

### Redesenho do admin — Onda 1 (no ar 26/09/2026, `645c8c7`)
> Plano e próximos passos: `~/.claude/plans/admin-redesign-2026-09-26.md` · padrão visual: [docs/claude/padrao-visual-admin.md](docs/claude/padrao-visual-admin.md) (componentes em `src/components/shared/`).
- 🔴 **Régua única em `src/lib/networkOverview.js`**: queda (−20% com base de R$ 3 mil), sem venda, verba (mês principal = CALENDÁRIO; mês-alvo aparece neutro, nunca vermelho), nova (<30 dias desde 29/09; era 60), `sinaisUnidade`, `linkFicha`/`voltarDaFicha`, `ordenarPor`. Nenhuma tela repete limite à mão. Mensagem para franqueada: só `src/lib/mensagemFranqueado.js`. Formatos: `src/lib/adminFormat.js` + `formatPct`.
- Ficha = `/Unidade?id=<evo>` (em `CS_PAGES`). Link para ela leva `state {from,label}`; telas abertas pela Ficha mostram "← Voltar para a ficha". Overview compartilhada via `useAdminNetworkOverview` (queryKey `['admin-overview']`); mutação chama `invalidarAdmin(queryClient)`.
- `franchises.created_at` = data da MIGRAÇÃO (39 unidades em mar/2026), não da abertura: só mostrar idade quando < 60 dias.
- 🔴 `get_franchise_health_signals` CALA unidades: acordo `cs_agreements` com `signal_key='*'` e sem baseline apaga todos os alertas para sempre (Uberlândia); `stopped_selling` exige `revprev>0` (parada 60+ dias vira healthy). Listas e Ficha já não dependem disso; o Mural sim (conserto na Onda 2).
- `purchase_orders.confirmed_at` existe (backfill por `updated_at`); o trigger `on_purchase_order_delivered` respeita o `delivered_at` que o front manda.
- Aplicar SQL: `node supabase/cs-cockpit/_aplica-lf.mjs <arquivo.sql>` (normaliza LF). Mudou o `RETURNS TABLE`? O arquivo precisa de `drop function if exists` antes (senão 42P13).
- Prévias com mocks (`.tmp/harness-*`): mock VELHO gera print que mente (depósito R$ 0, "2 pedidos") — recarregar dados por SELECT via MCP antes de mostrar. Harness com `root` fora do repo perde o Tailwind (fix: `.tmp/harness-shared/postcss-root/`); vários vite ao mesmo tempo dão "Invalid hook call" (cache compartilhado) → `--force`.
- Subagente não cria usuário admin temporário em produção (contorna o guard de privilégio e é recusado): prints com dados reais = harness + snapshot por MCP.
- `eslint .` pega `.tmp/harness-*/.vite-cache` e qualquer `.js` solto em `.tmp/` (ex.: cópia de Code node do n8n) → apagar o cache e salvar essas cópias como `.txt`. `icons:check` acusa palavra entre crases em comentário que é nome de ícone (`files`, `orders`, `tooltip`) → reescrever o comentário.

- **"Avisar entrega" (Pedidos, 27/09/2026):** grava `estimated_delivery` + `delivery_notice_status='fila'` e chama o webhook `aviso-entrega-pedidos` → n8n `wnvvJUkLMHn30Xzp` manda 1 mensagem por unidade pelo admin_nelson com pausa aleatória de 25-70 s (anti-bloqueio). Telefone vem de `personal_phone_for_summary` no banco, nunca da tela; grava enviado/falhou. Texto só em `montarAvisoEntrega` (`mensagemFranqueado.js`); intervalo no nó "Pausa aleatória".

### Avisos da manhã (Sentinela) desde 25/12/2026
SQL `supabase/2026-12-25-sentinela-clara.sql` (cron jobid 5, 8h10). Origem: Nelson, "fica mostrando uns erros que eu não entendo; vê se estão corretos". Cada aviso foi conferido no banco:
- O sino cortava o texto em duas linhas e o "o que fazer" nunca aparecia: agora sai inteiro (`NotificationBell`). Os antigos com título `Sentinela:` ficam escondidos (`avisosSino.js`).
- **Venda repetida vai à UNIDADE**, não ao admin: em 90 dias eram 11 casos e nenhum corrigido. `sentinela_vendas_repetidas(p_desde)` só lê; `sentinela_avisar_unidades(p_desde)` grava no sino de quem cuida da unidade, com o link `/Vendas?cliente=<id do contato>` (telefone nunca na URL). Vale mesmos produtos, ou mesma entrega no mesmo dia com o mesmo total. Cada compra repetida é um aviso; não volta em 30 dias.
- **Verba lançada duas vezes** só se a descrição ou o fornecedor falar da verba (contrato de influenciadora de mesmo valor era alarme falso).
- **Sem mensalidade criada**: só quem já vende ou passou de 60 dias. Sem assinatura, a tela não mostra valor (a coluna nasce com 150 no banco).
- **Parou de vender** saiu: está em Hoje e no Mural. **Rotina que falhou**: só se a última tentativa falhou.
- O mesmo texto não volta ao admin em 7 dias; conferência que quebra vira um aviso só e não derruba as outras.
- Teste da SQL sem banco (PGlite): `cd .tmp/cs-nonna-menu/sentinela-teste && npm ci && node sent.mjs <caminho do .sql>` (na pasta principal do dashboard, fora do git).
- Conferir sem gravar: `select * from sentinela_vendas_repetidas(now() - interval '90 days')`. O envio à unidade tem chave: `aviso_venda_repetida`, **ligada em 25/12/2026** (OK do Nelson); os 5 casos de dezembro foram ao sino à 1h36 (6 pessoas). Os 6 de set a nov ficam como estão: não rodar `sentinela_avisar_unidades` com data anterior a 01/12. Desligar: `set_feature_flag('aviso_venda_repetida', null, false, '<motivo>')`; o admin volta a receber os números e a unidade nada.
- Venda à mão que nasceu de encomenda: ao excluir, `encomendas.sale_id` fica vazio e a aba volta a oferecer "Lançar venda"; por isso o aviso termina com "não lance de novo".
- Excluir pela equipe (só com ordem do Nelson e a conversa provando uma compra só): cópia antes, ligar `encomendas.sale_id` à venda que fica, DELETE por id pelo PostgREST (o gatilho devolve o estoque e grava em `audit_logs`) e trocar o texto do aviso no sino, senão a unidade procura a venda que sumiu ou exclui a que ficou. Sabor ou pagamento diferente entre as duas = quem decide é a unidade. 4 das 5 de dezembro saíram assim em 25/12.
- ⏳ ~01/01/2027: `select * from sentinela_vendas_repetidas('2026-12-01 03:00+00')` (sobrou 1 em 25/12) e `select read, count(*) from notifications where title in ('Venda lançada duas vezes?', 'Venda em dobro excluída') group by 1`. Ninguém leu ou mexeu = vai para o Mural do Celso.

### Sentinela até 24/12/2026 (movido do CLAUDE.md em 14/11/2026, texto na íntegra)
- **Sentinela avisa só os admins** (`notify_admins`); o franqueado não vê o alerta. Duplicata: verificação 7 (manual × robô, data ±1 dia, frete embutido; manual sem telefone escapa) e 7b (robô 2×), desde 04/11/2026 (`supabase/2026-11-04-sentinela-duplicata-robo.sql`). Apagar a do robô e relançar à mão não deixa par para ela ver.
  - Marketing duplicado (02/11/2026): franqueada que manda a verba pelo app e ainda lança à mão ("ADS Facebook") dobra a despesa, e a automática sai com data do dia 1º do mês SEGUINTE. `sentinela_marketing_duplicado()` casa manual × `marketing_payment` de mesmo valor no mesmo mês, até 3 dias do envio da verba ou com data até 5 dias da automática (`supabase/2026-11-02-sentinela-marketing-duplicado-cruza-mes.sql`). Uberaba corrigida e avisada no grupo; 0 casos restantes na rede.

### Mural do CS: regras de bolso (movido do CLAUDE.md em 14/11/2026, texto na íntegra)
- **Mural do CS:** colunas prontas de `get_cs_mural()`; registro só pelas RPCs `registrar_cs_conversa`/`concluir_cs_cartao`/`estacionar_cs_cartao`; cartão manual não é reescrito pelo reconcile, EXCETO (27/10/2026) o já conversado com volta vencida de unidade sem alarme, verba e mensalidade em dia, que fecha como `resolveu_sozinho`; "Causa conhecida" estaciona e acorda se piorar (`espera_*`). O banco ainda trata "nova" como < 60 dias. → cs-admin, `docs/claude/customer-success.md`
