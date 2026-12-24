// Ficha da unidade — /Unidade?id=<evolution_instance_id>. Um lugar por unidade: a conversa (o MESMO bloco e o
// mesmo cartão do Mural) e a gestão (6 meses, produtos, pontos para a conversa). Refeita em 24/12/2026.
import { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/AuthContext";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import { CARTAO, LINK_VOLTAR, PAGINA } from "@/components/shared/adminUi";
import { getUnitDetail } from "@/entities/all";
import { cartoesEmFoco, raiaDoCartao } from "@/lib/csMural";
import { diagnosticar, montarMensagemUnidade, roteiroPara } from "@/lib/fichaUnidade";
import { linhaDaFicha, nomeCurto, rotuloMesVerba, voltarDaFicha } from "@/lib/networkOverview";
import { invalidarCs, useCsMural } from "@/hooks/useCsMural";
import UnidadeHeader from "@/components/unidade/UnidadeHeader";
import FaixaNumeros from "@/components/unidade/FaixaNumeros";
import { numerosDaFicha } from "@/components/unidade/numerosDaUnidade";
import GestaoUnidade from "@/components/unidade/GestaoUnidade";
import AssessorChat from "@/components/customer-success/AssessorChat";
import ConversaUnidade from "@/components/customer-success/ConversaUnidade";
import HistoricoConversas from "@/components/customer-success/HistoricoConversas";
import DecisoesDoNelson from "@/components/customer-success/DecisoesDoNelson";
import SituacaoCartao from "@/components/customer-success/SituacaoCartao";

const CS_ROLES = ["admin", "manager", "customer_success"];

export default function Unidade() {
  const { user } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const evo = searchParams.get("id");
  const temAcesso = CS_ROLES.includes(user?.role);
  const voltar = voltarDaFicha(location);
  const [salvamentos, setSalvamentos] = useState(0); // registro salvo = formulário limpo

  const chave = ["unit-360", evo];
  const { data: unit, isLoading, error, refetch } = useQuery({
    queryKey: chave,
    queryFn: () => getUnitDetail(evo),
    enabled: !!evo && temAcesso,
    staleTime: 60 * 1000,
  });
  const mural = useCsMural();
  // Sem o Mural (erro ou carregando) a Ficha abre igual, com o diagnóstico dos números.
  const card = useMemo(
    () => (cartoesEmFoco(mural.data?.cards, { unidade: evo }) || []).find((c) => raiaDoCartao(c) !== "resolvidos") || null,
    [mural.data, evo],
  );

  const linkVoltar = <Link to={voltar.to} className={LINK_VOLTAR}>{voltar.texto}</Link>;

  if (user && !temAcesso) return <div className={PAGINA}><EmptyState icone="lock" titulo="Você não tem acesso a esta tela" cartao /></div>;
  if (!evo) return <div className={PAGINA}>{linkVoltar}<EmptyState icone="search_off" titulo="Nenhuma unidade indicada" texto="Escolha uma unidade na lista." cartao /></div>;
  if (isLoading) {
    return (
      <div className={PAGINA}>
        {linkVoltar}
        <Skeleton className="h-16 w-72 motion-reduce:animate-none" />
        <Skeleton className="h-20 rounded-2xl motion-reduce:animate-none" />
        <Skeleton className="h-80 rounded-2xl motion-reduce:animate-none" />
      </div>
    );
  }
  if (error) return <div className={PAGINA}>{linkVoltar}<ErrorState texto={safeErrorMessage(error, "Não foi possível carregar a ficha desta unidade.")} onTentarNovamente={refetch} cartao /></div>;
  if (!unit) return <div className={PAGINA}>{linkVoltar}<EmptyState icone="search_off" titulo="Não encontramos essa unidade" texto="Ela pode ter sido removida, ou você não tem acesso a ela." cartao /></div>;

  const nome = nomeCurto(unit.franchise_name);
  // Cadastro, robô, pedidos e cobrança são telas de admin e gerente (App.jsx): o CS não vê o atalho.
  const podeVerFinanceiro = user?.role === "admin" || user?.role === "manager";
  const diagnostico = diagnosticar(unit);
  const atualizar = () => {
    setSalvamentos((n) => n + 1);
    queryClient.invalidateQueries({ queryKey: chave });
  };

  return (
    <div className={PAGINA}>
      <div>
        {linkVoltar}
        <UnidadeHeader
          unit={unit}
          podeVerFinanceiro={podeVerFinanceiro}
          stateFicha={{ from: location.pathname + location.search, label: `a ficha de ${nome}` }}
          acaoExtra={<AssessorChat franchiseEvo={evo} nomeUnidade={nome} onRegistrado={() => { invalidarCs(queryClient, evo); atualizar(); }} />}
        />
      </div>
      <FaixaNumeros itens={numerosDaFicha(unit)} className="grid-cols-2 sm:grid-cols-4" />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-4 lg:order-2">
          {card && <DecisoesDoNelson cards={[card, ...(card.extras || [])]} />}
          <div className={`${CARTAO} space-y-4`}>
            <SituacaoCartao card={card} semPrincipal={user?.role === "admin" && card?.lane === "com_nelson" && !!card.escalated_at} />
            {mural.isLoading ? (
              <Skeleton className="h-64 rounded-xl motion-reduce:animate-none" />
            ) : (
              <ConversaUnidade
                key={`${evo}-${salvamentos}`}
                card={card}
                unidade={{ evo, nome, dono: unit.owner_name, telefone: unit.phone }}
                semCartao={{
                  texto: [diagnostico.frase, diagnostico.detalhe].filter(Boolean).join(" "),
                  passos: roteiroPara(diagnostico.motivo, { mes: rotuloMesVerba(linhaDaFicha(unit)) }),
                  mensagem: montarMensagemUnidade(unit),
                }}
                origem="ficha"
                onSalvo={atualizar}
              />
            )}
          </div>
          <HistoricoConversas evo={evo} visiveis={5} className={CARTAO} />
        </div>
        <div className="lg:order-1"><GestaoUnidade evo={evo} nome={nome} /></div>
      </div>
    </div>
  );
}
