# Jornada da franqueada nova: do convite ao 1º pedido (29/11/2026)

> Tarefa: `.tmp/TAREFA.md`. Página com as telas antes × proposta: https://claude.ai/artifact/DXUm4zyzv7tiQRjJ6bHY3a
> Ramo com as mudanças (não publicado): `onboarding-jornada-2026-11`. Prints e roteiros: `.tmp/jornada-2026-11-29/`.

## Como foi medido
- **Convite real** (29/11 18h31, com OK do Nelson): `franchise_invites` + `POST /auth/v1/invite` (igual ao n8n `franchise-invite`) para `nelpno+convite@gmail.com` na unidade de teste `franquiaararaquarasp`. A conta nasceu ligada à unidade (gatilho com `lower(trim())` funcionando). O e-mail chegou em 3 s na Caixa de entrada, aba Principal, marcado como importante (Gmail que já conhece a `fabrica@`; conta nova pode ser diferente).
- Navegação real a 390 px (`real.mjs`): senha → boas-vindas → trilha → as 9 telas para onde a trilha manda. O 1º pedido de unidade nova foi visto na prévia `harness-s242` com `?cenario=novo` (criado hoje).
- Dados: `app_eventos`, `auth.users`, `auth_logs`/`edge_logs` (`query_logs`), `onboarding_checklists`, `purchase_orders`, unidades desde 01/08/2026 sem `is_test`.
- ⏳ Conta de teste (`2448e493…`, senha em `.tmp/jornada-2026-11-29/.senha-teste`) e a trilha que a visita criou na unidade de teste (`onboarding_checklists` `8a4b8c0d…`) ficam até a conferência do fluxo novo publicado; depois apagar as duas (Admin API `DELETE /auth/v1/admin/users/<id>` + linha da trilha por PostgREST com a service role).

## O que aconteceu com as 3 unidades novas
| Unidade | Onde parou | Prova |
|---|---|---|
| Sertãozinho (Danilo) | Criou a senha 27/11 10h02 e parou na tela de boas-vindas | `edge_logs`: PUT `/auth/v1/user` 10h02 e depois só `franchises` + `franchise_configurations` (o que a boas-vindas carrega); sem `onboarding_welcome_seen` no metadado; zero `app_eventos` (a boas-vindas não registra tela) |
| Moema (Silvia) | Trilha apontava "Gerar o cardápio do robô"; o pedido era o passo 4 | 16 eventos em 26-27/11, último 27/11 17h10; `versao_velha` em /Gestao 26/11 19h32 |
| GRU Vila Augusta (Rafael) | Conta sem unidade (e-mail do convite com "M") | 109 eventos, todos sem `franquia_id`; `clique_sem_resposta` no texto do aviso; última visita 29/11 17h47, antes do conserto (~17h50) |

Nenhuma fez o 1º pedido até o fechamento de 29/11, 21h.

## Números da rede (14 unidades desde ago/2026)
- Convite → senha: < 1 h em 8 de 14 (convite feito na reunião); 3 h, 5,5 h, 15,5 h, 47 h, 71 h e 85 h nas outras. O link vale 24 h (`mailer_otp_exp=86400`): 3 das últimas 6 passaram disso.
- 1º pedido até o 5º dia (5 unidades): 1ª venda em 9,9 dias (mediana). Depois do 5º dia (6 unidades): 24 dias.
- Abertura → 1º pedido: mediana de 8 dias. Abertura → 1ª resposta do robô: mediana de 8,1 dias.
- Entrega do pedido à fábrica: mediana de 4,7 dias (136 pedidos entregues em 60 dias; 20% a 80% = 3,6 a 6,1). A trilha dizia "uns 10 dias".
- Indaiatuba (a que andou): entrou 08/11 17h30 → dados (≈20 min, 3 `clique_sem_resposta` no Meu robô) → pedido modelo 18h16. Robô depois.
- Rede: 69 unidades lançaram venda no app nos últimos 30 dias (4.390 vendas). Base do "mais de 60 unidades" dos textos.

## Mapa da jornada (o que existe hoje)
1. **Admin cria a unidade** (`Franchises.jsx`): o e-mail de cobrança/NFe é o do convite; vai sem `trim`/minúscula para `franchise_invites` (`FranchiseForm.jsx:134`). "Convidar" de novo exige redigitar o e-mail. O admin não vê convite aberto, senha criada nem último acesso.
2. **E-mail** "Seu acesso ao painel da Maxi Massas" (`mailer_templates_invite_content`): genérico, sem nome/unidade; manda tocar em "Primeiro acesso", mas o botão do Login é "Primeiro acesso ou esqueceu a senha?".
3. **Criar senha** (`SetPassword.jsx`): boa. Toast "Bem-vindo!" para todos.
4. **Boas-vindas** (`OnboardingWelcome.jsx`): tela sem menu, só "Começar"; "BEM-VINDA" fixo; não registra evento. Danilo parou aqui.
5. **Trilha** (`journeySteps.js`): dados → robô → espaço → pedido → lançamento. "Agora" = 1ª tarefa do 1º passo não pronto: o pedido só vira "Agora" depois de o robô responder e de ela confirmar o espaço.
6. **Pedido modelo** (`PurchaseOrderForm.jsx`): abre preenchido, 3 toques até enviar. Não diz quando fecha, quando chega nem quando paga.
7. **Conta sem unidade**: app inteiro de telas vazias, 3 avisos diferentes sem botão (Início, Gestão/Vendas, Primeiros passos) e o Meu robô falando com o admin.

## Propostas (ECRS) e situação
| | Mudança | Situação |
|---|---|---|
| E | Tirar a boas-vindas: senha → trilha direto; `/OnboardingWelcome` redireciona; saudação com "desde 1994" e "mais de 60 unidades" no topo da trilha até o 2º passo | Ramo, prévia |
| E | Conta sem unidade = tela única (`ContaSemUnidade.jsx`): WhatsApp da Maxi com o e-mail na mensagem, "Tentar de novo" (recarrega o perfil), "Entrar com outro e-mail" | Ramo, prévia |
| R | 1º pedido vira o passo 2 (com a dica do uniforme); chegada do pedido (entregue + conferi) vai para o passo 4 "Seu espaço e a chegada do pedido" | Ramo, prévia |
| S | Prazo no cartão "Agora" do pedido e na tela de conferir: "fecha hoje às 21h / domingo às 21h, daqui a N dias", entrega de 4 a 6 dias, Pix ao receber (`lib/cicloPedido.js`, testado) | Ramo, prévia |
| S | E-mail novo do convite com nome, unidade, história e o WhatsApp da equipe (`.tmp/jornada-2026-11-29/email-convite-depois.html`; `{{ .Data.nome }}`/`{{ .Data.unidade }}` com `if`, sai sem nome se o n8n não mandar) | Aguarda OK |
| J | Senha criada ao vivo na reunião do Celso, com e-mail que já esteja no celular | Combinar com o Celso |
| S | Admin: status do convite e último acesso no cartão, "Reenviar convite" com e-mail preenchido, e-mail sempre minúsculo | Aguarda OK |
| A | Aviso (`notify_admins`): conta nascida sem unidade (no `handle_new_user`), unidade nova 24 h sem entrar, sábado sem 1º pedido | Aguarda OK |

## Revisão (29/11, 2ª rodada)
- Caminho real em 390 px e 1366 px (`real.mjs`, `DESKTOP=1`): 22 telas, nenhum vazamento lateral (checagem elemento a elemento) e nenhum erro de página. Telas novas nas duas larguras (`depois.mjs`).
- `/code-review` do ramo: 6 pontos, todos corrigidos em `611f7e1`:
  - senha → trilha só quando a unidade está em Primeiros passos (marca `abrir_trilha_apos_senha` no sessionStorage, lida pelo Layout, apagada ao abrir a trilha);
  - `ContaSemUnidade` não aparece com `profileLoadFailed`; "Tentar de novo" = `invalidarFranquias()` + `retryProfile()`;
  - a saudação some com o passo "pedido" pronto (não por contagem);
  - `OnboardingWelcome.jsx` apagado; `welcomeSeen`/`markWelcomeSeen` seguem no `AuthContext` sem consumidor (tirar junto da publicação);
  - a dica `freezer_ligado` voltou (passo 4);
  - entrega de 4 a 6 dias e Pix só no 1º pedido; o fechamento aparece em todo pedido.
- Achados da 2ª rodada, já no ramo: no passo do robô, `vendedor` vem antes de `cardapio` (o cardápio é gerado na etapa 4 do Meu robô); a trilha usa "Meu robô" (nome do menu com `ui_v2`, ligada na rede) e "4 etapas" (o contador da tela é de 4 obrigatórias; a 5ª é revisão).

## Decisões do Nelson (29/11, já no ramo `ac2e499`)
- Entrega prometida na tela: "em até 10 dias depois do fechamento" (não a mediana medida de 4,7 dias): "não pode errar".
- "70 unidades", fixo (trilha e e-mail).
- Uniforme R$ 65 cada (era R$ 60 na trilha); não existe no catálogo: pede no comentário do 1º pedido (placeholder com exemplo só no 1º pedido).
- Pular o pedido: nenhum passo trava; o "Agora" segue lembrando o pedido com a contagem até domingo.

## Publicado (29/11/2026, 19h45, `c924750`)
- Front no ar, conferido pelo conteúdo (`.tmp/jornada-2026-11-29/verifica-live.mjs`: 8 textos novos presentes, 2 antigos ausentes).
- SQL `supabase/2026-11-29-jornada-avisos.sql` aplicado (ROLLBACK no cabeçalho); 1 job `jornada-avisos`; gatilho com `EXCEPTION` em volta do aviso; simulação antes de ligar: avisaria Sertãozinho parado e, no sábado, Sertãozinho e GRU.
- n8n `franchise-invite`: corpo repassa `nome`/`unidade` (backup `automation/backups/workflow_backup_nbLDyd1KoFIeeJEF_20261129.json`). ⚠️ O 1º PUT mandou `settings` só com `executionOrder` e apagou o `errorWorkflow`: devolvido no 2º PUT. PUT de workflow = mandar o `settings` inteiro do GET.
- E-mail do convite (assunto "Sua unidade Maxi Massas já tem app") por PATCH em `config/auth`; antigo em `supabase/email-templates/convite.antes-2026-11-29.html`.
- Guia "primeiros-passos", `docs/guias-ajuda-v2.md`, fotos `primeiros-passos-{1,2,5}.webp` (`.tmp/jornada-2026-11-29/fotos-guia.mjs`) e manual (52 páginas) atualizados.
- Teste real no ar: convite para `nelpno+convite2@` → e-mail "Nelson, sua unidade Teste Nelson já tem app" na Caixa de entrada → senha → `/Onboarding` direto. Contas, convites e a trilha de teste apagados depois (a trilha da unidade de teste foi criada pelo `handle_new_user` no convite, não pela visita).
- Revisões: 3 rodadas de `/code-review`; pontos corrigidos em `611f7e1` e `71608d9`.

## Ao publicar (checklist, cumprido)
- `/code-review` do ramo; `npm run lint:undef`; `npm run test:unit` (inclui `cicloPedido.test.mjs`).
- Guia "primeiros-passos" em `guiasAjuda.js` cita a ordem antiga dos passos ("Passo 3: … primeiro pedido…"): atualizar, `docs/guias-ajuda-v2.md`, fotos `public/tutoriais/primeiros-passos-*.webp` e o manual (`previas-e-manual.md`).
- Apagar `src/pages/OnboardingWelcome.jsx` e, se nada mais usar, `markWelcomeSeen`/`welcomeSeen` do `AuthContext`.
- Conferir com a conta de teste o fluxo novo publicado (senha → trilha direto) e depois apagar a conta e a trilha de teste.
