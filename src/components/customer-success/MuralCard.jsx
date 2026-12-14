// Cartão do Mural do CS (Onda 2). Uma coisa a fazer por cartão: por quê (motivo + prova
// datada), acordo/combinado se houver, e três ações — Chamar no WhatsApp, Registrar,
// Abrir ficha. O cartão inteiro NÃO é link (evita dead click — Clarity mediu 40% de
// cliques mortos no Mural antigo); só o nome linka para a Ficha.
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import MaisAcoesMenu from "@/components/shared/MaisAcoesMenu";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { safeHref } from "@/lib/safeHref";
import { estacionarCsCartao } from "@/entities/csMural";
import { getWhatsAppLink } from "@/lib/whatsappUtils";
import { montarMensagemFranqueado } from "@/lib/mensagemFranqueado";
import { linkFicha, nomeCurto } from "@/lib/networkOverview";
import { registrarEvento } from "@/lib/telemetria";
import {
  MOTIVO_LABEL,
  DESFECHO_LABEL,
  motivoChipClasse,
  linhaVenda,
  linhaAcordo,
  linhaUltimoCombinado,
  linhaVoltou,
  linhaResposta,
  linhaCurta,
  linhaHoje,
  linhaRisco,
  precisaLigar,
  linhaSemResposta,
  motivoDoCartao,
  ehCartaoManual,
  rotuloVoltaEm,
  lerCartaoTrafego,
} from "@/lib/csMural";
import RegistrarSheet from "./RegistrarSheet";
import CartaoAcoesDialog from "./CartaoAcoesDialog";

// motive_key do Mural → motivo do gerador de mensagem (mensagemFranqueado.js). Sem
// correspondência exata cai no texto genérico ("default") — melhor que inventar frase.
const MOTIVO_PARA_MENSAGEM = {
  sem_venda: "sem_venda",
  caiu: "caiu",
  robo_parado: "robo_parado",
  sem_comprar: "stopped_buying",
  sem_verba: "sem_verba",
};

// Cartão de tráfego (01/12/2026, Nelson: "direcionar sem perder tempo"): por quê, a causa que o
// sistema leu nas conversas, até 2 tarefas e a mensagem pronta (o botão do WhatsApp leva ela).
function BlocoTrafego({ t }) {
  return (
    <div className="mt-1 space-y-1.5">
      {t.porque && <p className="text-sm text-ink-2"><span className="font-semibold text-ink">Por quê:</span> {t.porque}</p>}
      {t.viu && <p className="rounded-lg bg-warn-soft px-2.5 py-1.5 text-sm text-ink-2"><span className="font-semibold text-ink">O que o sistema viu:</span> {t.viu}</p>}
      {t.tarefas.length > 0 && (
        <ol className="list-decimal space-y-0.5 pl-5 text-sm text-ink">
          {t.tarefas.map((x) => <li key={x}>{x}</li>)}
        </ol>
      )}
      {t.baloes.length > 0 && (
        <div className="rounded-xl border border-surface-line bg-surface px-3 py-2">
          <p className="mb-1 text-xs font-semibold text-ink-3">Mensagem pronta (o WhatsApp abre com ela; edite antes de enviar)</p>
          {t.baloes.map((b, i) => <p key={i} className="text-sm text-ink [&:not(:last-child)]:mb-1">{b}</p>)}
        </div>
      )}
    </div>
  );
}

// Outro cartão aberto da MESMA unidade, mostrado dentro deste (juntarPorUnidade, 18/11/2026):
// uma linha com o título e o Concluir (04/12/2026: sem Registrar próprio; o Registrar do cartão
// remarca todos os da unidade desde 01/12 e o de dentro teve 2 cliques em 60 dias).
function ExtraDoCartao({ extra, aberto, onMudou, phone }) {
  const [modo, setModo] = useState(null);
  const ev = (n, d) => registrarEvento(n, { detalhe: ["extra", d].filter(Boolean).join("|") });
  const trafego = lerCartaoTrafego(extra);
  const linkTrafego = trafego && phone ? getWhatsAppLink(phone, trafego.mensagem) : null;
  return (
    <div className="mt-1.5 border-l-2 border-surface-line pl-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-ink-2">
          {extra.title || "Outro cartão"}
          {extra.lane === "estacionado" && <span className="text-ink-3"> · estacionado</span>}
        </p>
        {aberto && linkTrafego && (
          <a href={safeHref(linkTrafego)} target="_blank" rel="noopener noreferrer" className={LINK_ACAO} onClick={() => ev("mural_whatsapp", "trafego")}>
            WhatsApp com esta mensagem
          </a>
        )}
        <button type="button" className={`${LINK_ACAO} shrink-0`} onClick={() => { ev("mural_concluir_aberto"); setModo("concluir"); }}>Concluir</button>
      </div>
      {aberto && trafego && <BlocoTrafego t={trafego} />}
      {aberto && !trafego && extra.description && <p className="mt-0.5 line-clamp-3 text-sm text-ink-3">{extra.description}</p>}
      <CartaoAcoesDialog
        modo={modo}
        open={!!modo}
        onOpenChange={(v) => { if (!v) setModo(null); }}
        task={extra}
        onFeito={(m, desfecho) => { ev(`mural_${m || "acao"}_feito`, desfecho); onMudou?.(); }}
      />
    </div>
  );
}

// `compacto` (29/09, pedido do Celso): o cartão fechado mostra só nome, motivo, UMA frase e os
// botões; a seta abre o resto (venda, acordo, combinado, ficha, mais ações). Menos rolagem.
export default function MuralCard({ card, lane, onMudou, compacto = false }) {
  const location = useLocation();
  const [abertoAqui, setAbertoAqui] = useState(null); // null = segue o modo da tela
  const aberto = abertoAqui ?? !compacto;
  const [registrarAberto, setRegistrarAberto] = useState(false);
  const [modoAcao, setModoAcao] = useState(null);

  const nome = nomeCurto(card.franchise_name) || card.franchise_name || "Unidade";
  const linha = linhaVenda(card);
  const acordo = linhaAcordo(card.agreement);
  const combinado = linhaUltimoCombinado(card.last_event);
  const voltou = linhaVoltou(card);
  const resposta = linhaResposta(card);
  const trafego = lerCartaoTrafego(card);
  const motivo = trafego ? "trafego" : motivoDoCartao(card);
  const chipMotivo = trafego ? "Tráfego" : MOTIVO_LABEL[motivo] || null;
  // 04/12/2026: a verba não paga aparece em todo cartão da unidade, não só no de motivo "Sem verba"
  // (um cartão por unidade: quem já tem cartão aberto não ganha outro). Vem dos alarmes vivos.
  const verbaPendente = motivo !== "sem_verba" && (card.alarms || []).some((a) => String(a).startsWith("Verba de") && !String(a).includes("(tem acordo)"));
  const hoje = linhaHoje(card);
  const risco = linhaRisco(card);
  const ligar = !["resolvidos", "com_nelson"].includes(lane) && precisaLigar(card);
  // Com o Nelson por acordo "*" (não por escalada): o Celso vê por quê, sem abrir o cartão.
  const acordoNelson = lane === "com_nelson" && !card.escalated_at && card.agreement?.signal_key === "*" ? acordo : null;
  // Telemetria do Mural (10/11/2026): nunca nome nem telefone; só raia e motivo.
  const evento = (nomeEvento, extra) => registrarEvento(nomeEvento, { detalhe: [lane, motivo, extra].filter(Boolean).join("|") });

  const mensagem = trafego?.mensagem || montarMensagemFranqueado({
    // o mesmo motivo do chip (revisão de 10/11): manual da Limeira abre a mensagem de "sem venda"
    motivo: MOTIVO_PARA_MENSAGEM[motivo] || "default",
    nome: card.owner_name,
    franchiseName: card.franchise_name,
    dias: card.days_since_last_sale,
    // mês da verba: o Mural não traz; o do calendário em SP serve (nos últimos 5 dias o alvo é o seguinte, raro aqui)
    mes: card.marketing_month || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date()),
  });
  const linkWhats = card.phone ? getWhatsAppLink(card.phone, mensagem) : null;
  const { to: toFicha, state: stateFicha } = linkFicha(card.franchise_id, {
    from: location.pathname + location.search,
    label: "Mural do CS",
  });

  const somenteLeitura = lane === "resolvidos";
  // Tarefa geral (sem unidade): não há ficha nem telefone para onde levar.
  const temUnidade = !!card.franchise_id;
  // Cartão manual (criado pelo QuickAddCard) ou sem motive_evidence (não veio do
  // diagnóstico automático): sem isto, um cartão manual COM unidade mostrava só o nome
  // da unidade + chip — o título/descrição que o CS digitou sumia.
  const ehManual = ehCartaoManual(card) || !card.motive_evidence;

  const retomar = async () => {
    try {
      evento("mural_retomar");
      await estacionarCsCartao(card.id, null, null);
      toast.success("Cartão retomado.");
      onMudou?.();
    } catch (e) {
      toast.error(safeErrorMessage(e, "Não foi possível retomar o cartão."));
    }
  };

  // "Vai para o Nelson" saiu do "Mais ações" (10/11/2026, D4): 0 usos em 6 semanas e o menu só
  // aparece com o cartão aberto, mas o Celso trabalha no modo compacto.
  const podeIrAoNelson = !somenteLeitura && lane !== "com_nelson";
  const abrirAcao = (modo) => { evento(`mural_${modo}_aberto`); setModoAcao(modo); };
  const acoes = [
    linkWhats && !trafego && { label: "WhatsApp da franqueada", icon: "chat", onClick: () => { evento("mural_whatsapp"); window.open(safeHref(linkWhats), "_blank", "noopener"); } },
    podeIrAoNelson && { label: "Vai para o Nelson", icon: "arrow_forward", onClick: () => abrirAcao("nelson") },
    !somenteLeitura && { label: "Concluir", icon: "check_circle", onClick: () => abrirAcao("concluir") },
    !somenteLeitura && lane !== "estacionado" && { label: "Estacionar (pausar até uma data)", icon: "schedule", onClick: () => abrirAcao("estacionar") },
    lane === "estacionado" && { label: "Retomar agora", icon: "play_circle", onClick: retomar },
  ].filter(Boolean);

  return (
    <div className={aberto ? CARTAO : "rounded-2xl border border-surface-line bg-white px-4 py-3"}>
      <div className="flex items-start justify-between gap-2">
        {temUnidade ? (
          <Link to={toFicha} state={stateFicha} onClick={() => evento("mural_ficha_aberta", "nome")} className="font-plus-jakarta text-base font-bold text-ink hover:underline">
            {nome}
          </Link>
        ) : (
          <h3 className="font-plus-jakarta text-base font-bold text-ink">{card.title || "Tarefa geral"}</h3>
        )}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          {ligar && (
            <span
              title="A unidade não respondeu a mensagem no prazo que você marcou: troque a mensagem por ligação."
              className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded-full border border-warn/40 bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn-ink"
            >
              <MaterialIcon icon="call" size={14} aria-hidden="true" />
              Ligar · {linhaSemResposta(card)}
            </span>
          )}
          {chipMotivo && (
            <span className={`min-h-6 shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${motivoChipClasse(motivo)}`}>
              {chipMotivo}
            </span>
          )}
          {verbaPendente && !somenteLeitura && (
            <span className={`min-h-6 shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${motivoChipClasse("sem_verba")}`}>
              Sem verba
            </span>
          )}
          <button
            type="button"
            onClick={() => { if (!aberto) evento("mural_cartao_aberto"); setAbertoAqui(!aberto); }}
            aria-expanded={aberto}
            aria-label={aberto ? "Fechar detalhes" : "Ver detalhes"}
            className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-3 hover:bg-surface"
          >
            <MaterialIcon icon={aberto ? "expand_less" : "expand_more"} size={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      {!aberto && trafego && card.title && <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-ink">{card.title}</p>}
      {!aberto && !trafego && (hoje || linhaCurta(card)) && (
        <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-ink">{hoje || linhaCurta(card)}</p>
      )}
      {aberto && hoje && <p className="mt-1 line-clamp-2 text-sm font-semibold text-ink">{hoje}</p>}
      {risco && !somenteLeitura && <p className="mt-0.5 text-sm font-semibold text-err">{risco}</p>}
      {voltou && <p className="mt-0.5 text-sm text-ink-2">{voltou}</p>}
      {!aberto && acordoNelson && <p className="mt-0.5 line-clamp-2 text-sm text-ink-3">{acordoNelson}</p>}
      {!aberto && lane === "esperando" && card.next_at && <p className="mt-0.5 text-sm font-semibold text-ink-2">{rotuloVoltaEm(card.next_at)}</p>}

      {aberto && (<>

      {trafego && (
        <div className="mt-1">
          {card.title && <p className="text-sm font-semibold text-ink">{card.title}</p>}
          <BlocoTrafego t={trafego} />
        </div>
      )}
      {!trafego && temUnidade && ehManual && card.top_motivo_texto && (
        <p className="mt-1 text-sm font-semibold text-err">{card.top_motivo_texto}</p>
      )}
      {!trafego && temUnidade && ehManual && (card.title || card.description) && (
        <div className="mt-1">
          {card.title && <p className="text-sm font-semibold text-ink">{card.top_motivo_texto ? `Cartão: ${card.title}` : card.title}</p>}
          {card.description && <p className="text-sm text-ink-3 line-clamp-3">{card.description}</p>}
        </div>
      )}

      {linha && <p className="mt-1 text-sm text-ink-2">{linha}</p>}
      {card.motive_evidence && <p className="mt-1 text-sm text-ink-2">{hoje ? "Abriu: " : ""}{card.motive_evidence}</p>}
      {acordo && <p className="mt-1 text-sm text-ink-3">{acordo}</p>}
      {resposta && <p className="mt-1 line-clamp-2 text-sm text-ink-2">{resposta}</p>}
      {combinado && <p className="mt-1 text-sm text-ink-3">{combinado}</p>}
      {lane === "esperando" && card.next_at && <p className="mt-1 text-sm font-semibold text-ink-2">{rotuloVoltaEm(card.next_at)}</p>}
      {lane === "resolvidos" && card.closed_reason && (
        <p className="mt-1 text-sm text-ink-3">
          {card.closed_reason === "resolveu_sozinho" ? "Resolveu sozinho — motivo sumiu sem toque" : `Fechado: ${DESFECHO_LABEL[card.closed_reason] || card.closed_reason}`}
        </p>
      )}
      {lane === "com_nelson" && card.escalated_note && <p className="mt-1 text-sm text-ink-3">"{card.escalated_note}"</p>}
      {lane === "estacionado" && card.parked_reason && <p className="mt-1 text-sm text-ink-3">Estacionado: {card.parked_reason}</p>}
      </>)}

      {(card.extras || []).map((x) => (
        <ExtraDoCartao key={x.id} extra={x} aberto={aberto} onMudou={onMudou} phone={card.phone} />
      ))}

      {!somenteLeitura && (
        <div className={`${aberto ? "mt-3" : "mt-2"} flex flex-wrap items-center gap-2`}>
          {trafego && linkWhats && (
            <a
              href={safeHref(linkWhats)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => evento("mural_whatsapp")}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-ok-ink px-3 text-sm font-semibold text-white hover:bg-ok-ink/90"
            >
              <MaterialIcon icon="chat" size={18} aria-hidden="true" />
              WhatsApp com a mensagem
            </a>
          )}
          <button
            type="button"
            onClick={() => { evento("mural_registrar_aberto"); setRegistrarAberto(true); }}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            <MaterialIcon icon="edit" size={18} aria-hidden="true" />
            Registrar
          </button>
          {temUnidade && (
            <Link
              to={toFicha}
              state={stateFicha}
              onClick={() => evento("mural_ficha_aberta", "botao")}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink-2 hover:bg-surface"
            >
              <MaterialIcon icon="storefront" size={18} aria-hidden="true" />
              Ficha
            </Link>
          )}
          {!temUnidade || card.phone ? null : (
            <Link to={toFicha} state={stateFicha} className={LINK_ACAO}>Cadastrar telefone →</Link>
          )}
          {acoes.length > 0 && <MaisAcoesMenu actions={acoes} rotulo="Mais" />}
        </div>
      )}

      <RegistrarSheet
        open={registrarAberto}
        onOpenChange={setRegistrarAberto}
        franchiseId={card.franchise_id}
        taskId={card.id}
        nomeUnidade={nome}
        onSalvo={(resultado, { nextAt, outcome } = {}) => {
          const seguidas = Number(resultado?.sem_resposta_seguidas) || 0;
          evento("mural_registrado", outcome);
          if (resultado?.lane === "com_nelson" && seguidas >= 4) {
            toast.success(`Conversa registrada. ${seguidas}º "sem resposta" seguido: o cartão foi para o Nelson.`);
          } else if (seguidas >= 3) {
            toast.success(`Conversa registrada. ${seguidas}º "sem resposta" seguido: da próxima vez, ligue.`);
          } else {
            toast.success(resultado?.lane === "estacionado" && nextAt
              ? `Conversa registrada. O cartão sai da lista até ${rotuloVoltaEm(nextAt).replace("volta em ", "")}.`
              : "Conversa registrada.");
          }
          onMudou?.();
        }}
      />
      <CartaoAcoesDialog
        modo={modoAcao}
        open={!!modoAcao}
        onOpenChange={(v) => { if (!v) setModoAcao(null); }}
        task={card}
        juntos={modoAcao === "concluir" ? card.extras || [] : []}
        onFeito={(modo, desfecho) => { evento(`mural_${modo || "acao"}_feito`, desfecho); onMudou?.(); }}
      />
    </div>
  );
}
