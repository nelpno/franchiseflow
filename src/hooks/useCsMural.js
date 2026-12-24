// Dados do CS compartilhados pelo Mural e pela Ficha: os DOIS leem o mesmo cartão, então o assunto, a
// mensagem e o registro são iguais nas duas telas (Celso, 16/12/2026) e a troca de tela não baixa de novo.
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import { getCsMural } from "@/entities/csMural";
import { getConversasDaUnidade, getRelatorioUnidade } from "@/entities/csConversas";
import { ADMIN_OVERVIEW_KEY } from "@/hooks/useAdminNetworkOverview";

const PAPEIS = new Set(["admin", "manager", "customer_success"]);
export const CS_MURAL_KEY = ["cs-mural"];
const conversasKey = (evo) => ["cs-conversas", evo];

export function useCsMural({ refetchInterval = false, enabled = true } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: CS_MURAL_KEY,
    queryFn: getCsMural,
    enabled: enabled && PAPEIS.has(user?.role),
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
}

export function useConversasDaUnidade(evo) {
  const { user } = useAuth();
  return useQuery({
    queryKey: conversasKey(evo),
    queryFn: ({ signal }) => getConversasDaUnidade(evo, { signal }),
    enabled: !!evo && PAPEIS.has(user?.role),
    staleTime: 60 * 1000,
  });
}

// O relatório é refeito uma vez por noite (cron 07:40 UTC): 10 minutos de cache não envelhecem nada.
export function useRelatorioUnidade(evo) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cs-relatorio", evo],
    queryFn: ({ signal }) => getRelatorioUnidade(evo, { signal }),
    enabled: !!evo && PAPEIS.has(user?.role),
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
  });
}

/** Depois de registrar, concluir ou mandar para o Nelson: Mural, histórico e números se atualizam juntos. */
export function invalidarCs(queryClient, evo) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: CS_MURAL_KEY }),
    evo ? queryClient.invalidateQueries({ queryKey: conversasKey(evo) }) : null,
    queryClient.invalidateQueries({ queryKey: ADMIN_OVERVIEW_KEY }),
  ]);
}
