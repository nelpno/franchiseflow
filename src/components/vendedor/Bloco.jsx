// Um assunto do Meu robô (24/12/2026): fechado mostra o valor atual; tocar abre os campos embaixo. O id "mr-<id>"
// é o destino dos links ?etapa=N&bloco=<id> (cartões da Início, Cardápio digital, conversas da aba Respostas).
// O Cardápio digital usa a mesma peça com prefixo="bloco" (id "bloco-<id>").
import MaterialIcon from "@/components/ui/MaterialIcon";
import { H3_CARTAO } from "@/components/shared/adminUi";
import { AvisoCampo } from "@/components/vendedor/campos";

/**
 * resumo: texto ou lista de linhas. itens = [{ msg, barra }] de vendedorValidation (barra = impede salvar).
 * fixo = sempre aberto, sem botão. Os campos continuam montados quando fecha (nada digitado se perde).
 */
export default function Bloco({ id, prefixo = "mr", icone, titulo, resumo, itens = [], aberto, onAlternar, fixo = false, className = "", children }) {
  const ancora = `${prefixo}-${id}`;
  const mostra = fixo || aberto;
  const erro = itens.some((i) => i.barra);
  const linhas = (Array.isArray(resumo) ? resumo : [resumo]).filter(Boolean);
  const tomIcone = erro ? "bg-brand-soft text-brand" : itens.length ? "bg-warn-soft text-warn-ink" : "bg-surface-2 text-ink-2";
  const cabecalho = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tomIcone}`}>
        <MaterialIcon icon={icone} size={22} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 self-center">
        <span className={`block leading-snug ${H3_CARTAO}`}>{titulo}</span>
        {!mostra && linhas.map((l) => (
          <span key={l} className="mt-0.5 block text-sm leading-snug text-ink-2 [overflow-wrap:anywhere]">{l}</span>
        ))}
        {/* fechado: o erro diz o que falta; o aviso só conta, porque o texto dele é longo e aparece ao abrir */}
        {!mostra && itens.length > 0 && (
          <span className={`mt-1 line-clamp-2 text-xs font-semibold leading-snug ${erro ? "text-err" : "text-warn-ink"}`}>
            {erro ? itens.find((i) => i.barra).msg : itens.length === 1 ? "1 ponto para conferir" : `${itens.length} pontos para conferir`}
          </span>
        )}
      </span>
    </>
  );
  const classe = "flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left sm:px-5";
  return (
    <section id={ancora} className={`min-w-0 scroll-mt-24 rounded-2xl border border-surface-line bg-white ${className}`}>
      {fixo ? <div className={classe}>{cabecalho}</div> : (
        <button
          type="button"
          onClick={onAlternar}
          aria-expanded={!!mostra}
          aria-controls={`${ancora}-campos`}
          className={`${classe} touch-manipulation rounded-2xl transition-colors active:bg-surface md:hover:bg-surface ${mostra ? "rounded-b-none" : ""}`}
        >
          {cabecalho}
          <MaterialIcon icon="expand_more" size={24} className={`mt-2 shrink-0 text-ink-3 transition-transform ${mostra ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      )}
      <div id={`${ancora}-campos`} hidden={!mostra}>
        <div className="space-y-5 border-t border-surface-line px-4 pb-5 pt-4 sm:px-5">
          {itens.map((i) => <AvisoCampo key={i.msg} tom={i.barra ? "erro" : "atencao"}>{i.msg}</AvisoCampo>)}
          {children}
        </div>
      </div>
    </section>
  );
}
