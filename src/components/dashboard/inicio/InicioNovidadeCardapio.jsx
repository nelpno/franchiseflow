// Aviso discreto "Novo: Cardápio digital" na Início da franqueada (10/11/2026, rede aberta). Só para quem ainda não ligou
// nenhuma vez (cardapio_estado.ja_ligou) e com a chave da unidade ligada. Some ao ligar ou ao dispensar (o "x" fica guardado
// neste aparelho). Só para quem tem papel franchisee. Nada de pop-up: é uma linha no alto, com o link para a página.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { useAuth } from "@/lib/AuthContext";
import { useFeatureFlagState } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { getCardapioEstado } from "@/entities/all";
import { registrarEvento } from "@/lib/telemetria";

const chaveDispensa = (evo) => `maxi.cardapio_novidade_dispensada.${evo}`;
function lerDispensa(evo) {
  try { return !!evo && localStorage.getItem(chaveDispensa(evo)) === "1"; } catch { return false; }
}

export default function InicioNovidadeCardapio({ evoId }) {
  // só a franqueada: admin/gerente/CS vendo a Início de uma unidade não contam na telemetria nem gravam o "x" (code review 10/11)
  const { user } = useAuth();
  const franqueada = user?.role === "franchisee";
  const { value: chave } = useFeatureFlagState(FEATURE_KEYS.CARDAPIO_DIGITAL, evoId || undefined);
  const [dispensado, setDispensado] = useState(() => lerDispensa(evoId));
  useEffect(() => { setDispensado(lerDispensa(evoId)); }, [evoId]);
  const q = useQuery({
    queryKey: ["cardapio-estado", evoId],
    queryFn: ({ signal }) => getCardapioEstado(evoId, { signal }),
    enabled: franqueada && !!evoId && chave && !dispensado,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  const mostra = franqueada && !!evoId && chave && !dispensado && !!q.data && !q.data.ja_ligou && !q.data.ativo && q.data.chave_ligada !== false;
  const visto = useRef(null);
  useEffect(() => {
    if (mostra && visto.current !== evoId) {
      visto.current = evoId;
      registrarEvento("cardapio_novidade_vista", { detalhe: "v2", semClarity: true });
    }
  }, [mostra, evoId]);
  if (!mostra) return null;

  const dispensar = () => {
    try { localStorage.setItem(chaveDispensa(evoId), "1"); } catch { /* sem armazenamento: some só nesta visita */ }
    setDispensado(true);
    registrarEvento("cardapio_novidade_dispensada", { semClarity: true });
  };
  // 16/12/2026: "Novo: Cardápio digital. ... Conhecer →" foi visto 790 vezes em 30 dias e aberto 12 (27 unidades). Virou
  // prova da rede + um botão só; o número da rede fica arredondado para baixo (55 unidades receberam pedido pelo link em 30 dias)
  return (
    <aside className="mb-4 rounded-2xl border border-brand/30 bg-brand-soft p-4" aria-label="Cardápio digital">
      <div className="flex items-start gap-3">
        <MaterialIcon icon="restaurant_menu" size={22} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-plus-jakarta text-base font-bold text-ink">Mais de 50 unidades já recebem pedido pelo cardápio digital</p>
          <p className="mt-1 text-sm text-ink-2">O cliente monta o pedido sozinho e ele chega pronto no seu WhatsApp. Só falta ligar o seu.</p>
        </div>
        <button type="button" onClick={dispensar} aria-label="Dispensar o aviso do Cardápio digital"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-3 hover:bg-white/60">
          <MaterialIcon icon="close" size={20} aria-hidden="true" />
        </button>
      </div>
      <Link to="/CardapioDigital" onClick={() => registrarEvento("cardapio_novidade_aberta", { detalhe: "v2", semClarity: true })}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white sm:w-auto">
        Ligar meu cardápio
      </Link>
    </aside>
  );
}
