// Bloco "Encomendas para entregar até o próximo pedido" (17/11/2026), dentro do formulário de pedido
// à fábrica (Reposição). Lista as encomendas ainda abertas, soma por produto e, no botão
// "Somar ao pedido", acrescenta as quantidades ao pedido. Quem soma e quem marca "pedida" é o
// PurchaseOrderForm (somarEncomendas / envio); aqui só a escolha. Regras: lib/encomendas.js.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEncomendas } from "@/hooks/useEncomendas";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { formatDateOnly } from "@/lib/dateOnly";
import {
  JANELA_PEDIDO_DIAS, abertasParaPedido, diasAte, rotuloPrazo, somaPorProduto, totalUnidades,
} from "@/lib/encomendas";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { BTN_CONTORNO_MARCA, H3_CARTAO, LISTA, TOM_MAXI } from "@/components/shared/adminUi";
import { nomeProduto } from "@/lib/formatters";
import { format } from "date-fns";

export default function EncomendasNoPedido({ franchiseId, produtosDoPedido, somadas, onSomar, disabled = false }) {
  const { encomendas, isLoading } = useEncomendas(franchiseId);
  const [escolha, setEscolha] = useState({}); // id -> true/false; sem entrada = regra da janela
  const hoje = format(new Date(), "yyyy-MM-dd");

  const abertas = useMemo(() => abertasParaPedido(encomendas), [encomendas]);
  // só conta as que ainda existem como abertas (o rascunho pode trazer id de encomenda já cancelada/entregue)
  const jaSomadas = useMemo(() => {
    const ids = new Set(somadas || []);
    return new Set(abertas.filter((e) => ids.has(e.id)).map((e) => e.id));
  }, [somadas, abertas]);
  const pendentes = abertas.filter((e) => !jaSomadas.has(e.id));
  const marcada = (e) => (e.id in escolha ? escolha[e.id] : (diasAte(e.entregar_em, hoje) ?? 999) <= JANELA_PEDIDO_DIAS);
  const selecionadas = pendentes.filter(marcada);
  const soma = useMemo(() => somaPorProduto(selecionadas), [selecionadas]);

  if (isLoading || abertas.length === 0) return null;

  const idsPedido = new Set((produtosDoPedido || []).map((p) => p.id));
  const fora = soma.filter((r) => !r.inventory_item_id || !idsPedido.has(r.inventory_item_id));
  const avisoSomadas = jaSomadas.size > 0 && (
    <p role="status" className="flex items-start gap-2 rounded-2xl border border-surface-line bg-white px-4 py-3 text-sm text-ink">
      <MaterialIcon icon="check_circle" size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
      <span>
        {jaSomadas.size === 1 ? "1 encomenda já somada" : `${jaSomadas.size} encomendas já somadas`}. Se errou, ajuste a quantidade do produto.
      </span>
    </p>
  );
  if (pendentes.length === 0) return avisoSomadas; // tudo somado: sobra só a confirmação

  return (
    <section aria-labelledby="titulo-enc-pedido" className={`${TOM_MAXI} space-y-3`}>
      <div>
        <h3 id="titulo-enc-pedido" className={H3_CARTAO}>Encomendas para somar a este pedido</h3>
        <p className="mt-0.5 text-sm text-ink-2">Ao enviar, as marcadas passam para “pedida à fábrica”.</p>
      </div>

      {avisoSomadas}
      <ul className={LISTA}>
        {pendentes.map((e) => {
          const dias = diasAte(e.entregar_em, hoje);
          const on = marcada(e);
          return (
            <li key={e.id} className="border-t border-surface-line first:border-t-0">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={disabled}
                  onChange={(ev) => setEscolha((prev) => ({ ...prev, [e.id]: ev.target.checked }))}
                  className="h-5 w-5 shrink-0 accent-brand"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-pretty text-sm font-semibold leading-snug text-ink">{e.cliente_nome}</span>
                  <span className="block text-xs text-ink-2">
                    {formatDateOnly(e.entregar_em, "EEE, dd/MM")} · {rotuloPrazo(dias)} · {totalUnidades(e)} un.
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {soma.length > 0 && (
        <div>
          <details className="group">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-brand-dark [&::-webkit-details-marker]:hidden">
              {soma.length === 1 ? "Ver o produto" : `Ver os ${soma.length} produtos`}
              <MaterialIcon icon="expand_more" size={18} className="transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ul className="space-y-1 pb-1">
              {soma.map((r) => (
                <li key={r.inventory_item_id || r.nome} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-pretty text-ink">{nomeProduto(r.nome)}</span>
                  <span className="shrink-0 font-bold tabular-nums text-ink">{r.qtd}</span>
                </li>
              ))}
            </ul>
          </details>
          {fora.length > 0 && (
            <p className="text-sm text-warn-ink">
              Fora do pedido, porque a fábrica não faz: {fora.map((r) => r.nome).join(", ")}.
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={disabled || selecionadas.length === 0}
        onClick={() => {
          onSomar(selecionadas);
          setEscolha({});
        }}
        className={`${BTN_CONTORNO_MARCA} min-h-11 w-full sm:w-auto`}
      >
        <MaterialIcon icon="add_shopping_cart" size={18} aria-hidden="true" />
        Somar ao pedido
      </button>
    </section>
  );
}

// Aviso no alto da Reposição (antes de abrir o formulário): a unidade vê que há encomenda
// aberta e que ela aparece para somar na hora de montar o pedido. Some quando não há nenhuma.
export function EncomendasAviso({ franchiseId }) {
  const { encomendas, isLoading } = useEncomendas(franchiseId);
  if (isLoading) return null;
  const abertas = abertasParaPedido(encomendas);
  if (abertas.length === 0) return null;
  const unidades = abertas.reduce((s, e) => s + totalUnidades(e), 0);
  return (
    <div className={LISTA}>
      <AvisoLinha
        tom="maxi"
        icone="event_available"
        titulo={abertas.length === 1 ? "1 encomenda para pedir à fábrica" : `${abertas.length} encomendas para pedir à fábrica`}
        detalhe={`${unidades} ${unidades === 1 ? "unidade" : "unidades"}. Ao montar o pedido, aparecem para você somar.`}
        acao="Ver"
        to="/Vendas?aba=encomendas"
      />
    </div>
  );
}
