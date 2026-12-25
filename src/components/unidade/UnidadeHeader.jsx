// Cabeçalho da Ficha: quem é, como falar, o que está fora do normal (cada aviso leva a onde se resolve) e as abas.
import { Link } from "react-router-dom";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { H1 } from "@/components/shared/adminUi";
import { idadeUnidade } from "@/lib/adminFormat";
import { ehNova, linhaDaFicha, nomeCurto, sinaisUnidade } from "@/lib/networkOverview";
import { formatPhone } from "@/lib/whatsappUtils";

const TOM_SINAL = {
  err: "border-err/40 bg-err-soft text-err",
  warn: "border-warn/40 bg-warn-soft text-warn-ink",
  neutro: "border-surface-line bg-surface-2 text-ink-2",
};

// Onde cada aviso se resolve. "Sem venda" e "vendendo menos" se resolvem na conversa, que já está na tela.
const ONDE_RESOLVE = {
  robo_parado: (id) => `/FranchiseSettings?franchise=${id}`,
  sem_verba: () => "/Marketing?tab=investimento&filtro=sem_verba",
  mensalidade: (id) => `/Financeiro?tab=mensalidades&franchise=${id}`,
  nova: (id) => `/Onboarding?franchise=${id}`,
};

export default function UnidadeHeader({ unit, podeVerFinanceiro = true, stateFicha, stateAba, aba = "como-esta", acaoExtra = null }) {
  const row = linhaDaFicha(unit);
  // a mesma régua de Unidades e do Hoje; o selo do cache de saúde contradizia a lista e saiu (24/12/2026)
  const sinais = sinaisUnidade(row);
  const id = encodeURIComponent(unit.franchise_id);
  const telefone = unit.phone ? formatPhone(unit.phone) : null;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(telefone); toast.success("Telefone copiado."); } catch { toast.error("Não deu para copiar."); }
  };
  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className={H1}>{nomeCurto(unit.franchise_name)}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-2">
            <span>{unit.owner_name || "Sem dono cadastrado"}</span>
            {telefone ? (
              <>
                <span aria-hidden="true">·</span>
                <a href={`tel:${String(unit.phone).replace(/\D/g, "")}`} className="inline-flex min-h-10 items-center font-semibold text-brand-dark hover:underline md:hidden">{telefone}</a>
                <button type="button" onClick={copiar} title="Copiar o telefone" className="hidden min-h-10 items-center gap-1 font-semibold text-brand-dark hover:underline md:inline-flex">
                  {telefone} <MaterialIcon icon="content_copy" size={16} aria-hidden="true" />
                </button>
              </>
            ) : podeVerFinanceiro && (
              <>
                <span aria-hidden="true">·</span>
                <Link to={`/Unidade?id=${id}&aba=cadastro&editar=telefone`} state={stateAba} replace className="inline-flex min-h-10 items-center font-semibold text-brand-dark hover:underline">Pôr o telefone</Link>
              </>
            )}
            {/* a data de abertura real não existe no cadastro: só dá para dizer a idade de quem é nova */}
            {ehNova(row) && unit.age_days != null && <><span aria-hidden="true">·</span><span>na rede há {idadeUnidade(unit.age_days)}</span></>}
          </p>
        </div>
        {acaoExtra}
      </div>
      {sinais.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Avisos da unidade">
          {sinais.map((s) => {
            const para = podeVerFinanceiro && ONDE_RESOLVE[s.chave]?.(id);
            const classe = `inline-flex items-center rounded-full border px-3 text-xs font-semibold ${TOM_SINAL[s.tom] || TOM_SINAL.neutro}`;
            return (
              <li key={s.chave}>
                {para ? <Link to={para} state={stateFicha} className={`${classe} min-h-10 gap-1 hover:underline`}>{s.titulo} <span aria-hidden="true">→</span></Link> : <span className={`${classe} min-h-10`}>{s.titulo}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {podeVerFinanceiro && <Abas id={id} aba={aba} stateAba={stateAba} stateFicha={stateFicha} />}
    </header>
  );
}

const ABA = "inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-semibold";

function Abas({ id, aba, stateAba, stateFicha }) {
  const abas = [["como-esta", "Como está", `/Unidade?id=${id}`], ["cadastro", "Cadastro", `/Unidade?id=${id}&aba=cadastro`]];
  // telas inteiras da unidade: abrem fora da ficha e voltam para cá
  const telas = [
    ["Pedidos", `/PurchaseOrders?unidade=${id}`],
    ["Resultado do mês", `/Financeiro?tab=porunidade&franchise=${id}`],
    ["Robô", `/FranchiseSettings?franchise=${id}`],
  ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-surface-line">
      <nav aria-label="Abas da ficha" className="-mb-px flex gap-5">
        {abas.map(([chave, rotulo, to]) => (
          <Link key={chave} to={to} state={stateAba} replace aria-current={aba === chave ? "page" : undefined}
            className={`${ABA} ${aba === chave ? "border-brand text-brand" : "border-transparent text-ink-3 hover:text-ink"}`}>{rotulo}</Link>
        ))}
      </nav>
      <nav aria-label="Outras telas desta unidade" className="flex flex-wrap gap-x-5">
        {telas.map(([rotulo, to]) => (
          <Link key={rotulo} to={to} state={stateFicha} className="inline-flex min-h-11 min-w-10 items-center justify-center text-sm font-semibold text-brand-dark hover:underline">{rotulo}</Link>
        ))}
      </nav>
    </div>
  );
}
