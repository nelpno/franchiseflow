// O que a aba Cadastro da ficha precisa, numa consulta por unidade. O resto (trilha, mensalidade) já vem em get_unit_360.
import { useQuery } from "@tanstack/react-query";
import { FranchiseConfiguration, User, getConvitesStatus } from "@/entities/all";
import { listarFranquias } from "@/lib/franchisesCache";
import { usuariosDaUnidade } from "@/lib/acessosUnidade";

export const chaveCadastro = (evo) => ["cadastro-unidade", evo];
export const CHAVE_CONVITES = ["convites-status"];

/** Convite e 1º acesso de cada unidade (leve): a lista de Unidades e a aba Cadastro usam a mesma cópia. */
export function useConvites({ enabled = true } = {}) {
  return useQuery({ queryKey: CHAVE_CONVITES, queryFn: getConvitesStatus, enabled, staleTime: 5 * 60 * 1000 });
}

export function useCadastroUnidade(evo, { verPessoas }) {
  return useQuery({
    queryKey: [...chaveCadastro(evo), verPessoas],
    enabled: !!evo,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const [franquias, configs, pessoas] = await Promise.all([
        listarFranquias(),
        FranchiseConfiguration.filter({ franchise_evolution_instance_id: evo }),
        verPessoas ? User.list() : null, // só o administrador lê os perfis (RLS); para o gerente viria só ele mesmo
      ]);
      const franchise = franquias.find((f) => f.evolution_instance_id === evo) || null;
      if (!franchise) throw new Error("Unidade não encontrada");
      return { franchise, config: configs[0] || null, todos: pessoas, pessoas: pessoas ? usuariosDaUnidade(pessoas, franchise) : null };
    },
  });
}
