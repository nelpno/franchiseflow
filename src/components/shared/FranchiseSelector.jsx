import React from "react";
import { Link } from "react-router-dom";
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

  // Uma unidade só: não há o que escolher, então é nome e não botão (dez/2026: 74 toques sem resposta em 14 dias, a caixa
  // colorida parecia abrir uma lista). Quem tocar mesmo assim volta à Início; na própria Início, ao topo.
  if (franchises.length === 1) {
    return (
      <Link
        to="/Dashboard"
        aria-label={`${nomeDaUnidade(franchises[0])}: ir para a Início`}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="min-w-0 flex h-11 items-center gap-2 rounded-xl text-sm font-medium text-ink md:h-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <MaterialIcon icon="storefront" size={16} className="shrink-0 text-ink-2" />
        <span className="min-w-0 truncate max-w-[160px]">
          {nomeDaUnidade(franchises[0])}
        </span>
      </Link>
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
        className="min-w-0 h-11 w-full max-w-[220px] md:h-10 cursor-pointer appearance-none truncate rounded-xl border-none bg-brand/5 pl-9 pr-8 text-sm font-medium text-brand outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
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
