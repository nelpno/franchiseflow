// Peças de formulário do Meu robô (24/12/2026): campo, chave, escolha única, chip de dia, percentual e aviso.
// Um visual só nas cinco abas: rótulo em cima, 44 px de altura, a linha inteira responde ao toque.
import { useId } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import HelpTip from "@/components/shared/HelpTip";
import { BotaoChave } from "@/components/cardapio/Interruptor";
import { WEEKDAYS } from "@/lib/franchiseUtils";

// A letra de 16 px no celular (sem ela o iPhone dá zoom sozinho) vem do index.css.
const BASE = "w-full min-w-0 rounded-xl border border-surface-line bg-white px-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-surface-2 disabled:text-ink-3";
export const ENTRADA = `h-11 ${BASE}`;
export const AREA = `min-h-24 resize-y py-2.5 leading-relaxed ${BASE}`;
export const INVALIDO = "!border-err ring-1 ring-err";
export const ROTULO = "flex min-h-5 items-center gap-0.5 text-sm font-semibold text-ink-2";
export const DICA = "text-xs leading-relaxed text-ink-3";
export const ACRESCENTAR = "inline-flex min-h-10 items-center gap-1.5 self-start rounded-xl text-sm font-semibold text-brand-dark hover:underline";

/** Rótulo em cima, campo embaixo, dica no pé. `ajuda` = chave de helpTips.js (o "?"). */
export function Campo({ rotulo, obrigatorio, ajuda, dica, className = "", children }) {
  return (
    <label data-obrigatorio={obrigatorio || undefined} className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span className={ROTULO}>
        <span className="min-w-0">{rotulo}{obrigatorio && <span className="text-brand" aria-hidden="true"> *</span>}</span>
        {ajuda && <HelpTip tip={ajuda} />}
      </span>
      {children}
      {dica && <span className={DICA}>{dica}</span>}
    </label>
  );
}

/** Lista de opções do próprio aparelho, com a seta do app. */
export function Seletor({ className = "", invalido = false, children, ...props }) {
  return (
    <span className={`relative block min-w-0 ${className}`}>
      <select aria-invalid={invalido || undefined} className={`${ENTRADA} appearance-none truncate pr-9 ${invalido ? INVALIDO : ""}`} {...props}>{children}</select>
      <MaterialIcon icon="expand_more" size={20} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
    </span>
  );
}

/** Liga/desliga numa linha: título, uma frase e a chave à direita. Tocar em qualquer ponto da linha vale. */
export function Chave({ titulo, texto, ajuda, checked, onChange, disabled, children }) {
  const id = useId();
  const tocarNaLinha = (e) => {
    if (disabled || e.target.closest("button, label, a, input")) return; // o rótulo e a chave já respondem sozinhos
    onChange(!checked);
  };
  return (
    <div className={disabled ? "opacity-60" : ""}>
      <div onClick={tocarNaLinha} className={`flex min-h-11 items-center gap-3 ${disabled ? "" : "cursor-pointer"}`}>
        <div className="min-w-0 flex-1">
          <span className="flex items-center gap-0.5">
            <label htmlFor={id} className="min-w-0 cursor-pointer text-sm font-semibold leading-snug text-ink">{titulo}</label>
            {ajuda && <HelpTip tip={ajuda} />}
          </span>
          {texto && <label htmlFor={id} className="mt-0.5 block cursor-pointer text-xs leading-relaxed text-ink-2">{texto}</label>}
        </div>
        <BotaoChave id={id} checked={!!checked} disabled={disabled} onCheckedChange={onChange} />
      </div>
      {checked && children && <div className="mt-3">{children}</div>}
    </div>
  );
}

/** Escolha única: opcoes = [{ valor, titulo, texto }]. A linha inteira é a opção; seta para cima e para baixo trocam. */
export function Escolha({ rotulo, ajuda, opcoes, valor, onChange }) {
  const nome = useId();
  return (
    <fieldset className="min-w-0">
      {rotulo && (
        <legend className="mb-1.5 flex min-h-5 items-center gap-0.5 text-sm font-semibold text-ink-2">
          <span>{rotulo}</span>
          {ajuda && <HelpTip tip={ajuda} />}
        </legend>
      )}
      <div className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line">
        {opcoes.map((o) => {
          const ligada = o.valor === valor;
          return (
            <label key={String(o.valor)} className={`relative flex min-h-12 cursor-pointer items-start gap-3 px-3 py-3 transition-colors ${ligada ? "bg-brand-soft/60" : "active:bg-surface md:hover:bg-surface"}`}>
              <input type="radio" name={nome} checked={ligada} onChange={() => onChange(o.valor)} className="peer sr-only" />
              <span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 peer-focus-visible:ring-offset-1 ${ligada ? "border-brand" : "border-ink-4"}`}>
                {ligada && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-snug text-ink">{o.titulo}</span>
                {o.texto && <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{o.texto}</span>}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Os sete dias em sete colunas iguais. ocupados = dias que já estão em outro horário (não tocam). */
export function DiasDaSemana({ dias, ocupados = [], onAlternar, rotulo = "Dias", invalido = false }) {
  return (
    <div role="group" aria-label={rotulo} className={`grid grid-cols-7 gap-1 sm:max-w-md sm:gap-1.5 ${invalido ? "rounded-xl ring-2 ring-err ring-offset-2" : ""}`}>
      {WEEKDAYS.map((d) => {
        const ligado = dias.includes(d.value);
        const ocupado = !ligado && ocupados.includes(d.value);
        return (
          <button
            key={d.value}
            type="button"
            aria-pressed={ligado}
            disabled={ocupado}
            onClick={() => onAlternar(d.value)}
            className={`h-10 min-w-0 touch-manipulation rounded-xl border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
              ligado
                ? "border-brand-dark bg-brand-dark font-semibold text-white"
                : ocupado
                  ? "cursor-not-allowed border-transparent bg-surface-2 text-ink-4"
                  : "border-surface-line bg-white font-medium text-ink-2 active:bg-surface md:hover:bg-surface"
            }`}
          >
            {d.label}
          </button>
        );
      })}
    </div>
  );
}

/** Percentual com o % dentro do campo. */
export function Percentual({ rotulo, valor, onChange, placeholder = "0" }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={ROTULO}>{rotulo}</span>
      <span className="relative block">
        <input
          type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder={placeholder}
          value={valor ?? ""} onChange={(e) => onChange(e.target.value)} className={`${ENTRADA} pr-8 tabular-nums`}
        />
        <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-3">%</span>
      </span>
    </label>
  );
}

const TOM = { atencao: "bg-warn-soft text-warn-ink", erro: "bg-err-soft text-err", neutro: "bg-surface-2 text-ink-2" };

export function AvisoCampo({ tom = "atencao", icone = "error_outline", children, className = "" }) {
  return (
    <div className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm leading-relaxed ${TOM[tom]} ${className}`}>
      <MaterialIcon icon={icone} size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
