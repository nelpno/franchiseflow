import { Link, useNavigate } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { ENTREGA_TEXTO, textoCorte } from "@/lib/cicloPedido";
import { PEDIDO_ATRASADO, proximoGanho } from "@/lib/onboardingJourney";
import { registrarEvento } from "@/lib/telemetria";

const registrar = () => {
  try {
    registrarEvento("primeiros_passos_continuar");
  } catch {
    // Analytics nunca pode travar a navegação
  }
};

/**
 * Cartão "Primeiros passos" da Início: a tarefa de agora, com o botão que leva direto a ela. O resto do
 * cartão inteiro abre a trilha (/Onboarding). Só desenha: recebe a jornada pronta (montarJornada), e quem
 * decide se ele aparece é o FranchiseeDashboard. Trilha completa = some (a Início já é a do dia a dia).
 */
export default function FirstStepsCard({ jornada }) {
  const navigate = useNavigate();
  const agora = jornada?.agora;
  if (!agora) return null;

  const destino = agora.destinos?.[0];
  const abrirTarefa = () => {
    registrar();
    if (destino?.tipo === "app") navigate(destino.href);
    else if (destino?.tipo === "whatsapp") window.open(destino.href, "_blank", "noopener,noreferrer");
    else navigate("/Onboarding", { state: { abrirTarefa: { passoId: agora.passoId, tarefaId: agora.tarefaId } } });
  };

  const apoio = agora.atrasou
    ? PEDIDO_ATRASADO.texto
    : agora.espera
    ? `Chega ${ENTREGA_TEXTO} de domingo.`
    : agora.tarefaId === "pedido_enviado"
      ? `O pedido desta semana ${textoCorte()}.`
      : proximoGanho(jornada);

  return (
    <section
      aria-label="Primeiros passos"
      className="relative mb-4 flex flex-col gap-4 rounded-3xl bg-brand bg-farinha p-5 text-white csm:flex-row csm:items-end csm:justify-between csm:gap-8"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="text-base font-semibold">Primeiros passos: {agora.passoNumero} de {jornada.total}</p>
        <div aria-hidden="true" className="grid grid-cols-5 gap-1.5">
          {jornada.passos.map((passo) => (
            <span
              key={passo.id}
              className={`h-2 rounded-full ${passo.pronto ? "bg-white" : agora.passoId === passo.id ? "bg-white/60" : "bg-white/25"}`}
            />
          ))}
        </div>
        <div>
          <h2 className="font-plus-jakarta text-xl font-extrabold leading-snug">
            {agora.atrasou ? PEDIDO_ATRASADO.titulo : agora.espera ? "Pedido enviado. Agora é com a Maxi" : agora.titulo}
          </h2>
          <p className="mt-1 text-base leading-snug text-white">{apoio}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col csm:w-64">
        <button
          type="button"
          onClick={abrirTarefa}
          className="relative z-10 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-white px-4 text-base font-bold text-brand"
        >
          {destino?.rotulo || "Continuar"}
          <MaterialIcon icon="arrow_forward" size={20} />
        </button>
        {/* after:inset-0 = o cartão inteiro abre a trilha (o toque no título e no "Passo X" não fazia nada) */}
        <Link
          to="/Onboarding"
          onClick={registrar}
          className="mt-1 -mb-2 flex min-h-[44px] items-center justify-center text-base font-semibold text-white after:absolute after:inset-0 after:rounded-3xl"
        >
          Ver os 5 passos
        </Link>
      </div>
    </section>
  );
}
