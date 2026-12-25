import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MarcaNonna from "@/components/ajuda/MarcaNonna";
import PageErrorBoundary from "@/components/PageErrorBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { MENSAGEM_AJUDA, linkWhatsAppMaxi } from "@/lib/contatoMaxi";
import { registrarEvento } from "@/lib/telemetria";

// O botão está em toda tela: a conversa (e os guias, que vêm com ela) só baixa quando alguém vai abrir a Nonna.
const baixarNonna = () => import("@/components/ajuda/AssistenteAjuda");
const AssistenteAjuda = lazy(baixarNonna);
const adiantar = () => { baixarNonna().catch(() => { /* quem mostra a falha é a gaveta, ao abrir */ }); };

// Do tamanho da conversa vazia, para nada pular quando ela chega.
function Carregando() {
  return (
    <div className="flex h-full min-h-0 flex-col bg-white" aria-busy="true">
      <header className="flex shrink-0 items-center gap-3 border-b border-surface-line px-4 py-3 pr-14">
        <MarcaNonna />
        <div className="min-w-0 flex-1">
          <p className="font-plus-jakarta text-base font-bold leading-tight text-ink">Nonna</p>
          <p className="truncate text-xs text-ink-3">Assistente da Maxi</p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-2 px-5">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-2xl" />)}
      </div>
      <div className="shrink-0 px-3 pb-3 pt-2"><Skeleton className="h-14 w-full rounded-[26px]" /></div>
    </div>
  );
}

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
          onPointerEnter={adiantar}
          onTouchStart={adiantar}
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
          // Não foca o X ao abrir (contorno de foco sem motivo). Quem foca a caixa, no computador, é a conversa.
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Nonna, a assistente da Maxi</SheetTitle>
            <SheetDescription>Dúvidas do app e da rede, e os números da sua unidade.</SheetDescription>
          </SheetHeader>
          <PageErrorBoundary>
            <Suspense fallback={<Carregando />}>
              <AssistenteAjuda
                role={role}
                onAbrir={abrirGuia}
                variante="gaveta"
                tela={tela}
                guiaTela={guiaDaTela}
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
            </Suspense>
          </PageErrorBoundary>
        </SheetContent>
      </Sheet>
    </>
  );
}
