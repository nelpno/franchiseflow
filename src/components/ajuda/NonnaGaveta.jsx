import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import MaterialIcon from "@/components/ui/MaterialIcon";
import AssistenteAjuda from "@/components/ajuda/AssistenteAjuda";
import { acharGuia } from "@/lib/guiasAjuda";
import { MENSAGEM_AJUDA, linkWhatsAppMaxi } from "@/lib/contatoMaxi";
import { registrarEvento } from "@/lib/telemetria";

// O "?" do cabeçalho (16/12/2026): antes só aparecia em tela com guia e levava direto ao guia. Agora aparece em
// todas as telas e abre a Nonna numa gaveta, com "Abrir o guia desta tela" no topo quando a tela tem guia
// (juntar em vez de pôr mais um ícone: no celular o cabeçalho já está no limite dos 390 px).
export default function NonnaGaveta({ role, tela, guiaDaTela }) {
  const [aberto, setAberto] = useState(false);
  const navigate = useNavigate();
  const guia = acharGuia(guiaDaTela, role);
  const linkMaxi = linkWhatsAppMaxi(MENSAGEM_AJUDA);
  const abrirGuia = (slug) => {
    setAberto(false);
    navigate(`/Tutoriais?abrir=${encodeURIComponent(slug)}`);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setAberto(true); try { registrarEvento("nonna_aberta"); } catch { /* telemetria não derruba */ } }}
        aria-label="Ajuda: pergunte à Nonna"
        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-white/50"
      >
        <MaterialIcon icon="help_outline" size={20} />
      </button>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b border-surface-line px-4 py-4 pr-12 text-left">
            <SheetTitle className="font-plus-jakarta text-lg font-bold text-ink">Pergunte à Nonna</SheetTitle>
            <SheetDescription className="text-sm text-ink-2">
              A assistente da Maxi: dúvidas do app e da rede, e os números da sua unidade.
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
            {guia && (
              <button type="button" onClick={() => abrirGuia(guia.slug)}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-brand/30 bg-white px-3 py-2 text-left text-sm font-semibold text-brand">
                <MaterialIcon icon="menu_book" size={18} />
                <span className="min-w-0 flex-1">Guia desta tela: {guia.titulo}</span>
              </button>
            )}
            <AssistenteAjuda role={role} onAbrir={abrirGuia} variante="gaveta" tela={tela} />
            <div className="flex flex-wrap items-center justify-center gap-x-4">
              {linkMaxi && (
                <a href={linkMaxi} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-brand"
                  onClick={() => { try { registrarEvento("nonna_falar_maxi"); } catch { /* sem telemetria */ } }}>
                  <MaterialIcon icon="chat" size={18} /> Falar com a Maxi
                </a>
              )}
              <Link to="/Tutoriais" onClick={() => setAberto(false)} className="min-h-11 py-2 text-sm font-semibold text-brand">
                Ver todos os guias
              </Link>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
