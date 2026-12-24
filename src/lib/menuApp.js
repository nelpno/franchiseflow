// Menu do app: dado puro e funções puras (testadas em menuApp.test.mjs). O Layout só desenha.

const PAPEIS_DA_EQUIPE = ["admin", "manager", "customer_success"];

export const ehEquipe = (role) => PAPEIS_DA_EQUIPE.includes(role);

const ITENS = {
  hoje: { id: "hoje", titulo: "Hoje", url: "/Dashboard", icone: "wb_sunny" },
  inicio: { id: "inicio", titulo: "Início", url: "/Dashboard", icone: "wb_sunny" },
  pedidos: { id: "pedidos", titulo: "Pedidos", url: "/PurchaseOrders", icone: "local_shipping", contador: "pedidos_para_confirmar" },
  // A ficha (/Unidade) é a 2ª tela de Unidades: acende o mesmo item.
  unidades: { id: "unidades", titulo: "Unidades", url: "/Unidades", icone: "home_work", tambem: ["/Unidade"] },
  mural: { id: "mural", titulo: "Mural do CS", curto: "Mural", url: "/CustomerSuccess", icone: "view_kanban" },
  canais: { id: "canais", titulo: "Canais de venda", url: "/CanaisVenda", icone: "query_stats", prefetch: true },
  financeiro: { id: "financeiro", titulo: "Financeiro", url: "/Financeiro", icone: "account_balance" },
  marketing: { id: "marketing", titulo: "Marketing", url: "/Marketing", icone: "campaign", contador: "marketing_a_confirmar" },
  cadastro: { id: "cadastro", titulo: "Cadastro e convites", url: "/Franchises", icone: "group" },
  robos: { id: "robos", titulo: "Robôs das unidades", url: "/FranchiseSettings", icone: "settings" },
  ajuda: { id: "ajuda", titulo: "Ajuda", url: "/Tutoriais", icone: "help_outline" },
  primeiros: { id: "primeiros", titulo: "Primeiros passos", url: "/Onboarding", icone: "rocket_launch" },
  vendas: { id: "vendas", titulo: "Vendas", url: "/Vendas", icone: "point_of_sale" },
  clientes: { id: "clientes", titulo: "Meus Clientes", url: "/MyContacts", icone: "people" },
  // Estoque e Gestão são a mesma rota: a aba decide quem acende.
  estoque: { id: "estoque", titulo: "Estoque", url: "/Gestao?tab=estoque", icone: "package_2", abas: ["estoque", "reposicao"] },
  gestao: { id: "gestao", titulo: "Gestão", url: "/Gestao", icone: "bar_chart", excetoAbas: ["estoque", "reposicao"] },
  cardapio: { id: "cardapio", titulo: "Cardápio digital", url: "/CardapioDigital", icone: "restaurant_menu" },
  robo: { id: "robo", titulo: "Meu robô", url: "/FranchiseSettings", icone: "smart_toy" },
  pagamentos: { id: "pagamentos", titulo: "Pagamentos", url: "/Pagamentos", icone: "payments" },
  novaVenda: { id: "nova-venda", titulo: "Nova venda", url: "/Vendas?action=nova-venda", icone: "add", destaque: true },
};

const pegar = (ids) => ids.map((id) => ITENS[id]);

// Menu por papel, na ordem do uso medido em 30 dias (24/12/2026).
const EQUIPE = {
  admin: {
    principal: ["hoje", "pedidos", "unidades", "mural", "canais", "financeiro", "marketing"],
    configurar: ["cadastro", "robos"],
    barra: ["hoje", "pedidos", "unidades", "mural"],
  },
  manager: {
    principal: ["mural", "unidades", "canais", "hoje", "financeiro", "pedidos", "marketing"],
    configurar: ["cadastro", "robos"],
    barra: ["mural", "unidades", "hoje", "pedidos"],
  },
  customer_success: {
    principal: ["mural", "unidades", "canais", "hoje"],
    configurar: [],
    barra: ["mural", "unidades", "hoje"],
  },
};

/**
 * { grupos: [{ titulo, itens }], rodape, barra }.
 * `celular` = o menu aberto pelo "Mais": não repete o que já está na barra de baixo.
 */
export function menuPara({ role, trilhaAtiva = false, cardapioDigital = false, celular = false }) {
  let grupos;
  let rodape = [];
  let barra;

  if (ehEquipe(role)) {
    const papel = EQUIPE[role];
    grupos = [
      { titulo: null, itens: pegar(papel.principal) },
      { titulo: "Configurar", itens: pegar(papel.configurar) },
    ];
    rodape = pegar(["ajuda"]);
    barra = pegar(papel.barra);
  } else {
    grupos = [
      { titulo: null, itens: trilhaAtiva ? pegar(["primeiros"]) : [] },
      { titulo: "Dia a dia", itens: pegar(["inicio", "vendas", "clientes", "estoque", "gestao"]) },
      { titulo: "Vender mais", itens: pegar(cardapioDigital ? ["cardapio", "robo", "marketing"] : ["robo", "marketing"]) },
      { titulo: "Minha conta", itens: pegar(["pagamentos", "ajuda"]) },
    ];
    barra = pegar(["inicio", "vendas", "novaVenda", "estoque"]);
  }

  if (celular) {
    const naBarra = new Set(barra.map((i) => i.id));
    grupos = grupos.map((g) => ({ ...g, itens: g.itens.filter((i) => !naBarra.has(i.id)) }));
  }

  return { grupos: grupos.filter((g) => g.itens.length > 0), rodape, barra };
}

// O React Router casa rota sem olhar maiúscula; "/" abre a mesma tela de /Dashboard.
const rotaDe = (caminho = "") => {
  const limpa = caminho.toLowerCase().replace(/\/+$/, "");
  return limpa || "/dashboard";
};

export function itemAtivo(item, { pathname, search = "" }) {
  const rota = rotaDe(pathname);
  if (item.tambem?.some((c) => rotaDe(c) === rota)) return true;
  if (rotaDe(item.url.split("?")[0]) !== rota) return false;
  const aba = new URLSearchParams(search).get("tab");
  if (item.abas) return item.abas.includes(aba);
  return !item.excetoAbas?.includes(aba);
}

// Nome das telas que não estão no menu de quem está olhando (link direto, 2ª tela).
const TITULOS = {
  "/dashboard": "Início",
  "/unidade": "Ficha da unidade",
  "/unidades": "Unidades",
  "/customersuccess": "Mural do CS",
  "/progressocs": "Mural do CS",
  "/canaisvenda": "Canais de venda",
  "/purchaseorders": "Pedidos",
  "/financeiro": "Financeiro",
  "/marketing": "Marketing",
  "/franchises": "Cadastro e convites",
  "/franchisesettings": "Meu robô",
  "/vendas": "Vendas",
  "/gestao": "Gestão",
  "/minhaloja": "Gestão",
  "/mycontacts": "Meus Clientes",
  "/cardapiodigital": "Cardápio digital",
  "/onboarding": "Primeiros passos",
  "/pagamentos": "Pagamentos",
  "/tutoriais": "Ajuda",
};

export function tituloDaRota(local, role) {
  const rota = rotaDe(local.pathname);
  // A ficha acende "Unidades", mas tem nome próprio.
  if (rota !== "/unidade") {
    const { grupos, rodape } = menuPara({ role, trilhaAtiva: true, cardapioDigital: true });
    const item = [...grupos.flatMap((g) => g.itens), ...rodape].find((i) => itemAtivo(i, local));
    if (item) return item.titulo;
  }
  return TITULOS[rota] ?? "Maxi Massas";
}

/** Onde quem abre "/" deve cair; null = a tela inicial de sempre. Link com parâmetro ou âncora não muda. */
export function entradaDe(role, { search = "", hash = "" } = {}) {
  const acompanha = role === "manager" || role === "customer_success";
  return acompanha && !search && !hash ? "/CustomerSuccess" : null;
}

export function rotuloDoPapel(role) {
  if (role === "admin") return "Administração";
  return ehEquipe(role) ? "Acompanhamento das unidades" : null;
}
