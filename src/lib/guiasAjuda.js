// Guias escritos da tela Ajuda/Tutoriais (Fase 4 do redesenho, 26/09/2026; campos v2 da S3, 28/09/2026).
// Cada texto foi conferido contra o comportamento REAL (código + prompt LIVE do robô):
// provas em `.tmp/onda2/conferencia-textos.md`. Mudou o comportamento? Mude o guia junto.
// Os 34 guias de `docs/guias-ajuda-v2.md` estão aqui (31 da S24.1, 29/09/2026 + inicio e vendas-por-produto da Onda 7c), com os MESMOS slugs
// e a MESMA quantidade de passos do documento (a foto <slug>-<n>.webp é o passo n): o teste
// confere. Exceções de numeração: primeiros-passos e clientes (fotos anteriores ao documento).
// Travas de linguagem: `node src/lib/guiasAjuda.test.mjs` (palavras proibidas, links).
//
// Formato de um passo: { titulo, texto, botao?, campo?, imagem? }
//   botao  = rótulo EXATO do que a pessoa toca na tela (o guia escreve "Toque em <botao>")
//   campo  = o nome em `botao` é de um campo ou quadro, não de um botão (o guia escreve "Na tela:")
//   imagem = recorte real da tela em /public/tutoriais (só quando existe; nunca inventar)
//
// Campos do guia. NENHUM é opcional na trava do teste, exceto `drive` e `rota`:
//   area      = agrupamento da tela (bate com as seções de docs/guias-ajuda-v2.md)
//   rota      = { url, rotulo } do botão que leva da leitura à tela (só a franqueada vê)
//   sinonimos = palavras que a franqueada usaria para buscar este guia
//   dica      = 1 frase prática, além do passo a passo (pode repetir o que já está no texto)
//   erroComum = o erro mais comum de quem segue este guia, e como sair dele
//   drive     = { href, rotulo } de `materiais.js`, só quando o guia manda a pessoa para
//                fora do app (Drive/Canva); ausente na maioria dos guias
// Import RELATIVO (não "@/"): este arquivo roda direto com `node` no teste (sem o
// resolver de alias do Vite), e o alias quebraria o `node src/lib/guiasAjuda.test.mjs`.
import { DRIVE_VIDEOS_TREINAMENTO, DRIVE_POSTAGENS, DRIVE_META_BUSINESS, DRIVE_CARDAPIO_ARTES } from "../components/onboarding/materiais.js";
import { semAcento } from "./busca.js";

export const APP_URL = "https://app.maximassas.tech";

export const PUBLICO = {
  franqueado: "franqueado",
  equipe: "equipe",
};

export const GUIAS = [
  // ------------------------------------------------------------------ Começar
  {
    slug: "inicio",
    publico: PUBLICO.franqueado,
    titulo: "Entender a tela Início",
    resumo: "Para que serve cada quadro da Início: o mês, o ranking, a meta do dia, a evolução (por mês ou dia a dia), o Agora, o Quem chamar hoje e os atalhos.",
    tempo: "3 minutos",
    icone: "wb_sunny",
    area: "Começar",
    rota: { url: "/Dashboard", rotulo: "Abrir a Início" },
    sinonimos: ["início", "tela inicial", "meta do dia", "ranking", "dias seguidos", "agora", "evolução", "gráfico", "barras", "faturamento da semana", "vendas por dia", "dia a dia"],
    dica: "Comece o dia pelo quadro Agora e pelo Quem chamar hoje: são os dois que pedem uma ação sua.",
    erroComum: "Não vê a meta do dia, o ranking ou a projeção? Cada um só aparece quando o app tem base para calcular. Nos Primeiros passos, antes da 1ª venda, a Início mostra o cartão da trilha e os avisos de pagamento.",
    passos: [
      { titulo: "Abra a Início", texto: "Toque em Início. No celular, é o primeiro botão da barra de baixo; no computador, fica no menu à esquerda. É a tela que abre quando você entra no app.", botao: "Início", imagem: "/tutoriais/inicio-1.webp" },
      { titulo: "Veja o mês até hoje", texto: "O quadro de cima mostra quanto a unidade vendeu no mês até hoje, quantas vendas e o valor médio. O selo no canto compara com o mesmo trecho do mês passado (por exemplo, \"−8% que agosto\") e só aparece quando há base para comparar. Logo abaixo, o app sugere o próximo passo. A partir do dia 8, aparece uma previsão de quanto você pode vender até o fim do mês; não é um valor garantido. O seu normal aparece se houve vendas nos 3 meses anteriores: é o valor do meio (com R$ 800, R$ 1.000 e R$ 1.500, o normal é R$ 1.000). Toque em Ver o resultado do mês para abrir o Resultado.", botao: "Ver o resultado do mês", imagem: "/tutoriais/inicio-2.webp" },
      { titulo: "Veja o seu ranking", texto: "Quando há dado, o troféu mostra a sua posição entre as unidades da Maxi que venderam no mês (por exemplo, \"12º de 58 em setembro\"). A seta diz se você subiu ou caiu posições desde o mês passado. Ao lado aparece a posição de hoje, se já houve venda hoje. Embaixo, a posição em que você fechou o mês passado.", imagem: "/tutoriais/inicio-3.webp" },
      { titulo: "Acompanhe a meta do dia", texto: "O quadro Hoje mostra quanto você vendeu hoje. A barra enche até a Meta do dia, que é a sua média dos últimos 30 dias mais 10%; ela aparece quando o app tem pelo menos 7 dias de histórico nesses 30 dias. Ao bater, aparece \"meta do dia batida\". Embaixo, os dias seguidos em que você bateu a meta. Toque em Vendas de hoje para ver as vendas.", botao: "Vendas de hoje", imagem: "/tutoriais/inicio-4.webp" },
      { titulo: "Compare os meses e os dias", texto: "O quadro Evolução mostra, em barras, quanto a unidade vendeu. Em Meses, são os últimos 6 meses: a barra vermelha é o mês atual, que vai só até hoje, e embaixo está o seu normal nos 3 meses anteriores (o valor do meio), quando você vendeu nos 3. Toque em 7 dias para ver dia a dia os últimos 7 dias: a barra vermelha é hoje, e embaixo estão o total e a média por dia. O app lembra a sua escolha na próxima vez.", botao: "7 dias", imagem: "/tutoriais/inicio-5.webp" },
      { titulo: "Resolva o que está em Agora", texto: "O quadro Agora reúne o que pede uma ação sua: mensalidade perto de vencer, vendas esperando você marcar como recebidas e o aviso da verba do anúncio (Registrar). Toque no aviso para ir direto à tela certa; no aviso da verba, toque em Registrar. Quando o app termina de conferir e não há avisos, aparece \"Tudo em dia!\".", botao: "Agora", campo: true, imagem: "/tutoriais/inicio-6.webp" },
      { titulo: "Chame os clientes do dia", texto: "O quadro Quem chamar hoje traz até 3 clientes para chamar no WhatsApp, com a mensagem pronta. Toque em Chamar ao lado do nome: o WhatsApp abre com a mensagem pronta e o cliente já fica marcado como chamado, então confira e envie. Para abrir a lista inteira do dia, toque em Ver os outros ou em Ver lista completa. Se você nunca usou, antes dele aparece o convite \"Conheça o Quem chamar hoje\".", botao: "Chamar", imagem: "/tutoriais/inicio-7.webp" },
      { titulo: "Use os atalhos", texto: "No fim da tela há quatro atalhos. Repor estoque abre a Reposição, dentro de Estoque. Clientes, Resultado e Meu robô também ficam no botão Mais, com os nomes Meus Clientes, Gestão e Meu robô. Vendas, Nova venda e Estoque já estão na barra de baixo.", botao: "Repor estoque", imagem: "/tutoriais/inicio-8.webp" },
    ],
    whatsapp: "Quer entender cada quadro da tela Início? Este guia explica o mês, o ranking, a meta do dia, as barras por mês e por dia e o que fazer em Agora.",
  },
  {
    slug: "primeiros-passos",
    publico: PUBLICO.franqueado,
    titulo: "Primeiros passos",
    resumo: "Os 5 passos para abrir sua unidade: o que fazer agora, o que o app marca sozinho e o que a Maxi faz com você.",
    tempo: "Leitura de 3 minutos",
    icone: "rocket_launch",
    area: "Começar",
    // Sem `rota` de propósito: unidade antiga cairia em "Nenhuma trilha ativa". Quem está na trilha entra pela Início.
    sinonimos: ["trilha", "onboarding", "abrir a unidade", "por onde começo"],
    dica: "Quando a trilha leva você para outra tela, aparece uma faixa no alto. Toque nela para voltar.",
    erroComum: "Procurar um botão para marcar a tarefa como feita. Não há: o app marca sozinho quando o dado aparece.",
    passos: [
      { titulo: "Abra a trilha", texto: "Na Início, no cartão vermelho, toque em Ver os 5 passos. Ou toque em Mais e em Primeiros passos.", botao: "Ver os 5 passos", imagem: "/tutoriais/primeiros-passos-6.webp" },
      { titulo: "Veja o que fazer agora", texto: "O primeiro cartão mostra a próxima tarefa. Toque no botão vermelho dele para ir à tela certa, ou em Como fazer para ler o passo a passo.", imagem: "/tutoriais/primeiros-passos-1.webp" },
      { titulo: "Siga os 5 passos", texto: "Seus dados, primeiro pedido, seu robô vendedor, chegada do pedido e primeira venda. Passo pronto fica verde. Nenhum passo trava o outro.", imagem: "/tutoriais/primeiros-passos-2.webp" },
      { titulo: "Abra um passo", texto: "Toque num passo para ver as tarefas e as dicas. Toque numa linha para abrir o texto e os botões dela.", imagem: "/tutoriais/primeiros-passos-3.webp" },
      { titulo: "O app marca sozinho o que ele vê", texto: "Seus dados, o primeiro pedido, o Meu robô preenchido, o cardápio do robô, o WhatsApp respondendo, a entrega, o Cardápio digital na bio e a primeira venda. Não há nada para marcar. O resto da lista são dicas." },
      { titulo: "Volte para a trilha", texto: "Quando a trilha leva você para outra tela, aparece no alto a faixa para voltar. Com a tarefa pronta, ela diz Feito! Ver o próximo passo.", botao: "Voltar aos Primeiros passos" },
      { titulo: "Primeiro pedido", texto: "A lista já vem preenchida com o pedido modelo da Maxi. É só uma referência: ajuste as quantidades antes de enviar. Os pedidos da semana fecham no domingo às 21h e chegam em até 10 dias depois. Uniforme (R$ 65 cada): escreva quantos e o tamanho no comentário do pedido.", botao: "Ver pedido modelo" },
      { titulo: "O que a Maxi faz com você", texto: "No quadro dourado aparece a parte da equipe: redes sociais, grupo das franquias e anúncios.", botao: "A Maxi faz por você", campo: true, imagem: "/tutoriais/primeiros-passos-5.webp" },
      { titulo: "Fim da trilha", texto: "Com os 5 passos prontos, a equipe Maxi é avisada e confere tudo com você. Depois disso, \"Primeiros passos\" sai do menu." },
    ],
    whatsapp: "Sua trilha de abertura está no app, em Primeiros passos. Este guia mostra os 5 passos e o que o app marca sozinho.",
  },
  {
    slug: "esqueci-senha",
    publico: PUBLICO.franqueado,
    titulo: "Entrar quando esqueci a senha",
    resumo: "Primeiro acesso, senha esquecida ou link vencido: peça um link novo e crie a senha.",
    tempo: "Cerca de 5 minutos",
    icone: "password",
    area: "Começar",
    sinonimos: ["esqueci a senha", "primeiro acesso", "link venceu", "não consigo entrar", "criar senha"],
    dica: "O link vale por 24 horas e serve uma vez só. A senha precisa de 8 caracteres ou mais, com letras e números.",
    erroComum: "O e-mail não chega. Olhe a caixa de spam e confira o e-mail digitado: a mensagem mostra o endereço que você escreveu. Se aparecer \"Esse link já foi usado ou venceu\", toque em \"Ainda não: receber outro link\".",
    passos: [
      { titulo: "Peça o link", texto: "Na tela de entrada, toque no link abaixo do botão Entrar. O título muda para \"Receber link de acesso\".", botao: "Primeiro acesso ou esqueceu a senha?", imagem: "/tutoriais/esqueci-senha-1.webp" },
      { titulo: "Digite o seu e-mail", texto: "Use o mesmo e-mail que recebeu o convite da Maxi.", imagem: "/tutoriais/esqueci-senha-2.webp" },
      { titulo: "Envie", texto: "Aparece a tela \"Veja o seu e-mail\": se o e-mail estiver cadastrado, o link chega em alguns minutos.", botao: "Enviar link", imagem: "/tutoriais/esqueci-senha-3.webp" },
      { titulo: "Abra o e-mail", texto: "Toque no link da Maxi Massas que chegou no seu e-mail." },
      { titulo: "Crie a senha", texto: "Digite a senha em Nova senha: 8 caracteres ou mais, com letras e números. Depois toque no botão. O app abre na tela Início; unidade nova abre nos Primeiros passos.", botao: "Criar senha e entrar", imagem: "/tutoriais/esqueci-senha-5.webp" },
    ],
    nota: "Não consegue entrar de jeito nenhum? Na tela de entrada, toque em \"Não conseguiu? Fale com a Maxi\" e diga o e-mail que você usa.",
    whatsapp: "Esqueceu a senha ou o link venceu? Este guia mostra como pedir um link novo e criar a senha.",
  },
  {
    slug: "trocar-unidade",
    publico: PUBLICO.franqueado,
    titulo: "Trocar de unidade",
    resumo: "Para quem cuida de duas ou mais unidades: como ver e lançar na outra.",
    tempo: "1 minuto",
    icone: "store",
    area: "Começar",
    sinonimos: ["outra unidade", "duas unidades", "mudar de unidade", "selecionar unidade"],
    dica: "O app lembra a última unidade escolhida neste aparelho.",
    erroComum: "Lançar uma venda na unidade errada. Antes de tocar em Nova venda, olhe o nome no alto. Se já lançou, exclua a venda e lance de novo na unidade certa.",
    passos: [
      { titulo: "Toque no nome da unidade", texto: "No celular, ele fica no alto da tela, à esquerda. No computador, à direita. Abre a lista das suas unidades.", imagem: "/tutoriais/trocar-unidade-1.webp" },
      { titulo: "Escolha a unidade", texto: "Toque na unidade que você quer." },
      { titulo: "Confira o nome", texto: "Agora tudo que você vê e lança é dessa unidade.", imagem: "/tutoriais/trocar-unidade-3.webp" },
    ],
    nota: "O nome da unidade só aparece para quem tem duas ou mais. Se você tem duas e ele não aparece, a Maxi precisa ligar a segunda ao seu acesso.",
    whatsapp: "Cuida de mais de uma unidade? Este guia mostra como trocar de unidade no app.",
  },
  // ------------------------------------------------------------------ Vender
  {
    slug: "vendas",
    publico: PUBLICO.franqueado,
    titulo: "Lançar uma venda",
    resumo: "Cliente, produtos, pagamento e entrega: como lançar uma venda feita fora do robô.",
    tempo: "2 a 4 minutos",
    icone: "point_of_sale",
    area: "Vender",
    rota: { url: "/Vendas?action=nova-venda", rotulo: "Abrir Nova venda" },
    sinonimos: ["nova venda", "lançar venda", "registrar venda", "vender fora do robô", "vender no balcão", "vender kit", "kit de natal na venda", "encomenda", "pedido para outro dia", "virou venda", "duas formas de pagamento", "pagamento dividido", "metade no pix", "parte no pix e parte no cartão", "taxa por bandeira", "bandeira do cartão", "taxa da maquininha", "código de barras", "leitor de código de barras", "bipar", "scanner", "pistola"],
    dica: "Sempre escolha o cliente, com telefone. É assim que ele entra no Quem chamar hoje e que o anúncio aprende.",
    erroComum: "Deu erro ao registrar? Antes de lançar de novo, olhe em Vendas se a venda já entrou. Aviso \"O robô já lançou esta venda?\": se for a mesma, toque em \"É a mesma, não lançar\".",
    passos: [
      { titulo: "Abra uma venda nova", texto: "No celular, toque no botão redondo com + no meio da barra de baixo (ou em Nova venda, no alto da tela Vendas). No computador, entre em Vendas e toque em Nova venda.", botao: "Nova venda", imagem: "/tutoriais/vendas-1.webp" },
      { titulo: "Escolha o cliente", texto: "Digite o nome ou o telefone e toque na pessoa. Cliente novo? Toque em \"Cliente novo\", no fim da lista, e complete o que o app pedir (nome e WhatsApp com DDD): o cadastro é feito junto com a venda. Sem telefone, o app pede o número; se o cliente não quis dar, toque em \"Cliente não quis informar\".", botao: "Cliente", campo: true, imagem: "/tutoriais/vendas-2.webp" },
      { titulo: "Inclua os produtos", texto: "Busque cada produto e digite a quantidade em Qtd. Para mais um produto, toque em \"Adicionar produto\". Tem leitor de código de barras, no computador ou no celular? Toque na busca e bipe a embalagem: o produto entra com 1, e cada bip a mais soma 1. Os molhos de 250 g e o pão de queijo ainda não têm código: busque pelo nome.", botao: "Produtos", campo: true, imagem: "/tutoriais/vendas-3.webp" },
      { titulo: "Vendeu um kit da promoção?", texto: "Toque em Kit da promoção, embaixo dos produtos, e escolha o kit. Nos itens à escolha, escolha o sabor de cada um. Toque em Pôr o kit na venda: os produtos entram na venda (a bolsa também, e sai do Estoque) e a diferença até o preço do kit vai para o Desconto, com o motivo Promoção. Levou dois kits? Faça de novo. O botão só aparece quando a unidade tem kit no Cardápio digital.", botao: "Kit da promoção", imagem: "/tutoriais/vendas-kit.webp" },
      { titulo: "Escolha como o cliente pagou", texto: "Em Pagamento, toque na forma: PIX, Crédito, Débito ou Dinheiro. Vale, link e aproximação ficam em \"Vale, link ou 2 formas\". O cliente ainda vai pagar? Ligue \"Ainda vou receber\". Sem isso, a venda já entra como recebida. No crédito, se a maquininha cobra diferente por bandeira, preencha uma vez em Meu robô › Pagamento, em Crédito por bandeira: na venda, toque na bandeira (Visa, Master, Elo, Amex) e a taxa certa já entra.", botao: "Pagamento", imagem: "/tutoriais/vendas-4.webp" },
      { titulo: "Pagou em 2 formas?", texto: "Ex.: metade no PIX e o resto no cartão. Escolha a 1ª forma, toque em \"Vale, link ou 2 formas\" e depois em \"+ Pagou em 2 formas\". Digite quanto foi na 1ª (ou toque em Metade) e escolha a forma do resto: o app mostra quanto falta. A taxa do cartão entra só na parte do cartão. Mudou de ideia? Toque em Voltar a 1 forma.", botao: "Vale, link ou 2 formas", imagem: "/tutoriais/pagamento-dividido-2.webp" },
      { titulo: "Diga se foi entrega", texto: "Em \"Entrega ou retirada\", toque em Entrega e confira o endereço, o bairro e o Frete (R$). O frete entra no valor da venda.", botao: "Entrega", imagem: "/tutoriais/vendas-5.webp" },
      { titulo: "Confira e registre", texto: "Confira o total no rodapé. Aparece \"Venda registrada!\", com o botão Comprovante. A venda entra no Resultado do mês e desconta do Estoque.", botao: "Registrar venda", imagem: "/tutoriais/vendas-6.webp" },
      { titulo: "À parte: pedido para outro dia?", texto: "Em Vendas, toque na aba Encomendas e em Nova encomenda: cliente, produtos e o dia de entregar. A encomenda não baixa o Estoque nem entra no faturamento. No dia, toque em Já entreguei: abre a venda já preenchida, é só conferir e registrar. Ao montar o pedido à fábrica, as encomendas aparecem num quadro amarelo: marque e toque em Somar ao pedido.", botao: "Nova encomenda", imagem: "/tutoriais/vendas-encomenda.webp" },
    ],
    nota: "No computador dá para lançar sem o mouse: as setas andam na lista, Enter escolhe, Esc fecha a lista, Enter na quantidade abre o próximo produto e Ctrl + Enter registra a venda.",
    whatsapp: "Vai lançar uma venda? Este guia mostra, passo a passo, como preencher cliente, produtos, pagamento e entrega.",
  },
  {
    slug: "venda-recebida",
    publico: PUBLICO.franqueado,
    titulo: "Marcar que recebi o dinheiro",
    resumo: "A venda estava \"A receber\" e o dinheiro caiu: como marcar Recebi (e desfazer).",
    tempo: "1 minuto",
    icone: "task_alt",
    area: "Vender",
    rota: { url: "/Vendas", rotulo: "Abrir Vendas" },
    sinonimos: ["a receber", "recebi", "venda paga", "cliente pagou", "fiado"],
    dica: "A venda já conta no Resultado do mês desde que foi lançada. Marcar Recebi confere o seu caixa e ensina o anúncio a achar clientes parecidos.",
    erroComum: "Tocou em Recebi na venda errada. Toque em \"Desfazer\", no aviso que aparece. Se o aviso já sumiu, toque na venda para abrir e em \"Voltar para a receber\".",
    passos: [
      { titulo: "Abra Vendas", texto: "Toque em Vendas, na barra de baixo.", botao: "Vendas", imagem: "/tutoriais/venda-recebida-1.webp" },
      { titulo: "Ache a venda", texto: "No alto, o quadro \"A receber\" mostra as vendas dos últimos 6 meses que faltam receber. Na lista, são as que têm o botão Recebi.", imagem: "/tutoriais/venda-recebida-2.webp" },
      { titulo: "Confira o dinheiro", texto: "Veja no banco, no Pix ou na maquininha se o dinheiro entrou mesmo." },
      { titulo: "Marque como recebida", texto: "Toque no botão ao lado da venda. Aparece \"Recebido!\" e a venda passa a mostrar \"Recebido em\" e a data.", botao: "Recebi", imagem: "/tutoriais/venda-recebida-4.webp" },
    ],
    whatsapp: "Lançou uma venda para receber depois? Este guia mostra como marcar que o dinheiro entrou.",
  },
  {
    slug: "corrigir-venda",
    publico: PUBLICO.franqueado,
    titulo: "Corrigir ou excluir uma venda",
    resumo: "Produto, quantidade, cliente ou valor errado, ou venda lançada duas vezes.",
    tempo: "2 a 3 minutos",
    icone: "edit",
    area: "Vender",
    rota: { url: "/Vendas", rotulo: "Abrir Vendas" },
    sinonimos: ["editar venda", "apagar venda", "venda duplicada", "venda errada", "excluir venda", "cancelar venda"],
    dica: "Para mudar só a forma de pagamento ou o cliente, use Editar. Não precisa excluir e lançar de novo.",
    erroComum: "Aparecer \"Atenção\" ao excluir: a venda já foi contada no anúncio. Se ela é repetida ou foi por engano, toque em \"Excluir mesmo assim\". Lançou à mão uma venda que o robô já tinha lançado? Exclua a sua e fique com a do robô: é ela que conta para o anúncio.",
    passos: [
      { titulo: "Ache a venda", texto: "Toque em Vendas. Se a venda for de outro mês, use as setas ao lado do nome do mês, no alto.", imagem: "/tutoriais/corrigir-venda-1.webp" },
      { titulo: "Abra a venda", texto: "Toque na venda. Ela se abre ali mesmo, com os botões embaixo. São dois caminhos: siga só o que você precisa.", imagem: "/tutoriais/corrigir-venda-2.webp" },
      { titulo: "Para corrigir", texto: "Toque em Editar, ou direto nos produtos da venda. Abre a venda já preenchida.", botao: "Editar", imagem: "/tutoriais/corrigir-venda-3.webp" },
      { titulo: "Salve a correção", texto: "Mude o que estava errado e toque no botão do rodapé. Pronto, não precisa mexer mais.", botao: "Salvar mudanças", imagem: "/tutoriais/corrigir-venda-4.webp" },
      { titulo: "Para apagar", texto: "Toque em Excluir venda, no canto de baixo, à direita. Aparece a pergunta \"Excluir venda?\".", botao: "Excluir venda", imagem: "/tutoriais/corrigir-venda-5.webp" },
      { titulo: "Confirme", texto: "Toque em Excluir só se a venda está mesmo errada (repetida ou por engano). Ela some da lista e os produtos voltam ao Estoque.", botao: "Excluir", imagem: "/tutoriais/corrigir-venda-6.webp" },
    ],
    whatsapp: "Lançou uma venda errada ou repetida? Este guia mostra como corrigir ou excluir.",
  },
  {
    slug: "comprovante",
    publico: PUBLICO.franqueado,
    titulo: "Mandar e imprimir o comprovante",
    resumo: "Mandar o comprovante da venda no WhatsApp do cliente ou imprimir para o entregador.",
    tempo: "1 minuto",
    icone: "receipt_long",
    area: "Vender",
    rota: { url: "/Vendas", rotulo: "Abrir Vendas" },
    sinonimos: ["comprovante", "recibo", "cupom", "imprimir venda", "impressora térmica"],
    dica: "O comprovante serve para bobina de 58 mm e de 80 mm, para folha A4 e para salvar em PDF. No computador, \"Enviar comprovante\" baixa a imagem; depois é só anexar no WhatsApp.",
    erroComum: "Saiu sem endereço e com RETIRADA no alto: a venda está como Retirada. Se foi entrega, toque em Editar e marque Entrega. Saiu \"ENDEREÇO NÃO INFORMADO\": preencha o endereço na venda ou no cliente. Papel fraco mesmo com escala 80%? Troque a bobina.",
    passos: [
      { titulo: "Abra o comprovante", texto: "Venda nova: no aviso \"Venda registrada!\", toque em Comprovante (o aviso fica alguns segundos). Venda antiga: em Vendas, toque na venda e em Enviar comprovante.", botao: "Enviar comprovante", imagem: "/tutoriais/comprovante-1.webp" },
      { titulo: "Escolha o WhatsApp", texto: "Abre o menu de compartilhar do celular, com a imagem do comprovante. Toque no WhatsApp. Se o celular só baixar a imagem, anexe a imagem na conversa do cliente." },
      { titulo: "Mande para o cliente", texto: "Escolha o contato e toque em enviar, como manda qualquer foto." },
      { titulo: "Para imprimir", texto: "É outro caminho. Em Vendas, toque na venda e em Imprimir. Abre a janela de impressão.", botao: "Imprimir", imagem: "/tutoriais/comprovante-4.webp" },
      { titulo: "Escolha a impressora", texto: "Escolha a sua impressora e imprima. Para ter o arquivo, escolha Salvar como PDF. Na impressora comum, ele sai centralizado na folha." },
      { titulo: "Impressora Bluetooth no celular", texto: "Se a janela de impressão não oferecer a sua impressora, toque em PDF, ao lado de Imprimir, e abra o arquivo no app da impressora.", botao: "PDF" },
      { titulo: "Saiu fraco?", texto: "Na janela de impressão, mude a Escala para 80% e imprima de novo.", botao: "Escala", campo: true },
    ],
    whatsapp: "Quer mandar o comprovante da venda ao cliente ou imprimir? Este guia mostra os dois caminhos.",
  },
  {
    slug: "planilha-vendas",
    publico: PUBLICO.franqueado,
    titulo: "Baixar a planilha de vendas",
    resumo: "A lista de vendas do mês numa planilha, para o contador ou para conferir.",
    tempo: "2 minutos",
    icone: "download",
    area: "Vender",
    rota: { url: "/Vendas", rotulo: "Abrir Vendas" },
    sinonimos: ["planilha", "excel", "exportar vendas", "relatório de vendas", "contador"],
    dica: "Em Mais › Gestão, o botão Baixar tem a Planilha do mês, com resumo, vendas e gastos, cada um na sua aba. Para mandar ao contador, abra o arquivo e use o compartilhar do celular.",
    erroComum: "A planilha sai faltando vendas porque um filtro ficou ligado (A receber, Recebidas ou a busca); o título do PDF mostra qual. Deixe Todas e a busca vazia antes de baixar. O botão só aparece quando há vendas na lista.",
    passos: [
      { titulo: "Abra Vendas", texto: "Toque em Vendas, na barra de baixo.", botao: "Vendas", imagem: "/tutoriais/planilha-vendas-1.webp" },
      { titulo: "Escolha o mês", texto: "Use as setas ao lado do nome do mês. Nos botões Todas, A receber e Recebidas, deixe Todas.", botao: "Todas", imagem: "/tutoriais/planilha-vendas-2.webp" },
      { titulo: "Baixe", texto: "No celular, toque no botão de baixar, ao lado da busca, e em Excel. No computador, toque em Excel, à direita. O arquivo é baixado no aparelho.", botao: "Excel", imagem: "/tutoriais/planilha-vendas-3.webp" },
      { titulo: "Abra o arquivo", texto: "No celular, ele fica em \"Downloads\" ou nas notificações. Tem uma linha por venda: data, cliente, o que ele levou (coluna Produtos), telefone, como pagou, valores, taxa do cartão, se já foi recebida e quando. Embaixo vêm o TOTAL, o já recebido e o que falta receber. Para somar quanto saiu de cada produto no mês, veja o guia Ver as vendas por produto." },
    ],
    whatsapp: "Precisa da lista de vendas numa planilha? Este guia mostra como baixar.",
  },
  // ------------------------------------------------------------------ Clientes
  {
    slug: "clientes",
    publico: PUBLICO.franqueado,
    titulo: "Quem chamar hoje",
    resumo: "Todo dia o app mostra quem vale a pena chamar no WhatsApp, com a mensagem pronta.",
    tempo: "3 a 5 minutos por dia",
    icone: "people",
    area: "Clientes",
    rota: { url: "/MyContacts?aba=hoje", rotulo: "Abrir Quem chamar hoje" },
    sinonimos: ["chamar cliente", "mensagem pronta", "quem chamar hoje", "cliente sumido", "o que o cliente comprou", "última compra"],
    dica: "São no máximo 8 por dia, de propósito: mensagem pessoal, uma de cada vez, vende mais e protege o seu número.",
    erroComum: "Tocar em \"Chamar no WhatsApp\" e não enviar. O cartão já fica marcado como feito; use \"Desfazer\", no aviso que aparece ou na linha do cliente, e chame depois.",
    passos: [
      { titulo: "Veja a lista do dia", texto: "Na tela Início, o quadro \"Quem chamar hoje\" mostra até 3 clientes; toque em Ver os outros para a lista inteira. Ela também fica em Mais › Meus Clientes, na aba Quem chamar hoje.", botao: "Quem chamar hoje", imagem: "/tutoriais/quem-chamar-hoje-1.webp" },
      { titulo: "Leia o motivo", texto: "Cada cartão diz por que chamar. Primeiro vem quem voltou a falar e não comprou e quem está na hora de repetir; toque em Ver mais para ver os outros: quase comprou, primeira compra e sumido.", imagem: "/tutoriais/quem-chamar-hoje-2.webp" },
      { titulo: "Abra a conversa", texto: "A mensagem vem pronta, de acordo com o motivo (às vezes com o nome e o produto que a pessoa comprou). O WhatsApp abre com o texto, e você muda o que quiser antes de enviar.", botao: "Chamar no WhatsApp", imagem: "/tutoriais/quem-chamar-hoje-3.webp" },
      { titulo: "Use o WhatsApp da unidade", texto: "Mande pelo mesmo número do robô. Ao tocar em Chamar, o cartão já conta como feito, mesmo sem enviar. Quando você escreve, o robô pausa e deixa a conversa com você. Fique de olho na resposta." },
      { titulo: "Tocou sem querer?", texto: "Ao tocar em Chamar, o cartão já fica marcado como feito, mesmo antes de você enviar. Para voltar atrás, toque em Desfazer, no aviso que aparece ou na linha do cliente, no fim da lista.", botao: "Desfazer" },
      { titulo: "Não é hora de chamar", texto: "Escolha \"Só hoje\". Se o cliente pediu para não receber mensagens, escolha \"Não chamar mais\".", botao: "Pular", imagem: "/tutoriais/quem-chamar-hoje-4.webp" },
      { titulo: "No máximo 8 por dia", texto: "É de propósito: mensagem pessoal, uma de cada vez, vende mais e protege o seu número.", imagem: "/tutoriais/quem-chamar-hoje-5.webp" },
      { titulo: "Um cliente por vez", texto: "Depois de tocar em Chamar, o próximo botão libera em 3 minutos e mostra a contagem. Mensagem igual para vários clientes seguidos é o que o WhatsApp entende como disparo e pode bloquear o número da unidade. Por isso cada cliente do dia recebe um texto diferente, e vale mudar mais um pouco com o seu jeito." },
      { titulo: "Acompanhe o resultado", texto: "No alto você vê quantas pessoas chamou no mês e quantas compraram até 7 dias depois." },
      { titulo: "Todos os clientes", texto: "Embaixo do nome aparecem a última compra, quantas foram e o total. Toque no cliente para ver o que ele levou nas últimas compras, copiar o telefone ou fazer uma nova venda. Cliente sem telefone não entra na lista do dia: toque no telefone tracejado, ao lado do nome, e complete o número.", botao: "Todos os clientes", imagem: "/tutoriais/quem-chamar-hoje-6.webp" },
    ],
    whatsapp: "Tire alguns minutos por dia para o Quem chamar hoje. O guia mostra como abrir a mensagem pronta e chamar cada cliente.",
  },
  {
    slug: "cadastrar-cliente",
    publico: PUBLICO.franqueado,
    titulo: "Cadastrar ou corrigir um cliente",
    resumo: "Cliente novo que ainda não comprou, ou telefone, nome ou endereço errado.",
    tempo: "2 minutos",
    icone: "person_add",
    area: "Clientes",
    rota: { url: "/MyContacts?aba=todos", rotulo: "Abrir Meus Clientes" },
    sinonimos: ["novo cliente", "editar cliente", "telefone errado", "endereço do cliente", "contato"],
    dica: "Telefone só com DDD e número, sem o 55. Cliente de outro país: comece com + e o código do país.",
    erroComum: "Cadastrar a mesma pessoa duas vezes. Antes de criar, busque o nome e o telefone. Se aparecer \"Este telefone já é de…\", toque em Abrir o cadastro e use o que já está lá.",
    passos: [
      { titulo: "Abra a lista de clientes", texto: "Toque em Mais, em Meus Clientes e na aba Todos os clientes.", botao: "Todos os clientes", imagem: "/tutoriais/cadastrar-cliente-1.webp" },
      { titulo: "Cliente novo", texto: "Toque no botão vermelho do alto da tela.", botao: "Novo cliente", imagem: "/tutoriais/cadastrar-cliente-2.webp" },
      { titulo: "Corrigir um cliente", texto: "Busque o nome ou o telefone, com ou sem acento. Se só um cliente aparecer, ele já se abre. Toque em Editar.", botao: "Editar", imagem: "/tutoriais/cadastrar-cliente-3.webp" },
      { titulo: "Preencha", texto: "Nome, telefone com DDD, endereço e bairro.", imagem: "/tutoriais/cadastrar-cliente-4.webp" },
      { titulo: "Salve", texto: "Cliente novo: \"Cadastrar cliente\". Correção: \"Salvar\". O cliente aparece em Todos os clientes e pode ser escolhido na próxima venda.", botao: "Cadastrar cliente", imagem: "/tutoriais/cadastrar-cliente-5.webp" },
    ],
    whatsapp: "Precisa cadastrar um cliente ou corrigir o telefone? Este guia mostra onde.",
  },
  {
    slug: "credito-cliente",
    publico: PUBLICO.franqueado,
    titulo: "Dar e usar crédito do cliente",
    resumo: "O cliente deixou o troco, pagou a mais ou faltou produto: o app guarda o crédito e desconta na próxima compra.",
    tempo: "1 minuto",
    icone: "savings",
    area: "Clientes",
    rota: { url: "/MyContacts?aba=todos", rotulo: "Abrir Meus Clientes" },
    sinonimos: ["crédito", "troco", "pagou a mais", "saldo do cliente", "deixou de crédito", "permuta"],
    dica: "Lance o crédito na hora, pelo celular, mesmo na entrega: não precisa mais anotar na observação da venda.",
    erroComum: "Esquecer de tocar em \"Usar\" quando o cliente volta. Ao escolher o cliente na venda, olhe o Desconto: se ele tem crédito, aparece ali.",
    passos: [
      { titulo: "Abra o crédito do cliente", texto: "Toque em Mais, em Meus Clientes, busque o cliente e toque em Crédito, no cartão dele. Quem já tem crédito ganha o selo verde com o valor.", botao: "Crédito", imagem: "/tutoriais/credito-cliente-1.webp" },
      { titulo: "Dê o crédito", texto: "Digite o valor, escolha o motivo (troco que ficou, pagou a mais, faltou produto, permuta ou outro) e toque em Dar crédito. Se quiser, escreva uma anotação.", botao: "Dar crédito", imagem: "/tutoriais/credito-cliente-2.webp" },
      { titulo: "Na próxima venda, veja o Desconto", texto: "Lance a venda e escolha o cliente. Se ele tem crédito, a linha Desconto mostra o valor. Toque nela para abrir.", botao: "Desconto", imagem: "/tutoriais/credito-cliente-3.webp" },
      { titulo: "Toque em Usar", texto: "Entra o que couber nos produtos (o frete não entra). Se sobrar, o resto fica guardado para a próxima compra. Tocou sem querer? Toque em Não usar.", botao: "Usar", imagem: "/tutoriais/credito-cliente-4.webp" },
      { titulo: "Confira o total e registre", texto: "O resumo mostra a linha Crédito do cliente e o total já descontado. O cliente paga só o resto. Toque em Registrar venda.", botao: "Registrar venda", imagem: "/tutoriais/credito-cliente-5.webp" },
      { titulo: "Errou? Desfaça", texto: "Valor errado: na janela do crédito, toque na lixeira do lançamento e lance de novo. Crédito já usado numa venda: abra a venda, toque em Não usar e salve. Apagar a venda devolve o crédito sozinho.", imagem: "/tutoriais/credito-cliente-6.webp" },
    ],
    whatsapp: "O cliente deixou o troco ou pagou a mais? Agora o app guarda esse crédito e desconta na próxima compra. Veja como:",
  },
  // ------------------------------------------------------------------ Estoque e pedido à fábrica
  {
    slug: "contar-estoque",
    aliases: ["estoque"],
    publico: PUBLICO.franqueado,
    titulo: "Contar o estoque",
    resumo: "Acertar os números do app com o que tem no freezer, produto por produto.",
    tempo: "10 a 20 minutos",
    icone: "inventory_2",
    area: "Estoque e pedido à fábrica",
    rota: { url: "/Gestao?tab=estoque", rotulo: "Abrir Estoque" },
    sinonimos: ["contagem", "ajustar estoque", "estoque errado", "freezer", "quantidade", "quantas massas", "total de massas", "quantidade em estoque"],
    dica: "Saiu da tela no meio? A contagem fica neste aparelho: toque em \"Continuar contagem\". Venda lançada já desconta sozinha; pedido entregue já soma sozinho.",
    erroComum: "\"Mudou enquanto você contava\": o número desse produto mudou no app no meio da contagem (uma venda, por exemplo). Confira o produto e salve de novo. Número abaixo de zero aparece em vermelho, com Conte o estoque: saiu mais do que entrou no app. Conte de novo e salve o número real.",
    passos: [
      { titulo: "Abra o Estoque", texto: "Toque em Estoque: no celular, na barra de baixo; no computador, no menu à esquerda. No alto aparecem Acabando, No estoque (quantas massas, molhos e outros você tem), Valor no custo e Se vender tudo; embaixo, a lista dos produtos, com o total de cada grupo.", botao: "Estoque", imagem: "/tutoriais/contar-estoque-1.webp" },
      { titulo: "Comece a contar", texto: "Toque em Contar estoque, acima da lista. Cada produto ganha os botões − e +.", botao: "Contar estoque", imagem: "/tutoriais/contar-estoque-2.webp" },
      { titulo: "Conte no freezer", texto: "Conte quantas unidades desse produto há no freezer e deixe esse total no app: se contou 12, o número fica 12 (não digite só a diferença). Use − e +, ou toque no número e digite. Número muito diferente? Antes, veja se uma venda foi lançada 2 vezes.", imagem: "/tutoriais/contar-estoque-3.webp" },
      { titulo: "Salve", texto: "No fim, toque em Salvar (ele mostra quantos produtos você mudou). Aparece \"Contagem salva\".", botao: "Salvar", imagem: "/tutoriais/contar-estoque-4.webp" },
      { titulo: "Confira a lista", texto: "Na lista, o número depois de Tem deve bater com o freezer.", imagem: "/tutoriais/contar-estoque-5.webp" },
    ],
    whatsapp: "Os números do Estoque não batem com o freezer? Este guia mostra como contar e acertar.",
  },
  {
    slug: "mudar-preco",
    publico: PUBLICO.franqueado,
    titulo: "Mudar o preço de venda",
    resumo: "Subir ou ajustar o preço que o cliente paga. O robô passa a usar o preço novo.",
    tempo: "2 minutos por produto",
    icone: "price_change",
    area: "Estoque e pedido à fábrica",
    rota: { url: "/Gestao?tab=estoque", rotulo: "Abrir Estoque" },
    sinonimos: ["preço", "aumentar preço", "preço de venda", "markup", "quanto cobrar"],
    dica: "O markup recomendado é de 100%: o preço de venda é o dobro do custo. Exemplo: produto que custa R$ 10, venda por R$ 20.",
    erroComum: "Tentar mudar o custo de um produto da Maxi. Não dá: o custo é o da tabela da Maxi. Mude só o Preço de venda.",
    passos: [
      { titulo: "Ache o produto", texto: "Toque em Estoque: no celular, na barra de baixo; no computador, no menu à esquerda. Toque no produto na lista.", imagem: "/tutoriais/mudar-preco-1.webp" },
      { titulo: "Veja custo e venda", texto: "Abre o produto. Preço de venda é o que o cliente paga. Nos produtos da Maxi, o Custo vem da tabela da Maxi. Markup compara os dois: custo R$ 10 e venda R$ 20 dá Markup de 100%.", imagem: "/tutoriais/mudar-preco-2.webp" },
      { titulo: "Mude o preço", texto: "Toque em Editar produto. Apague o Preço de venda (R$), digite o novo e toque em Salvar.", botao: "Editar produto", imagem: "/tutoriais/mudar-preco-3.webp" },
      { titulo: "Confira", texto: "Espere aparecer \"Produto atualizado.\". O robô passa a usar esse preço. Gere o cardápio de novo para a imagem sair com o preço novo (guia Gerar o cardápio).", imagem: "/tutoriais/mudar-preco-4.webp" },
    ],
    whatsapp: "Quer mudar o preço de um produto? Este guia mostra onde e o markup recomendado.",
  },
  {
    slug: "produto-proprio",
    publico: PUBLICO.franqueado,
    titulo: "Cadastrar produto próprio ou ocultar um produto",
    resumo: "Vender algo que não é da Maxi, ou parar de vender um produto.",
    tempo: "3 minutos",
    icone: "add_circle",
    area: "Estoque e pedido à fábrica",
    rota: { url: "/Gestao?tab=estoque", rotulo: "Abrir Estoque" },
    sinonimos: ["produto novo", "adicionar produto", "ocultar produto", "parar de vender", "reativar produto", "produto não aparece"],
    dica: "Oculto é diferente de zerado. Oculto: o robô não oferece, mesmo com estoque. Zerado: o robô avisa que está em falta no momento.",
    erroComum: "Procurar o produto próprio no pedido à fábrica. Ele não aparece lá: o pedido à fábrica só tem os produtos da Maxi.",
    passos: [
      { titulo: "Produto próprio: comece", texto: "Toque em Estoque: no celular, na barra de baixo; no computador, no menu à esquerda. Toque em Adicionar, acima da lista.", botao: "Adicionar", imagem: "/tutoriais/produto-proprio-1.webp" },
      { titulo: "Preencha", texto: "Em Nome do produto, escreva o nome do que você vende. Depois, o custo (quanto você paga por uma unidade), o preço de venda (quanto o cliente paga) e, em Quantos você tem, a quantidade. Avisar abaixo de é o número em que o produto passa a aparecer como acabando. A categoria aparece embaixo do nome e muda sozinha: você não escolhe. Serve também para o que não é massa (bolsa térmica, embalagem, vinho, cesta): cadastre com preço e quantidade e depois ponha no kit da promoção. Quando acabar, o kit sai do cardápio sozinho.", imagem: "/tutoriais/produto-proprio-2.webp" },
      { titulo: "Adicione", texto: "Toque em Adicionar, no fim do formulário. Aparece \"Produto adicionado ao estoque.\". Pronto.", botao: "Adicionar", imagem: "/tutoriais/produto-proprio-3.webp" },
      { titulo: "Ocultar um produto", texto: "É outro caminho. Toque no produto na lista e em Ocultar. Aparece \"Produto oculto\" e o robô para de oferecer. Oculto some também do cardápio digital e da reposição. Produto que vem da Maxi não se exclui, só se oculta: excluído, ele sumiria do seu pedido à fábrica. Produto seu que já teve venda também não se exclui, senão some dos seus relatórios: o aviso traz o botão Ocultar agora, que faz o mesmo. O histórico fica.", botao: "Ocultar", imagem: "/tutoriais/produto-proprio-4.webp" },
      { titulo: "Voltar a vender", texto: "O produto oculto vai para o fim da lista, em \"produto oculto\". Toque ali e em Reativar.", botao: "Reativar", imagem: "/tutoriais/produto-proprio-5.webp" },
    ],
    whatsapp: "Vende um produto seu ou quer parar de vender um? Este guia mostra como cadastrar e ocultar.",
  },
  {
    slug: "pedido-fabrica",
    publico: PUBLICO.franqueado,
    titulo: "Fazer pedido à fábrica",
    resumo: "Repor o Estoque com os produtos da Maxi e acompanhar a entrega.",
    tempo: "5 a 10 minutos",
    icone: "local_shipping",
    area: "Estoque e pedido à fábrica",
    rota: { url: "/Gestao?tab=reposicao", rotulo: "Abrir Reposição" },
    sinonimos: ["reposição", "pedir produto", "repor estoque", "pedido à fábrica", "pedido em estoque", "estoque zerado", "dar entrada no estoque", "cancelar pedido", "pedido pendente", "pagar pedido", "pão de queijo"],
    dica: "O app usa suas vendas para sugerir quanto pedir: cobre até a entrega seguinte, mais uma semana, e já conta o estoque e o que está a caminho. O frete é R$ 350 por pedido, de qualquer tamanho.",
    erroComum: "Apareceu \"Já tem um pedido enviado há pouco\"? O app achou um pedido recente da unidade: confira no Histórico antes de enviar outro. Enviou errado e ainda está Pendente? Abra o pedido no histórico, toque em \"Cancelar pedido\" e confirme em \"Sim, cancelar\".",
    passos: [
      { titulo: "Abra a reposição", texto: "Toque em Estoque: no celular, na barra de baixo; no computador, no menu à esquerda. Depois, toque na aba Reposição, no alto.", botao: "Reposição", imagem: "/tutoriais/pedido-fabrica-1.webp" },
      { titulo: "Comece o pedido", texto: "No quadro Próximo pedido à fábrica, toque em Montar pedido com a sugestão: as quantidades vêm das suas vendas. Prefere escolher tudo do zero? Toque em Montar do meu jeito. No primeiro pedido, o botão é Novo pedido e abre a lista modelo da Maxi. Produto próprio fica fora do pedido.", botao: "Montar pedido com a sugestão", imagem: "/tutoriais/pedido-fabrica-2.webp" },
      { titulo: "Ajuste as quantidades", texto: "Confira as quantidades. Ajuste com − e +, ou toque no número e digite. Para incluir um produto sem sugestão, procure em Outros produtos, embaixo. O pão de queijo vem em caixa com 12 pacotes: o número conta caixas, e no estoque entram os pacotes.", imagem: "/tutoriais/pedido-fabrica-3.webp" },
      { titulo: "Revise", texto: "Toque em Conferir pedido para abrir a revisão. O pedido ainda não foi enviado. Em Confira antes de enviar, veja produtos, quantidades, valores, frete e total. Para corrigir, toque em Voltar e ajustar.", botao: "Conferir pedido", imagem: "/tutoriais/pedido-fabrica-4.webp" },
      { titulo: "Envie para a Maxi", texto: "Para enviar à Maxi, toque em Confirmar e enviar e espere a mensagem \"Pedido enviado com sucesso!\".", botao: "Confirmar e enviar", imagem: "/tutoriais/pedido-fabrica-5.webp" },
      { titulo: "Acompanhe", texto: "Em Histórico de pedidos, o pedido passa por Pendente, Confirmado e Entregue. Quando chegar, confira as caixas com o motorista: faltou algo, avise na hora. O estoque sobe sozinho quando a Maxi marca o pedido como Entregue. Nessa hora chega no seu WhatsApp a mensagem da Maxi com os produtos, o frete e a chave Pix: faça o Pix e mande o comprovante nessa mesma conversa.", imagem: "/tutoriais/pedido-fabrica-6.webp" },
    ],
    whatsapp: "Precisa repor o Estoque? Este guia mostra como montar e enviar seu pedido à fábrica.",
  },
  {
    slug: "imprimir-pedido",
    publico: PUBLICO.franqueado,
    titulo: "Imprimir o pedido",
    resumo: "O pedido no papel, para conferir a chegada ou para o seu controle.",
    tempo: "2 minutos",
    icone: "print",
    area: "Estoque e pedido à fábrica",
    rota: { url: "/Gestao?tab=reposicao", rotulo: "Abrir Reposição" },
    sinonimos: ["imprimir pedido", "papel do pedido", "lista para conferir", "pdf do pedido"],
    dica: "Imprima \"Só quantidades\" antes da entrega e deixe perto do freezer. Assim quem recebe confere sem ver valores.",
    erroComum: "O PDF abre, mas não imprime no celular. Use o compartilhar do celular e escolha a impressora, ou mande o PDF para o seu WhatsApp e imprima no computador.",
    passos: [
      { titulo: "Abra o pedido", texto: "Em Estoque, toque na aba Reposição, desça até Histórico de pedidos e toque no pedido. Ele se abre com os produtos.", imagem: "/tutoriais/imprimir-pedido-1.webp" },
      { titulo: "Peça a impressão", texto: "Toque no botão embaixo dos produtos. Aparecem duas opções.", botao: "Imprimir pedido", imagem: "/tutoriais/imprimir-pedido-2.webp" },
      { titulo: "Escolha a versão", texto: "Só quantidades: sem valores, para quem recebe conferir. Com valores: preços e total, para o seu controle.", botao: "Só quantidades", imagem: "/tutoriais/imprimir-pedido-3.webp" },
      { titulo: "Imprima", texto: "O pedido é salvo num arquivo PDF; isso ainda não imprime. Abra o arquivo (se não achar, procure em Arquivos ou Downloads do celular), toque em Imprimir ou em Compartilhar, escolha a impressora e confirme." },
    ],
    whatsapp: "Quer o pedido à fábrica no papel? Este guia mostra como imprimir, com ou sem valores.",
  },
  {
    slug: "repetir-pedido",
    publico: PUBLICO.franqueado,
    titulo: "Repetir o último pedido",
    resumo: "Pedir igual ao último pedido, ajustando só o que mudou.",
    tempo: "3 minutos",
    icone: "replay",
    area: "Estoque e pedido à fábrica",
    rota: { url: "/Gestao?tab=reposicao", rotulo: "Abrir Reposição" },
    sinonimos: ["repetir pedido", "mesmo pedido", "pedido igual", "último pedido"],
    dica: "Quer quantidades calculadas pelas suas vendas? Use Montar pedido com a sugestão. O Repetir copia as quantidades do último pedido que não foi cancelado, com os preços de hoje.",
    erroComum: "Repetir um pedido grande num mês fraco e ficar com o freezer cheio. Olhe o Estoque antes.",
    passos: [
      { titulo: "Abra a reposição", texto: "Toque em Estoque: no celular, na barra de baixo; no computador, no menu à esquerda. Depois, toque na aba Reposição.", botao: "Reposição", imagem: "/tutoriais/repetir-pedido-1.webp" },
      { titulo: "Repita", texto: "Toque em Repetir último pedido, no mesmo quadro, depois de Montar do meu jeito. Ele copia as quantidades do último pedido (cancelado não conta), sem ajustar às vendas recentes. Produto oculto fica de fora.", botao: "Repetir último pedido", imagem: "/tutoriais/repetir-pedido-2.webp" },
      { titulo: "Ajuste", texto: "Confira o que você tem e mude as quantidades com − e +.", imagem: "/tutoriais/repetir-pedido-3.webp" },
      { titulo: "Revise e envie", texto: "Toque em Conferir pedido, confira o frete e o total e toque em Confirmar e enviar. Aparece \"Pedido enviado com sucesso!\".", botao: "Confirmar e enviar", imagem: "/tutoriais/repetir-pedido-4.webp" },
    ],
    whatsapp: "Quer pedir igual ao último pedido? Este guia mostra como repetir e ajustar.",
  },
  // ------------------------------------------------------------------ Dinheiro
  {
    slug: "resultado",
    publico: PUBLICO.franqueado,
    titulo: "Ver quanto sobrou no mês",
    resumo: "O Sobrou do mês, a conta de quanto entrou e quanto saiu, o dinheiro que você colocou ou tirou e o relatório em PDF.",
    tempo: "3 a 5 minutos",
    icone: "bar_chart",
    area: "Dinheiro",
    rota: { url: "/Gestao?tab=resultado", rotulo: "Abrir Resultado" },
    sinonimos: ["lucro do mês", "quanto sobrou", "financeiro", "gastos", "resultado do mês", "aporte", "retirada", "dinheiro do dono", "investimento", "coloquei dinheiro", "lucro", "dre"],
    dica: "Pedido à fábrica entregue, verba de marketing confirmada e mensalidade paga entram sozinhos nos gastos; só os gastos do dia a dia você lança.",
    erroComum: "O número parece alto demais porque faltam gastos lançados (sacolas, gás, aluguel). Lance os gastos que faltam para o valor ficar mais próximo da realidade.",
    passos: [
      { titulo: "Abra o resultado", texto: "No celular, toque em Mais e em Gestão; no computador, em Gestão no menu à esquerda. Abre o Resultado. Na Início, o atalho Resultado leva ao mesmo lugar.", botao: "Gestão", imagem: "/tutoriais/resultado-1.webp" },
      { titulo: "Escolha o mês", texto: "Use as setas ao lado do nome do mês. Tudo soma desde o início, e em Datas você escolhe o começo e o fim.", imagem: "/tutoriais/resultado-2.webp" },
      { titulo: "Leia o valor principal", texto: "É o que entrou com as vendas (valor menos desconto, mais frete), menos a taxa de cartão que a unidade pagou e os gastos do mês. Logo abaixo, as barras Entrou e Saiu e a frase \"De cada R$ 100 que entraram, sobraram R$ ...\". Se saiu mais do que entrou, aparece Faltou, em vermelho.", botao: "Sobrou em (mês)", campo: true, imagem: "/tutoriais/resultado-3.webp" },
      { titulo: "Confira a conta do mês", texto: "Role até A conta do mês: Entrou, menos Saiu, dá o Sobrou. Toque numa linha do Saiu para ver os gastos dela. Em Dinheiro do dono, toque em Colocar ou tirar para registrar dinheiro do seu bolso (ou que você tirou): não muda o Sobrou e mostra quanto ainda falta voltar. Em Quanto sobrou por mês, toque numa barra para abrir aquele mês.", botao: "A conta do mês", campo: true, imagem: "/tutoriais/resultado-4.webp" },
      { titulo: "Baixe o que precisar", texto: "No celular, toque no botão de baixar, ao lado das datas; no computador, em Baixar. Tem o relatório do mês em PDF, a planilha com vendas e gastos e as listas em PDF.", botao: "Baixar", imagem: "/tutoriais/resultado-5.webp" },
    ],
    nota: "O cálculo conta todas as vendas lançadas no mês, recebidas ou não, e só desconta os gastos já lançados. Não é o saldo da sua conta no banco.",
    whatsapp: "Quer saber quanto sobrou no mês? Veja como escolher o mês, conferir os gastos e baixar o relatório.",
  },
  {
    slug: "lancar-gasto",
    publico: PUBLICO.franqueado,
    titulo: "Lançar um gasto",
    resumo: "Sacolas, gás, entregador, aluguel: como lançar para o Sobrou do mês ficar certo.",
    tempo: "1 a 2 minutos",
    icone: "request_quote",
    area: "Dinheiro",
    rota: { url: "/Gestao?tab=resultado", rotulo: "Abrir Resultado" },
    sinonimos: ["despesa", "lançar despesa", "registrar gasto", "conta paga", "apagar gasto"],
    dica: "Lance no dia em que pagou. Comprou produto para revender sem ser no pedido à fábrica? No alto da janela, toque em Lance a compra: ele entra no estoque e vira gasto junto.",
    erroComum: "Lançar à mão o pedido à fábrica, a verba do anúncio ou a mensalidade. Esses entram sozinhos; lançar de novo conta em dobro. Para apagar o repetido, toque nele em Gastos do mês e em Excluir.",
    passos: [
      { titulo: "Abra o resultado", texto: "No celular, toque em Mais e em Gestão; no computador, em Gestão no menu à esquerda. Abre o Resultado.", botao: "Gestão", imagem: "/tutoriais/lancar-gasto-1.webp" },
      { titulo: "Comece o gasto", texto: "Toque em Registrar gasto, no alto da tela.", botao: "Registrar gasto", imagem: "/tutoriais/lancar-gasto-2.webp" },
      { titulo: "Diga o que foi e quanto", texto: "Em O que foi?, escreva, por exemplo, conta de luz, e ponha o Valor (R$). Em Você costuma lançar, um toque já traz o nome e a categoria: falta só o valor.", botao: "O que foi?", campo: true, imagem: "/tutoriais/lancar-gasto-3.webp" },
      { titulo: "Confira a categoria e a data", texto: "A categoria muda sozinha pelo nome do gasto; se não for a certa, toque nela e escolha outra. A data vem com o dia de hoje.", botao: "Categoria", imagem: "/tutoriais/lancar-gasto-4.webp" },
      { titulo: "Salve", texto: "Aparece \"Gasto registrado!\", ele entra em Gastos do mês e o Sobrou diminui. Tem mais contas? Toque em Salvar e lançar outro: a janela continua aberta para a próxima.", botao: "Salvar", imagem: "/tutoriais/lancar-gasto-5.webp" },
    ],
    whatsapp: "Pagou algo da unidade? Este guia mostra como lançar o gasto para o Sobrou do mês ficar certo.",
  },
  {
    slug: "relatorio-mes",
    publico: PUBLICO.franqueado,
    titulo: "Baixar o relatório do mês",
    resumo: "Um PDF de 1 página com o que entrou, saiu e sobrou, o que ainda falta receber, como pagaram, 3 meses lado a lado e os mais vendidos.",
    tempo: "1 minuto",
    icone: "picture_as_pdf",
    area: "Dinheiro",
    rota: { url: "/Gestao?tab=resultado", rotulo: "Abrir Resultado" },
    sinonimos: ["relatório", "pdf do mês", "resumo do mês", "imprimir resultado"],
    dica: "Para mandar a alguém, abra o PDF e use o compartilhar do celular.",
    erroComum: "O relatório sai com o mês errado. Escolha o mês antes de tocar no botão. Se o PDF avisar que o anúncio não carregou, o resto está certo; tente de novo mais tarde.",
    passos: [
      { titulo: "Abra o resultado", texto: "No celular, toque em Mais e em Gestão; no computador, em Gestão no menu à esquerda. Abre o Resultado.", botao: "Gestão", imagem: "/tutoriais/relatorio-mes-1.webp" },
      { titulo: "Escolha o mês", texto: "Use as setas ao lado do nome do mês.", imagem: "/tutoriais/relatorio-mes-2.webp" },
      { titulo: "Baixe", texto: "No celular, toque no botão de baixar, ao lado das datas; no computador, em Baixar. Escolha Relatório do mês (PDF). Aparece \"Relatório baixado!\".", botao: "Relatório do mês (PDF)", imagem: "/tutoriais/relatorio-mes-3.webp" },
      { titulo: "Abra o PDF", texto: "Pelo aviso de download. No topo, Entrou, Saiu e Sobrou do mês. Em seguida, de onde veio o dinheiro (com o que ainda falta receber), como pagaram e quanto veio do robô. Depois, 3 meses lado a lado, os mais vendidos e, quando há dados, o anúncio.", imagem: "/tutoriais/relatorio-mes-4.webp" },
    ],
    whatsapp: "Quer o resumo do mês numa folha? Este guia mostra como baixar o relatório em PDF.",
  },
  {
    slug: "vendas-por-produto",
    publico: PUBLICO.franqueado,
    titulo: "Ver as vendas por produto",
    resumo: "Quanto você vendeu de cada produto no mês ou entre duas datas, em unidades e em reais, com planilha para baixar.",
    tempo: "2 minutos",
    icone: "bar_chart",
    area: "Dinheiro",
    rota: { url: "/Gestao?tab=resultado", rotulo: "Abrir Resultado" },
    sinonimos: ["vendas por produto", "o que mais vende", "mais vendidos", "planilha de produtos", "quantidade por produto"],
    dica: "A lista abre no mês escolhido. Quer outras datas? Mude De e Até e toque em Ver período: a lista e a planilha passam a ser desse período.",
    erroComum: "Não aparece Ver todos os produtos? Confira o mês. Se há vendas, carregue a tela de novo. O Valor pode ser diferente do Entrou do Resultado, porque aqui não entram frete nem desconto.",
    passos: [
      { titulo: "Abra o Resultado", texto: "No celular, toque em Mais e em Gestão; no computador, toque em Gestão no menu à esquerda. Abre o Resultado.", botao: "Gestão", imagem: "/tutoriais/vendas-por-produto-1.webp" },
      { titulo: "Escolha o mês", texto: "Use as setas ao lado do nome do mês.", imagem: "/tutoriais/vendas-por-produto-2.webp" },
      { titulo: "Abra a lista completa", texto: "Role até Mais vendidos, que mostra os 5 que mais saíram, em unidades. No fim do quadro, toque em Ver todos os produtos. O número entre parênteses é quantos produtos diferentes você vendeu no mês.", botao: "Ver todos os produtos", imagem: "/tutoriais/vendas-por-produto-3.webp" },
      { titulo: "Leia a tabela", texto: "A janela Vendas por produto já está aberta. Qtd mostra quantas unidades você vendeu no mês escolhido. Valor mostra o total vendido do produto, sem frete e sem tirar descontos. % mostra a parte do produto nesse total: 20% são R$ 20 de cada R$ 100. Deslize para cima para ver o resto da lista.", imagem: "/tutoriais/vendas-por-produto-4.webp" },
      { titulo: "Baixe a planilha", texto: "Toque em Excel para a planilha, ou em PDF para consultar ou imprimir. O arquivo baixa com uma linha por produto e uma linha TOTAL no fim. Aparece \"Planilha baixada!\" (ou \"PDF baixado!\").", botao: "Excel", imagem: "/tutoriais/vendas-por-produto-5.webp" },
    ],
    whatsapp: "Quer saber quanto vendeu de cada produto no mês? Este guia mostra a lista e como baixar a planilha.",
  },
  {
    slug: "pagamentos",
    aliases: ["mensalidade", "pagar-equipe-digital"],
    publico: PUBLICO.franqueado,
    titulo: "Pagar a mensalidade",
    resumo: "A mensalidade da Equipe Digital Maxi: Pix, boleto e o que acontece se atrasar.",
    tempo: "Cerca de 3 minutos",
    icone: "payments",
    area: "Dinheiro",
    rota: { url: "/Pagamentos", rotulo: "Abrir Pagamentos" },
    sinonimos: ["mensalidade", "equipe digital", "boleto", "pix da mensalidade", "app bloqueado", "pagamento atrasado"],
    dica: "Pague pelo Pix: a liberação é automática em poucos minutos. O boleto leva o tempo do banco.",
    erroComum: "Pagar e continuar vendo a cobrança em aberto. Não pague de novo. Toque em \"Já paguei, verificar agora\": o app confere na hora. Se seguir aberta, fale com a Maxi com o comprovante.",
    passos: [
      { titulo: "Abra os pagamentos", texto: "Toque em Mais e em Pagamentos. Se o seu menu não tem Mais, o quadro da mensalidade fica na tela Início.", botao: "Pagamentos", imagem: "/tutoriais/pagamentos-1.webp" },
      { titulo: "Veja como está", texto: "O quadro Equipe Digital Maxi mostra o valor, o vencimento e a situação da mensalidade: Em dia, Em aberto ou Vencida.", imagem: "/tutoriais/pagamentos-2.webp" },
      { titulo: "Pague pelo Pix", texto: "O código é copiado na hora. Cole no app do seu banco, em Pix Copia e Cola.", botao: "Copiar código Pix", imagem: "/tutoriais/pagamentos-3.webp" },
      { titulo: "Ou pelo QR Code ou boleto", texto: "Abre a cobrança com o QR Code, para ler com o celular do banco, e com o botão Abrir boleto.", botao: "Boleto e QR Code", imagem: "/tutoriais/pagamentos-4.webp" },
      { titulo: "Não apareceu o código Pix?", texto: "Toque em Ver como pagar e em Atualizar cobrança para gerar de novo. Se ainda não aparecer, use o boleto ou fale com a Maxi.", botao: "Atualizar cobrança", imagem: "/tutoriais/pagamentos-5.webp" },
      { titulo: "Confirme", texto: "No Pix, o app confirma sozinho em poucos minutos. Para conferir na hora, toque aqui.", botao: "Já paguei, verificar agora", imagem: "/tutoriais/pagamentos-6.webp" },
    ],
    nota: "Se atrasar: no 1º e no 2º dia depois do vencimento aparece uma faixa vermelha, mas o app segue normal. A partir do 3º dia o app mostra só a tela de pagamento; ainda dá para pagar, trocar de unidade e lançar venda. A verba do anúncio é à parte (sem fundo de marketing): o mínimo da sua unidade aparece no quadro Verba do anúncio, e o Pix é no CNPJ 00.494.317/0001-21. O que o anúncio e o robô trouxeram no mês fica em Marketing, no quadro Resumo do mês.",
    whatsapp: "Este guia mostra onde pagar a mensalidade da Equipe Digital Maxi, por Pix ou boleto, e o que acontece se atrasar.",
  },
  {
    slug: "verba-marketing",
    publico: PUBLICO.franqueado,
    titulo: "Registrar a verba do anúncio",
    resumo: "Fazer o Pix da verba dos anúncios, registrar o valor e anexar o comprovante.",
    tempo: "Cerca de 5 minutos",
    icone: "campaign",
    area: "Dinheiro",
    rota: { url: "/Marketing?ir=verba", rotulo: "Abrir a verba do anúncio" },
    sinonimos: ["verba do anúncio", "investimento em marketing", "pix do anúncio", "pagar anúncio", "corrigir verba", "verba recusada", "mais verba", "em conferência"],
    dica: "Sem o comprovante agora? Toque em \"Registrar sem comprovante\" e anexe depois, em \"Anexar comprovante\".",
    erroComum: "Achar que registrar no app já faz o Pix. Não faz: o Pix é no seu banco, o registro só avisa a Maxi para conferir.",
    passos: [
      { titulo: "Abra Marketing", texto: "Toque em Mais e em Marketing e desça até o quadro Verba do anúncio. O mesmo quadro também fica em Pagamentos.", botao: "Verba do anúncio", imagem: "/tutoriais/verba-marketing-1.webp" },
      { titulo: "Confira o mês", texto: "O mês fica logo abaixo do título. Nos últimos 5 dias do mês, ele já abre no mês seguinte; troque se precisar.", imagem: "/tutoriais/verba-marketing-2.webp" },
      { titulo: "Faça o Pix", texto: "Toque na chave Pix (CNPJ 00.494.317/0001-21) para copiar e faça o Pix no app do seu banco. O mínimo da sua unidade aparece nesse quadro.", botao: "Copiar", imagem: "/tutoriais/verba-marketing-3.webp" },
      { titulo: "Informe o valor", texto: "Digite o valor do Pix. Mandou o mesmo do mês passado? Toque em Usar o valor de… e ele entra pronto.", botao: "Valor do Pix", campo: true, imagem: "/tutoriais/verba-marketing-4.webp" },
      { titulo: "Anexe o comprovante", texto: "Escolha o comprovante do Pix: foto da tela do banco ou PDF.", botao: "Anexar", imagem: "/tutoriais/verba-marketing-5.webp" },
      { titulo: "Registre", texto: "O registro fica Em conferência até a Maxi conferir. Errou o valor ou o comprovante? Enquanto estiver Em conferência ou Recusada, dá para corrigir ali mesmo. Confirmada quer dizer que o pagamento foi conferido; a campanha é colocada no ar pela Maxi depois. Quer pôr mais verba no mesmo mês? Faça outro Pix e toque em Mandar mais verba.", botao: "Registrar pagamento", imagem: "/tutoriais/verba-marketing-6.webp" },
    ],
    nota: "A verba é o dinheiro dos anúncios da sua unidade, à parte da mensalidade (sem fundo de marketing). Do valor pago, 14% ficam em impostos e taxas: de R$ 200, R$ 172 vão para o anúncio. Registrar no app não faz o Pix.",
    whatsapp: "Este guia mostra como fazer o Pix da verba do anúncio, registrar o valor e anexar o comprovante.",
  },
  // ------------------------------------------------------------------ Marketing
  {
    slug: "artes",
    publico: PUBLICO.franqueado,
    titulo: "Baixar as artes do mês",
    resumo: "Achar as artes e as legendas do mês e salvar no celular para postar.",
    tempo: "5 a 10 minutos",
    icone: "image",
    area: "Marketing",
    rota: { url: "/Marketing", rotulo: "Abrir Marketing" },
    sinonimos: ["postagem", "instagram", "facebook", "materiais do mês", "legenda", "pasta do drive", "outros meses", "arte"],
    dica: "Copie a legenda antes de abrir a pasta: assim o texto já fica no celular para colar depois.",
    erroComum: "Achar que o app posta sozinho nas redes. Não posta: a postagem é feita por você, no Instagram ou no Facebook da unidade.",
    drive: { href: DRIVE_POSTAGENS, rotulo: "Ver mais artes no Drive (acervo completo)" },
    passos: [
      { titulo: "Abra Marketing", texto: "Toque em Mais e em Marketing. O quadro Artes para postar é o primeiro.", botao: "Marketing", imagem: "/tutoriais/artes-1.webp" },
      { titulo: "Abra a pasta do mês", texto: "Abre a pasta do mês no Google Drive, com todas as artes.", botao: "Abrir a pasta", imagem: "/tutoriais/artes-2.webp" },
      { titulo: "Salve no celular", texto: "Na pasta, abra a arte, toque nos três pontinhos e escolha baixar. Ela vai para o celular. Depois volte ao app." },
      { titulo: "Copie a legenda", texto: "Se a arte tem legenda no app, toque nela: o texto fica copiado, pronto para colar na postagem.", botao: "Copiar legenda", imagem: "/tutoriais/artes-3.webp" },
      { titulo: "Quer as de outro mês?", texto: "No fim do quadro, abra os outros meses. As que valem o ano todo, como as fichas de produto, ficam sempre à vista.", botao: "Artes dos outros meses", imagem: "/tutoriais/artes-4.webp" },
    ],
    nota: "O app não posta sozinho nas redes: a postagem é feita por você, no Instagram ou no Facebook da unidade.",
    whatsapp: "As artes do mês ficam em Marketing. Veja como achar, salvar no celular e aproveitar a legenda.",
  },
  {
    slug: "agendar-postagens",
    publico: PUBLICO.franqueado,
    titulo: "Agendar postagens no Meta Business Suite",
    resumo: "Deixar as postagens do mês programadas de uma vez, no Instagram e no Facebook da unidade.",
    tempo: "20 a 30 minutos para o mês todo",
    icone: "event",
    area: "Marketing",
    rota: { url: "/Marketing", rotulo: "Abrir Marketing" },
    sinonimos: ["agendar post", "planejador", "planner", "programar postagem", "meta business"],
    dica: "Poste em dias e horários variados, de 3 a 4 vezes por semana.",
    erroComum: "O Instagram não aparece para marcar: ele não está ligado à página da unidade. A Maxi faz essa ligação; fale com a equipe.",
    drive: { href: DRIVE_META_BUSINESS, rotulo: "Vídeos do Meta Business Suite (Drive)" },
    passos: [
      { titulo: "Tenha as artes prontas", texto: "Baixe as artes e copie as legendas em Marketing (guia \"Baixar as artes do mês\")." },
      { titulo: "Abra o Meta Business Suite", texto: "É o app do Meta, fora do app da Maxi (no computador, business.facebook.com). Entre na página da unidade." },
      { titulo: "Abra o Planejador", texto: "Em alguns aparelhos ele aparece como \"Planner\". Abre o calendário do mês." },
      { titulo: "Crie a publicação", texto: "Comece uma publicação nova e marque o Facebook e o Instagram da unidade." },
      { titulo: "Coloque foto e legenda", texto: "Adicione a arte e cole a legenda." },
      { titulo: "Agende", texto: "Em vez de publicar agora, escolha a opção de agendar e marque a data e a hora." },
      { titulo: "Confira", texto: "Confirme. A postagem aparece no calendário do Planejador." },
    ],
    nota: "Os nomes das telas do Meta mudam de vez em quando. Se algum nome estiver diferente, procure a opção parecida ou veja os vídeos no Drive.",
    whatsapp: "Quer deixar as postagens do mês agendadas? Este guia mostra o caminho no Meta Business Suite.",
  },
  {
    slug: "como-funciona-anuncio",
    publico: PUBLICO.franqueado,
    titulo: "Entender como funciona o anúncio no Meta",
    resumo: "O que acontece com a sua verba, por que o custo muda e o que faz o anúncio vender mais.",
    tempo: "3 minutos",
    icone: "campaign",
    area: "Marketing",
    rota: { url: "/Marketing", rotulo: "Abrir Marketing" },
    sinonimos: ["anúncio", "meta", "facebook", "instagram", "lance", "custo do anúncio", "campanha", "resumo do mês", "mês passado", "resultado do anúncio", "pdf do anúncio"],
    dica: "Verba maior alcança mais gente, mas quem fecha a venda é o atendimento: responda rápido e lance toda venda com o telefone do cliente. Venda que ficou A receber: toque em Recebi quando o dinheiro entrar.",
    erroComum: "Achar que o valor todo vira anúncio: 14% ficam em impostos e taxas (de R$ 200, R$ 172 vão para o anúncio). E comparar um mês com o outro sem lembrar que o preço do leilão muda.",
    passos: [
      { titulo: "A verba vira anúncio na sua cidade", texto: "A Equipe Digital Maxi monta a campanha da sua unidade no Facebook e no Instagram (é o Meta), mostrando para quem mora perto de você. Quem toca no anúncio cai no WhatsApp da unidade, e o robô atende." },
      { titulo: "O Meta faz um leilão", texto: "Cada vez que alguém abre o Facebook ou o Instagram, várias empresas disputam aquele espaço. O Meta escolhe quem aparece pelo lance (quanto a empresa topa pagar) e por quanto o anúncio agrada às pessoas. A Maxi cuida do lance e da arte; você cuida da verba e do atendimento." },
      { titulo: "Por que às vezes fica mais caro", texto: "Quando muita gente anuncia ao mesmo tempo (eleição, datas comemorativas, fim de ano), o leilão fica disputado e a mesma verba chega a menos pessoas. Anúncio mostrado muitas vezes para as mesmas pessoas também cansa e rende menos: aí a Maxi troca a arte." },
      { titulo: "O anúncio aprende com as suas vendas", texto: "Quando a venda está recebida e tem o telefone do cliente, o app avisa o Meta que aquela pessoa comprou. Com isso, o Meta procura gente parecida com quem compra. Venda sem telefone não ensina nada ao anúncio." },
      { titulo: "O que mais ajuda a vender", texto: "Responder rápido (o robô faz isso), ter no estoque o produto que o anúncio mostra, deixar preço e cardápio certos no Meu robô e manter a verba todo mês: campanha parada perde parte do que aprendeu." },
      { titulo: "Veja o que o anúncio trouxe", texto: "Em Mais › Marketing, logo abaixo da verba, o quadro Resumo do mês mostra a verba, as vendas e os clientes novos que vieram do anúncio e quantas pessoas o robô atendeu. Ele abre no mês que já fechou; as setas trocam o mês. Para ter numa folha ou mostrar a alguém, toque em Baixar em PDF.", botao: "Baixar em PDF", imagem: "/tutoriais/como-funciona-anuncio-6.webp" },
    ],
    nota: "Para pagar a verba, veja o guia Registrar a verba do anúncio.",
    whatsapp: "Este guia explica, de forma simples, como funciona o anúncio da sua unidade no Facebook e no Instagram.",
  },
  {
    slug: "cardapio-digital",
    publico: PUBLICO.franqueado,
    titulo: "Usar o Cardápio digital",
    resumo: "Ligar o cardápio, pôr o link na bio e no Google, pausar a entrega, ver o resultado e cuidar dos produtos, da promoção (inclusive kit com sabor à escolha) e do cupom.",
    tempo: "10 minutos",
    icone: "restaurant_menu",
    area: "Marketing",
    rota: { url: "/CardapioDigital", rotulo: "Abrir Cardápio digital" },
    sinonimos: ["cardápio digital", "link do cardápio", "pedido pelo link", "cardápio online", "link na bio", "qr code", "ligar o cardápio", "pausar entrega", "produto em falta", "esconder produto", "foto do produto", "kit", "kit de natal", "item à escolha", "bolsa térmica", "promoção", "produto não aparece no cardápio", "cupom de desconto", "cupom"],
    dica: "Divulgue o link onde o cliente já procura você: bio do Instagram, perfil do Google e status do WhatsApp. O robô já manda o link para quem conversa com ele.",
    erroComum: "Mandar o link de uma vez para toda a sua lista de clientes ou colar em grupo de bairro. Isso pode fazer o WhatsApp bloquear o seu número. Use a bio, o perfil do Google, o status e deixe o robô enviar a quem pedir.",
    drive: { href: DRIVE_CARDAPIO_ARTES, rotulo: "Artes do cardápio digital para postar (Drive)" },
    passos: [
      { titulo: "Entenda para que serve", texto: "O Cardápio digital é uma página com as massas artesanais embaladas e congeladas da sua unidade. O cliente escolhe os produtos, informa o CEP para o frete, escolhe o dia e o horário, e o pedido chega pronto no seu WhatsApp, para você confirmar. Preço e estoque vêm do seu Estoque. Não é o mesmo que a imagem do cardápio que o robô manda, que você troca no Meu robô.", imagem: "/tutoriais/cardapio-digital-1.webp" },
      { titulo: "Veja o que falta e ligue", texto: "Toque em Mais e em Cardápio digital. Na primeira vez, a página mostra o que falta para ligar. A linha vermelha trava: sem arrumar, o cardápio não liga. As outras são recomendações. Toque na linha para arrumar e volte: a lista se atualiza sozinha. Com tudo certo, toque em Ligar o cardápio. O link da sua unidade é criado na hora.", botao: "Ligar o cardápio", imagem: "/tutoriais/cardapio-digital-2.webp" },
      { titulo: "Copie o link e ponha na bio e no Google", texto: "Com o cardápio no ar, toque em Copiar link. Cole o link na bio do Instagram e no perfil da unidade no Google. Depois de colar na bio, toque em Já coloquei, logo acima de Copiar link. Toque em Ver cardápio para ver como o cliente vê. Para imprimir, toque em Baixar QR, ou gere o cardápio no Meu robô (guia Gerar o cardápio): ele já sai com o QR do seu cardápio digital. A chave no quadro Cardápio no ar liga e desliga quando você quiser.", botao: "Copiar link", imagem: "/tutoriais/cardapio-digital-3.webp" },
      { titulo: "Confira o quadro Antes de divulgar", texto: "Esse quadro só aparece quando algo atrapalha a venda. O principal é produto em falta: o cardápio mostra \"Em falta\" e o cliente não consegue pedir. Toque na linha do produto em falta para acertar o Estoque. Sem pendência, o quadro some e aparece \"Tudo em dia\": pode divulgar.", imagem: "/tutoriais/cardapio-digital-4.webp" },
      { titulo: "Pause a entrega do dia", texto: "Precisa sair e não dá para entregar? Abra o quadro Entrega de hoje e, em \"Precisa sair? Pause por\", toque em 1 hora, 2 horas, 3 horas ou Hoje. A entrega volta sozinha; o cliente ainda pode retirar ou escolher outro dia. Para voltar antes, toque em Voltar a entregar agora, no alto. A pausa vale também para o robô. O prazo e o horário-limite da entrega ficam no Meu robô.", botao: "Entrega de hoje", imagem: "/tutoriais/cardapio-digital-5.webp" },
      { titulo: "Veja o resultado", texto: "No quadro Resultado, escolha 7 dias ou 30 dias. Você vê as visitas (e quantas vieram do Instagram), os pedidos que chegaram no seu WhatsApp e as vendas lançadas em até 3 dias depois. Embaixo ficam os produtos mais escolhidos.", botao: "30 dias", imagem: "/tutoriais/cardapio-digital-6.webp" },
      { titulo: "Esconda um produto", texto: "Abra o quadro \"produtos no cardápio\". Cada linha tem a chave Mostrar: desligue para tirar o produto do cardápio e ligue para ele voltar. Os filtros Em falta, Todos e Escondidos ajudam a achar. Produto sem preço de venda não aparece, e o que está em falta há mais de 30 dias some sozinho. As fotos das massas e dos molhos vêm prontas da rede; produto próprio aparece sem foto.", botao: "Mostrar", imagem: "/tutoriais/cardapio-digital-7.webp" },
      { titulo: "Crie uma promoção", texto: "No quadro Promoções, escolha o tipo (se já houver uma, toque em Nova): Kit com preço fechado, Leve N e ganhe %, Compre N, ganhe 1 brinde ou Escrever do meu jeito. Kit, Leve N e brinde podem ser até 3 ao mesmo tempo; o texto do seu jeito é um só. Vale só no Pix? Marque Só no Pix. Confira O cliente vê e O robô diz e toque em Salvar promoção: vale para o cardápio e para o robô. Para parar, toque em Encerrar e em Encerrar promoção. Quer um código de desconto? Abra Cupom de desconto e toque em Ligar cupom.", botao: "Salvar promoção", imagem: "/tutoriais/cardapio-digital-8.webp" },
      { titulo: "Monte um kit com item à escolha", texto: "No Kit com preço fechado, o cliente pode escolher o sabor de uma das massas. Exemplo, o Kit de Natal: 1 nhoque 1 kg + 1 massa recheada 700g à escolha + 2 molhos + 1 queijo + 1 bolsa térmica. Em O que vem no kit, toque em Produto para cada item que já vem fechado (nhoque, molhos, queijo, bolsa). Depois toque em Item à escolha: escreva o Nome do item (ex.: Massa recheada 700g), marque os produtos que o cliente pode escolher (no mínimo 2) e diga quantas vêm no kit. No cardápio, o cliente escolhe o sabor no próprio kit, e o robô lista os sabores que você tem. A linha Separado sai soma os produtos e conta o item à escolha pelo sabor mais caro. O Preço do kit precisa ficar abaixo dessa soma, com no máximo 35% de desconto. Item que não é massa (bolsa térmica, embalagem, vinho, cesta) entra no kit depois de cadastrado no Estoque, com preço de venda e quantidade (guia Cadastrar produto próprio). Quando ele acabar, o kit sai do cardápio sozinho. Cliente pediu o kit direto com você, fora do cardápio? Lance em Nova venda, no botão Kit da promoção (guia Lançar uma venda).", botao: "Item à escolha" },
      { titulo: "Divulgue com as artes prontas", texto: "As artes ficam no app, em Mais › Marketing (Cardápio digital: artes para postar), e no Drive dos franqueados, em 3. Marketing › Postagens redes sociais. Tem artes para o stories, para o status do WhatsApp e para o post no feed, a legenda pronta e a capa do destaque Cardápio do Instagram. O link não vai na arte: no stories, use o adesivo de Link com o seu link em cima do espaço tracejado; no status, cole o link na legenda; no post, ponha o link na bio. As duas primeiras imagens da pasta mostram o passo a passo.", imagem: "/tutoriais/cardapio-digital-10.webp" },
    ],
    nota: "Dias, horários, folga, prazo, frete, entrega, retirada e formas de pagamento ficam no Meu robô e valem para o robô e para o cardápio. Para desligar o cardápio inteiro, use a chave no quadro Cardápio no ar: o robô também para de mandar o link.",
    whatsapp: "O Cardápio digital da sua unidade: o cliente monta o pedido pelo link e ele chega pronto no seu WhatsApp. Veja como ligar, divulgar e acompanhar.",
  },
  // ------------------------------------------------------------------ Meu robô
  {
    slug: "robo-horarios",
    publico: PUBLICO.franqueado,
    titulo: "Ajustar os dias e horários de entrega",
    resumo: "Mudar os dias e o horário de entrega que o robô fala para o cliente.",
    tempo: "5 minutos",
    icone: "schedule",
    area: "Meu robô",
    rota: { url: "/FranchiseSettings?etapa=2&bloco=entrega", rotulo: "Abrir a entrega" },
    sinonimos: ["horário", "dias de entrega", "pedidos até", "horário de corte", "fechar um dia", "mudar horário", "férias", "feriado", "recesso", "viajar"],
    dica: "Um dia tem horário diferente? Toque em \"Um dia com horário ou preço diferente\" e escolha o dia. Depois do horário de Pedidos até, o robô continua atendendo e combina para o próximo horário.",
    erroComum: "Apagar o horário para fechar um dia. Desmarque o dia, ou toque em Tirar no quadro daquele dia. Horário em branco não salva.",
    passos: [
      { titulo: "Abra o Meu robô", texto: "Toque em Mais e em Meu robô.", botao: "Meu robô", imagem: "/tutoriais/robo-horarios-1.webp" },
      { titulo: "Abra a entrega", texto: "No alto, toque em Entrega. Depois toque no bloco Entrega, que mostra os dias e a taxa de hoje.", botao: "Entrega", imagem: "/tutoriais/robo-horarios-2.webp" },
      { titulo: "Marque os dias e o horário", texto: "Toque nos dias (Seg, Ter, Qua…) e acerte o Horário de entrega, das tantas às tantas.", imagem: "/tutoriais/robo-horarios-3.webp" },
      { titulo: "Horário limite (se quiser)", texto: "Até que horas o pedido ainda sai no mesmo dia.", botao: "Pedidos até", campo: true, imagem: "/tutoriais/robo-horarios-4.webp" },
      { titulo: "Salve", texto: "Quando algo muda, o botão Salvar aparece embaixo. Toque nele e espere \"Salvo!\".", botao: "Salvar", imagem: "/tutoriais/robo-horarios-5.webp" },
    ],
    nota: "Feriado, folga ou férias? Use o bloco Horário especial, na mesma aba: De e Até valem para vários dias seguidos. A caixa \"O vendedor vai dizer\" mostra como o robô vai falar os horários.",
    whatsapp: "Mudou o dia ou o horário de entrega? Este guia mostra como ajustar no Meu robô.",
  },
  {
    slug: "robo-entrega",
    publico: PUBLICO.franqueado,
    titulo: "Ajustar entrega, frete e retirada",
    resumo: "Frete, pedido mínimo, distância de entrega e retirada no Meu robô.",
    tempo: "5 a 10 minutos",
    icone: "delivery_dining",
    area: "Meu robô",
    rota: { url: "/FranchiseSettings?etapa=2&bloco=entrega", rotulo: "Abrir a entrega" },
    sinonimos: ["frete", "taxa de entrega", "pedido mínimo", "retirada", "distância"],
    dica: "O robô calcula a distância até o endereço do cliente antes de falar o frete. Por isso o endereço da unidade, na aba Unidade, precisa estar certo.",
    erroComum: "Tocar em outro tipo de taxa só para olhar e salvar sem querer. Mudou sem querer? Toque em Descartar, ao lado de Salvar.",
    passos: [
      { titulo: "Abra a entrega", texto: "Toque em Mais, em Meu robô e, no alto, em Entrega. Depois toque no bloco Entrega.", botao: "Entrega", imagem: "/tutoriais/robo-entrega-1.webp" },
      { titulo: "Escolha o tipo de taxa", texto: "Em Taxa: Valor único, Por distância ou Grátis.", botao: "Por distância", imagem: "/tutoriais/robo-entrega-2.webp" },
      { titulo: "Preencha os valores", texto: "Em Por distância, cada faixa de km tem um preço. Para mais uma, toque em \"Adicionar faixa de km\".", imagem: "/tutoriais/robo-entrega-3.webp" },
      { titulo: "Raio e pedido mínimo", texto: "O raio máximo é até onde você entrega. Pedido mínimo em branco quer dizer sem mínimo.", botao: "Pedido mínimo (R$)", campo: true, imagem: "/tutoriais/robo-entrega-4.webp" },
      { titulo: "Retirada", texto: "Abra o bloco Retirada, ligue a chave e confira o endereço e o horário.", botao: "Aceitamos retirada", imagem: "/tutoriais/robo-entrega-5.webp" },
      { titulo: "Teste e salve", texto: "Abra o Teste rápido e veja quanto o robô cobra. Está certo? Toque em Salvar, embaixo, e espere \"Salvo!\".", botao: "Salvar", imagem: "/tutoriais/robo-entrega-6.webp" },
    ],
    nota: "Frete grátis ou valor diferente num bairro ou condomínio? Se o bloco Entrega mostra o quadro Bairros com preço próprio, cadastre ali o nome e o valor (R$ 0 é grátis) e confira no Teste rápido. Outro preço num dia (ex.: R$ 12 no domingo)? Toque em Um dia com horário ou preço diferente, escolha o dia e mude o preço do bairro ali. Se não mostra, fale com o suporte para ligar o frete calculado. Não escreva frete na promoção: ali o robô não confere a taxa.",
    whatsapp: "Quer mudar o frete, o pedido mínimo ou a retirada? Este guia mostra onde ajustar no Meu robô.",
  },
  {
    slug: "robo-pagamento",
    publico: PUBLICO.franqueado,
    titulo: "Escolher as formas de pagamento",
    resumo: "O que o robô oferece na entrega e na retirada: Pix, cartão, dinheiro, vale-refeição.",
    tempo: "3 minutos",
    icone: "credit_card",
    area: "Meu robô",
    rota: { url: "/FranchiseSettings?etapa=3", rotulo: "Abrir o pagamento" },
    sinonimos: ["formas de pagamento", "aceita cartão", "chave pix", "vale-refeição", "dinheiro na entrega", "link de pagamento", "pix na entrega"],
    dica: "Nos pedidos para hoje, Pix e link de pagamento são pagos ANTES da entrega: o robô pede o comprovante e só fecha o pedido depois de receber. Para mudar isso, abra o bloco Quando o cliente paga.",
    erroComum: "Marcar dinheiro só em Retirada e estranhar que o robô recusa dinheiro na entrega. Marque nas duas colunas se aceita nas duas.",
    passos: [
      { titulo: "Abra o pagamento", texto: "Toque em Mais, em Meu robô e, no alto, em Pagamento.", botao: "Pagamento", imagem: "/tutoriais/robo-pagamento-1.webp" },
      { titulo: "Na entrega", texto: "Na coluna Entrega, marque o que você aceita na entrega.", botao: "Entrega", campo: true, imagem: "/tutoriais/robo-pagamento-2.webp" },
      { titulo: "Na retirada", texto: "Na coluna Retirada, marque o que você aceita na retirada.", botao: "Retirada", campo: true, imagem: "/tutoriais/robo-pagamento-3.webp" },
      { titulo: "Confira o Pix", texto: "Abra o bloco Chave Pix e confira a chave e o Nome do titular. O titular tem de ser o dono da conta que recebe o Pix.", botao: "Chave Pix", imagem: "/tutoriais/robo-pagamento-4.webp" },
      { titulo: "Salve", texto: "Quando algo muda, o botão Salvar aparece embaixo. Toque nele e espere \"Salvo!\".", botao: "Salvar", imagem: "/tutoriais/robo-pagamento-5.webp" },
    ],
    nota: "Trocou de chave Pix? Mude no bloco Chave Pix e salve. Só fale com a Maxi se a tela não deixar salvar.",
    whatsapp: "Passou a aceitar outra forma de pagamento? Este guia mostra como avisar o robô.",
  },
  {
    slug: "robo-cardapio",
    publico: PUBLICO.franqueado,
    titulo: "Gerar o cardápio (robô e impresso)",
    resumo: "O app monta o cardápio com os seus produtos e preços: o robô manda aos clientes, e você baixa para mandar no WhatsApp ou imprimir.",
    tempo: "2 minutos",
    icone: "menu_book",
    area: "Meu robô",
    rota: { url: "/FranchiseSettings?etapa=4&bloco=cardapio", rotulo: "Abrir o cardápio do robô" },
    sinonimos: ["cardápio", "catálogo", "imagem do cardápio", "trocar cardápio", "gerar cardápio", "imprimir cardápio", "folheto", "qr code", "canva", "arte própria", "panfleto"],
    dica: "O cardápio sai com os preços do Estoque, o seu WhatsApp e um QR: com o Cardápio digital ligado, o QR abre o seu cardápio digital; sem ele, abre o seu WhatsApp. Mudou preço ou produto? Gere de novo.",
    erroComum: "Imprimir um print da tela ou a imagem que veio pelo WhatsApp: perde qualidade e o QR pode não ler. Para imprimir, use o botão PDF para imprimir.",
    passos: [
      { titulo: "Abra o cardápio do robô", texto: "Toque em Mais, em Meu robô e, no alto, em Vendedor. Abra o bloco \"Cardápio que o robô manda\".", botao: "Vendedor", imagem: "/tutoriais/robo-cardapio-2.webp" },
      { titulo: "Toque em Gerar cardápio", texto: "O app monta a arte com os seus produtos, os preços do Estoque, o seu WhatsApp e o QR. Confira na prévia. Produto escondido ou em falta há muito tempo fica de fora, e o app avisa qual.", botao: "Gerar cardápio", imagem: "/tutoriais/robo-cardapio-gerar.webp" },
      { titulo: "Use no robô", texto: "Toque em \"Usar no robô\". O robô passa a mandar esse cardápio na hora: não precisa salvar.", botao: "Usar no robô" },
      { titulo: "Baixe para o WhatsApp ou para imprimir", texto: "Na mesma tela: Baixar imagem é para mandar no WhatsApp e postar. PDF para imprimir sai em A4, com o QR nítido: é esse que vai para a impressora ou a gráfica." },
      { titulo: "Confira", texto: "O bloco mostra o cardápio novo. Toque na imagem para ver em tamanho cheio.", imagem: "/tutoriais/robo-cardapio-4.webp" },
      { titulo: "Já tem uma arte sua?", texto: "Toque em Enviar outra e escolha a imagem pronta, não um print. Lembre de trocar de novo quando mudar o preço.", botao: "Enviar outra", imagem: "/tutoriais/robo-cardapio-3.webp" },
    ],
    whatsapp: "O app monta o cardápio com os seus produtos e preços, para o robô e para imprimir. Veja como gerar.",
  },
  {
    slug: "reconectar-whatsapp",
    publico: PUBLICO.franqueado,
    titulo: "Reconectar o WhatsApp do robô",
    resumo: "O robô parou de responder porque o WhatsApp desconectou? Leia o QR Code de novo.",
    tempo: "3 a 5 minutos",
    icone: "qr_code_2",
    area: "Meu robô",
    rota: { url: "/FranchiseSettings", rotulo: "Abrir Meu robô" },
    sinonimos: ["robô não responde", "whatsapp desconectou", "qr code", "conectar robô", "desconectar robô"],
    dica: "A conexão cai quando o celular da unidade fica muito tempo sem internet ou sem bateria. Deixe-o carregando e no Wi-Fi.",
    erroComum: "Tentar ler o QR Code com o próprio celular que está mostrando o código. Precisa de duas telas: uma mostra, a outra lê.",
    drive: { href: DRIVE_VIDEOS_TREINAMENTO, rotulo: "Assistir vídeos de treinamento (Drive)" },
    passos: [
      { titulo: "Use duas telas", texto: "Abra o app no computador (ou em outro celular). O celular da unidade vai ler o código que aparece nessa tela." },
      { titulo: "Veja se está conectado", texto: "Toque em Mais e em Meu robô. No alto aparece WhatsApp conectado. Se caiu, aparece WhatsApp desconectado ou Falta ler o QR Code: toque em Conferir de novo para ter certeza.", botao: "Conferir de novo", imagem: "/tutoriais/reconectar-whatsapp-2.webp" },
      { titulo: "Gere o código", texto: "Toque no botão. A janela abre com o código, que vale uns 2 minutos. Venceu? Toque em Gerar outro.", botao: "Gerar QR Code", imagem: "/tutoriais/reconectar-whatsapp-3.webp" },
      { titulo: "Abra o WhatsApp da unidade", texto: "No celular da unidade: Menu, Aparelhos conectados, Conectar um aparelho.", botao: "Conectar um aparelho" },
      { titulo: "Leia o código", texto: "Aponte a câmera do celular da unidade para o QR Code da tela." },
      { titulo: "Espere conectar", texto: "A janela percebe sozinha e mostra \"WhatsApp conectado\". Toque em Pronto e mande uma mensagem de outro número para testar.", botao: "Pronto", imagem: "/tutoriais/reconectar-whatsapp-6.webp" },
    ],
    whatsapp: "O WhatsApp do robô desconectou? Siga este guia com o celular da unidade em mãos e teste a resposta no fim.",
  },
  {
    slug: "testar-robo",
    publico: PUBLICO.franqueado,
    titulo: "Conferir o que o robô vai responder",
    resumo: "Ver as respostas de exemplo, o frete no Teste rápido e testar o WhatsApp de verdade.",
    tempo: "5 minutos",
    icone: "smart_toy",
    area: "Meu robô",
    rota: { url: "/FranchiseSettings?etapa=5", rotulo: "Abrir as respostas" },
    sinonimos: ["testar robô", "teste rápido", "robô respondeu errado", "como o robô responde"],
    dica: "As respostas de exemplo e o Teste rápido não mandam mensagem a ninguém e não criam pedido. Só o teste de outra pessoa passa pelo WhatsApp de verdade.",
    erroComum: "Testar pelo próprio celular da unidade. O robô não conversa com o próprio número; peça para outra pessoa mandar a mensagem.",
    passos: [
      { titulo: "Abra as respostas", texto: "Toque em Mais, em Meu robô e, no alto, em Respostas (no computador, Como o robô responde).", botao: "Respostas", imagem: "/tutoriais/testar-robo-1.webp" },
      { titulo: "Leia os exemplos", texto: "As conversas são montadas com o que você preencheu: horário, frete, pagamento e retirada. Algo errado? Toque na conversa: ela abre o lugar certo para mudar.", imagem: "/tutoriais/testar-robo-2.webp" },
      { titulo: "Confira o frete", texto: "Na aba Entrega, abra o bloco Teste rápido: coloque a distância, o dia e a hora do pedido.", botao: "Teste rápido", imagem: "/tutoriais/testar-robo-3.webp" },
      { titulo: "Teste de verdade", texto: "Peça para outra pessoa (não o celular da unidade) mandar \"oi\" para o WhatsApp da unidade. Nesse teste, não conclua a compra: ali o pedido seria de verdade." },
    ],
    nota: "A resposta continua errada depois de ajustar? Fale com a Maxi com um print.",
    whatsapp: "Mudou algo no Meu robô? Este guia mostra como conferir o que o robô vai responder.",
  },
  // ------------------------------------------------------------------ Ajuda
  {
    // 16/12/2026: a Nonna no lugar do GPT "Assistente Maxi Massas" (o ChatGPT desligou os GPTs). Botão no alto de toda tela.
    slug: "nonna",
    aliases: ["assistente", "pergunte-a-nonna", "gpt"],
    publico: PUBLICO.franqueado,
    titulo: "Perguntar à Nonna",
    resumo: "A assistente da Maxi no app: tira dúvida do app e da rede e mostra os números da sua unidade.",
    tempo: "1 minuto",
    icone: "chat",
    area: "Ajuda",
    sinonimos: ["nonna", "assistente", "inteligência artificial", "chatgpt", "gpt da maxi", "tirar dúvida", "análise do mês", "relatório do mês", "o que menos vende", "massa parada", "estoque parado"],
    dica: "Escreva como no WhatsApp, com as suas palavras. Para os números, diga o período: \"quanto vendi este mês?\", \"e na semana passada?\".",
    erroComum: "Tomar a resposta como certeza sem olhar a tela. A Nonna pode errar: confira o número na tela do app. Se ela não resolver, toque em Falar com a Maxi.",
    passos: [
      { titulo: "Toque em Nonna", texto: "O botão Nonna fica no alto de qualquer tela, ao lado do sino. Na tela Ajuda, a conversa já fica no topo.", botao: "Nonna", imagem: "/tutoriais/nonna-1.webp" },
      { titulo: "Toque numa sugestão ou escreva", texto: "Toque numa das sugestões ou escreva a sua pergunta na caixa Pergunte à Nonna e toque na seta.", imagem: "/tutoriais/nonna-2.webp" },
      { titulo: "Leia a resposta", texto: "Ela responde com os passos e, quando existe, com o guia certo: toque em Abrir guia para ver as fotos.", botao: "Abrir guia", imagem: "/tutoriais/nonna-3.webp" },
      { titulo: "Peça a análise do mês", texto: "Toque em Faz uma análise do meu mês. Ela lê as vendas, o estoque e os pedidos da sua unidade e mostra o que está bom, os pontos de atenção e o que fazer agora. Pergunte também \"quais massas menos vendem?\" ou \"o que está parado no estoque?\": ela mostra o que mais vendeu, o que menos vendeu e o que está no estoque sem nenhuma venda no período. Dá para pedir só massas, só molhos ou os outros produtos.", botao: "Faz uma análise do meu mês" },
      { titulo: "Não resolveu?", texto: "Toque em Falar com a Maxi, embaixo da conversa. O WhatsApp da Maxi abre com uma mensagem pronta.", botao: "Falar com a Maxi" },
    ],
    nota: "A Nonna só lê: não lança venda, não muda preço e não faz pedido. Ela vê só a unidade que está aberta no app. É a sucessora do antigo GPT \"Assistente Maxi Massas\", com uma diferença: você não precisa digitar vendas e despesas, ela já lê do app.",
    whatsapp: "A Nonna é a assistente da Maxi dentro do app: toque em Nonna, no alto de qualquer tela, e pergunte. Este guia mostra como.",
  },
  {
    slug: "falar-com-maxi",
    publico: PUBLICO.franqueado,
    titulo: "Falar com a Maxi",
    resumo: "Quando um guia não resolveu, ou é algo que só a equipe faz.",
    tempo: "1 minuto",
    icone: "support_agent",
    area: "Ajuda",
    sinonimos: ["suporte", "atendimento", "falar com alguém", "whatsapp da maxi", "ajuda"],
    dica: "Diga o nome da unidade, a tela e o que você tocou. Print ajuda muito.",
    erroComum: "Mandar no grupo das franquias. Dúvida da sua unidade vai no privado da Maxi.",
    passos: [
      { titulo: "Abra a Ajuda", texto: "Toque em Mais e em Ajuda. Desça até o fim da tela. Dentro de um guia, o botão fica no fim do guia.", botao: "Falar com a Maxi", imagem: "/tutoriais/falar-com-maxi-1.webp" },
      { titulo: "Conte o que aconteceu", texto: "O WhatsApp da Maxi abre com uma mensagem pronta. Acrescente, em poucas palavras, o que aconteceu e em qual tela." },
      { titulo: "Mande com uma foto da tela", texto: "Se puder, anexe um print (aperte ao mesmo tempo o botão de ligar e o de abaixar o volume) e toque em enviar." },
    ],
    nota: "Um tique = mensagem enviada; dois tiques = chegou no celular da Maxi. A equipe responde no horário comercial. Não consegue entrar no app? Na tela de entrada tem o botão \"Não conseguiu? Fale com a Maxi\".",
    whatsapp: "Precisa falar com a equipe Maxi? Este guia mostra o caminho mais rápido pelo app.",
  },
  // ------------------------------------------------------------------ Equipe
  {
    slug: "ronda-manha",
    publico: PUBLICO.equipe,
    titulo: "Ronda da manhã",
    resumo: "A rotina do CS pelo Mural: por onde começar, como chamar, registrar e seguir para a próxima.",
    tempo: "10 a 15 minutos, sem contar as conversas",
    icone: "wb_sunny",
    area: "Equipe",
    sinonimos: ["rotina do cs", "mural do cs", "unidades com problema", "checklist da manhã", "registrar conversa", "pauta de hoje"],
    dica: "Conversa que chegou fora do Mural (a unidade mandou mensagem): abra a unidade em Unidades e registre em Como foi?. Assim fica no histórico.",
    erroComum: "Falar com a unidade e não salvar o registro. Sem ele, a unidade continua na pauta e parece esquecida.",
    passos: [
      { titulo: "Comece pela Pauta de hoje", texto: "Ela já vem na ordem: quem respondeu, depois quem precisa de ligação, depois o que está em maior risco. Toque numa unidade.", botao: "Mural do CS" },
      { titulo: "Leia o que falar", texto: "Em O que falar estão o pedido, o porquê e o que ler antes no WhatsApp da unidade. Se o quadro avisar, ligue em vez de mandar mensagem." },
      { titulo: "Mande a mensagem", texto: "Ajuste a Mensagem pronta e toque em Abrir no WhatsApp ou em Copiar. O app já marca Enviei, sem resposta, com o texto.", botao: "Abrir no WhatsApp" },
      { titulo: "Diga como foi", texto: "Em Como foi?, escolha Enviei, sem resposta, Resolvido, Vai fazer, Causa conhecida ou Recusou. Escreva o combinado, quando volta e por onde falou." },
      { titulo: "Salve e siga", texto: "Ao salvar, a tela passa para a próxima unidade da pauta.", botao: "Salvar e ir para a próxima" },
      { titulo: "Quando é decisão do Nelson", texto: "Toque em Mandar para o Nelson e escreva o que ele precisa decidir. O cartão volta quando ele responder.", botao: "Mandar para o Nelson" },
      { titulo: "O resto fica embaixo", texto: "Abaixo da pauta: Esperando resposta, Com o Nelson, Causa conhecida, Saem sozinhas e Resolvidos em 30 dias. Toque para abrir." },
    ],
    whatsapp: "Guia da ronda da manhã: a Pauta de hoje no Mural do CS. Veja quem precisa de atenção e registre o que foi feito.",
  },
  {
    slug: "nova-unidade",
    publico: PUBLICO.equipe,
    titulo: "Cadastrar uma unidade nova",
    resumo: "Dados, documento, endereço e o convite de primeiro acesso. Para administrador ou gerente.",
    tempo: "5 a 10 minutos, com os dados em mãos",
    icone: "home_work",
    area: "Equipe",
    sinonimos: ["franquia nova", "cadastrar franqueado", "abrir unidade nova", "convite de acesso"],
    dica: "Convite, dados de cobrança e endereço se corrigem depois em Unidades: abra a unidade e a aba Cadastro.",
    erroComum: "E-mail com erro de digitação: o convite não chega a quem vai usar. Confira antes de criar.",
    passos: [
      { titulo: "Abra o cadastro", texto: "Em Unidades, toque no botão do topo.", botao: "Nova unidade" },
      { titulo: "Diga quem cuida", texto: "Preencha o nome do responsável, o WhatsApp (pode ficar para depois) e o e-mail. É o e-mail que recebe o convite, a mensalidade e a nota fiscal." },
      { titulo: "Informe o CPF ou CNPJ", texto: "Quem tem CNPJ usa o CNPJ: é ele que sai na nota fiscal. O app confere os dígitos." },
      { titulo: "Complete o endereço", texto: "Digite o CEP e o número. Rua, bairro e cidade aparecem sozinhos; se vierem errados, toque em Corrigir. É esse endereço que sai na ficha do motorista." },
      { titulo: "Confira o nome da unidade", texto: "O nome vem do CEP. Se a cidade já tem unidade, use o bairro." },
      { titulo: "Crie e mande o convite", texto: "A ficha da unidade abre na aba Cadastro. Se o convite não sair, mande de novo por ali, em Convidar.", botao: "Criar e mandar o convite" },
    ],
    whatsapp: "Vai cadastrar uma unidade? Separe nome, e-mail, CPF ou CNPJ, CEP e número. Este guia mostra onde preencher.",
  },
];

const EQUIPE = new Set(["admin", "manager", "customer_success"]);

export function ehEquipe(role) {
  return EQUIPE.has(role);
}

/** Guias visíveis para o papel: franqueado vê os dele; equipe vê os dois grupos. */
export function guiasParaPapel(role) {
  return ehEquipe(role) ? GUIAS : GUIAS.filter((g) => g.publico === PUBLICO.franqueado);
}

/** Acha o guia pelo slug (ou por um slug antigo em `aliases`), respeitando o papel. */
export function acharGuia(slug, role) {
  if (!slug) return null;
  return guiasParaPapel(role).find((g) => g.slug === slug || (g.aliases || []).includes(slug)) || null;
}

export function linkDoGuia(slug) {
  return `${APP_URL}/Tutoriais?abrir=${encodeURIComponent(slug)}`;
}

export function textoWhatsApp(guia) {
  return `${guia.whatsapp}\n\n${linkDoGuia(guia.slug)}`;
}

/** wa.me SEM número: abre o WhatsApp para a pessoa escolher o contato. */
export function linkWhatsAppDoGuia(guia) {
  return `https://wa.me/?text=${encodeURIComponent(textoWhatsApp(guia))}`;
}

// ---------------------------------------------------------------------------
// Tela Ajuda: busca, "Comece por aqui", áreas e perguntas frequentes. Tudo aqui é
// dado puro; as telas (Tutoriais.jsx e components/ajuda) só leem.
// ---------------------------------------------------------------------------

// A pessoa digita uma pergunta ("como desligar o robô"): palavra de ligação não conta.
const PALAVRAS_SOLTAS = new Set(
  "a o as os e de do da dos das no na nos nas em um uma como eu meu minha para pra que com ao não onde faço quero".split(" ").map(semAcento),
);

const palavrasDe = (txt) => semAcento(txt).split(/[^a-z0-9%]+/).filter(Boolean);

// Plural vira singular ("vendas" acha "venda").
const termosDaBusca = (termo) =>
  palavrasDe(termo).filter((p) => !PALAVRAS_SOLTAS.has(p)).map((p) => (p.length > 3 ? p.replace(/s$/, "") : p));

// 0 = não casa; 3 = é exatamente o título ou o sinônimo; 2 = tudo no mesmo campo; 1 = espalhado.
function pontuar(termo, termos, fortes, fracos = []) {
  const casa = (palavras) => termos.every((t) => palavras.some((p) => (t.length < 3 ? p === t : p.startsWith(t))));
  const inteiro = palavrasDe(termo).join(" ");
  if (fortes.some((c) => palavrasDe(c).join(" ") === inteiro)) return 3;
  if (fortes.some((c) => casa(palavrasDe(c)))) return 2;
  return casa([...fortes, ...fracos].flatMap(palavrasDe)) ? 1 : 0;
}

function ordenarPorNota(itens, nota) {
  return itens.map((item) => [item, nota(item)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([item]) => item);
}

/** Busca por título, sinônimos, resumo e área (não por dentro dos passos). */
export function buscarGuias(role, termo) {
  const termos = termosDaBusca(termo);
  if (!termos.length) return [];
  return ordenarPorNota(guiasParaPapel(role), (g) =>
    pontuar(termo, termos, [g.titulo, ...(g.sinonimos || [])], [g.resumo, g.area]));
}

/** Perguntas frequentes que respondem o que foi digitado (há dúvida sem guia, como desligar o robô). */
export function buscarPerguntas(termo) {
  const termos = termosDaBusca(termo);
  if (!termos.length) return [];
  return ordenarPorNota(PERGUNTAS_FREQUENTES, (f) => pontuar(termo, termos, [f.pergunta, f.chaves || ""]));
}

/** Guias agrupados por área, na ordem em que a área aparece pela primeira vez em GUIAS. */
export function guiasPorArea(role) {
  const guias = guiasParaPapel(role);
  const ordem = [];
  const porArea = new Map();
  for (const g of guias) {
    if (!porArea.has(g.area)) {
      porArea.set(g.area, []);
      ordem.push(g.area);
    }
    porArea.get(g.area).push(g);
  }
  return ordem.map((area) => ({ area, guias: porArea.get(area) }));
}

/** Guia anterior e próximo da mesma área (o "continuar lendo" do fim do guia). */
export function vizinhosDoGuia(guia, role) {
  const daArea = guiasParaPapel(role).filter((g) => g.area === guia.area);
  const i = daArea.findIndex((g) => g.slug === guia.slug);
  if (i < 0) return { anterior: null, proximo: null };
  return { anterior: daArea[i - 1] || null, proximo: daArea[i + 1] || null };
}

/**
 * Onde o texto do passo já manda tocar no botão: [antes, rótulo, depois], para pôr o rótulo
 * em negrito ali mesmo. null = o texto não diz, e o guia acrescenta "Toque em <rótulo>".
 */
export function partesDoToque(texto, botao) {
  if (!botao) return null;
  const alvo = botao.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = texto.match(new RegExp(`(toque (?:em|no botão|no bloco|na aba)\\s+"?)(${alvo})(?![\\p{L}\\p{N}])`, "iu"));
  if (!m) return null;
  const inicio = m.index + m[1].length;
  if (m[1].endsWith('"') && texto[inicio + m[2].length] !== '"') return null;
  return [texto.slice(0, inicio), m[2], texto.slice(inicio + m[2].length)];
}

/**
 * A foto do passo é alta e aparece recortada: o recorte precisa mostrar o contorno vermelho
 * desenhado na captura. Devolve onde ele começa e termina, de 0 a 1, ou null. Dois jeitos de
 * reconhecer, porque as capturas têm dois estilos: o halo rosado encostado no traço; sem halo,
 * o traço comprido de 4 a 8 px (botão cheio é grosso, borda e sublinhado são finos).
 */
export function focoDoDestaque(pixels, largura, altura) {
  const perto = (i, r, g, b, folga) =>
    Math.abs(pixels[i] - r) <= folga && Math.abs(pixels[i + 1] - g) <= folga && Math.abs(pixels[i + 2] - b) <= folga;
  const vermelho = (i) => perto(i, 185, 28, 28, 30);
  const linha = largura * 4;
  const halo = (y, i) => {
    for (let d = 2; d <= 8; d++) {
      if ((y >= d && perto(i - d * linha, 242, 214, 214, 12)) || (y + d < altura && perto(i + d * linha, 242, 214, 214, 12))) return true;
    }
    return false;
  };
  const minimo = Math.max(8, Math.round(largura * 0.08));
  const faixa = (marca) => {
    let primeira = -1;
    let ultima = -1;
    for (let y = 0; y < altura; y++) {
      let n = 0;
      for (let x = 0; x < largura && n < minimo; x++) if (marca(x, y)) n++;
      if (n >= minimo) {
        if (primeira < 0) primeira = y;
        ultima = y;
      }
    }
    return primeira < 0 ? null : [primeira / altura, (ultima + 1) / altura];
  };
  const comHalo = faixa((x, y) => {
    const i = y * linha + x * 4;
    return vermelho(i) && halo(y, i);
  });
  if (comHalo) return comHalo;

  const traco = new Uint8Array(largura * altura);
  for (let x = 0; x < largura; x++) {
    let inicio = -1;
    for (let y = 0; y <= altura; y++) {
      if (y < altura && vermelho(y * linha + x * 4)) {
        if (inicio < 0) inicio = y;
      } else if (inicio >= 0) {
        if (y - inicio >= 4 && y - inicio <= 8) for (let j = inicio; j < y; j++) traco[j * largura + x] = 1;
        inicio = -1;
      }
    }
  }
  return faixa((x, y) => traco[y * largura + x] === 1);
}

/**
 * object-position vertical (0 a 1) do recorte: centraliza o contorno; se ele é maior que o
 * recorte, mostra o começo dele. Razões = altura / largura.
 */
export function posicaoDoCorte(foco, razaoImagem, razaoCaixa) {
  if (!foco || razaoImagem <= razaoCaixa) return 0;
  const visivel = razaoCaixa / razaoImagem;
  const [topo, base] = foco;
  const inicio = base - topo > visivel ? topo - 0.02 : (topo + base) / 2 - visivel / 2;
  return Math.min(1, Math.max(0, inicio / (1 - visivel)));
}

// Curadoria manual (não é "os 4 primeiros do array"): o essencial pra unidade nova
// abrir e vender. Só slugs de guias que existem hoje — `guiasComecePorAqui` descarta
// silenciosamente um slug que não bater com nenhum guia (defesa se o slug mudar).
// 29/09/2026: o mesmo "Comece por aqui" do manual em PDF (menos Falar com a Maxi, que já fecha a tela).
export const COMECE_POR_AQUI = ["inicio", "vendas", "venda-recebida", "pedido-fabrica", "clientes"];

export function guiasComecePorAqui(role) {
  return COMECE_POR_AQUI.map((slug) => acharGuia(slug, role)).filter(Boolean);
}

// Perguntas frequentes da tela Ajuda (S10.1; revistas na S24.1, 29/09/2026, com os 31 guias
// no app). `guiaSlug` é opcional: quando presente, a pergunta linka pro guia completo.
export const PERGUNTAS_FREQUENTES = [
  {
    pergunta: "Por onde eu começo?",
    resposta: "Na Início, no cartão vermelho \"Primeiros passos\", toque em Ver os 5 passos (ou em Mais › Primeiros passos). A trilha mostra o que fazer agora.",
    guiaSlug: "primeiros-passos",
  },
  {
    pergunta: "Tem um manual para ler com calma ou imprimir?",
    resposta: "Tem. Nesta tela de Ajuda, em Guias do app, toque em Manual em PDF. As primeiras páginas mostram o dia a dia; o resto é para consultar. Dá para ler no celular ou imprimir.",
  },
  // 24/12/2026: as mais repetidas no WhatsApp da Maxi que nenhuma tela responde.
  {
    pergunta: "Que dia chega o meu pedido?",
    chaves: "data da entrega, previsão de entrega, quando chega o pedido, até quando pedir, prazo do pedido",
    resposta: "Pedido enviado até domingo às 21h chega em até 10 dias depois desse fechamento. O dia certo depende da rota: quando a Maxi marca, ele aparece na Início e no Histórico de pedidos, em Estoque › Reposição.",
    guiaSlug: "pedido-fabrica",
  },
  {
    pergunta: "Já enviei o pedido e esqueci um produto. E agora?",
    chaves: "alterar pedido, mudar pedido, editar pedido, acrescentar item no pedido, incluir produto",
    resposta: "Mande outro pedido só com o que faltou e avise no Comentário para a fábrica que é acréscimo. Se a tela disser que já tem um pedido enviado há pouco, toque em Enviar mesmo assim. A Maxi confirma se ele vai na mesma entrega.",
    guiaSlug: "pedido-fabrica",
  },
  {
    pergunta: "Vem pouca gente do anúncio, ou quero mudar o anúncio.",
    chaves: "poucos clientes, poucos leads, trocar anúncio, pausar anúncio, produto do anúncio, área do anúncio",
    resposta: "Um dia mais fraco é normal. Verba do mês Confirmada em Marketing e um dia inteiro sem ninguém do anúncio? Toque em Falar com a Maxi. Trocar o produto ou a área também é por lá: diga qual produto acabou e quais você tem.",
  },
  {
    pergunta: "Tem massa para quem tem alergia ou intolerância?",
    chaves: "lactose, glúten, alergia, intolerante, celíaco, ovo, ingredientes",
    resposta: "Todas têm glúten. E nenhuma é garantida sem leite ou sem ovo, porque a Maxi usa os dois na produção. Veja os ingredientes na embalagem e, se o cliente tem alergia, fale com a Maxi antes de dizer que pode.",
  },
  {
    pergunta: "Posso receber junto com outra unidade e dividir o frete?",
    chaves: "dividir frete, entregar junto, frete do pedido",
    resposta: "Pode. Cada unidade pede no app dela, e uma escreve no Comentário para a fábrica onde entregar e com qual unidade vai junto. É uma entrega só, e a divisão do frete vocês combinam.",
    guiaSlug: "pedido-fabrica",
  },
  {
    pergunta: "Veio produto faltando, trocado ou com defeito.",
    chaves: "veio faltando, veio errado, embalagem aberta, reclamação, produto estragado",
    resposta: "Toque em Falar com a Maxi e mande a foto do produto e da etiqueta, com a quantidade. Chegou agora? Avise antes de dizer que está tudo certo. Foi o cliente que reclamou? Não prometa troca antes de falar com a Maxi.",
  },
  {
    pergunta: "Vendi fora do robô, o que eu faço?",
    resposta: "Toque no botão redondo Nova venda, no meio da barra de baixo: cliente, produtos, pagamento e entrega. Ela entra no Resultado do mês e desconta do Estoque.",
    guiaSlug: "vendas",
  },
  {
    pergunta: "Como o pedido à fábrica entra no meu Estoque?",
    chaves: "estoque não subiu, dar entrada, chegou a mercadoria",
    resposta: "Sozinho. Quando a Maxi marca o pedido como Entregue, os produtos entram no Estoque, sem você digitar nada. Até lá, cada produto mostra o que está a caminho.",
    guiaSlug: "pedido-fabrica",
  },
  {
    pergunta: "A venda \"A receber\" conta no meu mês?",
    resposta: "Sim, no mês da data da venda. Quando o dinheiro entrar, toque em Recebi: isso só confirma o seu caixa.",
    guiaSlug: "venda-recebida",
  },
  {
    pergunta: "Por que chamar os clientes todo dia?",
    chaves: "lista de transmissão, mensagem para todos, disparo",
    resposta: "São no máximo 8 por dia, de propósito: mensagem pessoal para poucas pessoas por vez vende mais e protege o seu número.",
    guiaSlug: "clientes",
  },
  {
    pergunta: "O que é o \"Sobrou no mês\"?",
    resposta: "É o que entrou com as vendas (valor menos desconto, mais frete) menos a taxa de cartão que a unidade pagou e os gastos lançados. Não é o saldo do seu banco.",
    guiaSlug: "resultado",
  },
  {
    pergunta: "Coloquei dinheiro do meu bolso na unidade. Onde lanço?",
    resposta: "Em Mais › Gestão (o Resultado), em Dinheiro do dono: toque em Colocar ou tirar e escolha Coloquei dinheiro. Não conta como venda nem como gasto; o app mostra quanto você já colocou e quanto já voltou.",
    guiaSlug: "resultado",
  },
  {
    pergunta: "Preciso lançar o pedido à fábrica como gasto?",
    resposta: "Não. O pedido à fábrica entregue, a verba de marketing confirmada e a mensalidade paga entram sozinhos. Lance só os gastos do dia a dia.",
    guiaSlug: "lancar-gasto",
  },
  {
    pergunta: "Por que meu produto próprio não aparece no pedido?",
    resposta: "O pedido à fábrica só tem os produtos da Maxi. Os seus ficam no Estoque e você pode vendê-los normalmente, mas eles não entram no pedido à fábrica.",
    guiaSlug: "produto-proprio",
  },
  {
    pergunta: "Paguei a mensalidade e continua em aberto. E agora?",
    resposta: "Não pague de novo. Abra Pagamentos e toque em \"Já paguei, verificar agora\". Pelo Pix a liberação costuma sair em poucos minutos.",
    guiaSlug: "pagamentos",
  },
  {
    pergunta: "O robô parou de responder. E agora?",
    resposta: "Em Mais › Meu robô, veja a linha do WhatsApp, no alto. Desconectado? Toque em Gerar QR Code e leia o código com o celular da unidade: precisa de duas telas. Sem outra tela, fale com a Maxi.",
    guiaSlug: "reconectar-whatsapp",
  },
  // Robô (04/12/2026): dúvidas que chegaram de Embu, Jundiaí, Santo André e Mogi no mesmo dia.
  {
    pergunta: "Posso mudar o jeito do robô responder?",
    resposta: "O jeito de atender é o mesmo na rede toda, e a Maxi ajusta pelos números de todas as conversas. Horário, entrega, frete e pagamento você muda em Meu robô; o preço, em Estoque. Ideia para o atendimento, mande à Maxi.",
  },
  {
    pergunta: "Por que o robô demora um pouco para responder?",
    resposta: "É de propósito: ele espera uns 25 segundos para juntar o que o cliente manda em várias mensagens. Se respondesse antes, atropelaria o cliente no meio.",
  },
  {
    pergunta: "Por que o catálogo chega antes do bom-dia?",
    resposta: "O catálogo mostra sabores, fotos e preços de uma vez, sem o robô digitar lista. Ele sai antes do texto, e a saudação vem logo depois.",
  },
  {
    pergunta: "Testei e o robô respondeu diferente. Por quê?",
    resposta: "Ele lembra a conversa de cada número por 7 dias: quem já recebeu o catálogo não recebe de novo. Para testar como cliente novo, use um número que nunca falou com a unidade.",
  },
  {
    pergunta: "Escrevi na conversa e o robô parou. É normal?",
    resposta: "Sim. Quando você escreve, ele fica quieto 15 minutos para não atropelar você. A venda fica com você: o robô não lança. Fechou com o cliente, lance em Nova venda, até pedido do Cardápio digital.",
    guiaSlug: "vendas",
  },
  // 16/12/2026: Cotia perguntou 2x ao assistente como desligar o robô; Santa Isabel, se a foto do produto é ela que põe.
  {
    pergunta: "O app tem cashback ou cartão fidelidade?",
    chaves: "cashback, fidelidade, cartão fidelidade, programa de pontos",
    resposta: "Não há cashback nem fidelidade automática. Para dar desconto, use o cupom ou a promoção do Cardápio digital, ou o Desconto na venda. Troco que ficou pode virar crédito do cliente.",
    guiaSlug: "credito-cliente",
  },
  {
    pergunta: "O app emite nota fiscal para o cliente?",
    chaves: "nota fiscal, nfc-e, nfce, cupom fiscal, emitir nota",
    resposta: "Não. O app não emite a nota fiscal (NFC-e) da unidade, e o comprovante da venda não vale como nota. Se precisar emitir, veja com o seu contador.",
    guiaSlug: "comprovante",
  },
  {
    pergunta: "Como chamo um Uber para a entrega?",
    chaves: "uber, chamar uber, motoboy, motoqueiro, entregador",
    resposta: "Em Vendas, abra a venda com entrega e toque em Chamar Uber. O app da Uber abre com os endereços preenchidos, na sua conta e no seu preço. Use o celular: no computador a entrega não vem preenchida.",
    guiaSlug: "vendas",
  },
  {
    pergunta: "Como eu desligo o robô?",
    chaves: "desligar o robô, pausar o robô, parar o robô, desativar o robô, silenciar o robô",
    resposta: "Para atender você mesma, é só escrever na conversa: o robô fica quieto 15 minutos. Dia fechado ou feriado, cadastre em Meu robô › Entrega › Horário especial. Para desligar de vez, fale com a Maxi.",
  },
  {
    pergunta: "Preciso colocar foto nos produtos do cardápio?",
    resposta: "Não. As fotos das massas e dos molhos vêm prontas da rede. Produto próprio da unidade aparece sem foto. Nome e preço você muda no Estoque.",
    guiaSlug: "cardapio-digital",
  },
  {
    pergunta: "O pedido do cardápio não apareceu em Vendas.",
    resposta: "O pedido do Cardápio digital chega no WhatsApp do robô e só vira venda quando o robô fecha com o cliente. Se você entrou na conversa no meio, o robô parou e a venda é sua: lance em Nova venda.",
    guiaSlug: "vendas",
  },
  {
    pergunta: "O robô cobra um preço diferente do meu cardápio.",
    resposta: "O robô e o Cardápio digital usam o preço do Estoque. Cardápio antigo em PDF ou imagem não muda sozinho: mude o preço em Estoque e mande o link do Cardápio digital.",
    guiaSlug: "mudar-preco",
  },
  {
    pergunta: "O robô recusou pagamento em dinheiro.",
    resposta: "Ele só aceita as formas que você marcou para entrega e para retirada em Meu robô › Pagamento.",
    guiaSlug: "robo-pagamento",
  },
  {
    pergunta: "O comprovante sai fraco na impressora. O que faço?",
    resposta: "Na janela de impressão, ponha a escala em 80%. Se continuar, troque a bobina.",
    guiaSlug: "comprovante",
  },
  {
    pergunta: "O robô passa meu cliente para outra unidade?",
    chaves: "outra cidade, cliente de outra unidade",
    resposta: "Só quando o cliente pergunta por outra cidade, ou mora em outra cidade fora da sua área e há unidade Maxi mais perto dele: aí ele manda o contato dela. Quem é da sua cidade continua com você.",
    guiaSlug: "robo-entrega",
  },
  {
    pergunta: "Como dou frete grátis para um condomínio ou bairro?",
    resposta: "Em Meu robô › Entrega, abra o bloco Entrega: no quadro Bairros com preço próprio, toque em Adicionar bairro, escreva o nome e ponha R$ 0. Não aparece esse quadro? Fale com o suporte para ligar o frete calculado. Em Promoções não funciona.",
    guiaSlug: "robo-entrega",
  },
  {
    pergunta: "Como cobro um frete diferente no domingo num bairro?",
    resposta: "Em Meu robô › Entrega, abra o bloco Entrega, toque em Um dia com horário ou preço diferente e escolha Dom. O domingo ganha um quadro só dele, com o preço de cada bairro: toque em Mudar domingo e ponha o valor.",
    guiaSlug: "robo-entrega",
  },
];

const RESPOSTAS_AJUDA = new Set(["sim", "nao"]);

// `clarity("set", ...)` é tag de SESSÃO inteira (fica grudada em todo evento
// seguinte da mesma sessão, não só neste) — errado pra algo por guia (P3, S10,
// 28/09/2026). O slug entra no NOME do evento, saneado pra só [a-z0-9_] (o
// Clarity trata o nome do evento como texto livre, mas manter previsível ajuda
// a filtrar no painel — e evita colar hífen/acento vindo de um slug futuro).
function slugParaEvento(slug) {
  return String(slug || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * "Isso resolveu?" (S10.2): evento no Clarity, no mesmo padrão dos eventos existentes
 * (ExportButtons.jsx, TabResultado.jsx) — nunca derruba a tela se o Clarity falhar.
 * Nome do evento: `ajuda_resolveu_<slug>_sim` / `..._nao` (slug ausente cai pro nome
 * genérico, sem quebrar). S21.3 lê por guia: mais de 30% de "nao" no mês = reescrever.
 */
export function registrarAjudaResolveu(slug, resposta) {
  if (!RESPOSTAS_AJUDA.has(resposta)) return null;
  const slugEvento = slugParaEvento(slug);
  const nomeEvento = slugEvento ? `ajuda_resolveu_${slugEvento}_${resposta}` : `ajuda_resolveu_${resposta}`;
  try {
    window.clarity?.("event", nomeEvento);
  } catch {
    /* telemetria não pode derrubar a tela */
  }
  return nomeEvento;
}
