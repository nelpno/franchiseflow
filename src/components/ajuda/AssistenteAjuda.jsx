import { useEffect, useRef, useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MarkdownSimples from "@/components/customer-success/MarkdownSimples";
import { BTN_PRIMARIO, CARTAO, H3_CARTAO } from "@/components/shared/adminUi";
import { acharGuia } from "@/lib/guiasAjuda";
import { registrarEvento } from "@/lib/telemetria";

// Nonna, a assistente da franqueada (15/12/2026; nome em 16/12): substitui o GPT "Assistente Maxi Massas" do ChatGPT.
// Edge `assistente-franqueada` (base = guias da Ajuda + perguntas frequentes + regras da rede + apostilas; ferramentas
// só de leitura com os números da unidade). Duas formas: `cartao` (tela Ajuda) e `gaveta` (o "?" do cabeçalho, em
// todas as telas: NonnaGaveta). Cada pergunta fica em `assistente_log` (a equipe lê para afinar). A conversa fica no
// sessionStorage e é a MESMA nas duas formas (evento EVENTO_CONVERSA avisa a outra instância aberta).
const chaveDe = (userId, evo) => `assistente-ajuda-v1:${userId || "-"}:${evo || "-"}`;
const EVENTO_CONVERSA = "nonna-conversa";
const SUGESTOES = [
  "Como lanço uma venda feita no balcão?",
  "Quanto eu vendi este mês?",
  "Até quando posso fazer o pedido da semana?",
];

function lerConversa(chave) {
  try { return JSON.parse(sessionStorage.getItem(chave) || "[]"); } catch { return []; }
}

export default function AssistenteAjuda({ role, onAbrir, variante = "cartao", tela = "Ajuda" }) {
  const gaveta = variante === "gaveta";
  const origem = useRef(Math.random().toString(36).slice(2)); // ignora o próprio aviso de conversa mudada
  const { user, selectedFranchise } = useAuth();
  // Conversa por usuário e por unidade: outra pessoa na mesma aba, ou a troca de unidade, não herda o histórico.
  const chave = chaveDe(user?.id, selectedFranchise?.evolution_instance_id);
  const [msgs, setMsgs] = useState(() => lerConversa(chave));
  const chaveAtual = useRef(chave);
  const [texto, setTexto] = useState("");
  const [pendente, setPendente] = useState(false);
  const fimRef = useRef(null);

  useEffect(() => {
    if (chaveAtual.current === chave) return;
    chaveAtual.current = chave;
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
      setMsgs(lerConversa(chaveAtual.current));
    };
    window.addEventListener(EVENTO_CONVERSA, ouvir);
    return () => window.removeEventListener(EVENTO_CONVERSA, ouvir);
  }, []);
  useEffect(() => {
    if (msgs.length) fimRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [msgs.length, pendente]);

  async function enviar(pergunta) {
    const p = String(pergunta || "").trim();
    if (!p || pendente) return;
    const novas = [...msgs, { role: "user", content: p }];
    setMsgs(novas);
    setTexto("");
    setPendente(true);
    try { registrarEvento("assistente_pergunta"); } catch { /* telemetria não derruba */ }
    try {
      const { data, error } = await supabase.functions.invoke("assistente-franqueada", {
        body: {
          messages: novas.filter((m) => !m.erro).map(({ role: r, content }) => ({ role: r, content })),
          franchise_evo: selectedFranchise?.evolution_instance_id || undefined,
          tela,
        },
      });
      if (error) {
        let detalhe = "";
        try { detalhe = (await error.context?.json?.())?.error || ""; } catch { /* sem corpo */ }
        throw new Error(detalhe || "Não consegui responder agora. Tente de novo em instantes.");
      }
      setMsgs((m) => [...m, { role: "ia", content: data.answer, guias: data.guias || [], logId: data.log_id }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "ia", content: e.message, erro: true }]);
    } finally {
      setPendente(false);
    }
  }

  async function avaliar(i, nota) {
    const m = msgs[i];
    if (!m?.logId || m.nota) return;
    setMsgs((lista) => lista.map((x, k) => (k === i ? { ...x, nota } : x)));
    try {
      await supabase.functions.invoke("assistente-franqueada", { body: { acao: "nota", log_id: m.logId, nota } });
    } catch { /* o 👍/👎 não pode atrapalhar */ }
  }

  const novaConversa = msgs.length > 0 && !pendente && (
    <button type="button" onClick={() => setMsgs([])} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-brand">
      Nova conversa
    </button>
  );

  return (
    <section className={gaveta ? "flex flex-col gap-3" : `${CARTAO} flex flex-col gap-3`} aria-label="Nonna, a assistente da Maxi">
      {gaveta ? (
        novaConversa && <div className="flex justify-end">{novaConversa}</div>
      ) : (
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-dark">
            <MaterialIcon icon="support_agent" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className={H3_CARTAO}>Pergunte à Nonna</p>
            <p className="mt-1 text-sm text-ink-2">A assistente da Maxi: dúvidas do app e da rede, e os números da sua unidade.</p>
          </div>
          {novaConversa}
        </div>
      )}

      {msgs.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {SUGESTOES.map((s) => (
            <button key={s} type="button" onClick={() => enviar(s)}
              className="min-h-11 rounded-full border border-surface-line bg-surface px-3 py-2 text-left text-sm text-ink hover:border-brand/40">
              {s}
            </button>
          ))}
        </div>
      )}

      {msgs.length > 0 && (
        <div className="flex flex-col gap-3">
          {msgs.map((m, i) => (m.role === "user" ? (
            <div key={i} className="ml-8 self-end rounded-2xl rounded-br-md bg-brand px-3 py-2 text-sm text-white whitespace-pre-wrap break-words">
              {m.content}
            </div>
          ) : (
            <div key={i} className={`mr-4 rounded-2xl rounded-bl-md px-3 py-2 text-sm ${m.erro ? "bg-amber-50 text-amber-900" : "bg-surface text-ink"}`}>
              <MarkdownSimples texto={m.content} />
              {(m.guias || []).map((slug) => {
                const g = acharGuia(slug, role);
                return g ? (
                  <button key={slug} type="button" onClick={() => onAbrir(slug)}
                    className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl border border-brand/30 bg-white px-3 py-2 text-left text-sm font-semibold text-brand">
                    <MaterialIcon icon="menu_book" size={18} />
                    <span className="min-w-0 flex-1">Abrir o guia: {g.titulo}</span>
                  </button>
                ) : null;
              })}
              {m.logId && (
                <div className="mt-2 flex items-center gap-1 text-xs text-ink-3">
                  {m.nota ? (
                    <span>{m.nota === 1 ? "Obrigado!" : "Obrigado, vamos melhorar essa resposta."}</span>
                  ) : (
                    <>
                      <span className="mr-1">Ajudou?</span>
                      <button type="button" onClick={() => avaliar(i, 1)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white" aria-label="Ajudou">
                        <MaterialIcon icon="thumb_up" size={18} />
                      </button>
                      <button type="button" onClick={() => avaliar(i, -1)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white" aria-label="Não ajudou">
                        <MaterialIcon icon="thumb_down" size={18} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )))}
          {pendente && <div className="mr-4 rounded-2xl rounded-bl-md bg-surface px-3 py-2 text-sm text-ink-3">Pensando…</div>}
          <div ref={fimRef} />
        </div>
      )}

      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(texto); } }}
          rows={1}
          maxLength={1500}
          placeholder="Escreva sua dúvida"
          aria-label="Sua dúvida"
          className="min-h-11 flex-1 resize-none rounded-xl border border-surface-line px-3 py-2.5 text-base focus:border-brand focus:outline-none"
        />
        <button type="submit" disabled={pendente || !texto.trim()} className={`${BTN_PRIMARIO} min-h-11 shrink-0 disabled:opacity-50`} aria-label="Enviar">
          <MaterialIcon icon="send" size={18} />
        </button>
      </form>
    </section>
  );
}
