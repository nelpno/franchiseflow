import { useState } from "react";
import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import PageHeader from "@/components/shared/PageHeader";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, H3_CARTAO, LISTA } from "@/components/shared/adminUi";
import { safeHref } from "@/lib/safeHref";
import { registrarEvento } from "@/lib/telemetria";
import { linkWhatsAppDoGuia, partesDoToque, vizinhosDoGuia } from "@/lib/guiasAjuda";
import GuiaImagem from "./GuiaImagem";
import GuiaImagemAmpliada from "./GuiaImagemAmpliada";
import IssoResolveu from "./IssoResolveu";

// Guia escrito aberto: botão que leva à tela, passos numerados (no computador, texto ao lado da foto), dicas num
// bloco só no fim, "Isso resolveu?" e o guia vizinho. As fotos são recortes reais da tela; nada de imagem inventada.

const evento = (nome, detalhe) => { try { registrarEvento(nome, { detalhe }); } catch { /* telemetria não derruba a tela */ } };

// O nome do que se toca vai em negrito no próprio texto; se o texto não manda tocar, entra uma linha curta.
function TextoDoPasso({ passo }) {
  const partes = partesDoToque(passo.texto, passo.botao);
  return (
    <>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">
        {partes ? <>{partes[0]}<strong className="font-bold text-ink">{partes[1]}</strong>{partes[2]}</> : passo.texto}
      </p>
      {passo.botao && !partes && (
        <p className="mt-2 text-sm text-ink-2">{passo.campo ? "Na tela:" : "Toque em"} <strong className="font-bold text-ink">{passo.botao}</strong></p>
      )}
    </>
  );
}

function Observacao({ icone, titulo, children }) {
  return (
    <div className="flex gap-3 px-4 py-3 sm:px-5">
      <MaterialIcon icon={icone} size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
      <p className="text-sm leading-relaxed text-ink-2">
        {titulo && <strong className="font-bold text-ink">{titulo}: </strong>}
        {children}
      </p>
    </div>
  );
}

function Vizinho({ guia, proximo, onAbrir }) {
  return (
    <button
      type="button"
      onClick={() => onAbrir(guia.slug)}
      className={`flex min-h-14 items-center gap-2 rounded-2xl border border-surface-line bg-white px-3 py-2 touch-manipulation hover:bg-surface-2 ${proximo ? "col-start-2 flex-row-reverse text-right" : "col-start-1 text-left"}`}
    >
      <MaterialIcon icon={proximo ? "chevron_right" : "chevron_left"} size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-ink-3">{proximo ? "Próximo guia" : "Guia anterior"}</span>
        <span className="block text-sm font-semibold leading-snug text-ink">{guia.titulo}</span>
      </span>
    </button>
  );
}

export default function GuiaDetalhe({ guia, role, equipe, voltarLabel, onVoltar, onAbrir }) {
  const [ampliada, setAmpliada] = useState(null); // posição em `fotos`
  const fotos = guia.passos.map((p, i) => ({ ...p, n: i + 1 })).filter((p) => p.imagem);
  const { anterior, proximo } = vizinhosDoGuia(guia, role);
  const driveHref = guia.drive ? safeHref(guia.drive.href) : "#";
  const ampliar = (n) => {
    setAmpliada(fotos.findIndex((f) => f.n === n));
    evento("guia_imagem_ampliada", guia.slug);
  };

  return (
    <div className="space-y-5">
      <PageHeader voltar={{ onClick: onVoltar, label: voltarLabel }} titulo={guia.titulo} subtitulo={guia.resumo} />

      <div className="space-y-3">
        <p className="text-sm text-ink-3">
          {guia.passos.length} passos · {guia.tempo.charAt(0).toLowerCase() + guia.tempo.slice(1)}
          {equipe && ` · ${guia.publico === "equipe" ? "para a equipe Maxi" : "para o franqueado"}`}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {!equipe && guia.rota && (
            <Link to={guia.rota.url} onClick={() => evento("guia_abriu_tela", guia.slug)} className={`${BTN_PRIMARIO} min-h-11`}>
              {guia.rota.rotulo}
              <MaterialIcon icon="arrow_forward" size={18} aria-hidden="true" />
            </Link>
          )}
          <a href={linkWhatsAppDoGuia(guia)} target="_blank" rel="noopener noreferrer"
            className={`${equipe ? BTN_PRIMARIO : BTN_SECUNDARIO} min-h-11`}>
            <MaterialIcon icon="share" size={18} aria-hidden="true" />
            Mandar no WhatsApp
          </a>
          {driveHref !== "#" && (
            <a href={driveHref} target="_blank" rel="noopener noreferrer" className={`${BTN_SECUNDARIO} min-h-11 py-2 text-center`}>
              <MaterialIcon icon="open_in_new" size={18} className="shrink-0" aria-hidden="true" />
              {guia.drive.rotulo}
            </a>
          )}
        </div>
      </div>

      <ol className="space-y-3">
        {guia.passos.map((p, i) => (
          <li key={i} className={`${CARTAO} flex gap-3 sm:gap-4`}>
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft font-plus-jakarta text-sm font-extrabold text-brand-dark">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 md:flex md:items-start md:justify-between md:gap-6">
              <div className="min-w-0 pt-1 md:max-w-xl">
                <h2 className={`${H3_CARTAO} leading-snug`}>
                  <span className="sr-only">Passo {i + 1}: </span>
                  {p.titulo}
                </h2>
                <TextoDoPasso passo={p} />
              </div>
              {p.imagem && <GuiaImagem src={p.imagem} alt={`Passo ${i + 1}: ${p.titulo}`} onAmpliar={() => ampliar(i + 1)} />}
            </div>
          </li>
        ))}
      </ol>

      {(guia.dica || guia.erroComum || guia.nota) && (
        <div className={`${LISTA} divide-y divide-surface-line`}>
          {guia.dica && <Observacao icone="lightbulb" titulo="Dica">{guia.dica}</Observacao>}
          {guia.erroComum && <Observacao icone="warning" titulo="Erro comum">{guia.erroComum}</Observacao>}
          {guia.nota && <Observacao icone="info">{guia.nota}</Observacao>}
        </div>
      )}

      {!equipe && <IssoResolveu guia={guia} />}

      {(anterior || proximo) && (
        <nav aria-label={`Outros guias de ${guia.area}`} className="grid grid-cols-2 gap-2">
          {anterior && <Vizinho guia={anterior} onAbrir={onAbrir} />}
          {proximo && <Vizinho guia={proximo} proximo onAbrir={onAbrir} />}
        </nav>
      )}

      <GuiaImagemAmpliada fotos={fotos} indice={ampliada} totalPassos={guia.passos.length} onMudar={setAmpliada} onFechar={() => setAmpliada(null)} />
    </div>
  );
}
