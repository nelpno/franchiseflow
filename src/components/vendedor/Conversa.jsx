// Uma pergunta de cliente e a resposta do robô, montadas com o cadastro da tela (24/12/2026). Tocar em qualquer
// ponto leva ao bloco que decide a resposta (os balões recebiam toque de quem queria mudar o texto).
import MaterialIcon from "@/components/ui/MaterialIcon";

const BALAO = "w-fit max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed text-ink";

/** compacta = a prévia ao lado dos campos: sem rótulo nem etiqueta. */
export default function Conversa({ item, compacta = false, onMudar }) {
  return (
    <button
      type="button"
      onClick={onMudar}
      className={`group block w-full touch-manipulation text-left transition-colors active:bg-surface-2 md:hover:bg-surface-2 ${compacta ? "px-3 py-3" : "px-4 py-4 sm:px-5"}`}
    >
      {!compacta && (
        <span className="mb-2 flex items-center gap-3">
          <span className="min-w-0 flex-1 text-xs font-semibold leading-snug text-ink-2">{item.rotulo}</span>
          <span className="flex shrink-0 items-center text-sm font-semibold text-brand-dark">
            Mudar<MaterialIcon icon="chevron_right" size={18} aria-hidden="true" />
          </span>
        </span>
      )}
      <span className="flex flex-col gap-1.5">
        <span className={`${BALAO} rounded-bl-md border border-surface-line bg-white`}>{item.pergunta}</span>
        <span className={`${BALAO} self-end rounded-br-md bg-ok-soft ring-1 ring-inset ring-ok/20`}>{item.resposta}</span>
      </span>
      {!compacta && item.tag && <span className="mt-2 block text-right text-xs leading-snug text-ink-3">{item.tag}</span>}
    </button>
  );
}
