// Seção de pedidos que se resolve em lote, direto na lista. Usada por "Para confirmar" e "Para entregar".
// `comecaMarcado`: "Para confirmar" abre com todos marcados (o lote da semana sai inteiro); "Para entregar" abre
// vazia, porque a baixa é sempre de um pedaço (50 lotes de baixa em 50 dias: mediana de 1 a 3 pedidos com 14
// abertos) e não tem volta. `excecoes` guarda só quem foi mexido, então pedido novo da recarga segue o padrão.
// `barraFixa`: a ação dos marcados fica presa embaixo da tela; com busca as duas seções aparecem juntas e a
// barra desce para dentro de cada uma.
import { forwardRef, useMemo } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { formatBRL, formatBRLInteger } from "@/lib/formatters";
import { getWhatsAppLink } from "@/lib/whatsappUtils";
import { safeHref } from "@/lib/safeHref";
import SectionTitle from "@/components/shared/SectionTitle";
import NadaPendente from "@/components/shared/NadaPendente";
import { BTN_SECUNDARIO, LISTA } from "@/components/shared/adminUi";
import CampoFrete from "./CampoFrete";
import {
  formatKg,
  linhaEsperaLabel,
  isAtrasado,
  ehAcrescimo,
  ehRetirada,
  semPeso,
  mensagemChamarPedido,
  pedidosLabel,
  resumoLote,
} from "./pedidosHelpers";

const ETIQUETA = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold";
// 20 px de caixa dentro de 44 px de toque.
const TOQUE_CAIXA = "-m-3 flex shrink-0 cursor-pointer items-center p-3";
const CAIXA = "h-5 w-5 rounded border-ink-4 accent-brand";

function Resumo({ r }) {
  return (
    <p className="text-sm text-ink-2">
      <span className="font-semibold text-ink">{pedidosLabel(r.qtd)}</span>
      {" · "}
      {formatBRLInteger(r.total)} + frete {formatBRLInteger(r.frete)}
      {r.kg > 0 && ` · ${formatKg(r.kg)}`}
      {r.semPeso > 0 && r.kg > 0 && ` (${r.semPeso} sem peso)`}
      {r.caminhoes > 1 && <span className="font-semibold text-ink"> · {r.caminhoes} caminhões</span>}
    </p>
  );
}

// Etiqueta do "Avisar entrega": na fila (o n8n ainda vai mandar), avisada, ou falhou (com o motivo).
function AvisoEntregaTag({ order }) {
  const st = order.delivery_notice_status;
  if (!st) return null;
  if (st === "fila") return <span className={`${ETIQUETA} bg-surface-2 text-ink-2`}>aviso na fila</span>;
  if (st === "enviado") {
    const quando = order.delivery_notified_at
      ? new Date(order.delivery_notified_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
      : "";
    return <span className={`${ETIQUETA} bg-ok-soft text-ok-ink`}>avisada {quando}</span>;
  }
  return (
    <span className={`${ETIQUETA} bg-err-soft text-err`}>
      aviso falhou{order.delivery_notice_error ? `: ${order.delivery_notice_error}` : ""}
    </span>
  );
}

const SecaoLote = forwardRef(function SecaoLote(
  {
    titulo,
    mostrarTitulo,
    vazio,
    orders,
    getFranchiseName,
    onVerItens,
    sugerirFrete,
    rascunhos,
    statusFrete,
    onRascunho,
    onSalvarFrete,
    freteDoLote,
    acaoPrincipal,
    acoesSecundarias = [],
    acaoDaLinha,
    ocupado,
    maisAntigoPorUnidade,
    ultimoFretePorUnidade,
    mensalidadeAtrasadaSet,
    getContato,
    comecaMarcado,
    excecoes,
    onExcecoesChange,
    barraFixa,
  },
  ref
) {
  const estaMarcado = (o) => comecaMarcado !== excecoes.has(o.id);
  const selecionados = useMemo(() => orders.filter((o) => comecaMarcado !== excecoes.has(o.id)), [orders, excecoes, comecaMarcado]);
  const resumo = useMemo(() => resumoLote(selecionados, freteDoLote), [selecionados, freteDoLote]);
  const todos = orders.length > 0 && selecionados.length === orders.length;
  const nenhum = selecionados.length === 0;

  const alternar = (id) =>
    onExcecoesChange((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  // Só mexe nos pedidos que estão na tela (com busca, os outros guardam a marca que tinham).
  const alternarTodos = () =>
    onExcecoesChange((prev) => {
      const next = new Set(prev);
      const marcar = !todos;
      orders.forEach((o) => { if (marcar === comecaMarcado) next.delete(o.id); else next.add(o.id); });
      return next;
    });

  // A unidade escreveu que busca na fábrica e o pedido está com frete: um toque tira o frete de todos.
  const retiradasComFrete = sugerirFrete ? orders.filter((o) => ehRetirada(o) && freteDoLote(o) > 0) : [];
  const tirarFretes = () => retiradasComFrete.forEach((o) => { onRascunho(o.id, "0"); onSalvarFrete(o, "0"); });

  return (
    <section ref={ref} aria-label={titulo} className="space-y-3">
      {mostrarTitulo && <SectionTitle titulo={titulo} ajuda={pedidosLabel(orders.length)} />}

      {orders.length === 0 ? (
        <NadaPendente texto={vazio} />
      ) : (
        <>
          {retiradasComFrete.length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-warn/40 bg-warn-soft p-4 csm:flex-row csm:items-center csm:justify-between">
              <p className="min-w-0 text-sm text-ink">
                <span className="font-semibold">
                  {retiradasComFrete.length === 1 ? "1 pedido é retirada na fábrica" : `${retiradasComFrete.length} pedidos são retirada na fábrica`} e {retiradasComFrete.length === 1 ? "está" : "estão"} com frete:
                </span>{" "}
                {retiradasComFrete.map((o) => getFranchiseName(o.franchise_id)).join(", ")}.
              </p>
              <button type="button" onClick={tirarFretes} disabled={ocupado} className={`${BTN_SECUNDARIO} min-h-11 shrink-0`}>
                {retiradasComFrete.length === 1 ? "Tirar o frete" : `Tirar o frete dos ${retiradasComFrete.length}`}
              </button>
            </div>
          )}

          <div className={LISTA}>
            <div className="flex min-h-12 items-center justify-between gap-3 border-b border-surface-line bg-surface-2 px-4 py-1 csm:px-5">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink-2">
                <input
                  type="checkbox"
                  checked={todos}
                  ref={(el) => { if (el) el.indeterminate = !todos && !nenhum; }}
                  onChange={alternarTodos}
                  className={CAIXA}
                />
                {nenhum ? "Marcar todos" : todos ? "Todos marcados" : `${selecionados.length} de ${orders.length} marcados`}
              </label>
              {sugerirFrete && <span className="text-right text-xs text-ink-3">Frete tracejado é sugestão</span>}
            </div>

            <ul className="divide-y divide-surface-line">
              {orders.map((order) => {
                const marcado = estaMarcado(order);
                const atrasado = isAtrasado(order);
                const nome = getFranchiseName(order.franchise_id);
                const [espera, dataPedido] = linhaEsperaLabel(order).split(" · ");
                const acrescimo = sugerirFrete && ehAcrescimo(order, maisAntigoPorUnidade);
                const pedidoBase = acrescimo ? maisAntigoPorUnidade.get(order.franchise_id) : null;
                const dataPedidoBase = pedidoBase?.ordered_at ? new Date(pedidoBase.ordered_at).toLocaleDateString("pt-BR") : null;
                const mensalidadeAtrasada = mensalidadeAtrasadaSet?.has(order.franchise_id);
                const entregaPrevista = order.estimated_delivery ? new Date(`${order.estimated_delivery}T00:00:00`).toLocaleDateString("pt-BR") : null;
                const contato = getContato?.(order.franchise_id) || {};
                const linkChamar = contato.phone
                  ? getWhatsAppLink(contato.phone, mensagemChamarPedido(order, { ownerName: contato.ownerName, atrasado, acrescimo }))
                  : null;
                return (
                  <li
                    key={order.id}
                    data-pedido-linha={order.id}
                    className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 px-4 py-3 csm:px-5 cmd:grid-cols-[auto_minmax(0,1fr)_auto_auto] cmd:items-center cmd:gap-x-5 ${
                      atrasado ? "border-l-4 border-l-err bg-err-soft" : ""
                    } ${comecaMarcado && !marcado ? "opacity-60" : ""}`}
                  >
                    <label className={`${TOQUE_CAIXA} self-start cmd:self-center`}>
                      <input type="checkbox" checked={marcado} onChange={() => alternar(order.id)} className={CAIXA} aria-label={`Marcar pedido de ${nome}`} />
                    </label>

                    {/* O bloco inteiro abre os itens: é onde o dono já tocava sem resposta. */}
                    <button
                      type="button"
                      onClick={() => onVerItens(order)}
                      aria-label={`Ver itens do pedido de ${nome}`}
                      className="group flex min-h-11 min-w-0 items-start justify-between gap-3 rounded-lg text-left"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-0.5 font-semibold text-ink group-hover:underline">
                          {nome}
                          <MaterialIcon icon="chevron_right" size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
                        </span>
                        <span className={`block text-sm ${atrasado ? "font-semibold text-err" : "text-ink-3"}`}>{espera}{dataPedido && <span className={order.status === "confirmado" ? "hidden csm:inline" : ""}> · {dataPedido}</span>}</span>
                        {(mensalidadeAtrasada || entregaPrevista || order.delivery_notice_status) && (
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            {mensalidadeAtrasada && <span className={`${ETIQUETA} bg-err-soft text-err`}>mensalidade atrasada</span>}
                            {entregaPrevista && <span className="text-xs text-ink-3">prevista {entregaPrevista}</span>}
                            <AvisoEntregaTag order={order} />
                          </span>
                        )}
                        {order.notes && (
                          <span className="mt-0.5 flex items-start gap-1 text-sm text-ink-2">
                            <MaterialIcon icon="sticky_note_2" size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
                            <span className="line-clamp-2 break-words">{order.notes}</span>
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums">
                        <span className="block font-semibold text-ink">{formatBRL(order.total_amount)}</span>
                        <span className="block text-ink-3">{semPeso(order) ? "sem peso" : formatKg(order.total_weight_kg)}</span>
                      </span>
                    </button>

                    <div className="col-start-2 flex items-start justify-between gap-2 cmd:contents">
                      <div className={`min-w-0 ${sugerirFrete ? "cmd:w-56" : "cmd:w-28"}`}>
                        <CampoFrete
                          order={order}
                          rascunho={rascunhos[order.id]}
                          sugerir={sugerirFrete}
                          status={statusFrete[order.id]}
                          onRascunho={onRascunho}
                          onSalvar={onSalvarFrete}
                          nomeUnidade={nome}
                          acrescimo={acrescimo}
                          dataPedidoBase={dataPedidoBase}
                          ultimoFrete={ultimoFretePorUnidade?.get(order.franchise_id)}
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-1 cmd:justify-end">
                        {linkChamar && (
                          <a
                            href={safeHref(linkChamar)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Chamar ${nome} no WhatsApp`}
                            title="Chamar no WhatsApp"
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-brand-dark hover:bg-brand-soft"
                          >
                            <MaterialIcon icon="chat" size={20} aria-hidden="true" />
                          </a>
                        )}
                        {acaoDaLinha && (
                          <button
                            type="button"
                            onClick={() => acaoDaLinha.onClick(order)}
                            disabled={ocupado}
                            aria-label={`${acaoDaLinha.label}: ${nome}`}
                            className={`${BTN_SECUNDARIO} min-h-11 text-ok-ink`}
                          >
                            <MaterialIcon icon="check" size={18} aria-hidden="true" />
                            {acaoDaLinha.label}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {!nenhum && (
            <div
              data-cola={barraFixa ? "" : undefined}
              className={
                barraFixa
                  ? "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-surface-line bg-white shadow-lg md:bottom-0 md:left-64"
                  : "rounded-2xl border border-surface-line bg-white"
              }
            >
              <div className={`flex flex-col gap-2 px-4 py-3 cmd:flex-row cmd:items-center cmd:justify-between cmd:gap-4 ${barraFixa ? "mx-auto max-w-6xl csm:px-6 clg:px-8" : "csm:px-5"}`}>
                <Resumo r={resumo} />
                <div className="flex gap-2 cmd:shrink-0">
                  {acoesSecundarias.map((a) => (
                    <button key={a.label} type="button" onClick={() => a.onClick(selecionados)} disabled={ocupado} className={`${BTN_SECUNDARIO} min-h-11 shrink-0 whitespace-nowrap px-3 csm:px-4`}>
                      <MaterialIcon icon={a.icon} size={18} className="hidden csm:inline-block" aria-hidden="true" />
                      {a.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => acaoPrincipal.onClick(selecionados)}
                    disabled={ocupado}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-bold text-white disabled:opacity-50 csm:px-5 cmd:flex-none ${acaoPrincipal.cor}`}
                  >
                    <MaterialIcon icon={ocupado ? "progress_activity" : acaoPrincipal.icon} size={18} className={ocupado ? "animate-spin" : ""} aria-hidden="true" />
                    {acaoPrincipal.label(selecionados.length)}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
});

export default SecaoLote;
