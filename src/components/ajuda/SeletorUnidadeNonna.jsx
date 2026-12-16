import { useEffect, useMemo, useRef, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { nomeDaUnidade } from "@/lib/franchiseUtils";

// Unidade da conversa da Nonna para a EQUIPE (admin/manager), 16/12/2026. O Celso testou: a Nonna pedia para
// escolher a unidade e não havia onde (a equipe não tem o seletor do topo; a Edge recebia franchise_evo vazio).
// A franqueada não vê isto: para ela vale a unidade do seletor do topo, como antes. Quem limita o que a equipe vê
// é o RLS da Edge (cliente com o JWT de quem pergunta), não esta lista.

const normalizar = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Tela da unidade aberta (Ficha, Mural focado na unidade, Financeiro por unidade) já preenche a escolha.
export function unidadeDaUrl({ pathname = "", search = "" } = {}) {
  const q = new URLSearchParams(search);
  if (/\/Unidade\/?$/i.test(pathname)) return q.get("id") || null;
  if (/\/CustomerSuccess\/?$/i.test(pathname)) return q.get("unidade") || null;
  if (/\/Financeiro\/?$/i.test(pathname)) return q.get("franchise") || null;
  return null;
}

export default function SeletorUnidadeNonna({ franquias, evo, onEscolher, aberto, setAberto, travado = false }) {
  const [busca, setBusca] = useState("");
  const caixaRef = useRef(null);
  const atual = franquias.find((f) => f.evolution_instance_id === evo);
  const lista = useMemo(() => {
    const q = normalizar(busca.trim());
    return franquias
      .map((f) => ({ f, nome: nomeDaUnidade(f) }))
      .filter(({ f, nome }) => !q || normalizar(`${nome} ${f.city || ""}`).includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [franquias, busca]);

  useEffect(() => {
    if (!aberto) { setBusca(""); return undefined; }
    const fora = (e) => { if (caixaRef.current && !caixaRef.current.contains(e.target)) setAberto(false); };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto, setAberto]);

  const escolher = (f) => { onEscolher(f.evolution_instance_id); setAberto(false); };
  const rotulo = atual ? nomeDaUnidade(atual) : evo && !franquias.length ? "Carregando…" : "Escolher unidade";

  return (
    <div ref={caixaRef} className="relative shrink-0 border-b border-surface-line px-3 py-1.5">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        disabled={travado}
        title={travado ? "Espere a resposta para trocar de unidade" : undefined}
        aria-expanded={aberto}
        aria-haspopup="listbox"
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm transition-colors hover:bg-surface-2 disabled:cursor-wait disabled:opacity-60 disabled:hover:bg-transparent"
      >
        <MaterialIcon icon="storefront" size={18} className={atual ? "text-ink-2" : "text-brand"} />
        <span className="shrink-0 text-ink-3">Unidade:</span>
        <span className={`min-w-0 flex-1 truncate font-semibold ${atual ? "text-ink" : "text-brand"}`}>{rotulo}</span>
        <MaterialIcon icon="expand_more" size={18} className="text-ink-3" />
      </button>
      {aberto && (
        <div className="absolute inset-x-3 top-full z-20 mt-1 flex max-h-[min(420px,60vh)] flex-col overflow-hidden rounded-2xl border border-surface-line bg-white shadow-lg animate-in fade-in slide-in-from-top-1 duration-150">
          <label className="flex shrink-0 items-center gap-2 border-b border-surface-line px-3">
            <MaterialIcon icon="search" size={18} className="text-ink-3" />
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") { e.stopPropagation(); setAberto(false); }
                if (e.key === "Enter" && lista[0]) { e.preventDefault(); escolher(lista[0].f); }
              }}
              placeholder="Digite o nome da unidade"
              aria-label="Buscar unidade"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none"
            />
          </label>
          <ul role="listbox" aria-label="Unidades" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
            {lista.map(({ f, nome }) => {
              const marcada = f.evolution_instance_id === evo;
              return (
                <li key={f.id} role="option" aria-selected={marcada}>
                  <button
                    type="button"
                    onClick={() => escolher(f)}
                    className={`flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm transition-colors hover:bg-surface-2 ${marcada ? "font-semibold text-brand" : "text-ink"}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{nome}</span>
                    {f.city && normalizar(f.city) !== normalizar(nome) && (
                      <span className="shrink-0 text-xs text-ink-3">{f.city}</span>
                    )}
                    {marcada && <MaterialIcon icon="check" size={17} />}
                  </button>
                </li>
              );
            })}
            {!lista.length && (
              <li className="px-4 py-3 text-sm text-ink-3">
                {franquias.length ? "Nenhuma unidade com esse nome." : "Carregando as unidades…"}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
