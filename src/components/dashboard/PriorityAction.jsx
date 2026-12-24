import AvisoLinha from "@/components/shared/AvisoLinha";
import { classifySubscription, SITUACAO } from "@/lib/subscriptionStatus";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { mesAlvoMarketing, marketingDoMesAlvo } from "@/lib/inicioMes";

const SCENARIOS = [
  {
    key: "equipe_digital",
    // P3 28/09/2026, achado 6: `current_payment_status === "OVERDUE"` perdia o caso de
    // PENDING com vencimento no passado (o ASAAS demora a virar o status) — mesma regua
    // do paywall (classifySubscription), que ja cobre CANCELADA e sem asaas_subscription_id
    // (essas nunca viram VENCIDO, entao continuam sem cartao aqui).
    check: ({ subscription }) => classifySubscription(subscription).situacao === SITUACAO.VENCIDO,
    render: () => ({
      icon: "warning",
      title: "Equipe Digital Maxi em atraso",
      subtitle: "Regularize para evitar bloqueio do sistema",
      cta: "Regularizar",
      onPress: true,
      tom: "urgente",
    }),
  },
  {
    key: "estoque",
    check: ({ healthResult }) => healthResult?.dimensions?.estoque?.zeroCount > 0,
    render: ({ healthResult }) => {
      const d = healthResult.dimensions.estoque;
      const names = d.zeroNames || "";
      return {
        icon: "inventory_2",
        title: `Reponha ${d.zeroCount} ${d.zeroCount === 1 ? "item zerado" : "itens zerados"}`,
        subtitle: names || "Clientes não conseguem comprar",
        cta: "Repor",
        navigateTo: "/Gestao?tab=estoque",
        tom: "urgente",
      };
    },
  },
  {
    key: "frete",
    check: ({ coachActions }) => coachActions?.some(a => a.type === "revisar_frete"),
    render: ({ coachActions }) => {
      const action = coachActions.find(a => a.type === "revisar_frete");
      return {
        icon: "local_shipping",
        title: "Frete está perdendo vendas",
        subtitle: action?.message || "Clientes abandonaram no checkout por causa do frete",
        cta: "Revisar",
        navigateTo: "/FranchiseSettings",
        tom: "urgente",
      };
    },
  },
  {
    key: "reposicao",
    check: ({ healthResult }) => healthResult?.dimensions?.reposicao?.daysSince >= 30,
    render: ({ healthResult }) => ({
      icon: "refresh",
      title: `Sem pedido de reposição há ${healthResult.dimensions.reposicao.daysSince} dias`,
      subtitle: "Estoque pode acabar em breve",
      cta: "Pedir",
      navigateTo: "/Gestao?tab=reposicao",
      tom: "atencao",
    }),
  },
  {
    key: "marketing",
    // 27/11/2026 (Imirim): sem o mês, "pendente" no fim de novembro parecia ser de novembro.
    // Nos últimos 5 dias o mês-alvo já é o seguinte (mesAlvoMarketing): o cartão diz qual.
    // Só vale o pagamento DO mês-alvo (a Início antiga passa o mais recente, que pode ser de
    // outro mês): senão "dezembro recusada" sairia com o motivo de outubro.
    check: ({ marketingPayment }) => {
      const m = marketingDoMesAlvo(marketingPayment);
      return !m || m.status === "rejected";
    },
    render: ({ marketingPayment }) => {
      const m = marketingDoMesAlvo(marketingPayment);
      const mes = format(mesAlvoMarketing(), "MMMM", { locale: ptBR });
      const recusada = m?.status === "rejected";
      return {
        icon: "campaign",
        title: recusada ? `Verba do anúncio de ${mes} recusada` : `Verba do anúncio de ${mes}`,
        subtitle: recusada
          ? m.rejection_reason || "Confira o comprovante e reenvie."
          : `Vale para ${mes} inteiro, mínimo de R$ 200`,
        cta: recusada ? "Corrigir" : "Registrar",
        navigateTo: "/Marketing?ir=verba",
        tom: "maxi",
      };
    },
  },
  {
    // Robo CONFIGURADO que parou de responder. Vem antes do "ative seu robo" porque a
    // acao e outra: aqui nao se configura nada, se RECONECTA o WhatsApp.
    // Ate 07/09/2026 este caso era invisivel: `botActive` significava "existe linha em
    // franchise_configurations", entao nunca ficava falso e 8 franquias que vendiam com
    // o robo mudo ha 7+ dias viam a faixa verde "Tudo em dia!".
    key: "bot_parado",
    check: ({ botConfigured, botActive, botSilentDays, hasRecentSales }) =>
      botConfigured && !botActive && botSilentDays !== null && hasRecentSales,
    render: ({ botSilentDays }) => ({
      icon: "smart_toy",
      title: botSilentDays >= 1
        ? `Seu robô não responde há ${botSilentDays} ${botSilentDays === 1 ? "dia" : "dias"}`
        : "Seu robô parou de responder",
      subtitle: "Reconecte o WhatsApp: quem chama não está sendo atendido",
      cta: "Reconectar",
      navigateTo: "/FranchiseSettings",
      tom: "urgente",
    }),
  },
  {
    key: "bot",
    check: ({ botConfigured }) => !botConfigured,
    render: () => ({
      icon: "smart_toy",
      title: "Ative seu Vendedor Digital",
      // o "40% mais" que estava aqui nao tem medicao por tras — trocado pelo que o
      // robo de fato faz (auditoria 07/09/2026).
      subtitle: "Ele responde seus clientes enquanto você produz",
      cta: "Configurar",
      navigateTo: "/FranchiseSettings",
      tom: "neutro",
    }),
  },
];

// Cenário que o cartão mostraria (ou undefined). Exportado para o "Agora" da Início nova (S18).
export function cenarioPrioritario(ctx) {
  return SCENARIOS.find(s => s.check(ctx));
}

// `semTudoEmDia` (S18, Início nova): quando o "Agora" já mostra outra pendência, o "Tudo em
// dia!" sem cenário contradiz a tela — aí o cartão não aparece. Sem a prop, nada muda.
// `solto`: fora da lista do "Agora" (Início antiga).
export default function PriorityAction({ healthResult, coachActions, marketingPayment, botActive, botConfigured, botSilentDays, hasRecentSales, subscription, onOpenPaymentSheet, semTudoEmDia = false, solto = false }) {
  const ctx = { healthResult, coachActions, marketingPayment, botActive, botConfigured, botSilentDays, hasRecentSales, subscription };
  const activeScenario = cenarioPrioritario(ctx);

  if (!activeScenario && semTudoEmDia) return null;

  if (!activeScenario) {
    return <AvisoLinha tom="ok" icone="check_circle" titulo="Tudo em dia!" detalhe="Nada esperando você agora." solto={solto} />;
  }

  const data = activeScenario.render(ctx);
  return (
    <AvisoLinha
      tom={data.tom}
      icone={data.icon}
      titulo={data.title}
      detalhe={data.subtitle}
      acao={data.cta}
      to={data.onPress ? undefined : data.navigateTo}
      onClick={data.onPress ? () => onOpenPaymentSheet?.() : undefined}
      solto={solto}
    />
  );
}
