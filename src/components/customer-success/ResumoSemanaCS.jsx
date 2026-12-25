// Resumo da semana de quem acompanha as unidades: uma linha recolhida no topo do Mural, só para o dono.
//   <ResumoSemanaCS />
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { CARTAO, LINK_ACAO, ROTULO } from "@/components/shared/adminUi";
import { getCsImpacto, getCsProgresso } from "@/entities/csProgresso";
import { linhaDaSemana, linhaDesfechos, linhasDoImpacto, numerosDaSemana, trechoDoImpacto, trechosDaSemana } from "@/lib/csProgresso";
import { useAuth } from "@/lib/AuthContext";
import { registrarEvento } from "@/lib/telemetria";

const NUMEROS = [
  ["conversas", "Conversas"],
  ["unidades", "Unidades"],
  ["resolvidos", "Resolvidos"],
  ["vencidos", "Vencidos"],
];

function useSemana(ini, fim, enabled) {
  return useQuery({
    queryKey: ["cs-resumo-semana", ini, fim],
    queryFn: ({ signal }) => getCsProgresso(ini, fim, { signal }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export default function ResumoSemanaCS() {
  const { user } = useAuth();
  const dono = user?.role === "admin";
  const [aberto, setAberto] = useState(false);
  const { ini, fim, iniAnt, fimAnt } = trechosDaSemana();
  const atual = useSemana(ini, fim, dono);
  const anterior = useSemana(iniAnt, fimAnt, dono && aberto);

  const janela = trechoDoImpacto();
  const impacto = useQuery({
    queryKey: ["cs-impacto", janela.ini, janela.fim],
    queryFn: ({ signal }) => getCsImpacto(janela.ini, janela.fim, { signal }),
    enabled: dono && aberto,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  const efeito = linhasDoImpacto(impacto.data);

  if (!dono) return null;
  if (atual.isLoading) return <Skeleton className="h-14 rounded-2xl motion-reduce:animate-none" />;
  if (atual.isError) {
    return (
      <div className={`${CARTAO} flex flex-wrap items-center justify-between gap-2`}>
        <p className="text-sm text-ink-2">Não deu para carregar o resumo da semana.</p>
        <button type="button" onClick={() => atual.refetch()} className={LINK_ACAO}>Tentar de novo</button>
      </div>
    );
  }

  const agora = numerosDaSemana(atual.data);
  const antes = anterior.data ? numerosDaSemana(anterior.data) : null;

  return (
    <div className="rounded-2xl border border-surface-line bg-white">
      <button
        type="button"
        onClick={() => { if (!aberto) registrarEvento("mural_resumo_semana"); setAberto(!aberto); }}
        aria-expanded={aberto}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left text-sm text-ink-2 hover:bg-surface sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="font-semibold text-ink">Esta semana:</span> {linhaDaSemana(agora)}
        </span>
        <MaterialIcon icon={aberto ? "expand_less" : "expand_more"} size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
      </button>

      {aberto && (
        <div className="space-y-3 border-t border-surface-line px-4 py-4 sm:px-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {NUMEROS.map(([chave, rotulo]) => (
              <div key={chave}>
                <dt className={ROTULO}>{rotulo}</dt>
                <dd className="font-plus-jakarta text-2xl font-extrabold tabular-nums text-ink">{agora[chave]}</dd>
                <dd className="text-sm text-ink-3">
                  {anterior.isLoading ? <Skeleton className="h-4 w-24 motion-reduce:animate-none" /> : antes ? `antes ${antes[chave]}` : "sem comparação"}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-ink-3">&quot;Antes&quot; é o mesmo trecho da semana passada.</p>
          <p className="text-sm text-ink-2">
            <span className="font-semibold text-ink">Cartões fechados:</span> {linhaDesfechos(atual.data?.desfechos)}
          </p>
          {efeito.length > 0 && (
            <p className="text-sm text-ink-2">
              <span className="font-semibold text-ink">Efeito em 60 dias:</span> {efeito.map((e) => e.texto).join(" ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
