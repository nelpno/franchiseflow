// Cartões que o CS mandou para o dono decidir: responder (volta para o CS) ou encerrar. Só admin; some se vazio.
//   <DecisoesDoNelson />                              // Hoje: todos os que esperam
//   <DecisoesDoNelson cards={[card, ...extras]} />    // Mural e Ficha: só os da unidade aberta
// Lê o mesmo cache do Mural (useCsMural): decidir aqui atualiza as duas telas.
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays } from "date-fns";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import SectionTitle from "@/components/shared/SectionTitle";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, LINK_ACAO, LISTA } from "@/components/shared/adminUi";
import { concluirCsCartao, devolverCsCartao } from "@/entities/csMural";
import { invalidarCs, useCsMural } from "@/hooks/useCsMural";
import { useAuth } from "@/lib/AuthContext";
import { dataDDMM } from "@/lib/csMural";
import { linkFicha, nomeCurto } from "@/lib/networkOverview";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";

const PREFIXO_SISTEMA = /^Sistema:\s*/;

const MODOS = {
  responder: {
    rotulo: "Orientação para o Celso",
    exemplo: "O que o Celso faz agora?",
    botao: "Devolver ao Celso",
    feito: "Voltou para o Celso, em Falar hoje.",
    erro: "Não deu para devolver o cartão.",
    enviar: (id, texto) => devolverCsCartao(id, texto),
  },
  encerrar: {
    rotulo: "O que foi decidido",
    exemplo: "Uma frase com a decisão",
    botao: "Encerrar cartão",
    feito: "Cartão encerrado.",
    erro: "Não deu para encerrar o cartão.",
    enviar: (id, texto) => concluirCsCartao(id, "resolvido", texto),
  },
};

function espera(iso) {
  const dias = differenceInCalendarDays(new Date(), new Date(iso));
  if (dias <= 0) return "desde hoje";
  return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
}

function Decisao({ card }) {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [modo, setModo] = useState(null);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  // some na hora: o Mural leva ~1,6 s para recarregar, e um 2º toque daria erro
  const [saiu, setSaiu] = useState(false);
  const nome = nomeCurto(card.franchise_name) || card.title || "Tarefa geral";
  const nota = String(card.escalated_note || "");
  const doSistema = PREFIXO_SISTEMA.test(nota);
  const e = card.last_event;
  const ultimoTexto = e && e.event_type !== "escalate" ? e.note || e.commitment : null;
  const ficha = card.franchise_id && location.pathname !== "/Unidade" ? linkFicha(card.franchise_id, { from: location.pathname + location.search, label: location.pathname === "/CustomerSuccess" ? "Mural do CS" : "Hoje" }) : null;
  const cfg = modo ? MODOS[modo] : null;
  const campo = `decisao-${card.id}`;

  const abrir = (m) => { setModo(m); setTexto(""); };

  const enviar = async (ev) => {
    ev.preventDefault();
    const frase = texto.trim();
    if (frase.length < 3) { toast.error("Escreva pelo menos uma frase curta."); return; }
    setSalvando(true);
    try {
      await cfg.enviar(card.id, frase);
      registrarEvento("decisao_do_dono", { detalhe: modo });
      toast.success(cfg.feito);
      setSaiu(true);
      queryClient.invalidateQueries({ queryKey: ["cs-tasks-resumo-hoje"] });
      invalidarCs(queryClient, card.franchise_id).catch(() => {});
    } catch (error) {
      toast.error(safeErrorMessage(error, cfg.erro));
    } finally {
      setSalvando(false);
    }
  };

  if (saiu) return null;

  return (
    <li className="space-y-2 p-4 sm:px-5">
      <div className="flex items-center justify-between gap-3">
        {ficha ? (
          <Link to={ficha.to} state={ficha.state} className="inline-flex min-h-10 min-w-0 items-center gap-1 font-semibold text-ink hover:underline">
            {nome}
            <MaterialIcon icon="chevron_right" size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
          </Link>
        ) : <p className="min-w-0 font-semibold text-ink">{nome}</p>}
        <span className="shrink-0 text-sm font-semibold text-warn-ink">{espera(card.escalated_at)}</span>
      </div>
      {nota && (
        <p className="text-sm text-ink">
          <span className="font-semibold">{doSistema ? "Aviso automático: " : "Celso: "}</span>
          {nota.replace(PREFIXO_SISTEMA, "")}
        </p>
      )}
      {ultimoTexto && ultimoTexto !== nota && (
        <p className="text-sm text-ink-2">
          Último registro em {dataDDMM(e.created_at)}: {ultimoTexto}
        </p>
      )}

      {cfg ? (
        <form onSubmit={enviar} className="space-y-2">
          <label htmlFor={campo} className="block text-sm font-semibold text-ink-2">{cfg.rotulo}</label>
          <textarea
            id={campo}
            autoFocus
            rows={2}
            maxLength={970}
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
            placeholder={cfg.exemplo}
            className="w-full rounded-xl border border-surface-line bg-white p-3 text-base text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none sm:text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={salvando} className={BTN_PRIMARIO}>
              {salvando ? "Salvando…" : cfg.botao}
            </button>
            <button type="button" disabled={salvando} onClick={() => setModo(null)} className={BTN_SECUNDARIO}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => abrir("responder")} className={BTN_SECUNDARIO}>Responder ao Celso</button>
          <button type="button" onClick={() => abrir("encerrar")} className={BTN_SECUNDARIO}>Encerrar</button>
        </div>
      )}
    </li>
  );
}

export default function DecisoesDoNelson({ cards }) {
  const { user } = useAuth();
  const dono = user?.role === "admin";
  const busca = useCsMural({ enabled: dono && !cards });

  if (!dono) return null;
  if (!cards && busca.isLoading) return <Skeleton className="h-24 rounded-2xl motion-reduce:animate-none" />;
  if (!cards && busca.isError && !busca.data) {
    return (
      <div className={`${CARTAO} flex flex-wrap items-center justify-between gap-2`}>
        <p className="text-sm text-ink-2">Não deu para conferir se há decisão esperando você.</p>
        <button type="button" onClick={() => busca.refetch()} className={LINK_ACAO}>Tentar de novo</button>
      </div>
    );
  }

  // Sem escalated_at é cartão segurado por acordo: não há pergunta para responder.
  const lista = (cards || busca.data?.cards || [])
    .filter((c) => c.lane === "com_nelson" && c.escalated_at)
    .sort((a, b) => String(a.escalated_at).localeCompare(String(b.escalated_at)));
  if (lista.length === 0) return null;

  return (
    <section aria-labelledby="decisoes-do-dono" className="space-y-3">
      <SectionTitle id="decisoes-do-dono" titulo="Decisões para você" ajuda={`${lista.length} esperando sua resposta`} />
      <ul className={`${LISTA} divide-y divide-surface-line`}>
        {lista.map((c) => (
          <Decisao key={c.id} card={c} />
        ))}
      </ul>
    </section>
  );
}
