# FranchiseFlow — Dashboard Maxi Massas

> Stack, paleta, ícones, fontes, scripts e regras gerais de deploy/n8n/RLS estão no CLAUDE.md raiz. Aqui só o que é do dashboard, uma linha por regra.
> O porquê, os casos e as provas estão em `docs/claude/` (tabela "Onde está o detalhe"). Texto inteiro de antes das faxinas: `claude-md-antes-faxina-2026-11-27.md` ("§ Faxina 27/11") e `claude-md-antes-faxina-2026-12-09.md` ("§ Faxina 09/12"). Detalhe novo vai para o shard, não para cá.

## Comandos
```bash
npm run dev     # Vite :5173 — no Windows/OneDrive NÃO imprime o banner, mas sobe
npm run build   # só imprime `> vite build`: confiar em EXIT=0 + timestamp de dist/index.html (~10-20 s)
npm run lint:undef   # antes de deployar: o `npm run lint` tem no-undef DESLIGADO (símbolo não importado = tela branca)
npm run icons:check  # ícone fora do subset aparece como PALAVRA na tela; qualquer string entre aspas ou crases com nome de ícone ("task"), até em comentário, reprova ou entra no subset
node src/lib/financialCalcs.test.mjs   # dinheiro (DRE, taxa repassada × absorvida)
node src/lib/franchiseUtils.test.mjs   # multi-unidade
npm run test:unit   # para no 1º que falha. Todos um a um: for f in $(grep -o 'node [^ &"]*' package.json | awk '{print $2}'); do node "$f" >/dev/null 2>&1 || echo "FALHA $f"; done
node .tmp/deploy.mjs                   # force update do serviço no Portainer (depois do push)
npx supabase functions deploy <nome> --project-ref sulgicnqqopyhulglakd [--no-verify-jwt] --yes   # SUPABASE_ACCESS_TOKEN = SUPABASE_MANAGEMENT_TOKEN do .env; asaas-billing: conferir antes com npx deno check index.ts
```
- ⏳ `src/lib/mensagemFranqueado.test.mjs` falha no "aviso de entrega (L3)" desde o guard de voz de 23/10 e para ali (os testes seguintes não rodam).
- Deploy = push → `node .tmp/deploy.mjs` → conferir pelo **conteúdo** no live (~75 s de 502). Push: `git -c credential.helper= -c "credential.helper=!gh auth git-credential" push origin main` (`git push` puro TRAVA). Prova: `git ls-remote origin main` = `git rev-parse main`. Qual chunk grepar: `deploy-verificacao.md`.
- ASAAS sem o painel: `select public.cron_sync_asaas_subscriptions();` e ler `net._http_response` (a service role do `.env` dá 401 na edge). Outra ação admin da edge: `net.http_post` com o segredo `asaas_sync_key` do Vault e `body` `{action, franchise_id}` (ex.: CPF→CNPJ = `update franchises set cpf_cnpj` + `sync-customer-document`). → asaas

## Voltar atrás (emergência). Ordem: 1) chave → 2) front → 3) SQL → 4) n8n
1. **Chave** (`feature_flags`), pelo MCP `execute_sql`: rede `select public.set_feature_flag('<chave>', null, false, 'emergência: <motivo>');` · uma unidade `set_feature_flag('<chave>', '<evo>', false, '<motivo>')` · voltar a seguir a rede: `delete from feature_flags where key='<chave>' and franchise_id='<evo>';`. Front: `useFeatureFlag(FEATURE_KEYS.X)` (cache 5 min; erro = desligada); chave nova = linha + nome em `src/lib/featureFlags.js`; no SQL `feature_flag_enabled('<chave>', '<evo>')`.
2. **Front:** `git revert <sha>` (nunca `reset` em main publicado) → push → deploy → conferir que o texto novo SUMIU do chunk (o build é do `main` no GitHub).
3. **SQL:** todo `.sql` novo traz o `ROLLBACK` no cabeçalho; função alterada = backup do corpo vivo em `docs/db-backups/<função>.<data>-antes.sql` antes; aplicar por `node supabase/cs-cockpit/_aplica-lf.mjs` e conferir em consulta separada (`md5(prosrc)`).
4. **n8n:** backup JSON em `automation/backups/` antes de PUT; voltar = PUT do backup e conferir `active`.

## Stack & Deploy
- React 18 + Vite 6 + Tailwind 3 + shadcn/ui + Supabase Cloud + react-query 5. Stack Portainer 39, service `2zb27nndn5sg8zweyie6wscpc`, GitHub `nelpno/franchiseflow` (PÚBLICO).
- Stack 39 = `node:24-alpine` por digest que clona + `npm ci` + `vite build` a cada start; teto 2 GB (1 GB dá OOM); o `Dockerfile` do repo não é usado; prod dropa `console.log`.
- `.tmp/` é gitignored e tem segredo (`deploy.mjs`): nunca `git add -A`.
- jspdf-autotable v5: `autoTable(doc, opts)` por import dinâmico.
- `npm install <pacote>` APAGA o `puppeteer-core` das provas: depois, `npm install --no-save puppeteer-core@25.12.0`.

## Mapa do código (`src/`)
- `pages/` — 1 arquivo por rota (`createPageUrl("X")`→`/X`).
- `entities/all.js` — **camada de dados** (sempre importar daqui) · `entities/columns.js` — listas de colunas travadas.
- `lib/` — regras puras: `financialCalcs`, `formatters`, `dateOnly`, `stockSuggestion`, `salesExport`, `franchiseUtils`, `saveFiscalData`, `customerActions`, `safeErrorMessage`/`csvSanitize`/`safeHref`, `promocaoRegras`, `kitNaVenda`, `encomendas`, `creditoCliente`, `saidasEntrega`, `vales`, `networkOverview`, `telemetria`, `versaoVelha`.
- `components/minha-loja/` — telas do franqueado (TabResultado, TabLancar, TabEstoque, TabReposicao, SaleForm, PurchaseOrderForm, SaleReceipt, ExpenseForm) · `dashboard/` · `financeiro/` · `clientes/` (Quem chamar hoje) · `customer-success/` (Mural, Assessor) · `onboarding/` · `marketing/` · `vendedor/` (Meu Vendedor) · `cardapio/` · `ui/` (shadcn).
- `App.jsx` (rotas + `ADMIN_ONLY_PAGES`/`CsRoute`) · `Layout.jsx` · `lib/AuthContext.jsx` (auth, `selectedFranchise`).
- `supabase/` — migrations `.sql` + `functions/` (edges) · `docs/claude/` — shards deste arquivo.

## Regras que quebram produção (o shard tem o porquê)
- **Dados:** importar de `@/entities/all`, nunca `supabase.from()` (exceção: `.in()` em lote). Adapter IGNORA `filter:` (use `gte/lte`). Coluna nova em `columns` enxuto: conferir em `information_schema` e nos consumidores. → supabase-schema
- **Nomes que enganam:** `inventory_items.quantity/product_name`, `sale_items.unit_price`, `notifications.read`, `franchise_configurations.franchise_evolution_instance_id`, `bot_conversations.started_at`, `sales.contact_phone`, `franchises.phone_number`. → supabase-schema
- 🔴 **Endereço fiscal e ponto de retirada usam as MESMAS colunas** (`franchise_configurations.street_address/cep/city/neighborhood` + `franchises.address_number`). ⏳ Cadastro fiscal separado (Nelson, 26/09). → supabase-schema
- **RLS/SECURITY DEFINER:** view `security_invoker=true`; definer confere usuário no corpo + `revoke ... from public, anon`; helper como `(select fn())`; GET anon = 401; tabela nova após 30/10/2026 precisa `grant`. → supabase-schema
- **RPC com guard pelo MCP:** `with ctx as materialized (select set_config('request.jwt.claims', …)), h as materialized (…)`: os DOIS `materialized`, senão volta 0 linhas calado. Sem guard: `set_config('request.jwt.claims','{"role":"service_role"}',true)` na mesma chamada. → cs-admin
- **SQL:** `.sql` do Windows injeta `\r` (aplicar por `_aplica-lf.mjs`); `CURRENT_DATE` é UTC; `\b` no regex PG é backspace (use `\y`); `DROP TABLE` quebra plpgsql que cita a tabela; Management API com `$$`: SQL em arquivo. → supabase-schema
- **Dinheiro:** receita = `value − discount_amount + delivery_fee` via `getSaleNetValue` (sem taxa de cartão); taxa repassada ao cliente não é custo; "a receber" entra no Sobrou; `save_sale_with_items` ENUMERA colunas. 1º pedido da unidade (`purchase_orders.estoque_inicial`, marcado no INSERT) vira despesa `estoque_inicial`, fora do Sobrou. → vendas-financeiro, sobrou-no-mes
- **Venda à mão nasce RECEBIDA** (`nasceRecebida`; Nelson 03/10, mantida contra pedido da Luzia; não reverter sem ordem dele); a do robô nasce a receber. Venda guarda CÓPIA de nome/telefone/endereço; "sumiu/nome trocado" = `audit_logs` (`entity_id`). → vendas-financeiro
- **Pedido à fábrica:** RPC idempotente `create_purchase_order_with_items`; preço = `preco_tabela_fabrica`; `entregue` é terminal e o "entregue" do admin fecha estoque e despesa na hora. Reposição = só catálogo padrão (`created_by_franchisee` falso) do `inventory_items` da própria unidade: produto novo da fábrica = linha em TODAS (`insert` com `created_by_franchisee=false` copiando de outra unidade; `add_default_product` está quebrada). Franqueada só OCULTA item da fábrica (`trg_guard_inventory_delete`) e não cria/renomeia produto próprio com nome da fábrica (`trg_guard_inventory_nome`). Item da fábrica renomeado vira "produto da fábrica" para a rede. → telas-franqueado, § Faxina 27/11
- **Lista em grade:** colunas `minmax(0,Nfr)` e a de ação em `rem` fixo (medir antes; Mensalidades = 21.5rem), nunca `auto`/`fr` puro.
- **Meu Vendedor/robô:** salvar só o que mudou (`configSave.js`); frete só pela RPC `salvar_frete_estruturado`; forma de pagamento nova toca 3 pontos no bot; NUNCA alterar `franchise_configurations` sem conferir o vendedor genérico. Pagamento: a matriz usa os mesmos termos que o robô lê (`__pagamentoFatos`); vales em `lib/vales.js`. → meu-robo-pagamento, n8n-bot
- **Entrega (cartão Entrega):** "Saídas fixas" (`promessa:"saidas"`), bairro com "Só em:" (`zonas[].dias`) e "Horário:" (`zonas[].inicio/fim`); parse em `lib/saidasEntrega.js`, ida e volta em `freteModelo.js`. Prévia: `.tmp/harness-s242/s-saidas.mjs`. ⏳ Não conferido: o robô não oferecer a rota das 18h na quarta em Uberaba. → § Faxina 27/11
- **Onboarding:** papel nunca do metadado; `approved` só por `set_onboarding_status`; item por `set_onboarding_item`.
- **Pacote/mensalidade:** R$ 250 para quem entra (`asaas-billing`, `AsaasSetupPanel`) e as assinaturas da rede no ASAAS já em 250 desde 08/12/2026 (estado e pendências na raiz `CLAUDE.md`). Valor vazio cai em 250 em todo lugar desde 09/12/2026 (`SubscriptionPaymentSheet`, `SubscriptionPaywall`, `FinancialObligationsCard` e o gatilho `generate_expense_from_subscription_payment`); Ajuda e manual não citam valor.
- **Marketing:** verba mínima R$ 200 fixa para todas, inclusive unidade nova (rever em 2027). `marketing_payments.kind` = `mensal` (1/mês, o que a tela "pagou o mês?" lê) ou `complemento`. Nos últimos 5 dias do mês o mês-alvo já é o seguinte (`mesAlvoMarketing`): texto que cobra verba diz o mês. Comprovante (`MarketingPaymentSection`): `accept` por MIME, foto vira JPEG de até 1600 px, escolha/recusa/falha em `app_eventos` (`comprovante_*`). ⏳ Bug: editar verba PENDENTE com outro valor dá "Sem permissão". → marketing-verba
- **Régua da rede:** tudo em `src/lib/networkOverview.js`; mensagem à franqueada só por `mensagemFranqueado.js`. Sentinela avisa só os admins (`notify_admins`). → cs-admin
- **Quem chamar hoje:** regra só na RPC `get_daily_customer_actions`; a ordem dos motivos mora em dois lugares (`ordem_tipo` na RPC e `ACTION_ORDER` em `customerActions.js`, o teste trava); anti-disparo no front (textos variam, 3 min entre "Chamar"). ⏳ Prova: `contact_actions` `sent` da mesma unidade com ≥ 3 min entre si. → telas-franqueado
- **Chamar Uber** (`chamar_uber`): Edge `uber-link`, conta e preço da franqueada; no PC "chame pelo celular".
- **Multi-unidade:** toda tela resolve por `resolveActiveFranchise(franchises, user, selectedFranchise)` (2+ unidades = `null` + `<FranchisePicker>`), nunca `managed_franchise_ids[0]`/`configs[0]`; listagem sem filtro de franquia vaza. Unidade na tela = `nomeDaUnidade()`, nunca `city`.
- **Excluir franquia:** `delete_franchise_cascade` (com `p_dry_run`); `evolution_instance_id` é reutilizado pela cidade. → excluir-franquia
- **Features removidas: NÃO recriar** (Acompanhamento/health score, Relatórios, BotIntelligence, SmartActions, onboarding de 9 blocos, shadcn órfãos, modelo do cardápio no Canva: saiu 29/11/2026, cardápio só pelo Gerar cardápio). → historico-ondas
- **Telemetria:** evento novo = `registrarEvento("nome")` de `lib/telemetria.js` (Clarity + `app_eventos`), nunca `window.clarity`.

## Funções recentes (uma linha; casos, prévias e provas no shard)
- **Encomendas** (`encomendas`, aba em Vendas, bloco no `PurchaseOrderForm`, cartão na Início): não mexem em estoque nem faturamento; só a venda baixa estoque. Desde 14/12/2026 (`4563aea`) "Já entreguei" sem venda abre a venda (7 de 24 entregues ficavam sem venda; só marcar = link "Já lancei esta venda por fora") e entregue sem venda tem "Lançar venda" com a data da entrega (contador na aba Entregues). ⏳ ~21/12: `select count(*) filter (where sale_id is null) from encomendas where status='entregue' and entregue_em > '2026-12-14 15:20+00'` perto de 0; Mogi avisada 14/12 ~12h30 a lançar as 3 dela (Rosangela, Edna Santos, Aninha) pelo Lançar venda (log `cs-celso/mensagens/2026-12-14-mogi-encomendas/envio.log`): prova = `sale_id` preenchido nelas. Regras `lib/encomendas.js`. Desde 13/12/2026 (`85e7410`): encomenda com produto da unidade (vinho, molho) soma só a parte da fábrica e vira "pedida"; cancelar o pedido devolve as encomendas dele para "aberta" (trigger `purchase_orders_soltar_encomendas`, SQL `supabase/2026-12-13-encomendas-soltar-no-cancelamento.sql`, rollback no cabeçalho). ⏳ Prova: 1º cancelamento real com encomenda `pedida` voltando a `aberta` (`select id,status,purchase_order_id from encomendas where updated_at > '2026-12-14'`) e 1ª encomenda com produto da unidade virando `pedida` pelo app. → § Faxina 27/11
- **Crédito do cliente** (`credito_cliente`): `cliente_creditos` guarda só entradas; uso = `sales.credito_usado` DENTRO do `discount_amount`; saldo = view `cliente_credito_saldos`; trava `sales_credito_trava`; apagar entrada só por `cliente_credito_apagar`. Robô e cardápio não sabem (de propósito). SQL `supabase/2026-11-23-credito-cliente.sql`. → § Faxina 27/11
- **Taxa do crédito por bandeira** (10/12/2026, `5656089`, pedido de Suzano): `franchise_configurations.card_brand_fees` (visa/master/elo/amex), fora do `payment_fees` porque o prompt do V5 imprime o `payment_fees` inteiro; só o caixa usa (`saleCalc.taxasPorBandeira`, botões na venda no crédito), o robô segue com `payment_fees.credit`. ⏳ Prova: Suzano preencher e lançar venda no crédito com `card_fee_percent` = a taxa da bandeira.
- **Kit da promoção:** preço só ABAIXO da soma; item extra vira produto do Estoque; item à escolha conta pela opção mais cara e no cardápio tem uma caixinha por unidade (27/11, `e92177d` na prévia). Regra no banco (`promocao_regra_erro`, `promocao_aplicar`) espelhada em `lib/promocaoRegras.js` (o teste compara). Brinde e "Leve N" até 30 produtos; kit até 6 itens. Prévia sem login: `.tmp/harness-s242/s-brinde.mjs`. → cardapio-e-canais
- **Kit na venda do app** (`KitNaVendaDialog`, regra `lib/kitNaVenda.js`): uma escolha por unidade, produtos como linhas comuns, desconto = soma − preço no Desconto com motivo `promocao`. → § Faxina 27/11
- **Nova venda, busca de produto:** mostra a quantidade em estoque entre parênteses (27/11, Suzano) e "(sem estoque)" com zero.
- **Pagamento em 2 formas** (09/12/2026, `0697e7e`): `payment_method` = 1ª forma; `payment_method_2` + `payment_value_2` (2ª parte sem taxa; 1ª = value − discount_amount + delivery_fee − payment_value_2) + `card_fee_percent_2`; `card_fee_amount` = taxa TOTAL. Conta em `calcSale({divisao})` (saleCalc), rótulo `pagamentoDaVenda(sale)` (franchiseUtils); a RPC só mexe nas 3 colunas se o payload traz `payment_method_2`. Robô não usa. SQL `supabase/2026-12-09-pagamento-dividido.sql`. ⏳ Prova: `select count(*) from sales where payment_method_2 is not null` > 0, conferir lista e recibo. **Estoque › No estoque** soma por `categoriaDe` (nome), não pela `category` gravada. → § Faxina 09/12
- **Cupom:** WhatsApp da unidade só de `franchises.whatsapp_publico`; cupom grava só por `cardapio_configurar`, regra no banco (`beneficio_validar`); `sales.desconto_origem` = cupom|promocao|fidelidade|cashback|manual.
- **Cardápio digital** (`/CardapioDigital`, `lib/cardapioDigital.js`): até 3 promoções; banco, robô, cardápio e app vão SEMPRE juntos. Meu robô = como a unidade funciona; Cardápio = vender pelo link. ⏳ Prova: `clique_sem_resposta` com alvo `span.inline-flex.min-h-11` sumir. Aviso da Início para quem nunca ligou (`InicioNovidadeCardapio`) = "Mais de 50 unidades já recebem pedido" + botão Ligar meu cardápio (16/12/2026, `2a19948`; o antigo teve 790 vistas e 12 aberturas em 30 d, 27 unidades); ⏳ ~06/01 comparar `cardapio_novidade_aberta` ÷ `_vista` com `detalhe='v2'`. → cardapio-e-canais
- **Canais de venda** (admin/CS; RPC `get_admin_canais_venda`): visita = 1 por aparelho por dia (sem id persistente no navegador, decisão do Nelson); cron `cardapio-visitas-guardar` grava `cardapio_visitas`. → cardapio-e-canais
- **Assessor do CS** (Edge `cs-assessor` com o JWT de quem pergunta, sem service role; propostas só pelo Confirmar): deploy `npx supabase functions deploy cs-assessor --project-ref sulgicnqqopyhulglakd --yes`. Relatório = `get_cs_relatorio_unidade` sobre `cs_rede_mes` (cron 07:40 UTC; refazer: `select cs_rede_mes_atualizar('AAAA-MM')`). Afinação: `cs-celso/assessor/afinacao.md`.
- **Nonna, a assistente da franqueada** (Edge `assistente-franqueada`, 15–16/12/2026): botão "Nonna" no cabeçalho abre a gaveta em toda tela, cartão no topo da Ajuda, equipe escolhe a unidade em "Unidade:"; um assistente só (o GPT do ChatGPT acabou, Nelson 16/12). Ferramentas só de leitura com o JWT de quem pergunta, nunca a service role; franqueada nunca recebe o gasto do anúncio em R$. 🔴 `universidade.md` e `conhecimento.ts` FORA do git (repo público): mudou guia ou regra = `node scripts/gerar-conhecimento-assistente.mjs` + deploy da função. Eval com a conta de TESTE: `node .tmp/assistente/eval/rodar.mjs` (16/12: 4,72/5 em 99, 0 invenção). ⏳ Avisos à rede pelo Celso (privado #244, 16/12 17h07, `cs-celso/mensagens/2026-12-16-avisos-rede/`): o Celso postou os três no grupo #164 em 16/12 (Nonna 17h11, Gestão e relatórios 17h17, lançar venda 17h18), não um por dia. Mapa de uso de cada função e de cada resposta da Nonna (sem a conta de teste): `node .tmp/uso-lancamentos/mapa.mjs [AAAA-MM-DD]` → `.tmp/uso-lancamentos/mapa-<hoje>.md`; base 09–16/12: 14 perguntas de 8 franqueadas, 0 nota. ⏳ Imagem com IA só em teste de janeiro, teto US$ 20/mês para a rede inteira (nonna.md § Imagem com IA). ⏳ ~22/12 rodar o mapa e afinar (a `mais_vendidos` traz também os menos vendidos e o estoque parado sem venda, com filtro por categoria, desde 16/12). → nonna
- **Mural do CS:** colunas de `get_cs_mural()`; registro só por `registrar_cs_conversa` (sem cartão aberto, CRIA cartão manual)/`concluir_cs_cartao`/`estacionar_cs_cartao`; a tela junta cartões da mesma unidade (`juntarPorUnidade`) e o registro remarca todos os abertos dela. Cartão de tráfego = descrição com `---mensagem---` (`lerCartaoTrafego`). "Sem verba" é motivo (`cs_unit_motives` ord 6). Lote com `cs_tasks.fecha_quando` (cardapio_ativo|pedido_fabrica|prazo_entrega|verba_mes) fecha sozinho (`cs_fechar_lotes_cumpridos`, cron jobid 265). Pauta de hoje = `PautaDoDia.jsx`/`montarPauta`, quem precisa ligar no topo; links `?cartao=`/`?unidade=` (`cartoesEmFoco`). **Ligar** (`precisaLigar`, 09/12) = última conversa da unidade "sem resposta" com o prazo de volta vencido (`sem_resposta_venceu`, pedido do Celso) ou 3 dias seguidos sem resposta POR UNIDADE (`sem_resposta_seguidas`); a ida automática ao Nelson segue por cartão (`cs_sem_resposta_seguidas`). Uso: 09–16/12 ~15 registros/dia, 23 de 43 "não respondeu", 2 ligações e 0 `pauta_ligar` (Nelson cobrou o Celso de ligar em 16/12). ⏳ ~23/12: `pauta_ligar` > 0 e canal ligação nos registros. → customer-success, § Faxina 09/12
- **Ficha da unidade no assunto do Mural** (16/12/2026, `4b26588`, pedido do Celso "no Mural aparece uma coisa, na ficha outra"; prévia aprovada por ele): cartão manual aberto (`ehCartaoManual`: source ou motive_key "manual") aparece no topo da Ficha com o pedido escrito (`cartoesParaFicha`; tráfego mostra o "Por quê") e a mensagem pronta é a do cartão (`mensagemDoCartao` em `lib/csMural.js`, a MESMA do Mural e da Pauta; frases dos pedidos em lote em `MENSAGEM_LOTE`, num lugar só); com cartão, o diagnóstico vira "Nos números da unidade". Cartões por `getCartoesAbertosDaUnidade` (a `get_unit_360` não traz a descrição).
- **Categoria do Estoque** automática pelo nome e pela origem; 🔴 o banco grava só `Massas|Molhos|Outros` (`categoriaParaGravar`): o robô lê `category`; não normalizar sem eval do robô. ⏳ Campo "Categoria" automático não visto na tela.
- **Gerar cardápio** (Meu robô › Vendedor): regra `lib/cardapioArte.js`, desenho `lib/cardapioArteDesenho.js`. Escondido que ficou fora da arte tem botão Mostrar ali mesmo (16/12/2026, `c01ee67`; antes o link levou a 4 "mostrar" em 11 toques); no Cardápio, os textos da "Promoção de agora" abrem a edição. ⏳ ~06/01: `cardapio_arte_mostrar` > 0 e `clique_sem_resposta` em `p.mt-1.whitespace-pre-line`/`p.mt-1.rounded-xl` sumir. → cardapio-e-canais
- **Jornada da franqueada nova** (29/11, `c924750`): senha → trilha direto; 1º pedido é o passo 2 com o prazo de `lib/cicloPedido.js` (prometer o que não falha); conta sem unidade = `ContaSemUnidade`; status do convite = RPC `get_convites_status`; avisos à equipe por `avisar_equipe_jornada` (cron `jornada-avisos` 9h); e-mail do convite em `supabase/email-templates/convite.html` (PATCH em `config/auth`). Passo 5 tem "Ligar o Cardápio digital e pôr o link na bio" (11/12/2026, `ce62fcc`; feita = `cardapio_digital_ativo` + `cardapio_link_bio_em`). ⏳ ~13/12: dias da abertura ao 1º pedido (base: mediana 8). → jornada-onboarding-2026-11
- **Uso e erros:** tela quebrada grava `erro_tela`/`erro_app` em `app_eventos`; aba velha depois de deploy recarrega sozinha (`lib/versaoVelha.js`, grava `versao_velha`). `clique_sem_resposta` mede desde o `pointerdown` (24/11; falso positivo em `window.open`). ⏳ `erro_tela` com "dynamically imported"/"default" ainda aparece (3 em 07–09/12): não zerou. → frontend-ux
- **BI de tráfego do admin: FORA DO AR desde 30/11 (`f4ee385`, "muita coisa escrita, sem praticidade").** Volta só enxuto (≤5 linhas com botão, `cs-celso/CLAUDE.md` § Cartões de tráfego); ficam no repo `lib/biTrafegoAcoes.js` e a RPC `get_bi_trafego_admin` (sem chamada). → marketing-verba, § Faxina 09/12
- **Status do WhatsApp do robô** (`statusDaConferencia` em `hooks/useWhatsAppConnection.js`): conectado só com `loggedIn`; `connected:true` sozinho = QR esperando leitura ("Aguardando QR Code").
- **Resultado: A conta do mês + Dinheiro do dono** (08/12/2026): uma conta Entrou − Saiu = Sobrou (`ContaDoMes` em `ResultadoV2`), colunas só a partir de `lg`. Aporte/retirada = `dono_movimentos` (RLS igual a `expenses`, anon 401), FORA do Sobrou e de toda conta da rede/PDF/CS; regra em `lib/donoMovimentos.js`. Revisão: `.tmp/resultado-2026-12-08/revisao.mjs`. ⏳ ~08/01: `app_eventos` `resultado_saiu_aberto`, `resultado_mes_pela_barra`, `dono_aporte_registrado`. → sobrou-no-mes, § Faxina 09/12
- **Planilhas e PDFs das listas** (`ExportButtons` + `lib/exportSheet.js`; 16/12/2026, `1a7dc5f`, `8845371`, `4c2ddf0`): coluna com `pdf:false`/`excel:false`, linha `__resumo` abaixo da lista e fora do filtro (no PDF, rodapé), `__soma` = SUBTOTAL, `__nota`, várias abas (`buildExportWorkbook`; Excel do Resultado = Resumo/Vendas/Despesas), unidade no nome do arquivo (`nomeArquivo`); relatório do mês em PDF com Entrou/Saiu/Sobrou da tela. Aviso à rede postado pelo Celso em 16/12 17h17 (junto com a conta do mês e o Dinheiro do dono). ⏳ Prova com dado real: `select papel, count(*) from app_eventos where evento='planilha_resultado_excel' and criado_em > '2026-12-16 19:20+00' group by 1` > 0 com papel franqueado. → sobrou-no-mes
- **Prévias sem login e fotos da Ajuda:** `.tmp/harness-s242/` (`s-*.mjs`, `?cenario=`); print com dado real não vai a grupo nem à Ajuda. → previas-e-manual

## Onde está o detalhe (ler o shard ANTES de mexer no assunto)
Comentário no código citando "CLAUDE.md § X": a seção está num destes arquivos, com o mesmo título (`grep -rn "X" docs/claude`).
| Assunto | Arquivo em `docs/claude/` |
|---|---|
| Schema, RLS, colunas, triggers, Management API, SQL pelo MCP, endereço fiscal | `supabase-schema.md`, `supabase-detalhes.md` |
| n8n, robô V4/V5, EnviaPedidoFechado, Meta CAPI | `n8n-bot.md` |
| Meu robô › Pagamento | `meu-robo-pagamento.md` |
| Vendas, DRE, KPI, Resultado, cópias na venda, NFC-e, relatório do mês, ASAAS | `vendas-financeiro.md`, `sobrou-no-mes.md`, `modulo-financeiro-v2.md`, `asaas.md`, `impressao-termica.md` |
| Nonna (assistente da franqueada): Edge, ferramentas, travas, base, eval | `nonna.md` |
| Primeiros passos, Quem chamar hoje, Chamar Uber, Estoque/Reposição/pedido, UX, convites | `telas-franqueado.md`, `frontend-ux.md` |
| Marketing: resumo do mês, verba | `marketing-verba.md` |
| Cardápio digital, cupom, promoções, kit, Gerar cardápio, Canais de venda | `cardapio-e-canais.md` |
| Mural do CS, Unidades, Ficha, Sentinela, admin, excluir franquia | `cs-admin.md`, `customer-success.md`, `padrao-visual-admin.md`, `excluir-franquia.md` |
| Prévias sem login, prints a 390 px, fotos da Ajuda, manual PDF | `previas-e-manual.md` |
| Auth: race conditions, convite, "não chegou o e-mail" | `auth.md` |
| Auditoria set/2026, ondas 4 e 5, features removidas | `historico-ondas.md`, `auditoria-2026-09.md` |
| Deploy: qual chunk grepar, smoke, stack 39 | `deploy-verificacao.md` |
| Texto inteiro de antes das faxinas (commits, casos, avisos à rede, provas fechadas) | `claude-md-antes-faxina-2026-11-27.md`, `claude-md-antes-faxina-2026-12-09.md` |
| NFC-e da unidade (só desenho) | `docs/plans/2026-10-06-nfce-unidades.md` |

## Auth (AuthContext.jsx)
- Ler `docs/claude/auth.md` antes de mexer em login/convite/senha. O mínimo: nunca `getSession()` dentro do `onAuthStateChange`; nunca `window.location.href` após signIn; `setIsLoading(false)` obrigatório no sucesso; convite = `user_metadata.password_set`; `resetPasswordForEmail` diz sucesso para e-mail inexistente.

## Frontend Patterns
- `mountedRef` + cleanup; `setIsLoading(false)` antes de early return. Loading = `<Skeleton>` (nunca spinner, nunca `fixed inset-0`).
- Lista do Supabase: sort explícito no front; tabela que cresce = `fetchAll: true` (sem ele o Supabase corta em 1.000 calado), com janela (`gte`) quando houver polling.
- Datas: nunca `toISOString().split("T")[0]` (use `format(d, "yyyy-MM-dd")`); coluna DATE → `formatDateOnly`/`parseDateOnly`; filtro TIMESTAMPTZ com `T00:00:00.000Z`.
- `useCallback` circular = tela branca; `useVisibilityPolling` no lugar de `setInterval`.
- Toast = `sonner`, nunca `alert()`/`window.confirm()`; `return` de validação sempre com `toast.error`.
- Rotas por `createPageUrl("X")`; deep-link admin `/Financeiro?tab=porunidade&franchise=<evolution_instance_id>`.
- `maxLength` em campo já populado: medir `MAX(LENGTH(col))` antes (+25–30%). Texto livre que vai pro prompt do bot: NULL > "Não temos".
- `pix_holder_name` não mexer sem o franqueado.
- Dialog shadcn: NÃO remover `min-w-0 [&>*]:min-w-0 max-w-[calc(100vw-1rem)]`; alargar com `sm:max-w-*`.
- Ícone = `<MaterialIcon icon="name" />`, nunca Lucide. Fontes Inter + Plus Jakarta Sans. Paleta `#b91c1c` / `#d4af37`. Empty states obrigatórios; testar mobile.
- TS LSP em `.jsx` emite `implicit any` (TS7006): pré-existente, ignorar.

## Variáveis de Ambiente
```
VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
SUPABASE_MANAGEMENT_TOKEN (sbp_, pode expirar — fallback service_role via PostgREST)
VITE_N8N_WEBHOOK_BASE=https://webhook.dynamicagents.tech/webhook
VITE_CAPI_MANUAL_TOKEN (uuid v4, par com CAPI_MANUAL_WEBHOOK_TOKEN no n8n stack 4)
N8N_API_KEY / N8N_VENDEDOR_V4_WORKFLOW_ID=aRBzPABwrjhWCPvq
N8N_WHATSAPP_WEBHOOK=a9c45ef7-36f7-4a64-ad9e-edadb69a31af
ZUCKZAPGO_URL / ZUCKZAPGO_ADMIN_TOKEN
```
- 🔴 `VITE_*` nova no código = acrescentar no compose da stack 39 ANTES do deploy (o build roda no container; o `.env` local não chega lá).
