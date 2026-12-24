import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import MaterialIcon from "@/components/ui/MaterialIcon";

const BOTAO = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white touch-manipulation hover:bg-white/20 disabled:opacity-30";

/**
 * Foto do passo em tela cheia. `fotos` = [{ n, titulo, imagem }] (só os passos com foto); `indice` = a aberta ou
 * null. Fecha no X, no Esc e no toque fora da foto; setas (tela e teclado) andam entre os passos.
 */
export default function GuiaImagemAmpliada({ fotos, indice, totalPassos, onMudar, onFechar }) {
  const foto = indice == null ? null : fotos[indice];
  const anterior = indice > 0 ? () => onMudar(indice - 1) : null;
  const proxima = indice != null && indice < fotos.length - 1 ? () => onMudar(indice + 1) : null;
  const tecla = (e) => {
    if (e.key === "ArrowLeft") anterior?.();
    if (e.key === "ArrowRight") proxima?.();
  };
  const foraDaFoto = (e) => { if (e.target === e.currentTarget) onFechar(); };

  return (
    <Dialog open={!!foto} onOpenChange={(aberto) => !aberto && onFechar()}>
      {foto && (
        <DialogContent
          hideClose
          onKeyDown={tecla}
          // foco no quadro, não no X: sem contorno vermelho ao abrir, e as setas do teclado já funcionam
          tabIndex={-1}
          onOpenAutoFocus={(e) => { e.preventDefault(); e.currentTarget.focus(); }}
          className="flex h-[100dvh] max-h-none w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-ink p-0 sm:max-w-none"
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <p className="pl-1 text-sm font-semibold text-white/80">Passo {foto.n} de {totalPassos}</p>
            <button type="button" onClick={onFechar} aria-label="Fechar a foto" className={BOTAO}>
              <MaterialIcon icon="close" size={22} aria-hidden="true" />
            </button>
          </div>
          {/* overflow-auto + m-auto: a foto muito comprida (boleto) rola em vez de encolher até não dar para ler */}
          <div className="flex min-h-0 flex-1 overflow-auto px-3" onClick={foraDaFoto}>
            <img
              key={foto.imagem}
              src={foto.imagem}
              alt={`Tela do passo ${foto.n}: ${foto.titulo}`}
              onLoad={(e) => {
                const img = e.currentTarget;
                img.dataset.comprida = String(img.naturalHeight / img.naturalWidth > 2.4);
              }}
              className="m-auto max-h-full max-w-full rounded-lg object-contain data-[comprida=true]:max-h-none data-[comprida=true]:w-full data-[comprida=true]:max-w-md"
            />
          </div>
          <div className="flex items-center gap-3 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={anterior || undefined} disabled={!anterior} aria-label="Foto do passo anterior" className={BOTAO}>
              <MaterialIcon icon="chevron_left" size={26} aria-hidden="true" />
            </button>
            <DialogTitle className="min-w-0 flex-1 text-center text-base font-semibold leading-snug text-white">{foto.titulo}</DialogTitle>
            <button type="button" onClick={proxima || undefined} disabled={!proxima} aria-label="Foto do próximo passo" className={BOTAO}>
              <MaterialIcon icon="chevron_right" size={26} aria-hidden="true" />
            </button>
          </div>
          <DialogDescription className="sr-only">Foto ampliada da tela do app.</DialogDescription>
        </DialogContent>
      )}
    </Dialog>
  );
}
