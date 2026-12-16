# "Sobrou no mês" e o recebimento da venda — contrato do dinheiro (S6, 28/09/2026)

> Fonte do número: `calculatePnL()` em `src/lib/financialCalcs.js` (testes: `node src/lib/financialCalcs.test.mjs`).
> Quem mostra: Gestão › Resultado (`TabResultado`), o admin em Financeiro › Por unidade (renderiza o MESMO `TabResultado`) e o relatório do mês em PDF (`montarRelatorioMensal`).

## A fórmula

```
Sobrou = Recebido − Taxas de cartão absorvidas − Despesas
Recebido = Σ (value − discount_amount + delivery_fee)      das vendas do mês
Taxas    = Σ card_fee_amount   das vendas do mês com fee_passed_to_customer ≠ true
Despesas = Σ expenses.amount   do mês (todas as categorias, menos estoque_inicial)
```

É **caixa puro**: não há custo de mercadoria (CMV). Compra à fábrica entra como despesa no mês em que vira despesa. Admin e franqueada veem o mesmo número.

## Estoque inicial fica fora (27/11/2026)

O pedido de ABERTURA da unidade é investimento, não gasto do mês (Verônica/Uberaba: setembro aparecia -R$ 3.285,72 com R$ 4.811,30 de estoque inicial; sem ele, +R$ 1.525,58).
- Banco: `purchase_orders.estoque_inicial`. No INSERT o gatilho `a_po_estoque_inicial` decide sozinho: 1º pedido não cancelado da unidade E menos de 20 vendas. O valor do app é ignorado; trocar depois só equipe/banco (`update purchase_orders set estoque_inicial = ... where id = ...`), e o gatilho `po_estoque_inicial_despesas` recategoriza as despesas do pedido. Dois pedidos ao mesmo tempo não saem os dois marcados (trava por unidade); pedido de abertura cancelado passa a marca ao seguinte (`2026-11-27b-estoque-inicial-trava.sql`). No formulário de gasto a categoria do estoque inicial fica travada.
- Na entrega, produto E frete nascem com `category = 'estoque_inicial'` ("Estoque inicial - Pedido #x", "Frete do estoque inicial #x").
- App: `calculatePnL` tira essa categoria de `outrasDespesas`/`lucroCaixa` e devolve `estoqueInicial`; o Resultado mostra uma linha "Estoque inicial: R$ X ... fica fora do Sobrou", a lista de gastos marca "investimento, fora do Sobrou", o PDF põe uma nota. O formulário de gasto não oferece a categoria.
- Backfill: 31 unidades abertas com o app no ar (criadas >= 30/03/2026, até 5 vendas antes da entrega; fora Americana, Mogi e Mauá). SQL e rollback: `supabase/2026-11-27-estoque-inicial.sql`.

## Dinheiro do dono fica fora (08/12/2026)

Aporte (dinheiro do bolso do dono que entrou para cobrir o caixa) e retirada (o que ele tirou para si) moram em `dono_movimentos` (`supabase/2026-12-08-dono-movimentos.sql`, rollback no cabeçalho). Não são venda nem gasto: nada do Sobrou, do `calculatePnL`, do PDF, do `get_financeiro_rede` ou do CS lê essa tabela. Só a seção "Dinheiro do dono" do Resultado mostra: colocado e tirado desde o começo (o acumulado ignora o período em tela), "falta voltar" e os lançamentos do recorte. Pedido do Marcos (Eng. Coelho): "lançar uma entrada que não fosse venda". Salário de quem trabalha na unidade continua gasto (`pessoal`), não retirada.

## Qual mês

| Item | Data que decide o mês | Observação |
|---|---|---|
| Venda | `sale_date` (DATE, dia da venda) | Nunca `created_at`: venda lançada no dia 1 com data 31 é do mês anterior. `created_at` só entra se `sale_date` faltar (legado). |
| Despesa | `expense_date` | Marketing: a despesa nasce com a competência do `reference_month` (trigger do pagamento). Pedido à fábrica: quando vira "entregue" (`compra_produto` + `transporte`). Mensalidade ASAAS: quando a fatura é paga (`pacote_sistema`). |
| Recebimento | `confirmed_at` | Não muda o mês da venda (ver abaixo). |

Venda com data FUTURA dentro do mês conta no Resultado. O Financeiro da rede (`get_financeiro_rede`) no mês corrente corta em HOJE e mostra as futuras à parte (`future_count`): no mês corrente os dois números podem diferir por isso; em mês fechado batem.

## Vendas "a receber"

- **Entram no Sobrou.** O mês é da venda, não do dinheiro na mão. "A receber" é um alerta separado (Financeiro da rede: `unconfirmed_count/value`, e `unconfirmed_old_count` = há mais de 7 dias), não um desconto do resultado.
- **Recebimento** (`payment_confirmed` + `confirmed_at`), contrato S6.2 (`src/lib/recebimento.js`):
  - chave `ui_v2` DESLIGADA (hoje, rede toda): venda nova nasce "a receber"; a franqueada toca "Recebido" na lista. Nada mudou.
  - chave LIGADA: venda nova nasce **recebida**, a não ser que ela marque "Ainda vou receber" no formulário (a escolha vai no rascunho). O formulário manda `payment_confirmed: true` no `p_sale_data` e a RPC `save_sale_with_items` grava o recebimento NO INSERT, na mesma transação da venda (`supabase/2026-09-28-s6-save-sale-recebida.sql`). A nova tentativa com o mesmo `client_id` (resposta perdida) cai no ON CONFLICT e não mexe no recebimento — nem se outra aba já estornou.
  - editar a venda nunca mexe no recebimento.
  - `confirmed_at` = relógio do SERVIDOR (trigger `trg_sales_confirmed_at_servidor`, `supabase/2026-09-28-s6-sales-confirmed-at-servidor.sql`): vira recebida → `now()`; desmarcada → NULL; continua recebida → mantém. Antes era o relógio do celular (530 vendas em 90 dias com recebimento ANTES da criação).
- **Front antes do banco:** sem a RPC nova, a chave `payment_confirmed` é ignorada (venda nasce a receber) — por isso o SQL sobe ANTES do front. Com a chave `ui_v2` desligada o front nem manda a chave.
- **Evento do anúncio (CAPI):** sai quando a venda vira recebida — botão "Recebido", "Confirmar todas" ou venda que nasce recebida (`src/lib/capiManual.js` → n8n `SendCapiOnSaleManual`). Uma vez só: o workflow pula se `capi_sent=true` e o `event_id` é `purchase_manual_<id>` (o Meta descarta repetido). Sem cliente (`contact_id`) não sai.

## Cancelamento e estorno

- **Não existe status "cancelada".** Cancelar = excluir a venda: sai do Sobrou do mês dela, o estoque volta (trigger de delete) e o contato é recalculado. Se o evento do anúncio já saiu (`capi_sent`), a tela avisa antes: o Meta fica com uma compra que não existe mais.
- **Estorno** (o dinheiro voltou / marcou errado) = desmarcar "Recebido": a venda volta para "a receber", `confirmed_at` vira NULL, o Sobrou NÃO muda (a venda continua no mês). O evento do anúncio não é desfeito e, se remarcar, não sai de novo.
- Clique repetido no "Recebido": travado por venda (ref + botão desligado); o patch é idempotente.

## Conferência com 3 unidades reais (agosto/2026, 28/09)

Três caminhos independentes: (A) `calculatePnL` sobre as linhas cruas, (B) soma em SQL, (C) `get_financeiro_rede` como admin. Script: `.tmp/s6-confere.mjs` (fora do git; roda da pasta do dashboard, imprime só totais).

| Unidade | Vendas | Recebido (A = B = C) | Taxas | Despesas | Sobrou (A = B) |
|---|---|---|---|---|---|
| Itápolis | 67 | 4.369,36 | 29,38 | 2.303,30 | 2.036,68 |
| Santos | 216 | 25.262,36 | 195,85 | 23.769,92 | 1.296,59 |
| Vila Maria | 276 | 32.565,81 | 466,88 | 16.368,96 | 15.729,97 |

Nenhuma das 3 tinha venda "a receber" em agosto. Nenhuma venda da base tem `sale_date` nulo (28/09: 0 de 20.529), então o filtro por `sale_date` não perde legado.

## A planilha (S6.3)

`src/lib/salesExport.js` (colunas com `type`) + `src/lib/exportSheet.js` (célula de número/data/hora no .xlsx). Colunas do Excel (21, desde 16/12/2026): Data, Hora do lançamento (Brasília), Nº do pedido, Cliente, Telefone (texto), Pagamento 1, Valor 1, Pagamento 2, Valor 2 (venda numa forma só = o total no 1), Valor bruto, Desconto, Origem do desconto (`linhasDesconto`), Frete, Total da venda (era "Valor Recebido" e somava o a receber; trocado em 16/12/2026), Taxa de cartão, Taxa paga por (Cliente/Unidade), Status (Recebido / A receber), Recebido em (`confirmed_at` em Brasília), Tipo, Quem lançou (Robô/À mão), Observações. O PDF leva só Data, Nº do pedido, Cliente, Pagamento (texto com as 2 formas), Desconto, Frete, Total da venda e Status (`pdf: false` nas outras; `excel: false` no texto do pagamento). O TOTAL é `SUBTOTAL(109)` no Excel (acompanha o filtro); a consulta do Resultado traz os campos pelo `SALES_EXPORT_QUERY_COLUMNS` (o teste confere) + linhas de resumo TOTAL, Já recebido e Falta receber (`__resumo`: no Excel abaixo de uma linha em branco e fora do filtro, no PDF no rodapé). Data vai como número de série das partes locais (`serialExcel`: o xlsx 0.18.5 voltava 28 s pelo fuso de 1899 e o 01/09 aparecia 31/08). PDF passa o texto por `textoPdf` (emoji quebrava a célula). Despesas: TOTAL sem o estoque inicial, que vem numa linha à parte. Produtos: % em célula de porcentagem. A consulta do Resultado traz `SALES_EXPORT_QUERY_COLUMNS` (sem elas o Nº saía vazio e o Cliente "—" no admin). Testes: `node src/lib/salesExport.test.mjs` (lê o .xlsx de volta).

## Planilhas e PDFs das listas (16/12/2026)

> Movido na íntegra do CLAUDE.md do dashboard em 16/12/2026.

- **Planilhas e PDFs das listas** (`ExportButtons` + `lib/exportSheet.js`, 16/12/2026, `1a7dc5f`): data e hora vão como número de série das partes locais (`serialExcel`; o xlsx 0.18.5 voltava 28 s pelo fuso de 1899 e o 01/09 aparecia 31/08); linha `__resumo` (TOTAL etc.) fica abaixo da lista, depois de uma em branco e fora do filtro, e no PDF vai no rodapé; vendas = "Total da venda" + Já recebido + Falta receber (o "Valor Recebido" somava o a receber); despesas: TOTAL sem o estoque inicial (linha à parte); produtos: % em célula de porcentagem; PDF passa por `textoPdf` (emoji do nome do WhatsApp quebrava a célula). Amostras: `.tmp/relatorios-2026-12-16-depois/gerar.mjs`. **Relatório do mês em PDF refeito** (16/12/2026, `8845371`; o arquivo mais baixado, 74 vezes em 60 dias): Entrou, Saiu e Sobrou no topo; "Em <mês>" com de onde veio o dinheiro e o que ainda falta receber (`aReceber` em `resumirLinhas`), como pagaram e robô × lançada à mão; "Mês a mês" com os grupos de gasto da tela (`paraOndeFoi`); mais vendidos com a quantidade nos 3 meses; mês sem nada lançado = traço; cabe em 1 página com anúncio e aviso da fábrica. Prévia: `cd .tmp/relatorios-2026-12-16-depois && node harness-pdf.mjs [--aviso]` (o `save` do jsPDF no Node grava na pasta atual). Guia 19, foto `relatorio-mes-4` e manual refeitos. **B2 a B8 no ar** (16/12/2026, `4c2ddf0`): `pdf: false`/`excel: false` por coluna (PDF de vendas = 8 colunas), `__soma` = SUBTOTAL no Excel, `__nota`, várias abas (`buildExportWorkbook`; Planilha das vendas do Resultado = Resumo/Vendas/Despesas, `lib/resultadoExport.js`), unidade no nome do arquivo (`nomeArquivo`, prop `nomeUnidade`) e filtro no título em Vendas; colunas em `sobrou-no-mes.md`. Nome de ícone entre crases num comentário entra no subset de ícones. Amostras: `.tmp/relatorios-2026-12-16-b2b8/gerar.mjs`.

## Medição (S6.4)

Eventos do Clarity: `relatorio_mes_baixado`, `relatorio_mes_erro`, `planilha_resultado_excel|pdf`, `planilha_vendas_excel|pdf`. O Clarity já marca o papel (`role`), então dá para separar admin de franqueada.

## Voltar atrás

- Recebimento na criação: chave `ui_v2` desligada (já é o padrão).
- RPC: aplicar `docs/db-backups/save_sale_with_items.2026-09-28-antes.sql`.
- Trigger: `drop trigger if exists trg_sales_confirmed_at_servidor on public.sales; drop function if exists public.sales_confirmed_at_servidor();`
- Front: `git revert` dos commits S6.
