import { useMemo } from "react";
import { CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import { FILTROS_CLIENTES } from "@/lib/customerActions";

export default function ContactFilterChips({ contacts, activeFilter, onChange }) {
  const counts = useMemo(
    () => Object.fromEntries(FILTROS_CLIENTES.map((f) => [f.key, contacts.filter(f.aceita).length])),
    [contacts]
  );

  return (
    // -mx-4/px-4: a fileira encosta na borda da tela no celular, para se ver que ela continua
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrar clientes">
      {FILTROS_CLIENTES.map((filtro) => {
        const ativo = activeFilter === filtro.key;
        return (
          <button
            key={filtro.key}
            type="button"
            aria-pressed={ativo}
            onClick={() => onChange(filtro.key)}
            className={`${CHIP} gap-1.5 transition-colors ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`}
          >
            {filtro.label}
            <span className={`font-mono-numbers text-xs ${ativo ? "text-white" : "text-ink-3"}`}>{counts[filtro.key].toLocaleString("pt-BR")}</span>
          </button>
        );
      })}
    </div>
  );
}
