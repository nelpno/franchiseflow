import MaterialIcon from "@/components/ui/MaterialIcon";
import HelpTip from "@/components/shared/HelpTip";

// Uma linha por forma de pagamento, uma coluna por modalidade ligada (entrega/retirada).
// Coluna com valor null não aparece. Valor que não está na lista (o legado "card_machine")
// fica intacto no array: marcar e desmarcar mexe só no que a tela mostra.
// Como cada forma é paga: o robô responde "tem maquininha?" por isto (14/10/2026, Itápolis).
// 24/12/2026: a célula inteira é o botão (tocavam em volta da caixinha); com uma coluna só, a linha inteira.
const COMO_PAGA = {
  credit: "na maquininha, na hora",
  debit: "na maquininha, na hora",
  nfc: "na maquininha, na hora",
  payment_link: "cartão à distância, pago antes",
  pix: "pago antes",
};

export default function PaymentMatrix({ methods, entrega, retirada, onChangeEntrega, onChangeRetirada }) {
  const colunas = [
    entrega !== null && { chave: "entrega", rotulo: "Entrega", valor: entrega, mudar: onChangeEntrega },
    retirada !== null && { chave: "retirada", rotulo: "Retirada", valor: retirada, mudar: onChangeRetirada },
  ].filter(Boolean);

  if (colunas.length === 0) {
    return <p className="text-sm text-ink-2">Ligue a entrega ou a retirada, na aba Entrega, para escolher as formas de pagamento.</p>;
  }

  const alternar = (coluna, valor) =>
    coluna.mudar(coluna.valor.includes(valor) ? coluna.valor.filter((v) => v !== valor) : [...coluna.valor, valor]);
  const soUma = colunas.length === 1 ? colunas[0] : null;

  return (
    <div className="overflow-hidden rounded-xl border border-surface-line">
      <table className="w-full table-fixed text-sm">
        <thead className="bg-surface-2 text-xs font-bold uppercase tracking-wide text-ink-3">
          <tr>
            <th className="px-3 py-2.5 text-left sm:px-4">Forma <HelpTip tip="formaPagamento" /></th>
            {colunas.map((c) => <th key={c.chave} className="w-20 px-1 py-2.5 text-center sm:w-32">{c.rotulo}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-line">
          {methods.map((m) => (
            <tr key={m.value}>
              <td
                className={`px-3 py-2 sm:px-4 ${soUma ? "cursor-pointer" : ""}`}
                onClick={soUma ? () => alternar(soUma, m.value) : undefined}
              >
                <span className="flex items-center gap-2.5">
                  <MaterialIcon icon={m.icon} size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug text-ink">{m.label}</span>
                    {COMO_PAGA[m.value] && <span className="block text-sm leading-snug text-ink-3">{COMO_PAGA[m.value]}</span>}
                  </span>
                </span>
              </td>
              {colunas.map((c) => {
                const marcado = c.valor.includes(m.value);
                return (
                  <td key={c.chave} className="p-0">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={marcado}
                      aria-label={`${m.label} ${c.rotulo.toLowerCase()}`}
                      onClick={() => alternar(c, m.value)}
                      className="group flex min-h-12 w-full touch-manipulation items-center justify-center py-3 outline-none transition-colors active:bg-surface md:hover:bg-surface"
                    >
                      <span className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-brand/40 group-focus-visible:ring-offset-1 ${marcado ? "border-brand bg-brand text-white" : "border-ink-4 bg-white"}`}>
                        {marcado && <MaterialIcon icon="check" size={18} aria-hidden="true" />}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
