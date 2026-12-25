import AvisoLinha from "@/components/shared/AvisoLinha";
import { faixaMensalidade } from "@/lib/pagamentos";

// S11.1 (28/09/2026): faixa na Início de 3 dias antes até o dia do vencimento, levando a
// Mais › Pagamentos.
export default function MensalidadeFaixa({ subscription }) {
  const faixa = faixaMensalidade(subscription);
  if (!faixa) return null;
  return <AvisoLinha tom="atencao" icone="schedule" titulo={faixa.texto} acao="Pagar" to="/Pagamentos" />;
}
