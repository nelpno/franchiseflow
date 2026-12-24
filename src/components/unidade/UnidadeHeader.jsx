// Cabeçalho da Ficha: quem é, como falar, o que está fora do normal e os atalhos para as outras telas dela.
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

export default function UnidadeHeader({ unit, podeVerFinanceiro = true, stateFicha, acaoExtra = null }) {
  const row = linhaDaFicha(unit);
  // a mesma régua de Unidades e do Hoje; o selo do cache de saúde contradizia a lista e saiu (24/12/2026)
  const sinais = sinaisUnidade(row);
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
            {telefone && (
              <>
                <span aria-hidden="true">·</span>
                <a href={`tel:${String(unit.phone).replace(/\D/g, "")}`} className="font-semibold text-brand-dark hover:underline md:hidden">{telefone}</a>
                <button type="button" onClick={copiar} title="Copiar o telefone" className="hidden min-h-10 items-center gap-1 font-semibold text-brand-dark hover:underline md:inline-flex">
                  {telefone} <MaterialIcon icon="content_copy" size={16} aria-hidden="true" />
                </button>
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
          {sinais.map((s) => (
            <li key={s.chave} className={`rounded-full border px-3 py-1 text-xs font-semibold ${TOM_SINAL[s.tom] || TOM_SINAL.neutro}`}>{s.titulo}</li>
          ))}
        </ul>
      )}
      {podeVerFinanceiro && <Atalhos evo={unit.franchise_id} state={stateFicha} />}
    </header>
  );
}

function Atalhos({ evo, state }) {
  const id = encodeURIComponent(evo);
  const atalhos = [
    ["Pedidos", `/PurchaseOrders?unidade=${id}`],
    ["Resultado do mês", `/Financeiro?tab=porunidade&franchise=${id}`],
    ["Mensalidade", `/Financeiro?tab=mensalidades&franchise=${id}`],
    ["Robô", `/FranchiseSettings?franchise=${id}`],
    ["Cadastro", `/Franchises?id=${id}&openSheet=1`],
  ];
  return (
    <nav aria-label="Outras telas desta unidade" className="flex flex-wrap gap-x-5 border-t border-surface-line pt-1">
      {atalhos.map(([rotulo, to]) => (
        <Link key={rotulo} to={to} state={state} className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-dark hover:underline">{rotulo}</Link>
      ))}
    </nav>
  );
}
