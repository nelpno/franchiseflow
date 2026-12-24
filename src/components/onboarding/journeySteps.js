// Conteúdo (texto puro, sem JSX) dos 5 passos da trilha "Primeiros passos" — a ordem
// AQUI é a ordem REAL do processo. Desde 29/11/2026 o 1º pedido é o passo 2, logo depois
// dos dados: a entrega chega em até 10 dias e o robô (que leva ~8 dias para responder a 1ª
// vez) se arruma enquanto o pedido não chega. Antes era o passo 4 e a trilha das 3 unidades
// de 26-27/11 apontava para o robô no domingo do fechamento (docs/claude/jornada-onboarding-2026-11.md). Nada do texto de ITEM_DETAILS.jsx foi perdido:
// cada item virou dica, material ou tarefa automática de algum passo — ver a tabela em
// CLAUDE.md raiz do dashboard, seção "Primeiros passos (onboarding)".
//
// Lido por src/lib/onboardingJourney.js (montarJornada), que soma o estado calculado
// (fiscal, cardápio, vendedor, marcos com data) e o que está salvo em `items` por cima
// deste conteúdo estático. Este arquivo é só dado — zero lógica.
//
// Cada tarefa: { id, tipo: 'auto'|'dica'|'material'|'confirmacao', titulo, texto, destinos }.
// destinos: [{ tipo: 'app'|'drive'|'video'|'pdf'|'acao', href?, acao?, rotulo }].
// tipo 'auto' e 'confirmacao' contam para o progresso do passo; 'dica' e 'material' não
// (são conteúdo de apoio, sem sinal próprio).

import {
  DRIVE_FRANQUEADOS,
  DRIVE_VIDEOS_TREINAMENTO,
  DRIVE_ROBO,
  DRIVE_SACOLA,
  DRIVE_META_BUSINESS,
  DRIVE_POSTAGENS,
  DRIVE_CARDAPIO_ARTES,
  DRIVE_CATALOGO_ROBO,
  DRIVE_FOTOS_EMBALAGEM,
} from "./materiais.js";

// Ícone por passo (usado por NextActionCard e JourneyStep). Fica separado dos
// objetos de passo abaixo porque montarJornada() (onboardingJourney.js) não
// espalha campos extras do passoDef no retorno — só id/numero/titulo/tarefas/maxi.
export const PASSO_ICONES = {
  dados: "description",
  robo: "smart_toy",
  espaco: "kitchen",
  pedido: "local_shipping",
  lancamento: "campaign",
};

export const JOURNEY_STEPS = [
  {
    id: "dados",
    numero: 1,
    titulo: "Seus dados",
    tarefas: [
      {
        id: "fiscal",
        tipo: "auto",
        titulo: "Confirmar os dados da unidade e de cobrança",
        resumo: "CPF ou CNPJ, endereço e e-mail de cobrança.",
        texto:
          "Confira o e-mail de cobrança, o CPF/CNPJ e o endereço completo da unidade. " +
          "É esse endereço que o robô usa para calcular a distância da entrega — por isso ele precisa estar certo.",
        destinos: [{ tipo: "acao", acao: "fiscal", rotulo: "Conferir meus dados" }],
      },
      {
        id: "numero_dedicado",
        tipo: "dica",
        titulo: "Separe um número só para a unidade",
        resumo: "Um chip só da unidade, separado do seu número pessoal.",
        texto:
          "Separe um número de celular só para a unidade (pode ser um chip novo). Não use o seu pessoal.",
        destinos: [],
      },
      {
        id: "materiais_franquia",
        tipo: "material",
        titulo: "Materiais da franquia",
        resumo: "Materiais e vídeos da franquia, no Drive.",
        texto:
          "No Drive estão os materiais e os vídeos da franquia, em 4 pastas:\n" +
          "1. Configurações (WhatsApp, Meta Business Suite e robô)\n" +
          "2. Universidade Maxi Massas (Maxi Treinamento e Papo Massa)\n" +
          "3. Marketing (postagens, artes do cardápio digital, papelaria e artes para editar)\n" +
          "4. Manuais (manual do app e dicas)\n\n" +
          "Abre direto pelo link, sem pedir acesso.",
        destinos: [{ tipo: "drive", href: DRIVE_FRANQUEADOS, rotulo: "Abrir Drive de materiais" }],
      },
    ],
    maxi: [
      { id: "maxi_contrato", nome: "Contrato assinado" },
      { id: "maxi_kickoff", nome: "Reunião de início" },
    ],
  },

  {
    id: "pedido",
    numero: 2,
    titulo: "Primeiro pedido",
    tarefas: [
      {
        id: "pedido_enviado",
        tipo: "auto",
        titulo: "Fazer o primeiro pedido",
        resumo: "Já vem preenchido com o pedido modelo da Maxi. Mude o que quiser.",
        texto:
          "A tela já vem preenchida com o pedido modelo da Maxi: variedade de sabores para o primeiro mês. " +
          "Mude o que quiser, toque em Conferir pedido e depois em Confirmar e enviar.\n\n" +
          "Os pedidos da semana fecham no domingo às 21h e chegam em até 10 dias depois do fechamento. " +
          "Você paga por Pix quando o pedido chegar, depois de conferir.\n\n" +
          "Enquanto o pedido não chega, você arruma o robô vendedor e o seu espaço (próximos passos).",
        destinos: [{ tipo: "app", href: "/Gestao?tab=reposicao&modelo=1&de=primeiros-passos", rotulo: "Ver pedido modelo" }],
      },
      {
        id: "uniforme",
        tipo: "dica",
        titulo: "Uniforme",
        resumo: "R$ 65 cada. Peça no comentário do seu 1º pedido.",
        texto:
          "O uniforme custa R$ 65 cada e vai junto com a entrega do seu pedido.\n\n" +
          "Para pedir, escreva no comentário do pedido quantos e o tamanho (ex.: 2 uniformes, tamanho M).",
        destinos: [],
      },
    ],
    maxi: [],
  },

  {
    id: "robo",
    numero: 3,
    titulo: "Seu robô vendedor",
    tarefas: [
      {
        id: "whatsapp_perfil",
        tipo: "dica",
        titulo: "WhatsApp Business no número da unidade",
        resumo: "Instale e preencha foto, nome, endereço e horário.",
        texto:
          "Baixe o WhatsApp Business (ícone verde com B) e configure com um número exclusivo. " +
          "Pode ser um chip pré-pago novo.\n\n" +
          "Importante: não use seu número pessoal. Esse número será a linha direta da operação.\n\n" +
          "No WhatsApp Business → Configurações → Perfil comercial, preencha:\n" +
          "- Foto: logo da Maxi Massas\n" +
          "- Nome: Maxi Massas [Sua Cidade]\n" +
          "- Categoria: Restaurante\n" +
          "- Descrição: Massas artesanais congeladas prontas em minutos!\n" +
          "- Endereço e horário de funcionamento",
        destinos: [],
      },
      {
        id: "whatsapp_etiquetas",
        tipo: "dica",
        titulo: "Criar as 5 etiquetas",
        resumo: "Nunca comprou, Novo, Voltou, Fiel e Sumido.",
        texto:
          "Crie 5 etiquetas no WhatsApp Business. São as mesmas marcas que aparecem em Meus Clientes:\n\n" +
          "⚪ Nunca comprou — conversou, mas ainda não comprou.\n" +
          "🟢 Novo — comprou 1 vez.\n" +
          "🔵 Voltou — comprou de novo (2 a 4 vezes).\n" +
          "🟡 Fiel — 5 compras ou mais.\n" +
          "🔴 Sumido — mais de 30 dias sem comprar. Hora de chamar!",
        destinos: [],
      },
      {
        id: "videos_treinamento",
        tipo: "material",
        titulo: "Vídeos de treinamento",
        resumo: "WhatsApp, Meta e robô, em vídeos curtos.",
        texto:
          "No Drive, pasta \"1. Configurações\":\n" +
          "1. WhatsApp Business: conectar, capa e descrição, catálogo (3 vídeos)\n" +
          "2. Meta Business Suite: visão geral, menu e Planner (4 vídeos)\n\n" +
          "O vídeo do robô vendedor fica na mesma pasta.\n\n" +
          "Pode assistir no seu ritmo!",
        destinos: [
          { tipo: "drive", href: DRIVE_VIDEOS_TREINAMENTO, rotulo: "Vídeos de WhatsApp e Meta" },
          { tipo: "drive", href: DRIVE_ROBO, rotulo: "Vídeo do robô vendedor" },
        ],
      },
      {
        id: "vendedor",
        tipo: "auto",
        titulo: "Preencher o Meu robô",
        resumo: "Unidade, entrega, pagamento, nome da atendente e respostas.",
        texto:
          "É o que faz o robô atender seus clientes. No Meu robô são 5 passos, e o botão Continuar salva e leva ao próximo:\n" +
          "- sua unidade (nome e endereço)\n" +
          "- entrega e retirada (horários e raio)\n" +
          "- pagamento (e a chave Pix)\n" +
          "- nome da atendente\n" +
          "- conferir como o robô vai responder\n\n" +
          "Referência da rede: o raio de entrega mais comum fica entre 15 e 25 km e o pedido mínimo, perto de R$ 30. " +
          "Dá para aceitar vale-refeição no passo do pagamento.",
        destinos: [{ tipo: "app", href: "/FranchiseSettings?de=primeiros-passos", rotulo: "Abrir Meu robô" }],
      },
      {
        id: "cardapio",
        tipo: "auto",
        titulo: "Gerar o cardápio do robô",
        resumo: "O app monta o cardápio com os seus produtos e preços. Um toque e o robô já usa.",
        texto:
          "O cardápio é a imagem que o robô manda ao cliente. O app monta para você, com os produtos e os preços do seu Estoque, o seu WhatsApp e o link do cardápio digital.\n\n" +
          '1. Toque no botão abaixo: abre o Meu robô na aba Vendedor\n' +
          '2. Em "Cardápio que o robô manda", toque em "Gerar cardápio"\n' +
          '3. Confira a prévia e toque em "Usar no robô"\n\n' +
          "Dá também para baixar a imagem (para mandar no WhatsApp) ou o PDF (para imprimir). Mudou preço no Estoque? Gere de novo.",
        destinos: [
          { tipo: "app", href: "/FranchiseSettings?etapa=4&de=primeiros-passos", rotulo: "Gerar cardápio" },
        ],
      },
      {
        id: "catalogo_whatsapp",
        tipo: "dica",
        titulo: "Montar o catálogo do WhatsApp igual ao painel",
        resumo: "O robô lê o carrinho: nome com peso e preço iguais ao painel.",
        texto:
          "O cliente pode montar o pedido no carrinho do catálogo e enviar. O robô lê cada item e confere com o seu painel (Estoque). Por isso:\n\n" +
          "1. Nome igual ao do painel, com o peso (ex.: Canelone 4 Queijos - 700g; Rondelli: Rolo 700g ou Fatiado 500g)\n" +
          "2. Preço igual ao do painel. Mudou lá, muda no catálogo no mesmo dia\n" +
          "3. Só produto que está no painel. Pão de queijo, molho, bebida: cadastre no painel primeiro\n" +
          "4. Nada de item informativo (\"Cardápio\", \"Consulte a entrega\", nome de pessoa): aparece ao cliente como R$ 0,00\n" +
          "5. Carrinho ligado nas configurações do catálogo\n" +
          "6. Foto de cada item: a do pacote em fundo branco, uma por sabor (pasta \"Fotos dos pacotes\", link abaixo)\n\n" +
          "Jeito mais rápido: copie o catálogo de Campinas Proost Souza (link no guia), trocando só o preço pelo do seu painel. O guia tem o passo a passo, a lista oficial de nomes e o checklist.",
        destinos: [
          { tipo: "drive", href: DRIVE_CATALOGO_ROBO, rotulo: "Guia do catálogo (passo a passo)" },
          { tipo: "drive", href: DRIVE_VIDEOS_TREINAMENTO, rotulo: "Vídeo do catálogo" },
          { tipo: "drive", href: DRIVE_FOTOS_EMBALAGEM, rotulo: "Fotos dos pacotes" },
        ],
      },
      {
        id: "robo_respondeu",
        tipo: "auto",
        titulo: "Conectar o WhatsApp e testar",
        resumo: "De outro celular, mande “oi” e peça um produto.",
        texto:
          "Envie uma mensagem de outro celular para o número do WhatsApp Business. O robô deve responder automaticamente. " +
          "Verifique se a saudação, cardápio e informações estão corretos.\n\n" +
          "Se algo estiver errado, ajuste no Meu robô, no app.",
        destinos: [{ tipo: "app", href: "/FranchiseSettings?de=primeiros-passos", rotulo: "Ajustar no Meu robô" }],
      },
      {
        id: "p_whatsapp_ok",
        tipo: "confirmacao",
        titulo: "Meu WhatsApp Business está pronto (perfil e etiquetas)",
        resumo: "Toque quando o perfil e as etiquetas estiverem prontos.",
        texto: "Confirme quando o perfil comercial e as 5 etiquetas estiverem prontos no seu WhatsApp Business.",
        destinos: [],
      },
    ],
    maxi: [
      { id: "maxi_redes", nome: "Criar Facebook e Instagram e ligar ao WhatsApp" },
      {
        id: "maxi_grupo",
        nome: "Colocar no grupo das franquias",
        sub: "depois que o WhatsApp da unidade estiver pronto",
      },
      {
        id: "maxi_validacao",
        nome: "Validar o robô com um pedido de teste",
        sub:
          "Alguém da equipe Maxi manda mensagem como se fosse cliente e faz um pedido de teste com você.",
      },
    ],
  },

  {
    id: "espaco",
    numero: 4,
    titulo: "Seu espaço e a chegada do pedido",
    tarefas: [
      {
        id: "freezer",
        tipo: "dica",
        titulo: "Freezer na temperatura certa",
        resumo: "A -18 °C, com termômetro, em lugar ventilado.",
        texto:
          "Recomendamos um freezer horizontal de 540 litros — é o tamanho ideal para o estoque inicial. Freezer vertical também funciona!\n\n" +
          "Mantenha sempre em -18°C ou menos. Produto descongelado = produto perdido.\n\n" +
          "Dicas:\n" +
          "• Deixe espaço entre os produtos para o ar circular\n" +
          "• Posicione o freezer em local ventilado, longe do sol\n" +
          "• Organize por categoria (Massas | Molhos | Outros) para achar tudo rápido\n" +
          "• Tenha um termômetro para conferir a temperatura",
        destinos: [],
      },
      {
        id: "organizacao_fifo",
        tipo: "dica",
        titulo: "Organizar por categoria e usar FIFO",
        resumo: "Separe por tipo; os mais antigos ficam na frente.",
        texto:
          "Organize por categoria: Massas | Molhos | Outros.\n\n" +
          "No app, o estoque já separa os tipos (Canelone, Rondelli, Nhoque, etc.) em abas — aqui no freezer, basta agrupar por categoria geral.\n\n" +
          "Use o sistema FIFO: Primeiro que Entra, Primeiro que Sai (produtos mais antigos na frente).",
        destinos: [],
      },
      {
        id: "sacolas",
        tipo: "material",
        titulo: "Sacolas e embalagens",
        resumo: "Sacola boca de palhaço, 30×40 ou 35×45, com o adesivo da Maxi.",
        texto:
          "Use sacolas Boca de Palhaço, 30×40 ou 35×45. A cor e o modelo ficam por sua conta.\n\n" +
          "Compre aos poucos, no Mercado Livre ou numa loja de embalagens da sua cidade, para não " +
          "ficar com muito volume parado. No Drive estão fotos de exemplo e o contato de um fornecedor, se preferir.\n\n" +
          "Adesivo \"Seu pedido chegou!\": imprima o modelo pronto em papel adesivo (9 por folha A4), " +
          "cole na sacola e escreva o nome do cliente no espaço branco.\n\n" +
          "Dica: coloque um panfleto ou cartão de visita na sacola — gera indicações!",
        destinos: [
          { tipo: "pdf", href: "/materiais/adesivo-seu-pedido-chegou.pdf", rotulo: "Baixar o adesivo" },
          { tipo: "drive", href: DRIVE_SACOLA, rotulo: "Ver exemplos e fornecedor" },
        ],
      },
      {
        id: "produtos",
        tipo: "dica",
        titulo: "Conheça os 28 produtos e prove pelo menos 3",
        resumo: "Conheça o cardápio para indicar com segurança.",
        texto:
          "São 28 produtos em 8 categorias. Você vai se apaixonar!\n\n" +
          "- Canelone (700g): 4 Queijos, Brócolis/Muss., Frango/Requeijão, Presunto/Muss.\n" +
          "- Conchiglione (700g): 4 Queijos, Brócolis/Muss., Presunto/Muss., Frango/Requeijão\n" +
          "- Rondelli (700g): 4 Queijos, Brócolis/Muss., Frango/Requeijão, Presunto/Muss.\n" +
          "- Rondelli Fatiado (500g): 4 Queijos, Presunto/Muss.\n" +
          "- Sofioli (700g): 4 Queijos, Brócolis/Muss., Presunto/Muss., Frango/Requeijão\n" +
          "- Nhoque: Batata 1kg, Batata 500g, Recheado 4Q, Muss., P&M, Calabresa (700g)\n" +
          "- Massas Base: Lasanha 500g, Pastel 1kg, Pastel 500g\n" +
          "- Molho: Sugo 250g\n\n" +
          "Dica: experimente cada um para falar com propriedade pros clientes!\n\n" +
          "A melhor forma de vender é conhecer o produto de verdade. Escolha pelo menos 3 sabores diferentes, " +
          "prepare em casa e prove. Você vai ver como é fácil — pronto em minutos!",
        destinos: [],
      },
      {
        id: "preco_venda",
        tipo: "dica",
        titulo: "Conferir o preço de venda",
        resumo: "Já vem com o dobro do custo; ajuste se quiser.",
        texto:
          "Seus preços de revenda já vêm pré-configurados com margem de 100% sobre o custo (preço de venda = custo x 2). " +
          "Confira e ajuste se necessário em Gestão → Estoque.\n\n" +
          "As quantidades ficam zeradas até o seu pedido chegar, e não precisa digitar nada: quando a Maxi marca o pedido como Entregue, os produtos entram sozinhos no estoque. Até lá, cada produto mostra o que está a caminho.",
        destinos: [{ tipo: "app", href: "/Gestao?tab=estoque&de=primeiros-passos", rotulo: "Abrir Estoque" }],
      },
      {
        id: "p_espaco_ok",
        tipo: "confirmacao",
        titulo: "Meu espaço está pronto",
        resumo: "Toque quando freezer, organização e sacolas estiverem prontos.",
        texto: "Confirme quando o freezer, a organização e as sacolas estiverem prontos.",
        destinos: [],
      },
      {
        id: "freezer_ligado",
        tipo: "dica",
        titulo: "Freezer ligado e frio",
        resumo: "Ligue o freezer antes de o pedido chegar.",
        texto: "Freezer ligado e a -18 °C antes de o pedido chegar (em até 10 dias depois do fechamento de domingo).",
        destinos: [],
      },
      {
        id: "pedido_entregue",
        tipo: "auto",
        titulo: "Pedido entregue",
        resumo: "A equipe Maxi marca na entrega e o estoque entra sozinho.",
        texto: "A equipe Maxi marca na entrega e os produtos entram no seu estoque.",
        destinos: [{ tipo: "app", href: "/Gestao?tab=estoque&de=primeiros-passos", rotulo: "Abrir Estoque" }],
      },
      {
        id: "p_pedido_ok",
        tipo: "confirmacao",
        titulo: "Conferi o pedido",
        resumo: "Confira quantidades, embalagem e validade.",
        texto:
          "Quando o pedido chegar, confira:\n" +
          "- as quantidades;\n" +
          "- se está bem embalado e congelado;\n" +
          "- as datas de validade.\n\n" +
          "Se algo vier errado, tire foto e avise a equipe Maxi. Você só paga depois de conferir, pelo PIX.",
        destinos: [{ tipo: "app", href: "/Gestao?tab=reposicao&de=primeiros-passos", rotulo: "Ver meu pedido" }],
      },
    ],
    maxi: [],
  },

  {
    id: "lancamento",
    numero: 5,
    titulo: "Lançamento e primeira venda",
    tarefas: [
      {
        id: "meta_business",
        tipo: "material",
        titulo: "Aprender o Meta Business Suite",
        resumo: "Quatro vídeos curtos sobre posts e anúncios.",
        texto:
          "No Drive tem uma pasta com vídeos tutoriais do Meta Business Suite. Assista na ordem:\n\n" +
          "1. Meta Business Suite — visão geral da ferramenta\n" +
          "2. Menu Lateral — onde fica cada coisa\n" +
          "3. Planner — como agendar seus posts\n" +
          "4. Planner Reforço — dicas extras para programar conteúdo\n\n" +
          "Depois de assistir, acesse business.facebook.com e explore:\n" +
          "- Alcance (quantas pessoas viram seus posts)\n" +
          "- Engajamento (curtidas, comentários)\n" +
          "- Resultados dos anúncios (leads, custo por lead)",
        destinos: [{ tipo: "drive", href: DRIVE_META_BUSINESS, rotulo: "Assistir vídeos tutoriais" }],
      },
      {
        id: "posts_do_mes",
        tipo: "material",
        titulo: "Programar o primeiro mês de posts",
        resumo: "Artes prontas do mês, no app e no Drive.",
        texto:
          "Você tem dois lugares com artes prontas:\n\n" +
          "📱 Marketing no app — aqui ficam as postagens do mês atual. Abra, baixe e poste!\n\n" +
          "📁 Drive Artes Redes Sociais — banco completo com todo o acervo:\n" +
          "- Artes por ano (2023 a 2026) — posts de meses anteriores\n" +
          "- Postagens Neutras — servem para qualquer época\n" +
          "- Reels Neutros — vídeos curtos para Instagram\n" +
          "- Destaques do Instagram — capas para organizar seu perfil\n" +
          "- Cardápio digital — artes para divulgar o seu link e a capa do destaque Cardápio\n" +
          "- Stories Feedback — modelos de stories com depoimentos\n" +
          "- Vídeos Influencer — conteúdo com influenciadores\n\n" +
          "Rotina: todo mês, abra o Marketing no app, baixe as artes novas e agende no Planner do Meta Business Suite.",
        destinos: [
          { tipo: "app", href: "/Marketing?de=primeiros-passos", rotulo: "Postagens do mês" },
          { tipo: "drive", href: DRIVE_POSTAGENS, rotulo: "Acervo completo (Drive)" },
        ],
      },
      {
        // 11/12/2026 (Nelson): as unidades novas de dez/2026 não ligavam o cardápio sozinhas.
        // Feita = cardapio_digital_ativo + cardapio_link_bio_em (o "Já coloquei" do painel).
        id: "cardapio_digital",
        tipo: "auto",
        titulo: "Ligar o Cardápio digital e pôr o link na bio",
        resumo: "O cliente monta o pedido sozinho por um link seu.",
        texto:
          "O Cardápio digital é uma página com os seus produtos, preços e o seu WhatsApp. O cliente escolhe, monta o pedido e ele chega pronto no seu WhatsApp.\n\n" +
          "1. Abra o Cardápio digital no app.\n" +
          "2. Resolva o que ele pedir (estoque com preço, horários, pagamento, frete) e ligue.\n" +
          "3. Copie o seu link e cole na bio do Instagram e no perfil do Google.\n" +
          "4. Volte ao painel do cardápio e toque em \"Já coloquei\".",
        destinos: [
          { tipo: "app", href: "/CardapioDigital?de=primeiros-passos", rotulo: "Abrir o Cardápio digital" },
          { tipo: "drive", href: DRIVE_CARDAPIO_ARTES, rotulo: "Artes do cardápio digital (Drive)" },
        ],
      },
      {
        id: "avise_conhecidos",
        tipo: "dica",
        titulo: "Avise seus conhecidos",
        resumo: "Conte que a unidade abriu e poste no status.",
        texto: "Avise conhecidos e poste as artes no status do WhatsApp. Com o Cardápio digital ligado, use as artes prontas dele: o seu link vai na legenda do status e na bio do Instagram.",
        destinos: [{ tipo: "drive", href: DRIVE_CARDAPIO_ARTES, rotulo: "Artes do cardápio digital (Drive)" }],
      },
      {
        id: "primeira_venda",
        tipo: "auto",
        titulo: "Lançar a primeira venda",
        resumo: "Lance pelo botão Nova venda e vincule o cliente.",
        texto:
          "Lance pelo botão Nova venda e vincule o cliente: é assim que a lista Quem chamar hoje começa a funcionar.",
        destinos: [{ tipo: "app", href: "/Vendas?action=nova-venda&de=primeiros-passos", rotulo: "Lançar venda" }],
      },
    ],
    maxi: [
      { id: "maxi_anuncios", nome: "Ligar os anúncios", sub: "na semana da entrega" },
    ],
  },
];
