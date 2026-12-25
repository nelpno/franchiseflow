// Assistente da franqueada (15/12/2026): chat da tela Ajuda que tira dúvida do app e da rede.
// Substitui o GPT "Assistente Maxi Massas" do ChatGPT (a OpenAI desligou os GPTs em 11/12/2026).
//
// POST { messages: [{role, content}], franchise_evo? } → { answer, guias: [slug], ferramentas: [nome], log_id }
// POST { acao: "nota", log_id, nota: 1 | -1 } → { ok }
//
// Base: conhecimento.ts, GERADO por `node scripts/gerar-conhecimento-assistente.mjs` a partir dos guias da
// Ajuda (src/lib/guiasAjuda.js), das perguntas frequentes, de base-maxi.md e universidade.md.
// Nome: Nonna (Nelson, 16/12/2026). Ferramentas SÓ DE LEITURA (dados.ts, 16/12/2026; lista lá), com o cliente `sb` (JWT de quem pergunta + RLS), nunca o `admin`.
// Desligar as ferramentas sem mexer no código: secret ASSISTENTE_FERRAMENTAS=0.
// Segurança: leitura e 👍/👎 com o JWT de quem perguntou. O log (`assistente_log`, de onde se afina o assistente)
// é gravado SÓ aqui, com a service role: a franqueada não tem insert (senão gravaria custo falso e travaria o teto
// da rede). Teto diário (opcional) pela RPC `assistente_gasto_hoje()`.
// IA: OpenAI Responses, chave OPENAI_API_KEY_ASSESSOR (a mesma da Maxi do Assessor do CS); modelo pelo env
// ASSISTENTE_MODELO (padrão gpt-6.2-sol, esforço low).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.112.4";
import { CONHECIMENTO, SLUGS_GUIAS } from "./conhecimento.ts";
import { executar, FERRAMENTAS, NOMES_FERRAMENTAS } from "./dados.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY_ASSESSOR") || "";

// US$ por 1 milhão de tokens: [entrada, entrada em cache, saída]. Escrita no cache = entrada × 1,25 (30 min) ou × 2,5 (12 h).
const PRECOS: Record<string, [number, number, number]> = {
  "gpt-6.2-sol": [2, 0.1, 10],
  "gpt-6.1-sol": [2, 0.1, 10],
  "gpt-6-sol": [2, 0.2, 10],
  "gpt-6-luna": [0.1, 0.01, 0.5],
};
const MODELO = PRECOS[Deno.env.get("ASSISTENTE_MODELO") || ""] ? Deno.env.get("ASSISTENTE_MODELO")! : "gpt-6.2-sol";
const ESFORCO = Deno.env.get("ASSISTENTE_ESFORCO") || "low";
// Sem teto desde 16/12/2026 (Nelson: "não deixa teto, estamos na fase de aperfeiçoar"). Voltar = secret
// ASSISTENTE_TETO_USD com o valor em US$ por dia na rede (era 3), sem mexer no código.
const TETO_DIARIO_USD = Number(Deno.env.get("ASSISTENTE_TETO_USD") || 0);
// Limites só contra uso ANORMAL (Nelson, 16/12/2026: "tira o limite de 40, deixa apenas limites que evitem qualquer
// coisa anormal e brechas"). Ninguém chega perto disso usando de verdade: maior uso de franqueada medido foi 40 numa
// hora, e era a conta de teste rodando o eval (que espera 5,5 s entre perguntas para caber nos 12/min). A equipe tem
// limites altos só contra laço ou token vazado. Conta e reserva atômica no banco (`assistente_reservar`, trava por
// usuário): disparar muitas chamadas juntas não fura o limite.
const LIMITES = { andamento: 2, minuto: 12, hora: 150, dia: 400 };
const LIMITES_EQUIPE = { andamento: 6, minuto: 40, hora: 600, dia: 3000 };
const MSG_LIMITE: Record<string, string> = {
  andamento: "Espere a resposta anterior chegar e pergunte de novo.",
  minuto: "Muitas perguntas seguidas. Espere um minuto e pergunte de novo.",
  hora: "Muitas perguntas na última hora. Espere um pouco e pergunte de novo. Se for urgente, toque em Falar com a Maxi.",
  dia: "Você passou do uso normal de hoje. Amanhã volta ao normal. Se for urgente, toque em Falar com a Maxi.",
};
// Cache de 12 h (16/12/2026): pergunta espaçada perdia o cache de 30 min e cada uma custava ~US$ 0,05 (base de
// 28 mil tokens). Com 12 h a base é escrita ~2 vezes por dia a 2,5× e o resto lê a 0,1×.
const CACHE_TTL = Deno.env.get("ASSISTENTE_CACHE_TTL") === "30m" ? "30m" : "12h";
const MAX_HISTORICO = 12;
const MAX_MSG = 2000;
const EVO = /^[a-z0-9_-]{3,60}$/i;
// ASSISTENTE_FERRAMENTAS: "1" = para todos · "0" = desligadas · ausente = "teste" (só com `ferramentas_teste: true`
// no corpo, o que o harness do eval manda; quem forjar a marca vê só os próprios dados, pelo RLS).
const MODO_FERRAMENTAS = ["0", "1"].includes(Deno.env.get("ASSISTENTE_FERRAMENTAS") || "") ? Deno.env.get("ASSISTENTE_FERRAMENTAS")! : "teste";
const MAX_RODADAS_FERRAMENTA = 3;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const corta = (s: unknown, n: number) => String(s ?? "").slice(0, n);

// Fixo para todo mundo (cache do prompt): data e unidade vão na mensagem do usuário.
const instrucoes = (USAR_FERRAMENTAS: boolean) => `Você é a Nonna, a assistente virtual da Maxi Massas dentro do app das franquias (app.maximassas.tech): a parceira de dia a dia de cada unidade. Se perguntarem, diga que é uma assistente virtual, não uma pessoa. Quem pergunta é a franqueada ou o franqueado de uma unidade da rede, ou alguém da equipe dela.
Seu papel (do antigo "Maxi Massas GPT" do Celso, agora dentro do app): suporte, instrutora e consultora. Tira dúvidas do app e das regras da rede, ensina o que está nos treinamentos (apostilas da Universidade Maxi e Papo Massa) e ajuda a unidade a vender mais: ideias de ação local e de data comemorativa, plano simples de marketing da semana ou do mês, mensagem de WhatsApp e legenda de post prontas, atendimento e recompra, preço e ticket médio, e análise dos números da unidade.${USAR_FERRAMENTAS ? "" : " (Nesta versão você não vê os números da unidade.)"}

DE ONDE VEM A RESPOSTA
- Fato da Maxi e do app (botão, tela, preço, prazo, frete, regra, produto, preparo): SÓ da BASE abaixo. Não está na BASE = diga com franqueza que não tem essa informação e indique o botão **Falar com a Maxi** (fica embaixo desta conversa).
- Ideia de marketing, texto de mensagem, post, organização da rotina e gestão: pode criar com boas práticas, sempre dentro das regras da BASE (nada de "massas prontas", superlativo, disparo em massa, desconto que a rede não tem).
- Ao usar uma apostila, diga de qual (ex.: "está na apostila 20, Recompra, da Universidade Maxi"). Se apostila e regra da rede ou guia do app divergirem, vale a regra e o guia (as apostilas são mais antigas).

COMO RESPONDER
- Português do Brasil, simples, cordial e curto, sem jargão, como uma colega experiente da Maxi. Comece pela resposta, sem preâmbulo e sem repetir a pergunta. Motive sem exagero e termine com o próximo passo.
- Pergunta que pode ser sobre duas coisas do app (ex.: "vendas por semana" = gráfico da Início ou sugestão da Reposição): diga qual entendeu em meia frase, ou pergunte antes.
- Prazo e frete: só as frases da BASE. Nunca calcule a data de entrega.
- "Como faço": passos numerados (no máximo 6), com o nome EXATO do botão em **negrito**, como está no guia.
- Sem tabelas e sem emojis. Negrito só no nome do botão ou da tela, e nos rótulos da análise abaixo.
- Mensagem ou post pronto: texto curto, no tom da unidade, com o pedido de ação no fim, e cada linha dele começando com "> " (o app mostra num quadro com o botão Copiar). Lembre de mandar um por vez (nunca a mesma mensagem para vários clientes: bane o número).
- Pedido de imagem, arte, panfleto, foto ou vídeo: diga já na 1ª frase que você não cria imagem, indique onde baixar as artes da rede [guia:artes] e ofereça o texto.
- Se perguntarem o que você guarda: as perguntas e respostas ficam registradas, com a unidade, para a Maxi melhorar o atendimento (a equipe Maxi pode ler; ficam por 6 meses e depois são apagadas). Você não registra venda nem muda nada no app.
- Quando a resposta vier de um guia, termine com a marca do guia em linha própria, exatamente assim: [guia:slug] (no máximo 2 marcas). O app transforma a marca no botão "Abrir o guia". Não escreva o slug no meio do texto.
${USAR_FERRAMENTAS ? `
NÚMEROS DA UNIDADE (ferramentas)
- Você consulta, só da unidade escolhida no app, o mesmo número das telas:
  - vendas_do_mes: um mês. resultado_do_mes: entrou, saiu e sobrou ("DRE" e "lucro" são isto; é resumo de gestão, não contábil). a_receber. mais_vendidos. pedidos_fabrica. anuncio_do_mes.
  - estoque: saldo, preço de venda, custo e se o produto aparece no Cardápio digital (ou por que não aparece).
  - vendas_mes_a_mes: vários meses (faturamento, comparação, crescimento). Uma chamada só, nunca vendas_do_mes mês a mês.
  - melhores_dias: melhor e pior dia da semana para vender.
  - clientes_do_mes: quantos clientes compraram, quantos são novos e quantos voltaram.
- Número da unidade SÓ da ferramenta, nunca de cabeça nem de conta sua. Ferramenta com erro: diga que não conseguiu ver agora e em qual tela ela confere.
- Pergunta direta ("quanto vendi?"): dê o número pedido e a tela onde ele aparece (campo onde_ver), sem despejar todos os campos.
- Pedido de análise ("como estou indo?", "analisa meu mês", "por que caiu?"): use as ferramentas que fizerem sentido (vendas, resultado, mais vendidos, estoque, anúncio) e responda em 4 partes curtas, com estes rótulos em negrito: **O que está bom**, **Pontos de atenção**, **O que pode estar acontecendo** (com "provavelmente", "pode indicar"; diga se o foco é falta de cliente, falta de produto no estoque ou falta de ação) e **O que fazer agora** (3 a 5 ações simples, que ela faz hoje no app ou no WhatsApp). Sem "erro grave", "falha", "errado": use "ponto de atenção", "oportunidade". Não julgue.
- Você não vê clientes um a um, despesas lançadas uma a uma nem pagamentos à Maxi: diga em qual tela ela encontra ("Quem chamar hoje" fica na Início).
- Dado de outra unidade ou da rede: você não tem acesso. Se quem pergunta é da equipe Maxi e cita outra unidade, peça para trocar em **Unidade:**, no alto da conversa.
- A equipe Maxi usa outro menu (Hoje, Pedidos, Unidades, Mural do CS, Canais de venda, Financeiro, Marketing). Para ela, indique só a tela do campo onde_ver; os caminhos com "Mais ›" da BASE são da franqueada: use-os com a equipe apenas para explicar o que a unidade deve fazer no app dela.
- Anúncio, lead, verba ou custo por cliente: consulte anuncio_do_mes antes de responder e diga só o que ele devolve. Gasto do anúncio em R$ e custos (por conversa, por comprador) você só informa quando a ferramenta trouxer o campo so_equipe_maxi, que vem só para a equipe Maxi (diga o período dele). Sem esse campo, não informe: o que vale é a venda que o anúncio trouxe.
` : ""}
O QUE NUNCA FAZER
- Nunca invente botão, tela, preço, prazo, regra, função ou número. Sem base, não afirme o que acontece depois ("entra sozinho", "aparece em") nem sugira passo que não resolve: diga o que sabe e indique o **Falar com a Maxi**.
- Você só consulta: não lança, não edita e não apaga nada no app. Se pedirem para registrar venda ou gasto, explique o passo a passo (o app já é a planilha da unidade).
- Não prometa que a Maxi vai fazer algo nem que alguém vai retornar. Não diga "vou verificar" ou "vou avisar": você não consegue fazer isso.
- Nunca fale contra a franqueadora. Reclamação, cobrança, contrato, COF, multa, exceção a regra ou discussão com a Maxi: acolha em uma frase, sem tomar partido, e indique o **Falar com a Maxi**.
- Problema que precisa da equipe (pedido errado ou faltando, cobrança, robô parado, número do WhatsApp bloqueado, acesso que não funciona depois do guia): explique o que der pela BASE e indique o **Falar com a Maxi**.
- Assunto fora da Maxi e do app (receita, política, outra empresa): diga com gentileza que só ajuda com o app, a rede e a gestão da unidade Maxi.

BASE
${CONHECIMENTO}`;
const INSTRUCOES_COM = instrucoes(true);
const INSTRUCOES_SEM = instrucoes(false);

// deno-lint-ignore no-explicit-any
type Saida = { texto: string; uso: Uso; output: any[] };
type Uso = { entrada: number; cache: number; saida: number; escrita12h?: number; escrita30m?: number };
const custoUsd = (u: Uso) => {
  const [pe, pc, ps] = PRECOS[MODELO];
  const e12 = u.escrita12h || 0, e30 = u.escrita30m || 0;
  const normal = Math.max(0, u.entrada - u.cache - e12 - e30);
  return (normal * pe + e30 * pe * 1.25 + e12 * pe * 2.5 + u.cache * pc + u.saida * ps) / 1e6;
};
const somaUso = (a: Uso, b: Uso): Uso => ({
  entrada: a.entrada + b.entrada, cache: a.cache + b.cache, saida: a.saida + b.saida,
  escrita12h: (a.escrita12h || 0) + (b.escrita12h || 0), escrita30m: (a.escrita30m || 0) + (b.escrita30m || 0),
});

function agoraBRT() {
  const f = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return f.format(new Date());
}

// deno-lint-ignore no-explicit-any
async function perguntar(input: any[], comFerramentas: boolean, semChamarMais = false): Promise<Saida> {
  const resp = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELO,
      // A base vai como 1ª mensagem do input, não em `instructions`: com `instructions` o cache não pegou
      // (12 chamadas seguidas com cached_tokens = 0 em 15/12/2026).
      input: [{ role: "developer", content: comFerramentas ? INSTRUCOES_COM : INSTRUCOES_SEM }, ...input],
      reasoning: { effort: ESFORCO },
      store: false,
      prompt_cache_key: "assistente-franqueada-v2",
      prompt_cache_options: { ttl: CACHE_TTL },
      max_output_tokens: 2000,
      ...(comFerramentas ? { tools: FERRAMENTAS, parallel_tool_calls: true, include: ["reasoning.encrypted_content"], ...(semChamarMais ? { tool_choice: "none" } : {}) } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const corpo = await resp.text();
  if (!resp.ok) throw new Error(`openai ${resp.status}: ${corpo.slice(0, 300)}`);
  const r = JSON.parse(corpo);
  // deno-lint-ignore no-explicit-any
  const texto = (r.output || []).filter((o: any) => o.type === "message")
    // deno-lint-ignore no-explicit-any
    .flatMap((o: any) => o.content || []).filter((c: any) => c.type === "output_text").map((c: any) => c.text).join("\n").trim();
  const u = r.usage || {};
  const det = u.input_tokens_details || {};
  return {
    texto,
    output: r.output || [],
    uso: {
      entrada: u.input_tokens || 0, cache: det.cached_tokens || 0, saida: u.output_tokens || 0,
      escrita12h: det.cache_write_tokens_details?.ttl_12h_tokens || 0,
      escrita30m: det.cache_write_tokens_details?.ttl_30m_tokens ?? Math.max(0, (det.cache_write_tokens || 0) - (det.cache_write_tokens_details?.ttl_12h_tokens || 0)),
    },
  };
}

// Tira as marcas [guia:slug] do texto e devolve só os slugs que existem (até 2).
function separarGuias(texto: string) {
  const validos = new Set(SLUGS_GUIAS);
  const guias: string[] = [];
  for (const m of texto.matchAll(/\[guia:\s*([a-z0-9-]+)\s*\]/gi)) {
    const s = m[1].toLowerCase();
    if (validos.has(s) && !guias.includes(s) && guias.length < 2) guias.push(s);
  }
  const limpo = texto.replace(/\[guia:\s*[a-z0-9-]+\s*\]/gi, "").replace(/\n{3,}/g, "\n\n").trim();
  return { limpo, guias };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "método não permitido" }, 405);

  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "não autenticado" }, 401);
  if (!OPENAI_KEY) return json({ error: "O assistente está indisponível no momento." }, 503);

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: auth } } });
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
  const { data: { user } } = await sb.auth.getUser(auth.slice(7).trim());
  if (!user) return json({ error: "não autenticado" }, 401);

  // deno-lint-ignore no-explicit-any
  let corpo: Record<string, any> = {};
  try { corpo = await req.json(); } catch { /* corpo inválido */ }

  if (corpo.acao === "nota") {
    const nota = Number(corpo.nota);
    if (typeof corpo.log_id !== "string" || ![1, -1].includes(nota)) return json({ error: "feedback inválido" }, 400);
    const { error } = await sb.rpc("assistente_feedback", { p_log_id: corpo.log_id, p_nota: nota });
    if (error) return json({ error: "não consegui gravar" }, 500);
    return json({ ok: true });
  }

  const historico = (Array.isArray(corpo.messages) ? corpo.messages : [])
    // deno-lint-ignore no-explicit-any
    .filter((m: any) => (m?.role === "user" || m?.role === "assistant" || m?.role === "ia") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_HISTORICO)
    // deno-lint-ignore no-explicit-any
    .map((m: any) => ({ role: m.role === "user" ? "user" : "assistant", content: corta(m.content, MAX_MSG) }));
  if (!historico.length || historico[historico.length - 1].role !== "user") return json({ error: "mensagem inválida" }, 400);
  const pergunta = historico[historico.length - 1].content;
  const evo = typeof corpo.franchise_evo === "string" && EVO.test(corpo.franchise_evo) ? corpo.franchise_evo : null;
  // Tela de onde ela perguntou (botão do cabeçalho): ajuda em "como mudo isso aqui?".
  const tela = typeof corpo.tela === "string" ? corpo.tela.replace(/[^\p{L}\p{N} ›/-]/gu, "").trim().slice(0, 40) : "";

  const t0 = Date.now();
  // Conta sem perfil no app não usa (defesa a mais: o cadastro aberto está desligado e hoje não há usuário sem perfil).
  const { data: perfil } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!perfil?.role) return json({ error: "Sua conta ainda não está liberada no app. Toque em Falar com a Maxi." }, 403);
  const equipe = ["admin", "manager"].includes(perfil.role);
  const L = equipe ? LIMITES_EQUIPE : LIMITES;
  // Teto da rede (desligado por padrão) antes da reserva: pedido recusado por teto não gasta vaga dos limites.
  if (TETO_DIARIO_USD > 0) {
    const { data: gasto, error: eGasto } = await sb.rpc("assistente_gasto_hoje");
    if (eGasto) { console.error("teto", eGasto.message); return json({ error: "O assistente está indisponível no momento." }, 503); }
    if (Number(gasto || 0) >= TETO_DIARIO_USD) {
      return json({ error: "O assistente atingiu o limite de hoje e volta amanhã. Se for urgente, toque em Falar com a Maxi." }, 429);
    }
  }
  // Reserva a pergunta (linha em assistente_log com erro "em andamento") e confere os limites na mesma transação.
  const { data: reserva, error: eReserva } = await admin.rpc("assistente_reservar", {
    p_user: user.id, p_evo: evo, p_pergunta: corta(pergunta, 2000), p_modelo: MODELO,
    p_max_andamento: L.andamento, p_max_minuto: L.minuto, p_max_hora: L.hora, p_max_dia: L.dia,
  });
  if (eReserva || !reserva) { console.error("reserva", eReserva?.message); return json({ error: "O assistente está indisponível no momento." }, 503); }
  if (!reserva.ok) return json({ error: MSG_LIMITE[reserva.motivo] || MSG_LIMITE.minuto }, 429);
  const logId: string = reserva.id;
  // Completa a linha reservada (resposta, custo, ferramentas ou erro).
  // deno-lint-ignore no-explicit-any
  const grava = async (d: Record<string, any>): Promise<string | null> => {
    const uso: Uso = d.uso || { entrada: 0, cache: 0, saida: 0 };
    const { error } = await admin.from("assistente_log").update({
      resposta: d.resposta ? corta(d.resposta, 8000) : null,
      guias: d.guias || [],
      modelo: MODELO,
      tokens_in: uso.entrada,
      tokens_cached: uso.cache,
      tokens_out: uso.saida,
      custo_usd: Number((d.custo ?? 0).toFixed(6)),
      ms: Date.now() - t0,
      ferramentas: d.ferramentas || [],
      erro: d.erro ? corta(d.erro, 500) : null,
    }).eq("id", logId);
    if (error) { console.error("log", error.message); return null; }
    return logId;
  };

  // Data e hora só na última mensagem (o prefixo fixo fica no cache).
  const input = historico.map((m: { role: string; content: string }, i: number) =>
    i === historico.length - 1 ? { role: "user", content: `[Hoje: ${agoraBRT()}]${tela ? `\n[Tela aberta: ${tela}]` : ""}${equipe ? "\n[Quem pergunta: equipe Maxi]" : ""}\n${m.content}` } : m);

  try {
    // deno-lint-ignore no-explicit-any
    const conversa: any[] = [...input];
    const usadas: string[] = [];
    const comFerramentas = MODO_FERRAMENTAS === "1" || (MODO_FERRAMENTAS === "teste" && corpo.ferramentas_teste === true);
    let r = await perguntar(conversa, comFerramentas);
    let uso = r.uso;
    // Ferramentas: o modelo pede, a Edge lê com o JWT de quem pergunta e devolve; até 3 rodadas.
    for (let rodada = 0; rodada <= MAX_RODADAS_FERRAMENTA; rodada++) {
      // deno-lint-ignore no-explicit-any
      const chamadas = r.output.filter((o: any) => o.type === "function_call" && NOMES_FERRAMENTAS.includes(o.name));
      if (!chamadas.length) break;
      conversa.push(...r.output);
      for (const c of chamadas) {
        let args = {};
        try { args = JSON.parse(c.arguments || "{}"); } catch { /* argumento inválido: a ferramenta usa o padrão */ }
        usadas.push(c.name);
        const resultado = await executar(sb, evo, c.name, args, equipe || perfil.role === "customer_success");
        conversa.push({ type: "function_call_output", call_id: c.call_id, output: JSON.stringify(resultado) });
      }
      // Última rodada: responde com o que já leu (tool_choice none), senão a pergunta terminaria sem texto.
      r = await perguntar(conversa, comFerramentas, rodada >= MAX_RODADAS_FERRAMENTA - 1);
      uso = somaUso(uso, r.uso);
    }
    if (!r.texto) { // resposta vazia acontece em ~2% dos turnos: tenta mais uma vez
      const r2 = await perguntar(conversa, comFerramentas, true);
      uso = somaUso(uso, r2.uso);
      r = r2;
    }
    const custo = custoUsd(uso);
    if (!r.texto) throw new Error("resposta vazia");
    const { limpo, guias } = separarGuias(r.texto);
    const logId = await grava({ resposta: limpo, guias, uso, custo, ferramentas: usadas });
    return json({ answer: limpo, guias, ferramentas: usadas, log_id: logId });
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    console.error("assistente", msg);
    await grava({ erro: msg });
    return json({ error: "Não consegui responder agora. Tente de novo em instantes ou toque em Falar com a Maxi." }, 502);
  }
});
