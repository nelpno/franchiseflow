// Painel da direita do Mural: tudo da unidade para falar e registrar sem trocar de tela.
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import FaixaNumeros from "@/components/unidade/FaixaNumeros";
import { numerosDaUnidade } from "@/components/unidade/numerosDaUnidade";
import { linkFicha, nomeCurto } from "@/lib/networkOverview";
import { formatPhone } from "@/lib/whatsappUtils";
import { registrarEvento } from "@/lib/telemetria";
import { linhaRisco, raiaDoCartao } from "@/lib/csMural";
import { useAuth } from "@/lib/AuthContext";
import { useLeituraUnidade } from "@/hooks/useLeituraUnidade";
import ConversaUnidade from "./ConversaUnidade";
import DecisoesDoNelson from "./DecisoesDoNelson";
import HistoricoConversas from "./HistoricoConversas";
import SituacaoCartao from "./SituacaoCartao";

function Telefone({ telefone }) {
  if (!telefone) return <span className="text-ink-3">sem telefone cadastrado</span>;
  const bonito = formatPhone(telefone);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(bonito); toast.success("Telefone copiado."); } catch { toast.error("Não deu para copiar."); }
  };
  return (
    <>
      {/* no celular disca; no computador `tel:` não abre nada, então copia */}
      <a href={`tel:${String(telefone).replace(/\D/g, "")}`} onClick={() => registrarEvento("pauta_ligar", { detalhe: "mural" })} className="font-semibold text-brand-dark hover:underline md:hidden">{bonito}</a>
      <button type="button" onClick={copiar} title="Copiar o telefone" className="hidden min-h-10 items-center gap-1 font-semibold text-brand-dark hover:underline md:inline-flex">
        {bonito} <MaterialIcon icon="content_copy" size={16} aria-hidden="true" />
      </button>
    </>
  );
}

export default function PainelUnidade({ card, row, onVoltar, onSalvo, temProxima }) {
  const location = useLocation();
  const { user } = useAuth();
  const decidir = user?.role === "admin" && raiaDoCartao(card) === "com_nelson" && !!card.escalated_at;
  const evo = card.franchise_id;
  const nome = nomeCurto(card.franchise_name) || card.title;
  const leitura = useLeituraUnidade({ evo, card });
  const risco = linhaRisco(card);
  const ficha = evo ? linkFicha(evo, { from: location.pathname + location.search, label: "o Mural" }) : null;
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={onVoltar} className="inline-flex min-h-10 items-center self-start text-sm font-semibold text-brand-dark lg:hidden">← Voltar para a lista</button>
      <DecisoesDoNelson cards={[card, ...(card.extras || [])]} />
      <article className={`${CARTAO} space-y-4`} aria-label={nome}>
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2 className="font-plus-jakarta text-xl font-bold text-ink">{nome}</h2>
            {evo && (
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-2">
                <span>{card.owner_name || "Sem dono cadastrado"}</span>
                <span aria-hidden="true">·</span>
                <Telefone telefone={card.phone} />
                {risco && <><span aria-hidden="true">·</span><span className="font-semibold text-err">{risco}</span></>}
              </p>
            )}
          </div>
          {ficha && <Link to={ficha.to} state={ficha.state} onClick={() => registrarEvento("pauta_ficha", { detalhe: "mural" })} className={LINK_ACAO}>Ver a gestão da unidade →</Link>}
        </header>
        <SituacaoCartao card={card} semPrincipal={decidir} />
        <ConversaUnidade
          card={card}
          unidade={{ evo, nome, dono: card.owner_name, telefone: card.phone }}
          {...leitura}
          origem="mural"
          rotuloSalvar={temProxima ? "Salvar e ir para a próxima" : "Salvar"}
          onSalvo={onSalvo}
        />
      </article>
      {row && <FaixaNumeros itens={numerosDaUnidade(row)} />}
      {evo && <HistoricoConversas evo={evo} className={CARTAO} />}
    </div>
  );
}
