import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import MaterialIcon from "@/components/ui/MaterialIcon";
import HelpTip from "@/components/shared/HelpTip";
import { CHIP, CHIP_INATIVO } from "@/components/shared/adminUi";
import { ACRESCENTAR, Campo, ENTRADA, Seletor } from "@/components/vendedor/campos";
import { proximosFeriadosLivres } from "@/lib/feriados";
import { horaCurta } from "@/lib/freteModelo";
import { hojeBRT, novoItem, vencido, MOTIVOS_HORARIO_ESPECIAL, MAX_MOTIVO } from "@/lib/horarioEspecial";

/**
 * Horário especial com data (06/11/2026): feriado, viagem, evento. Vale só nas datas; o horário da semana não muda.
 * Formato e regras: src/lib/horarioEspecial.js (o robô lê a mesma coluna, franchise_configurations.horario_especial).
 * "Horário diferente" aceita período De/Até (07/12/2026, Suzano): ao salvar vira um item por dia no banco (horarioEspecial.js).
 * Item vencido aparece riscado e sai ao salvar (buildDbPayload).
 * Motivo (26/11/2026, Suzano): opcional; o robô conta ao cliente ("nesse dia estamos em evento externo"). "_outro" é só da
 * tela (abre o campo de texto) e some no normalizar.
 * 24/12/2026: cada dia é uma linha (toca e abre os campos) e os próximos feriados são botões que já marcam "fechado".
 */
const dia = (iso) => { try { return format(parseISO(iso), "EEEEEE, dd/MM", { locale: ptBR }); } catch { return ""; } };
const comMaiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function quando(x) {
  if (!x.de) return "Escolha o dia";
  return comMaiuscula(x.ate && x.ate !== x.de ? `${dia(x.de)} a ${dia(x.ate)}` : dia(x.de));
}

function oque(x, duas) {
  return [
    x.tipo === "horario" ? (x.abre && x.fecha ? `Das ${horaCurta(x.abre)} às ${horaCurta(x.fecha)}` : "Horário diferente") : "Fechado",
    x.motivo,
    duas && x.vale === "entrega" ? "só entrega" : duas && x.vale === "retirada" ? "só retirada" : "",
  ].filter(Boolean).join(" · ");
}

export default function HorarioEspecialCard({ value, onChange, hasDelivery, hasPickup }) {
  const lista = Array.isArray(value) ? value : [];
  const hoje = hojeBRT();
  const duas = !!hasDelivery && !!hasPickup;
  const [aberto, setAberto] = useState(null); // índice da linha com os campos à mostra
  const set = (i, patch) => onChange(lista.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const acrescentar = (item, abrir) => { onChange([...lista, item]); setAberto(abrir ? lista.length : null); };
  const apagar = (i) => { onChange(lista.filter((_, j) => j !== i)); setAberto(null); };
  const feriados = proximosFeriadosLivres(lista, { hoje });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-ink-2">
        Feriado, viagem ou evento. Vale só nessas datas: o horário da semana não muda. <HelpTip tip="horarioEspecial" />
      </p>
      {lista.length > 0 && (
        <ul className="divide-y divide-surface-line rounded-xl border border-surface-line">
          {lista.map((x, i) => {
            const passou = vencido(x, hoje);
            const horario = x.tipo === "horario";
            const outroMotivo = x._outro || (x.motivo && !MOTIVOS_HORARIO_ESPECIAL.includes(x.motivo));
            const mostra = aberto === i || !x.de;
            return (
              <li key={i}>
                <div className="flex items-center">
                  <button type="button" onClick={() => setAberto(mostra ? null : i)} aria-expanded={mostra}
                    className="flex min-h-14 min-w-0 flex-1 touch-manipulation items-center gap-3 rounded-xl py-2 pl-3 text-left transition-colors active:bg-surface md:hover:bg-surface">
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-semibold text-ink ${passou ? "line-through opacity-60" : ""}`}>{quando(x)}</span>
                      <span className="mt-0.5 block text-xs text-ink-2">{passou ? "Já passou: sai da lista quando você salvar" : oque(x, duas)}</span>
                    </span>
                    <MaterialIcon icon="expand_more" size={22} className={`shrink-0 text-ink-3 transition-transform ${mostra ? "rotate-180" : ""}`} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={`Apagar ${x.de ? ddmm(x.de) : "este dia"}`} onClick={() => apagar(i)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-3 transition-colors hover:text-err">
                    <MaterialIcon icon="delete" size={20} aria-hidden="true" />
                  </button>
                </div>
                {mostra && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-4 border-t border-surface-line bg-surface px-3 pb-4 pt-3 md:grid-cols-3">
                    <Campo rotulo="De">
                      <input type="date" className={ENTRADA} min={passou ? undefined : hoje} value={x.de || ""}
                        onChange={(e) => { const de = e.target.value; set(i, { de, ate: !x.ate || x.ate < de ? de : x.ate }); setAberto(i); }} />
                    </Campo>
                    <Campo rotulo="Até">
                      <input type="date" className={ENTRADA} min={x.de || hoje} value={x.ate || x.de || ""} onChange={(e) => set(i, { ate: e.target.value })} />
                    </Campo>
                    <Campo rotulo="Como fica" className="col-span-2 md:col-span-1">
                      <Seletor value={horario ? "horario" : "fechado"}
                        onChange={(e) => (e.target.value === "horario"
                          ? set(i, { tipo: "horario", abre: x.abre || "09:00", fecha: x.fecha || "13:00" })
                          : set(i, { tipo: "fechado", abre: undefined, fecha: undefined }))}>
                        <option value="fechado">Fechado</option>
                        <option value="horario">Horário diferente</option>
                      </Seletor>
                    </Campo>
                    {horario && (
                      <>
                        <Campo rotulo="Abre"><input type="time" className={ENTRADA} value={x.abre || ""} onChange={(e) => set(i, { abre: e.target.value })} /></Campo>
                        <Campo rotulo="Fecha"><input type="time" className={ENTRADA} value={x.fecha || ""} onChange={(e) => set(i, { fecha: e.target.value })} /></Campo>
                      </>
                    )}
                    <Campo rotulo="Motivo (opcional)" className="col-span-2 md:col-span-1">
                      <Seletor value={outroMotivo ? "outro" : x.motivo || ""}
                        onChange={(e) => (e.target.value === "outro"
                          ? set(i, { _outro: true, motivo: MOTIVOS_HORARIO_ESPECIAL.includes(x.motivo) ? "" : x.motivo || "" })
                          : set(i, { _outro: undefined, motivo: e.target.value || undefined }))}>
                        <option value="">Sem motivo</option>
                        {MOTIVOS_HORARIO_ESPECIAL.map((m) => <option key={m} value={m}>{m}</option>)}
                        <option value="outro">Outro…</option>
                      </Seletor>
                    </Campo>
                    {outroMotivo && (
                      <Campo rotulo="Qual motivo" className="col-span-2 md:col-span-1">
                        <input type="text" className={ENTRADA} maxLength={MAX_MOTIVO} placeholder="Ex.: Reforma"
                          value={x.motivo || ""} onChange={(e) => set(i, { _outro: true, motivo: e.target.value })} />
                      </Campo>
                    )}
                    {duas && (
                      <Campo rotulo="Vale para" className="col-span-2 md:col-span-1">
                        <Seletor value={x.vale || "ambos"} onChange={(e) => set(i, { vale: e.target.value })}>
                          <option value="ambos">Entrega e retirada</option>
                          <option value="entrega">Só entrega</option>
                          <option value="retirada">Só retirada</option>
                        </Seletor>
                      </Campo>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {feriados.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-ink-2">Vai fechar em algum destes?</p>
          <div className="flex flex-wrap gap-2">
            {feriados.map((f) => (
              <button key={f.data} type="button" className={`${CHIP} touch-manipulation gap-1 ${CHIP_INATIVO}`}
                onClick={() => acrescentar({ de: f.data, ate: f.data, tipo: "fechado", vale: "ambos", motivo: "Feriado" }, false)}>
                <MaterialIcon icon="add" size={18} className="-ml-1 text-ink-3" aria-hidden="true" />{f.nome}, {ddmm(f.data)}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" onClick={() => acrescentar(novoItem(), true)} className={ACRESCENTAR}>
        <MaterialIcon icon="add" size={18} aria-hidden="true" />Adicionar outro dia
      </button>
    </div>
  );
}
