// Últimas conversas com a unidade, com o texto que o CS escreveu e o que ela respondeu no WhatsApp.
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { H3_CARTAO } from "@/components/shared/adminUi";
import { useConversasDaUnidade } from "@/hooks/useCsMural";
import { useAuth } from "@/lib/AuthContext";
import { safeHref } from "@/lib/safeHref";
import { dataDDMM, linhaConversa } from "@/lib/csMural";

// `assinaturas` = recent_events da get_unit_360 (id → nome): a tabela só guarda o id de quem registrou.
export default function HistoricoConversas({ evo, visiveis = 3, className = "", assinaturas = null }) {
  const { user } = useAuth();
  const { data, isLoading, isError } = useConversasDaUnidade(evo);
  const [todas, setTodas] = useState(false);
  const eventos = data || [];
  const nomes = new Map((assinaturas || []).filter((a) => a.created_by_name).map((a) => [a.id, a.created_by_name.split(" ")[0]]));
  const porPessoa = new Map(eventos.filter((e) => e.created_by && nomes.has(e.id)).map((e) => [e.created_by, nomes.get(e.id)]));
  const lista = todas ? eventos : eventos.slice(0, visiveis);
  return (
    <section aria-label="Últimas conversas" className={className}>
      <h3 className={`${H3_CARTAO} mb-1`}>Últimas conversas</h3>
      {isLoading ? (
        <Skeleton className="h-16 w-full rounded-xl motion-reduce:animate-none" />
      ) : isError ? (
        <p className="text-sm text-ink-3">Não foi possível carregar o histórico agora.</p>
      ) : eventos.length === 0 ? (
        <p className="text-sm text-ink-3">Nenhuma conversa registrada ainda.</p>
      ) : (
        <>
          <ul className="divide-y divide-surface-line">
            {lista.map((e) => {
              const l = linhaConversa({ ...e, author_name: e.created_by && e.created_by === user?.id ? "Você" : porPessoa.get(e.created_by) || null });
              return (
                <li key={e.id} className="py-2 text-sm">
                  <span className="text-ink-3">{l.cabecalho}</span>
                  {l.texto && <span className="block break-words text-ink">{l.texto}</span>}
                  {e.next_at && e.outcome !== "resolvido" && <span className="text-ink-3">Volta em {dataDDMM(e.next_at)}</span>}
                  {e.drive_url && <a href={safeHref(e.drive_url)} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold text-brand-dark hover:underline">Gravação</a>}
                </li>
              );
            })}
          </ul>
          {eventos.length > visiveis && (
            <button type="button" onClick={() => setTodas((v) => !v)} className="min-h-10 text-sm font-semibold text-brand-dark hover:underline">
              {todas ? "Mostrar menos" : `Ver mais ${eventos.length - visiveis}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
