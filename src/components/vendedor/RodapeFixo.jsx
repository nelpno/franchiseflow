// Barra presa embaixo da tela (Meu robô, 24/12/2026): acima do menu no celular, no fim da tela no computador.
// Enquanto ela existe, os avisos flutuantes do computador sobem (--avisos-base, lido em Avisos.jsx) para não cobrir o Salvar.
import { useEffect } from "react";

export default function RodapeFixo({ rotulo, children }) {
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.style.setProperty("--avisos-base", "5.75rem");
    return () => raiz.style.removeProperty("--avisos-base");
  }, []);
  return (
    <div role="region" aria-label={rotulo} className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-40 border-t border-surface-line bg-white md:bottom-0 md:left-[260px]">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:px-6 md:pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-8">{children}</div>
    </div>
  );
}
