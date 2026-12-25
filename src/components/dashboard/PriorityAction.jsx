import { useEffect } from "react";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { classifySubscription, SITUACAO } from "@/lib/subscriptionStatus";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { mesAlvoMarketing, marketingDoMesAlvo } from "@/lib/inicioMes";
import { nomesResumidos } from "@/lib/campeoes";
import { nomeCurtoProduto } from "@/lib/customerActions";
import { textoCorte } from "@/lib/cicloPedido";
import { registrarEvento } from "@/lib/telemetria";
import { formatBRLInteger } from "@/lib/formatters";
import { verbaMinima } from "@/lib/pagamentos";

// Exibição contada uma vez por aviso, por abertura do app. Sem nome de produto: só o tipo e quantos.
const jaVistos = new Set();
const DE_ESTOQUE = ["estoque", "reposicao", "conferir_estoque"];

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
    // Os que ela mais vende e estão zerados, sem pedido a caminho (lib/campeoes.js). Voltou em 24/12/2026: o aviso
    // antigo existia aqui e nunca aparecia, porque ninguém passava os números.
    key: "estoque",
    check: ({ avisoEstoque }) => avisoEstoque?.tipo === "acabaram",
    render: ({ avisoEstoque }) => ({
      icon: "inventory_2",
      title: `${avisoEstoque.itens.length} dos produtos que você mais vende acabaram`,
      subtitle: `${nomesResumidos(avisoEstoque.itens, nomeCurtoProduto)}. O pedido ${textoCorte()}.`,
      cta: "Repor",
      navigateTo: "/Gestao?tab=reposicao",
      tom: "atencao",
    }),
  },
  {
    key: "reposicao",
    check: ({ avisoEstoque }) => avisoEstoque?.tipo === "sem_pedido",
    render: ({ avisoEstoque }) => ({
      icon: "local_shipping",
      title: `Faz ${avisoEstoque.dias} dias que chegou seu último pedido`,
      subtitle: `O próximo ${textoCorte()}.`,
      cta: "Pedir",
      navigateTo: "/Gestao?tab=reposicao",
      tom: "atencao",
    }),
  },
  {
    // Vendeu depois de zerar: o produto existe, o número do app é que está errado.
    key: "conferir_estoque",
    check: ({ avisoEstoque }) => avisoEstoque?.tipo === "conferir",
    render: ({ avisoEstoque }) => ({
      icon: "inventory_2",
      title: "Confira o estoque",
      subtitle: `${nomesResumidos(avisoEstoque.itens, nomeCurtoProduto)}: zerado no app, mas você vendeu depois disso.`,
      cta: "Conferir",
      navigateTo: "/Gestao?tab=estoque&nivel=zerado",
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
    render: ({ marketingPayment, franchise }) => {
      const m = marketingDoMesAlvo(marketingPayment);
      const alvo = mesAlvoMarketing();
      const mes = format(alvo, "MMMM", { locale: ptBR });
      const recusada = m?.status === "rejected";
      return {
        icon: "campaign",
        title: recusada ? `Verba do anúncio de ${mes} recusada` : `Verba do anúncio de ${mes}`,
        subtitle: recusada
          ? m.rejection_reason || "Confira o comprovante e reenvie."
          : `Vale para ${mes} inteiro, mínimo de ${formatBRLInteger(verbaMinima(franchise, format(alvo, "yyyy-MM")))}`,
        cta: recusada ? "Corrigir" : "Registrar",
        navigateTo: "/Marketing?ir=verba",
        tom: "maxi",
      };
    },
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
export default function PriorityAction({ franchise, avisoEstoque, marketingPayment, botActive, botConfigured, botSilentDays, hasRecentSales, subscription, onOpenPaymentSheet, semTudoEmDia = false, solto = false }) {
  const ctx = { franchise, avisoEstoque, marketingPayment, botActive, botConfigured, botSilentDays, hasRecentSales, subscription };
  const activeScenario = cenarioPrioritario(ctx);

  const deEstoque = DE_ESTOQUE.includes(activeScenario?.key);
  const detalhe = deEstoque ? `${activeScenario.key} ${avisoEstoque.itens?.length ?? avisoEstoque.dias}` : null;
  useEffect(() => {
    if (!detalhe || jaVistos.has(detalhe)) return;
    jaVistos.add(detalhe);
    registrarEvento("aviso_estoque_visto", { detalhe });
  }, [detalhe]);

  if (!activeScenario && semTudoEmDia) return null;

  if (!activeScenario) {
    return <AvisoLinha tom="ok" icone="check_circle" titulo="Tudo em dia!" detalhe="Nada esperando você agora." solto={solto} />;
  }

  const data = activeScenario.render(ctx);
  const linha = (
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
  if (!deEstoque) return linha;
  return <div onClickCapture={() => registrarEvento("aviso_estoque_tocado", { detalhe })}>{linha}</div>;
}
