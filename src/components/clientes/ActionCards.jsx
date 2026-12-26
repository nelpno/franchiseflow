// Peças visuais da lista "Quem chamar hoje" (dados e gravação ficam em DailyActionsList).
import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { formatBRL } from "@/lib/formatters";
import { getWhatsAppLink } from "@/lib/whatsappUtils";
import { LINK_ACAO } from "@/components/shared/adminUi";
import { ACTION_TYPES, marcaDoCliente, nomeCurtoProduto, nomeExibicao, primeiroNome, textoDias, textoEspera } from "@/lib/customerActions";

export function MonthSummary({ summary, className = "" }) {
  if (!(summary?.enviadas > 0)) return null;
  const mes = new Date(`${summary.mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    timeZone: "America/Sao_Paulo",
  });
  return (
    <p className={`text-sm text-ink-2 ${className}`}>
      Em {mes}: <span className="font-mono-numbers">{summary.enviadas}</span>{" "}
      {summary.enviadas === 1 ? "cliente chamado" : "clientes chamados"} ·{" "}
      <span className="font-mono-numbers">{summary.compraram}</span>{" "}
      {summary.compraram === 1 ? "comprou" : "compraram"} até 7 dias depois
      {summary.valor > 0 && (
        <>
          {" "}(<span className="font-mono-numbers">{formatBRL(summary.valor)}</span>)
        </>
      )}
    </p>
  );
}

// O nome abre o cadastro do cliente em "Todos os clientes" (tocavam nele e nada acontecia). Telefone no state, fora da URL (LGPD).
function NomeDoCliente({ item, className = "" }) {
  return (
    <Link
      to="/MyContacts?aba=todos"
      state={{ cliente: item.telefone || nomeExibicao(item) }}
      aria-label={`Abrir o cadastro de ${nomeExibicao(item)}`}
      className={`min-w-[44px] underline decoration-ink-4 decoration-1 underline-offset-4 md:hover:decoration-ink ${className}`}
    >
      {nomeExibicao(item)}
    </Link>
  );
}

// Bolinhas do dia: verde = chamado, cinza = pulado, contorno = falta
export function DayProgress({ items }) {
  const feitos = items.filter((i) => i.status_hoje).length;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-live="polite">
      <div className="flex flex-wrap gap-1" aria-hidden="true">
        {items.slice(0, 20).map((item) => (
          <span
            key={item.contact_id}
            className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
              item.status_hoje === "sent"
                ? "border-ok-ink bg-ok-ink text-white"
                : item.status_hoje === "skipped"
                ? "border-surface-line bg-surface-line text-ink-3"
                : "border-ink-3 bg-white"
            }`}
          >
            {item.status_hoje && (
              <MaterialIcon icon={item.status_hoje === "sent" ? "check" : "remove"} size={12} />
            )}
          </span>
        ))}
      </div>
      <span className="text-sm font-medium text-ink-2">
        <span className="font-mono-numbers">{feitos}</span> de{" "}
        <span className="font-mono-numbers">{items.length}</span> feitos
      </span>
    </div>
  );
}

export function Avatar({ item, size = "h-10 w-10" }) {
  const inicial = primeiroNome(item.nome).charAt(0);
  return (
    <div
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-brand/10 font-plus-jakarta font-bold text-brand`}
      aria-hidden="true"
    >
      {inicial || <MaterialIcon icon="person" size={20} />}
    </div>
  );
}

// Botão verde do WhatsApp: abre a conversa com o texto pronto e registra a ação.
// `espera` (ms) > 0 = intervalo entre chamados correndo: o botão vira contagem e não abre nada.
export function CallButton({ item, message, onCall, compact = false, espera = 0 }) {
  if (espera > 0) {
    return (
      <span
        role="status"
        aria-label={`Próximo cliente em ${textoEspera(espera)}`}
        className={`flex shrink-0 cursor-not-allowed items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-surface-2 font-semibold text-ink-3 ${
          compact ? "h-11 px-3 text-sm" : "h-12 w-full px-3 text-base"
        }`}
      >
        <MaterialIcon icon="schedule" size={18} />
        {compact ? <span className="font-mono-numbers">{textoEspera(espera)}</span> : (
          <span>
            Próximo em <span className="font-mono-numbers">{textoEspera(espera)}</span>
          </span>
        )}
      </span>
    );
  }
  return (
    <a
      href={getWhatsAppLink(item.telefone, message)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => onCall(item)}
      className={`flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-ok-ink font-semibold text-white transition-colors hover:bg-ok-ink/90 active:scale-[0.98] ${
        compact ? "h-11 px-3 text-sm" : "h-12 w-full px-3 text-base"
      }`}
    >
      <MaterialIcon icon="chat" size={18} />
      {compact ? "Chamar" : "Chamar no WhatsApp"}
    </a>
  );
}

// Cartão de "Quem chamar hoje": por que chamar, quem é, a mensagem e o botão. Sem avatar nem faixa colorida
// (24/12/2026): o primeiro "Chamar" ficava depois da primeira tela do celular.
export function ActionCard({ item, message, onCall, onSkip, animationDelay, espera = 0, explicar = false }) {
  const tipo = ACTION_TYPES[item.tipo] || ACTION_TYPES.quase_comprou;
  const favorito = nomeCurtoProduto(item.favorito);
  const animar = animationDelay != null;
  const detalhes = [
    item.tipo === "voltou_a_falar" && item.dias != null && `última compra ${textoDias(item.dias)}`,
    item.total > 0 && `${formatBRL(item.total)} no total`,
    favorito && `gosta de ${favorito}`,
  ].filter(Boolean).join(" · ");

  return (
    <article
      style={animar ? { animationDelay: `${animationDelay}ms`, animationFillMode: "both" } : undefined}
      className={`flex min-w-0 flex-col rounded-2xl border border-surface-line bg-white p-4 ${
        animar ? "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2" : ""
      }`}
    >
      <p className={`flex items-center gap-1 text-sm font-bold ${tipo.tom === "quente" ? "text-brand" : "text-ink-3"}`}>
        <MaterialIcon icon={tipo.icone} size={16} aria-hidden="true" />
        {tipo.titulo}
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 font-plus-jakarta text-base font-bold text-ink">
        <NomeDoCliente item={item} className="inline-flex min-h-10 items-center" />
        {marcaDoCliente(item.compras).key === "fiel" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold-soft px-2 py-0.5 font-[Inter] text-xs font-semibold text-brand-gold-ink">
            <MaterialIcon icon="star" size={14} aria-hidden="true" />
            Fiel
          </span>
        )}
      </p>
      <p className="text-sm leading-snug text-ink-2">
        {tipo.motivo(item)}
        {detalhes && ` · ${detalhes}`}
      </p>

      <p className="mt-3 whitespace-pre-line break-words rounded-2xl rounded-tr-sm bg-ok-soft px-3 py-2 text-sm leading-relaxed text-ink">
        {message}
      </p>
      {explicar && <p className="mt-1 text-sm text-ink-3">Mensagem pronta. Dá para mudar no WhatsApp antes de enviar.</p>}

      <div className="mt-auto flex items-center gap-2 pt-3">
        <div className="min-w-0 flex-1">
          <CallButton item={item} message={message} onCall={onCall} espera={espera} />
        </div>
        <button
          type="button"
          onClick={() => onSkip(item)}
          className="h-12 shrink-0 rounded-xl border border-surface-line px-4 text-sm font-semibold text-ink-2 transition-colors active:bg-surface md:hover:bg-surface"
        >
          Pular
        </button>
      </div>
    </article>
  );
}

// Linha de quem já foi tratado hoje (chamado ou pulado), dentro de uma LISTA
export function HandledRow({ item, onUndo }) {
  const chamado = item.status_hoje === "sent";
  return (
    <li className="flex min-w-0 items-center gap-3 px-4 py-2">
      <MaterialIcon
        icon={chamado ? "check_circle" : "remove"}
        size={22}
        filled={chamado}
        className={chamado ? "text-ok" : "text-ink-3"}
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1 text-sm leading-snug">
        <span className="font-medium text-ink">{nomeExibicao(item)}</span>
        <span className="block text-sm text-ink-2">{chamado ? "Chamado hoje" : "Pulado hoje"}</span>
      </p>
      <button type="button" onClick={() => onUndo(item)} className={`${LINK_ACAO} min-h-11 shrink-0`}>
        Desfazer
      </button>
    </li>
  );
}

// Linha enxuta da tela Início
export function CompactRow({ item, message, onCall, espera = 0 }) {
  const tipo = ACTION_TYPES[item.tipo] || ACTION_TYPES.quase_comprou;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="relative">
        <Avatar item={item} />
        {tipo.tom === "quente" && (
          <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-brand" aria-hidden="true" />
        )}
      </div>
      <Link
        to="/MyContacts?aba=todos"
        state={{ cliente: item.telefone || nomeExibicao(item) }}
        aria-label={`Abrir o cadastro de ${nomeExibicao(item)}`}
        className="min-w-0 flex-1"
      >
        <span className="block truncate font-plus-jakarta font-semibold text-ink">{nomeExibicao(item)}</span>
        <span className="line-clamp-2 text-sm text-ink-2">{tipo.motivo(item)}</span>
      </Link>
      <CallButton item={item} message={message} onCall={onCall} compact espera={espera} />
    </div>
  );
}
