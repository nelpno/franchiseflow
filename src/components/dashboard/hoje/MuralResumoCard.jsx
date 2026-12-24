import { Link } from "react-router-dom";
import { differenceInCalendarDays } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";

const DIAS_ESPERANDO = 7;

// Uma linha de resumo do Mural; o detalhe mora na tela dele.
// mural = { isLoading, error, tasks } — tasks vem de getCsTasks() (franchise_id, column_status, moved_to_column_at).
export default function MuralResumoCard({ mural }) {
  if (mural.isLoading) return <Skeleton className="h-12 rounded-2xl" />;

  // Erro é silencioso aqui: o mural tem tela própria, não vale travar "Hoje" por isso.
  if (mural.error) return null;

  const abertas = mural.tasks.filter((t) => t.column_status !== "feito" && t.franchise_id);
  const unidades = new Set(abertas.map((t) => t.franchise_id)).size;
  if (unidades === 0) return null;

  const esperando = mural.tasks.filter(
    (t) => t.column_status === "aguardando_retorno" && differenceInCalendarDays(new Date(), new Date(t.moved_to_column_at)) >= DIAS_ESPERANDO
  ).length;

  return (
    <Link
      to="/CustomerSuccess"
      className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-surface-line bg-white px-4 py-3 text-sm text-ink-2 transition-colors hover:bg-surface sm:px-5"
    >
      <span className="min-w-0">
        <span className="font-semibold text-ink">Mural do CS:</span> {unidades} {unidades === 1 ? "unidade" : "unidades"} em acompanhamento
        {esperando > 0 ? ` · ${esperando} sem resposta há ${DIAS_ESPERANDO}+ dias` : ""}
      </span>
      <span className="whitespace-nowrap font-semibold text-brand-dark">Abrir o mural →</span>
    </Link>
  );
}
