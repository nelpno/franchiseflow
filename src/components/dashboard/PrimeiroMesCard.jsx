import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, CARTAO } from "@/components/shared/adminUi";

const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// "Seu primeiro mês" na Início: os marcos de quem acabou de completar a trilha (src/lib/marcosIniciais.js).
// Um botão só, o do próximo marco; os outros são leitura.
export default function PrimeiroMesCard({ dados }) {
  if (!dados) return null;
  const { marcos, feitos, proximo } = dados;
  return (
    <section aria-label="Seu primeiro mês" className={`${CARTAO} mb-4`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-plus-jakarta text-lg font-extrabold text-ink">
          {proximo ? "Seu primeiro mês" : "Primeiro mês completo"}
        </h2>
        <span className="shrink-0 text-sm font-semibold text-ink-2">{feitos} de {marcos.length}</span>
      </div>
      <ul className="mt-2 grid gap-x-6 csm:grid-cols-2">
        {marcos.map((m) => (
          <li key={m.id} className="flex min-h-10 items-center gap-2.5 text-base">
            <MaterialIcon
              icon={m.feito ? "check_circle" : "radio_button_unchecked"}
              filled={m.feito}
              size={22}
              className={`shrink-0 ${m.feito ? "text-ok" : "text-ink-3"}`}
            />
            <span className={`min-w-0 flex-1 leading-snug ${m === proximo ? "font-bold text-ink" : m.feito ? "text-ink" : "text-ink-2"}`}>
              {m.titulo}
            </span>
            {m.feito && <span className="shrink-0 text-sm text-ink-2">{ddmm(m.em)}</span>}
          </li>
        ))}
      </ul>
      {proximo && (
        <div className="mt-3 flex flex-col gap-3 csm:flex-row csm:items-center csm:justify-between">
          <p className="text-base text-ink-2">{proximo.detalhe}</p>
          <Link to={proximo.to} className={`${BTN_PRIMARIO} !min-h-[48px] shrink-0 !text-base`}>{proximo.acao}</Link>
        </div>
      )}
    </section>
  );
}
