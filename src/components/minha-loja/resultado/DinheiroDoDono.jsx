// Dinheiro do dono (08/12/2026): aporte e retirada, FORA do Sobrou. Regras em @/lib/donoMovimentos;
// tabela `dono_movimentos`. Pedido do Marcos (Eng. Coelho): registrar o dinheiro que ele põe do
// bolso enquanto a unidade não dá lucro, e ver quando ele volta.
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DonoMovimento } from "@/entities/all";
import { formatBRL } from "@/lib/formatters";
import { TIPOS_DONO, validarMovimento, lerValorBR } from "@/lib/donoMovimentos";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";
import { CARTAO, H2, BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";

const CAP = "text-xs text-ink-3";
const VAL = "font-plus-jakarta font-bold tabular-nums text-ink";
const CAMPO = "h-11 w-full min-w-0 rounded-xl border border-surface-line bg-white px-3 text-sm text-ink";

// --------------------------------------------------------------- formulário
function FormMovimento({ open, onOpenChange, movimento, franchiseId, currentUser, onSalvo }) {
  const editando = !!movimento?.id;
  const [tipo, setTipo] = useState("aporte");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(format(new Date(), "yyyy-MM-dd"));
  const [descricao, setDescricao] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTipo(movimento?.tipo || "aporte");
    setValor(movimento?.valor != null ? String(movimento.valor).replace(".", ",") : "");
    setData(movimento?.data || format(new Date(), "yyyy-MM-dd"));
    setDescricao(movimento?.descricao || "");
  }, [open, movimento]);

  const salvar = async (e) => {
    e.preventDefault();
    const erro = validarMovimento({ tipo, valor, data });
    if (erro) {
      toast.error(erro);
      return;
    }
    setSalvando(true);
    try {
      const linha = {
        franchise_id: franchiseId,
        tipo,
        valor: lerValorBR(valor),
        data,
        descricao: descricao.trim() || null,
      };
      if (editando) {
        await DonoMovimento.update(movimento.id, linha);
      } else {
        await DonoMovimento.create({ ...linha, created_by: currentUser?.id || null });
      }
      try { registrarEvento(editando ? "dono_movimento_editado" : `dono_${tipo}_registrado`); } catch { /* telemetria não derruba */ }
      toast.success(tipo === "aporte" ? "Dinheiro colocado registrado!" : "Retirada registrada!");
      onSalvo();
    } catch (err) {
      console.error("Erro ao salvar aporte/retirada:", err);
      toast.error(safeErrorMessage(err, "Não foi possível salvar. Tente de novo."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()} className="w-[calc(100vw-1rem)] p-4 sm:w-full sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta">{editando ? "Editar" : "Dinheiro do dono"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="O que aconteceu">
            {Object.values(TIPOS_DONO).map((t) => {
              const ativo = tipo === t.valor;
              return (
                <button
                  key={t.valor}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => setTipo(t.valor)}
                  className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border px-2 text-sm font-semibold ${
                    ativo ? "border-brand-dark bg-brand-soft text-brand-dark" : "border-surface-line bg-white text-ink-2 hover:bg-surface"
                  }`}
                >
                  <MaterialIcon icon={t.icone} size={22} aria-hidden="true" />
                  {t.rotulo}
                </button>
              );
            })}
          </div>
          <p className={CAP}>{TIPOS_DONO[tipo].ajuda}</p>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink-3">
              Valor (R$)
              <input
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))}
                placeholder="0,00"
                className={CAMPO}
                autoFocus={!editando}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink-3">
              Data
              <input type="date" value={data} max={format(new Date(), "yyyy-MM-dd")} onChange={(e) => setData(e.target.value)} className={CAMPO} />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-3">
            Para quê? (opcional)
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              maxLength={200}
              placeholder={tipo === "aporte" ? "Ex.: pagar o pedido da fábrica" : "Ex.: retirada do mês"}
              className={CAMPO}
            />
          </label>

          <p className="rounded-xl bg-surface px-3 py-2.5 text-xs text-ink-2">
            Não conta como venda nem como gasto: o Sobrou do mês não muda.
          </p>

          <div className="flex gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className={`${BTN_SECUNDARIO} min-h-[44px] flex-1`}>Cancelar</button>
            <button type="submit" disabled={salvando} className={`${BTN_PRIMARIO} min-h-[44px] flex-1`}>
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------------- seção
export default function DinheiroDoDono({ resumo, carregou, emPeriodo, franchiseId, currentUser, onMudou }) {
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [apagando, setApagando] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const abrirNovo = () => { setEditando(null); setFormAberto(true); };
  const abrirEdicao = (m) => { setEditando(m); setFormAberto(true); };
  const apagar = async () => {
    if (!apagando || ocupado) return;
    setOcupado(true);
    try {
      await DonoMovimento.delete(apagando.id);
      toast.success("Apagado.");
      setApagando(null);
      onMudou();
    } catch (err) {
      console.error(err);
      toast.error(safeErrorMessage(err, "Não foi possível apagar."));
    } finally {
      setOcupado(false);
    }
  };

  const noRecorte = emPeriodo ? "neste período" : "neste mês";
  const r = resumo;

  return (
    <section className="flex flex-col gap-2.5" aria-label="Dinheiro do dono">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={H2}>Dinheiro do dono</h2>
        {carregou && (
          <button type="button" onClick={abrirNovo} className={`${BTN_SECUNDARIO} min-h-[44px]`}>
            <MaterialIcon icon="add" size={18} aria-hidden="true" />
            Colocar ou tirar
          </button>
        )}
      </div>

      <div className={`${CARTAO} space-y-3`}>
        {!carregou ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-2">Não deu para carregar o dinheiro do dono agora.</p>
            <button type="button" onClick={onMudou} className={`${BTN_SECUNDARIO} min-h-[44px]`}>Tentar de novo</button>
          </div>
        ) : !r.temAlgum ? (
          <div className="space-y-1">
            <p className="text-sm text-ink">
              Colocou dinheiro do seu bolso na unidade? Registre aqui para saber quanto já investiu e quando ele voltou.
            </p>
            <p className={CAP}>Não conta como venda nem como gasto: o Sobrou não muda.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <div className={CAP}>Você colocou, desde o começo</div>
                <div className={`${VAL} text-lg`}>{formatBRL(r.aportado)}</div>
              </div>
              <div className="min-w-0">
                <div className={CAP}>Você já tirou</div>
                <div className={`${VAL} text-lg`}>{formatBRL(r.retirado)}</div>
              </div>
            </div>
            {r.aportado === 0 && r.retirado > 0 && (
              <p className="text-sm text-ink">
                Você registrou só retiradas. Se colocou dinheiro seu na unidade antes, registre também, para ver quanto já voltou.
              </p>
            )}
            {r.aportado > 0 && (
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-line" aria-hidden="true">
                  <div className="h-full rounded-full bg-ok" style={{ width: `${r.pctVoltou}%` }} />
                </div>
                <p className="text-sm text-ink">
                  {r.faltaVoltar > 0
                    ? <>Falta voltar <strong className="font-semibold">{formatBRL(r.faltaVoltar)}</strong> do que você investiu ({r.pctVoltou}% já voltou).</>
                    : r.voltouAMais > 0
                      ? <>Já voltou tudo o que você colocou e mais <strong className="font-semibold">{formatBRL(r.voltouAMais)}</strong>.</>
                      : <>Já voltou tudo o que você colocou.</>}
                </p>
              </div>
            )}

            <div className="border-t border-surface-line pt-2.5">
              <div className={`${CAP} mb-1`}>
                {r.noRecorte.length === 0
                  ? `Nada ${noRecorte}.`
                  : `${noRecorte.charAt(0).toUpperCase() + noRecorte.slice(1)}: colocou ${formatBRL(r.aportadoNoRecorte)} · tirou ${formatBRL(r.retiradoNoRecorte)}`}
              </div>
              <ul className="divide-y divide-surface-line">
                {r.noRecorte.map((m) => {
                  const t = TIPOS_DONO[m.tipo];
                  const aporte = m.tipo === "aporte";
                  return (
                    <li key={m.id} className="flex items-center gap-2 py-1.5">
                      <MaterialIcon icon={t.icone} size={18} className={aporte ? "text-ok-ink" : "text-brand-dark"} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink">{m.descricao || t.curto}</div>
                        <div className={`${CAP} truncate`}>{m.data ? format(parseISO(m.data), "dd/MM/yy") : "—"} · {aporte ? "colocou" : "tirou"}</div>
                      </div>
                      <span className={`${VAL} shrink-0 text-sm ${aporte ? "" : "!text-brand-dark"}`}>
                        {aporte ? "+" : "-"} {formatBRL(m.valor)}
                      </span>
                      <button type="button" onClick={() => abrirEdicao(m)} aria-label="Editar" title="Editar"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface md:h-9 md:w-9">
                        <MaterialIcon icon="edit" size={18} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => setApagando(m)} aria-label="Apagar" title="Apagar"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface hover:text-brand md:h-9 md:w-9">
                        <MaterialIcon icon="delete" size={18} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </div>

      <FormMovimento
        open={formAberto}
        onOpenChange={setFormAberto}
        movimento={editando}
        franchiseId={franchiseId}
        currentUser={currentUser}
        onSalvo={() => { setFormAberto(false); setEditando(null); onMudou(); }}
      />

      <Dialog open={!!apagando} onOpenChange={(v) => !v && setApagando(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] p-4 sm:w-full sm:max-w-sm sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-plus-jakarta">Apagar este lançamento?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-ink-2">
            {apagando ? `${TIPOS_DONO[apagando.tipo]?.curto || ""} de ${formatBRL(apagando.valor)}.` : ""} Não dá para desfazer.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => setApagando(null)} className={`${BTN_SECUNDARIO} min-h-[44px] flex-1`}>Cancelar</button>
            <button type="button" onClick={apagar} disabled={ocupado} className={`${BTN_PRIMARIO} min-h-[44px] flex-1`}>Apagar</button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
