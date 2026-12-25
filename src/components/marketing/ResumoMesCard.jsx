import React, { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_SECUNDARIO, CARTAO, H3_CARTAO } from "@/components/shared/adminUi";
import { useAuth } from "@/lib/AuthContext";
import { getMarketingAttribution, getFranchiseFunnelStats } from "@/entities/all";
import { resumoEquipeDigital, mesBRT } from "@/lib/pagamentos";
import { safeErrorMessage } from "@/lib/safeErrorMessage";

// Setas: até 12 meses para trás.
const MESES_ATRAS = 11;

// "Resumo do mês" em Marketing (01/10/2026). Morava em Mais › Pagamentos ("O que sua Equipe
// Digital fez"), mas Suzano e Itápolis procuraram em Marketing, ao lado da verba — veio para cá
// e saiu de lá. Abre no mês que já fechou (a pergunta é sempre "como foi o mês passado?").
// Sem recomendação de subir/manter verba: a régua do relatório mensal usa custo da conversa no
// Meta e a mediana da rede, que o app não tem (decisão do Nelson, 01/10/2026).
// 24/12/2026: as frases viraram um quadro de números (o PDF segue com as frases).
const SETA = "flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 transition-colors active:bg-surface-2 disabled:opacity-30 md:hover:bg-surface";
export default function ResumoMesCard() {
  const { selectedFranchise } = useAuth();
  const evoId = selectedFranchise?.evolution_instance_id;
  const [deslocamento, setDeslocamento] = useState(-1); // 0 = mês atual, -1 = anterior...
  const [resumo, setResumo] = useState(null); // null = carregando; [] = sem números
  const [gerando, setGerando] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const mes = mesBRT({ deslocamento });
  const outroAno = mes.chave.slice(0, 4) !== mesBRT().chave.slice(0, 4);
  const mesNome = format(new Date(`${mes.inicio}T12:00:00`), outroAno ? "MMMM 'de' yyyy" : "MMMM", { locale: ptBR });

  useEffect(() => {
    if (!evoId) return undefined;
    const controller = new AbortController();
    setResumo(null);
    Promise.allSettled([
      getMarketingAttribution(mes.chave, evoId, { signal: controller.signal }),
      getFranchiseFunnelStats(evoId, mes.inicio, mes.ate, { signal: controller.signal }),
    ]).then(([attr, funil]) => {
      if (!mountedRef.current || controller.signal.aborted) return;
      setResumo(resumoEquipeDigital({
        atribuicao: attr.status === "fulfilled" ? attr.value?.[0] || null : null,
        funil: funil.status === "fulfilled" ? funil.value : null,
      }));
    });
    return () => controller.abort();
  }, [evoId, mes.chave, mes.inicio, mes.ate]);

  if (!evoId) return null;

  const baixarPdf = async () => {
    if (!resumo?.length || gerando) return;
    setGerando(true);
    try {
      const { gerarResumoMesPdf } = await import("@/lib/resumoMesPdf");
      await gerarResumoMesPdf({
        linhas: resumo,
        nomeUnidade: selectedFranchise?.name || "Maxi Massas",
        mesNome: outroAno ? mesNome : `${mesNome} de ${mes.chave.slice(0, 4)}`,
        chave: mes.chave,
        emAndamento: deslocamento === 0,
      });
      toast.success("Resumo baixado.");
    } catch (err) {
      toast.error(safeErrorMessage(err, "Não foi possível gerar o PDF. Tente de novo."));
    } finally {
      if (mountedRef.current) setGerando(false);
    }
  };

  return (
    <section id="mkt-resumo" aria-labelledby="mkt-resumo-titulo" className={`${CARTAO} scroll-mt-20 transition-shadow`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="mkt-resumo-titulo" className={`${H3_CARTAO} min-w-0`}>Resumo de {mesNome}</h2>
        <div className="-my-2 -mr-2 flex shrink-0 items-center">
          <button type="button" onClick={() => setDeslocamento((d) => Math.max(-MESES_ATRAS, d - 1))} disabled={deslocamento <= -MESES_ATRAS} aria-label="Mês anterior" className={SETA}>
            <MaterialIcon icon="chevron_left" size={22} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setDeslocamento((d) => Math.min(0, d + 1))} disabled={deslocamento >= 0} aria-label="Próximo mês" className={SETA}>
            <MaterialIcon icon="chevron_right" size={22} aria-hidden="true" />
          </button>
        </div>
      </div>
      {deslocamento === 0 && <p className="mt-0.5 text-sm text-ink-2">Mês em andamento, números até hoje.</p>}

      {resumo === null ? (
        <div className="mt-4 grid grid-cols-2 gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[5.75rem] rounded-xl" />)}
        </div>
      ) : resumo.length === 0 ? (
        <p className="mt-4 rounded-xl bg-surface p-4 text-sm text-ink-2">
          {deslocamento < 0
            ? `Sem números do anúncio e do robô em ${mesNome}.`
            : "Os números do mês aparecem aqui assim que o anúncio e o robô começarem a trabalhar."}
        </p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {resumo.map((l, i) => (
              <div key={l.chave} className={`rounded-xl bg-surface p-3 ${resumo.length % 2 && i === resumo.length - 1 ? "col-span-2" : ""}`}>
                <dt className="text-sm font-medium text-ink-2">{l.rotulo}</dt>
                <dd>
                  <span className="mt-1 block font-plus-jakarta text-xl font-extrabold tabular-nums text-ink">{l.numero}</span>
                  <span className="block text-sm text-ink-2">{l.detalhe}</span>
                </dd>
              </div>
            ))}
          </dl>
          <button type="button" onClick={baixarPdf} disabled={gerando} className={`${BTN_SECUNDARIO} mt-3 h-11 w-full`}>
            <MaterialIcon icon="picture_as_pdf" size={18} aria-hidden="true" />
            {gerando ? "Gerando PDF..." : "Baixar em PDF"}
          </button>
        </>
      )}
    </section>
  );
}
