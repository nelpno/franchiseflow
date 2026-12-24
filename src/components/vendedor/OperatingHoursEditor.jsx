import MaterialIcon from "@/components/ui/MaterialIcon";
import { ACRESCENTAR, Campo, DiasDaSemana, ENTRADA } from "@/components/vendedor/campos";
import { WEEKDAYS } from "@/lib/franchiseUtils";
import { rotuloDias } from "@/lib/configSave";

/**
 * Horário de retirada por grupo de dias: [{ days: ["seg","ter","qua","qui","sex"], open: "09:00", close: "19:00" }].
 * HORARIO_PADRAO é o que a tela mostra quando não há nada salvo: quem liga a chave grava esse valor junto, para o
 * banco (e o robô) terem o mesmo horário que a pessoa está vendo (24/12/2026).
 */
export const HORARIO_PADRAO = [{ days: ["seg", "ter", "qua", "qui", "sex"], open: "09:00", close: "19:00" }];

export default function OperatingHoursEditor({ value, onChange }) {
  const grupos = Array.isArray(value) && value.length > 0 ? value : HORARIO_PADRAO;
  const usados = grupos.flatMap((g) => g.days || []);
  const livres = WEEKDAYS.map((d) => d.value).filter((d) => !usados.includes(d));
  const mudar = (i, patch) => onChange(grupos.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const alternarDia = (i, dia) => {
    const dias = grupos[i].days || [];
    const novos = dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia];
    if (novos.length === 0 && grupos.length > 1) onChange(grupos.filter((_, j) => j !== i));
    else if (novos.length > 0) mudar(i, { days: novos });
  };

  return (
    <div className="flex flex-col gap-4">
      {grupos.map((g, i) => (
        <div key={i} className={`space-y-3 ${i > 0 ? "border-t border-surface-line pt-4" : ""}`}>
          <div className="flex min-h-6 items-center justify-between gap-3">
            <p className="text-sm font-semibold text-ink">{rotuloDias(g.days)}</p>
            {grupos.length > 1 && (
              <button type="button" onClick={() => onChange(grupos.filter((_, j) => j !== i))}
                className="-my-2 inline-flex min-h-10 items-center text-sm font-semibold text-brand-dark hover:underline">
                Tirar
              </button>
            )}
          </div>
          <DiasDaSemana dias={g.days || []} ocupados={usados} onAlternar={(d) => alternarDia(i, d)} rotulo="Dias de retirada" />
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <Campo rotulo="Abre"><input type="time" value={g.open || ""} onChange={(e) => mudar(i, { open: e.target.value })} className={ENTRADA} /></Campo>
            <Campo rotulo="Fecha"><input type="time" value={g.close || ""} onChange={(e) => mudar(i, { close: e.target.value })} className={ENTRADA} /></Campo>
          </div>
        </div>
      ))}
      {livres.length > 0 && (
        <button type="button" onClick={() => onChange([...grupos, { days: [livres[0]], open: "09:00", close: "13:00" }])} className={ACRESCENTAR}>
          <MaterialIcon icon="add" size={18} aria-hidden="true" />Dias com outro horário
        </button>
      )}
    </div>
  );
}
