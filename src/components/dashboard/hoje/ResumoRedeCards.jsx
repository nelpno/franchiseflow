import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRLInteger, formatPct } from "@/lib/formatters";
import { formatPontos, mesAtualLabel, trechoMesAnteriorLabel } from "./hojeFormat";
import { CARTAO, CARTAO_CLICAVEL } from "@/components/shared/adminUi";
import FaixaDias from "@/components/shared/FaixaDias";
import FaturamentoDiaSheet from "@/components/shared/FaturamentoDiaSheet";
import { montarDias } from "@/lib/faturamentoDia";

// K9: 1º cartão (o faturamento) ocupa as 2 colunas no celular; os outros dois ficam
// lado a lado. No desktop os 3 dividem a linha igualmente.
function Cartao({ destaque, children, onClick, to, state }) {
  const cls = `flex min-w-0 flex-col gap-1.5 ${destaque ? "col-span-2 cmd:col-span-1" : ""}`;
  // K2: o cartão inteiro é o alvo (o dono tocava no número e nada acontecia).
  if (to) {
    return (
      <Link to={to} state={state} className={`${CARTAO_CLICAVEL} ${cls}`}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${CARTAO_CLICAVEL} ${cls} w-full text-left`}>
        {children}
      </button>
    );
  }
  return <div className={`${CARTAO} ${cls}`}>{children}</div>;
}

// K6: rótulo em 1 linha no celular — por isso os textos curtos abaixo (achado médio
// 26/09: "UNIDADES QUE VENDERAM NOS ÚLTIMOS 7 DIAS" quebrava em 2 linhas no celular).
// `abre` = o cartão é tocável: seta no canto, sem gastar uma linha com "Ver…".
function Rotulo({ children, abre }) {
  return (
    <p className="flex items-center justify-between gap-1 whitespace-nowrap text-xs font-bold uppercase text-ink-3 csm:tracking-wide">
      {children}
      {abre && <MaterialIcon icon="chevron_right" size={20} className="-my-1 -mr-1.5 shrink-0" aria-hidden="true" />}
    </p>
  );
}

function Valor({ children }) {
  return (
    <p className="font-plus-jakarta text-2xl font-extrabold tabular-nums tracking-tight text-ink csm:text-3xl truncate">
      {children}
    </p>
  );
}

// 3 cartões do topo de "Hoje": faturamento, unidades ativas em 7d, conversão robô→compra.
// resumo = resumoRede(overview) de src/lib/networkOverview.js (fonte única com "Unidades").
// mes = 'YYYY-MM' do banco (mesesVerba(overview).mes), nunca o relógio do aparelho.
// fatDia = useFaturamentoDia() da AdminHoje ({ data, isLoading, error }): faixa de dias no
// cartão de faturamento + detalhe. Sem o dado (erro ou função ainda não aplicada) o cartão
// fica como era, sem faixa e sem clique.
export default function ResumoRedeCards({ carregando, resumo, funil, mes, fatDia }) {
  const trechoAnterior = trechoMesAnteriorLabel(mes);
  const { semVenda7d } = resumo;
  const novasSemVenda = resumo.total - resumo.venderam7d - semVenda7d; // na trilha, fora da régua de sem venda
  const [detalheAberto, setDetalheAberto] = useState(false);
  const dadosDia = fatDia?.data || null;
  const dias = useMemo(() => montarDias(dadosDia), [dadosDia]);
  const temFaixa = dias.length > 0;

  if (carregando) {
    return (
      <div className="grid grid-cols-2 gap-3 cmd:grid-cols-3 cmd:gap-4">
        {[0, 1, 2].map((i) => <Skeleton key={i} className={`rounded-2xl motion-reduce:animate-none cmd:h-[166px] ${i === 0 ? "col-span-2 h-[166px] cmd:col-span-1" : "h-[112px]"}`} />)}
      </div>
    );
  }

  return (
    <section aria-label="Como está a rede" className="grid grid-cols-2 gap-3 cmd:grid-cols-3 cmd:gap-4">
      <Cartao
        destaque
        onClick={temFaixa ? () => setDetalheAberto(true) : undefined}
      >
        <Rotulo abre={temFaixa}>REDE · {mesAtualLabel(mes)}</Rotulo>
        <Valor>{formatBRLInteger(resumo.receitaMes)}</Valor>
        {resumo.deltaPct !== null ? (
          <p className={`text-sm ${resumo.deltaPct >= 0 ? "text-ok-ink" : "text-warn-ink"}`}>
            <span className="font-semibold">{formatPct(resumo.deltaPct, { sinal: true })}</span>{" "}
            <span className="text-ink-2">
              {trechoAnterior} ({formatBRLInteger(resumo.receitaAnterior)})
            </span>
          </p>
        ) : (
          <p className="text-sm text-ink-3">Sem base de comparação ainda</p>
        )}
        {temFaixa ? (
          <FaixaDias dias={dias} mes={dadosDia.mes} />
        ) : fatDia?.isLoading ? (
          <Skeleton className="h-9 w-full rounded-md motion-reduce:animate-none" />
        ) : null}
      </Cartao>

      <Cartao to={semVenda7d > 0 ? "/Unidades?filtro=sem_venda" : "/Unidades"} state={{ from: "hoje" }}>
        <Rotulo abre>VENDERAM EM 7 DIAS</Rotulo>
        <Valor>
          {resumo.venderam7d} <span className="text-lg text-ink-3 font-semibold cmd:text-xl">de {resumo.total}</span>
        </Valor>
        <p className="text-sm text-ink-2">
          {semVenda7d > 0 && <span className="font-semibold text-err">{semVenda7d} sem vender</span>}
          {semVenda7d > 0 && novasSemVenda > 0 && ", "}
          {novasSemVenda > 0 && `${novasSemVenda} ${novasSemVenda === 1 ? "nova" : "novas"} na trilha`}
          {semVenda7d <= 0 && novasSemVenda <= 0 && "Todas venderam"}
        </p>
      </Cartao>

      <Cartao to="/CanaisVenda" state={{ from: "hoje" }}>
        <Rotulo abre>ROBÔ → COMPRA</Rotulo>
        {funil.isLoading ? (
          <Skeleton className="h-9 w-24 rounded-lg" />
        ) : funil.error ? (
          <p className="text-sm text-ink-3 flex items-center gap-1.5">
            <MaterialIcon icon="cloud_off" size={16} />
            Indisponível agora
          </p>
        ) : funil.pct === null ? (
          <p className="text-sm text-ink-3">Sem dado suficiente ainda</p>
        ) : (
          <>
            <Valor>{formatPct(funil.pct)}</Valor>
            {funil.prevPct !== null ? (
              <p className={`text-sm ${funil.pct - funil.prevPct >= 0 ? "text-ok-ink" : "text-warn-ink"}`}>
                <span className="font-semibold">{formatPontos(funil.pct - funil.prevPct)}</span>{" "}
                <span className="text-ink-2">
                  (antes {formatPct(funil.prevPct)})
                </span>
              </p>
            ) : (
              <p className="text-sm text-ink-3">Sem base de comparação ainda</p>
            )}
          </>
        )}
      </Cartao>

      {temFaixa && (
        <FaturamentoDiaSheet open={detalheAberto} onOpenChange={setDetalheAberto} dados={dadosDia} mostrarUnidades />
      )}
    </section>
  );
}
