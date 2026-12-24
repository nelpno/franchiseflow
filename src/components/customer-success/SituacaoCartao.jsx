import {
  DESFECHO_LABEL,
  dataDDMM,
  linhaOrientacao,
  linhaResposta,
  linhaSemResposta,
  linhaVoltou,
  precisaLigar,
  raiaDoCartao,
  respostaEmPartes,
  rotuloVoltaEm,
} from "@/lib/csMural";

function Aviso({ tom = "neutro", children }) {
  const cor = tom === "warn" ? "bg-warn-soft text-warn-ink" : tom === "ok" ? "bg-ok-soft text-ok-ink" : "bg-surface text-ink-2";
  return <p className={`rounded-xl px-3.5 py-2.5 text-sm ${cor}`}>{children}</p>;
}

// O que mudou desde a última vez, em uma linha por vez (a primeira que valer). Mural e Ficha.
export default function SituacaoCartao({ card }) {
  if (!card) return null;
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
  if (raia === "falar_hoje" && precisaLigar(card)) return <Aviso tom="warn"><strong>Ligue em vez de mandar mensagem:</strong> {linhaSemResposta(card)}.</Aviso>;
  if (raia === "estacionado") return <Aviso>{card.parked_reason || "Causa conhecida"} · {rotuloVoltaEm(card.next_at || card.parked_until)}</Aviso>;
  if (raia === "esperando") return <Aviso>Esperando resposta, {rotuloVoltaEm(card.next_at)}.</Aviso>;
  const voltou = linhaVoltou(card);
  return voltou ? <Aviso>{voltou}</Aviso> : null;
}
