// Dados do CS compartilhados pelo Mural e pela Ficha: os DOIS leem o mesmo cartão, então o assunto, a
// mensagem e o registro são iguais nas duas telas (Celso, 16/12/2026) e a troca de tela não baixa de novo.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import { getCsMural } from "@/entities/csMural";
import { getAcordoDaUnidade, getConversasDaUnidade, getGestaoComprovantes, getGestaoRede, getGestaoUnidade } from "@/entities/csConversas";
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

// O acordo vinha só dentro do cartão: sem cartão aberto a Ficha mandava cobrar quem o dono pediu para não cobrar.
export function useAcordoDaUnidade(evo) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["cs-acordo", evo],
    queryFn: ({ signal }) => getAcordoDaUnidade(evo, { signal }),
    enabled: !!evo && PAPEIS.has(user?.role),
    staleTime: 10 * 60 * 1000,
  });
}

// O relatório é refeito uma vez por noite (cron 07:40 UTC): 10 minutos de cache não envelhecem nada.
export function useGestaoUnidade(evo) {
  const { user } = useAuth();
  const enabled = !!evo && PAPEIS.has(user?.role);
  const cache = { staleTime: 10 * 60 * 1000, gcTime: 30 * 60 * 1000 };
  const gestao = useQuery({ queryKey: ["gestao-unidade", evo], queryFn: ({ signal }) => getGestaoUnidade(evo, { signal }), enabled, retry: 1, ...cache });
  // Igual para todas as fichas e muda uma vez por mês: um pedido por sessão, sem travar a tela se falhar.
  const rede = useQuery({ queryKey: ["gestao-rede"], queryFn: ({ signal }) => getGestaoRede({ signal }), enabled: enabled && gestao.isSuccess, retry: false, staleTime: 12 * 60 * 60 * 1000, gcTime: 12 * 60 * 60 * 1000 });
  // Só depois dos números e sem insistir: se falhar, some apenas o ponto do comprovante.
  const comprovantes = useQuery({ queryKey: ["gestao-comprovantes", evo], queryFn: ({ signal }) => getGestaoComprovantes(evo, { signal }), enabled: enabled && gestao.isSuccess, retry: false, ...cache });
  const data = useMemo(() => (gestao.data ? { ...gestao.data, retorno_rede: rede.data || null, comprovantes: comprovantes.data || null } : gestao.data), [gestao.data, rede.data, comprovantes.data]);
  return { ...gestao, data };
}

/** Depois de registrar, concluir ou mandar para o Nelson: Mural, histórico e números se atualizam juntos. */
export function invalidarCs(queryClient, evo) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: CS_MURAL_KEY }),
    evo ? queryClient.invalidateQueries({ queryKey: conversasKey(evo) }) : null,
    queryClient.invalidateQueries({ queryKey: ADMIN_OVERVIEW_KEY }),
  ]);
}
