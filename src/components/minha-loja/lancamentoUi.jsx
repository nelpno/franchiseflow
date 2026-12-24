// Peças dos lançamentos feitos em sequência (gasto e compra para revender): 24/12/2026.
import MaterialIcon from "@/components/ui/MaterialIcon";
import { formatBRL } from "@/lib/formatters";

// Campo de formulário: rótulo em cima, 44 px de altura (a letra de 16 px no celular vem do index.css).
export const CAMPO = "h-11 rounded-xl border-surface-line bg-white shadow-none md:h-11";
export const ROTULO_CAMPO = "flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-ink-2";
// Botões grudados no pé da janela (padding p-4 sm:p-6): em tela baixa o Salvar ficava fora da vista. O bottom
// negativo compensa o padding: o grudado para na borda de dentro dele, não na da janela.
export const RODAPE_FORM = "sticky -bottom-4 z-10 -mx-4 !-mb-4 flex gap-2 border-t border-surface-line bg-background px-4 pb-4 pt-3 sm:-bottom-6 sm:-mx-6 sm:!-mb-6 sm:px-6 sm:pb-5";

// Dois campos lado a lado; a data fica do lado direito e precisa de um pouco mais de largura.
export const PAR_DE_CAMPOS = "grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3";
export const JANELA_FORM = "w-[calc(100vw-1rem)] p-4 focus-visible:!outline-none sm:w-full sm:max-w-md sm:p-6";

// Tocou num campo de valor já preenchido: seleciona tudo, para digitar por cima.
export const selecionaTudo = (e) => e.target.select();

export const temMouse = () => { try { return window.matchMedia("(pointer: fine)").matches; } catch { return false; } };

// Ao abrir a janela: no computador o cursor já vai para o 1º campo (quem monta o formulário cuida disso); no
// celular o foco fica na própria janela, sem abrir o teclado nem acender um botão qualquer.
export const focoAoAbrir = (e) => { e.preventDefault(); e.currentTarget?.focus?.({ preventScroll: true }); };

/** O que já foi salvo nesta janela por "Salvar e lançar outro": [{ nome, quanto }]. */
export function JaLancados({ feitos, plural }) {
  if (!feitos.length) return null;
  const ultimo = feitos[feitos.length - 1];
  return (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-ok-soft px-3 py-2.5 text-sm text-ok-ink">
      <MaterialIcon icon="check_circle" size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        <strong className="font-semibold">{ultimo.nome}, {formatBRL(ultimo.quanto)}</strong> registrado.
        {feitos.length > 1 && ` Já são ${feitos.length} ${plural}, ${formatBRL(feitos.reduce((s, f) => s + f.quanto, 0))}.`}
      </span>
    </p>
  );
}
