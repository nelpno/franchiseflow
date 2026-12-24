// Texto que copia ao toque: telefone, endereço, observação. É o que se passa ao motoboy, ao Uber ou ao cliente.
// 23/12/2026: em 14 dias, ~20 pessoas tocaram no telefone e no endereço da venda aberta e nada acontecia.
//   <LinhaCopiar campo="Telefone" texto={formatPhone(tel)} evento="venda_copiou" className="font-mono-numbers text-ink" />
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { copiarTexto } from "@/lib/copiarTexto";
import { registrarEvento } from "@/lib/telemetria";

const FEMININO = new Set(["Observação"]);

export default function LinhaCopiar({ campo, texto, copiar = texto, evento, className = "" }) {
  const aoTocar = async (e) => {
    e.stopPropagation();
    if (await copiarTexto(copiar)) {
      toast.success(`${campo} ${FEMININO.has(campo) ? "copiada" : "copiado"}`);
      if (evento) registrarEvento(evento, { detalhe: campo });
    } else {
      toast.error("Não consegui copiar aqui.");
    }
  };
  return (
    <button
      type="button"
      onClick={aoTocar}
      aria-label={`Copiar ${campo.toLowerCase()}: ${texto}`}
      className={`flex min-h-10 w-full items-center gap-3 rounded-lg text-left text-sm transition-colors active:bg-surface-line/60 md:w-fit md:max-w-full md:hover:underline ${className}`}
    >
      <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{texto}</span>
      <MaterialIcon icon="content_copy" size={16} className="shrink-0 opacity-60" aria-hidden="true" />
    </button>
  );
}
