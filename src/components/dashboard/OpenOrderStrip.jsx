import { parseDateOnly } from "@/lib/dateOnly";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { formatBRLInteger } from "@/lib/formatters";
import { textoPrazoDoPedido } from "@/lib/cicloPedido";

/**
 * "Meu pedido saiu?" e uma das perguntas que mais chegam no grupo da rede — e a home
 * ja carregava os pedidos (FranchiseeDashboard, indice [6]) so para JOGAR FORA: o
 * state existia e nao era renderizado em lugar nenhum (auditoria 07/09/2026).
 * Esta faixa nao adiciona nenhuma query.
 *
 * `estimated_delivery` e DATE puro: tem de passar por parseDateOnly, senao
 * new Date("2026-09-10") vira UTC meia-noite e mostra 09/09 em horario de Brasilia.
 */
const ABERTOS = new Set(["pendente", "confirmado"]);

const ESTILO = {
  pendente: { tom: "atencao", icone: "schedule", rotulo: "Pedido aguardando confirmação da fábrica" },
  confirmado: { tom: "maxi", icone: "local_shipping", rotulo: "Pedido confirmado pela fábrica" },
};

// Pedido que a faixa mostra (ou null). Exportado para o "Agora" da Início nova (S18) saber se
// há faixa sem repetir a regra.
export function pedidoEmDestaque(purchaseOrders = []) {
  return (purchaseOrders || [])
    .filter((o) => ABERTOS.has(o.status))
    .sort((a, b) => new Date(b.ordered_at || 0) - new Date(a.ordered_at || 0))[0] || null;
}

// `solto`: fora da lista do "Agora" (Início antiga).
export default function OpenOrderStrip({ purchaseOrders = [], solto = false }) {
  const aberto = pedidoEmDestaque(purchaseOrders);

  if (!aberto) return null;

  const e = ESTILO[aberto.status] || ESTILO.pendente;
  const entrega = aberto.estimated_delivery ? parseDateOnly(aberto.estimated_delivery) : null;
  const valor = Number(aberto.total_amount) || 0;

  const detalhe = [
    valor > 0 ? formatBRLInteger(valor) : null,
    entrega ? `chega ${format(entrega, "EEEE, dd/MM", { locale: ptBR })}` : textoPrazoDoPedido(aberto.ordered_at).replace(/^C/, "c") || "sem data ainda, fale com a Maxi",
  ].filter(Boolean).join(" · ");

  return <AvisoLinha tom={e.tom} icone={e.icone} titulo={e.rotulo} detalhe={detalhe} to="/Gestao?tab=reposicao" solto={solto} />;
}
