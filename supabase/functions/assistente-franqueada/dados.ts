// Ferramentas de dados da Nonna (16/12/2026): SÓ LEITURA, sempre com o cliente `sb` (chave anon + JWT de quem
// pergunta), então o RLS filtra pelas unidades dela (`managed_franchise_ids()`); admin/gerente vê todas, como no app.
// Devolvem o MESMO número das telas, com as regras copiadas do front (o teste .tmp/assistente/conferir-dados.mjs
// compara com as funções do app em unidades reais):
//   vendas do mês  = sale_date no mês (Brasília), value − discount_amount + delivery_fee (`getSaleNetValue`)
//   a receber      = payment_confirmed falso, sale_date nos últimos 6 meses (`vendasAReceber`, `corteAReceber`)
//   estoque        = itens com active ≠ false; baixo = 0 < qtd < (min_stock || 5) (TabEstoque)
//   anúncio do mês = as linhas do ResumoMesCard (`resumoEquipeDigital`), pelas mesmas RPCs
//   resultado      = Entrou − Saiu = Sobrou de Gestão › Resultado (`calculatePnL`): taxa de cartão repassada não é
//                    custo; despesa `estoque_inicial` fica fora (investimento); despesa pela expense_date
//   mais vendidos  = `getTopProducts` (quantidade dos itens das vendas do mês)
//   pedidos        = os 3 últimos pedidos à fábrica (status como na Reposição; valor = produto + frete)
// Sem escrita, sem SQL livre, sem telefone de cliente.
// deno-lint-ignore-file no-explicit-any
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.112.4";

const MES = { type: ["string", "null"], description: "Mês no formato AAAA-MM. null = mês atual." };
export const FERRAMENTAS: any[] = [
  {
    type: "function", name: "vendas_do_mes", strict: true,
    description: "Quanto a unidade vendeu no mês: total, número de vendas, ticket médio e o mesmo período do mês anterior. Os mesmos números da tela Início e de Gestão › Resultado.",
    parameters: { type: "object", properties: { mes: MES }, required: ["mes"], additionalProperties: false },
  },
  {
    type: "function", name: "a_receber",
    strict: true,
    description: "Vendas que ainda faltam receber (o quadro \"A receber\" da tela Vendas): total e as mais antigas.",
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    type: "function", name: "estoque", strict: true,
    description: "Estoque da unidade (tela Estoque): quantidade de um produto, ou o resumo com os zerados e os que estão acabando.",
    parameters: {
      type: "object",
      properties: { produto: { type: ["string", "null"], description: "Parte do nome do produto (ex.: \"lasanha\"). null = resumo do estoque todo." } },
      required: ["produto"], additionalProperties: false,
    },
  },
  {
    type: "function", name: "anuncio_do_mes", strict: true,
    description: "Resumo do anúncio da unidade no mês, igual ao quadro \"Resumo do mês\" de Mais › Marketing: verba, vendas de quem chegou pelo anúncio, clientes novos e pessoas atendidas pelo robô. Para a equipe Maxi, também o gasto em R$ e os custos (campo so_equipe_maxi).",
    parameters: { type: "object", properties: { mes: MES }, required: ["mes"], additionalProperties: false },
  },
];
FERRAMENTAS.push(
  {
    type: "function", name: "resultado_do_mes", strict: true,
    description: "A conta do mês da unidade (Gestão › Resultado): o que entrou, o que saiu por categoria de gasto e o que sobrou. Use para analisar o mês, lucro, gastos.",
    parameters: { type: "object", properties: { mes: MES }, required: ["mes"], additionalProperties: false },
  },
  {
    type: "function", name: "mais_vendidos", strict: true,
    description: "Vendas por produto no mês: os que mais venderam, os que MENOS venderam e os que estão no estoque sem nenhuma venda (com a quantidade parada). Use também para 'o que menos vende', 'o que não sai', 'o que encalhou'. Dá para filtrar por categoria (massas, molhos, outros).",
    parameters: {
      type: "object",
      properties: {
        mes: MES,
        categoria: { type: "string", enum: ["todas", "massas", "molhos", "outros"], description: "Filtra por categoria. 'todas' = sem filtro." },
      },
      required: ["mes", "categoria"], additionalProperties: false,
    },
  },
  {
    type: "function", name: "pedidos_fabrica", strict: true,
    description: "Os últimos pedidos da unidade à fábrica (Estoque › Reposição): situação, data, valor e previsão de entrega.",
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
);
export const NOMES_FERRAMENTAS = FERRAMENTAS.map((f) => f.name);

// ---------------------------------------------------------------- datas (Brasília)
const hojeBRT = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()); // yyyy-mm-dd
const pad = (n: number) => String(n).padStart(2, "0");
const ultimoDia = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 1-12
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Mês pedido → { chave, inicio, ate, nome, atual }. O atual vai até hoje (como `mesBRT`). Fora dos últimos 12 meses = null. */
export function resolverMes(mes: unknown, hoje = hojeBRT()) {
  const [hy, hm, hd] = hoje.split("-").map(Number);
  let y = hy, m = hm;
  if (typeof mes === "string" && /^\d{4}-\d{2}$/.test(mes)) [y, m] = mes.split("-").map(Number);
  const distancia = (hy - y) * 12 + (hm - m);
  if (m < 1 || m > 12 || distancia < 0 || distancia > 12) return null;
  const atual = distancia === 0;
  const ate = atual ? hd : ultimoDia(y, m);
  return { chave: `${y}-${pad(m)}`, inicio: `${y}-${pad(m)}-01`, ate: `${y}-${pad(m)}-${pad(ate)}`, nome: `${MESES[m - 1]} de ${y}`, atual, dia: ate };
}

// ---------------------------------------------------------------- formatos
const brl = (v: number) => "R$ " + (Math.round(v * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brlInteiro = (v: number) => "R$ " + Math.round(v).toLocaleString("pt-BR");
const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
export const valorLiquido = (s: any) => num(s?.value) - num(s?.discount_amount) + num(s?.delivery_fee);
const dataBR = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");
const primeiroNome = (n: unknown) => String(n || "").trim().split(/\s+/)[0] || "Cliente sem nome";
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function nomeDaUnidade(f: any) {
  const nome = String(f?.name || "").replace(/^Maxi\s*Massas\s*/i, "").trim();
  if (nome && !/^maxi\s*massas$/i.test(nome)) return nome;
  return f?.city || nome || "Minha unidade";
}

// Lê todas as linhas (o PostgREST corta em 1.000 calado).
async function todas(q: () => any, passo = 1000) {
  const out: any[] = [];
  for (let de = 0; de < 20000; de += passo) {
    const { data, error } = await q().range(de, de + passo - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < passo) break;
  }
  return out;
}

// ---------------------------------------------------------------- unidade
/** Unidade da pergunta: a escolhida na tela, se ela enxerga; senão a única dela. */
export async function resolverUnidade(sb: SupabaseClient, evo: string | null) {
  if (evo) {
    const { data } = await sb.from("franchises").select("evolution_instance_id,name,city").eq("evolution_instance_id", evo).maybeSingle();
    if (data) return { ok: true as const, evo, nome: nomeDaUnidade(data) };
    return { ok: false as const, motivo: "Essa unidade não está entre as suas." };
  }
  const { data } = await sb.from("franchises").select("evolution_instance_id,name,city").limit(2);
  if (data?.length === 1) return { ok: true as const, evo: data[0].evolution_instance_id as string, nome: nomeDaUnidade(data[0]) };
  return { ok: false as const, motivo: data?.length ? "Nenhuma unidade escolhida. Franqueada com mais de uma unidade: escolher a unidade no alto da tela e perguntar de novo. Equipe Maxi (vê todas): escolher a unidade em “Unidade:”, logo abaixo do nome da Nonna, e perguntar de novo." : "Nenhuma unidade ligada a esta conta." };
}

// ---------------------------------------------------------------- ferramentas
async function vendasDoMes(sb: SupabaseClient, evo: string, args: any) {
  const m = resolverMes(args?.mes);
  if (!m) return { erro: "Só consigo ver os últimos 12 meses." };
  const [my, mm] = m.chave.split("-").map(Number);
  const ant = resolverMes(mm === 1 ? `${my - 1}-12` : `${my}-${pad(mm - 1)}`); // mês inteiro; o corte no mesmo dia vem abaixo
  const cols = "value,discount_amount,delivery_fee,payment_confirmed,sale_date";
  const doMes = await todas(() => sb.from("sales").select(cols).eq("franchise_id", evo).gte("sale_date", m.inicio).lte("sale_date", m.ate).order("id"));
  const total = doMes.reduce((t, s) => t + valorLiquido(s), 0);
  const aReceber = doMes.filter((s) => !s.payment_confirmed);
  const out: Record<string, unknown> = {
    mes: m.nome, periodo: m.atual ? `de 01 até hoje (${dataBR(m.ate)})` : "mês inteiro",
    total: brl(total), vendas: doMes.length, ticket_medio: doMes.length ? brl(total / doMes.length) : null,
    das_quais_a_receber: aReceber.length ? `${aReceber.length} (${brl(aReceber.reduce((t, s) => t + valorLiquido(s), 0))})` : "nenhuma",
  };
  // Mesmo período do mês anterior (até o mesmo dia), para responder "estou vendendo mais?".
  if (ant) {
    const [py, pm] = ant.chave.split("-").map(Number);
    const ateAnt = `${ant.chave}-${pad(Math.min(m.dia, ultimoDia(py, pm)))}`;
    const anteriores = await todas(() => sb.from("sales").select(cols).eq("franchise_id", evo).gte("sale_date", ant.inicio).lte("sale_date", m.atual ? ateAnt : ant.ate).order("id"));
    out.mes_anterior = { mes: ant.nome, periodo: m.atual ? `de 01 até ${dataBR(ateAnt)}` : "mês inteiro", total: brl(anteriores.reduce((t, s) => t + valorLiquido(s), 0)), vendas: anteriores.length };
  }
  out.onde_ver = "Início (quadro do mês) e Mais › Gestão › Resultado";
  return out;
}

async function aReceber(sb: SupabaseClient, evo: string) {
  const [y, m, d] = hojeBRT().split("-").map(Number);
  const alvo = new Date(Date.UTC(y, m - 1 - 6, 1));
  const corte = `${alvo.getUTCFullYear()}-${pad(alvo.getUTCMonth() + 1)}-${pad(Math.min(d, ultimoDia(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1)))}`;
  const lista = (await todas(() => sb.from("sales").select("customer_name,value,discount_amount,delivery_fee,sale_date,created_at")
    .eq("franchise_id", evo).eq("payment_confirmed", false).gte("sale_date", corte).order("id")))
    .sort((a, b) => (a.sale_date || "").localeCompare(b.sale_date || "") || (a.created_at || "").localeCompare(b.created_at || ""));
  if (!lista.length) return { total: brl(0), vendas: 0, onde_ver: "tela Vendas, quadro \"A receber\"" };
  const hoje = Date.parse(hojeBRT());
  return {
    total: brl(lista.reduce((t, s) => t + valorLiquido(s), 0)),
    vendas: lista.length,
    mais_antigas: lista.slice(0, 10).map((s) => ({
      cliente: primeiroNome(s.customer_name), data: dataBR(s.sale_date), valor: brl(valorLiquido(s)),
      dias: Math.max(0, Math.round((hoje - Date.parse(s.sale_date)) / 86400000)),
    })),
    onde_ver: "tela Vendas, quadro \"A receber\" (lá tem o botão Recebi)",
  };
}

// Categoria pelo NOME e pela origem, igual ao quadro "No estoque" (TabEstoque getCategoryFromName/categoriaDe):
// massa criada pela própria unidade não é da linha Maxi e fica em Outros.
const SECOES_MASSA = [/^canel+on/i, /^conchiglione/i, /^massa\b/i, /^nhoque/i, /^rondel+i/i, /^sofioli/i];
function categoriaDe(i: any): "Massas" | "Molhos" | "Outros" {
  const n = String(i?.product_name || "").trim();
  if (!n) return "Outros";
  if (SECOES_MASSA.some((re) => re.test(n))) return i?.created_by_franchisee ? "Outros" : "Massas";
  if (/^(molho|passata)\b/i.test(n)) return "Molhos";
  return "Outros";
}

async function estoque(sb: SupabaseClient, evo: string, args: any) {
  const itens = (await todas(() => sb.from("inventory_items").select("product_name,quantity,min_stock,active,created_by_franchisee,cost_price,sale_price").eq("franchise_id", evo).order("id")))
    .filter((i) => i.active !== false);
  const q = (i: any) => num(i.quantity);
  const minimo = (i: any) => num(i.min_stock) || 5;
  if (args?.produto) {
    const busca = semAcento(String(args.produto)).split(/\s+/).filter(Boolean);
    const achados = itens.filter((i) => { const n = semAcento(String(i.product_name || "")); return busca.every((p) => n.includes(p)); });
    if (!achados.length) return { produto: args.produto, achados: 0, aviso: "Nenhum produto com esse nome no estoque (pode estar oculto).", onde_ver: "tela Estoque" };
    return {
      achados: achados.length,
      produtos: achados.slice(0, 15).map((i) => ({ produto: i.product_name, quantidade: q(i), situacao: q(i) <= 0 ? "zerado" : q(i) < minimo(i) ? "acabando" : "ok" })),
      onde_ver: "tela Estoque",
    };
  }
  const zerados = itens.filter((i) => q(i) <= 0);
  const baixos = itens.filter((i) => q(i) > 0 && q(i) < minimo(i));
  return {
    produtos: itens.length,
    unidades_no_estoque: itens.reduce((t, i) => t + Math.max(0, q(i)), 0),
    pecas_por_categoria: {
      massas: itens.filter((i) => categoriaDe(i) === "Massas").reduce((t, i) => t + Math.max(0, q(i)), 0),
      molhos: itens.filter((i) => categoriaDe(i) === "Molhos").reduce((t, i) => t + Math.max(0, q(i)), 0),
      outros: itens.filter((i) => categoriaDe(i) === "Outros").reduce((t, i) => t + Math.max(0, q(i)), 0),
    },
    valor_em_estoque_pelo_custo: brl(itens.reduce((t, i) => t + Math.max(0, q(i)) * num(i.cost_price), 0)),
    se_vender_tudo_pelo_preco_de_venda: brl(itens.reduce((t, i) => t + Math.max(0, q(i)) * num(i.sale_price), 0)),
    ...(() => {
      const semCusto = itens.filter((i) => q(i) > 0 && !(num(i.cost_price) > 0)).length;
      const semPreco = itens.filter((i) => q(i) > 0 && !(num(i.sale_price) > 0)).length;
      return semCusto || semPreco
        ? { aviso_valores: `Valores parciais: ${semCusto} produto(s) com estoque sem custo e ${semPreco} sem preço de venda cadastrado entram como zero.` }
        : {};
    })(),
    zerados: zerados.length, zerados_lista: zerados.slice(0, 15).map((i) => i.product_name),
    acabando: baixos.length, acabando_lista: baixos.slice(0, 15).map((i) => `${i.product_name} (${q(i)})`),
    onde_ver: "tela Estoque; para repor, Estoque › Reposição",
  };
}

async function anuncioDoMes(sb: SupabaseClient, evo: string, args: any) {
  const m = resolverMes(args?.mes);
  if (!m) return { erro: "Só consigo ver os últimos 12 meses." };
  const [attr, funil, bi] = await Promise.allSettled([
    sb.rpc("get_marketing_attribution", { p_month: m.chave, p_franchise_id: evo }),
    sb.rpc("get_franchise_funnel_stats", { p_franchise_id: evo, p_start: m.inicio, p_end: m.ate }),
    // Gasto em R$ só para a equipe (Nelson, 16/12/2026). A RPC é a do BI de tráfego: definer que devolve null para
    // quem não é admin/gerente (is_admin_or_manager), então para a franqueada nada de custo chega ao modelo.
    sb.rpc("get_bi_trafego_admin", { p_month: m.chave }),
  ]);
  const a: any = attr.status === "fulfilled" && !attr.value.error ? (attr.value.data?.[0] ?? null) : null;
  // get_franchise_funnel_stats devolve TABELA (lista de 1 linha), como no front (`data?.[0]`, entities/all.js).
  // Até 16/12/2026 lia-se a lista como objeto: a linha "O robô atendeu" nunca chegava à Nonna (achado no teste do Celso).
  const f: any = funil.status === "fulfilled" && !funil.value.error ? (funil.value.data?.[0] ?? null) : null;
  const b: any = bi.status === "fulfilled" && !bi.value.error ? bi.value.data : null;
  if (bi.status === "rejected" || bi.value.error) console.error("bi_trafego", bi.status === "rejected" ? bi.reason : bi.value.error?.message);
  // Mesmas linhas e mesmos textos de `resumoEquipeDigital` (src/lib/pagamentos.js).
  const linhas: string[] = [];
  if (a && num(a.verba_bruta) > 0) linhas.push(`Anúncio no ar com ${brlInteiro(num(a.verba_bruta))} de verba`);
  if (a && num(a.vendas_anuncio) > 0) { const v = num(a.vendas_anuncio); linhas.push(`${v} ${v === 1 ? "venda" : "vendas"} de quem chegou pelo anúncio (${brl(num(a.receita_anuncio))})`); }
  if (a && num(a.clientes_novos_anuncio) > 0) { const c = num(a.clientes_novos_anuncio); linhas.push(`${c} ${c === 1 ? "cliente novo veio" : "clientes novos vieram"} do anúncio`); }
  if (f && f.has_bot_data === true && num(f.reached) > 0) {
    const r = num(f.reached), conv = num(f.converted);
    linhas.push(`O robô atendeu ${r} ${r === 1 ? "pessoa" : "pessoas"}${conv > 0 ? `; ${conv} ${conv === 1 ? "comprou" : "compraram"}` : ""}`);
  }
  if (!a && !f && !b) return { erro: "Não consegui ler o resumo do anúncio agora." };
  const equipe = b?.periodo ? custosParaEquipe(b, evo) : null;
  return {
    mes: m.nome, periodo: m.atual ? `até hoje (${dataBR(m.ate)})` : "mês inteiro",
    linhas: linhas.length ? linhas : ["Sem números de anúncio neste mês."],
    onde_ver: "Mais › Marketing, quadro \"Resumo do mês\" (tem o botão Baixar em PDF)",
    ...(equipe
      ? { so_equipe_maxi: equipe }
      : { nao_mostrar: "gasto do anúncio em R$ e custo por conversa: a tela não mostra; se perguntarem, diga que o que vale é a venda que o anúncio trouxe e indique Falar com a Maxi" }),
  };
}

// Custos do anúncio da unidade pelo BI de tráfego (mesmas regras da rotina gestor-trafego): o período acaba 8 dias
// antes de hoje porque o comprador conta em até 7 dias depois da conversa.
// deno-lint-ignore no-explicit-any
function custosParaEquipe(b: any, evo: string) {
  const p = b.periodo;
  if (p.vazio) return { aviso: "Os custos do anúncio deste mês só aparecem a partir do dia 9: o comprador conta em até 7 dias depois da conversa." };
  const periodo = `de ${dataBR(p.ini)} a ${dataBR(p.ate)}${p.parcial ? " (os últimos 7 dias ficam de fora: quem conversou ainda pode comprar)" : ""}`;
  // deno-lint-ignore no-explicit-any
  const u: any = (b.unidades || []).find((x: any) => x.franchise_id === evo);
  if (!u) return { periodo, aviso: "Nenhum gasto de anúncio nem contato vindo de anúncio registrado para esta unidade no período." };
  const gasto = num(u.gasto), conversas = num(u.conversas), compradores = num(u.compradores);
  return {
    periodo,
    gasto: brl(gasto),
    conversas,
    custo_por_conversa: conversas ? brl(gasto / conversas) : null,
    compradores_em_ate_7_dias: compradores,
    custo_por_comprador: compradores ? brl(gasto / compradores) : null,
    venda_desses_compradores: brl(num(u.rec7)),
    como_ler: "O que decide é o custo por comprador; custo por conversa é só alarme. Em dezembro o leilão encarece. O período deste gasto não é o da verba do mês: não compare os dois.",
  };
}

const CATEGORIAS: Record<string, string> = {
  compra_produto: "Compra de produto", compra_embalagem: "Embalagem", compra_insumo: "Insumos", aluguel: "Aluguel",
  pessoal: "Pessoal", energia: "Energia / Luz", internet_telefone: "Internet / Telefone", transporte: "Transporte",
  marketing: "Marketing", pacote_sistema: "Equipe Digital Maxi", impostos: "Impostos", outros: "Outros gastos",
};

async function vendasDoPeriodo(sb: SupabaseClient, evo: string, inicio: string, ate: string, cols: string) {
  return await todas(() => sb.from("sales").select(cols).eq("franchise_id", evo).gte("sale_date", inicio).lte("sale_date", ate).order("id"));
}

async function resultadoDoMes(sb: SupabaseClient, evo: string, args: any) {
  const m = resolverMes(args?.mes);
  if (!m) return { erro: "Só consigo ver os últimos 12 meses." };
  const vendas = await vendasDoPeriodo(sb, evo, m.inicio, m.ate, "value,discount_amount,delivery_fee,card_fee_amount,fee_passed_to_customer");
  const gastos = await todas(() => sb.from("expenses").select("amount,category,expense_date").eq("franchise_id", evo).gte("expense_date", m.inicio).lte("expense_date", m.ate).order("id"));
  const entrou = vendas.reduce((t, s) => t + valorLiquido(s), 0);
  const taxas = vendas.reduce((t, s) => (s.fee_passed_to_customer ? t : t + num(s.card_fee_amount)), 0);
  const porCat: Record<string, number> = {};
  let estoqueInicial = 0;
  for (const g of gastos) {
    if (g.category === "estoque_inicial") { estoqueInicial += num(g.amount); continue; }
    const k = CATEGORIAS[g.category] || "Outros gastos";
    porCat[k] = (porCat[k] || 0) + num(g.amount);
  }
  if (taxas > 0) porCat["Taxa de cartão"] = taxas;
  const saiu = Object.values(porCat).reduce((t, v) => t + v, 0);
  const sobrou = entrou - saiu;
  return {
    mes: m.nome, periodo: m.atual ? `de 01 até hoje (${dataBR(m.ate)})` : "mês inteiro",
    entrou: brl(entrou), vendas: vendas.length, saiu: brl(saiu), sobrou: brl(sobrou),
    sobrou_em_percentual_do_que_entrou: entrou > 0 ? `${Math.round((sobrou / entrou) * 100)}%` : null,
    gastos_por_categoria: Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${c}: ${brl(v)}`),
    ...(estoqueInicial > 0 ? { estoque_inicial_fora_da_conta: brl(estoqueInicial) } : {}),
    aviso: gastos.length === 0 ? "Nenhum gasto lançado neste mês: o Sobrou fica igual ao que entrou até ela lançar os gastos (Mais › Gestão › Registrar gasto)." : undefined,
    onde_ver: "Mais › Gestão › Resultado",
  };
}

async function maisVendidos(sb: SupabaseClient, evo: string, args: any) {
  const m = resolverMes(args?.mes);
  if (!m) return { erro: "Só consigo ver os últimos 12 meses." };
  const ids = (await vendasDoPeriodo(sb, evo, m.inicio, m.ate, "id")).map((s) => s.id);
  const itens: any[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await sb.from("sale_items").select("product_name,quantity,unit_price").in("sale_id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    itens.push(...(data || []));
  }
  const mapa: Record<string, { q: number; v: number }> = {};
  for (const it of itens) {
    const n = it.product_name || "Produto";
    mapa[n] = mapa[n] || { q: 0, v: 0 };
    mapa[n].q += num(it.quantity); mapa[n].v += num(it.quantity) * num(it.unit_price);
  }
  // Categoria pelo item do estoque de mesmo nome (origem conta: produto da unidade); sem item, só pelo nome.
  const estoqueItens = (await todas(() => sb.from("inventory_items").select("product_name,quantity,active,created_by_franchisee").eq("franchise_id", evo).order("id")));
  const porNome: Record<string, any> = {};
  for (const i of estoqueItens) porNome[semAcento(String(i.product_name || ""))] = i;
  const cat = String(args?.categoria || "todas");
  const alvo = cat === "massas" ? "Massas" : cat === "molhos" ? "Molhos" : cat === "outros" ? "Outros" : null;
  const daCategoria = (nome: string) => !alvo || categoriaDe(porNome[semAcento(nome)] || { product_name: nome }) === alvo;
  const vendidos = Object.entries(mapa).filter(([n]) => daCategoria(n));
  const top = [...vendidos].sort((a, b) => b[1].q - a[1].q).slice(0, 8);
  const fundo = [...vendidos].sort((a, b) => a[1].q - b[1].q).slice(0, 8);
  const vendidosNomes = new Set(Object.keys(mapa).map((n) => semAcento(n)));
  const parados = estoqueItens
    .filter((i) => i.active !== false && !vendidosNomes.has(semAcento(String(i.product_name || ""))) && daCategoria(String(i.product_name || "")))
    .sort((a, b) => num(b.quantity) - num(a.quantity));
  const linha = ([n, x]: [string, { q: number; v: number }]) => `${n}: ${x.q} un. (${brl(x.v)} a preço de tabela)`;
  return {
    mes: m.nome, periodo: m.atual ? `até hoje (${dataBR(m.ate)})` : "mês inteiro", vendas: ids.length,
    categoria: alvo || "todas",
    mais_vendidos: top.length ? top.map(linha) : ["Nenhum item vendido no período."],
    menos_vendidos_entre_os_que_venderam: vendidos.length > 8 ? fundo.map(linha) : [],
    no_estoque_sem_nenhuma_venda: parados.slice(0, 15).map((i) => `${i.product_name}: ${num(i.quantity) > 0 ? `${num(i.quantity)} un. paradas no estoque` : "zerado no app (sem estoque não tinha como vender)"}`),
    no_estoque_sem_nenhuma_venda_total: parados.length,
    como_ler_os_menos_vendidos: "Quem menos vende são primeiro os sem nenhuma venda com estoque parado, depois os menos vendidos. Produto zerado sem venda pode ser falta de estoque, não falta de procura. Mês em andamento: poucos dias pesam, compare com o mês anterior antes de sugerir tirar um produto.",
    aviso_valor: "o valor por produto é quantidade × preço do item, antes do desconto da venda: a soma pode passar do total vendido do mês. Se citar valor, diga que é a preço de tabela.",
    onde_ver: "Mais › Gestão › Resultado",
  };
}

const STATUS_PEDIDO: Record<string, string> = { pendente: "aguardando a fábrica", confirmado: "confirmado pela fábrica", em_rota: "em rota de entrega", entregue: "entregue", cancelado: "cancelado" };
async function pedidosFabrica(sb: SupabaseClient, evo: string) {
  const { data, error } = await sb.from("purchase_orders").select("status,total_amount,freight_cost,ordered_at,created_at,estimated_delivery,delivered_at")
    .eq("franchise_id", evo).order("created_at", { ascending: false }).limit(3);
  if (error) throw new Error(error.message);
  if (!data?.length) return { pedidos: [], aviso: "Nenhum pedido à fábrica ainda.", onde_ver: "Estoque › Reposição" };
  return {
    pedidos: data.map((p: any) => ({
      feito_em: dataBR(String(p.ordered_at || p.created_at || "").slice(0, 10)),
      situacao: STATUS_PEDIDO[p.status] || p.status,
      valor: brl(num(p.total_amount) + num(p.freight_cost)),
      ...(p.status === "entregue" && p.delivered_at ? { entregue_em: dataBR(String(p.delivered_at).slice(0, 10)) } : {}),
      ...(p.estimated_delivery && !["entregue", "cancelado"].includes(p.status) ? { previsao: dataBR(String(p.estimated_delivery).slice(0, 10)) } : {}),
    })),
    regra: "pedido fecha domingo às 21h; entrega em até 10 dias depois do fechamento, o dia depende da rota",
    onde_ver: "Estoque › Reposição",
  };
}

/** Roda uma ferramenta. Erro vira texto para o modelo (nunca derruba a resposta). */
export async function executar(sb: SupabaseClient, evo: string | null, nome: string, args: any) {
  try {
    const u = await resolverUnidade(sb, evo);
    if (!u.ok) return { erro: u.motivo };
    const base = { unidade: u.nome };
    if (nome === "vendas_do_mes") return { ...base, ...(await vendasDoMes(sb, u.evo, args)) };
    if (nome === "a_receber") return { ...base, ...(await aReceber(sb, u.evo)) };
    if (nome === "estoque") return { ...base, ...(await estoque(sb, u.evo, args)) };
    if (nome === "anuncio_do_mes") return { ...base, ...(await anuncioDoMes(sb, u.evo, args)) };
    if (nome === "resultado_do_mes") return { ...base, ...(await resultadoDoMes(sb, u.evo, args)) };
    if (nome === "mais_vendidos") return { ...base, ...(await maisVendidos(sb, u.evo, args)) };
    if (nome === "pedidos_fabrica") return { ...base, ...(await pedidosFabrica(sb, u.evo)) };
    return { erro: "ferramenta desconhecida" };
  } catch (e) {
    console.error("ferramenta", nome, e instanceof Error ? e.message : e);
    return { erro: "Não consegui ler esse dado agora." };
  }
}
