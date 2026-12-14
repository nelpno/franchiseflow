// Pauta do dia do Mural do CS (07/12/2026, Nelson: "direcionar o Celso para o que fazer e com quem
// falar, sem perder tempo de procurar"). Até 8 unidades de "Falar hoje", uma por linha, com quem
// falar, os assuntos juntos, o último combinado e a mensagem pronta para copiar (ele manda pelo
// celular: o botão WhatsApp do cartão teve 0 cliques em 60 dias). Regra em montarPauta (lib/csMural).
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { H3_CARTAO } from "@/components/shared/adminUi";
import { formatPhone } from "@/lib/whatsappUtils";
import { montarMensagemFranqueado } from "@/lib/mensagemFranqueado";
import { linkFicha, nomeCurto } from "@/lib/networkOverview";
import { registrarEvento } from "@/lib/telemetria";
import {
  montarPauta,
  assuntosDaUnidade,
  linhaUltimoCombinado,
  linhaVoltou,
  linhaResposta,
  linhaRisco,
  precisaLigar,
  linhaSemResposta,
  motivoDoCartao,
  lerCartaoTrafego,
  rotuloVoltaEm,
} from "@/lib/csMural";
import RegistrarSheet from "./RegistrarSheet";

// Pedido em lote do Nelson (cartão manual com o mesmo título em várias unidades): a frase que o
// Celso manda. Fora daqui, a mensagem vem do motivo do cartão (mensagemFranqueado.js).
const MENSAGEM_LOTE = {
  "Oferecer o cardápio digital":
    "Seu cardápio digital já está pronto no app, é só ligar em Cardápio digital. Quer que eu te ajude agora?",
  "Preencher o prazo de entrega no Meu robô":
    "Quando o cliente pergunta em quanto tempo chega, o robô hoje só fala a janela do dia. Se você entrega em até um tempo depois do pedido, dá para marcar no Meu robô, em Entrega. Te ajudo?",
  "Sem pedido na fábrica há mais de 5 semanas":
    "Faz umas semanas do último pedido à fábrica. Como está o estoque aí? Posso te ajudar a montar o próximo?",
  "Parar de mandar a mesma mensagem para muitos clientes":
    "Mandar a mesma mensagem para muitos clientes no mesmo dia pode bloquear o número da unidade. Link e arte vão na bio, no status e na resposta para quem chamar. Para cliente antigo, um por vez e com mensagem pessoal, combinado?",
  "Tocar Recebido nas vendas pagas na entrega":
    "Tem venda paga na entrega ainda como a receber no app. Quando receber, é só tocar em Recebido na venda, assim o caixa fica certo.",
};
const MOTIVO_PARA_MENSAGEM = { sem_venda: "sem_venda", caiu: "caiu", robo_parado: "robo_parado", sem_comprar: "stopped_buying", sem_verba: "sem_verba" };

function mensagemDaUnidade(card) {
  const trafego = lerCartaoTrafego(card);
  if (trafego?.mensagem) return trafego.mensagem;
  const primeiro = String(card.owner_name || "").trim().split(/\s+/)[0];
  const oi = primeiro ? `Oi, ${primeiro}!` : "Oi!";
  const lote = MENSAGEM_LOTE[String(card.title || "").trim()];
  const base = lote
    ? `${oi} ${lote}`
    : montarMensagemFranqueado({
        motivo: MOTIVO_PARA_MENSAGEM[motivoDoCartao(card)] || "default",
        nome: card.owner_name,
        franchiseName: card.franchise_name,
        dias: card.days_since_last_sale,
        mes: card.marketing_month || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date()),
      });
  const outras = (card.extras || []).map((x) => MENSAGEM_LOTE[String(x.title || "").trim()]).filter(Boolean);
  return [base, ...outras.map((t) => `Outra coisa: ${t}`)].join("\n\n");
}

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

function ItemPauta({ card, n, onMudou }) {
  const location = useLocation();
  const [registrar, setRegistrar] = useState(false);
  const [verMsg, setVerMsg] = useState(false);
  const nome = nomeCurto(card.franchise_name) || card.franchise_name || "Unidade";
  const assuntos = assuntosDaUnidade(card).map((a) => String(a).replace(/^Hoje:\s*/, "").replace(/^([-+]?\d+%)/, "Venda $1"));
  const combinado = linhaUltimoCombinado(card.last_event);
  const voltou = linhaVoltou(card);
  const resposta = linhaResposta(card);
  const risco = linhaRisco(card);
  const ligar = precisaLigar(card);
  const mensagem = mensagemDaUnidade(card);
  const telefone = card.phone ? formatPhone(card.phone) : null;
  const { to, state } = linkFicha(card.franchise_id, { from: location.pathname + location.search, label: "Mural do CS" });
  const ev = (nomeEv) => registrarEvento(nomeEv, { detalhe: ligar ? "ligar" : "mensagem" });

  return (
    <li className="flex gap-3 py-4 first:pt-1">
      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">{n}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-plus-jakarta text-base font-bold text-ink">{nome}</span>
          {ligar && (
            <span className="inline-flex items-center gap-1 rounded-full border border-warn/40 bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn-ink">
              <MaterialIcon icon="call" size={14} aria-hidden="true" /> Ligar · {linhaSemResposta(card)}
            </span>
          )}
          {risco && <span className="text-sm font-semibold text-err">{risco}</span>}
        </div>
        <p className="text-sm text-ink-2">
          {card.owner_name ? <>Falar com <strong className="text-ink">{card.owner_name}</strong></> : "Falar com a unidade"}
          {telefone && <> · <a href={`tel:${String(card.phone).replace(/\D/g, "")}`} className="hover:underline">{telefone}</a></>}
        </p>
        <ul className="mt-1 space-y-0.5 text-sm text-ink">
          {assuntos.map((a, i) => <li key={`${i}-${a}`} className="flex gap-1.5"><span className="text-ink-3" aria-hidden="true">•</span><span className="min-w-0">{a}</span></li>)}
        </ul>
        {voltou && <p className="mt-1 text-sm text-ink-2">{voltou}</p>}
        {resposta && <p className="mt-1 line-clamp-2 text-sm text-ink-2">{resposta}</p>}
        {combinado && <p className="mt-1 line-clamp-2 text-sm text-ink-3">{combinado}</p>}
        {verMsg && (
          <p className="mt-2 whitespace-pre-line rounded-xl border border-surface-line bg-surface px-3 py-2 text-sm text-ink">{mensagem}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {ligar && telefone && (
            <a
              href={`tel:${String(card.phone).replace(/\D/g, "")}`}
              onClick={() => ev("pauta_ligar")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand px-3 text-sm sm:px-4 font-semibold text-white hover:bg-brand-dark"
            >
              <MaterialIcon icon="call" size={18} aria-hidden="true" /> Ligar
            </a>
          )}
          <button
            type="button"
            onClick={() => { ev("pauta_registrar_aberto"); setRegistrar(true); }}
            className={ligar && telefone
              ? "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink-2 hover:bg-surface"
              : "inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand px-3 text-sm sm:px-4 font-semibold text-white hover:bg-brand-dark"}
          >
            <MaterialIcon icon="edit" size={18} aria-hidden="true" /> Registrar
          </button>
          <button
            type="button"
            onClick={async () => {
              ev("pauta_copiar");
              if (await copiar(mensagem)) { toast.success(`Mensagem copiada. Cole no WhatsApp ${card.owner_name ? `da ${String(card.owner_name).split(/\s+/)[0]}` : "da unidade"}.`); setVerMsg(true); }
              else { setVerMsg(true); toast.error("Não deu para copiar aqui. A mensagem está aberta abaixo do cartão."); }
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink-2 hover:bg-surface"
          >
            <MaterialIcon icon="content_copy" size={18} aria-hidden="true" /> Copiar<span className="hidden sm:inline"> mensagem</span>
          </button>
          <Link
            to={to}
            state={state}
            onClick={() => ev("pauta_ficha")}
            aria-label="Ficha"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-surface-line bg-white px-3 text-sm font-semibold text-ink-2 hover:bg-surface"
          >
            <MaterialIcon icon="storefront" size={18} aria-hidden="true" /><span className="hidden sm:inline">Ficha</span>
          </Link>
          <button type="button" onClick={() => setVerMsg(!verMsg)} className="min-h-10 px-1 text-sm font-semibold text-ink-3 hover:underline">
            {verMsg ? "Esconder mensagem" : "Ver mensagem"}
          </button>
        </div>
      </div>
      <RegistrarSheet
        open={registrar}
        onOpenChange={setRegistrar}
        franchiseId={card.franchise_id}
        taskId={card.id}
        nomeUnidade={nome}
        onSalvo={(resultado, { nextAt, outcome } = {}) => {
          registrarEvento("pauta_registrado", { detalhe: outcome });
          toast.success(resultado?.lane === "estacionado" && nextAt
            ? `${nome} registrado. Sai da lista até ${rotuloVoltaEm(nextAt).replace("volta em ", "")}.`
            : `${nome} registrado. Próximo da pauta!`);
          onMudou?.();
        }}
      />
    </li>
  );
}

export default function PautaDoDia({ cards, onMudou }) {
  const { pendentes, feitos, fila } = montarPauta(cards);
  const total = pendentes.length + feitos.length;
  if (total === 0) return null;
  const pct = Math.round((feitos.length / total) * 100);

  return (
    <section className="rounded-2xl border border-surface-line bg-white px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className={H3_CARTAO}>Pauta de hoje</h2>
          <p className="text-sm text-ink-3">Primeiro quem não respondeu no prazo (ligue), depois quem tem mais venda em risco. Fale, registre e vá para o próximo.</p>
        </div>
        <p className="text-sm font-semibold text-ink-2">{feitos.length} de {total} feitas</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        <div className="h-full rounded-full bg-ok-ink transition-all" style={{ width: `${pct}%` }} />
      </div>

      {pendentes.length > 0 ? (
        <ol className="mt-2 divide-y divide-surface-line">
          {pendentes.map((c, i) => <ItemPauta key={c.id} card={c} n={feitos.length + i + 1} onMudou={onMudou} />)}
        </ol>
      ) : (
        <p className="mt-3 rounded-xl bg-ok-soft px-3 py-2 text-sm font-semibold text-ok-ink">
          Pauta feita! {fila > 0 ? `Se sobrar tempo, ${fila} ${fila === 1 ? "unidade espera" : "unidades esperam"} na fila do Mural completo.` : ""}
        </p>
      )}

      {feitos.length > 0 && (
        <div className="mt-3 border-t border-surface-line pt-3">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-3">Feitas hoje</p>
          <p className="mt-1 text-sm text-ink-2">
            {feitos.map((c) => nomeCurto(c.franchise_name) || c.franchise_name).join(" · ")}
          </p>
        </div>
      )}
      {pendentes.length > 0 && fila > 0 && (
        <p className="mt-3 text-sm text-ink-3">Depois da pauta: {fila} {fila === 1 ? "unidade" : "unidades"} na fila, no Mural completo abaixo.</p>
      )}
    </section>
  );
}
