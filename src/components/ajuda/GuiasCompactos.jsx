import { useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_SECUNDARIO, CARTAO, H2, LINK_ACAO, LISTA as CAIXA } from "@/components/shared/adminUi";
import { registrarEvento } from "@/lib/telemetria";
import {
  buscarGuias, buscarPerguntas, ehEquipe, guiasComecePorAqui, guiasPorArea, linkWhatsAppDoGuia,
} from "@/lib/guiasAjuda";
import { ListaFaq } from "./AjudaFaq";

// Guias em lista compacta: a mesma para a franqueada e para a equipe. "Comece por aqui" aberto e cada área
// recolhida, sem repetir o guia que já está no alto. A equipe ganha os guias dela primeiro e, em cada guia das
// unidades, o botão de mandar no WhatsApp direto da linha (é o trabalho do CS).

// O `tempo` do guia é texto livre ("Leitura de 3 minutos"): no meio da linha vai com a 1ª letra minúscula.
const tempoCurto = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : "");
const LINHAS = "divide-y divide-surface-line";
const AREA_EQUIPE = "Equipe";

function LinhaGuia({ guia, onAbrir, mandar }) {
  const enviar = mandar && guia.publico === "franqueado";
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={() => onAbrir(guia.slug)}
        className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left transition-colors hover:bg-surface-2 touch-manipulation ${enviar ? "pr-2" : "pr-4"}`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-dark">
          <MaterialIcon icon={guia.icone} size={18} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug text-ink">{guia.titulo}</span>
          <span className="block text-xs text-ink-3">{guia.passos.length} passos · {tempoCurto(guia.tempo)}</span>
        </span>
        {!enviar && <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />}
      </button>
      {enviar && (
        <a
          href={linkWhatsAppDoGuia(guia)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Mandar o guia ${guia.titulo} no WhatsApp`}
          title="Mandar no WhatsApp"
          className="mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-line text-ink-2 touch-manipulation hover:bg-surface-2"
        >
          <MaterialIcon icon="share" size={18} aria-hidden="true" />
        </a>
      )}
    </li>
  );
}

function Area({ titulo, guias, onAbrir, mandar, aberta = false }) {
  return (
    <details className="group" open={aberta}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold text-ink touch-manipulation hover:bg-surface-2">
        <span>{titulo} <span className="font-normal text-ink-3">· {guias.length} {guias.length === 1 ? "guia" : "guias"}</span></span>
        <MaterialIcon icon="expand_more" size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <ul className={`${LINHAS} border-t border-surface-line`}>
        {guias.map((g) => <LinhaGuia key={g.slug} guia={g} onAbrir={onAbrir} mandar={mandar} />)}
      </ul>
    </details>
  );
}

function Resultados({ role, termo, onAbrir, mandar }) {
  const guias = buscarGuias(role, termo);
  const perguntas = buscarPerguntas(termo).slice(0, 3);
  if (!guias.length && !perguntas.length) {
    return (
      <div className={`${CARTAO} flex flex-col items-start gap-3`}>
        <p className="text-sm text-ink-2">Nenhum guia fala de "{termo}".</p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("nonna:abrir", { detail: { pergunta: termo } }))}
          className={`${BTN_SECUNDARIO} min-h-11 touch-manipulation`}
        >
          Perguntar à Nonna
        </button>
      </div>
    );
  }
  return (
    <>
      {guias.length > 0 && (
        <ul className={`${CAIXA} ${LINHAS}`}>
          {guias.map((g) => <LinhaGuia key={g.slug} guia={g} onAbrir={onAbrir} mandar={mandar} />)}
        </ul>
      )}
      {perguntas.length > 0 && (
        <div className={CAIXA}>
          <p className="px-4 pt-3 text-sm font-bold text-ink">Respostas rápidas</p>
          <div className={LINHAS}>
            <ListaFaq key={termo} perguntas={perguntas} role={role} onAbrir={onAbrir} abrirPrimeira={!guias.length} />
          </div>
        </div>
      )}
    </>
  );
}

export default function GuiasCompactos({ role, onAbrir }) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim();
  const equipe = ehEquipe(role);
  const comecePorAqui = guiasComecePorAqui(role);
  const jaNoTopo = new Set(comecePorAqui.map((g) => g.slug));
  const porArea = guiasPorArea(role);
  const daEquipe = porArea.find((a) => a.area === AREA_EQUIPE)?.guias || [];
  const areas = porArea
    .filter((a) => a.area !== AREA_EQUIPE)
    .map(({ area, guias }) => ({ area, guias: guias.filter((g) => !jaNoTopo.has(g.slug)) }))
    .filter(({ guias }) => guias.length);

  return (
    <section className="space-y-3" aria-labelledby="ajuda-guias">
      <div className="flex items-center justify-between gap-3">
        <h2 id="ajuda-guias" className={H2}>Guias do app</h2>
        <a
          href="/manual-maxi.pdf"
          download="Manual-Maxi-Massas.pdf"
          onClick={() => { try { registrarEvento("manual_pdf_baixado"); } catch { /* sem telemetria */ } }}
          className={`${LINK_ACAO} min-h-11 gap-1`}
        >
          <MaterialIcon icon="picture_as_pdf" size={18} aria-hidden="true" /> Manual em PDF
        </a>
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-surface-line bg-white px-3 focus-within:border-brand/40">
        <MaterialIcon icon="search" size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
        <span className="sr-only">Buscar guia</span>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar: frete, senha, cupom..."
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink-3 sm:text-sm"
        />
      </label>

      {termo ? (
        <Resultados role={role} termo={termo} onAbrir={onAbrir} mandar={equipe} />
      ) : (
        <>
          {daEquipe.length > 0 && (
            <div className={CAIXA}>
              <Area titulo="Para a equipe Maxi" guias={daEquipe} onAbrir={onAbrir} aberta />
            </div>
          )}
          <div className={CAIXA}>
            <p className="px-4 pt-3 text-sm font-bold text-ink">
              Comece por aqui <span className="font-normal text-ink-3">· o dia a dia da unidade</span>
            </p>
            <ul className={`${LINHAS} mt-1`}>
              {comecePorAqui.map((g) => <LinhaGuia key={g.slug} guia={g} onAbrir={onAbrir} mandar={equipe} />)}
            </ul>
          </div>
          <div className={`${CAIXA} ${LINHAS}`}>
            {areas.map(({ area, guias }) => <Area key={area} titulo={area} guias={guias} onAbrir={onAbrir} mandar={equipe} />)}
          </div>
        </>
      )}
    </section>
  );
}
