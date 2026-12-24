// "O robô responde assim" ao lado dos campos (24/12/2026, só em tela larga): muda enquanto a pessoa mexe, para ela
// ver o efeito antes de salvar. São as mesmas conversas da aba "Como o robô responde".
import { useDeferredValue, useMemo } from "react";
import Conversa from "@/components/vendedor/Conversa";
import { H3_CARTAO, LINK_ACAO, LISTA } from "@/components/shared/adminUi";
import { agoraSaoPaulo, montarSimulacoes, ondeMuda } from "@/lib/simulacoesRobo";

const QUANTAS = 3;

export default function PreviaRespostas({ form, etapa, irPara }) {
  const calmo = useDeferredValue(form);
  const hoje = useMemo(() => agoraSaoPaulo().data, []);
  const itens = useMemo(
    () => montarSimulacoes(calmo, hoje).filter((it) => ondeMuda(it.rotulo).etapa === etapa).slice(0, QUANTAS),
    [calmo, hoje, etapa]
  );
  if (!itens.length) return null;
  return (
    <aside className={LISTA} aria-label="Como o robô responde com estes dados">
      <div className="px-4 pb-3 pt-4">
        <p className={H3_CARTAO}>O robô responde assim</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-3">Muda enquanto você mexe aqui ao lado.</p>
      </div>
      <div className="divide-y divide-surface-line border-y border-surface-line bg-surface">
        {itens.map((it) => {
          const onde = ondeMuda(it.rotulo);
          return <Conversa key={it.rotulo} item={it} compacta onMudar={() => irPara(onde.etapa, onde.bloco)} />;
        })}
      </div>
      <div className="px-4 py-1.5">
        <button type="button" onClick={() => irPara(5)} className={LINK_ACAO}>Ver todas as respostas</button>
      </div>
    </aside>
  );
}
