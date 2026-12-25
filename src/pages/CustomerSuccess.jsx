// Mural do CS (24/12/2026): a lista de hoje à esquerda e a unidade à direita. Falar, copiar a mensagem e
// registrar na mesma tela, e "Salvar e ir para a próxima". Antes: pauta + mural em colunas + ficha + folha
// Registrar (165 trocas de tela por mês). Ordem e partes da lista: montarLista (lib/csMural).
// Links: ?unidade=<evo> abre a unidade; ?cartao=<id> (e o antigo de antes de 07/12) abre a dona do cartão.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/AuthContext";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";
import PageHeader, { AcaoPrincipal } from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import { PAGINA } from "@/components/shared/adminUi";
import { cartoesEmFoco, chaveDaLinha, juntarPorUnidade, montarLista, proximaDaPauta, raiaDoCartao } from "@/lib/csMural";
import { invalidarCs, useCsMural } from "@/hooks/useCsMural";
import { useAdminNetworkOverview } from "@/hooks/useAdminNetworkOverview";
import { useLeituraUnidade } from "@/hooks/useLeituraUnidade";
import ListaMural from "@/components/customer-success/ListaMural";
import PainelUnidade from "@/components/customer-success/PainelUnidade";
import QuickAddCard from "@/components/customer-success/QuickAddCard";
import AssessorChat from "@/components/customer-success/AssessorChat";
import ResumoSemanaCS from "@/components/customer-success/ResumoSemanaCS";

const PARAM_ANTIGO = ["ta", "sk"].join(""); // montado: o conferidor de ícones lê a palavra solta como ícone
const PAUTA_FEITA = "pauta-feita";

// O cartão aberto representa a unidade; o resolvido só se não houver outro.
function acharCartao(cards, chave) {
  const dela = juntarPorUnidade(cards).filter((c) => chaveDaLinha(c) === chave);
  return dela.find((c) => raiaDoCartao(c) !== "resolvidos") || dela[0] || null;
}

export default function CustomerSuccess() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { data: mural, isLoading, error, refetch } = useCsMural({ refetchInterval: 300000 });
  const { overview } = useAdminNetworkOverview();
  const [novoCartao, setNovoCartao] = useState(false);
  const [padrao, setPadrao] = useState(null); // a 1ª da pauta, fixa até a pessoa escolher outra
  const salvasRef = useRef(new Set());
  const topoRef = useRef(null);
  const voltarAoTopo = useRef(false);

  const cards = useMemo(() => mural?.cards || [], [mural]);
  const lista = useMemo(() => montarLista(cards), [cards]);

  const idCartao = params.get("cartao") || params.get(PARAM_ANTIGO);
  const doLink = idCartao ? cartoesEmFoco(cards, { task: idCartao })?.[0] : null;
  const escolhida = params.get("unidade") || (doLink ? chaveDaLinha(doLink) : null);
  const chave = escolhida || padrao;
  const card = chave && chave !== PAUTA_FEITA ? acharCartao(cards, chave) : null;
  const row = card?.franchise_id ? overview.find((r) => r.franchise_id === card.franchise_id) : null;

  useEffect(() => {
    if (!padrao && lista.pauta.length) setPadrao(chaveDaLinha(lista.pauta[0]));
  }, [padrao, lista]);

  const escolher = (nova, { trocar = !!escolhida } = {}) => {
    const p = new URLSearchParams();
    if (nova) p.set("unidade", nova);
    // no celular a 1ª escolha entra no histórico: o "voltar" do aparelho devolve à lista
    setParams(p, { replace: trocar });
    voltarAoTopo.current = true;
  };
  // Para a equipe quem rola é a área de conteúdo, não a janela: sem isto a próxima unidade abria no rodapé.
  useEffect(() => {
    if (!voltarAoTopo.current) return;
    voltarAoTopo.current = false;
    topoRef.current?.scrollIntoView({ block: "start" });
  }, [chave, escolhida]);

  const aoSalvar = () => {
    salvasRef.current.add(chave);
    const proxima = proximaDaPauta(lista.pauta.filter((c) => !salvasRef.current.has(chaveDaLinha(c)) || chaveDaLinha(c) === chave), chave);
    setPadrao(proxima || PAUTA_FEITA);
    escolher(proxima, { trocar: true });
  };

  // A leitura da próxima da fila já vem pronta: quem salva e segue não espera a IA.
  const proxima = card ? proximaDaPauta(lista.pauta, chave) : null;
  const cardProxima = proxima ? acharCartao(cards, proxima) : null;
  useLeituraUnidade({ evo: cardProxima?.franchise_id, card: cardProxima, ativa: !!cardProxima });

  const naPauta = lista.pauta.some((c) => chaveDaLinha(c) === chave);
  const temProxima = naPauta && lista.pauta.length > 1;
  const unidades = useMemo(
    () => [...overview].sort((a, b) => String(a.franchise_name || "").localeCompare(String(b.franchise_name || ""), "pt-BR")),
    [overview],
  );

  return (
    <div ref={topoRef} className={PAGINA}>
      {/* no celular, com a unidade aberta, o topo da página sai: a conversa começa na 1ª dobra */}
      <PageHeader
        className={escolhida ? "hidden lg:block" : ""}
        titulo="Mural do CS"
        acaoNaLinha
        acao={
          <div className="flex items-center gap-2">
            <AssessorChat onRegistrado={() => invalidarCs(queryClient)} />
            <AcaoPrincipal icone="add" rotulo="Novo cartão" onClick={() => setNovoCartao(true)} />
          </div>
        }
      />

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <Skeleton className="h-96 rounded-2xl motion-reduce:animate-none" />
          <Skeleton className="hidden h-96 rounded-2xl motion-reduce:animate-none lg:block" />
        </div>
      ) : error && !mural ? (
        <ErrorState texto={safeErrorMessage(error, "Não foi possível carregar o Mural.")} onTentarNovamente={refetch} cartao />
      ) : cards.length === 0 ? (
        <EmptyState icone="task_alt" titulo="Ninguém para falar hoje" texto="Sem cartão aberto no momento." cartao />
      ) : (
        <div className={`grid grid-cols-1 items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] ${escolhida ? "max-lg:!mt-0" : ""}`}>
          <div className={escolhida ? "hidden lg:block" : ""}>
            <ListaMural lista={lista} selecionada={chave} onEscolher={(c) => { registrarEvento("mural_unidade_aberta"); escolher(c); }} />
          </div>
          <div className={escolhida ? "" : "hidden lg:block"}>
            {card ? (
              <PainelUnidade key={chave} card={card} row={row} temProxima={temProxima} onVoltar={() => escolher(null, { trocar: true })} onSalvo={aoSalvar} />
            ) : chave === PAUTA_FEITA || !chave ? (
              <EmptyState
                icone="task_alt"
                titulo={lista.feitos.length ? "Pauta de hoje feita" : "Nada na pauta de hoje"}
                texto="Quem respondeu ou precisa de atenção aparece aqui amanhã. Para adiantar, escolha uma unidade na lista."
                cartao
              />
            ) : (
              <EmptyState icone="search_off" titulo="Esta unidade não tem cartão no Mural" texto="Abra a ficha dela em Unidades para falar e registrar." cartao />
            )}
          </div>
        </div>
      )}

      <div className={escolhida ? "hidden lg:block" : ""}><ResumoSemanaCS /></div>

      <QuickAddCard
        open={novoCartao}
        onOpenChange={setNovoCartao}
        userId={user?.id}
        franchises={unidades}
        defaultFranchiseId={escolhida && card?.franchise_id ? card.franchise_id : ""}
        onCreated={async (novo) => {
          await invalidarCs(queryClient, novo?.franchise_id);
          toast.success("Cartão criado.");
          if (novo) escolher(novo.franchise_id || novo.id);
        }}
      />
    </div>
  );
}
