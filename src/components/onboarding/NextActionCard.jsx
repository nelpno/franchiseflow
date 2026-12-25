import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO, LINK_ACAO } from "@/components/shared/adminUi";
import { PASSO_ICONES } from "@/components/onboarding/journeySteps.js";
import { textoCorte, ENTREGA_TEXTO } from "@/lib/cicloPedido";
import { PEDIDO_ATRASADO } from "@/lib/onboardingJourney";

// O que dá para deixar pronto enquanto a entrega não chega. Nada aqui é cobrado nem marcado.
const ENQUANTO_ESPERA = [
  { icone: "ac_unit", texto: "Freezer ligado e a -18 °C" },
  { icone: "sell", texto: "Seus preços", href: "/Gestao?tab=estoque&de=primeiros-passos", rotulo: "Conferir preços" },
];

// Cartão "Agora" da trilha: a ÚNICA tarefa que importa neste momento, com o botão que leva direto a ela.
// `agora` vem de montarJornada() (onboardingJourney.js); null quando os 5 passos estão prontos.
// `agora.espera` = depende da Maxi, não dela: o cartão muda de tom e diz o que adiantar.
export default function NextActionCard({ agora, ganho, onAction, onVerPasso }) {
  if (!agora) return null;

  const icon = agora.espera ? "schedule" : PASSO_ICONES[agora.passoId] || "task_alt";
  const principal = agora.destinos?.[0];

  return (
    <section
      aria-label="O que fazer agora"
      className={`rounded-2xl p-5 flex flex-col gap-4 ${
        agora.espera ? "border border-brand-gold-line bg-brand-gold-soft" : "border-2 border-brand bg-white"
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
            agora.espera ? "bg-white text-brand-gold-ink" : "bg-brand-soft text-brand"
          }`}
        >
          <MaterialIcon icon={icon} size={24} />
        </span>
        <div className="min-w-0">
          <h2 className="font-plus-jakarta text-xl font-extrabold leading-snug text-ink">
            {agora.atrasou ? PEDIDO_ATRASADO.titulo : agora.espera ? "Pedido enviado. Agora é com a Maxi" : agora.titulo}
          </h2>
          <p className="mt-1 text-base leading-relaxed text-ink-2">
            {agora.atrasou
              ? PEDIDO_ATRASADO.texto
              : agora.espera ? `Chega ${ENTREGA_TEXTO} de domingo. O estoque entra sozinho no app.` : agora.resumo}
          </p>
        </div>
      </div>

      {agora.tarefaId === "pedido_enviado" && (
        <p className="flex items-start gap-2 rounded-xl bg-brand-soft px-3.5 py-3 text-base leading-snug text-ink">
          <MaterialIcon icon="schedule" size={20} className="mt-0.5 shrink-0 text-brand" />
          <span>
            Esta semana <strong>{textoCorte()}</strong>. Chega {ENTREGA_TEXTO}, e você paga por Pix quando receber.
          </span>
        </p>
      )}

      {agora.espera && !agora.atrasou && (
        <ul className="divide-y divide-brand-gold-line/60 rounded-xl bg-white px-3.5">
          {ENQUANTO_ESPERA.map((item) => (
            <li key={item.icone} className="flex min-h-[48px] flex-wrap items-center gap-x-3 py-1">
              <MaterialIcon icon={item.icone} size={20} className="shrink-0 text-brand-gold-ink" />
              <span className="min-w-0 flex-1 text-base text-ink">{item.texto}</span>
              {item.href && <Link to={item.href} className={LINK_ACAO}>{item.rotulo}</Link>}
            </li>
          ))}
        </ul>
      )}

      {principal && (
        <button
          type="button"
          onClick={() => onAction?.(principal, agora.passoId)}
          className={`${agora.espera && !agora.atrasou ? BTN_SECUNDARIO : BTN_PRIMARIO} w-full !min-h-[52px] !text-base`}
        >
          {principal.rotulo}
          <MaterialIcon icon="arrow_forward" size={20} />
        </button>
      )}

      {!agora.espera && ganho && <p className="text-center text-sm text-ink-2">{ganho}</p>}

      {onVerPasso && !agora.espera && (
        <button
          type="button"
          onClick={() => onVerPasso(agora.passoId, agora.tarefaId)}
          className="-my-2 min-h-[44px] text-base font-semibold text-brand hover:text-brand-dark"
        >
          Como fazer
        </button>
      )}
    </section>
  );
}
