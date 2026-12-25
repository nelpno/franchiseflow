import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, subMonths, getDaysInMonth } from "date-fns";
import { useAuth } from "@/lib/AuthContext";
import { getNetworkFunnelBenchmark } from "@/entities/all";
import { useAdminNetworkOverview } from "@/hooks/useAdminNetworkOverview";
import { resumoRede, FILTROS, mesesVerba } from "@/lib/networkOverview";
import { useAdminPendingCounts } from "@/hooks/useAdminPendingCounts";
import { useFaturamentoDia } from "@/entities/faturamentoDia";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { Skeleton } from "@/components/ui/skeleton";
import NotificationBell from "@/components/ui/NotificationBell";
import NonnaGaveta from "@/components/ajuda/NonnaGaveta";
import { saudacao, dataExtenso } from "./hoje/hojeFormat";
import { primeiroNome } from "@/lib/adminFormat";
import ResumoRedeCards from "./hoje/ResumoRedeCards";
import QuemPrecisaDeVoce from "./hoje/QuemPrecisaDeVoce";
import PendenciasGrid from "./hoje/PendenciasGrid";
import DecisoesDoNelson from "@/components/customer-success/DecisoesDoNelson";
import ErrorState from "@/components/shared/ErrorState";
import { H1, PAGINA_DENSA } from "@/components/shared/adminUi";

// Início do admin/gerente/CS: decidir em uma tela. Cada bloco aparece assim que o dado dele chega; o do topo (Para
// resolver) é o mais rápido e nunca espera os outros. A overview (get_admin_network_overview) é compartilhada com
// Unidades via react-query. O funil fica fora do polling de 5 min (a base do mês anterior é fixa).
// Canais de venda e Mural têm tela própria no menu: o resumo deles não mora aqui (a consulta dos canais leva ~3 s).
export default function AdminHoje() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "manager";

  const {
    overview,
    isLoading,
    error: loadError,
    refetch,
  } = useAdminNetworkOverview({ refetchInterval: 300000 });
  const { pending, isLoading: pendingLoading, error: pendingError, refetch: refetchPending } = useAdminPendingCounts();
  // Faturamento por dia (faixa no cartão + detalhe): 1 carga, fora do polling de 5 min.
  const fatDia = useFaturamentoDia(null);

  const now = new Date();
  const curStart = format(startOfMonth(now), "yyyy-MM-dd");
  const curEnd = format(now, "yyyy-MM-dd");
  const prevMonthRef = subMonths(now, 1);
  const prevStart = format(startOfMonth(prevMonthRef), "yyyy-MM-dd");
  const prevEndDay = Math.min(now.getDate(), getDaysInMonth(prevMonthRef));
  const prevEnd = format(new Date(prevMonthRef.getFullYear(), prevMonthRef.getMonth(), prevEndDay), "yyyy-MM-dd");

  // Mês até hoje: pode ficar velho depois de 30 min (ninguém percebe a diferença de 1 venda).
  const funilAtualQuery = useQuery({
    queryKey: ["funil-rede", curStart, curEnd],
    queryFn: () => getNetworkFunnelBenchmark(curStart, curEnd),
    staleTime: 30 * 60 * 1000,
  });
  // Mesmo trecho do mês anterior: nunca muda depois de calculado uma vez.
  const funilAnteriorQuery = useQuery({
    queryKey: ["funil-rede", prevStart, prevEnd],
    queryFn: () => getNetworkFunnelBenchmark(prevStart, prevEnd),
    staleTime: Infinity,
  });
  const funilErro = funilAtualQuery.error || funilAnteriorQuery.error;
  const funil = {
    isLoading: funilAtualQuery.isLoading || funilAnteriorQuery.isLoading,
    error: funilErro ? safeErrorMessage(funilErro, "Erro") : null,
    pct: funilAtualQuery.data?.network_conversion_pct != null ? Number(funilAtualQuery.data.network_conversion_pct) : null,
    prevPct:
      funilAnteriorQuery.data?.network_conversion_pct != null ? Number(funilAnteriorQuery.data.network_conversion_pct) : null,
  };

  const resumo = useMemo(() => resumoRede(overview), [overview]);
  const semVerbaCount = useMemo(() => overview.filter(FILTROS.sem_verba.match).length, [overview]);

  const nome = primeiroNome(user?.full_name);

  return (
    <div className={PAGINA_DENSA}>
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className={H1}>{saudacao()}, {nome}</h1>
          <p className="mt-0.5 text-sm text-ink-3">{dataExtenso()}</p>
        </div>
        {/* A barra do topo some nesta tela no computador; o "?" da Nonna e o sino vêm para cá. No celular já estão na barra.
            Sem guia da tela: o guia da Início é da franqueada, não do Hoje da equipe. */}
        <div className="hidden md:flex items-center gap-3 shrink-0 pt-1">
          <NonnaGaveta role={user?.role} tela="Hoje" guiaDaTela={null} />
          <NotificationBell size={20} />
        </div>
      </header>

      {/* Celular: resolver, números, decisões, unidades. Computador: números em cima e as duas listas lado a lado. */}
      <div className={`grid grid-cols-1 items-start gap-5 ${isAdmin ? "cmd:grid-cols-2 cmd:grid-rows-[auto_auto_1fr]" : ""}`}>
        {isAdmin && (
          <div className="min-w-0 cmd:order-2">
            <PendenciasGrid
              pending={pending}
              isLoading={pendingLoading}
              error={pendingError}
              onTentarDeNovo={refetchPending}
              semVerba={isLoading ? null : semVerbaCount}
              overview={overview}
            />
          </div>
        )}
        <div className="min-w-0 cmd:order-1 cmd:col-span-full">
          {loadError ? (
            <ErrorState texto={safeErrorMessage(loadError, "Erro ao carregar o painel")} onTentarNovamente={() => refetch()} cartao />
          ) : (
            <ResumoRedeCards carregando={isLoading} resumo={resumo} funil={funil} mes={mesesVerba(overview)?.mes} fatDia={fatDia} />
          )}
        </div>
        {/* Só admin e só quando há: o que o CS mandou para o dono decidir. No celular vem antes da lista de unidades:
            no fim da tela, um pedido do Celso ficou 43 dias sem resposta (24/12/2026). */}
        <div className="min-w-0 empty:hidden cmd:order-4">
          <DecisoesDoNelson />
        </div>
        {!loadError && (
          <div className="min-w-0 cmd:order-3 cmd:row-span-2">
            {isLoading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-7 w-32 rounded-md motion-reduce:animate-none" />
                <Skeleton className="h-80 rounded-2xl motion-reduce:animate-none" />
              </div>
            ) : (
              <QuemPrecisaDeVoce overview={overview} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
