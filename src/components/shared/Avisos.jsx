// Avisos flutuantes do app (24/12/2026). No celular ficam no alto: embaixo cobriam o menu e o "Nova venda" depois
// de cada ação, e o "Desfazer" tinha 24 px de altura. No computador seguem no canto de baixo, e sobem quando a tela
// tem barra presa embaixo (--avisos-base, em RodapeFixo.jsx).
import { Toaster } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";

const OPCOES = {
  classNames: {
    // saindo, o aviso desce por cima do que está embaixo (no Cardápio digital, o "Salvar promoção") e engolia o clique
    toast: "data-[removed=true]:!pointer-events-none !gap-3 !rounded-xl !border-surface-line !bg-white !px-4 !py-3 !font-[Inter] !text-sm !text-ink !shadow-lg",
    title: "!font-medium !leading-snug",
    description: "!text-ink-2",
    icon: "!m-0 !h-5 !w-5 [&_svg]:!h-5 [&_svg]:!w-5",
    actionButton: "!ml-auto !h-10 !shrink-0 !rounded-lg !bg-brand-soft !px-4 !text-sm !font-semibold !text-brand",
    success: "[&_[data-icon]]:!text-ok-ink",
    error: "[&_[data-icon]]:!text-brand",
    warning: "[&_[data-icon]]:!text-warn-ink",
    info: "[&_[data-icon]]:!text-ink-3",
  },
};

export default function Avisos() {
  const celular = useIsMobile();
  return (
    <Toaster
      position={celular ? "top-center" : "bottom-right"}
      offset={{ bottom: "var(--avisos-base, 1.5rem)", right: 24 }}
      mobileOffset={{ top: "calc(0.75rem + env(safe-area-inset-top))", left: 12, right: 12 }}
      duration={5000}
      toastOptions={OPCOES}
    />
  );
}
