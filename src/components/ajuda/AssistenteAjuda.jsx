import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MarkdownSimples from "@/components/customer-success/MarkdownSimples";
import { acharGuia, ehEquipe } from "@/lib/guiasAjuda";
import { registrarEvento } from "@/lib/telemetria";
import { listarFranquias } from "@/lib/franchisesCache";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import SeletorUnidadeNonna, { unidadeDaUrl } from "@/components/ajuda/SeletorUnidadeNonna";

// Nonna, a assistente da franqueada (15/12/2026; nome em 16/12): substitui o GPT "Assistente Maxi Massas" do ChatGPT.
// Edge `assistente-franqueada` (base = guias da Ajuda + perguntas frequentes + regras da rede + apostilas; ferramentas
// só de leitura com os números da unidade). Duas formas: `cartao` (tela Ajuda) e `gaveta` (o "?" do cabeçalho, em
// todas as telas: NonnaGaveta). Cada pergunta fica em `assistente_log` (a equipe lê para afinar). A conversa fica no
// sessionStorage e é a MESMA nas duas formas (evento EVENTO_CONVERSA avisa a outra instância aberta).
// Interface de 16/12/2026 (Nelson: "estilo dos melhores LLM"): conversa ocupa a altura toda, resposta sem balão com
// a marca da Nonna, texto aparecendo aos poucos (a Edge devolve tudo de uma vez; o efeito é só na tela e respeita
// "reduzir movimento"), copiar, 👍/👎, tentar de novo, caixa que cresce e botão redondo de enviar.
const chaveDe = (userId, evo) => `assistente-ajuda-v1:${userId || "-"}:${evo || "-"}`;
const EVENTO_CONVERSA = "nonna-conversa";
const EVENTO_UNIDADE = "nonna-unidade-equipe";
const chaveUnidadeEquipe = (userId) => `nonna-unidade-equipe:${userId || "-"}`;
const SUGESTOES = [
  { icone: "point_of_sale", texto: "Quanto eu vendi este mês?" },
  { icone: "trending_up", texto: "Faz uma análise do meu mês" },
  { icone: "inventory_2", texto: "O que está acabando no estoque?" },
  { icone: "local_shipping", texto: "Até quando posso fazer o pedido da semana?" },
];
// Equipe (admin/manager): pergunta pela unidade escolhida no seletor da conversa. Todas precisam de unidade.
const SUGESTOES_EQUIPE = [
  { icone: "trending_up", texto: "Faz uma análise do mês desta unidade" },
  { icone: "point_of_sale", texto: "Quanto esta unidade vendeu este mês?" },
  { icone: "inventory_2", texto: "O que está acabando no estoque dela?" },
  { icone: "local_shipping", texto: "Quais foram os últimos pedidos dela à fábrica?" },
];
const ESPERA = [
  [0, "Pensando"],
  [3500, "Conferindo os dados"],
  [9000, "Quase lá"],
];

function lerConversa(chave) {
  try { return JSON.parse(sessionStorage.getItem(chave) || "[]"); } catch { return []; }
}
const semMovimento = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function MarcaNonna({ tamanho = "md" }) {
  const t = tamanho === "lg" ? "h-14 w-14 text-2xl" : tamanho === "sm" ? "h-7 w-7 text-xs" : "h-10 w-10 text-base";
  return (
    <span
      aria-hidden="true"
      className={`${t} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-gold font-plus-jakarta font-extrabold text-white shadow-sm`}
    >
      N
    </span>
  );
}

// Texto que aparece aos poucos (só na resposta que acabou de chegar).
function useRevelar(texto, ativo) {
  const [n, setN] = useState(ativo ? 0 : texto.length);
  useEffect(() => {
    if (!ativo || semMovimento()) { setN(texto.length); return undefined; }
    const total = texto.length;
    const duracao = Math.min(1600, Math.max(350, total * 7));
    const inicio = performance.now();
    let id;
    const passo = (agora) => {
      const k = Math.min(1, (agora - inicio) / duracao);
      setN(Math.round(total * k));
      if (k < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [texto, ativo]);
  if (n >= texto.length) return { visivel: texto, pronto: true };
  // Corta no fim de uma palavra e fecha o **negrito** que ficou aberto, para não piscar asterisco solto.
  let v = texto.slice(0, n);
  const espaco = v.search(/\s\S*$/);
  if (espaco > 0) v = v.slice(0, espaco);
  if ((v.match(/\*\*/g) || []).length % 2) v += "**";
  return { visivel: v, pronto: false };
}

function RespostaNonna({ m, i, role, onAbrir, avaliar, tentarDeNovo, nova }) {
  const { visivel, pronto } = useRevelar(m.content || "", nova);
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(m.content || "");
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
      registrarEvento("nonna_copiar");
    } catch { /* sem área de transferência */ }
  };
  if (m.erro) {
    return (
      <div className="flex gap-3 animate-in fade-in duration-300">
        <MarcaNonna tamanho="sm" />
        <div className="min-w-0 flex-1 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-[15px] text-ink">
          <p>{m.content}</p>
          <button type="button" onClick={tentarDeNovo}
            className="mt-1 -ml-2 flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-brand hover:bg-white/60">
            <MaterialIcon icon="refresh" size={18} /> Tentar de novo
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-3 animate-in fade-in slide-in-from-bottom-1 duration-300">
      <MarcaNonna tamanho="sm" />
      <div className="min-w-0 flex-1 pt-0.5 text-[15px] leading-relaxed text-ink [&_li]:my-0.5 [&_p]:my-1.5">
        <MarkdownSimples texto={visivel} />
        {pronto && (m.guias || []).length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            {m.guias.map((slug) => {
              const g = acharGuia(slug, role);
              return g ? (
                <button key={slug} type="button" onClick={() => onAbrir(slug)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-surface-line bg-white px-3 py-2 text-left text-sm font-semibold text-ink shadow-sm transition-colors hover:border-brand/40 hover:text-brand animate-in fade-in duration-300">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <MaterialIcon icon="menu_book" size={16} />
                  </span>
                  <span className="min-w-0 flex-1">{g.titulo}</span>
                  <span className="text-xs font-medium text-ink-3">Abrir guia</span>
                </button>
              ) : null;
            })}
          </div>
        )}
        {pronto && (
          <div className="-ml-2.5 mt-1 flex items-center text-ink-3 animate-in fade-in duration-300">
            <button type="button" onClick={copiar} aria-label={copiado ? "Copiado" : "Copiar resposta"} title={copiado ? "Copiado" : "Copiar"}
              className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-surface-2 hover:text-ink">
              <MaterialIcon icon={copiado ? "check" : "content_copy"} size={17} />
            </button>
            {m.logId && (m.nota ? (
              <span className="ml-1 text-xs">{m.nota === 1 ? "Obrigado pelo retorno!" : "Obrigado, vamos melhorar essa resposta."}</span>
            ) : (
              <>
                <button type="button" onClick={() => avaliar(i, 1)} aria-label="Ajudou" title="Ajudou"
                  className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-surface-2 hover:text-ink">
                  <MaterialIcon icon="thumb_up" size={17} />
                </button>
                <button type="button" onClick={() => avaliar(i, -1)} aria-label="Não ajudou" title="Não ajudou"
                  className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-surface-2 hover:text-ink">
                  <MaterialIcon icon="thumb_down" size={17} />
                </button>
              </>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Pensando() {
  const [rotulo, setRotulo] = useState(ESPERA[0][1]);
  useEffect(() => {
    const ids = ESPERA.slice(1).map(([ms, r]) => setTimeout(() => setRotulo(r), ms));
    return () => ids.forEach(clearTimeout);
  }, []);
  return (
    <div className="flex items-center gap-3 animate-in fade-in duration-300" role="status" aria-live="polite">
      <MarcaNonna tamanho="sm" />
      <div className="flex items-center gap-2 text-sm text-ink-3">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 150, 300].map((d) => (
            <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand/70" style={{ animationDelay: `${d}ms` }} />
          ))}
        </span>
        <span>{rotulo}…</span>
      </div>
    </div>
  );
}

export default function AssistenteAjuda({ role, onAbrir, variante = "cartao", tela = "Ajuda", guiaTela = null, rodape = null }) {
  const gaveta = variante === "gaveta";
  const origem = useRef(Math.random().toString(36).slice(2)); // ignora o próprio aviso de conversa mudada
  const { user, selectedFranchise } = useAuth();
  const location = useLocation();
  // Equipe Maxi: não tem o seletor do topo; escolhe a unidade aqui (SeletorUnidadeNonna). A franqueada segue com a
  // unidade do topo. A escolha fica no sessionStorage e vale para o cartão e a gaveta (EVENTO_UNIDADE).
  const equipe = ehEquipe(role);
  const evoDaTela = equipe ? unidadeDaUrl(location) : null;
  const [evoEquipe, setEvoEquipe] = useState(() => {
    if (!equipe) return null;
    try { return evoDaTela || sessionStorage.getItem(chaveUnidadeEquipe(user?.id)) || null; } catch { return evoDaTela; }
  });
  const [franquias, setFranquias] = useState([]);
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [perguntaEspera, setPerguntaEspera] = useState(null); // sugestão tocada antes de escolher a unidade
  const evo = equipe ? evoEquipe : selectedFranchise?.evolution_instance_id || null;
  // Conversa por usuário e por unidade: outra pessoa na mesma aba, ou a troca de unidade, não herda o histórico.
  const chave = chaveDe(user?.id, evo);
  const [msgs, setMsgs] = useState(() => lerConversa(chave));
  const chaveAtual = useRef(chave);
  const [texto, setTexto] = useState("");
  const [pendente, setPendente] = useState(false);
  const [novaIdx, setNovaIdx] = useState(-1); // resposta que acabou de chegar (a única que "digita")
  const rolagemRef = useRef(null);
  const caixaRef = useRef(null);
  const colado = useRef(true); // a pessoa está no fim da conversa? (se subiu para ler, não puxa para baixo)
  const alvoTopo = useRef(null); // resposta nova: rolar só até a pergunta dela chegar ao topo

  const escolherUnidade = useCallback((novo) => {
    setEvoEquipe(novo);
    try {
      sessionStorage.setItem(chaveUnidadeEquipe(user?.id), novo);
      window.dispatchEvent(new CustomEvent(EVENTO_UNIDADE, { detail: { evo: novo, origem: origem.current } }));
    } catch { /* sem storage */ }
  }, [user?.id]);
  useEffect(() => {
    if (!equipe) return undefined;
    let vivo = true;
    listarFranquias().then((l) => { if (vivo) setFranquias(l || []); }).catch(() => { /* seletor mostra "Carregando" */ });
    const ouvir = (e) => { if (e.detail?.origem !== origem.current && e.detail?.evo) setEvoEquipe(e.detail.evo); };
    window.addEventListener(EVENTO_UNIDADE, ouvir);
    return () => { vivo = false; window.removeEventListener(EVENTO_UNIDADE, ouvir); };
  }, [equipe]);
  // Unidade guardada (ou vinda da URL) que não está na lista de quem pergunta: descarta, para não mandar à Edge um
  // evo que só volta "não está entre as suas" com o seletor dizendo "Escolher unidade".
  useEffect(() => {
    if (!franquias.length || !evoEquipe || franquias.some((f) => f.evolution_instance_id === evoEquipe)) return;
    setEvoEquipe(null);
    try { sessionStorage.removeItem(chaveUnidadeEquipe(user?.id)); } catch { /* sem storage */ }
  }, [franquias, evoEquipe, user?.id]);
  // Abriu a Ficha (ou o Mural/Financeiro de uma unidade): a Nonna passa a falar dela, e ela fica guardada para as
  // outras telas (também quando já veio da URL no primeiro desenho).
  useEffect(() => { if (evoDaTela) escolherUnidade(evoDaTela); }, [evoDaTela]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (chaveAtual.current === chave) return;
    chaveAtual.current = chave;
    setNovaIdx(-1);
    setMsgs(lerConversa(chave));
  }, [chave]);
  useEffect(() => {
    try {
      const novo = JSON.stringify(msgs.slice(-20));
      if (sessionStorage.getItem(chaveAtual.current) === novo) return;
      sessionStorage.setItem(chaveAtual.current, novo);
      window.dispatchEvent(new CustomEvent(EVENTO_CONVERSA, { detail: { chave: chaveAtual.current, origem: origem.current } }));
    } catch { /* sem storage */ }
  }, [msgs]);
  // A outra forma (cartão × gaveta) mudou a conversa: relê.
  useEffect(() => {
    const ouvir = (e) => {
      if (e.detail?.origem === origem.current || e.detail?.chave !== chaveAtual.current) return;
      setNovaIdx(-1);
      setMsgs(lerConversa(chaveAtual.current));
    };
    window.addEventListener(EVENTO_CONVERSA, ouvir);
    return () => window.removeEventListener(EVENTO_CONVERSA, ouvir);
  }, []);

  const descer = useCallback((forcar = false) => {
    const el = rolagemRef.current;
    if (el && (forcar || colado.current)) el.scrollTop = el.scrollHeight;
  }, []);
  // Pergunta enviada ou "pensando": vai ao fim. Resposta nova: a pergunta dela sobe para o topo e a resposta aparece
  // embaixo, sem empurrar a leitura para o último parágrafo (resposta longa, como a análise do mês).
  useLayoutEffect(() => {
    const el = rolagemRef.current;
    const ultima = msgs.length - 1;
    if (el && !pendente && novaIdx === ultima && msgs[ultima]?.role === "ia") {
      const pergunta = el.querySelector(`[data-msg="${ultima - 1}"]`);
      if (pergunta) {
        alvoTopo.current = Math.max(0, pergunta.offsetTop - 12);
        colado.current = false;
        el.scrollTop = alvoTopo.current; // o navegador limita; o ResizeObserver continua até chegar
        return;
      }
    }
    descer(true);
  }, [msgs.length, pendente, descer]); // novaIdx muda junto com msgs.length
  // Acompanha a resposta enquanto ela cresce (texto aparecendo, guia e botões no fim), se a pessoa está no fim.
  const conteudoRef = useRef(null);
  useEffect(() => {
    const el = conteudoRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      const r = rolagemRef.current;
      if (r && alvoTopo.current != null) { if (r.scrollTop < alvoTopo.current) r.scrollTop = alvoTopo.current; }
      else descer();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [msgs.length === 0, descer]);
  // Só solta quando a PESSOA rola para cima: o texto crescendo também gera rolagem, e não pode soltar.
  const ultimoTopo = useRef(0);
  const aoRolar = () => {
    const el = rolagemRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) colado.current = true;
    else if (el.scrollTop < ultimoTopo.current - 4) { colado.current = false; alvoTopo.current = null; }
    ultimoTopo.current = el.scrollTop;
  };

  // Caixa de texto cresce com o texto (até ~6 linhas).
  useLayoutEffect(() => {
    const el = caixaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [texto]);

  async function enviar(pergunta, base = msgs) {
    const p = String(pergunta || "").trim();
    if (!p || pendente) return;
    const novas = [...base, { role: "user", content: p }];
    const chaveDoEnvio = chaveAtual.current;
    // A equipe pode trocar de unidade enquanto espera: a resposta vai para a conversa de onde a pergunta saiu
    // (no sessionStorage dela), nunca para a da unidade nova.
    const anexar = (resposta, nova = false) => {
      if (chaveAtual.current !== chaveDoEnvio) {
        try { sessionStorage.setItem(chaveDoEnvio, JSON.stringify([...lerConversa(chaveDoEnvio), resposta].slice(-20))); } catch { /* sem storage */ }
        return;
      }
      if (nova) setNovaIdx(novas.length);
      setMsgs((m) => [...m, resposta]);
    };
    setMsgs(novas);
    setTexto("");
    setPendente(true);
    colado.current = true;
    alvoTopo.current = null;
    try { registrarEvento("assistente_pergunta"); } catch { /* telemetria não derruba */ }
    try {
      const { data, error } = await supabase.functions.invoke("assistente-franqueada", {
        body: {
          messages: novas.filter((m) => !m.erro).map(({ role: r, content }) => ({ role: r, content })),
          franchise_evo: evo || undefined,
          tela,
        },
      });
      if (error) {
        let detalhe = "";
        try { detalhe = (await error.context?.json?.())?.error || ""; } catch { /* sem corpo */ }
        throw new Error(detalhe || "Não consegui responder agora. Tente de novo em instantes.");
      }
      anexar({ role: "ia", content: data.answer, guias: data.guias || [], logId: data.log_id }, true);
    } catch (e) {
      anexar({ role: "ia", content: e.message, erro: true });
    } finally {
      setPendente(false);
      // Só no computador: no celular o teclado subiria por cima da resposta.
      if (window.matchMedia?.("(pointer: fine)").matches) setTimeout(() => caixaRef.current?.focus({ preventScroll: true }), 0);
    }
  }

  // Tira a resposta com erro e a pergunta dela, e pergunta de novo.
  function tentarDeNovo(i) {
    const pergunta = msgs[i - 1]?.role === "user" ? msgs[i - 1].content : null;
    if (!pergunta) return;
    enviar(pergunta, msgs.slice(0, i - 1));
  }

  async function avaliar(i, nota) {
    const m = msgs[i];
    if (!m?.logId || m.nota) return;
    setMsgs((lista) => lista.map((x, k) => (k === i ? { ...x, nota } : x)));
    try {
      await supabase.functions.invoke("assistente-franqueada", { body: { acao: "nota", log_id: m.logId, nota } });
    } catch { /* o 👍/👎 não pode atrapalhar */ }
  }

  // Sugestão tocada sem unidade escolhida: abre o seletor e pergunta assim que a unidade for escolhida (depois que a
  // conversa da unidade nova foi carregada, por isso o teste da chave).
  useEffect(() => {
    if (!perguntaEspera || !evo || chaveAtual.current !== chave || pendente) return;
    const p = perguntaEspera;
    setPerguntaEspera(null);
    enviar(p, lerConversa(chave));
  }, [perguntaEspera, evo, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fechou a lista sem escolher unidade: esquece a sugestão (senão ela iria sozinha numa escolha bem depois).
  useEffect(() => { if (!seletorAberto && !evo) setPerguntaEspera(null); }, [seletorAberto, evo]);
  const tocarSugestao = (t) => {
    if (equipe && !evo) { setPerguntaEspera(t); setSeletorAberto(true); return; }
    enviar(t);
  };
  const unidadeAtual = equipe ? franquias.find((f) => f.evolution_instance_id === evo) : null;
  const sugestoes = equipe ? SUGESTOES_EQUIPE : SUGESTOES;

  const vazia = msgs.length === 0;
  const podeEnviar = !pendente && texto.trim().length > 0;

  return (
    <section
      aria-label="Nonna, a assistente da Maxi"
      className={gaveta
        ? "flex h-full min-h-0 flex-col bg-white"
        : "flex h-[640px] max-h-[80vh] min-h-[460px] flex-col overflow-hidden rounded-2xl border border-surface-line bg-white"}
    >
      {/* Cabeçalho */}
      <header className={`flex shrink-0 items-center gap-3 border-b border-surface-line px-4 py-3 ${gaveta ? "pr-14" : ""}`}>
        <MarcaNonna />
        <div className="min-w-0 flex-1">
          <p className="font-plus-jakarta text-base font-bold leading-tight text-ink">{gaveta ? "Nonna" : "Pergunte à Nonna"}</p>
          <p className="truncate text-xs text-ink-3">Assistente da Maxi</p>
        </div>
        {!vazia && !pendente && (
          <button type="button" onClick={() => { setMsgs([]); setNovaIdx(-1); }} title="Nova conversa"
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink">
            <MaterialIcon icon="refresh" size={18} />
            <span className="hidden sm:inline">Nova conversa</span>
            <span className="sr-only sm:hidden">Nova conversa</span>
          </button>
        )}
      </header>

      {equipe && (
        <SeletorUnidadeNonna franquias={franquias} evo={evo} onEscolher={escolherUnidade}
          aberto={seletorAberto} setAberto={setSeletorAberto} travado={pendente} />
      )}

      {/* Conversa */}
      <div ref={rolagemRef} onScroll={aoRolar} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {vazia ? (
          <div className="flex min-h-full flex-col items-center justify-center px-5 py-8 text-center animate-in fade-in duration-500">
            <MarcaNonna tamanho="lg" />
            <h2 className="mt-4 font-plus-jakarta text-xl font-bold text-ink">Oi! Eu sou a Nonna.</h2>
            <p className="mt-1 max-w-xs text-sm text-ink-2">
              {!equipe
                ? "Pergunte sobre o app, as regras da rede ou os números da sua unidade."
                : unidadeAtual
                  ? `Pergunte sobre os números de ${nomeDaUnidade(unidadeAtual)}, o app ou as regras da rede.`
                  : "Escolha a unidade acima para ver os números dela. Dúvida do app ou da rede não precisa de unidade."}
            </p>
            {guiaTela && (
              <button type="button" onClick={() => onAbrir(guiaTela.slug)}
                className="mt-4 flex min-h-11 items-center gap-2 rounded-full border border-brand/25 bg-brand-soft/60 px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand-soft">
                <MaterialIcon icon="menu_book" size={17} />
                <span className="text-left">Guia desta tela: {guiaTela.titulo}</span>
              </button>
            )}
            <div className="mt-6 grid w-full max-w-md grid-cols-1 gap-2 sm:grid-cols-2">
              {sugestoes.map((s) => (
                <button key={s.texto} type="button" onClick={() => tocarSugestao(s.texto)}
                  className="group flex min-h-[64px] items-start gap-3 rounded-2xl border border-surface-line bg-white p-3 text-left text-sm text-ink shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md active:translate-y-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-2 transition-colors group-hover:bg-brand-soft group-hover:text-brand">
                    <MaterialIcon icon={s.icone} size={18} />
                  </span>
                  <span className="pt-1 font-medium leading-snug">{s.texto}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div ref={conteudoRef} className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-5">
            {msgs.map((m, i) => (m.role === "user" ? (
              <div key={i} data-msg={i} className="flex justify-end animate-in fade-in slide-in-from-bottom-1 duration-200">
                <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-surface-2 px-4 py-2.5 text-[15px] leading-relaxed text-ink">
                  {m.content}
                </div>
              </div>
            ) : (
              <RespostaNonna key={i} m={m} i={i} role={role} onAbrir={onAbrir} avaliar={avaliar}
                tentarDeNovo={() => tentarDeNovo(i)} nova={i === novaIdx} />
            )))}
            {pendente && <Pensando />}
          </div>
        )}
      </div>

      {/* Caixa de mensagem */}
      <div className="shrink-0 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        <form
          onSubmit={(e) => { e.preventDefault(); enviar(texto); }}
          className="mx-auto flex max-w-2xl items-end gap-2 rounded-[26px] border border-surface-line bg-white p-1.5 pl-4 shadow-[0_2px_12px_rgba(41,23,21,0.08)] transition-shadow focus-within:border-ink-4 focus-within:shadow-[0_4px_18px_rgba(41,23,21,0.12)]"
        >
          <textarea
            ref={caixaRef}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(texto); } }}
            rows={1}
            maxLength={1500}
            placeholder="Pergunte à Nonna"
            aria-label="Sua pergunta para a Nonna"
            data-nonna-caixa={gaveta ? "gaveta" : "cartao"}
            className="max-h-[168px] min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <button type="submit" disabled={!podeEnviar} aria-label="Enviar"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all ${podeEnviar ? "bg-brand text-white shadow-sm hover:bg-brand-dark active:scale-95" : "bg-surface-2 text-ink-4"}`}>
            <MaterialIcon icon="arrow_upward" size={20} />
          </button>
        </form>
        <p className="mt-1.5 text-center text-[11px] text-ink-3">A Nonna pode errar. Confira os números na tela do app.</p>
        {rodape}
      </div>
    </section>
  );
}
