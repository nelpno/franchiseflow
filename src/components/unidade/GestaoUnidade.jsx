// Gestão da unidade: 6 meses lado a lado, o que vale conversar e os produtos (24/12/2026). Lê só
// tabelas pequenas (get_gestao_unidade); o ponto do comprovante lê conversas e chega depois.
import { useMemo, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import FaturamentoDiaSheet from "@/components/shared/FaturamentoDiaSheet";
import { useFaturamentoDia } from "@/entities/faturamentoDia";
import { CARTAO, H2, H3_CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import { useGestaoUnidade } from "@/hooks/useCsMural";
import { formatBRLInteger, formatPct } from "@/lib/formatters";
import { mesesDaGestao, nomeProduto, pontosDaGestao, posicaoFechada } from "@/lib/gestaoUnidade";

const TH = "px-1 csm:px-1.5 pb-2 text-right align-bottom text-xs font-semibold leading-tight text-ink-3 first:pl-0 first:text-left last:pr-0";
const TD = "whitespace-nowrap px-1 csm:px-1.5 py-2.5 text-right align-top text-sm tabular-nums text-ink first:pl-0 first:text-left last:pr-0";

const SUB = "block text-xs font-normal text-ink-3";

const LARGO = "hidden csm:inline";
const ESTREITO = "csm:hidden";

/** R$ 23.568; no celular sem o "R$", que não cabe cinco vezes na linha (a legenda da tabela diz que é em reais). */
const Reais = ({ v }) => <><span className={LARGO}>R$ </span>{formatBRLInteger(v).replace(/^R\$\s*/, "")}</>;

// Cinco colunas que cabem no celular; o detalhe de cada número vai na linha de baixo dele.
function MesAMes({ meses }) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-surface-line">
          <th className={TH}>Mês</th>
          <th className={TH}>Vendeu</th>
          <th className={TH}>Pedido à fábrica</th>
          <th className={TH}>Verba do anúncio</th>
          <th className={TH}>Pessoas <span className={LARGO}>no WhatsApp</span><span className={ESTREITO}>e % que comprou</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-surface-line">
        {meses.map((m) => (
          <tr key={m.mes}>
            <td className={`${TD} font-semibold`}>{m.rotulo}{m.parcial && <span className={SUB}><span className={LARGO}>até </span>hoje</span>}</td>
            <td className={`${TD} font-semibold`}>
              <Reais v={m.faturamento} />
              {m.vendas > 0 && <span className={SUB} title="Vendas do mês e valor médio de cada uma">{m.vendas} <span className={LARGO}>de {formatBRLInteger(m.ticket)}</span><span className={ESTREITO}>{m.vendas === 1 ? "venda" : "vendas"}</span></span>}
              <span className="ml-auto mt-1 block h-1 w-16 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                <span className={`block h-full rounded-full ${m.parcial ? "bg-stone-300" : "bg-stone-400"}`} style={{ width: `${m.barra}%` }} />
              </span>
            </td>
            <td className={TD}>{m.compras ? <Reais v={m.compras} /> : "–"}</td>
            <td className={TD}>
              {m.verba ? <Reais v={m.verba} /> : "–"}
              {m.retorno && <span className={SUB} title={m.retorno.dica}>{m.retorno.texto}</span>}
            </td>
            <td className={TD}>{m.pessoas || "–"}{m.conversao != null && <span className={SUB}>{m.conversao}%<span className={LARGO}> compraram</span></span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Produtos({ titulo, itens }) {
  if (!itens.length) return null;
  return (
    <div className="min-w-0">
      <h4 className="mb-1 text-sm font-semibold text-ink-2">{titulo}</h4>
      <ul className="divide-y divide-surface-line">
        {itens.map((p) => (
          <li key={p.nome} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <span className="min-w-0 text-ink">{p.nome}</span>
            <span className="shrink-0 tabular-nums text-ink-2">{p.valor}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function GestaoUnidade({ evo, nome, sinais = null, pedidoAberto = null }) {
  const porDia = useFaturamentoDia(evo);
  const [diaAberto, setDiaAberto] = useState(false);
  const { data: rel, isLoading, isError, refetch } = useGestaoUnidade(evo);
  const meses = useMemo(() => mesesDaGestao(rel), [rel]);
  const pontos = useMemo(() => pontosDaGestao(rel, { sinais, pedidoAberto }), [rel, sinais, pedidoAberto]);
  const posicao = useMemo(() => posicaoFechada(rel), [rel]);
  // O que a Ficha antiga guardava no "Raio-x" fechado: margem e variedade, em uma linha.
  const resumoCompra = [
    sinais?.gross_margin_pct_30d != null && `Margem dos produtos em 30 dias: ${formatPct(sinais.gross_margin_pct_30d)}.`,
    sinais?.mix_distinct_30d > 0 && `Comprou ${sinais.mix_distinct_30d} produtos diferentes${sinais.mix_distinct_prev > 0 ? ` (antes ${sinais.mix_distinct_prev})` : ""}.`,
  ].filter(Boolean).join(" ");
  const maisVendidos = (rel?.produtos?.mais_vendidos_30d || []).slice(0, 5).map((p) => ({ nome: nomeProduto(p.produto), valor: `${p.unidades_30d} (antes ${p.unidades_30d_anteriores})` }));
  const cairam = (rel?.produtos?.que_cairam || []).slice(0, 5).map((p) => ({ nome: nomeProduto(p.produto), valor: `${p.unidades_30d} (antes ${p.unidades_30d_anteriores})` }));

  return (
    <section aria-label="Gestão da unidade" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className={H2}>Gestão da unidade</h2>
        {posicao && <p className="text-sm text-ink-2" title={posicao.detalhe}><strong className="text-ink">{posicao.texto}</strong> em venda. {posicao.detalhe}</p>}
      </div>
      {isLoading ? (
        <Skeleton className="h-80 rounded-2xl motion-reduce:animate-none" />
      ) : isError || !rel ? (
        <div className={`${CARTAO} flex flex-wrap items-center justify-between gap-2`}>
          <p className="text-sm text-ink-2">Não deu para montar o relatório agora.</p>
          <button type="button" onClick={() => refetch()} className={LINK_ACAO}>Tentar de novo</button>
        </div>
      ) : (
        <>
          {pontos.length > 0 && (
            <div className={CARTAO}>
              <h3 className={`${H3_CARTAO} mb-1`}>Pontos para a conversa</h3>
              <ul className="divide-y divide-surface-line">
                {pontos.map((p) => (
                  <li key={p.chave} className="flex gap-2.5 py-2.5">
                    <MaterialIcon icon={p.bom ? "trending_up" : "arrow_forward"} size={18} aria-hidden="true" className={`mt-0.5 shrink-0 ${p.bom ? "text-ok-ink" : "text-brand"}`} />
                    <p className="min-w-0 text-sm text-ink-2"><strong className="block text-ink">{p.titulo}</strong>{p.texto}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={CARTAO}>
            <div className="flex items-center justify-between gap-2">
              <h3 className={H3_CARTAO}>Mês a mês</h3>
              {porDia.data && <button type="button" onClick={() => setDiaAberto(true)} className={LINK_ACAO}>Ver por dia</button>}
            </div>
            <MesAMes meses={meses} />
            <p className={`${ESTREITO} text-xs text-ink-3`}>Valores em reais.</p>
            {resumoCompra && <p className="mt-2 border-t border-surface-line pt-2.5 text-sm text-ink-2">{resumoCompra}</p>}
            {porDia.data && <FaturamentoDiaSheet open={diaAberto} onOpenChange={setDiaAberto} dados={porDia.data} titulo={nome} />}
          </div>
          {(maisVendidos.length > 0 || cairam.length > 0) && (
            <div className={`${CARTAO} grid grid-cols-1 gap-x-6 gap-y-4 ${maisVendidos.length && cairam.length ? "csm:grid-cols-2" : ""}`}>
              <Produtos titulo="Mais vendidos em 30 dias" itens={maisVendidos} />
              <Produtos titulo="Venderam menos que no mês anterior" itens={cairam} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
