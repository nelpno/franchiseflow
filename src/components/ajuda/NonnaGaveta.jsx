import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import MaterialIcon from "@/components/ui/MaterialIcon";
import AssistenteAjuda, { MarcaNonna } from "@/components/ajuda/AssistenteAjuda";
import { acharGuia } from "@/lib/guiasAjuda";
import { MENSAGEM_AJUDA, linkWhatsAppMaxi } from "@/lib/contatoMaxi";
import { registrarEvento } from "@/lib/telemetria";

// No celular o teclado cobre o rodapé da gaveta (a página não encolhe): com ele aberto, a gaveta fica do tamanho da
// área que sobrou.
function useAreaVisivel(ativo) {
  const [area, setArea] = useState(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!ativo || !vv) return undefined;
    const medir = () => setArea(vv.scale < 1.05 && window.innerHeight - vv.height > 120 ? { height: vv.height, top: vv.offsetTop } : null);
    medir();
    // por propriedade: o nome do evento entre aspas reprova o verificador de ícones
    vv.onresize = medir;
    vv.onscroll = medir;
    return () => { vv.onresize = null; vv.onscroll = null; setArea(null); };
  }, [ativo]);
  return area;
}

// O "?" do cabeçalho (16/12/2026): antes só aparecia em tela com guia e levava direto ao guia. Agora aparece em
// todas as telas e abre a Nonna numa gaveta, com "Abrir o guia desta tela" no topo quando a tela tem guia
// (juntar em vez de pôr mais um ícone: no celular o cabeçalho já está no limite dos 390 px).
export default function NonnaGaveta({ role, tela, guiaDaTela, semBotao = false }) {
  const [aberto, setAberto] = useState(false);
  const [pedido, setPedido] = useState(null); // pergunta que veio de fora (evento `nonna:abrir`)
  const area = useAreaVisivel(aberto);
  const navigate = useNavigate();
  const guia = acharGuia(guiaDaTela, role);
  const linkMaxi = linkWhatsAppMaxi(MENSAGEM_AJUDA);
  const abrirGuia = (slug) => {
    setAberto(false);
    navigate(`/Tutoriais?abrir=${encodeURIComponent(slug)}`);
  };

  const abrir = () => { setAberto(true); try { registrarEvento("nonna_aberta", { detalhe: tela }); } catch { /* telemetria não derruba */ } };
  // `window.dispatchEvent(new CustomEvent("nonna:abrir", { detail: { pergunta } }))`: abre aqui e já pergunta. Na tela
  // que tem o cartão da Nonna quem responde é o cartão; com duas gavetas montadas, só a primeira.
  useEffect(() => {
    const ouvir = (e) => {
      if (e.nonnaAtendido || document.querySelector("[data-nonna-cartao]")) return;
      e.nonnaAtendido = true;
      const texto = String(e.detail?.pergunta || "").trim();
      setPedido(texto ? { texto } : null);
      abrir();
    };
    window.addEventListener("nonna:abrir", ouvir);
    return () => window.removeEventListener("nonna:abrir", ouvir);
  }, [tela]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* 16/12/2026: era só um "?" cinza e ninguém sabia que era a Nonna (o Nelson não achou, testando como franqueada).
          Agora mostra a marca e o nome; cabe no cabeçalho do celular (~84 px) porque o título encolhe (truncate). */}
      {!semBotao && (
        <button
          type="button"
          onClick={abrir}
          aria-label="Pergunte à Nonna, a assistente da Maxi"
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-brand/15 bg-white pl-1.5 pr-3 text-sm font-semibold text-ink shadow-sm transition-colors hover:border-brand/40 touch-manipulation"
        >
          <MarcaNonna tamanho="sm" />
          Nonna
        </button>
      )}
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent
          side="right"
          className="flex h-full w-full flex-col gap-0 p-0 focus:outline-none sm:max-w-lg"
          style={area || undefined}
          // Não foca o X ao abrir (contorno de foco sem motivo). No computador o cursor já vai para a caixa; no
          // celular não, para o teclado não cobrir as sugestões.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (window.matchMedia?.("(pointer: fine)").matches) {
              setTimeout(() => document.querySelector('[data-nonna-caixa="gaveta"]')?.focus(), 50);
            }
          }}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Nonna, a assistente da Maxi</SheetTitle>
            <SheetDescription>Dúvidas do app e da rede, e os números da sua unidade.</SheetDescription>
          </SheetHeader>
          <AssistenteAjuda
            role={role}
            onAbrir={abrirGuia}
            variante="gaveta"
            tela={tela}
            guiaTela={guia}
            pedido={pedido}
            onPedidoFeito={() => setPedido(null)}
            rodape={
              <div className="mt-1 flex items-center justify-center gap-1 text-xs">
                {linkMaxi && (
                  <a href={linkMaxi} target="_blank" rel="noopener noreferrer"
                    className="flex min-h-9 items-center gap-1 rounded-full px-2 font-semibold text-ink-2 hover:text-brand"
                    onClick={() => { try { registrarEvento("nonna_falar_maxi"); } catch { /* sem telemetria */ } }}>
                    <MaterialIcon icon="chat" size={15} /> Falar com a Maxi
                  </a>
                )}
                <span className="text-ink-4" aria-hidden="true">·</span>
                <Link to="/Tutoriais" onClick={() => setAberto(false)}
                  className="flex min-h-9 items-center gap-1 rounded-full px-2 font-semibold text-ink-2 hover:text-brand">
                  <MaterialIcon icon="menu_book" size={15} /> Todos os guias
                </Link>
              </div>
            }
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
