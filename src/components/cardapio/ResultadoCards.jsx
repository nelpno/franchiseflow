// Resultado do cardápio num cartão só (ESPEC  4.4; compacto desde 24/12/2026): visitas, pedidos no WhatsApp e vendas na
// mesma linha, os mais escolhidos embaixo. Fonte: RPC cardapio_resultado (medidor_sessoes sem teste, cardapio_eventos,
// conversation_messages, sales em até 72 h do pedido).
import { Skeleton } from "@/components/ui/skeleton";
import ErrorState from "@/components/shared/ErrorState";
import HelpTip from "@/components/shared/HelpTip";
import { CARTAO, CHIP, CHIP_ATIVO, CHIP_INATIVO, H3_CARTAO } from "@/components/shared/adminUi";
import { formatBRLInteger } from "@/lib/formatters";
import { nomeCurtoProduto } from "@/lib/cardapioDigital";

export const PERIODOS = [
  { dias: 7, rotulo: "7 dias" },
  { dias: 30, rotulo: "30 dias" },
];

function Numero({ rotulo, valor, linha }) {
  return (
    <div className="min-w-0 px-2 text-center first:pl-0 last:pr-0">
      <p className="font-plus-jakarta text-2xl font-extrabold tabular-nums leading-tight text-ink">{valor}</p>
      <p className="mt-0.5 text-sm font-semibold leading-snug text-ink-2">{rotulo}</p>
      {linha && <p className="mt-0.5 text-sm leading-snug text-ink-3">{linha}</p>}
    </div>
  );
}

export default function ResultadoCards({ dias, onDias, resultado, carregando, erro, onTentar }) {
  const r = resultado;
  if (erro && !carregando) return <ErrorState cartao texto="Confira a internet e tente de novo." onTentarNovamente={onTentar} />;
  return (
    <section className={`${CARTAO} flex flex-col gap-4`} aria-labelledby="cardapio-resultado">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="cardapio-resultado" className={`${H3_CARTAO} flex items-center`}>
          Resultado
          <HelpTip titulo="De onde vem cada número"
            texto="Visita conta uma vez por aparelho por dia. Pedido é o que chegou no seu WhatsApp pelo link. Venda é a que você lançou até 3 dias depois desse pedido." />
        </h2>
        <div className="flex gap-2" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.dias} type="button" aria-pressed={dias === p.dias} onClick={() => onDias(p.dias)}
              className={`${CHIP} ${dias === p.dias ? CHIP_ATIVO : CHIP_INATIVO}`}>
              {p.rotulo}
            </button>
          ))}
        </div>
      </div>

      {carregando ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-16 rounded-xl motion-reduce:animate-none" />
          <Skeleton className="h-20 rounded-xl motion-reduce:animate-none" />
        </div>
      ) : !r || !r.visitas ? (
        <p className="text-sm leading-relaxed text-ink-2">Ninguém abriu o link {dias === 7 ? "nos últimos 7 dias" : "nos últimos 30 dias"}. Copie e ponha na bio do Instagram.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 divide-x divide-surface-line">
            <Numero rotulo={r.visitas === 1 ? "visita" : "visitas"} valor={r.visitas} linha={r.instagram ? `${r.instagram} do Instagram` : null} />
            <Numero rotulo={r.chegaram === 1 ? "pedido" : "pedidos"} valor={r.chegaram} linha="no WhatsApp" />
            <Numero rotulo={r.vendas === 1 ? "venda" : "vendas"} valor={r.vendas || 0} linha={r.vendas ? formatBRLInteger(r.valor) : null} />
          </div>
          {r.mais_adicionados?.length > 0 && (
            <div className="border-t border-surface-line pt-3">
              <p className="text-sm font-semibold text-ink-3">Mais escolhidos</p>
              <ol className="mt-1 space-y-1 text-sm text-ink">
                {r.mais_adicionados.map((x) => (
                  <li key={x.produto} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0">{nomeCurtoProduto(x.produto)}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-ink-2">{x.n}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {r.compradores_novos > 0 && (
            <p className="text-sm leading-relaxed text-ink-2">
              <strong className="font-semibold text-ink">{r.vendas === 1 ? "A venda" : `${r.compradores_novos} das ${r.vendas} vendas`}</strong>{" "}
              {r.compradores_novos === 1 ? "foi" : "foram"} para quem só perguntava e nunca tinha comprado.
            </p>
          )}
        </>
      )}
    </section>
  );
}
