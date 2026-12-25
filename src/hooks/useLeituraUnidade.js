// Leitura da unidade pela IA para o Mural e a Ficha (regras em lib/leituraUnidade.js). Uma por unidade por dia: fica
// guardada no aparelho, então voltar à unidade ou recarregar a página não pede de novo.
// Desligar: chave `cs_leitura_ia`. Erro, demora ou resposta reprovada na conferência = o texto fixo de sempre.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/supabaseClient";
import { getUnitDetail } from "@/entities/all";
import { lerPedidosDaLeitura } from "@/entities/pedidosDaLeitura";
import { useAuth } from "@/lib/AuthContext";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { conferirLeitura, dadosDaLeitura, pedeLeitura } from "@/lib/leituraUnidade";
import { registrarEvento } from "@/lib/telemetria";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { useAdminNetworkOverview } from "@/hooks/useAdminNetworkOverview";
import { useAcordoDaUnidade, useConversasDaUnidade, useGestaoUnidade } from "@/hooks/useCsMural";

const PREFIXO = "cs-leitura:";
const ESPERA_MS = 12_000;
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

// { leitura } ou { leitura: null } (reprovada hoje: não pede de novo). undefined = ainda não pediu.
function guardada(chave) {
  try { return JSON.parse(localStorage.getItem(chave)) || undefined; } catch { return undefined; }
}
function guardar(chave, resposta) {
  try {
    const dia = hojeSP();
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIXO) && !k.startsWith(`${PREFIXO}${dia}`)) localStorage.removeItem(k);
    localStorage.setItem(chave, JSON.stringify(resposta));
  } catch { /* armazenamento bloqueado */ }
}

async function pedir(evo, dados) {
  const limite = new Promise((_, recusa) => { setTimeout(() => recusa(new Error("demorou")), ESPERA_MS); });
  const { data, error } = await Promise.race([supabase.functions.invoke("cs-assessor", { body: { acao: "leitura", franchise_evo: evo, dados } }), limite]);
  if (error) throw error;
  const leitura = conferirLeitura(data?.leitura, dados);
  if (!leitura) registrarEvento("cs_leitura_reprovada", { detalhe: evo });
  return leitura; // null = reprovada: vale o texto fixo, sem pedir de novo hoje
}

/** `card` = cartão aberto da unidade (ou null). → { leitura: {situacao, por_que, mensagem} | null, lendo } */
export function useLeituraUnidade({ evo, card = null, ativa = true }) {
  const { user } = useAuth();
  const ligada = useFeatureFlag(FEATURE_KEYS.CS_LEITURA_IA, evo);
  const quer = ativa && !!evo && ligada && pedeLeitura({ card });
  const chave = `${PREFIXO}${hojeSP()}:${user?.id}:${evo}:${card?.id || "sem-cartao"}`;
  const deHoje = useMemo(() => guardada(chave), [chave]);
  const alvo = quer && !deHoje ? evo : null; // já lida hoje: nem busca os números

  const unit = useQuery({ queryKey: ["unit-360", evo], queryFn: () => getUnitDetail(evo), enabled: !!alvo, staleTime: 60 * 1000 });
  const gestao = useGestaoUnidade(alvo);
  const acordo = useAcordoDaUnidade(quer ? evo : null);
  const conversas = useConversasDaUnidade(alvo);
  const rede = useAdminNetworkOverview({ enabled: !!alvo });
  const idsZerados = (gestao.data?.estoque?.campeoes_de_venda_zerados || []).map((c) => c.id).filter(Boolean);
  const movimento = useQuery({ queryKey: ["cs-leitura-pedidos", evo], queryFn: ({ signal }) => lerPedidosDaLeitura(evo, idsZerados, { signal }), enabled: !!alvo && gestao.isSuccess, staleTime: 60 * 1000 });

  const podeFalar = quer && acordo.isSuccess && pedeLeitura({ card, acordo: acordo.data });
  const partes = [unit, gestao, conversas, rede, movimento];
  const pede = podeFalar && !!alvo && partes.every((q) => q.isSuccess) && !!unit.data;
  const { data, isError } = useQuery({
    queryKey: [chave],
    queryFn: async () => {
      const dados = dadosDaLeitura({ unit: unit.data, gestao: gestao.data, card, acordo: acordo.data, conversas: conversas.data, overview: rede.overview, movimento: movimento.data });
      const resposta = { leitura: await pedir(evo, dados) };
      guardar(chave, resposta);
      return resposta;
    },
    initialData: deHoje,
    enabled: pede,
    staleTime: Infinity,
    gcTime: 12 * 60 * 60 * 1000,
    retry: false,
  });

  const falhou = isError || acordo.isError || partes.some((q) => q.isError) || (unit.isSuccess && !unit.data);
  const lendo = quer && !data && !falhou && !(acordo.isSuccess && !podeFalar);
  return { leitura: (podeFalar && data?.leitura) || null, lendo };
}
