import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { estacionarCsCartao } from "@/entities/csMural";
import { invalidarCs } from "@/hooks/useCsMural";
import { useAuth } from "@/lib/AuthContext";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import {
  DESFECHO_LABEL,
  assuntoDoCartao,
  cartoesGuardados,
  conduzidaPeloNelson,
  dataDDMM,
  deveLigar,
  linhaAcordo,
  linhaOrientacao,
  linhaResposta,
  linhaSemResposta,
  linhaVoltou,
  raiaDoCartao,
  respostaEmPartes,
  rotuloVoltaEm,
  unidadeParada,
} from "@/lib/csMural";

function Aviso({ tom = "neutro", children }) {
  const cor = tom === "warn" ? "bg-warn-soft text-warn-ink" : tom === "ok" ? "bg-ok-soft text-ok-ink" : "bg-surface text-ink-2";
  return <p className={`rounded-xl px-3.5 py-2.5 text-sm ${cor}`}>{children}</p>;
}

// Guardado para uma data: volta sozinho nela, ou antes por aqui. `porque`: a causa escrita nele, quando a unidade está parada.
function Guardado({ card, titulo, porque = null }) {
  const queryClient = useQueryClient();
  const [voltando, setVoltando] = useState(false);
  const retomar = async () => {
    setVoltando(true);
    try {
      await estacionarCsCartao(card.id, null, null);
      toast.success("Voltou para a fila de hoje.");
      await invalidarCs(queryClient, card.franchise_id);
    } catch (e) {
      toast.error(safeErrorMessage(e, "Não foi possível retomar o cartão."));
    } finally {
      setVoltando(false);
    }
  };
  return (
    <div className="rounded-xl bg-surface px-3.5 py-1 text-sm text-ink-2">
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p className="min-w-0 flex-1 basis-56 py-1.5">
        {titulo && <strong className="font-semibold text-ink">{titulo}: </strong>}
        {card.parked_reason || "Guardado"} · {rotuloVoltaEm(card.next_at || card.parked_until)}
      </p>
      <button type="button" onClick={retomar} disabled={voltando} className="min-h-10 font-semibold text-brand-dark hover:underline disabled:opacity-60">
        {voltando ? "Voltando…" : "Falar agora"}
      </button>
    </div>
    {porque && <p className="pb-1.5">{porque}</p>}
    </div>
  );
}

/** Os outros cartões da unidade que ficam fora da conversa de hoje: guardados para uma data ou com o Nelson. */
function OutrosDaUnidade({ card }) {
  const { user } = useAuth();
  return cartoesGuardados(card).map((c) =>
    c.lane === "estacionado"
      ? <Guardado key={c.id} card={c} titulo={assuntoDoCartao(c).titulo} porque={unidadeParada(card) ? assuntoDoCartao(c).porque : null} />
      // para o admin a pergunta já aparece em "Decisões para você"
      : user?.role === "admin" && c.escalated_at ? null
        : <Aviso key={c.id}><strong>{assuntoDoCartao(c).titulo}:</strong> com o Nelson{c.escalated_at ? ` desde ${dataDDMM(c.escalated_at)}` : ""}{c.escalated_note ? `: ${c.escalated_note}` : ""}</Aviso>);
}

// O que mudou desde a última vez, em uma linha por vez (a primeira que valer). Mural e Ficha.
function Situacao({ card }) {
  const raia = raiaDoCartao(card);
  const resposta = linhaResposta(card);
  if (raia === "resolvidos") return <Aviso>Resolvido em {dataDDMM(card.resolved_at)}{card.closed_reason && card.closed_reason !== "resolvido" ? ` (${(DESFECHO_LABEL[card.closed_reason] || card.closed_reason).toLowerCase()})` : ""}. Registrar uma conversa nova abre outro cartão.</Aviso>;
  if (raia === "com_nelson") return <Aviso>Com o Nelson desde {dataDDMM(card.escalated_at)}: {card.escalated_note}</Aviso>;
  if (resposta) {
    const r = respostaEmPartes(resposta);
    return <Aviso tom="ok">{r ? <><strong>{r.quem} respondeu em {r.quando}:</strong> {r.texto}</> : resposta}</Aviso>;
  }
  const orientacao = linhaOrientacao(card);
  if (raia === "falar_hoje" && orientacao) return <Aviso tom="ok"><strong>O Nelson respondeu:</strong> {orientacao}</Aviso>;
  if (deveLigar(card)) return <Aviso tom="warn"><strong>Ligue em vez de mandar mensagem:</strong> {linhaSemResposta(card)}.</Aviso>;
  if (raia === "estacionado") return <Guardado card={card} />;
  if (raia === "esperando") return <Aviso>Esperando resposta, {rotuloVoltaEm(card.next_at)}.</Aviso>;
  const voltou = linhaVoltou(card);
  return voltou ? <Aviso>{voltou}</Aviso> : null;
}

// O dono conduz a unidade: vem antes de tudo, para ninguém cobrar o que já está acertado.
function Acordo({ acordo }) {
  if (!conduzidaPeloNelson(acordo) || !linhaAcordo(acordo)) return null;
  return <Aviso tom="warn"><strong>O Nelson conduz esta unidade, não cobre:</strong> {linhaAcordo(acordo)}</Aviso>;
}

/** `semPrincipal`: a pergunta do cartão já aparece em "Decisões para você". `acordo`: para a Ficha sem cartão aberto. */
export default function SituacaoCartao({ card, acordo = null, semPrincipal = false }) {
  const vale = card?.agreement || acordo;
  if (!card) return vale ? <Acordo acordo={vale} /> : null;
  return (
    <div className="space-y-2 empty:hidden">
      <Acordo acordo={vale} />
      {!semPrincipal && <Situacao card={card} />}
      <OutrosDaUnidade card={card} />
    </div>
  );
}
