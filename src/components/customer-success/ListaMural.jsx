// Coluna da esquerda do Mural: uma linha por unidade, em partes. Só a pauta abre sozinha; o resto fica
// a um toque (o "Mural completo" antigo foi aberto 1 vez pelo CS em 60 dias).
import { useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { nomeCurto } from "@/lib/networkOverview";
import { assuntosAbertos, chaveDaLinha, linhaCurta, raiaDoCartao, sinalDaLinha } from "@/lib/csMural";

const TOM = {
  ok: "bg-ok-soft text-ok-ink",
  warn: "bg-warn-soft text-warn-ink",
  err: "text-err",
  neutro: "text-ink-3",
};

function Linha({ card, selecionada, onEscolher, feita = false }) {
  const chave = chaveDaLinha(card);
  const sinal = feita ? { texto: "Feita", tom: "ok" } : sinalDaLinha(card);
  const abertos = assuntosAbertos(card).map((a) => a.titulo).filter(Boolean);
  const resumo = raiaDoCartao(card) === "resolvidos" ? linhaCurta(card) || card.title : abertos.join(" · ");
  return (
    <li>
      <button
        type="button"
        onClick={() => onEscolher(chave)}
        aria-current={selecionada ? "true" : undefined}
        className={`block w-full border-l-4 px-3.5 py-2.5 text-left ${selecionada ? "border-transparent lg:border-brand lg:bg-brand-soft" : "border-transparent hover:bg-surface"}`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className={`min-w-0 truncate text-sm font-bold ${feita ? "text-ink-3" : "text-ink"}`}>{nomeCurto(card.franchise_name) || card.title}</span>
          {sinal.texto && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${TOM[sinal.tom]}`}>{sinal.texto}</span>}
        </span>
        {card.franchise_id && resumo && <span className="mt-0.5 block truncate text-sm text-ink-2">{resumo}</span>}
      </button>
    </li>
  );
}

export default function ListaMural({ lista, selecionada, onEscolher }) {
  const naPauta = [...lista.pauta, ...lista.feitos].some((c) => chaveDaLinha(c) === selecionada);
  const parteDaSelecionada = naPauta ? null : lista.partes.find((p) => p.cards.some((c) => chaveDaLinha(c) === selecionada))?.key;
  const [abertas, setAbertas] = useState({});
  const total = lista.pauta.length + lista.feitos.length;
  const estaAberta = (key) => abertas[key] ?? key === parteDaSelecionada;

  return (
    <div className="overflow-hidden rounded-2xl border border-surface-line bg-white">
      <div className="px-3.5 pb-2 pt-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-plus-jakarta text-base font-bold text-ink">Pauta de hoje</h2>
          {total > 0 && <span className="text-sm font-semibold tabular-nums text-ink-3">{lista.feitos.length} de {total}</span>}
        </div>
        {total > 0 && (
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <div className="h-full rounded-full bg-ok-ink transition-all" style={{ width: `${Math.round((lista.feitos.length / total) * 100)}%` }} />
          </div>
        )}
      </div>
      {total === 0 ? (
        <p className="px-3.5 pb-3.5 text-sm text-ink-3">Ninguém para falar hoje.</p>
      ) : (
        <ul className="divide-y divide-surface-line border-t border-surface-line">
          {lista.pauta.map((c) => <Linha key={c.id} card={c} selecionada={chaveDaLinha(c) === selecionada} onEscolher={onEscolher} />)}
          {lista.feitos.map((c) => <Linha key={c.id} card={c} feita selecionada={chaveDaLinha(c) === selecionada} onEscolher={onEscolher} />)}
        </ul>
      )}
      {lista.partes.map((p) => (
        <div key={p.key} className="border-t border-surface-line">
          <button
            type="button"
            aria-expanded={estaAberta(p.key)}
            onClick={() => setAbertas((a) => ({ ...a, [p.key]: !estaAberta(p.key) }))}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-3.5 text-left text-sm font-semibold text-ink-2 hover:bg-surface"
          >
            <span>{p.label} <span className="font-normal tabular-nums text-ink-3">{p.cards.length}</span></span>
            <MaterialIcon icon={estaAberta(p.key) ? "expand_less" : "expand_more"} size={18} aria-hidden="true" className="text-ink-3" />
          </button>
          {estaAberta(p.key) && (
            <>
              {p.dica && <p className="px-3.5 pb-1.5 text-xs text-ink-3">{p.dica}</p>}
              <ul className="divide-y divide-surface-line border-t border-surface-line">
                {p.cards.map((c) => <Linha key={c.id} card={c} selecionada={chaveDaLinha(c) === selecionada} onEscolher={onEscolher} />)}
              </ul>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
