// Meu robô › Como o robô responde (plano de frete 12/09/2026, Fase 5c; refeita em 24/12/2026): as respostas montadas
// com o cadastro da tela e o que conferir antes de ligar. Cada conversa e cada aviso leva ao bloco em que se conserta.
import { useMemo } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import Conversa from "@/components/vendedor/Conversa";
import { H3_CARTAO, LISTA } from "@/components/shared/adminUi";
import { agoraSaoPaulo, modeloDaSimulacao, montarConferencias, montarSimulacoes, ondeMuda } from "@/lib/simulacoesRobo";
import { modoDoFrete } from "@/lib/freteModelo";

const SINAL = {
  erro: { icone: "error", cor: "text-err" },
  aviso: { icone: "warning", cor: "text-warn-ink" },
  ok: { icone: "check_circle", cor: "text-ok-ink" },
  info: { icone: "info", cor: "text-ink-3" },
};

const DE_ONDE_VEM = {
  estruturado: "Montadas com os seus dados, pela mesma conta de frete que o robô usa.",
  simples: "Montadas com os seus dados. O robô lê o seu cadastro e deve responder assim.",
  modalidade: "Seu frete está em texto livre: aqui aparecem só as respostas de pagamento e retirada.",
};

/** validacao = itens de validarTudo ({ etapa, bloco, msg, barra }). */
export default function ComoRoboResponde({ form, validacao = [], irPara }) {
  const hoje = useMemo(() => agoraSaoPaulo().data, []);
  const conversas = useMemo(() => montarSimulacoes(form, hoje), [form, hoje]);
  const conferir = useMemo(() => montarConferencias(form, {
    erros: validacao.filter((i) => i.barra).map((i) => i.msg),
    avisos: validacao.filter((i) => !i.barra).map((i) => i.msg),
  }), [form, validacao]);
  const temEntrega = form.has_delivery !== false;
  const variosGrupos = temEntrega && (modeloDaSimulacao(form)?.grupos?.length || 0) > 1;
  const destino = (texto) => validacao.find((i) => i.msg === texto) || (texto.startsWith("Sem a imagem do cardápio") ? { etapa: 4, bloco: "cardapio" } : null);

  return (
    <div className="grid grid-cols-1 items-start gap-3 md:gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-3 md:space-y-4 xl:order-2 xl:sticky xl:top-20">
        {conferir.length > 0 && (
          <section className={LISTA}>
            <h3 className={`px-4 pb-2 pt-4 sm:px-5 ${H3_CARTAO}`}>Antes de ligar, confira</h3>
            <ul className="divide-y divide-surface-line">
              {conferir.map((c) => {
                const para = destino(c.texto);
                const linha = (
                  <>
                    <MaterialIcon icon={SINAL[c.tipo].icone} size={20} className={`shrink-0 self-start ${SINAL[c.tipo].cor}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-sm leading-relaxed text-ink">{c.texto}</span>
                    {para && <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />}
                  </>
                );
                const classe = "flex w-full items-center gap-3 px-4 py-3 text-left sm:px-5";
                return (
                  <li key={c.texto}>
                    {para
                      ? <button type="button" onClick={() => irPara(para.etapa, para.bloco)} className={`${classe} touch-manipulation transition-colors active:bg-surface md:hover:bg-surface`}>{linha}</button>
                      : <div className={classe}>{linha}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {variosGrupos && (
          <section className={`${LISTA} px-4 py-4 sm:px-5`}>
            <h3 className={H3_CARTAO}>O frete segue o dia da entrega</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">
              Quem pede na sexta para sábado paga a tabela de sábado. Quem pede na sexta para segunda paga a de segunda.
            </p>
          </section>
        )}
      </div>

      <section className={`${LISTA} xl:order-1`}>
        <div className="px-4 pb-3 pt-4 sm:px-5">
          <h3 className={H3_CARTAO}>O que o cliente pergunta e o robô responde</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{DE_ONDE_VEM[temEntrega ? modoDoFrete(form) : "simples"]} Toque numa conversa para mudar.</p>
        </div>
        <div className="divide-y divide-surface-line border-t border-surface-line bg-surface">
          {conversas.length === 0 && <p className="px-4 py-6 text-sm text-ink-2 sm:px-5">Preencha a entrega ou a retirada para ver as respostas.</p>}
          {conversas.map((it, i) => {
            const onde = ondeMuda(it.rotulo);
            return <Conversa key={`${it.rotulo}-${i}`} item={it} onMudar={() => irPara(onde.etapa, onde.bloco)} />;
          })}
        </div>
      </section>
    </div>
  );
}
