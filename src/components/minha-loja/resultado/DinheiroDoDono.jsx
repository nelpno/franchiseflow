// Dinheiro do dono (08/12/2026): aporte e retirada, FORA do Sobrou. Regras em @/lib/donoMovimentos;
// tabela `dono_movimentos`. Pedido do Marcos (Eng. Coelho): registrar o dinheiro que ele põe do
// bolso enquanto a unidade não dá lucro, e ver quando ele volta. A linha inteira abre o lançamento, e o
// Apagar fica lá dentro (24/12/2026: lápis e lixeira cortavam a data no celular).
import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CAMPO, JANELA_FORM, PAR_DE_CAMPOS, RODAPE_FORM, ROTULO_CAMPO, focoAoAbrir, selecionaTudo } from "@/components/minha-loja/lancamentoUi";
import { DonoMovimento } from "@/entities/all";
import { formatBRL } from "@/lib/formatters";
import { TIPOS_DONO, validarMovimento, lerValorBR } from "@/lib/donoMovimentos";
import { valorParaCampo } from "@/lib/gastosRapidos";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";
import { CARTAO, H2, BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";

const CAP = "text-xs text-ink-3";
const VAL = "font-plus-jakarta font-bold tabular-nums text-ink";

// --------------------------------------------------------------- formulário
function FormMovimento({ open, onOpenChange, movimento, franchiseId, currentUser, onSalvo, onApagar }) {
  const editando = !!movimento?.id;
  const [tipo, setTipo] = useState("aporte");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(format(new Date(), "yyyy-MM-dd"));
  const [descricao, setDescricao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setTipo(movimento?.tipo || "aporte");
    setValor(valorParaCampo(movimento?.valor));
    setData(movimento?.data || format(new Date(), "yyyy-MM-dd"));
    setDescricao(movimento?.descricao || "");
  }, [open, movimento]);

  const salvar = async (e) => {
    e.preventDefault();
    if (salvandoRef.current) return;
    const erro = validarMovimento({ tipo, valor, data });
    if (erro) {
      toast.error(erro);
      return;
    }
    salvandoRef.current = true;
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
      salvandoRef.current = false;
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()} onOpenAutoFocus={focoAoAbrir} className={JANELA_FORM}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-plus-jakarta">{editando ? "Editar lançamento" : "Dinheiro do dono"}</DialogTitle>
          <DialogDescription className="!mt-2 text-sm text-ink-2">Fica fora do Sobrou: não é venda nem gasto.</DialogDescription>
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
                  className={`flex h-12 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-1 text-sm font-semibold ${
                    ativo ? "border-brand-dark bg-brand-soft text-brand-dark" : "border-surface-line bg-white text-ink-2 active:bg-surface md:hover:bg-surface"
                  }`}
                >
                  <MaterialIcon icon={t.icone} size={20} aria-hidden="true" />
                  {t.rotulo}
                </button>
              );
            })}
          </div>
          <p className="!mt-2 text-xs text-ink-3">{TIPOS_DONO[tipo].ajuda}</p>

          <div className={PAR_DE_CAMPOS}>
            <label className={ROTULO_CAMPO}>
              Valor (R$)
              <Input
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))}
                onFocus={selecionaTudo}
                placeholder="0,00"
                autoComplete="off"
                className={`${CAMPO} tabular-nums`}
              />
            </label>
            <label className={ROTULO_CAMPO}>
              Data
              <Input type="date" value={data} max={format(new Date(), "yyyy-MM-dd")} onChange={(e) => setData(e.target.value)} className={`${CAMPO} pr-2`} />
            </label>
          </div>

          <label className={ROTULO_CAMPO}>
            Para quê?
            <Input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              maxLength={200}
              placeholder="Opcional"
              autoComplete="off"
              className={CAMPO}
            />
          </label>

          <div className={RODAPE_FORM}>
            {editando
              ? <button type="button" onClick={() => onApagar(movimento)} className={`${BTN_SECUNDARIO} h-12 flex-1 !text-err`}>Apagar</button>
              : <button type="button" onClick={() => onOpenChange(false)} className={`${BTN_SECUNDARIO} h-12 flex-1`}>Cancelar</button>}
            <button type="submit" disabled={salvando} className={`${BTN_PRIMARIO} h-12 flex-1`}>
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
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className={H2}>Dinheiro do dono</h2>
        {carregou && (
          <button type="button" onClick={abrirNovo} className={`${BTN_SECUNDARIO} h-11 shrink-0`}>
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
                <div className={CAP}>Colocou até hoje</div>
                <div className={`${VAL} text-lg`}>{formatBRL(r.aportado)}</div>
              </div>
              <div className="min-w-0">
                <div className={CAP}>Tirou até hoje</div>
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
              <div className={CAP}>
                {r.noRecorte.length === 0
                  ? `Nada ${noRecorte}.`
                  : `${noRecorte.charAt(0).toUpperCase() + noRecorte.slice(1)}${r.noRecorte.length > 2 ? `: colocou ${formatBRL(r.aportadoNoRecorte)} · tirou ${formatBRL(r.retiradoNoRecorte)}` : ""}`}
              </div>
              <ul className="-mx-4 -mb-4 divide-y divide-surface-line sm:-mx-5 sm:-mb-5">
                {r.noRecorte.map((m) => {
                  const t = TIPOS_DONO[m.tipo];
                  const aporte = m.tipo === "aporte";
                  return (
                    <li key={m.id}>
                      <button type="button" onClick={() => abrirEdicao(m)} title="Abrir este lançamento"
                        className="flex min-h-14 w-full touch-manipulation items-center gap-3 px-4 py-2 text-left transition-colors active:bg-surface sm:px-5 md:hover:bg-surface">
                        <MaterialIcon icon={t.icone} size={20} className={`shrink-0 ${aporte ? "text-ok-ink" : "text-brand-dark"}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">{m.descricao || t.curto}</span>
                          <span className={`${CAP} block`}>{m.data ? format(parseISO(m.data), emPeriodo ? "dd/MM/yy" : "dd/MM") : "—"} · {aporte ? "você colocou" : "você tirou"}</span>
                        </span>
                        <span className={`${VAL} shrink-0 text-sm ${aporte ? "" : "!text-brand-dark"}`}>
                          {aporte ? "+" : "-"} {formatBRL(m.valor)}
                        </span>
                        <MaterialIcon icon="chevron_right" size={20} className="-mr-1 shrink-0 text-ink-3" aria-hidden="true" />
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
        onApagar={(m) => { setFormAberto(false); setApagando(m); }}
      />

      <Dialog open={!!apagando} onOpenChange={(v) => !v && setApagando(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] p-4 sm:w-full sm:max-w-sm sm:p-6">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="font-plus-jakarta">Apagar este lançamento?</DialogTitle>
            <DialogDescription className="!mt-2 text-sm text-ink-2">
              {apagando ? `${TIPOS_DONO[apagando.tipo]?.curto || ""} de ${formatBRL(apagando.valor)}.` : ""} Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex gap-3">
            <button type="button" onClick={() => setApagando(null)} className={`${BTN_SECUNDARIO} h-11 flex-1`}>Cancelar</button>
            <button type="button" onClick={apagar} disabled={ocupado} className={`${BTN_PRIMARIO} h-11 flex-1`}>Apagar</button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
