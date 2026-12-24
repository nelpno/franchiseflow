// Chave Pix da verba do anúncio (CNPJ da Maxi Massas). A caixa INTEIRA copia.
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { copiarTexto } from "@/lib/copiarTexto";
import { CNPJ_PIX_MAXI } from "@/lib/pagamentos";
import { registrarEvento } from "@/lib/telemetria";

export default function ChavePixVerba() {
  const [copiada, setCopiada] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copiar = async () => {
    if (!(await copiarTexto(CNPJ_PIX_MAXI))) {
      toast.error("Não consegui copiar aqui. Digite o CNPJ no app do banco.");
      return;
    }
    setCopiada(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiada(false), 3000);
    registrarEvento("verba_chave_copiada");
    toast.success("Chave Pix copiada. Cole no app do seu banco.");
  };

  return (
    <button
      type="button"
      onClick={copiar}
      aria-label={`Copiar a chave Pix ${CNPJ_PIX_MAXI}`}
      className="flex min-h-[3.75rem] w-full touch-manipulation items-center gap-3 rounded-xl border border-surface-line bg-surface px-3.5 py-2 text-left transition-colors active:bg-surface-2 md:hover:bg-surface-2"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-ink-2">Chave Pix (CNPJ)</span>
        <span className="block whitespace-nowrap text-base font-bold tabular-nums text-ink">{CNPJ_PIX_MAXI}</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-dark">
        <MaterialIcon icon={copiada ? "check" : "content_copy"} size={18} aria-hidden="true" />
        {copiada ? "Copiada" : "Copiar"}
      </span>
    </button>
  );
}
