import React from "react";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { faixaMensalidade } from "@/lib/pagamentos";

// S11.1 (28/09/2026): faixa na Início de 3 dias antes até o dia do vencimento, levando a
// Mais › Pagamentos. Só com a chave ui_v2; sem ela a Início fica como sempre.
export default function MensalidadeFaixa({ subscription }) {
  const uiV2 = useFeatureFlag(FEATURE_KEYS.UI_V2);
  if (!uiV2) return null;
  const faixa = faixaMensalidade(subscription);
  if (!faixa) return null;
  return <AvisoLinha tom="atencao" icone="schedule" titulo={faixa.texto} acao="Pagar" to="/Pagamentos" />;
}
