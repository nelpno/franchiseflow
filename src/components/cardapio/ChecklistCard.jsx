// O que falta para o cardápio vender (10f, 10/11/2026; em linhas desde 24/12/2026). A regra mora no banco (cardapio_checklist)
// e vem pronta no cardapio_painel: vermelho = trava (o servidor recusa ligar), amarelo = recomendação. A linha INTEIRA leva
// para arrumar (lib/cardapioDigital ACAO_CHECKLIST) e o que já está em dia fica recolhido numa linha só.
// A lista se refaz ao voltar para a aba (refetchOnWindowFocus do painel): arrumou no Meu robô, voltou, o item some daqui.
import { useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { linkWhatsAppMaxi } from "@/lib/contatoMaxi";

const ICONE = {
  whatsapp: "chat", chave: "lock", unidade: "storefront", modalidade: "local_shipping", horario_entrega: "schedule", horario_retirada: "schedule",
  frete: "payments", raio: "pin_drop", raio_faixas: "pin_drop", pagamento_entrega: "credit_card", pagamento_retirada: "credit_card",
  endereco: "location_on", produtos: "inventory_2", em_falta: "inventory_2", zerados: "inventory_2", robo: "smart_toy", feriado: "event",
  pedido_celular: "smartphone", bio: "link",
};
const LEITOR = { urgente: "falta, trava o cardápio", atencao: "recomendado, não trava" };

/** Uma pendência em linha: serve ao checklist de ligar e ao quadro "Antes de divulgar". item = {id, titulo, detalhe, acao}. */
export function LinhaPendencia({ item, tom, nomeUnidade, onPromocao, onBio, marcandoBio, onUsarRobo, salvandoRobo }) {
  const a = item.acao;
  const icone = ICONE[item.id] || (item.id.startsWith("promo-") ? "sell" : "error");
  const titulo = <>{item.titulo}{LEITOR[tom] && <span className="sr-only"> ({LEITOR[tom]})</span>}</>;
  const base = { tom, icone, titulo, detalhe: item.detalhe };
  if (!a) return <AvisoLinha {...base} />; // item novo do banco sem destino mapeado: mostra o texto, sem ação
  if (a.tipo === "robo") {
    // 10i: o número já vem escrito na linha, então um toque basta (nunca troca um número que já existe)
    return (
      <div>
        <AvisoLinha {...base} detalhe={<>Os pedidos podem chegar no WhatsApp do robô, <strong className="whitespace-nowrap font-semibold text-ink">{item.sugestao}</strong>.</>} />
        <div className={`-mt-1 pb-4 pl-[4.25rem] pr-4 ${tom === "urgente" ? "bg-brand-soft" : "bg-white"}`}>
          <button type="button" className={`${BTN_PRIMARIO} min-h-11`} disabled={salvandoRobo} onClick={() => onUsarRobo?.()}>
            {salvandoRobo ? "Salvando…" : "Usar este número"}
          </button>
        </div>
      </div>
    );
  }
  if (a.tipo === "whatsapp") {
    const href = linkWhatsAppMaxi(`Olá! Quero ligar o cardápio digital da ${nomeUnidade || "minha unidade"} e ${a.mensagem || "falta o WhatsApp da unidade no cadastro"}.`);
    return <AvisoLinha {...base} acao={href ? a.rotulo : undefined} href={href || undefined} />;
  }
  if (a.tipo === "bio") {
    return (
      <AvisoLinha {...base} selo={(
        <button type="button" className={`${BTN_SECUNDARIO} min-h-11 shrink-0`} onClick={onBio} disabled={marcandoBio}>
          {marcandoBio ? "Salvando…" : a.rotulo}
        </button>
      )} />
    );
  }
  if (a.tipo === "promocao") return <AvisoLinha {...base} acao={a.rotulo} onClick={() => onPromocao?.(a.indice)} />;
  return <AvisoLinha {...base} acao={a.rotulo} to={a.to} />;
}

export default function ChecklistCard({ itens, nomeUnidade, refItem, onUsarRobo, salvandoRobo }) {
  const [verEmDia, setVerEmDia] = useState(false);
  const faltam = (itens || []).filter((i) => i.estado !== "ok");
  const emDia = (itens || []).filter((i) => i.estado === "ok");
  if (!faltam.length && !emDia.length) return null;
  return (
    <div className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line bg-white">
      {faltam.map((i, k) => (
        <div key={i.id} ref={k === 0 ? refItem : undefined} tabIndex={k === 0 ? -1 : undefined} className="scroll-mt-24 outline-none"
          data-checklist={i.id} data-estado={i.estado}>
          <LinhaPendencia item={{ ...i, detalhe: i.motivo }} tom={i.estado === "trava" ? "urgente" : "atencao"}
            nomeUnidade={nomeUnidade} onUsarRobo={onUsarRobo} salvandoRobo={salvandoRobo} />
        </div>
      ))}
      {emDia.length > 0 && (
        <div>
          <button type="button" onClick={() => setVerEmDia((v) => !v)} aria-expanded={verEmDia}
            className="flex min-h-14 w-full touch-manipulation items-center gap-3 px-4 py-2 text-left transition-colors active:bg-surface md:hover:bg-surface">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok-ink">
              <MaterialIcon icon="check" size={22} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold text-ink">
              {emDia.length === 1 ? "1 item em dia" : `${emDia.length} itens em dia`}
            </span>
            <MaterialIcon icon="expand_more" size={24} className={`shrink-0 text-ink-3 transition-transform ${verEmDia ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {verEmDia && (
            <ul className="space-y-1.5 pb-4 pl-[4.25rem] pr-4 text-sm text-ink-2">
              {emDia.map((i) => <li key={i.id} data-checklist={i.id} data-estado={i.estado}>{i.titulo}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
