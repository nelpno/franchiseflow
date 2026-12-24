const PAPEL = {
  admin: ["Admin", "bg-brand-soft text-brand-dark"],
  // texto sobre dourado usa gold-ink (6,4:1); gold puro reprova contraste
  manager: ["Gerente", "bg-brand-gold-soft text-brand-gold-ink"],
  franchisee: ["Franqueado", "bg-surface-2 text-ink-2"],
};

export default function RoleBadge({ role }) {
  const [rotulo, cor] = PAPEL[role] || [role || "Sem papel", "bg-surface-2 text-ink-3"];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-bold ${cor}`}>{rotulo}</span>;
}
