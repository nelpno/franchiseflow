import React from "react";
import { useAuth } from "@/lib/AuthContext";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { nomeDaUnidade } from "@/lib/franchiseUtils";

/**
 * Dropdown selector for users with multiple franchises.
 * Shows franchise name only (no dropdown) if user has a single franchise.
 */
// Encolhe (min-w-0) para o nome comprido não empurrar o resto do cabeçalho no celular.
export default function FranchiseSelector({ franchises }) {
  const { selectedFranchise, setSelectedFranchise } = useAuth();

  if (!franchises || franchises.length === 0) return null;

  // Single franchise — show name only
  if (franchises.length === 1) {
    return (
      <div className="min-w-0 flex h-10 items-center gap-2 px-3 rounded-xl bg-brand/5 text-sm font-medium text-brand">
        <MaterialIcon icon="storefront" size={16} className="shrink-0" />
        <span className="min-w-0 truncate max-w-[160px]">
          {nomeDaUnidade(franchises[0])}
        </span>
      </div>
    );
  }

  // Multiple franchises — dropdown
  const handleChange = (e) => {
    const franchise = franchises.find((f) => f.id === e.target.value);
    if (franchise) {
      setSelectedFranchise(franchise);
    }
  };

  return (
    // O toque vale na caixa inteira (40 px): antes só o texto do nome (20 px) abria a lista.
    <div className="min-w-0 relative">
      <MaterialIcon icon="storefront" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand" />
      <select
        value={selectedFranchise?.id || ""}
        onChange={handleChange}
        aria-label="Selecionar unidade"
        className="min-w-0 h-10 w-full max-w-[220px] cursor-pointer appearance-none truncate rounded-xl border-none bg-brand/5 pl-9 pr-8 text-sm font-medium text-brand outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        style={{ WebkitAppearance: "none" }}
      >
        {franchises.map((f) => (
          <option key={f.id} value={f.id}>
            {nomeDaUnidade(f)}
          </option>
        ))}
      </select>
      <MaterialIcon icon="expand_more" size={16} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-brand" />
    </div>
  );
}
