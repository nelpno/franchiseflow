import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { rotuloMesVerba } from "@/lib/networkOverview";
import { CARTAO, H2, LISTA } from "@/components/shared/adminUi";
import { plural } from "./hojeFormat";
import LinhaHoje from "./LinhaHoje";

// O que espera um toque do admin. Só admin/gerente: get_admin_pending_counts dá 42501 para customer_success e o pai
// nem monta este bloco para esse papel. Pedidos primeiro: é para onde quase toda saída de "Hoje" vai.
// `semVerba` = null enquanto a visão da rede não chegou (as outras linhas não esperam por ela).
export default function PendenciasGrid({ pending, isLoading, error, onTentarDeNovo, semVerba, overview }) {
  const mes = rotuloMesVerba(overview);
  const linhas = pending
    ? [
        [pending.pedidos_para_confirmar, "pedido para confirmar", "pedidos para confirmar", "/PurchaseOrders?secao=confirmar"],
        [pending.pedidos_para_entregar, "pedido para entregar", "pedidos para entregar", "/PurchaseOrders?secao=entregar"],
        [pending.onboarding_aguardando_aprovacao, "unidade nova para aprovar", "unidades novas para aprovar", "/Onboarding"],
        [pending.marketing_a_confirmar, "verba de anúncio para confirmar", "verbas de anúncio para confirmar", "/Marketing?tab=investimento&filtro=a_confirmar"],
        [pending.marketing_sem_campanha, "campanha paga que ainda não subiu", "campanhas pagas que ainda não subiram", "/Marketing?tab=investimento&filtro=sem_campanha"],
        [pending.mensalidades_vencidas, "mensalidade vencida", "mensalidades vencidas", "/Financeiro?tab=mensalidades"],
        [semVerba, `unidade sem pagar a verba de ${mes || "anúncio do mês"}`, `unidades sem pagar a verba de ${mes || "anúncio do mês"}`, "/Marketing?tab=investimento&filtro=sem_verba"],
        [pending.marketing_sem_comprovante, "verba paga sem comprovante", "verbas pagas sem comprovante", "/Marketing?tab=investimento&filtro=sem_comprovante"],
      ].filter(([n]) => n > 0)
    : [];

  return (
    <section aria-label="Para resolver" className="flex min-w-0 flex-col gap-3">
      <h2 className={H2}>Para resolver</h2>
      {isLoading ? (
        <Skeleton className="h-44 rounded-2xl motion-reduce:animate-none" />
      ) : error || !pending ? (
        <div className={`${CARTAO} flex flex-wrap items-center justify-between gap-3 text-sm text-err`}>
          Não deu para carregar as pendências.
          <button type="button" onClick={onTentarDeNovo} className="min-h-11 rounded-xl border border-surface-line px-4 font-semibold text-ink hover:bg-surface">
            Tentar de novo
          </button>
        </div>
      ) : linhas.length === 0 && semVerba !== null ? (
        <div className={`${CARTAO} flex items-center gap-3 text-ink-2`}>
          <MaterialIcon icon="check_circle" size={20} className="shrink-0 text-ok-ink" aria-hidden="true" />
          Tudo em dia.
        </div>
      ) : (
        <ul className={`${LISTA} divide-y divide-surface-line`}>
          {linhas.map(([n, um, varios, to]) => <LinhaHoje key={to} n={n} titulo={plural(n, um, varios)} to={to} />)}
          {semVerba === null && <li className="px-4 py-4 csm:px-5"><Skeleton className="h-6 rounded-md motion-reduce:animate-none" /></li>}
        </ul>
      )}
    </section>
  );
}
