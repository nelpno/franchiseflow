import { useState, useMemo, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { PurchaseOrder, PurchaseOrderItem } from "@/entities/all";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ritmoDeVendaMap } from "@/lib/stockSuggestion";
import {
  linhasDeCompra,
  resumoDeCompra,
  ultimoPedidoParaRepetir,
} from "@/lib/reposicao";
import { usePedidosDaUnidade } from "@/hooks/usePedidosDaUnidade";
import ReposicaoV2 from "./ReposicaoV2";
import { useAuth } from "@/lib/AuthContext";
import PurchaseOrderForm from "./PurchaseOrderForm";
import PurchaseOrderHistory from "./PurchaseOrderHistory";
import { EncomendasAviso } from "./EncomendasNoPedido";

import { registrarEvento } from "@/lib/telemetria";
export default function TabReposicao({
  franchiseId,
  inventoryItems,
  saleItems,
}) {
  const [showOrderDialog, setShowOrderDialog] = useState(false);
  const [orderRefreshKey, setOrderRefreshKey] = useState(0);
  const [initialQuantities, setInitialQuantities] = useState(null);
  const [lastOrder, setLastOrder] = useState(null);
  const [loadingLastOrder, setLoadingLastOrder] = useState(true);
  const abortControllerRef = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const modeloParamHandledRef = useRef(false);

  // S14: "Repor N" abre o pedido preenchido, descontando os pedidos abertos.
  const { selectedFranchise } = useAuth();
  const franchiseName =
    selectedFranchise?.evolution_instance_id === franchiseId ? selectedFranchise?.name || null : null;
  const [origemPedido, setOrigemPedido] = useState(null);
  // O que está A CAMINHO: consulta própria só dos pedidos ABERTOS, com todos os itens (P3,
  // ponto 4). Enquanto carrega ou se der erro, o Repor fica DESLIGADO com aviso — "nada a
  // caminho" por falha de rede faria pedir em dobro. S25: a mesma consulta vira um hook,
  // que também traz de quanto em quanto tempo a unidade pede (intervalo da conta nova).
  const pedidosUnidade = usePedidosDaUnidade(franchiseId, { refreshKey: orderRefreshKey });
  const abertos = { status: pedidosUnidade.status, emAberto: pedidosUnidade.emAberto };
  const setAbertosTentativa = pedidosUnidade.tentarDeNovo;
  const pedidosProntos = abertos.status === "ok";

  const emAberto = abertos.emAberto;

  // Unidade nunca fez pedido à fábrica (dado que a tela já busca pra "Repetir Ultimo") →
  // é o 1º pedido dela: PurchaseOrderForm mostra a faixa do pedido modelo da Maxi.
  const primeiroPedido = !loadingLastOrder && !lastOrder;

  // Link da trilha de onboarding (/Gestao?tab=reposicao&modelo=1): abre o formulário
  // automaticamente uma vez e limpa o parâmetro da URL (não fica reabrindo em F5/back).
  useEffect(() => {
    if (modeloParamHandledRef.current) return;
    if (searchParams.get("modelo") !== "1") return;
    modeloParamHandledRef.current = true;
    setOrigemPedido(null);
    setInitialQuantities(null);
    setShowOrderDialog(true);
    const next = new URLSearchParams(searchParams);
    next.delete("modelo");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // Load last order for "Repetir Ultimo"
  useEffect(() => {
    if (!franchiseId) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoadingLastOrder(true);
    // Os 10 mais recentes: o último pode ter sido cancelado, e cancelado não se repete.
    PurchaseOrder.filter({ franchise_id: franchiseId }, "-ordered_at", 10, { signal: controller.signal })
      .then((orders) => {
        setLastOrder(ultimoPedidoParaRepetir(orders));
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setLastOrder(null);
      })
      .finally(() => setLoadingLastOrder(false));

    return () => controller.abort();
  }, [franchiseId, orderRefreshKey]);

  // S25: conta nova (a mesma do Estoque e do Novo Pedido).
  const ritmoV2 = useMemo(() => ritmoDeVendaMap(saleItems), [saleItems]);
  const resumoV2 = useMemo(() => {
    return resumoDeCompra(
      linhasDeCompra(inventoryItems, { ritmo: ritmoV2, emAberto, intervaloDias: pedidosUnidade.intervalo.dias })
    );
  }, [inventoryItems, ritmoV2, emAberto, pedidosUnidade.intervalo.dias]);
  const abrirNovoPedidoV2 = (origem) => {
    setOrigemPedido(origem);
    setInitialQuantities(null);
    setShowOrderDialog(true);
    try { registrarEvento(origem === "sugestao" ? "pedido_sugestao_aberto" : "pedido_novo_aberto"); } catch { /* telemetria */ }
  };

  const handleRepeatLastOrder = async () => {
    if (!lastOrder) return;
    try {
      const items = await PurchaseOrderItem.filter({ order_id: lastOrder.id });
      if (items.length === 0) {
        toast.error("O último pedido não tem itens.");
        return;
      }
      // Build initialQuantities map: inventory_item_id -> quantity
      const qtyMap = {};
      items.forEach((item) => {
        if (item.inventory_item_id) {
          qtyMap[item.inventory_item_id] = item.quantity || 0;
        }
      });
      setOrigemPedido(null);
      setInitialQuantities(qtyMap);
      setShowOrderDialog(true);
    } catch (error) {
      console.error("Erro ao carregar último pedido:", error);
      toast.error("Erro ao carregar itens do último pedido.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Encomendas abertas (17/11/2026): lembrete antes de montar o pedido; o bloco de somar fica dentro do formulário */}
      <EncomendasAviso franchiseId={franchiseId} />

      {/* S25 — Reposição num bloco só */}
      <ReposicaoV2
        status={abertos.status}
        onTentarDeNovo={() => setAbertosTentativa()}
        resumo={resumoV2}
        intervalo={pedidosUnidade.intervalo}
        temVenda={Object.keys(ritmoV2).length > 0}
        primeiroPedido={primeiroPedido}
        onMontar={() => abrirNovoPedidoV2("sugestao")}
        onNovo={() => abrirNovoPedidoV2(null)}
        onMontarZero={() => abrirNovoPedidoV2("zero")}
        onRepetir={handleRepeatLastOrder}
        podeRepetir={!!lastOrder && !loadingLastOrder}
      />

      {/* Purchase Order History */}
      <PurchaseOrderHistory
        franchiseId={franchiseId}
        refreshKey={orderRefreshKey}
        franchiseName={franchiseName}
        onChanged={() => setAbertosTentativa()}
      />

      {/* Purchase Order Dialog */}
      <Dialog open={showOrderDialog} onOpenChange={setShowOrderDialog}>
        <DialogContent
          className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[90dvh] sm:max-h-[90dvh] sm:max-w-3xl sm:rounded-2xl"
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader className="shrink-0 border-b border-surface-line px-4 py-3 pr-14 text-left sm:px-6">
            <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-ink min-w-0">
              <span className="truncate">
                {initialQuantities && origemPedido !== "repor" ? "Repetir pedido" : "Novo pedido à fábrica"}
              </span>
            </DialogTitle>
          </DialogHeader>
          <PurchaseOrderForm
            franchiseId={franchiseId}
            inventoryItems={inventoryItems}
            saleItems={saleItems}
            initialQuantities={initialQuantities}
            primeiroPedido={primeiroPedido}
            primeiroPedidoPronto={!loadingLastOrder}
            aberto={showOrderDialog}
            emAberto={pedidosProntos ? emAberto : null}
            abertosStatus={abertos.status}
            pedidosAbertos={pedidosProntos ? pedidosUnidade.pedidos : null}
            ritmo={ritmoV2}
            intervaloDias={pedidosUnidade.intervalo.dias}
            origem={origemPedido}
            onSave={() => {
              setShowOrderDialog(false);
              setInitialQuantities(null);
              setOrderRefreshKey((k) => k + 1);
            }}
            onCancel={() => {
              setShowOrderDialog(false);
              setInitialQuantities(null);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
