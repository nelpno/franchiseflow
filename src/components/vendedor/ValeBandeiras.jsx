import MaterialIcon from "@/components/ui/MaterialIcon";
import { CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import { AvisoCampo } from "@/components/vendedor/campos";
import { VALE_BANDEIRAS } from "@/lib/franchiseUtils";
import { alternarBandeira } from "@/lib/vales";

/**
 * Bandeiras de vale aceitas (26/11/2026). Aparece quando a tabela tem vale-refeição ou vale-alimentação marcado.
 * Regra e o NULL de "não revisado": src/lib/vales.js. O robô diz ao cliente só as bandeiras marcadas.
 */
export default function ValeBandeiras({ value, onChange, vr, va }) {
  const marcadas = Array.isArray(value) ? value : [];
  const naoRevisado = !Array.isArray(value) && vr && !va;
  const quais = [vr && "vale-refeição", va && "vale-alimentação"].filter(Boolean).join(" e ");
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">
        Valem para o {quais}. O robô só fala as bandeiras marcadas; sem nenhuma, ele não promete e avisa você.
      </p>
      {naoRevisado && (
        <AvisoCampo>
          <p>
            O vale-alimentação agora é separado do vale-refeição. Se você aceita, marque na tabela acima. Enquanto você não
            conferir, o robô não diz sim nem não: ele avisa você.
          </p>
          <button type="button" onClick={() => onChange([])} className="mt-1 inline-flex min-h-10 items-center font-semibold underline underline-offset-2">
            Conferi: aceito só vale-refeição
          </button>
        </AvisoCampo>
      )}
      <div className="flex flex-wrap gap-2">
        {VALE_BANDEIRAS.map((b) => {
          const on = marcadas.includes(b);
          return (
            <button key={b} type="button" role="checkbox" aria-checked={on} onClick={() => onChange(alternarBandeira(value, b))}
              className={`${CHIP} touch-manipulation gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${on ? CHIP_ATIVO : CHIP_INATIVO}`}>
              {on && <MaterialIcon icon="check" size={16} className="-ml-1" aria-hidden="true" />}
              {b}
            </button>
          );
        })}
      </div>
    </div>
  );
}
