import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { TOM_MAXI } from "@/components/shared/adminUi";

function formatarData(iso) {
  if (!iso) return "";
  try {
    return format(new Date(iso), "dd/MM", { locale: ptBR });
  } catch {
    return "";
  }
}

/**
 * Bloco "A Maxi faz por você": os itens `maxi` dos 5 passos, juntos. Só leitura para a franqueada;
 * quem marca é a equipe Maxi (Onboarding.jsx, visão admin, com caixas de marcar de verdade).
 */
export default function MaxiDoesList({ passos }) {
  const itens = (passos || []).flatMap((p) => p.maxi || []);
  if (itens.length === 0) return null;

  return (
    <section className={TOM_MAXI}>
      <h2 className="font-plus-jakarta text-lg font-extrabold text-ink">A Maxi faz por você</h2>
      <ul className="mt-1 divide-y divide-brand-gold-line/60">
        {itens.map((m) => (
          <li key={m.id} className="flex min-h-[44px] items-center gap-3 py-2">
            {/* Relógio, e não círculo vazio (29/11/2026): o círculo parecia caixa de marcar e a franqueada tocava. */}
            <MaterialIcon
              icon={m.feito ? "check_circle" : "schedule"}
              filled={m.feito}
              size={22}
              className={`shrink-0 ${m.feito ? "text-ok" : "text-brand-gold-ink"}`}
            />
            <span className="min-w-0 flex-1 text-base leading-snug text-ink">
              {m.nome}
              {!m.feito && m.sub && <span className="text-ink-2">, {m.sub}</span>}
            </span>
            <span className="shrink-0 text-sm font-semibold text-ink-2">
              {m.feito ? (m.feitoEm ? `Feito em ${formatarData(m.feitoEm)}` : "Feito") : "Com a Maxi"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
