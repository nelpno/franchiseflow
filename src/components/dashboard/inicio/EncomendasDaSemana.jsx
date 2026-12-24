// Cartão "Encomendas desta semana" da Início (17/11/2026): só aparece quando há encomenda a entregar
// em até 7 dias (as atrasadas entram). Não aparece em carregamento nem em erro: é um lembrete, não um
// painel, e a falta dele nunca pode derrubar a Início. Regras: lib/encomendas.js.
import React from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { useEncomendas } from "@/hooks/useEncomendas";
import { diasAte, daSemana, rotuloPrazo, totalUnidades } from "@/lib/encomendas";
import { formatDateOnly } from "@/lib/dateOnly";
import { H3_CARTAO, LISTA } from "@/components/shared/adminUi";

const MAX_LINHAS = 3;

export default function EncomendasDaSemana({ evoId, className = "" }) {
  const { encomendas } = useEncomendas(evoId);
  const hoje = format(new Date(), "yyyy-MM-dd");
  const semana = daSemana(encomendas, hoje);
  if (semana.length === 0) return null;
  const resto = semana.length - MAX_LINHAS;

  return (
    <section aria-label="Encomendas desta semana" className={`${LISTA} ${className}`}>
      <h2 className={`${H3_CARTAO} px-4 pb-1 pt-4 sm:px-5`}>
        Encomendas desta semana · <span className="tabular-nums">{semana.length}</span>
      </h2>
      <ul className="divide-y divide-surface-line">
        {semana.slice(0, MAX_LINHAS).map((e) => {
          const dias = diasAte(e.entregar_em, hoje);
          const n = totalUnidades(e);
          return (
            <li key={e.id}>
              <Link to="/Vendas?aba=encomendas" className="flex min-h-14 items-center gap-3 px-4 py-2.5 touch-manipulation transition-colors active:bg-surface md:hover:bg-surface sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-semibold leading-snug text-ink">{e.cliente_nome}</span>
                  <span className="block text-xs text-ink-2">
                    <span className={dias < 0 ? "font-semibold text-err" : dias === 0 ? "font-semibold text-ink" : ""}>{rotuloPrazo(dias)}</span> · {n} unidade{n !== 1 ? "s" : ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center text-sm tabular-nums text-ink-2">
                  {formatDateOnly(e.entregar_em, "dd/MM")}
                  <MaterialIcon icon="chevron_right" size={20} aria-hidden="true" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {resto > 0 && (
        <Link to="/Vendas?aba=encomendas" className="flex min-h-11 items-center justify-center border-t border-surface-line text-sm font-semibold text-brand-dark active:bg-surface md:hover:bg-surface">
          Ver as {semana.length} encomendas
        </Link>
      )}
    </section>
  );
}
