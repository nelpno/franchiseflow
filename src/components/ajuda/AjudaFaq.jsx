import MaterialIcon from "@/components/ui/MaterialIcon";
import { LINK_ACAO } from "@/components/shared/adminUi";
import { PERGUNTAS_FREQUENTES, acharGuia } from "@/lib/guiasAjuda";

// Perguntas frequentes: <details>/<summary> nativo, tudo dentro de um único bloco fechado (a Nonna, no alto da
// Ajuda, responde as mesmas perguntas). A busca da tela usa a mesma linha (ListaFaq).
export default function AjudaFaq({ role, onAbrir }) {
  return (
    <details className="group/faq overflow-hidden rounded-2xl border border-surface-line bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold text-ink touch-manipulation hover:bg-surface-2">
        <span>Perguntas frequentes <span className="font-normal text-ink-3">· {PERGUNTAS_FREQUENTES.length}</span></span>
        <MaterialIcon icon="expand_more" size={20} aria-hidden="true" className="shrink-0 text-ink-3 transition-transform group-open/faq:rotate-180" />
      </summary>
      <div className="divide-y divide-surface-line border-t border-surface-line">
        <ListaFaq perguntas={PERGUNTAS_FREQUENTES} role={role} onAbrir={onAbrir} />
      </div>
    </details>
  );
}

export function ListaFaq({ perguntas, role, onAbrir, abrirPrimeira = false }) {
  return perguntas.map((f, i) => {
    const guia = f.guiaSlug ? acharGuia(f.guiaSlug, role) : null;
    return (
      <details key={f.pergunta} className="group px-4" open={abrirPrimeira && i === 0}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 text-sm font-semibold text-ink touch-manipulation">
          {f.pergunta}
          <MaterialIcon icon="expand_more" size={20} aria-hidden="true" className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
        </summary>
        <div className="pb-3 text-sm leading-relaxed text-ink-2">
          <p>{f.resposta}</p>
          {guia && (
            <button type="button" onClick={() => onAbrir(guia.slug)} className={`${LINK_ACAO} mt-1`}>
              Ver o guia completo →
            </button>
          )}
        </div>
      </details>
    );
  });
}
