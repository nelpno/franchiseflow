import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MarkdownSimples from "@/components/customer-success/MarkdownSimples";
import MarcaNonna from "@/components/ajuda/MarcaNonna";
import { acharGuia, ehEquipe } from "@/lib/guiasAjuda";
import { registrarEvento } from "@/lib/telemetria";
import { listarFranquias } from "@/lib/franchisesCache";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import SeletorUnidadeNonna, { unidadeDaUrl } from "@/components/ajuda/SeletorUnidadeNonna";
import { blocosDaResposta, continuacoes, sugestoesDaTela, textoParaCopiar } from "@/lib/nonnaSugestoes";

// Nonna, a assistente da franqueada (15/12/2026; nome em 16/12): substitui o GPT "Assistente Maxi Massas" do ChatGPT.
// Edge `assistente-franqueada` (base = guias da Ajuda + perguntas frequentes + regras da rede + apostilas; ferramentas
// só de leitura com os números da unidade). Duas formas: `cartao` (tela Ajuda) e `gaveta` (o "?" do cabeçalho, em
// todas as telas: NonnaGaveta). Cada pergunta fica em `assistente_log` (a equipe lê para afinar). A conversa fica no
// sessionStorage e é a MESMA nas duas formas (evento EVENTO_CONVERSA avisa a outra instância aberta).
// Interface de 16/12/2026 (Nelson: "estilo dos melhores LLM"): conversa ocupa a altura toda, resposta sem balão com
// a marca da Nonna, texto aparecendo aos poucos (a Edge devolve tudo de uma vez; o efeito é só na tela e respeita
// "reduzir movimento"), copiar, 👍/👎, tentar de novo, caixa que cresce e botão redondo de enviar.
// 24/12/2026: sugestões por tela e 2 perguntas de continuação (src/lib/nonnaSugestoes.js), texto pronto em quadro com
// "Copiar texto", evento `nonna:abrir` e cartão da Ajuda compacto até a 1ª pergunta.
const chaveDe = (userId, evo) => `assistente-ajuda-v1:${userId || "-"}:${evo || "-"}`;
const EVENTO_CONVERSA = "nonna-conversa";
const EVENTO_UNIDADE = "nonna-unidade-equipe";
const chaveUnidadeEquipe = (userId) => `nonna-unidade-equipe:${userId || "-"}`;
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

function RespostaNonna({ m, i, role, onAbrir, avaliar, tentarDeNovo, nova, seguintes, onPerguntar }) {
  const { visivel, pronto } = useRevelar(m.content || "", nova);
  const [copiado, setCopiado] = useState(null); // "tudo" ou a posição do quadro
  const copiar = async (conteudo, qual) => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(conteudo));
      setCopiado(qual);
      setTimeout(() => setCopiado(null), 1600);
      registrarEvento("nonna_copiar", { detalhe: qual === "tudo" ? "resposta" : "texto pronto" });
    } catch { toast.error("Não consegui copiar. Segure o dedo no texto para copiar."); }
  };
  const tudo = () => blocosDaResposta(m.content).map((b) => b.texto).join("\n\n");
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
        {blocosDaResposta(visivel).map((b, k) => (b.tipo === "pronto" ? (
          <div key={k} className="my-2 rounded-2xl border border-surface-line bg-surface p-3">
            <MarkdownSimples texto={b.texto} />
            {pronto && (
              <button type="button" onClick={() => copiar(b.texto, k)}
                className="mt-2 flex min-h-11 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-dark active:scale-[0.98]">
                <MaterialIcon icon={copiado === k ? "check" : "content_copy"} size={17} />
                {copiado === k ? "Copiado" : "Copiar texto"}
              </button>
            )}
          </div>
        ) : (
          <MarkdownSimples key={k} texto={b.texto} />
        )))}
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
            <button type="button" onClick={() => copiar(tudo(), "tudo")} aria-label={copiado === "tudo" ? "Copiado" : "Copiar resposta"}
              title={copiado === "tudo" ? "Copiado" : "Copiar"}
              className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-surface-2 hover:text-ink">
              <MaterialIcon icon={copiado === "tudo" ? "check" : "content_copy"} size={17} />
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
        {pronto && seguintes.length > 0 && (
          <div className="mt-1 flex flex-col items-start gap-2 animate-in fade-in duration-300">
            {seguintes.map((t) => (
              <button key={t} type="button" onClick={() => onPerguntar(t)}
                className="flex min-h-11 items-center gap-2 rounded-2xl border border-surface-line bg-white px-3.5 py-2 text-left text-sm font-medium text-ink shadow-sm transition-colors hover:border-brand/40 hover:text-brand">
                <MaterialIcon icon="arrow_forward" size={16} className="shrink-0 text-ink-3" />
                <span>{t}</span>
              </button>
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

export default function AssistenteAjuda({ role, onAbrir, variante = "cartao", tela = "Ajuda", guiaTela = null, rodape = null, pedido = null, onPedidoFeito }) {
  const gaveta = variante === "gaveta";
  const guia = guiaTela ? acharGuia(guiaTela, role) : null; // `guiaTela` é o slug: quem chama não carrega os guias
  const origem = useRef(Math.random().toString(36).slice(2)); // ignora o próprio aviso de conversa mudada
  const { user, selectedFranchise } = useAuth();
  const location = useLocation();
  // Equipe Maxi: não tem o seletor do topo; escolhe a unidade aqui (SeletorUnidadeNonna). A franqueada segue com a
  // unidade do topo. A escolha fica no sessionStorage e vale para o cartão e a gaveta (EVENTO_UNIDADE).
  const equipe = ehEquipe(role);
  const [evoEquipe, setEvoEquipe] = useState(() => {
    if (!equipe) return null;
    try { return sessionStorage.getItem(chaveUnidadeEquipe(user?.id)) || null; } catch { return null; }
  });
  const [franquias, setFranquias] = useState([]);
  const [seletorAberto, setSeletorAberto] = useState(false);
  // `?id=` e afins só valem se forem de uma unidade da lista (em outra tela o `id` pode ser de outra coisa).
  const daUrl = equipe ? unidadeDaUrl(location) : null;
  const evoDaTela = franquias.some((f) => f.evolution_instance_id === daUrl) ? daUrl : null;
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
  // Unidade guardada que não está na lista de quem pergunta: descarta, para não mandar à Edge um
  // evo que só volta "não está entre as suas" com o seletor dizendo "Escolher unidade".
  useEffect(() => {
    if (!franquias.length || !evoEquipe || franquias.some((f) => f.evolution_instance_id === evoEquipe)) return;
    setEvoEquipe(null);
    try { sessionStorage.removeItem(chaveUnidadeEquipe(user?.id)); } catch { /* sem storage */ }
  }, [franquias, evoEquipe, user?.id]);
  // Abriu a Ficha (ou outra tela de uma unidade): a Nonna passa a falar dela, e ela fica guardada para as outras telas.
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
    // Conversa vazia começa no alto: rolar ao fim cortava o avatar no celular.
    if (!msgs.length) { if (el) el.scrollTop = 0; return; }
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

  // Gaveta no computador: o cursor já vai para a caixa (no celular o teclado cobriria as sugestões). Fica aqui porque a
  // caixa só existe depois que este código baixa.
  useEffect(() => {
    if (!gaveta || !window.matchMedia?.("(pointer: fine)").matches) return undefined;
    const id = setTimeout(() => caixaRef.current?.focus(), 50);
    return () => clearTimeout(id);
  }, [gaveta]);

  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);

  async function enviar(pergunta, base = msgs) {
    const p = String(pergunta || "").trim();
    if (!p || pendente) return;
    const novas = [...base, { role: "user", content: p }];
    const chaveDoEnvio = chaveAtual.current;
    // Trocou de unidade ou fechou a gaveta enquanto esperava: a resposta vai para a conversa de onde a pergunta saiu
    // (no sessionStorage dela), e não se perde.
    const anexar = (resposta, nova = false) => {
      if (!montado.current || chaveAtual.current !== chaveDoEnvio) {
        try {
          sessionStorage.setItem(chaveDoEnvio, JSON.stringify([...lerConversa(chaveDoEnvio), resposta].slice(-20)));
          window.dispatchEvent(new CustomEvent(EVENTO_CONVERSA, { detail: { chave: chaveDoEnvio, origem: origem.current } }));
        } catch { /* sem storage */ }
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
      anexar({ role: "ia", content: data.answer, guias: data.guias || [], ferramentas: data.ferramentas || [], logId: data.log_id }, true);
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

  // Pergunta que veio de fora (`nonna:abrir`): a gaveta recebe em `pedido`; o cartão da Ajuda escuta ele mesmo.
  const [pedidoAqui, setPedidoAqui] = useState(null);
  const secaoRef = useRef(null);
  useEffect(() => {
    if (gaveta) return undefined;
    const ouvir = (e) => {
      e.nonnaAtendido = true;
      secaoRef.current?.scrollIntoView({ behavior: semMovimento() ? "auto" : "smooth", block: "start" });
      const t = String(e.detail?.pergunta || "").trim();
      if (t) setPedidoAqui({ texto: t });
      else caixaRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("nonna:abrir", ouvir);
    return () => window.removeEventListener("nonna:abrir", ouvir);
  }, [gaveta]);
  const deFora = pedido || pedidoAqui;
  const atendido = useRef(null);
  useEffect(() => {
    if (!deFora || atendido.current === deFora || chaveAtual.current !== chave) return;
    atendido.current = deFora;
    setPedidoAqui(null);
    onPedidoFeito?.();
    if (pendente) setTexto(deFora.texto);
    else enviar(deFora.texto, lerConversa(chave));
  }, [deFora, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const unidadeAtual = equipe ? franquias.find((f) => f.evolution_instance_id === evo) : null;
  const sugestoes = sugestoesDaTela({ pathname: location.pathname, search: location.search, equipe, comUnidade: !!evo });

  const vazia = msgs.length === 0;
  const podeEnviar = !pendente && texto.trim().length > 0;
  const ultima = msgs[msgs.length - 1];
  const seguintes = ultima?.role === "ia" && !ultima.erro && !pendente
    ? continuacoes({
      pergunta: msgs[msgs.length - 2]?.content,
      ferramentas: ultima.ferramentas,
      guias: ultima.guias,
      temTexto: blocosDaResposta(ultima.content).some((b) => b.tipo === "pronto"),
      equipe,
      comUnidade: !!evo,
      jaPerguntadas: msgs.filter((m) => m.role === "user").map((m) => m.content),
    })
    : [];
  const listaDeSugestoes = (
    <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
      {sugestoes.map((s) => (
        <button key={s.texto} type="button" onClick={() => enviar(s.texto)}
          className="group flex min-h-12 items-center gap-3 rounded-2xl border border-surface-line bg-white p-2.5 text-left text-sm text-ink shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md active:translate-y-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-2 transition-colors group-hover:bg-brand-soft group-hover:text-brand">
            <MaterialIcon icon={s.icone} size={18} />
          </span>
          <span className="font-medium leading-snug">{s.texto}</span>
        </button>
      ))}
    </div>
  );

  return (
    <section
      ref={secaoRef}
      aria-label="Nonna, a assistente da Maxi"
      data-nonna-cartao={gaveta ? undefined : ""}
      // O cartão fica compacto até a 1ª pergunta (e sem overflow-hidden, para a lista de unidades não ser cortada).
      className={gaveta
        ? "flex h-full min-h-0 flex-col bg-white"
        : `flex scroll-mt-20 flex-col rounded-2xl border border-surface-line bg-white ${vazia ? "" : "h-[640px] max-h-[80dvh] min-h-[460px] overflow-hidden"}`}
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
      <div ref={rolagemRef} onScroll={aoRolar} className={vazia && !gaveta ? "px-3 pb-1 pt-3" : "relative min-h-0 flex-1 overflow-y-auto overscroll-contain"}>
        {vazia && !gaveta ? (
          <>
            {equipe && !unidadeAtual && (
              <p className="mb-3 px-1 text-sm text-ink-2">Escolha a unidade acima para ver os números dela. Dúvida do app ou da rede não precisa de unidade.</p>
            )}
            {listaDeSugestoes}
          </>
        ) : vazia ? (
          <div className="flex min-h-full flex-col items-center justify-center px-5 py-6 text-center animate-in fade-in duration-500">
            <MarcaNonna tamanho="lg" />
            <h2 className="mt-4 font-plus-jakarta text-xl font-bold text-ink">Oi! Eu sou a Nonna.</h2>
            <p className="mt-1 max-w-xs text-sm text-ink-2">
              {!equipe
                ? "Pergunte sobre o app, as regras da rede ou os números da sua unidade."
                : unidadeAtual
                  ? `Pergunte sobre os números de ${nomeDaUnidade(unidadeAtual)}, o app ou as regras da rede.`
                  : "Escolha a unidade acima para ver os números dela. Dúvida do app ou da rede não precisa de unidade."}
            </p>
            {guia && (
              <button type="button" onClick={() => onAbrir(guia.slug)}
                className="mt-4 flex min-h-11 items-center gap-2 rounded-full border border-brand/25 bg-brand-soft/60 px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand-soft">
                <MaterialIcon icon="menu_book" size={17} />
                <span className="text-left">Guia desta tela: {guia.titulo}</span>
              </button>
            )}
            <div className="mt-6 w-full max-w-md">{listaDeSugestoes}</div>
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
                tentarDeNovo={() => tentarDeNovo(i)} nova={i === novaIdx} onPerguntar={enviar}
                seguintes={i === msgs.length - 1 ? seguintes : []} />
            )))}
            {pendente && <Pensando />}
          </div>
        )}
      </div>

      {/* Caixa de mensagem */}
      <div className={`shrink-0 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 ${gaveta ? "" : "rounded-b-2xl"}`}>
        <form
          onSubmit={(e) => { e.preventDefault(); enviar(texto); }}
          // no cartão sem conversa a caixa acompanha a largura das sugestões
          className={`mx-auto flex items-end gap-2 rounded-[26px] border border-surface-line bg-white p-1.5 pl-4 shadow-[0_2px_12px_rgba(41,23,21,0.08)] transition-shadow focus-within:border-ink-4 focus-within:shadow-[0_4px_18px_rgba(41,23,21,0.12)] ${vazia && !gaveta ? "" : "max-w-2xl"}`}
        >
          <textarea
            ref={caixaRef}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            // No celular o teclado cobre o pé do cartão: traz a caixa para o meio. A gaveta se ajusta sozinha.
            onFocus={(e) => {
              if (gaveta || !window.matchMedia?.("(pointer: coarse)").matches) return;
              const caixa = e.target;
              setTimeout(() => caixa.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
            }}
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
        <p className="mt-1.5 text-center text-xs text-ink-3">A Nonna pode errar. Confira os números na tela do app.</p>
        {rodape}
      </div>
    </section>
  );
}
