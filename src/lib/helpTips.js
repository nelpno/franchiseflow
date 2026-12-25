// Textos do "?" (HelpTip) nos campos que geram dúvida (Fase 4, 26/09/2026).
// Cada texto descreve o que o robô FAZ hoje, conferido no prompt LIVE do V5 (`aRBzPABwrjhWCPvq`,
// versão de 25/09) e no código: provas em `.tmp/onda2/conferencia-textos.md`.
// Mudou o prompt ou a regra? Mude o texto junto. Travas: `node src/lib/guiasAjuda.test.mjs`.

export const HELP_TIPS = {
  pedidoMinimo: {
    titulo: "Pedido mínimo (entrega e retirada)",
    texto:
      "Valor mínimo de qualquer pedido, entrega ou retirada. O robô e o cardápio não fecham pedido abaixo dele. Deixe em branco se não houver mínimo.",
    exemplo: "Preencha 50 para um pedido mínimo de R$ 50.",
  },
  taxaEntrega: {
    titulo: "Taxa de entrega",
    texto:
      "É o frete que o robô soma ao total do pedido. Antes de falar o valor, ele calcula a distância até o endereço do cliente (rua, número e bairro). Valor único vale para qualquer distância; Por distância cobra pela faixa de km; Grátis faz o robô dizer que a entrega é sem taxa.",
    exemplo: "Produtos de R$ 50 com frete de R$ 8: o cliente paga R$ 58.",
  },
  horarioCorte: {
    titulo: "Pedidos até",
    texto:
      "Até que horas o pedido ainda sai no mesmo dia. Depois desse horário o robô continua atendendo: anota o pedido e combina a entrega para o próximo horário de entrega da unidade. Sem horário escolhido, vale até o fim do horário de entrega.",
    exemplo: "Entrega das 18h às 21h, pedidos até 17h: quem pede às 17h30 recebe no próximo dia de entrega.",
  },
  // 06/11/2026: duas unidades tentaram dar frete grátis por condomínio escrevendo em Promoções ativas. Com o frete
  // calculado o motor de pagamento não aceita frete grátis com condição de lugar vinda da promoção (cobra o frete
  // cotado e avisa a unidade: `pagamentoFreteGratisPromocao` em bots/vendedor/scripts/assets/pagamento.js). O lugar
  // certo é a lista de bairros (motor `cota-frete.js`: casa o nome no endereço que o cliente escreve, sem o prefixo
  // "Condomínio/Residencial/Jardim", e vale em qualquer dia e além do raio).
  bairrosTaxaPropria: {
    titulo: "Bairro ou condomínio com preço próprio",
    texto:
      "Para dar frete grátis ou cobrar outro valor num lugar: toque em \"Adicionar bairro\", escreva o nome, toque em Enter e ponha o valor (R$ 0 é grátis). Vale em todo dia de entrega. Outro preço num dia (ex.: R$ 10 na semana e R$ 12 no domingo)? Toque em \"Um dia com horário ou preço diferente\" e escolha o dia: o preço de cada bairro aparece ali para mudar. Atende o bairro só em alguns dias? Toque em \"Só entrega em alguns dias?\", na linha dele. O robô procura esse nome no endereço que o cliente escreve, então cadastre o condomínio do jeito que o cliente fala. Se o cliente costuma mandar só a rua e o bairro, cadastre o bairro também: aí a taxa vale para o bairro inteiro. Depois confira no Teste rápido, em Bairro do cliente.",
    exemplo: "Villa Verona com R$ 0: quem escreve \"Condomínio Villa Verona\" no endereço recebe sem frete.",
  },
  freteBairroSemCalculado: {
    titulo: "Frete grátis ou taxa diferente num bairro",
    texto:
      "Taxa por bairro ou condomínio, inclusive grátis, só funciona com o frete calculado ligado na unidade. Fale com o suporte para ligar: aí aparece nesta etapa o quadro Bairros com preço próprio, onde você cadastra o nome e o valor. Não escreva isso em Promoções ativas: ali o robô não confere o frete e pode cobrar errado.",
    exemplo: "Entrega grátis num condomínio: peça ao suporte o frete calculado e cadastre o condomínio com R$ 0.",
  },
  vendedorVaiDizer: {
    titulo: "O vendedor vai dizer",
    texto:
      "É uma prévia, não um campo para escrever. O app monta essa frase com os dias, o horário de entrega, o limite para pedir e a taxa que você preencheu. Para mudar a frase, mude esses campos: ela muda na hora.",
    exemplo: "Trocou a taxa para Grátis: a prévia passa a dizer que a entrega é sem taxa.",
  },
  promocoes: {
    titulo: "Promoções ativas",
    texto:
      "Só oferta: combo, brinde ou desconto, com o preço certo. O robô oferece uma vez por conversa. Frete grátis por valor do pedido pode ficar aqui. Não servem aqui: frete por bairro ou condomínio e horário (aba Entrega e retirada), endereço e ponto de referência (aba Sua unidade) e ingrediente (o robô já tem os das massas da Maxi). Acabou a promoção? Apague o texto.",
    exemplo: "Combo: 1 Canelone 4 Queijos 700g + 1 Molho 500g por R$ 74,90. Ou: Frete grátis nas compras acima de R$ 100.",
  },
  // 06/11/2026 (pedido da Bárbara, Jd. Santa Maria): o robô lê horario_especial no Customer Context (status, próximo
  // horário aberto e PRÓXIMOS DIAS por DATA), no frete calculado (Cota Frete) e na trava da data do pedido (Prepare Sale
  // Data). Fechado não dispensa o cliente: a regra do prompt anota o pedido para o próximo dia aberto.
  horarioEspecial: {
    titulo: "Horário especial",
    texto:
      "Para um dia ou período fora do normal: feriado, viagem, evento. Vale só nessas datas: o horário da semana não muda e, depois da data, o especial some sozinho. Fechado: o robô não oferece esse dia, e quem pede para ele recebe outro dia aberto. Horário diferente: nesses dias o robô usa só o horário novo (pode ser um dia ou vários dias seguidos). Vale para entrega, retirada ou as duas. O motivo é opcional: com ele, o robô conta ao cliente por que o horário mudou (feriado, férias, evento externo), para ele saber que é só nessas datas. Não escreva horário em Promoções ativas.",
    exemplo: "Sexta 06/11 com horário diferente das 9h às 15h, motivo Evento externo: nessa sexta o robô diz que fecha às 15h porque a unidade está num evento; na sexta seguinte volta ao normal.",
  },
  // 06/11/2026: a linha vai no texto fixo da confirmação do pedido (EnviaPedidoFechado › Prepare Sale Data), só quando
  // o cliente não tinha compra na unidade (customerIntel.compras = 0). O modelo não vê; o prompt não mudou.
  instagramLoja: {
    titulo: "Instagram da loja",
    texto:
      "Só o nome do perfil, sem @. O robô põe o link do seu Instagram no fim da confirmação do pedido, só na primeira compra de cada cliente com a unidade. Vazio, a linha não sai.",
    exemplo: "Com maximassas.jdsantamaria, a confirmação termina com: Siga a gente no Instagram: instagram.com/maximassas.jdsantamaria",
  },
  verbaMarketing: {
    titulo: "Verba do anúncio",
    texto:
      "É o dinheiro dos anúncios da sua unidade, à parte do pacote mensal (sem fundo de marketing). O mínimo da sua unidade aparece neste quadro. Do valor pago, 14% ficam em impostos e taxas. Nos últimos 5 dias do mês, o registro já vale para o mês seguinte. Confirmada quer dizer que a Maxi conferiu o pagamento; a campanha é colocada no ar depois.",
    exemplo: "De R$ 200 pagos, R$ 172 vão para o anúncio.",
  },
  formaPagamento: {
    titulo: "Formas de pagamento",
    texto:
      "Marque o que você aceita em cada modalidade. Na entrega o robô só aceita o que está marcado em Entrega; na retirada, só o que está em Retirada. Crédito, débito e aproximação são na maquininha, na hora: marque em Entrega só se o entregador leva a maquininha. Pix e link são pagos antes: o robô pede o comprovante e só fecha o pedido depois de recebê-lo. Vale-refeição e vale-alimentação são separados: marque só o que o seu CNPJ aceita, e as bandeiras logo abaixo.",
    exemplo: "Crédito marcado só em Retirada e Link em Entrega: na entrega o robô oferece o cartão pelo link, pago antes.",
  },
  // 24/12/2026: os seis abaixo eram parágrafos inteiros dentro das chaves do Meu robô › Pagamento e Vendedor.
  pixNaEntrega: {
    titulo: "Pix pago na entrega",
    texto:
      "Ligado, quem quer pagar o Pix só quando receber fecha o pedido com o robô na hora, sem chave antes e sem comprovante. O pedido entra em Vendas como a receber e você cobra na entrega. Quem quiser pagar antes continua recebendo a chave. Vale também na retirada. Desligado, o robô pede o Pix antes de a entrega sair.",
    exemplo: "\"Posso fazer o Pix quando chegar?\" Ligado, o robô aceita e fecha o pedido. Desligado, ele manda a chave e espera o comprovante.",
  },
  pagarNaRetirada: {
    titulo: "Quando paga quem retira",
    texto:
      "Antes de buscar: no Pix, o cliente paga e manda o comprovante antes; dinheiro e cartão, quando buscar. Na hora da retirada: o robô fecha o pedido para o dia escolhido sem pedir comprovante, inclusive no Pix. O pedido entra em Vendas como a receber e você cobra quando o cliente buscar. Se ele sumir, exclua a venda. A entrega não muda.",
    exemplo: "Pedido para buscar na sexta: com Na hora da retirada, ele já fica fechado e o cliente paga na sexta.",
  },
  pixNoCardapio: {
    titulo: "Código Pix no cardápio",
    texto:
      "Quem escolhe retirada e Pix no cardápio digital vê o botão Copiar código Pix, com o valor do pedido preenchido e o nome de quem recebe. O cliente paga e manda o comprovante no WhatsApp; o robô confere o valor. Para o cliente é opcional: quem não copiar paga como sempre. A sua chave Pix fica dentro do código. A entrega não muda.",
    exemplo: "Pedido de R$ 74,90 para retirar: o cliente copia o código, cola no banco e o valor já aparece certo.",
  },
  reservaOutroDia: {
    titulo: "Para outro dia, paga no dia",
    texto:
      "Ligado, quando o cliente pede para outro dia (até 14 dias à frente, só em dia que você atende), o robô fecha o pedido sem cobrar na hora. Ele entra em Vendas como a receber, na data da entrega, e o resumo chega no seu WhatsApp. O cliente paga na entrega ou na retirada; no Pix, paga no dia. Desligado, para outro dia o robô só fecha sem cobrar se for em dinheiro ou cartão; no Pix, o cliente paga hoje. Se o cliente sumir, exclua a venda em Vendas.",
    exemplo: "Hoje é terça e o cliente quer para sábado, no Pix. Ligado, ele paga no sábado. Desligado, ele paga hoje.",
  },
  taxaPorBandeira: {
    titulo: "Taxa do crédito por bandeira",
    texto:
      "Para quem a maquininha cobra diferente em cada bandeira. Na venda no crédito, você toca na bandeira e a taxa certa já entra. O robô continua usando a taxa do Crédito.",
    exemplo: "Visa 3,2% e Elo 4,1%: na venda, tocar em Elo põe a taxa de 4,1%.",
  },
  numerosBloqueados: {
    titulo: "Quem o robô não responde",
    texto:
      "Para quem não é cliente: fornecedor, maquininha, banco, família. O robô para de responder esse número na hora e você continua conversando normalmente. Pode digitar com ou sem o 9. Para ele voltar a responder, toque em Liberar.",
    exemplo: "Bloqueou o fornecedor: ele escreve no WhatsApp da unidade e só você responde.",
  },
};
