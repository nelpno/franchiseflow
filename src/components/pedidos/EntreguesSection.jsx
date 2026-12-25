// Aba "Entregues": resumo do mês em 2 linhas (entregas, R$, frete, prazo médio e o mesmo trecho do mês anterior) e a
// lista do mês. Com busca (`idsBusca` = unidades achadas) some o mês: procura no histórico inteiro, os mais novos
// primeiro. "Cancelados" é onde excluir em lote mora (ação rara).
//
// Busca própria: a seção não recebe a lista inteira do pai; pede só o mês/status (ou as unidades) da tela.
import { useEffect, useMemo, useState } from "react";
import { PurchaseOrder } from "@/entities/all";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { formatBRL, formatBRLInteger } from "@/lib/formatters";
import { nomeMes, somarMeses } from "@/lib/adminFormat";
import MonthStepper from "@/components/shared/MonthStepper";
import SectionTitle from "@/components/shared/SectionTitle";
import { CARTAO, CHIP, CHIP_ATIVO, CHIP_INATIVO, COMPARACAO, LISTA } from "@/components/shared/adminUi";
import {
  formatKg,
  semPeso,
  freteSalvo,
  COLUNAS_PEDIDO,
  mesAtualBRT,
  limitesMesBRT,
  ateDiaBRT,
  resumoEntregas,
  COLUNAS_CONFERENCIA,
  colunaAusente,
} from "./pedidosHelpers";

// "5,3 dias" / "5 dias" (sem decimal quando é número inteiro) / "1 dia".
function diasLabel(n) {
  if (n === null || n === undefined) return null;
  const texto = Number.isInteger(n) ? String(n) : n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${texto} ${n === 1 ? "dia" : "dias"}`;
}

const unidadesLabel = (n) => `${n} ${n === 1 ? "unidade" : "unidades"}`;
const LIMITE_BUSCA = 40;
// A lista do mês passa de 100 linhas no pico: mostra as mais novas e o resto sob demanda.
const PRIMEIROS = 15;

// Cartão sempre visível com o resumo do mês (26/09, pedido do Nelson: "quantas entregas
// fizemos no mês e o tempo médio, pra ter ideia"). Busca própria (colunas enxutas), 1
// consulta pro mês escolhido + 1 pro mesmo trecho do mês anterior — nunca a lista inteira.
function ResumoMesCard({ mes, testFranchiseIds, versao }) {
  const [resumoAtual, setResumoAtual] = useState(null);
  const [resumoAnterior, setResumoAnterior] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  const ateDia = ateDiaBRT(mes);
  const mesAnterior = somarMeses(mes, -1);
  const mesAnteriorNome = nomeMes(mesAnterior);

  useEffect(() => {
    let alive = true;
    setCarregando(true);
    setErro(false);
    const colunas = "franchise_id, ordered_at, delivered_at, total_amount, total_weight_kg, freight_cost";
    const buscar = (lim) => {
      return PurchaseOrder.filter({ status: "entregue" }, null, null, {
        columns: colunas,
        gte: { delivered_at: lim.inicio },
        lte: { delivered_at: lim.fim },
      });
    };
    const semTeste = (lista) => (lista || []).filter((o) => !testFranchiseIds?.has(o.franchise_id));
    Promise.all([buscar(limitesMesBRT(mes, ateDia)), buscar(limitesMesBRT(mesAnterior, ateDia))])
      .then(([atual, anterior]) => {
        if (!alive) return;
        setResumoAtual(resumoEntregas(semTeste(atual)));
        setResumoAnterior(resumoEntregas(semTeste(anterior)));
      })
      .catch((error) => {
        if (!alive) return;
        console.error("Erro ao carregar resumo de entregas:", error);
        setResumoAtual(null);
        setResumoAnterior(null);
        setErro(true);
      })
      .finally(() => {
        if (alive) setCarregando(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes, testFranchiseIds, versao, tentativa]);

  if (carregando) {
    return <Skeleton className="h-28 rounded-2xl motion-reduce:animate-none" />;
  }

  if (erro || !resumoAtual) {
    return (
      <div className={CARTAO}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-err">Não foi possível carregar o resumo de entregas.</p>
          <button
            type="button"
            onClick={() => setTentativa((t) => t + 1)}
            className="min-h-10 rounded-xl border border-surface-line bg-white px-4 text-sm font-semibold text-ink hover:bg-surface"
          >
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }

  const semComparacao = !resumoAnterior || resumoAnterior.entregas === 0;

  return (
    <div className={CARTAO}>
      <p className="font-plus-jakarta text-xl font-extrabold tabular-nums text-ink">
        {resumoAtual.entregas} {resumoAtual.entregas === 1 ? "entrega" : "entregas"}{" "}
        <span className="text-base font-semibold text-ink-3">em {unidadesLabel(resumoAtual.unidades)}</span>
      </p>
      <p className={COMPARACAO}>
        {formatBRLInteger(resumoAtual.valor)} em produtos · frete {formatBRLInteger(resumoAtual.frete)}
        {resumoAtual.peso !== null ? ` · ${formatKg(resumoAtual.peso)}` : ""}
        {resumoAtual.diasMedio !== null && (
          <>
            {" "}· do pedido à entrega <strong className="font-semibold text-ink">{diasLabel(resumoAtual.diasMedio)}</strong>
          </>
        )}
      </p>
      <p className="mt-1 text-sm text-ink-3">
        {semComparacao
          ? `Sem entregas no mesmo trecho de ${mesAnteriorNome} para comparar.`
          : `Mesmo trecho de ${mesAnteriorNome}: ${resumoAnterior.entregas} ${resumoAnterior.entregas === 1 ? "entrega" : "entregas"}${resumoAnterior.diasMedio !== null ? `, ${diasLabel(resumoAnterior.diasMedio)}` : ""}.`}
      </p>
    </div>
  );
}

export default function EntreguesSection({
  getFranchiseName,
  onVerItens,
  onExcluirLote,
  excluindo,
  statusAba,
  onStatusAbaChange,
  idsBusca,
  testFranchiseIds,
  versao,
}) {
  const chaveBusca = idsBusca ? idsBusca.join(",") : null;
  const [mes, setMes] = useState(() => mesAtualBRT());
  const [selecionados, setSelecionados] = useState(new Set());
  // "Excluir selecionados" apaga de vez — pede confirmação antes de chamar onExcluirLote.
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [doMes, setDoMes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  // Falha na busca não pode virar "nenhum pedido neste mês" calado.
  const [erroBusca, setErroBusca] = useState(false);
  const [refetchToken, setRefetchToken] = useState(0);
  const [verTodos, setVerTodos] = useState(false);

  const limitesDoMes = useMemo(() => limitesMesBRT(mes), [mes]);

  useEffect(() => {
    let alive = true;
    setCarregando(true);
    setErroBusca(false);
    setVerTodos(false);
    // "entregue" usa delivered_at como referência de mês; "cancelado" não tem data própria
    // de cancelamento no schema, então usa ordered_at — igual ao comportamento anterior.
    const colunaRef = statusAba === "entregue" ? "delivered_at" : "ordered_at";
    const ids = chaveBusca === null ? null : chaveBusca.split(",").filter(Boolean);
    const buscar = (columns) => {
      if (ids) {
        return ids.length === 0
          ? Promise.resolve([])
          : PurchaseOrder.filter({ status: statusAba, franchise_id: ids }, `-${colunaRef}`, LIMITE_BUSCA, { columns });
      }
      return PurchaseOrder.filter({ status: statusAba }, `-${colunaRef}`, null, {
        columns,
        gte: { [colunaRef]: limitesDoMes.inicio },
        lte: { [colunaRef]: limitesDoMes.fim },
      });
    };
    // S15: tenta com as colunas da conferência; banco sem elas -> um degrau a menos.
    const volta = (cols) => (error) => (colunaAusente(error) ? buscar(cols) : Promise.reject(error));
    buscar(`${COLUNAS_PEDIDO}, ${COLUNAS_CONFERENCIA}`)
      .catch(volta(COLUNAS_PEDIDO))
      .then((data) => {
        if (!alive) return;
        setDoMes((data || []).filter((o) => !testFranchiseIds?.has(o.franchise_id)));
      })
      .catch((error) => {
        if (!alive) return;
        console.error("Erro ao carregar histórico de pedidos:", error);
        setDoMes([]);
        setErroBusca(true);
      })
      .finally(() => {
        if (alive) setCarregando(false);
      });
    return () => {
      alive = false;
    };
  }, [limitesDoMes, statusAba, chaveBusca, testFranchiseIds, versao, refetchToken]);

  // Trocou a busca: o que saiu da vista sai da seleção (excluir é para sempre).
  useEffect(() => { setSelecionados(new Set()); }, [chaveBusca]);

  const toggleSelecionado = (id) => {
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Só limpa a seleção quando a exclusão deu certo — `onExcluirLote` (excluirCancelados na
  // página) agora devolve true/false em vez de engolir o erro numa promise sempre resolvida.
  const confirmarExcluirSelecionados = async () => {
    const ok = await onExcluirLote(Array.from(selecionados));
    if (ok) { setSelecionados(new Set()); setRefetchToken((t) => t + 1); }
    setConfirmarExclusao(false);
  };

  const chips = (
    <div role="group" aria-label="Situação" className="flex gap-2">
      {[
        { k: "entregue", label: "Entregues" },
        { k: "cancelado", label: "Cancelados" },
      ].map((t) => (
        <button
          key={t.k}
          type="button"
          aria-pressed={statusAba === t.k}
          onClick={() => { onStatusAbaChange(t.k); setSelecionados(new Set()); }}
          className={`${CHIP} ${statusAba === t.k ? CHIP_ATIVO : CHIP_INATIVO}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
    <section aria-label="Entregues" className="space-y-3">
      {idsBusca ? (
        <SectionTitle titulo="Histórico" ajuda="Todos os meses, os mais novos primeiro" acao={chips} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <MonthStepper mes={mes} max={mesAtualBRT()} onChange={(novo) => { setMes(novo); setSelecionados(new Set()); }} />
            {chips}
          </div>
          {statusAba === "entregue" && <ResumoMesCard mes={mes} testFranchiseIds={testFranchiseIds} versao={versao} />}
        </>
      )}

          {statusAba === "cancelado" && selecionados.size > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-err/30 bg-err/5 px-4 py-2.5">
              <span className="text-sm font-medium text-ink">{selecionados.size} selecionado{selecionados.size > 1 ? "s" : ""}</span>
              <button
                type="button"
                onClick={() => setConfirmarExclusao(true)}
                disabled={excluindo}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-err px-3 text-sm font-bold text-white disabled:opacity-60"
              >
                <MaterialIcon icon="delete" size={14} aria-hidden="true" />
                Excluir selecionados
              </button>
            </div>
          )}

          {carregando ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl motion-reduce:animate-none" />)}
            </div>
          ) : erroBusca ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-err/30 bg-white p-5 text-sm text-err">
              Não foi possível carregar o histórico.
              <button type="button" onClick={() => setRefetchToken((t) => t + 1)} className="min-h-10 rounded-xl border border-surface-line px-4 font-semibold text-ink hover:bg-surface">
                Tentar de novo
              </button>
            </div>
          ) : doMes.length === 0 ? (
            <div className="rounded-2xl border border-surface-line bg-white p-5 text-sm text-ink-3">
              Nenhum pedido {statusAba === "entregue" ? "entregue" : "cancelado"}{idsBusca ? "" : " neste mês"}.
            </div>
          ) : (
            <div className={LISTA}>
              <div className="divide-y divide-surface-line">
                {(verTodos ? doMes : doMes.slice(0, PRIMEIROS)).map((order) => {
                  const frete = freteSalvo(order) || 0;
                  return (
                    <div key={order.id} className="flex items-center gap-3 px-4 csm:px-5">
                      {statusAba === "cancelado" && (
                        <label className="-m-3 flex shrink-0 cursor-pointer items-center p-3">
                          <input
                            type="checkbox"
                            checked={selecionados.has(order.id)}
                            onChange={() => toggleSelecionado(order.id)}
                            className="h-5 w-5 rounded border-ink-4 accent-brand"
                            aria-label={`Selecionar pedido de ${getFranchiseName(order.franchise_id)}`}
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => onVerItens(order)}
                        aria-label={`Ver itens do pedido de ${getFranchiseName(order.franchise_id)}`}
                        className="group flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-ink group-hover:underline">{getFranchiseName(order.franchise_id)}</span>
                          <span className="block text-sm text-ink-3">
                            {order.status === "entregue" && order.delivered_at
                              ? `entregue em ${new Date(order.delivered_at).toLocaleDateString("pt-BR")}`
                              : `pedido em ${order.ordered_at ? new Date(order.ordered_at).toLocaleDateString("pt-BR") : "—"}`}
                            {!semPeso(order) && ` · ${formatKg(order.total_weight_kg)}`}
                          </span>
                        </span>
                        <span className="shrink-0 text-right text-sm tabular-nums">
                          <span className="block font-semibold text-ink">
                            {formatBRL(order.total_amount)}
                          </span>
                          <span className="block text-ink-3">
                            {order.received_mode === "divergente" && order.ordered_total_amount != null
                              ? `pedido ${formatBRL(order.ordered_total_amount)}`
                              : frete > 0 ? `frete ${formatBRL(frete)}` : "sem frete"}
                          </span>
                        </span>
                        <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
              {!verTodos && doMes.length > PRIMEIROS && (
                <button
                  type="button"
                  onClick={() => setVerTodos(true)}
                  className="flex min-h-12 w-full items-center justify-center gap-1 border-t border-surface-line text-sm font-semibold text-brand hover:bg-surface"
                >
                  Ver os outros {doMes.length - PRIMEIROS}
                  <MaterialIcon icon="expand_more" size={18} aria-hidden="true" />
                </button>
              )}
              {idsBusca && (verTodos || doMes.length <= PRIMEIROS) && doMes.length >= LIMITE_BUSCA && (
                <p className="border-t border-surface-line px-4 py-3 text-sm text-ink-3 csm:px-5">Só os {LIMITE_BUSCA} mais novos. Escreva o nome mais completo para ver menos unidades.</p>
              )}
            </div>
          )}
    </section>

    <Dialog open={!!confirmarExclusao} onOpenChange={(open) => { if (!open) setConfirmarExclusao(false); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
            <MaterialIcon icon="delete" size={20} className="text-err" />
            Excluir pedidos cancelados
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-ink-2">
          Excluir {selecionados.size} pedido{selecionados.size > 1 ? "s" : ""} permanentemente? Essa ação não pode ser desfeita.
        </p>
        <DialogFooter className="flex gap-2 justify-end">
          <Button variant="outline" size="sm" onClick={() => setConfirmarExclusao(false)} disabled={excluindo} className="min-h-10 border-ink-4 text-ink-2 rounded-xl">
            Voltar
          </Button>
          <Button
            size="sm"
            onClick={confirmarExcluirSelecionados}
            disabled={excluindo}
            className="min-h-10 bg-err hover:bg-brand text-white font-bold rounded-xl gap-1"
          >
            {excluindo ? (
              <MaterialIcon icon="progress_activity" size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <MaterialIcon icon="delete" size={16} aria-hidden="true" />
            )}
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
