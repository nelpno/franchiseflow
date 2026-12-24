// "Dia 25 é Natal: sua unidade vai atender?" (24/12/2026). Aparece só para a franqueada, de 7 dias antes até o feriado,
// e só se a unidade costuma abrir naquele dia da semana e ainda não marcou horário especial. "Vou fechar" grava o
// horário especial na hora (um toque, com Desfazer); "Abro normal" guarda a resposta neste aparelho e não pergunta mais.
// Regras: src/lib/feriados.js. A mesma pergunta aparece no Cardápio digital (quem abre por lá não passa pela Início).
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { FranchiseConfiguration } from "@/entities/all";
import { useAuth } from "@/lib/AuthContext";
import { comFeriadoFechado, feriadoAPerguntar, semFeriadoFechado } from "@/lib/feriados";
import { sameValue } from "@/lib/configSave";
import { formatDateOnly } from "@/lib/dateOnly";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";
import { BTN_CONTORNO_MARCA, BTN_SECUNDARIO, LINK_ACAO, TOM_MAXI } from "@/components/shared/adminUi";

const chave = (evo) => `maxi.feriado_atende.${evo}`;
function lerRespondidos(evo) {
  try { const v = JSON.parse(localStorage.getItem(chave(evo)) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}

export default function InicioFeriado({ evoId, config, onMudou, className = "mb-4" }) {
  const { user } = useAuth();
  const [respondidos, setRespondidos] = useState(() => lerRespondidos(evoId));
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setRespondidos(lerRespondidos(evoId)); }, [evoId]);

  // config de outra unidade (troca no meio da carga) não pergunta nada
  const daUnidade = config?.id && config.franchise_evolution_instance_id === evoId ? config : null;
  const feriado = user?.role === "franchisee" ? feriadoAPerguntar(daUnidade, { respondidos }) : null;

  const visto = useRef(null);
  const marca = feriado ? `${evoId}|${feriado.data}` : null;
  useEffect(() => {
    if (!marca || visto.current === marca) return;
    visto.current = marca;
    registrarEvento("feriado_pergunta_vista", { detalhe: marca.split("|")[1], semClarity: true });
  }, [marca]);
  if (!feriado) return null;

  const { data, nome, dias } = feriado;
  const quando = dias === 0 ? "Hoje" : dias === 1 ? `Amanhã, ${formatDateOnly(data, "dd/MM")},` : `${formatDateOnly(data, "EEEE, dd/MM").replace(/^./, (l) => l.toUpperCase())},`;

  // Lê a coluna antes de gravar: outra aba ou o suporte pode ter mexido nela depois que a Início abriu.
  const gravar = async (mudar) => {
    const [atual] = await FranchiseConfiguration.filter({ id: daUnidade.id }, null, 1, { columns: "id, horario_especial" });
    if (!atual) throw new Error("Configuração da unidade não encontrada");
    const nova = mudar(atual.horario_especial);
    if (!sameValue(nova, atual.horario_especial || [])) await FranchiseConfiguration.update(daUnidade.id, { horario_especial: nova });
    onMudou?.({ horario_especial: nova });
  };

  const fechar = async () => {
    if (salvando) return;
    setSalvando(true);
    try {
      await gravar((lista) => comFeriadoFechado(lista, data, { hasDelivery: daUnidade.has_delivery !== false, hasPickup: !!daUnidade.has_pickup }));
      registrarEvento("feriado_resposta", { detalhe: `fechar ${data}` });
      toast.success(`Fechado em ${formatDateOnly(data, "dd/MM")}. O robô e o cardápio já avisam o cliente.`, {
        duration: 10000,
        action: {
          label: "Desfazer",
          onClick: () => gravar((lista) => semFeriadoFechado(lista, data))
            .then(() => toast.success("Desfeito."))
            .catch((err) => toast.error(safeErrorMessage(err, "Não consegui desfazer. Mude em Meu robô, Horário especial."))),
        },
      });
    } catch (err) {
      console.error("Erro ao gravar o feriado:", err);
      toast.error(safeErrorMessage(err, "Não consegui salvar. Tente de novo."));
    } finally {
      setSalvando(false);
    }
  };

  const abrirNormal = () => {
    const novo = [...respondidos.filter((d) => d >= data), data].slice(-6);
    try { localStorage.setItem(chave(evoId), JSON.stringify(novo)); } catch { /* sem armazenamento: vale só nesta visita */ }
    setRespondidos(novo);
    registrarEvento("feriado_resposta", { detalhe: `abrir ${data}` });
    toast.success(`Certo: ${formatDateOnly(data, "dd/MM")} como um dia normal.`);
  };

  return (
    <aside className={`${TOM_MAXI} ${className}`} aria-label={`Feriado: ${nome}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-brand-gold-ink">
          <MaterialIcon icon="calendar_clock" size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-plus-jakarta text-base font-bold leading-snug text-ink">
            {quando} é {nome}. {dias === 0 ? "Sua unidade está atendendo?" : "Sua unidade vai atender?"}
          </p>
          <p className="mt-1 text-sm text-ink-2">Sem resposta, o robô e o cardápio vendem para esse dia como num dia normal.</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <button type="button" onClick={fechar} disabled={salvando} className={`${BTN_CONTORNO_MARCA} min-h-11`}>
          {salvando ? "Salvando..." : dias === 0 ? "Estou fechado" : "Vou fechar"}
        </button>
        <button type="button" onClick={abrirNormal} disabled={salvando} className={`${BTN_SECUNDARIO} min-h-11`}>
          {dias === 0 ? "Aberto normal" : "Abro normal"}
        </button>
        <Link to="/FranchiseSettings?etapa=2&bloco=horario-especial" className={`${LINK_ACAO} col-span-2 justify-center sm:ml-2`}>
          Abro em outro horário
          <MaterialIcon icon="chevron_right" size={18} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
