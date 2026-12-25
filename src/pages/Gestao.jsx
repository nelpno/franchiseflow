import { useState, useEffect, useMemo, useRef, useCallback, Suspense, lazy } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { format, subDays } from "date-fns";
import { User, InventoryItem, SaleItem } from "@/entities/all";
import { useAuth } from "@/lib/AuthContext";
import { getAvailableFranchises, resolveActiveFranchise, nomeDaUnidade } from "@/lib/franchiseUtils";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { useVisibilityPolling } from "@/hooks/useVisibilityPolling";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import FranchisePicker from "@/components/shared/FranchisePicker";
import TabEstoque from "@/components/minha-loja/TabEstoque";
import TabReposicao from "@/components/minha-loja/TabReposicao";
// S8.2 (28/09/2026): TabResultado é o maior chunk da tela (gráficos + PDF) — em lazy pra não
// entrar no bundle de quem nem abre a aba Resultado (Vendas, Estoque não puxam mais esse peso).
const baixarResultado = () => import("@/components/minha-loja/TabResultado");
const TabResultado = lazy(baixarResultado);
import { listarFranquias } from "@/lib/franchisesCache";
import PageHeader, { AcaoPrincipal } from "@/components/shared/PageHeader";
import ErrorState from "@/components/shared/ErrorState";
import { JANELA_LONGA_DIAS } from "@/lib/stockSuggestion";

// S25: um cabeçalho só. "Gestão" no menu = Resultado; "Estoque" no menu = abas
// Estoque e Reposição. Mesmas rotas de sempre (/Gestao?tab=resultado|estoque|reposicao).
// Resultado: a ação da tela é registrar gasto e fica ao lado do título (24/12/2026; antes, 4 telas abaixo).
const CABECALHO_V2 = {
  resultado: { titulo: "Resultado" },
  estoque: { titulo: "Estoque", subtitulo: "O que você tem, quanto vende e o que pedir." },
  reposicao: { titulo: "Estoque", subtitulo: "O que você tem, quanto vende e o que pedir." },
};

const TAB_MAP = {
  resultado: "resultado",
  estoque: "estoque",
  reposicao: "reposicao",
};

// Columns enxuto compartilhado entre loadData e handleRefreshInventory para evitar
// inconsistência de schema no estado inventoryItems (refresh puxava SELECT * antes).
const INVENTORY_COLUMNS = 'id, franchise_id, product_name, quantity, min_stock, cost_price, sale_price, category, updated_at, created_by_franchisee, active';

export default function Gestao() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedFranchise } = useAuth();
  const tabParam = searchParams.get("tab");
  const activeTab = TAB_MAP[tabParam] || "resultado";

  const [currentUser, setCurrentUser] = useState(null);
  const [franchises, setFranchises] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [saleItems, setSaleItems] = useState([]);
  const [loading, setLoading] = useState(true);
  // fase 2, só das abas Estoque e Reposição: o Resultado busca o que é dele (25/12/2026; antes esperava na fila
  // o estoque, 90 dias de itens e todos os clientes, e não usava nenhum deles para desenhar a tela).
  const precisaDoEstoque = activeTab !== "resultado";
  const [unidadeCarregada, setUnidadeCarregada] = useState(null); // evo id dos dados na tela
  const [erroEstoque, setErroEstoque] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [abrirGasto, setAbrirGasto] = useState(0); // cada toque em "Registrar gasto" soma 1
  const mountedRef = useRef(true);
  const abortControllerRef = useRef(null);
  const franchiseIdRef = useRef(null); // o polling le daqui, nao do render atual

  useEffect(() => {
    mountedRef.current = true;
    if (activeTab === "resultado") baixarResultado().catch(() => { /* o lazy tenta de novo e trata */ });
    loadData();
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  // Reload automático ao voltar para a aba (resolve reload manual no mobile).
  // Recarrega só a fase 2 — a lista de franquias não muda enquanto a tela está aberta.
  const reloadOnVisibility = useCallback(() => {
    if (!loading && precisaDoEstoque && franchiseIdRef.current) loadDadosDaUnidadeRef.current?.(franchiseIdRef.current);
  }, [loading, precisaDoEstoque]);
  useVisibilityPolling(reloadOnVisibility, 300000); // 5 min

  const loadData = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;

    try {
      setLoading(true);
      setLoadError(null);

      // Dados críticos — sem eles a página não funciona
      const [userResult, franchisesResult] = await Promise.allSettled([
        User.me({ signal }),
        listarFranquias(),
      ]);
      if (!mountedRef.current || signal.aborted) return;
      const userData = userResult.status === "fulfilled" ? userResult.value : null;
      const franchisesData = franchisesResult.status === "fulfilled" ? franchisesResult.value : [];
      if (!userData) throw new Error("Não foi possível carregar usuário");
      if (franchisesResult.status === "rejected" && !signal.aborted) {
        console.warn("Falha ao carregar franquias:", franchisesResult.reason?.message);
        toast.error(safeErrorMessage(franchisesResult.reason, "Erro ao carregar franquias."));
      }
      setCurrentUser(userData);
      setFranchises(franchisesData);

      // Estoque e itens de venda ficam na fase 2 (loadDadosDaUnidade), que só roda
      // depois que resolveActiveFranchise disser QUAL unidade é — e aí com franchise_id no WHERE.
    } catch (error) {
      if (error?.name === 'AbortError') return;
      if (!mountedRef.current) return;
      console.error("Erro ao carregar dados:", error);
      const msg = error?.message || "Erro desconhecido";
      setLoadError(`Erro ao carregar dados de gestão: ${msg}`);
      toast.error(`Erro ao carregar dados de gestão: ${msg}`);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleTabChange = (value) => {
    setSearchParams({ tab: value }, { replace: true });
  };

  const handleRefreshInventory = async () => {
    const evoId = franchiseIdRef.current;
    if (!evoId) return;
    try {
      const data = await InventoryItem.filter({ franchise_id: evoId }, "-updated_at", null, {
        columns: INVENTORY_COLUMNS,
        fetchAll: true,
      });
      if (mountedRef.current) setInventoryItems(data);
    } catch (error) {
      console.error("Erro ao recarregar estoque:", error);
    }
  };

  const availableFranchises = useMemo(
    () => getAvailableFranchises(franchises, currentUser),
    [franchises, currentUser]
  );

  const primaryFranchise = useMemo(
    () => resolveActiveFranchise(franchises, currentUser, selectedFranchise),
    [franchises, currentUser, selectedFranchise]
  );

  const franchiseId = primaryFranchise?.evolution_instance_id;

  const franchiseInventory = useMemo(() => {
    if (!franchiseId) return [];
    return inventoryItems.filter((i) => i.franchise_id === franchiseId);
  }, [inventoryItems, franchiseId]);

  // Fase 2: o estoque da unidade e o que ela vendeu nas semanas da conta da sugestão.
  // sale_items não tem franchise_id: a unidade vai pela venda (sales!inner), sem trazer nada dela. Quem tem duas
  // unidades na conta deixa de baixar os itens da outra.
  const loadDadosDaUnidade = useCallback(async (evoId) => {
    if (!evoId) return;
    setErroEstoque(null); // o erro da outra unidade não vale para esta
    const desde = `${format(subDays(new Date(), JANELA_LONGA_DIAS + 1), "yyyy-MM-dd")}T00:00:00.000Z`;
    try {
      const [inv, itens] = await Promise.all([
        InventoryItem.filter({ franchise_id: evoId }, "-updated_at", null, {
          columns: INVENTORY_COLUMNS,
          fetchAll: true,
        }),
        SaleItem.filter({ "sales.franchise_id": evoId }, "-created_at", null, {
          columns: "inventory_item_id, quantity, created_at, sales!inner()",
          fetchAll: true,
          gte: { created_at: desde },
        }),
      ]);
      if (!mountedRef.current || franchiseIdRef.current !== evoId) return;
      setInventoryItems(inv);
      setSaleItems(itens);
      setErroEstoque(null);
      setUnidadeCarregada(evoId);
    } catch (error) {
      if (!mountedRef.current || franchiseIdRef.current !== evoId) return;
      // Sem as vendas a tela diria "sem venda" em tudo e "nada para pedir": melhor dizer que não carregou.
      console.warn("Falha ao carregar o estoque:", error?.message);
      setErroEstoque(safeErrorMessage(error, "Não foi possível carregar o seu estoque."));
    }
  }, []);

  const loadDadosDaUnidadeRef = useRef(null);
  loadDadosDaUnidadeRef.current = loadDadosDaUnidade;

  // Ao abrir, ao trocar de unidade e ao voltar do Resultado (uma compra lançada lá muda o estoque).
  useEffect(() => {
    franchiseIdRef.current = franchiseId || null;
    if (franchiseId && precisaDoEstoque) loadDadosDaUnidade(franchiseId);
  }, [franchiseId, precisaDoEstoque, loadDadosDaUnidade]);

  const faltaEstoque = !!franchiseId && precisaDoEstoque && unidadeCarregada !== franchiseId;

  if (loading || (faltaEstoque && !erroEstoque)) {
    return (
      <div className="bg-surface p-4 md:p-8 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-10 flex-1 rounded-lg" />
          <Skeleton className="h-10 flex-1 rounded-lg" />
          <Skeleton className="h-10 flex-1 rounded-lg" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (faltaEstoque) {
    return (
      <div className="p-4 md:p-8">
        <ErrorState
          titulo="Não deu para carregar o estoque"
          texto={erroEstoque}
          onTentarNovamente={() => { setErroEstoque(null); loadDadosDaUnidade(franchiseId); }}
        />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <MaterialIcon icon="cloud_off" className="text-5xl text-ink-3" />
        <p className="text-ink-2 text-center">{loadError}</p>
        <Button variant="outline" onClick={loadData} className="mt-2">
          <MaterialIcon icon="refresh" className="mr-2 text-lg" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (currentUser?.role === "admin" || currentUser?.role === "manager") {
    return <Navigate to="/Dashboard" replace />;
  }

  // 2+ unidades e nenhuma escolhida: perguntar, nunca abrir a primeira da lista
  if (!primaryFranchise && availableFranchises.length > 1) {
    return <FranchisePicker franchises={availableFranchises} title="Qual unidade você quer gerenciar?" />;
  }

  if (!primaryFranchise) {
    return (
      <div className="flex flex-col items-center justify-center h-64 px-4 text-center">
        <MaterialIcon icon="bar_chart" size={48} className="text-ink-4 mb-4" />
        <h3 className="text-lg font-medium text-ink mb-1 font-plus-jakarta">
          Nenhuma franquia vinculada
        </h3>
        <p className="text-sm text-ink-2 max-w-sm">
          Sua conta ainda não está vinculada a nenhuma franquia. Entre em contato com o administrador.
        </p>
      </div>
    );
  }

  const cabecalhoV2 = CABECALHO_V2[activeTab];
  const abasV2 = activeTab === "resultado"
    ? []
    : [
        { value: "estoque", icon: "inventory_2", label: "Estoque" },
        { value: "reposicao", icon: "local_shipping", label: "Reposição" },
      ];

  return (
    <div className="bg-surface">
      <div className="mx-auto max-w-6xl space-y-3 px-4 pb-6 pt-4 sm:px-6 md:space-y-4 md:pt-6 lg:px-8">
        <PageHeader
          titulo={cabecalhoV2.titulo}
          subtitulo={cabecalhoV2.subtitulo}
          acaoNaLinha={activeTab === "resultado"}
          acao={activeTab === "resultado" && (
            <AcaoPrincipal icone="add" rotulo="Registrar gasto" onClick={() => setAbrirGasto((n) => n + 1)} sempreComTexto />
          )}
        />

        <Tabs value={activeTab} onValueChange={handleTabChange}>
          {abasV2.length > 0 && (
            <TabsList className="flex h-auto w-full justify-start gap-1 rounded-none border-b border-surface-line bg-transparent p-0">
              {abasV2.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="-mb-px min-h-11 flex-1 gap-1.5 rounded-none border-b-2 border-transparent px-3 text-sm font-medium text-ink-2 shadow-none data-[state=active]:border-brand data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-ink data-[state=active]:shadow-none sm:flex-none"
                >
                  <MaterialIcon icon={tab.icon} size={18} />
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          )}

          <TabsContent value="resultado" className="mt-0">
            <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
              <TabResultado
                franchiseId={franchiseId}
                currentUser={currentUser}
                nomeUnidade={nomeDaUnidade(primaryFranchise)}
                abrirGasto={abrirGasto}
              />
            </Suspense>
          </TabsContent>

          <TabsContent value="estoque" className="mt-4">
            <TabEstoque
              franchiseId={franchiseId}
              currentUser={currentUser}
              inventoryItems={franchiseInventory}
              saleItems={saleItems}
              franchises={franchises}
              onRefresh={handleRefreshInventory}
            />
          </TabsContent>

          <TabsContent value="reposicao" className="mt-4">
            <TabReposicao
              key={franchiseId}
              franchiseId={franchiseId}
              inventoryItems={franchiseInventory}
              saleItems={saleItems}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
