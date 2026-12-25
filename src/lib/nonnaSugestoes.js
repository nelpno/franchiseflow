// O que a Nonna sugere: as 4 perguntas de quando a conversa está vazia (mudam com a tela) e as 2 de continuação depois
// de cada resposta. Puro, sem IA: tirado do que as pessoas perguntam (log de dez/2026). Toda frase daqui precisa ter
// resposta nas ferramentas ou na base da Edge. Teste: node src/lib/nonnaSugestoes.test.mjs

const s = (icone, texto) => ({ icone, texto });

const ANALISE = s("trending_up", "Faz uma análise do meu mês");
const VENDI = s("point_of_sale", "Quanto eu vendi este mês?");
const ACABANDO = s("inventory_2", "O que está acabando no estoque?");
const PEDIDO = s("local_shipping", "Até quando posso fazer o pedido da semana?");
const MELHOR_DIA = s("event", "Qual o melhor dia da semana de venda?");
const CHEGA = s("local_shipping", "Que dia chega o meu pedido?");
const DESLIGAR = s("smart_toy", "Como desligo o robô?");
const MENOS = s("trending_down", "O que eu vendo menos?");
const ANUNCIO = s("campaign", "Como foi meu anúncio este mês?");
const SUMIU = s("chat", "Me escreve uma mensagem para quem sumiu");

const DA_FRANQUEADA = {
  padrao: [VENDI, ANALISE, ACABANDO, PEDIDO],
  inicio: [ANALISE, VENDI, MELHOR_DIA, ACABANDO],
  ajuda: [ANALISE, DESLIGAR, CHEGA, PEDIDO],
  vendas: [
    VENDI,
    s("payments", "Quanto tenho a receber?"),
    s("check_circle", "Como marco que recebi o Pix de uma venda?"),
    s("local_shipping", "Como chamo o Uber para uma entrega?"),
  ],
  gestao: [ANALISE, s("payments", "Quanto sobrou este mês?"), s("bar_chart", "Como foi meu faturamento nos últimos 6 meses?"), MENOS],
  estoque: [ACABANDO, s("inventory_2", "Quanto vale meu estoque?"), MENOS, s("restaurant_menu", "Por que um produto não aparece no cardápio?")],
  reposicao: [
    PEDIDO,
    s("help_outline", "Como a Reposição calcula o que pedir?"),
    CHEGA,
    s("local_shipping", "Quanto é o frete?"),
  ],
  clientes: [
    s("group", "Quantos clientes compraram este mês?"),
    s("refresh", "Quantos clientes voltaram a comprar?"),
    SUMIU,
    s("error_outline", "Posso mandar a mesma mensagem para todos?"),
  ],
  cardapio: [
    s("restaurant_menu", "Por que um produto não aparece no cardápio?"),
    s("sell", "Como crio um cupom de desconto?"),
    s("link", "Como ponho o cardápio no link da bio?"),
    s("chat", "Me escreve um post divulgando o cardápio"),
  ],
  robo: [
    DESLIGAR,
    s("schedule", "Como mudo os horários de entrega?"),
    s("event_busy", "Vou fechar uns dias. Como aviso o robô?"),
    s("help_outline", "O que fazer se o robô parar de responder?"),
  ],
  marketing: [
    ANUNCIO,
    s("campaign", "Me dá ideias para divulgar sem pagar anúncio"),
    s("chat", "Faz um texto de post para este fim de semana"),
    s("group", "Quantas pessoas o robô atendeu este mês?"),
  ],
  pagamentos: [
    s("receipt_long", "Que cobrança é essa da Equipe Digital Maxi?"),
    s("payments", "Como registro o pagamento da verba do anúncio?"),
    s("local_shipping", "Quando pago o pedido à fábrica?"),
    ANUNCIO,
  ],
};

const DA_EQUIPE = {
  comUnidade: [
    s("trending_up", "Faz uma análise do mês desta unidade"),
    s("bar_chart", "Quanto esta unidade vendeu nos últimos 6 meses?"),
    s("campaign", "Quanto ela gastou de anúncio e quanto custou cada comprador?"),
    s("inventory_2", "O que está acabando no estoque dela?"),
  ],
  semUnidade: [
    s("local_shipping", "Até quando a unidade pode fazer o pedido da semana?"),
    s("payments", "Quanto é o frete à fábrica?"),
    s("help_outline", "Como a Reposição calcula o que pedir?"),
    s("smart_toy", "Como o franqueado desliga o robô?"),
  ],
};

const TELAS = {
  "/": "inicio", "/dashboard": "inicio", "/vendas": "vendas", "/gestao": "gestao", "/minhaloja": "gestao",
  "/mycontacts": "clientes", "/cardapiodigital": "cardapio", "/franchisesettings": "robo", "/marketing": "marketing",
  "/pagamentos": "pagamentos", "/tutoriais": "ajuda",
};

export function chaveDaTela(pathname = "", search = "") {
  const rota = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  const tela = TELAS[rota] || "padrao";
  if (tela !== "gestao") return tela;
  const aba = new URLSearchParams(search).get("tab");
  return aba === "estoque" || aba === "reposicao" ? aba : "gestao";
}

export function sugestoesDaTela({ pathname, search, equipe = false, comUnidade = false } = {}) {
  if (equipe) return comUnidade ? DA_EQUIPE.comUnidade : DA_EQUIPE.semUnidade;
  return DA_FRANQUEADA[chaveDaTela(pathname, search)];
}

const CONTINUA = {
  texto: ["Faz uma versão mais curta", "Faz outra com uma ideia diferente"],
  analise: ["O que eu vendo menos?", "Me escreve uma mensagem para quem sumiu", "Qual o melhor dia da semana de venda?"],
  vendas: ["Como foi meu faturamento nos últimos 6 meses?", "Qual o melhor dia da semana de venda?", "Quantos clientes compraram este mês?"],
  resultado: ["Como foi meu faturamento nos últimos 6 meses?", "Faz uma análise do meu mês", "Como registro um gasto?"],
  estoque: ["O que eu vendo menos?", "Quanto vale meu estoque?", "Até quando posso fazer o pedido da semana?"],
  pedidos: ["Como a Reposição calcula o que pedir?", "Quanto é o frete?", "Até quando posso fazer o pedido da semana?"],
  anuncio: ["Quanto eu vendi este mês?", "Me dá ideias para divulgar sem pagar anúncio", "Quantas pessoas o robô atendeu este mês?"],
  clientes: ["Me escreve uma mensagem para quem sumiu", "Posso mandar a mesma mensagem para todos?", "Quanto eu vendi este mês?"],
  a_receber: ["Como marco que recebi o Pix de uma venda?", "Quanto eu vendi este mês?"],
  cardapio: ["Como crio um cupom de desconto?", "Me escreve um post divulgando o cardápio", "Por que um produto não aparece no cardápio?"],
  robo: ["Posso mudar as mensagens do robô?", "O que fazer se o robô parar de responder?", "Como mudo os horários de entrega?"],
  produto: ["Quantas pessoas serve um canelone?", "Quanto tempo a massa dura na geladeira?", "Qual massa posso vender para quem não come ovo?"],
  padrao: ["Faz uma análise do meu mês", "O que está acabando no estoque?", "Até quando posso fazer o pedido da semana?"],
};

// Para a equipe a unidade é "ela": sem a versão da equipe, o assunto cai no padrão da equipe.
const CONTINUA_EQUIPE = {
  texto: CONTINUA.texto,
  analise: ["O que ela vende menos?", "Qual o melhor dia da semana de venda dela?"],
  vendas: ["Quanto esta unidade vendeu nos últimos 6 meses?", "Quantos clientes compraram dela este mês?"],
  resultado: ["Quanto esta unidade vendeu nos últimos 6 meses?", "O que ela vende menos?"],
  estoque: ["O que ela vende menos?", "Quais foram os últimos pedidos dela à fábrica?"],
  anuncio: ["Quanto esta unidade vendeu nos últimos 6 meses?", "Faz uma análise do mês desta unidade"],
  clientes: ["Faz uma análise do mês desta unidade", "Qual o melhor dia da semana de venda dela?"],
  robo: ["Como o franqueado muda o horário de entrega?", "O que fazer se o robô da unidade parar de responder?"],
  cardapio: ["Por que um produto não aparece no cardápio?", "Como o franqueado cria um cupom de desconto?"],
  produto: ["Quantas pessoas serve um canelone?", "Quanto tempo a massa dura na geladeira?"],
  comUnidade: ["Faz uma análise do mês desta unidade", "O que está acabando no estoque dela?"],
  semUnidade: ["Até quando a unidade pode fazer o pedido da semana?", "Quanto é o frete à fábrica?"],
};

// Sem unidade escolhida só vale o tema que a base responde: os outros perguntariam por "ela" sem ter quem.
const SEM_PRECISAR_DE_UNIDADE = new Set(["texto", "robo", "cardapio", "produto"]);

const POR_FERRAMENTA = {
  vendas_do_mes: "vendas", vendas_mes_a_mes: "vendas", melhores_dias: "vendas", resultado_do_mes: "resultado",
  estoque: "estoque", mais_vendidos: "estoque", pedidos_fabrica: "pedidos", anuncio_do_mes: "anuncio",
  clientes_do_mes: "clientes", a_receber: "a_receber",
};
const POR_GUIA = {
  "robo-horarios": "robo", "robo-entrega": "robo", "robo-pagamento": "robo", "robo-cardapio": "robo",
  "reconectar-whatsapp": "robo", "testar-robo": "robo", "cardapio-digital": "cardapio", "pedido-fabrica": "pedidos",
  "repetir-pedido": "pedidos", "imprimir-pedido": "pedidos", "contar-estoque": "estoque", "mudar-preco": "estoque",
  "produto-proprio": "estoque", clientes: "clientes", "cadastrar-cliente": "clientes", resultado: "resultado",
  "lancar-gasto": "resultado", "verba-marketing": "anuncio", "como-funciona-anuncio": "anuncio", "venda-recebida": "a_receber",
};
const POR_PALAVRA = [
  [/alerg|lactose|gl[úu]ten|geladeira|descongel|quantas pessoas|uva.?passa/i, "produto"],
  [/rob[ôo]/i, "robo"], [/card[áa]pio|cupom|promo/i, "cardapio"], [/pedido|frete|f[áa]brica/i, "pedidos"],
  [/estoque/i, "estoque"], [/client/i, "clientes"], [/an[úu]ncio/i, "anuncio"],
];

function assunto({ pergunta = "", ferramentas = [], guias = [], temTexto = false }) {
  if (temTexto) return "texto";
  const lidas = [...new Set(ferramentas)];
  if (lidas.length >= 3) return "analise";
  if (lidas[0] === "estoque" && /card[áa]pio/i.test(pergunta)) return "cardapio";
  return POR_FERRAMENTA[lidas[0]]
    || POR_GUIA[guias.find((g) => POR_GUIA[g])]
    || POR_PALAVRA.find(([r]) => r.test(pergunta))?.[1]
    || null;
}

const igual = (t) => String(t).toLowerCase().replace(/[?.!\s]+$/, "").trim();

export function continuacoes({ pergunta, ferramentas, guias, temTexto, equipe = false, comUnidade = false, jaPerguntadas = [] } = {}) {
  const tema = assunto({ pergunta, ferramentas, guias, temTexto });
  const reserva = equipe ? CONTINUA_EQUIPE[comUnidade ? "comUnidade" : "semUnidade"] : CONTINUA.padrao;
  const cabe = !equipe || comUnidade || SEM_PRECISAR_DE_UNIDADE.has(tema);
  const doTema = (cabe && (equipe ? CONTINUA_EQUIPE : CONTINUA)[tema]) || [];
  const usadas = new Set(jaPerguntadas.map(igual));
  // Pedido de reescrever o texto vale de novo a cada texto novo.
  return [...new Set([...doTema, ...reserva])].filter((t) => tema === "texto" || !usadas.has(igual(t))).slice(0, 2);
}

// A Edge manda o texto pronto em linhas com "> ": vira quadro com o botão Copiar. Linha em branco no meio não parte o quadro.
export function blocosDaResposta(texto) {
  const blocos = [];
  for (const linha of String(texto || "").split("\n")) {
    const pronto = /^\s*>/.test(linha);
    const limpa = pronto ? linha.replace(/^\s*>[ \t]?/, "") : linha;
    const ultimo = blocos[blocos.length - 1];
    if (pronto && blocos.length >= 2 && !ultimo.linhas.join("").trim() && blocos[blocos.length - 2].tipo === "pronto") {
      const brancas = blocos.pop().linhas;
      blocos[blocos.length - 1].linhas.push(...brancas, limpa);
      continue;
    }
    const tipo = pronto ? "pronto" : "texto";
    if (ultimo?.tipo === tipo) ultimo.linhas.push(limpa);
    else blocos.push({ tipo, linhas: [limpa] });
  }
  return blocos.map((b) => ({ tipo: b.tipo, texto: b.linhas.join("\n").trim() })).filter((b) => b.texto);
}

export const textoParaCopiar = (texto) => String(texto || "").replace(/\*\*/g, "");
