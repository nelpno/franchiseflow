// Aviso de estoque da Início (regra em lib/campeoes.js). Só lê o banco quando o aviso pode existir: já recebeu
// pedido alguma vez e não tem outro a caminho. Dez minutos de memória: voltar para a Início não lê de novo.
import { useQuery } from "@tanstack/react-query";
import { lerCampeoesZerados } from "@/entities/estoqueInicio";
import { avisoDeEstoque, diasDesdeUltimaEntrega } from "@/lib/campeoes";
import { STATUS_PEDIDO_ABERTO } from "@/lib/reposicao";

export function useAvisoEstoque({ evoId, hoje, pedidos, ligado }) {
  const lista = pedidos || [];
  const podeAvisar = !!ligado && !!evoId && !!hoje
    && !lista.some((p) => STATUS_PEDIDO_ABERTO.includes(p?.status)) && diasDesdeUltimaEntrega(lista) !== null;
  const { data, isLoading } = useQuery({
    queryKey: ["inicio-campeoes-zerados", evoId, hoje],
    queryFn: ({ signal }) => lerCampeoesZerados(evoId, hoje, { signal }),
    enabled: podeAvisar,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  // Falhou a leitura: o tempo sem pedido ainda vale (vem dos pedidos que a Início já tem).
  return { carregando: podeAvisar && isLoading, aviso: podeAvisar && !isLoading ? avisoDeEstoque({ campeoes: data || [], pedidos: lista }) : null };
}
