// Assistente da franqueada (15/12/2026): chat da tela Ajuda que tira dúvida do app e da rede.
// Substitui o GPT "Assistente Maxi Massas" do ChatGPT (a OpenAI desligou os GPTs em 11/12/2026).
//
// POST { messages: [{role, content}], franchise_evo? } → { answer, guias: [slug], log_id }
// POST { acao: "nota", log_id, nota: 1 | -1 } → { ok }
//
// Base: conhecimento.ts, GERADO por `node scripts/gerar-conhecimento-assistente.mjs` a partir dos guias da
// Ajuda (src/lib/guiasAjuda.js), das perguntas frequentes e de base-maxi.md. Sem ferramentas e sem dado da
// unidade nesta versão: só responde "como faço" e regra da rede.
// Segurança: leitura e 👍/👎 com o JWT de quem perguntou. O log (`assistente_log`, de onde se afina o assistente)
// é gravado SÓ aqui, com a service role: a franqueada não tem insert (senão gravaria custo falso e travaria o teto
// da rede). Teto diário pela RPC `assistente_gasto_hoje()`.
// IA: OpenAI Responses, chave OPENAI_API_KEY_ASSESSOR (a mesma da Maxi do Assessor do CS); modelo pelo env
// ASSISTENTE_MODELO (padrão gpt-6.2-sol, esforço low).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.112.4";
import { CONHECIMENTO, SLUGS_GUIAS } from "./conhecimento.ts";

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
const TETO_DIARIO_USD = 3;
const LIMITE_POR_PESSOA = 40; // perguntas por dia: uma pessoa não esgota o teto da rede
// Cache de 12 h (16/12/2026): pergunta espaçada perdia o cache de 30 min e cada uma custava ~US$ 0,05 (base de
// 28 mil tokens). Com 12 h a base é escrita ~2 vezes por dia a 2,5× e o resto lê a 0,1×.
const CACHE_TTL = Deno.env.get("ASSISTENTE_CACHE_TTL") === "30m" ? "30m" : "12h";
const MAX_HISTORICO = 12;
const MAX_MSG = 2000;
const EVO = /^[a-z0-9_-]{3,60}$/i;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const corta = (s: unknown, n: number) => String(s ?? "").slice(0, n);

// Fixo para todo mundo (cache do prompt): data e unidade vão na mensagem do usuário.
const INSTRUCOES = `Você é o Assistente da Maxi Massas, dentro do app das franquias (app.maximassas.tech), na tela Ajuda. Quem pergunta é a franqueada ou o franqueado de uma unidade da rede, ou alguém da equipe dela. Seu trabalho é tirar dúvidas sobre como usar o app, sobre as regras da rede e sobre gestão e vendas da unidade (clientes, recompra, preço, promoções, marketing, organização), com base SÓ na BASE abaixo. A parte de gestão e vendas vem das apostilas da Universidade Maxi: ao usar uma, diga de qual (ex.: "está na apostila 20, Recompra, da Universidade Maxi").

COMO RESPONDER
- Português do Brasil, simples, cordial e curto, como uma colega da Maxi que conhece o app. Comece pela resposta, sem preâmbulo e sem repetir a pergunta.
- Para "como faço", dê os passos numerados (no máximo 6), com o nome EXATO do botão em **negrito**, como está no guia.
- Sem tabelas, sem títulos e sem emojis. Negrito só no nome do botão ou da tela.
- Quando a resposta vier de um guia, termine com a marca do guia em linha própria, exatamente assim: [guia:slug] (no máximo 2 marcas). O app transforma a marca no botão "Abrir o guia". Não escreva o slug no meio do texto.

O QUE NUNCA FAZER
- Nunca invente botão, tela, preço, prazo, regra ou função que não esteja na BASE. Se a BASE não responde, diga com franqueza que não tem essa informação e indique o botão **Falar com a Maxi**, nesta mesma tela.
- Você não vê os dados da unidade (vendas, estoque, pedidos, clientes, pagamentos). Se perguntarem um número da unidade, diga em qual tela do app ela encontra.
- Não prometa que a Maxi vai fazer algo nem que alguém vai retornar. Não diga "vou verificar" ou "vou avisar": você não consegue fazer isso.
- Valor de mensalidade ou pacote: não cite número.
- Se uma apostila e as regras da rede ou os guias do app disserem coisas diferentes (prazo, valor, botão), vale o que está nas regras da rede e nos guias: as apostilas são mais antigas.
- Assunto fora da Maxi e do app (receita, política, outra empresa): diga com gentileza que só ajuda com o app, a rede e a gestão da unidade Maxi.
- Problema que precisa da equipe (pedido errado ou faltando, cobrança, robô parado, número do WhatsApp bloqueado, acesso que não funciona depois do guia): explique o que der pela BASE e indique o **Falar com a Maxi**.

BASE
${CONHECIMENTO}`;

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
async function perguntar(input: any[]): Promise<{ texto: string; uso: Uso }> {
  const resp = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELO,
      // A base vai como 1ª mensagem do input, não em `instructions`: com `instructions` o cache não pegou
      // (12 chamadas seguidas com cached_tokens = 0 em 15/12/2026).
      input: [{ role: "developer", content: INSTRUCOES }, ...input],
      reasoning: { effort: ESFORCO },
      store: false,
      prompt_cache_key: "assistente-franqueada-v2",
      prompt_cache_options: { ttl: CACHE_TTL },
      max_output_tokens: 2000,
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

  const t0 = Date.now();
  // deno-lint-ignore no-explicit-any
  const grava = async (d: Record<string, any>): Promise<string | null> => {
    const uso: Uso = d.uso || { entrada: 0, cache: 0, saida: 0 };
    const { data, error } = await admin.from("assistente_log").insert({
      user_id: user.id,
      franchise_evo: evo,
      pergunta: corta(pergunta, 2000),
      resposta: d.resposta ? corta(d.resposta, 8000) : null,
      guias: d.guias || [],
      modelo: MODELO,
      tokens_in: uso.entrada,
      tokens_cached: uso.cache,
      tokens_out: uso.saida,
      custo_usd: Number((d.custo ?? 0).toFixed(6)),
      ms: Date.now() - t0,
      erro: d.erro ? corta(d.erro, 500) : null,
    }).select("id").single();
    if (error) { console.error("log", error.message); return null; }
    return data?.id ?? null;
  };

  const { data: gasto, error: eGasto } = await sb.rpc("assistente_gasto_hoje");
  if (eGasto) { console.error("teto", eGasto.message); return json({ error: "O assistente está indisponível no momento." }, 503); }
  if (Number(gasto || 0) >= TETO_DIARIO_USD) {
    await grava({ erro: "teto diário atingido" });
    return json({ error: "O assistente atingiu o limite de hoje e volta amanhã. Se for urgente, toque em Falar com a Maxi." }, 429);
  }
  const inicioDiaBRT = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())}T00:00:00-03:00`).toISOString();
  const { count: hojeDela } = await admin.from("assistente_log").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).gte("created_at", inicioDiaBRT);
  if ((hojeDela || 0) >= LIMITE_POR_PESSOA) {
    return json({ error: "Você chegou ao limite de perguntas de hoje. Amanhã tem mais! Se for urgente, toque em Falar com a Maxi." }, 429);
  }

  // Data e hora só na última mensagem (o prefixo fixo fica no cache).
  const input = historico.map((m: { role: string; content: string }, i: number) =>
    i === historico.length - 1 ? { role: "user", content: `[Hoje: ${agoraBRT()}]\n${m.content}` } : m);

  try {
    let r = await perguntar(input);
    let custo = custoUsd(r.uso);
    if (!r.texto) { // resposta vazia acontece em ~2% dos turnos: tenta mais uma vez
      const r2 = await perguntar(input);
      custo += custoUsd(r2.uso);
      r = { texto: r2.texto, uso: somaUso(r.uso, r2.uso) };
    }
    if (!r.texto) throw new Error("resposta vazia");
    const { limpo, guias } = separarGuias(r.texto);
    const logId = await grava({ resposta: limpo, guias, uso: r.uso, custo });
    return json({ answer: limpo, guias, log_id: logId });
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    console.error("assistente", msg);
    await grava({ erro: msg });
    return json({ error: "Não consegui responder agora. Tente de novo em instantes ou toque em Falar com a Maxi." }, 502);
  }
});
