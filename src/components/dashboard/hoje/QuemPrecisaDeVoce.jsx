import MaterialIcon from "@/components/ui/MaterialIcon";
import { JANELA_VENDA_DIAS, aplicarFiltro, nomeCurto, nomesResumo, roboParadoDias, semVenda, semVendaDias, semVendaNaJanela } from "@/lib/networkOverview";
import { CARTAO, H2, LISTA } from "@/components/shared/adminUi";
import { plural } from "./hojeFormat";
import LinhaHoje from "./LinhaHoje";

const MAX_NOMES = 4;

// "Unidade A (25 dias), Unidade B (30) e mais 2". `dias` escolhe o contador: sem venda conta da última venda, robô
// parado conta da última conversa.
function nomesComDias(rows, dias) {
  const nomes = rows.map((r) => {
    const d = dias(r);
    const nome = nomeCurto(r.franchise_name);
    if (dias === semVendaDias && semVendaNaJanela(r)) return `${nome} (mais de ${JANELA_VENDA_DIAS} dias)`;
    return d === null ? nome : `${nome} (${d} ${d === 1 ? "dia" : "dias"})`;
  });
  if (nomes.length <= MAX_NOMES) return nomes.join(", ");
  return `${nomes.slice(0, MAX_NOMES).join(", ")} e mais ${nomes.length - MAX_NOMES}`;
}

// Cada linha abre Unidades já filtrada, com o que fazer no topo da lista.
export default function QuemPrecisaDeVoce({ overview }) {
  const semVendaRows = aplicarFiltro(overview, "sem_venda");
  // Quem já está em "sem venda" não conta de novo em "robô parado": a mesma unidade inflaria as duas linhas.
  const robo = aplicarFiltro(overview, "robo_parado").filter((r) => !semVenda(r));
  const caiu = aplicarFiltro(overview, "caiu");
  const novas = aplicarFiltro(overview, "novas");
  const subiu = aplicarFiltro(overview, "subiu");
  const linhas = [
    { chave: "sem_venda", rows: semVendaRows, titulo: "sem vender há 7 dias ou mais", detalhe: nomesComDias(semVendaRows, semVendaDias), tom: "alerta" },
    { chave: "robo_parado", rows: robo, titulo: "vendendo, mas com o robô parado", detalhe: nomesComDias(robo, roboParadoDias), tom: "alerta" },
    { chave: "caiu", rows: caiu, titulo: plural(caiu.length, "vendeu 20% menos que no mês passado", "venderam 20% menos que no mês passado"), detalhe: nomesResumo(caiu, MAX_NOMES), tom: "atencao" },
    { chave: "novas", rows: novas, titulo: plural(novas.length, "nova ainda na trilha", "novas ainda na trilha"), detalhe: nomesResumo(novas, MAX_NOMES) },
    { chave: "subiu", rows: subiu, titulo: plural(subiu.length, "cresceu 20% ou mais", "cresceram 20% ou mais"), tom: "bom" },
  ].filter((l) => l.rows.length > 0);

  return (
    <section aria-label="Unidades" className="flex min-w-0 flex-col gap-3">
      <h2 className={H2}>Unidades</h2>
      {linhas.length === 0 ? (
        <div className={`${CARTAO} flex items-center gap-3 text-ink-2`}>
          <MaterialIcon icon="check_circle" size={20} className="shrink-0 text-ok-ink" aria-hidden="true" />
          Nenhuma unidade pedindo atenção hoje.
        </div>
      ) : (
        <ul className={`${LISTA} divide-y divide-surface-line`}>
          {linhas.map((l) => (
            <LinhaHoje key={l.chave} n={l.rows.length} titulo={l.titulo} detalhe={l.detalhe} tom={l.tom} to={`/Unidades?filtro=${l.chave}`} />
          ))}
        </ul>
      )}
    </section>
  );
}
