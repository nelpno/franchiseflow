// Entrega de hoje (v8, 10/11/2026, feedback do Imirim: "às vezes a Cida tem que dar uma saída"). Um toque pausa a entrega
// por 1, 2 ou 3 horas ou pelo resto do dia, e ela volta sozinha. Vale para o cardápio E para o robô
// (vw_dadosunidade.entrega_pausada_ate). RPC cardapio_configurar {entrega_pausa: null|"hoje"|"HH:MM"}.
// 24/12/2026: usada 5 vezes em 30 dias e ocupava o 2º lugar da tela; virou bloco fechado, e SÓ a entrega pausada fica no
// alto (EntregaPausada). O prazo e o "pedidos até" são do Meu robô (junção 10/11): aqui só mostra.
import { useState } from "react";
import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import Bloco from "@/components/vendedor/Bloco";
import { DICA } from "@/components/vendedor/campos";
import { BTN_PRIMARIO, BTN_SECUNDARIO, LINK_ACAO, TOM_ATENCAO } from "@/components/shared/adminUi";
import { linkMeuRobo, pausaPorHoras, situacaoPausa } from "@/lib/cardapioDigital";

// "18:30" -> "18h30", "18:00" -> "18h"
const hora = (t) => { const m = String(t || "").match(/^(\d{1,2}):(\d{2})/); return m ? `${Number(m[1])}h${m[2] === "00" ? "" : m[2]}` : ""; };

function agoraMinBRT() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
}

/** A entrega está pausada agora? {pausada, texto} (a pausa vencida com a tela aberta não conta). */
export const pausaDeAgora = (painel, hojeISO) => (painel?.tem_entrega ? situacaoPausa(painel.entrega_pausa_ate, hojeISO, agoraMinBRT()) : { pausada: false, texto: "" });

/** Aviso do alto da tela: só existe com a entrega pausada. */
export function EntregaPausada({ texto, salvando, onPausar }) {
  return (
    <section className={`${TOM_ATENCAO} flex flex-col gap-3 sm:flex-row sm:items-center`} aria-label="Entrega pausada">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-warn-ink">
          <MaterialIcon icon="delivery_dining" size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-plus-jakarta text-base font-bold leading-snug text-ink" role="status">{texto}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-2">O cliente ainda pode retirar ou agendar a entrega.</p>
        </div>
      </div>
      <button type="button" className={`${BTN_PRIMARIO} min-h-11 shrink-0`} disabled={salvando} onClick={() => onPausar(null)}>
        {salvando ? "Salvando…" : "Voltar a entregar agora"}
      </button>
    </section>
  );
}

const HORAS = [1, 2, 3];

export default function EntregaHojeCard({ painel, salvando, onPausar }) {
  const [aberto, setAberto] = useState(false);
  const [qual, setQual] = useState(null); // o botão tocado mostra "Salvando…"
  if (!painel?.tem_entrega) return null;
  const prazo = painel.entrega_prazo_min; // regra do robô, do banco (cardapio_prazo_unidade); null = entrega na rota do dia
  const fim = hora(painel.entrega_fim_hoje);
  const corte = painel.entrega_fim_hoje ? hora(painel.entrega_corte_hoje) : "";
  const pausar = (id, quando) => { setQual(id); onPausar(quando); };
  const botao = (id, rotulo, quando) => (
    <button key={id} type="button" className={`${BTN_SECUNDARIO} min-h-11 whitespace-nowrap !px-1.5`} disabled={!!salvando} onClick={() => pausar(id, quando())}>
      {salvando && qual === id ? "Salvando…" : rotulo}
    </button>
  );

  return (
    <Bloco id="entrega" prefixo="bloco" icone="delivery_dining" titulo="Entrega de hoje" aberto={aberto} onAlternar={() => setAberto((v) => !v)}
      resumo={prazo ? `Entregando, “em cerca de ${prazo} min”` : fim ? `Entregando até as ${fim}` : "Entregando na rota do dia"}>
      <div data-entrega-status={prazo ? "prazo" : "janela"}>
        <p className="text-sm font-semibold text-ink">Precisa sair? Pause por</p>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:max-w-md">
          {HORAS.map((h) => botao(`h${h}`, h === 1 ? "1 hora" : `${h} horas`, () => pausaPorHoras(h, agoraMinBRT())))}
          {botao("hoje", "Hoje", () => "hoje")}
        </div>
        <p className={`${DICA} mt-2`}>Vale para o cardápio e para o robô. A entrega volta sozinha.</p>
      </div>
      <p className="text-sm leading-relaxed text-ink-2">
        {corte && <>Aceita pedido para entregar hoje até as <strong className="font-semibold text-ink">{corte}</strong>.{" "}</>}
        <Link to={linkMeuRobo(2, "entrega")} className={`${LINK_ACAO} min-h-0 align-baseline`}>Mudar horário e prazo</Link>
      </p>
    </Bloco>
  );
}
