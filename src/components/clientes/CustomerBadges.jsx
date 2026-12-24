import { tomDaRecencia } from "@/lib/customerActions";

const TOM_BOLINHA = { ok: "bg-ok", warn: "bg-warn", err: "bg-err" };

// Só a bolinha, no meio do texto (lista de clientes): verde até 30 dias, amarela até 60, vermelha depois.
export function BolinhaRecencia({ dias }) {
  if (dias == null) return null;
  return <span aria-hidden="true" className={`mr-0.5 inline-block h-2 w-2 rounded-full align-[0.05em] ${TOM_BOLINHA[tomDaRecencia(dias)]}`} />;
}
