import { useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import SectionTitle from "@/components/shared/SectionTitle";
import { CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import { registrarEvento } from "@/lib/telemetria";
import { buscarGuias } from "@/lib/guiasAjuda";

// Guias em lista compacta (16/12/2026, Nelson: "enxugar sem excluir, mais fácil de encontrar"). A Nonna fica no topo
// da Ajuda e responde com o guia certo; aqui ficam todos os guias em linhas curtas: "Comece por aqui" aberto e cada área
// recolhida, sem repetir o guia que já está no "Comece por aqui" (antes "Entender a tela Início" aparecia duas vezes).
// Medido antes (30 dias até 16/12): 23 franqueadas abriram a Ajuda e os guias foram abertos ~50 vezes no total; a
// grade de cartões grandes ocupava várias telas no celular.

// O `tempo` do guia é texto livre ("3 minutos", "Leitura de 3 minutos", "Cerca de 5 minutos"): no meio da linha vai
// com a 1ª letra minúscula ("5 passos · cerca de 5 minutos").
const tempoCurto = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : "");

function LinhaGuia({ guia, onAbrir }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onAbrir(guia.slug)}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-surface-2 touch-manipulation"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-dark">
          <MaterialIcon icon={guia.icone} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug text-ink">{guia.titulo}</span>
          <span className="block text-xs text-ink-3">{guia.passos.length} passos · {tempoCurto(guia.tempo)}</span>
        </span>
        <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" />
      </button>
    </li>
  );
}

const LISTA = "divide-y divide-surface-line";
// Caixa sem padding: as linhas vão de ponta a ponta (o CARTAO tem p-4, que ganha do p-0 na ordem do CSS do Tailwind).
const CAIXA = "overflow-hidden rounded-2xl border border-surface-line bg-white";

export default function GuiasCompactos({ role, comecePorAqui, porArea, onAbrir }) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim();
  const resultados = termo ? buscarGuias(role, termo) : [];
  const jaNoTopo = new Set(comecePorAqui.map((g) => g.slug));
  const areas = porArea
    .map(({ area, guias }) => ({ area, guias: guias.filter((g) => !jaNoTopo.has(g.slug)) }))
    .filter(({ guias }) => guias.length);

  return (
    <section className="space-y-3" aria-labelledby="ajuda-guias">
      <SectionTitle
        id="ajuda-guias"
        titulo="Guias do app"
        ajuda="Passo a passo de cada tela."
        acao={
          <a
            href="/manual-maxi.pdf"
            download="Manual-Maxi-Massas.pdf"
            onClick={() => { try { registrarEvento("manual_pdf_baixado"); } catch { /* sem telemetria */ } }}
            className={`${LINK_ACAO} inline-flex min-h-10 items-center gap-1`}
          >
            <MaterialIcon icon="picture_as_pdf" size={18} aria-hidden="true" /> Baixar o manual (PDF)
          </a>
        }
      />
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-surface-line bg-white px-3 focus-within:border-brand/40">
        <MaterialIcon icon="search" size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
        <span className="sr-only">Buscar guia</span>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar guia por nome ou palavra"
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink-3 sm:text-sm"
        />
      </label>

      {termo ? (
        resultados.length ? (
          <ul className={`${CAIXA} ${LISTA}`}>
            {resultados.map((g) => <LinhaGuia key={g.slug} guia={g} onAbrir={onAbrir} />)}
          </ul>
        ) : (
          <p className={`${CARTAO} text-sm text-ink-2`}>
            Nenhum guia com "{termo}". Pergunte à Nonna, no alto da tela: ela responde e mostra o guia certo.
          </p>
        )
      ) : (
        <>
          {comecePorAqui.length > 0 && (
            <div className={CAIXA}>
              <p className="px-4 pt-3 text-sm font-bold text-ink">Comece por aqui <span className="font-normal text-ink-3">· o dia a dia da unidade</span></p>
              <ul className={`${LISTA} mt-1`}>
                {comecePorAqui.map((g) => <LinhaGuia key={g.slug} guia={g} onAbrir={onAbrir} />)}
              </ul>
            </div>
          )}
          <div className={`${CAIXA} ${LISTA}`}>
            {areas.map(({ area, guias }) => (
              <details key={area} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold text-ink touch-manipulation hover:bg-surface-2">
                  <span>{area} <span className="font-normal text-ink-3">· {guias.length} {guias.length === 1 ? "guia" : "guias"}</span></span>
                  <MaterialIcon icon="expand_more" size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className={`${LISTA} border-t border-surface-line`}>
                  {guias.map((g) => <LinhaGuia key={g.slug} guia={g} onAbrir={onAbrir} />)}
                </ul>
              </details>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
