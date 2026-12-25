// Lógica pura da trilha "Primeiros passos" (16/09/2026). Junta:
//   - conteúdo estático dos 5 passos (journeySteps.js);
//   - "estado atual" calculado NA HORA a partir de franchise/config (fiscal, cardápio,
//     vendedor) — nunca gravado;
//   - "marcos com data" que vêm da RPC get_onboarding_facts (entities/all.js);
//   - itens que a Maxi marca, salvos em `items` (jsonb de onboarding_checklists), com data
//     quando o valor é string ISO. As confirmações p_* da franqueada saíram em 24/12/2026: o que
//     já está gravado fica no banco e a trilha ignora.
//
// Zero I/O aqui — quem chama busca franchise/config/facts/items e passa prontos.
// Testado com unidades reais (Santa Isabel, Uberaba, Itapevi, SP20): ver
// onboardingJourney.test.mjs. Ver CLAUDE.md raiz do dashboard, "Primeiros passos".
import { missingFiscalFields } from "./fiscalFields.js";
import { etapasVendedor } from "./vendedorCompleteness.js";
import { textoPrazoDoPedido } from "./cicloPedido.js";
import { linkWhatsAppMaxi } from "./contatoMaxi.js";
import { JOURNEY_STEPS } from "../components/onboarding/journeySteps.js";

// Itens que só a equipe Maxi marca — o banco preserva o valor deles se a franqueada
// mandar outro (mesma trava que já existia para os CHAVES_MAXI do onboarding antigo).
export const CHAVES_MAXI_V2 = JOURNEY_STEPS.flatMap((passo) => (passo.maxi || []).map((m) => m.id));

// Migração: só os 3 itens da Maxi que SEMPRE foram reais (alguém marcava de fato) viram
// legado. '1-1'/'1-2' (Passo 1 antigo) eram "automáticos" que nunca ninguém marcou de
// verdade — não migram (ver CLAUDE.md, ponto cego 3 do plano de Primeiros Passos).
const LEGADO_MAXI = { maxi_grupo: "4-4", maxi_redes: "8-1" };

// O que o sistema já sabe que a Maxi fez, sem ninguém marcar (24/12/2026): das 7 unidades novas que já vendem,
// 6 tinham campanha no ar e nenhuma tinha o item marcado: todas liam "Com a Maxi".
function sinaisDaMaxi({ config, anuncioDesde }) {
  return { maxi_redes: Boolean(config?.facebook_page_id), maxi_anuncios: anuncioDesde || false };
}

export const PEDIDO_ATRASADO = {
  titulo: "Seu pedido ainda não chegou?",
  texto: "O prazo de 10 dias já passou. Fale com a Maxi para saber o dia da entrega.",
};
const MENSAGEM_PEDIDO_ATRASADO = "Olá! Meu primeiro pedido no app ainda não chegou. Pode me dizer o dia da entrega?";

// Sinais que o sistema já sabe responder sozinho — recalculados a cada chamada, nunca
// persistidos (é o que evita o "marcado automaticamente nunca volta atrás" do antigo).
function calcularSinais({ franchise, config, facts }) {
  const f = facts || {};
  return {
    fiscal: missingFiscalFields(franchise, config).length === 0,
    cardapio: Boolean(f.has_catalog || config?.catalog_image_url),
    vendedor: etapasVendedor(config).completo,
    robo_respondeu: Boolean(f.first_bot_reply_at),
    pedido_enviado: Boolean(f.first_order_at),
    pedido_entregue: Boolean(f.first_delivered_at || f.stock_now),
    primeira_venda: Boolean(f.first_sale_at),
    cardapio_digital: Boolean(config?.cardapio_digital_ativo && config?.cardapio_link_bio_em),
  };
}

function montarTarefa({ varianteSoBio, ...tarefaDef }, { sinais, config }) {
  if (tarefaDef.tipo !== "auto") return { ...tarefaDef, feita: null };
  const tarefa = { ...tarefaDef, feita: Boolean(sinais[tarefaDef.id]) };
  if (varianteSoBio && !tarefa.feita && config?.cardapio_digital_ativo) {
    const { rotulo, ...textos } = varianteSoBio;
    const [primeiro, ...resto] = tarefa.destinos;
    return { ...tarefa, ...textos, destinos: [{ ...primeiro, rotulo }, ...resto] };
  }
  return tarefa;
}

function montarMaxi(itemDef, items, sinais) {
  const direto = items?.[itemDef.id];
  if (direto) {
    return { ...itemDef, feito: true, feitoEm: typeof direto === "string" ? direto : null, legado: false };
  }
  const chaveLegada = LEGADO_MAXI[itemDef.id];
  if (chaveLegada && items?.[chaveLegada]) {
    return { ...itemDef, feito: true, feitoEm: null, legado: true };
  }
  const sinal = sinais[itemDef.id];
  if (sinal) {
    // automatico = quem marcou foi o dado: a caixa da equipe não desmarca.
    return { ...itemDef, feito: true, feitoEm: typeof sinal === "string" ? sinal : null, legado: false, automatico: true };
  }
  return { ...itemDef, feito: false, feitoEm: null, legado: false };
}

/**
 * @param {object} args
 * @param {object} args.franchise  linha de `franchises`
 * @param {object} args.config     linha de `franchise_configurations`
 * @param {object} args.facts      retorno de getOnboardingFacts (RPC get_onboarding_facts)
 * @param {object} args.items      `onboarding_checklists.items` (o que a Maxi marca, com o legado)
 * @param {string} [args.anuncioDesde]  quando a 1ª campanha subiu (marketing_payments.campaign_raised_at)
 * @param {Date} [args.hoje]
 */
export function montarJornada({ franchise, config, facts, items, anuncioDesde, hoje } = {}) {
  const sinais = calcularSinais({ franchise, config, facts });
  const itensSalvos = items || {};
  const daMaxi = sinaisDaMaxi({ config, anuncioDesde });

  const passos = JOURNEY_STEPS.map((passoDef) => {
    const tarefas = passoDef.tarefas.map((t) => montarTarefa(t, { sinais, config }));
    const maxi = (passoDef.maxi || []).map((m) => montarMaxi(m, itensSalvos, daMaxi));

    const contadas = tarefas.filter((t) => t.tipo === "auto");
    const feitas = contadas.filter((t) => t.feita).length;
    const total = contadas.length;
    const pronto = total > 0 ? feitas === total : true;

    return { id: passoDef.id, numero: passoDef.numero, titulo: passoDef.titulo, pronto, feitas, total, tarefas, maxi };
  });

  const passoAtual = passos.find((p) => !p.pronto) || null;
  let agora = null;
  if (passoAtual) {
    const tarefaAgora = passoAtual.tarefas.find(
      (t) => t.tipo === "auto" && !t.feita
    );
    if (tarefaAgora) {
      agora = {
        passoId: passoAtual.id,
        passoNumero: passoAtual.numero,
        tarefaId: tarefaAgora.id,
        titulo: tarefaAgora.titulo,
        resumo: tarefaAgora.resumo,
        texto: tarefaAgora.texto,
        destinos: tarefaAgora.destinos,
        espera: Boolean(tarefaAgora.espera),
      };
      if (agora.espera) {
        // A tela repetia "em até 10 dias" depois do prazo vencido (3 das 4 unidades que pediram desde 29/11
        // esperaram de 12 a 16 dias). Passou = o texto e o botão viram falar com a Maxi.
        agora.atrasou = Boolean(facts?.first_order_at) && !textoPrazoDoPedido(facts.first_order_at, hoje);
        const whatsapp = agora.atrasou && linkWhatsAppMaxi(MENSAGEM_PEDIDO_ATRASADO);
        if (whatsapp) agora.destinos = [{ tipo: "whatsapp", href: whatsapp, rotulo: "Falar com a Maxi" }];
      }
    }
  }

  const prontos = passos.filter((p) => p.pronto).length;
  const totalContadas = passos.reduce((soma, p) => soma + p.total, 0);
  const feitasContadas = passos.reduce((soma, p) => soma + p.feitas, 0);
  const completo = passos.every((p) => p.pronto);
  const porcentagem = totalContadas > 0 ? Math.round((feitasContadas / totalContadas) * 100) : 100;

  const avisos = [];
  if (facts?.first_sale_at && !facts?.first_sale_with_contact_at) {
    avisos.push("Vincule o cliente nas próximas vendas para a lista Quem chamar hoje funcionar.");
  }

  return { passos, agora, prontos, total: 5, completo, porcentagem, avisos };
}

// Uma linha com o que ela ganha ao terminar o passo atual. Só diz o que o app faz de fato,
// sem prometer venda nem data.
export function proximoGanho(jornada) {
  const passo = jornada?.passos?.find((p) => p.id === jornada.agora?.passoId);
  if (!passo) return "";
  const faltam = passo.total - passo.feitas;
  if (passo.id === "dados") return "Depois disso, você já faz o seu primeiro pedido.";
  if (passo.id === "pedido") return "Depois disso, a fábrica separa o seu primeiro estoque.";
  if (passo.id === "robo") return faltam === 1 ? "Falta 1 tarefa para o robô atender." : `Faltam ${faltam} tarefas para o robô atender.`;
  if (passo.id === "espaco") return "Com o estoque no freezer, você já pode vender.";
  if (faltam > 1) return `Faltam ${faltam} tarefas para completar os primeiros passos.`;
  return "Falta 1 tarefa para completar os primeiros passos.";
}
