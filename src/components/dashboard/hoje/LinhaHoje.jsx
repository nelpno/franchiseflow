import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";

const TOM = { alerta: "text-err", atencao: "text-warn-ink", bom: "text-ok-ink", neutro: "text-ink" };

// Linha das duas listas de "Hoje": número, o que é, quem é (quando há) e a linha inteira leva ao lugar de resolver.
export default function LinhaHoje({ n, titulo, detalhe, to, tom = "neutro" }) {
  return (
    <li>
      <Link to={to} state={{ from: "hoje" }} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface csm:px-5">
        <span className={`w-8 shrink-0 text-right font-plus-jakarta text-xl font-extrabold tabular-nums ${TOM[tom]}`}>{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{titulo}</span>
          {detalhe && <span className="block text-sm text-ink-2">{detalhe}</span>}
        </span>
        <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
      </Link>
    </li>
  );
}
