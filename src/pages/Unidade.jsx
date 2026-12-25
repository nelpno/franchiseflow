// Ficha da unidade: /Unidade?id=<evolution_instance_id>. Tudo de uma unidade num lugar só, em duas abas:
//   Como está: a conversa (o MESMO bloco e o mesmo cartão do Mural) e a gestão (6 meses, produtos, pontos);
//   Cadastro (?aba=cadastro, admin e gerente): dados, nota fiscal, endereço, quem entra e primeiros passos.
import { lazy, Suspense, useMemo, useState } from "react";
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
import { pontosDaGestao } from "@/lib/gestaoUnidade";
import { mensagemPelosPontos } from "@/lib/mensagemFranqueado";
import { linhaDaFicha, nomeCurto, rotuloMesVerba, voltarDaFicha } from "@/lib/networkOverview";
import { invalidarCs, useCsMural, useGestaoUnidade } from "@/hooks/useCsMural";
import UnidadeHeader from "@/components/unidade/UnidadeHeader";
import FaixaNumeros from "@/components/unidade/FaixaNumeros";
import { numerosDaFicha } from "@/components/unidade/numerosDaUnidade";
import GestaoUnidade from "@/components/unidade/GestaoUnidade";
import AssessorChat from "@/components/customer-success/AssessorChat";
import ConversaUnidade from "@/components/customer-success/ConversaUnidade";
import HistoricoConversas from "@/components/customer-success/HistoricoConversas";
import DecisoesDoNelson from "@/components/customer-success/DecisoesDoNelson";
import SituacaoCartao from "@/components/customer-success/SituacaoCartao";

// Só quem abre a aba baixa o formulário e as janelas dele.
const CadastroUnidade = lazy(() => import("@/components/unidade/CadastroUnidade"));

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
  const gestao = useGestaoUnidade(temAcesso ? evo : null);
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
  // Cadastro, robô, pedidos e cobrança são de admin e gerente (App.jsx): o CS não vê a aba nem os atalhos.
  const podeVerFinanceiro = user?.role === "admin" || user?.role === "manager";
  const noCadastro = podeVerFinanceiro && searchParams.get("aba") === "cadastro";
  // de onde a pessoa veio não se perde ao trocar de aba nem ao abrir outra tela da unidade e voltar
  const stateFicha = { from: location.pathname + location.search, label: `a ficha de ${nome}`, volta: location.state };
  const diagnostico = diagnosticar(unit);
  // Sem alerta na régua, o assunto sai dos mesmos números da Gestão ao lado: a tela não diz "está indo bem" com campeão zerado.
  const pontos = diagnostico.motivo ? [] : pontosDaGestao(gestao.data, { sinais: unit.health?.signals, max: 3 });
  const aFalar = pontos.filter((p) => !p.bom);
  const semCartao = {
    texto: aFalar.length ? "Sem alerta hoje. O que os números mostram:" : [diagnostico.frase, diagnostico.detalhe].filter(Boolean).join(" "),
    passos: aFalar.length ? aFalar.map((p) => `${p.titulo}.`) : roteiroPara(diagnostico.motivo, { mes: rotuloMesVerba(linhaDaFicha(unit)) }),
    mensagem: mensagemPelosPontos(pontos, { nome: unit.owner_name }) || montarMensagemUnidade(unit),
  };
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
          stateFicha={stateFicha}
          aba={noCadastro ? "cadastro" : "como-esta"}
          stateAba={location.state}
          acaoExtra={<AssessorChat franchiseEvo={evo} nomeUnidade={nome} onRegistrado={() => { invalidarCs(queryClient, evo); atualizar(); }} />}
        />
      </div>
      {noCadastro ? (
        <Suspense fallback={<Skeleton className="h-96 rounded-2xl motion-reduce:animate-none" />}>
          <CadastroUnidade key={evo} evo={evo} nome={nome} unit={unit} admin={user?.role === "admin"} editar={searchParams.get("editar")} stateFicha={stateFicha} />
        </Suspense>
      ) : (
      <>
      <FaixaNumeros itens={numerosDaFicha(unit)} className="grid-cols-2 csm:grid-cols-4" />
      <div className="grid grid-cols-1 items-start gap-6 clg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-4 clg:order-2">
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
                semCartao={semCartao}
                origem="ficha"
                onSalvo={atualizar}
              />
            )}
          </div>
          <HistoricoConversas evo={evo} visiveis={5} className={CARTAO} assinaturas={unit.cs?.recent_events} />
        </div>
        <div className="clg:order-1"><GestaoUnidade evo={evo} nome={nome} sinais={unit.health?.signals} /></div>
      </div>
      </>
      )}
    </div>
  );
}
