import { useState, useEffect, useRef } from "react";
import { PurchaseOrder, PurchaseOrderItem, getProductWeightMap } from "@/entities/all";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import ErrorState from "@/components/shared/ErrorState";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { toast } from "sonner";
import { format } from "date-fns";
import { formatDateOnly } from "@/lib/dateOnly";
import { emUnidadesDePedido, qtdTexto, precoDaUnidade } from "@/lib/caixaFechada";

import { registrarEvento } from "@/lib/telemetria";
import { BTN_PRIMARIO, BTN_SECUNDARIO, H3_CARTAO, LINK_ACAO, LISTA } from "@/components/shared/adminUi";

const STATUS_CONFIG = {
  pendente: { color: "bg-warn-soft text-warn-ink", label: "Pendente" },
  confirmado: { color: "bg-brand-gold-soft text-brand-gold-ink", label: "Confirmado" },
  em_rota: { color: "bg-brand-gold-soft text-brand-gold-ink", label: "Em rota" },
  entregue: { color: "bg-ok-soft text-ok-ink", label: "Entregue" },
  cancelado: { color: "bg-surface-2 text-ink-2", label: "Cancelado" },
};

// "21/12" neste ano, "21/12/2025" nos outros.
const dia = (v) => {
  const d = new Date(v);
  return format(d, d.getFullYear() === new Date().getFullYear() ? "dd/MM" : "dd/MM/yyyy");
};

/** 2ª linha do pedido: quando chegou (e em quantos dias) ou a previsão, e o frete. */
function linhaEntrega(order) {
  const partes = [];
  if (order.delivered_at) {
    const n = order.ordered_at ? Math.round((new Date(order.delivered_at) - new Date(order.ordered_at)) / 86400000) : null;
    partes.push(`Chegou em ${dia(order.delivered_at)}${n > 0 ? `, em ${n} ${n === 1 ? "dia" : "dias"}` : ""}`);
  } else if (order.estimated_delivery && order.status !== "cancelado") {
    partes.push(`Previsão: ${formatDateOnly(order.estimated_delivery, "dd/MM")}`);
  }
  if (parseFloat(order.freight_cost) > 0) partes.push(`frete\u00a0${formatBRL(order.freight_cost)}`);
  const linha = partes.join(" · ");
  return linha.charAt(0).toUpperCase() + linha.slice(1);
}

export default function PurchaseOrderHistory({ franchiseId, refreshKey, onChanged, franchiseName = null }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [orderItems, setOrderItems] = useState({});
  const [cancellingId, setCancellingId] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  // S14.4: imprimir o pedido para conferir a chegada.
  const [printMenuId, setPrintMenuId] = useState(null);
  const [printingId, setPrintingId] = useState(null);

  const mountedRef = useRef(true);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!franchiseId) return;
    loadOrders();
  }, [franchiseId, refreshKey]);

  const loadOrders = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;

    setLoading(true);
    setErro(false);
    try {
      const data = await PurchaseOrder.filter(
        { franchise_id: franchiseId },
        "-ordered_at",
        undefined,
        { signal, fetchAll: true }
      );
      if (!mountedRef.current || signal.aborted) return;

      // Carregar items de todos os pedidos de uma vez
      if (data.length > 0) {
        const orderIds = data.map(o => o.id);
        // Em lotes (a lista de ids vai no endereço) e paginado (acima de 1.000 linhas o banco cortava calado).
        const allItems = [];
        for (let i = 0; i < orderIds.length; i += 100) {
          allItems.push(...await PurchaseOrderItem.filter({ order_id: orderIds.slice(i, i + 100) }, null, undefined, { signal, fetchAll: true }));
        }
        if (!mountedRef.current || signal.aborted) return;

        const grouped = {};
        for (const item of allItems) {
          if (!grouped[item.order_id]) grouped[item.order_id] = [];
          grouped[item.order_id].push(item);
        }
        setOrderItems(grouped);
      }
      setOrders(data);
    } catch (error) {
      if (error?.name === "AbortError" || signal.aborted) return;
      if (!mountedRef.current) return;
      console.error("Erro ao carregar pedidos:", error);
      setErro(true); // sem isto a falha virava "Nenhum pedido realizado ainda." e ela pedia de novo
    } finally {
      if (mountedRef.current && !signal.aborted) setLoading(false);
    }
  };

  const toggleExpand = (orderId) => {
    setExpandedOrderId(expandedOrderId === orderId ? null : orderId);
  };

  const handleCancelOrder = async (orderId) => {
    setCancellingId(orderId);
    try {
      await PurchaseOrder.update(orderId, { status: 'cancelado' });
      toast.success("Pedido cancelado.");
      loadOrders();
      onChanged?.(); // o "a caminho" do Repor muda
    } catch (error) {
      console.error("Erro ao cancelar pedido:", error);
      toast.error(safeErrorMessage(error, "Erro ao cancelar pedido."));
    } finally {
      setCancellingId(null);
      setConfirmCancelId(null);
    }
  };

  const handlePrint = async (order, items, comValores) => {
    if (printingId) return;
    setPrintingId(order.id);
    try {
      const weightMap = await getProductWeightMap().catch(() => ({}));
      const { generateConferenceSheet } = await import("@/lib/pickingSheetPdf");
      await generateConferenceSheet({ order, items, franchiseName, comValores, weightMap });
      try { registrarEvento(comValores ? "pedido_impresso_valores" : "pedido_impresso_quantidades"); } catch { /* telemetria */ }
      setPrintMenuId(null);
    } catch (error) {
      console.error("Erro ao gerar o pedido impresso:", error);
      toast.error(safeErrorMessage(error, "Não foi possível gerar o arquivo do pedido. Tente de novo."));
    } finally {
      if (mountedRef.current) setPrintingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-5 w-40 rounded-md" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (erro && orders.length === 0) {
    return (
      <ErrorState
        cartao
        titulo="Não conseguimos carregar seus pedidos"
        texto="Seus pedidos estão guardados. Confira a internet e toque em Tentar de novo."
        onTentarNovamente={loadOrders}
      />
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
        <MaterialIcon icon="shopping_bag" size={48} className="text-ink-4 mb-3" />
        <h4 className="text-sm font-medium text-ink mb-1 font-plus-jakarta">
          Nenhum pedido realizado ainda.
        </h4>
        <p className="text-sm text-ink-2">
          Faça seu primeiro pedido tocando em &quot;Novo pedido&quot; acima.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="titulo-historico" className={LISTA}>
      <h2 id="titulo-historico" className={`${H3_CARTAO} px-4 pb-3 pt-4 sm:px-5`}>Histórico de pedidos</h2>
      <ul className="divide-y divide-surface-line border-t border-surface-line">
        {orders.map((order) => {
          const isExpanded = expandedOrderId === order.id;
          const items = orderItems[order.id] || [];
          const volumes = items.reduce((sum, i) => sum + emUnidadesDePedido(i.product_name, parseInt(i.quantity) || 0), 0);
          const status = STATUS_CONFIG[order.status] || STATUS_CONFIG.pendente;
          const entrega = linhaEntrega(order);

          return (
            <li key={order.id}>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => toggleExpand(order.id)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left touch-manipulation transition-colors active:bg-surface md:hover:bg-surface sm:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-plus-jakarta text-lg font-extrabold tabular-nums text-ink">{formatBRL(order.total_amount)}</span>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${status.color}`}>{status.label}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-2 md:inline">
                    {order.ordered_at ? `Pedido em ${dia(order.ordered_at)}` : "Pedido"}
                    {items.length > 0 && ` · ${items.length} ${items.length === 1 ? "produto" : "produtos"}, ${volumes} ${volumes === 1 ? "volume" : "volumes"}`}
                  </span>
                  {/* 33 perguntas em 60 dias: "dá para acrescentar item no pedido que já mandei?" */}
                  {order.status === "pendente" && <span className="block text-sm text-ink-2">Esqueceu um produto? Mande outro pedido só com ele.</span>}
                  {entrega && <span className="block text-sm text-ink-2 md:inline md:before:content-['_·_']">{entrega}</span>}
                </span>
                <MaterialIcon icon={isExpanded ? "expand_less" : "expand_more"} size={22} className="shrink-0 text-ink-3" aria-hidden="true" />
              </button>

              {isExpanded && (
                <div className="space-y-4 border-t border-surface-line bg-surface px-4 py-3 sm:px-5">
                  {items.length === 0 ? (
                    <p className="text-sm text-ink-2">Nenhum item encontrado.</p>
                  ) : (
                    <ul className="divide-y divide-surface-line">
                      {items.map((item) => {
                        const qtdValor = parseFloat(item.quantity) || 0;
                        return (
                          <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                            <span className="min-w-0">
                              <span className="block text-pretty text-ink">{nomeProduto(item.product_name)}</span>
                              <span className="block text-sm tabular-nums text-ink-2">
                                {qtdTexto(item.product_name, qtdValor)} x {formatBRL(precoDaUnidade(item.product_name, item.unit_price))}
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-ink">
                              {formatBRL(qtdValor * (parseFloat(item.unit_price) || 0))}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {order.notes && (
                    <p className="text-sm text-ink-2">
                      <b className="font-semibold text-ink">Observação:</b> {order.notes}
                    </p>
                  )}

                  {items.length > 0 && order.status !== "cancelado" && (
                    printMenuId === order.id ? (
                      <div className="space-y-2">
                        <p className="text-sm text-ink-2">Imprimir para conferir a chegada. Escolha a versão:</p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {[
                            { valores: false, titulo: "Só quantidades", apoio: "sem valores, para quem recebe conferir" },
                            { valores: true, titulo: "Com valores", apoio: "preços e total, para o seu controle" },
                          ].map((v) => (
                            <button
                              key={v.titulo}
                              type="button"
                              onClick={() => handlePrint(order, items, v.valores)}
                              disabled={!!printingId}
                              className="flex min-h-14 flex-col items-start justify-center rounded-xl border border-surface-line bg-white px-4 py-2 text-left touch-manipulation active:bg-surface-2 disabled:opacity-50 md:hover:border-ink-4"
                            >
                              <span className="text-sm font-semibold text-ink">{v.titulo}</span>
                              <span className="text-sm text-ink-2">{v.apoio}</span>
                            </button>
                          ))}
                        </div>
                        <button type="button" onClick={() => setPrintMenuId(null)} disabled={!!printingId} className={LINK_ACAO}>Fechar</button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setPrintMenuId(order.id)} className={`${BTN_SECUNDARIO} min-h-11 w-full sm:w-auto`}>
                        <MaterialIcon icon={printingId === order.id ? "progress_activity" : "print"} size={18} className={printingId === order.id ? "animate-spin" : ""} aria-hidden="true" />
                        Imprimir pedido
                      </button>
                    )
                  )}

                  {/* Cancelar pedido pendente */}
                  {order.status === "pendente" && (
                    confirmCancelId === order.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-full text-sm font-semibold text-ink sm:w-auto sm:flex-1">Cancelar este pedido?</span>
                        <button type="button" onClick={() => setConfirmCancelId(null)} disabled={cancellingId === order.id} className={`${BTN_SECUNDARIO} min-h-11 flex-1 sm:flex-none`}>
                          Não
                        </button>
                        <button type="button" onClick={() => handleCancelOrder(order.id)} disabled={cancellingId === order.id} className={`${BTN_PRIMARIO} min-h-11 flex-1 sm:flex-none`}>
                          {cancellingId === order.id ? "Cancelando..." : "Sim, cancelar"}
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setConfirmCancelId(order.id)} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-err hover:underline">
                        <MaterialIcon icon="cancel" size={18} aria-hidden="true" />
                        Cancelar pedido
                      </button>
                    )
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
