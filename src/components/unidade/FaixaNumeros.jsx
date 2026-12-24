// Números em faixa: um quadro só, sem um cartão por número (24/12/2026). O `gap-px` sobre o fundo da
// linha desenha as divisórias em qualquer quantidade de colunas.
//   <FaixaNumeros itens={[{ rotulo, valor, detalhe, tom, tomDetalhe, dica, to, state, linkTexto }]} />
import { Link } from "react-router-dom";

export default function FaixaNumeros({ itens, className = "grid-cols-2 lg:grid-cols-5" }) {
  if (!itens?.length) return null;
  return (
    <dl className={`grid gap-px overflow-hidden rounded-2xl border border-surface-line bg-surface-line ${className}`}>
      {itens.map((i) => (
        <div key={i.rotulo} className="min-w-0 bg-white px-3.5 py-3 max-lg:last:odd:col-span-2" title={i.dica}>
          <dt className="text-xs font-semibold text-ink-3">{i.rotulo}</dt>
          <dd className="mt-0.5 flex flex-wrap gap-x-1.5 text-sm font-bold leading-snug text-ink">
            <span className={i.tom || ""}>{i.valor}</span>
            {i.detalhe && <span className={`font-semibold ${i.tomDetalhe || "text-ink-3"}`}>{i.detalhe}</span>}
          </dd>
          {i.to && (
            <Link to={i.to} state={i.state} className="text-sm font-semibold text-brand-dark hover:underline">{i.linkTexto} →</Link>
          )}
        </div>
      ))}
    </dl>
  );
}
