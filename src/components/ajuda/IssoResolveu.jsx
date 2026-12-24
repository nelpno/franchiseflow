import { useEffect, useRef, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { linkFalarComMaxiDoGuia } from "@/lib/contatoMaxi";
import { registrarAjudaResolveu } from "@/lib/guiasAjuda";
import { registrarEvento } from "@/lib/telemetria";

// "Isso resolveu?" em uma linha no fim do guia. O "Não" entrega na hora os dois caminhos de ajuda (60 dias com o
// quadro antigo: 1 resposta). Só a franqueada vê.
//
// A região `role="status"` fica montada o tempo todo, mesmo vazia: leitor de tela só anuncia mudança de uma região
// que já existia. Ao responder, o foco vai para ela (o botão tocado some).
export default function IssoResolveu({ guia }) {
  const [resposta, setResposta] = useState(null);
  const respostaRef = useRef(null);
  const linkMaxi = linkFalarComMaxiDoGuia(guia);

  useEffect(() => {
    if (resposta) respostaRef.current?.focus();
  }, [resposta]);

  const escolher = (valor) => {
    setResposta(valor);
    const nome = registrarAjudaResolveu(guia.slug, valor); // Clarity
    if (nome) registrarEvento(nome, { semClarity: true }); // nosso banco (src/lib/telemetria.js)
  };
  const perguntarANonna = () =>
    window.dispatchEvent(new CustomEvent("nonna:abrir", { detail: { pergunta: `Não consegui resolver com o guia: ${guia.titulo}. Me ajuda?` } }));

  return (
    <div>
      {!resposta && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <p className="mr-1 text-sm font-semibold text-ink-2">Isso resolveu?</p>
          <button type="button" onClick={() => escolher("sim")} className={`${BTN_SECUNDARIO} min-h-11 min-w-16 touch-manipulation`}>Sim</button>
          <button type="button" onClick={() => escolher("nao")} className={`${BTN_SECUNDARIO} min-h-11 min-w-16 touch-manipulation`}>Não</button>
        </div>
      )}
      <div ref={respostaRef} role="status" tabIndex={-1} className={resposta ? "space-y-3 text-center outline-none" : "sr-only"}>
        {resposta === "sim" && <p className="text-sm text-ink-2">Que bom! Obrigado por avisar.</p>}
        {resposta === "nao" && (
          <>
            <p className="text-sm text-ink-2">Vamos rever este guia. Peça ajuda agora:</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              {linkMaxi && (
                <a href={linkMaxi} target="_blank" rel="noopener noreferrer" className={`${BTN_PRIMARIO} min-h-11`}>
                  <MaterialIcon icon="chat" size={18} aria-hidden="true" />
                  Falar com a Maxi
                </a>
              )}
              <button type="button" onClick={perguntarANonna} className={`${BTN_SECUNDARIO} min-h-11 touch-manipulation`}>
                Perguntar à Nonna
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
