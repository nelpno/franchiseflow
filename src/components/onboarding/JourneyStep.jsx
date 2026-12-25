import MaterialIcon from "@/components/ui/MaterialIcon";
import { PASSO_ICONES } from "@/components/onboarding/journeySteps.js";

const DESTINO_ABRE = { drive: "abre o Drive", video: "abre o vídeo", pdf: "abre o PDF" };
const APOIO_ICONE = { dica: "lightbulb", material: "folder_open" };

function Sinal({ tarefa, numero }) {
  if (tarefa.tipo !== "auto") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center text-ink-3">
        <MaterialIcon icon={APOIO_ICONE[tarefa.tipo] || "info"} size={20} />
      </span>
    );
  }
  return tarefa.feita ? (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ok text-white">
      <MaterialIcon icon="check" size={16} />
    </span>
  ) : (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-brand text-sm font-bold text-brand">
      {numero}
    </span>
  );
}

function Destino({ destino, onClick }) {
  if (destino.tipo !== "drive" && destino.tipo !== "video" && destino.tipo !== "pdf") {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-soft px-4 text-base font-bold text-brand"
      >
        {destino.rotulo}
        <MaterialIcon icon="arrow_forward" size={18} />
      </button>
    );
  }
  return (
    <a
      href={destino.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${destino.rotulo} (${DESTINO_ABRE[destino.tipo]})`}
      className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-surface-line bg-white px-4 text-base font-semibold text-ink"
    >
      {destino.rotulo}
      <MaterialIcon icon="open_in_new" size={18} />
    </a>
  );
}

// Uma tarefa ou dica: a linha INTEIRA abre o texto (antes só o "Como fazer" de 36 px abria e o toque no título
// não fazia nada). `children` = formulário dentro da linha: ele já se explica, então texto e botão saem.
// O botão da tarefa que falta fica à vista; os da dica aparecem com a linha aberta.
function Linha({ tarefa, numero, aberta, onAlternar, onDestino, readOnly, children }) {
  const falta = tarefa.tipo === "auto" && !tarefa.feita;
  const destinos = tarefa.destinos || [];
  const mostrarDestinos = !readOnly && !children && destinos.length > 0 && (aberta || falta);
  return (
    <li id={`tarefa-${tarefa.id}`} className="scroll-mt-24 py-1">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={aberta}
        className="flex min-h-[48px] w-full items-center gap-3 rounded-lg py-1.5 text-left"
      >
        <Sinal tarefa={tarefa} numero={numero} />
        <span className="min-w-0 flex-1">
          <span className={`block text-base leading-snug ${falta ? "font-bold text-ink" : "text-ink"}`}>{tarefa.titulo}</span>
          {falta && <span className="block text-sm leading-snug text-ink-2">{tarefa.resumo}</span>}
        </span>
        <MaterialIcon icon={aberta ? "expand_less" : "expand_more"} size={22} className="shrink-0 text-ink-3" />
      </button>
      {(aberta || mostrarDestinos || children) && (
        <div className="flex flex-col gap-2.5 pb-2 csm:pl-10">
          {aberta && !children && (
            <p className="whitespace-pre-line rounded-xl bg-surface px-3.5 py-3 text-base leading-relaxed text-ink-2">
              {tarefa.texto}
            </p>
          )}
          {children}
          {mostrarDestinos && (
            <div className="flex flex-wrap gap-2">
              {(aberta ? destinos : destinos.slice(0, 1)).map((destino) => (
                <Destino key={destino.rotulo} destino={destino} onClick={() => onDestino?.(destino)} />
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Um passo da trilha, em acordeão. Dentro: primeiro o que conta para o progresso (com botão no que falta),
 * depois dicas e materiais em linhas curtas. `linhaAberta` / `onAlternarLinha` moram na página, para o
 * "Como fazer" do cartão Agora abrir direto a linha certa.
 */
export default function JourneyStep({
  passo, isOpen, onToggleOpen, linhaAberta, onAlternarLinha, onDestino, readOnly = false, fiscalGate = null,
}) {
  const contam = passo.tarefas.filter((t) => t.tipo === "auto");
  const apoio = passo.tarefas.filter((t) => t.tipo !== "auto");
  const linha = (tarefa, i) => (
    <Linha
      key={tarefa.id}
      tarefa={tarefa}
      numero={i + 1}
      aberta={linhaAberta === tarefa.id}
      onAlternar={() => onAlternarLinha?.(tarefa.id)}
      onDestino={onDestino}
      readOnly={readOnly}
    >
      {tarefa.id === "fiscal" && !tarefa.feita && linhaAberta === "fiscal" ? fiscalGate : null}
    </Linha>
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-surface-line bg-white">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left"
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            passo.pronto ? "bg-ok text-white" : "bg-brand-soft text-brand"
          }`}
        >
          <MaterialIcon icon={passo.pronto ? "check" : PASSO_ICONES[passo.id] || "task_alt"} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-snug text-ink">{passo.numero}. {passo.titulo}</span>
          <span className={`block text-sm ${passo.pronto ? "font-semibold text-ok-ink" : "text-ink-2"}`}>
            {passo.pronto ? "Pronto" : passo.total === 1 ? "1 tarefa" : `${passo.feitas} de ${passo.total} tarefas feitas`}
          </span>
        </span>
        <MaterialIcon icon={isOpen ? "expand_less" : "expand_more"} size={24} className="shrink-0 text-ink-3" />
      </button>

      {isOpen && (
        <div className="border-t border-surface-line px-4 pb-3 pt-1">
          <ul className="divide-y divide-surface-line">{contam.map(linha)}</ul>
          {apoio.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-bold text-ink-2">Dicas e materiais</h3>
              <ul className="divide-y divide-surface-line">{apoio.map(linha)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
