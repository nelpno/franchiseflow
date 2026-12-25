import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import PageHeader from "@/components/shared/PageHeader";
import { PAGINA } from "@/components/shared/adminUi";
import GuiaDetalhe from "@/components/ajuda/GuiaDetalhe";
import AjudaFaq from "@/components/ajuda/AjudaFaq";
import FalarComMaxiCard from "@/components/ajuda/FalarComMaxiCard";
import AssistenteAjuda from "@/components/ajuda/AssistenteAjuda";
import GuiasCompactos from "@/components/ajuda/GuiasCompactos";
import { acharGuia, ehEquipe } from "@/lib/guiasAjuda";

// Ajuda: a Nonna no alto, os guias em lista compacta, as perguntas frequentes e o "Falar com a Maxi". Uma tela só
// para a franqueada e para a equipe (conteúdo em src/lib/guiasAjuda.js, testado).
// O guia aberto fica na URL (`?abrir=<slug>`): é o link que vai no WhatsApp, e os links antigos
// (?abrir=primeiros-passos, ?abrir=clientes) continuam abrindo o mesmo guia.
export default function Tutoriais() {
  const { user } = useAuth();
  const role = user?.role;
  const equipe = ehEquipe(role);
  const [searchParams, setSearchParams] = useSearchParams();
  const topoRef = useRef(null);
  const guia = acharGuia(searchParams.get("abrir"), role);

  useEffect(() => {
    if (guia) topoRef.current?.scrollIntoView({ block: "start" }); // a tela da equipe rola por dentro: window.scrollTo não mexe
  }, [guia]);

  const abrirGuia = (slug) => setSearchParams({ abrir: slug });

  if (guia) {
    return (
      <div ref={topoRef} className={`${PAGINA} scroll-mt-20 pb-24 md:pb-6`}>
        <GuiaDetalhe key={guia.slug} guia={guia} role={role} equipe={equipe} voltarLabel="Ajuda"
          onVoltar={() => setSearchParams({})} onAbrir={abrirGuia} />
      </div>
    );
  }

  return (
    <div className={`${PAGINA} pb-24 md:pb-6`}>
      <PageHeader
        titulo="Ajuda"
        subtitulo={equipe ? "Pergunte à Nonna, ou mande o guia à unidade pelo WhatsApp." : "Pergunte à Nonna ou abra um guia passo a passo."}
      />
      <AssistenteAjuda role={role} onAbrir={abrirGuia} />
      <GuiasCompactos role={role} onAbrir={abrirGuia} />
      <AjudaFaq role={role} onAbrir={abrirGuia} />
      {!equipe && <FalarComMaxiCard />}
    </div>
  );
}
