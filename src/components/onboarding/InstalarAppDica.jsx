import { useState, useSyncExternalStore } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { conviteGuardado, instalar, ondeEstou, ouvirConvite } from "@/lib/instalarApp";

const PASSOS = {
  iphone: ["Abra o app no Safari e toque em Compartilhar", "Toque em Adicionar à Tela de Início", "Abra pelo ícone e entre com a sua senha"],
  droid: ["Toque nos três pontinhos do navegador", "Toque em Adicionar à tela inicial"],
};

const lerOnde = () =>
  ondeEstou({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
  });

// "Pôr o app na tela do celular": só no celular e só para quem ainda abre pelo navegador. No Android com o
// convite do Chrome à mão, um toque instala; nos outros, a linha abre o passo a passo.
export default function InstalarAppDica({ className = "" }) {
  const [onde] = useState(lerOnde);
  const [aberta, setAberta] = useState(false);
  const convite = useSyncExternalStore(ouvirConvite, conviteGuardado);
  const passos = PASSOS[onde];
  if (!passos) return null;

  return (
    <div className={`rounded-2xl border border-surface-line bg-white px-4 ${className}`}>
      <button
        type="button"
        onClick={() => (convite ? instalar() : setAberta((v) => !v))}
        aria-expanded={convite ? undefined : aberta}
        className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left"
      >
        <MaterialIcon icon="smartphone" size={24} className="shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-snug text-ink">Pôr o app na tela do celular</span>
          <span className="block text-sm text-ink-2">Abre com um toque, como os outros aplicativos.</span>
        </span>
        <MaterialIcon icon={convite ? "arrow_forward" : aberta ? "expand_less" : "expand_more"} size={22} className="shrink-0 text-ink-3" />
      </button>
      {aberta && !convite && (
        <ol className="list-decimal space-y-1 pb-4 pl-14 text-base leading-relaxed text-ink-2">
          {passos.map((p) => <li key={p}>{p}</li>)}
        </ol>
      )}
    </div>
  );
}
