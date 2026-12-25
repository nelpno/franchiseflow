import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams, useNavigate, useLocation, Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  User,
  OnboardingChecklist,
  FranchiseConfiguration,
  MarketingPayment,
  setOnboardingStatus,
  setOnboardingItem,
  getOnboardingFacts,
} from "@/entities/all";
import { Badge } from "@/components/ui/badge";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { toast } from "sonner";
import FiscalDataGate from "@/components/onboarding/FiscalDataGate";
import NextActionCard from "@/components/onboarding/NextActionCard";
import JourneyStep from "@/components/onboarding/JourneyStep";
import MaxiDoesList from "@/components/onboarding/MaxiDoesList";
import InstalarAppDica from "@/components/onboarding/InstalarAppDica";
import { BTN_PRIMARIO, CARTAO, H1, LINK_VOLTAR } from "@/components/shared/adminUi";
import { montarJornada, proximoGanho } from "@/lib/onboardingJourney";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { useAuth } from "@/lib/AuthContext";
import FranchisePicker from "@/components/shared/FranchisePicker";
import { listarFranquias, invalidarFranquias } from "@/lib/franchisesCache";
import { tarefasFeitas, mensagemPronto, lerFeitas, gravarFeitas } from "@/lib/primeirosPassosAviso";
import { voltaParaFicha } from "@/lib/networkOverview";
import { createPageUrl } from "@/utils";

import { registrarEvento } from "@/lib/telemetria";
import { UNIDADES_NA_REDE } from "@/lib/cicloPedido";

// "Primeiros passos" — trilha de 5 passos (substituiu os 9 blocos do onboarding
// antigo, 16/09/2026). A lógica de estado vive em src/lib/onboardingJourney.js
// (montarJornada); este arquivo só carrega os dados, grava as ações da franqueada/
// admin e desenha a UI. Ver CLAUDE.md raiz do dashboard, "Primeiros passos".

function formatarData(iso) {
  if (!iso) return "";
  try {
    return format(new Date(iso), "dd/MM", { locale: ptBR });
  } catch {
    return "";
  }
}

const ERRO_CARGA = "Não deu para carregar os seus primeiros passos. Confira a internet e tente de novo.";

function contarFeitas(jornada) {
  return jornada.passos.reduce((soma, p) => soma + p.feitas, 0);
}

// "approved" só muda pela RPC set_onboarding_status; aqui é só in_progress <-> pending_approval.
function proximoStatus(statusAtual, completo) {
  if (statusAtual === "approved") return statusAtual;
  if (completo && statusAtual === "in_progress") return "pending_approval";
  if (!completo && statusAtual === "pending_approval") return "in_progress";
  return statusAtual;
}

function StatusBadge({ status }) {
  if (status === "approved") return <Badge className="bg-ok-soft text-ok-ink border border-ok/30">Concluída</Badge>;
  if (status === "pending_approval") return <Badge className="bg-brand-gold-soft text-brand-gold-ink border border-brand-gold-line">Pronta para conferir</Badge>;
  return <Badge className="bg-brand-soft text-brand border border-brand/20">Em andamento</Badge>;
}

export default function Onboarding() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { selectedFranchise: ctxFranchise, user: usuarioLogado } = useAuth();
  const [currentUser, setCurrentUser] = useState(null);
  const [franchises, setFranchises] = useState([]);
  const [selectedFranchise, setSelectedFranchise] = useState(null);
  const [checklist, setChecklist] = useState(null);
  const [items, setItems] = useState({});
  const [facts, setFacts] = useState(null);
  // false = a leitura dos fatos falhou: a tela mostra, mas não grava progresso (senão regredia o %).
  const [factsOk, setFactsOk] = useState(false);
  const [anuncioDesde, setAnuncioDesde] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [allChecklists, setAllChecklists] = useState([]);
  const [configsByEvoId, setConfigsByEvoId] = useState({});
  const [openStepId, setOpenStepId] = useState(null);
  const [linhaAberta, setLinhaAberta] = useState(null);
  const [adminNotesDraft, setAdminNotesDraft] = useState("");
  const [confirmingStatusAction, setConfirmingStatusAction] = useState(false);
  const mountedRef = useRef(true);
  const syncedPercentRef = useRef(new Set());
  const syncedToastRef = useRef(new Set());
  // Sobe a cada troca de unidade: resposta de uma leitura/gravação anterior é descartada.
  const loadSeqRef = useRef(0);

  const isAdmin = currentUser?.role === "admin" || currentUser?.role === "manager";
  const config = selectedFranchise ? configsByEvoId[selectedFranchise.evolution_instance_id] : null;

  const jornada = useMemo(
    () => montarJornada({ franchise: selectedFranchise, config, facts, items, anuncioDesde }),
    [selectedFranchise, config, facts, items, anuncioDesde]
  );

  // Mantém a lista do admin igual ao que acabou de ser gravado (senão, ao voltar para a
  // lista e reabrir a unidade, a tela mostrava o estado antigo).
  const atualizarCache = (row) => {
    if (!row?.franchise_id) return;
    setAllChecklists((lista) => {
      const existe = lista.some((c) => c.franchise_id === row.franchise_id);
      return existe
        ? lista.map((c) => (c.franchise_id === row.franchise_id ? row : c))
        : [...lista, row];
    });
  };

  // Só troca se a tela ainda mostra a mesma linha (resposta atrasada de outra unidade não entra).
  const aplicarLinha = (row) => {
    if (!row?.id) return;
    setChecklist((atual) => (atual && atual.id === row.id ? row : atual));
  };

  const loadFranchiseChecklist = async (franchise) => {
    const seq = ++loadSeqRef.current;
    // Sempre do banco: a lista em memória pode estar velha (outra pessoa marcou algo).
    setAnuncioDesde(null);
    const [existingResult, factsResult, verbasResult] = await Promise.allSettled([
      OnboardingChecklist.filter({ franchise_id: franchise.evolution_instance_id }),
      getOnboardingFacts(franchise.evolution_instance_id),
      MarketingPayment.filter({ franchise_id: franchise.evolution_instance_id }, "reference_month", 12, { columns: "campaign_raised_at" }),
    ]);
    if (!mountedRef.current || seq !== loadSeqRef.current) return;
    // Só enfeita "A Maxi faz por você": sem ela o item volta a "Com a Maxi".
    const subidas = (verbasResult.status === "fulfilled" ? verbasResult.value : []).map((v) => v.campaign_raised_at).filter(Boolean).sort();
    setAnuncioDesde(subidas[0] || null);
    // Leitura que falhou não é "sem trilha": quem chama mostra o erro com o Tentar de novo.
    if (existingResult.status === "rejected") throw existingResult.reason;
    const existing = existingResult.value;
    // A RPC só devolve null sem acesso; para a própria unidade, null = a leitura falhou.
    const factsData = factsResult.status === "fulfilled" ? factsResult.value : null;
    setFacts(factsData);
    setFactsOk(factsData !== null);
    if (factsData === null) {
      toast.error("Não deu para conferir todo o seu progresso agora. Abra esta tela de novo em instantes.");
    }
    if (existing.length > 0) {
      setChecklist(existing[0]);
      setItems(existing[0].items || {});
      setAdminNotesDraft(existing[0].admin_notes || "");
    } else {
      setChecklist(null);
      setItems({});
      setAdminNotesDraft("");
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [userResult, franchisesResult, configsResult] = await Promise.allSettled([
        User.me(),
        listarFranquias(),
        FranchiseConfiguration.list("franchise_evolution_instance_id", 200),
      ]);
      const user = userResult.status === "fulfilled" ? userResult.value : null;
      if (!user) throw new Error("Não foi possível carregar usuário");
      // Sem a lista de unidades a tela dizia "nenhuma franquia"; sem as configurações, o que já estava feito
      // aparecia por fazer e o % gravado caía. Falhou = erro com Tentar de novo.
      if (franchisesResult.status === "rejected") throw franchisesResult.reason;
      if (configsResult.status === "rejected") throw configsResult.reason;
      const allFranchises = franchisesResult.value;
      const configs = configsResult.value;
      if (!mountedRef.current) return;
      setCurrentUser(user);

      const configMap = {};
      const fullConfigMap = {};
      configs.forEach((c) => {
        if (c.franchise_name) configMap[c.franchise_evolution_instance_id] = c.franchise_name;
        fullConfigMap[c.franchise_evolution_instance_id] = c;
      });
      setConfigsByEvoId(fullConfigMap);
      const enriched = allFranchises.map((f) => ({
        ...f,
        franchise_name: configMap[f.evolution_instance_id] || null,
      }));

      if (user.role === "admin" || user.role === "manager") {
        setFranchises(enriched);
        const allOb = await OnboardingChecklist.list();
        if (!mountedRef.current) return;
        setAllChecklists(allOb);

        const urlFranchiseId = searchParams.get("franchise");
        if (urlFranchiseId) {
          const match = enriched.find((f) => f.evolution_instance_id === urlFranchiseId);
          if (match) {
            setSelectedFranchise(match);
            await loadFranchiseChecklist(match);
          }
        }
      } else {
        const ids = user.managed_franchise_ids || [];
        const myFranchises = enriched.filter((f) => ids.includes(f.evolution_instance_id) || ids.includes(f.id));
        setFranchises(myFranchises);
        // Só resolve sozinho quando há UMA unidade. Com 2+, quem manda é o seletor
        // do topo (efeito abaixo) — "a primeira da lista" abria a unidade errada
        // (bug 05/08/2026).
        if (myFranchises.length === 1) {
          setSelectedFranchise(myFranchises[0]);
          await loadFranchiseChecklist(myFranchises[0]);
        }
      }
    } catch (error) {
      console.error("Erro ao carregar primeiros passos:", error);
      if (mountedRef.current) setLoadError(ERRO_CARGA);
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    loadData();
    // A trilha abriu: a marca de "acabou de criar a senha" (SetPassword → Layout) já cumpriu o papel.
    try { sessionStorage.removeItem("abrir_trilha_apos_senha"); } catch { /* sem storage */ }
    return () => { mountedRef.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Franqueado com 2+ unidades: a trilha segue o seletor do topo.
  useEffect(() => {
    if (!currentUser || currentUser.role === "admin" || currentUser.role === "manager") return;
    if (!ctxFranchise || franchises.length === 0) return;
    const match = franchises.find((f) => f.evolution_instance_id === ctxFranchise.evolution_instance_id);
    if (!match) return;
    if (match.evolution_instance_id !== selectedFranchise?.evolution_instance_id) {
      handleSelectFranchise(match.evolution_instance_id);
    } else if (match !== selectedFranchise) {
      // Mesma unidade, lista recarregada (ex.: dados fiscais salvos): usa o cadastro novo.
      setSelectedFranchise(match);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctxFranchise?.evolution_instance_id, franchises, currentUser]);

  // Tudo começa fechado: o cartão "Agora" já mostra a tarefa do passo atual (24/12/2026; antes o passo
  // atual vinha aberto e repetia o cartão em três telas de rolagem).
  useEffect(() => {
    setOpenStepId(null);
    setLinhaAberta(null);
    // Veio do cartão da Início já com a tarefa escolhida (dados da unidade).
    const alvo = location.state?.abrirTarefa;
    if (checklist && alvo) abrirTarefa(alvo.passoId, alvo.tarefaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklist?.id]);

  // Se os fatos automáticos já fecharam tudo (ou avançaram) mas o percentual salvo
  // ficou pra trás, sincroniza UMA vez — é isso que dispara o aviso pra equipe Maxi
  // quando a franqueada nem tocou em nada nesta visita.
  // Vale para qualquer mudança dos valores calculados (dados fiscais salvos agora, trilha
  // reaberta já completa...). Nunca reenvia `items` — só números e status. A assinatura
  // evita repetir a mesma gravação (inclusive se ela falhar).
  useEffect(() => {
    if (!checklist || isAdmin || !factsOk) return;
    // Na troca de unidade, jornada (unidade nova) e checklist (antiga) ficam misturados por um instante.
    if (checklist.franchise_id !== selectedFranchise?.evolution_instance_id) return;
    const completedCount = contarFeitas(jornada);
    const novoStatus = proximoStatus(checklist.status, jornada.completo);
    const precisaSincronizar =
      checklist.completion_percentage !== jornada.porcentagem
      || checklist.completed_count !== completedCount
      || novoStatus !== checklist.status;
    if (!precisaSincronizar) return;
    const assinatura = `${checklist.id}|${jornada.porcentagem}|${completedCount}|${novoStatus}`;
    if (syncedPercentRef.current.has(assinatura)) return;
    syncedPercentRef.current.add(assinatura);
    const patch = { completed_count: completedCount, completion_percentage: jornada.porcentagem };
    if (novoStatus !== checklist.status) patch.status = novoStatus;
    OnboardingChecklist.update(checklist.id, patch)
      .then((atualizado) => {
        if (!mountedRef.current || !atualizado) return;
        // Gravou o que pediu: libera a assinatura para uma volta legítima (o dado muda e volta).
        if (
          atualizado.completion_percentage === patch.completion_percentage
          && atualizado.completed_count === patch.completed_count
          && atualizado.status === novoStatus
        ) {
          syncedPercentRef.current.delete(assinatura);
        }
        aplicarLinha(atualizado);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklist?.id, checklist?.status, checklist?.completion_percentage, checklist?.completed_count, jornada.porcentagem, jornada.completo, factsOk, selectedFranchise?.evolution_instance_id]);

  // "Pronto: X. Próximo: Y" — compara com a última visita (sessionStorage) pra
  // avisar quando algo terminou sozinho enquanto ela estava em outra tela.
  // Avisa só na chegada; enquanto ela está aqui, a lista guardada acompanha o que ela mesma
  // fez (senão a faixa das outras telas avisaria de novo algo que ela acabou de ver).
  const feitasChave = tarefasFeitas(jornada).join("|");
  useEffect(() => {
    if (!checklist || isAdmin || !selectedFranchise || !factsOk) return;
    const evoId = selectedFranchise.evolution_instance_id;
    if (checklist.franchise_id !== evoId) return;
    if (!syncedToastRef.current.has(checklist.id)) {
      syncedToastRef.current.add(checklist.id);
      const mensagem = mensagemPronto(jornada, lerFeitas(evoId));
      if (mensagem) toast.success(mensagem);
    }
    gravarFeitas(evoId, tarefasFeitas(jornada));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklist?.id, factsOk, feitasChave]);

  const handleSelectFranchise = async (franchiseId) => {
    const franchise = franchises.find((f) => f.evolution_instance_id === franchiseId);
    if (!franchise) return;
    setConfirmingStatusAction(false);
    setSelectedFranchise(franchise);
    setChecklist(null);
    setItems({});
    setFacts(null);
    setFactsOk(false);
    setIsLoading(true);
    const carregando = loadFranchiseChecklist(franchise);
    const seq = loadSeqRef.current;
    try {
      await carregando;
    } catch (error) {
      console.error("Erro ao carregar checklist:", error);
      if (mountedRef.current && seq === loadSeqRef.current) {
        // Solta a unidade: o Tentar de novo recarrega a trilha dela do zero.
        setSelectedFranchise(null);
        setLoadError(ERRO_CARGA);
      }
    } finally {
      // Troca rápida (A -> B): quem desliga o carregando é a leitura de B.
      if (mountedRef.current && seq === loadSeqRef.current) setIsLoading(false);
    }
  };

  const handleBackToList = () => {
    loadSeqRef.current += 1;
    setSelectedFranchise(null);
    setChecklist(null);
    setItems({});
    setFacts(null);
    setFactsOk(false);
    setConfirmingStatusAction(false);
  };

  const handleFiscalReady = () => {
    // A lista de franquias fica 60 s em cache: sem isto, o passo 1 seguia "faltando".
    invalidarFranquias();
    loadData();
  };

  const handleStartOnboarding = async () => {
    if (!selectedFranchise) {
      toast.error("Selecione uma franquia primeiro.");
      return;
    }
    try {
      const factsData = await getOnboardingFacts(selectedFranchise.evolution_instance_id).catch(() => null);
      const cfg = configsByEvoId[selectedFranchise.evolution_instance_id];
      const jornadaInicial = montarJornada({ franchise: selectedFranchise, config: cfg, facts: factsData, items: {} });
      const created = await OnboardingChecklist.create({
        franchise_id: selectedFranchise.evolution_instance_id,
        status: "in_progress",
        items: {},
        completed_count: contarFeitas(jornadaInicial),
        completion_percentage: jornadaInicial.porcentagem,
      });
      setChecklist(created);
      setItems({});
      setFacts(factsData);
      setFactsOk(factsData !== null);
      setAdminNotesDraft("");
      toast.success("Primeiros passos iniciados.");
      window.dispatchEvent(new Event("onboarding-started"));
    } catch (error) {
      console.error("Erro ao iniciar primeiros passos:", error);
      toast.error(safeErrorMessage(error, "Erro ao iniciar. Verifique as permissões."));
    }
  };

  // 24/11/2026: sem "Excluir onboarding". Apagar a linha sumia com a trilha sem rastro (quem, quando) e era
  // usado no lugar de Concluir: 9 unidades concluídas em 18/09 e Vargem Grande/Uberaba/Santa Isabel ficaram sem linha.
  // Para a unidade que já roda, use Concluir (set_onboarding_status grava quem e quando).

  const handleSetOnboardingStatus = async (newStatus) => {
    if (!checklist) return;
    if (!confirmingStatusAction) {
      setConfirmingStatusAction(true);
      return;
    }
    setConfirmingStatusAction(false);
    try {
      const updated = await setOnboardingStatus(checklist.franchise_id, newStatus);
      if (updated) {
        aplicarLinha(updated);
        atualizarCache(updated);
      }
      toast.success(
        newStatus === "approved"
          ? "Primeiros passos concluídos. Some da tela da franqueada."
          : "Primeiros passos reabertos."
      );
      window.dispatchEvent(new CustomEvent("onboarding-status-changed", {
        detail: { franchiseId: checklist.franchise_id, status: newStatus },
      }));
    } catch (error) {
      console.error("Erro ao atualizar status:", error);
      toast.error(safeErrorMessage(error, "Não foi possível atualizar."));
    }
  };

  // feitoAtual = o que a tela mostra (inclui a chave legada 4-4/8-1/9-3), não só items[itemId].
  const handleToggleMaxi = async (itemId, feitoAtual) => {
    if (!checklist || !isAdmin) return;
    const previousItems = items;
    const previousChecklist = checklist;
    const isFeito = typeof feitoAtual === "boolean" ? feitoAtual : Boolean(items[itemId]);
    const newItems = { ...items };
    if (isFeito) delete newItems[itemId];
    else newItems[itemId] = new Date().toISOString();

    setItems(newItems);
    setChecklist((prev) => prev && { ...prev, items: newItems });
    const seq = loadSeqRef.current;

    try {
      // Um item por vez: não apaga a confirmação que a franqueada fez depois que esta tela abriu.
      // Desmarcar também tira a chave legada equivalente (4-4, 8-1, 9-3) no banco.
      const updated = await setOnboardingItem(checklist.franchise_id, itemId, !isFeito);
      if (mountedRef.current && updated) {
        atualizarCache(updated);
        if (seq === loadSeqRef.current) {
          aplicarLinha(updated);
          setItems(updated.items || {});
        }
      }
    } catch (error) {
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setItems(previousItems);
      setChecklist(previousChecklist);
      toast.error(safeErrorMessage(error, "Não foi possível salvar."));
    }
  };

  const handleAdminNotesBlur = async () => {
    if (!checklist || !isAdmin) return;
    if (adminNotesDraft === (checklist.admin_notes || "")) return;
    try {
      const updated = await OnboardingChecklist.update(checklist.id, { admin_notes: adminNotesDraft });
      if (mountedRef.current && updated) {
        aplicarLinha(updated);
        atualizarCache(updated);
      }
    } catch (error) {
      toast.error(safeErrorMessage(error, "Não foi possível salvar a anotação."));
    }
  };

  // Abre o passo e a linha da tarefa, e rola até ela.
  const abrirTarefa = (passoId, tarefaId) => {
    setOpenStepId(passoId);
    setLinhaAberta(tarefaId);
    setTimeout(() => {
      document.getElementById(`tarefa-${tarefaId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };
  const alternarLinha = (id) => setLinhaAberta((atual) => (atual === id ? null : id));

  const handleDestino = (destino, passoId) => {
    if (!destino) return;
    if (destino.tipo === "app") {
      navigate(destino.href);
      return;
    }
    if (destino.tipo === "acao") {
      abrirTarefa(passoId, destino.acao);
      return;
    }
    window.open(destino.href, "_blank", "noopener,noreferrer");
  };

  const handleAgoraAction = (destino, passoId) => {
    try {
      registrarEvento("primeiros_passos_continuar");
    } catch {
      // Analytics nunca pode travar a navegação
    }
    handleDestino(destino, passoId);
  };

  // Quem está pronta para conferir primeiro, depois as em andamento, e as concluídas no fim (a ordem substitui
  // os atalhos "Em primeiros passos", que repetiam a mesma lista logo acima).
  const unidadesComTrilha = useMemo(() => {
    const ordem = { pending_approval: 0, in_progress: 1, approved: 2 };
    return franchises
      .map((f) => ({ f, ob: allChecklists.find((c) => c.franchise_id === f.evolution_instance_id) }))
      .filter(({ ob }) => ob)
      .sort((a, b) => (ordem[a.ob.status] ?? 1) - (ordem[b.ob.status] ?? 1));
  }, [franchises, allChecklists]);

  // Na unidade aberta vale a conta feita agora: o % gravado só anda quando a franqueada abre a trilha dela.
  const porcentagemAtual = factsOk ? jornada.porcentagem : checklist?.completion_percentage || 0;
  const voltaFicha = voltaParaFicha(location);
  const passoAgora = jornada.passos.find((p) => p.id === jornada.agora?.passoId);
  // Concluída pela equipe vale como concluída, mesmo com tarefa em aberto: a tela pedia "Passo 2 de 5" e dizia
  // "Você completou os primeiros passos" ao mesmo tempo (24/12/2026).
  const concluida = jornada.completo || checklist?.status === "approved";
  const comecando = !concluida && !jornada.passos.find((p) => p.id === "pedido")?.pronto;
  const nomeCompleto = String(usuarioLogado?.full_name || "");
  const primeiroNome = nomeCompleto.includes("@") ? "" : nomeCompleto.trim().split(" ")[0];

  if (isLoading) {
    return (
      <div className="bg-surface p-4 cmd:p-8">
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-[22px]" />
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-16 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="text-center">
          <MaterialIcon icon="error_outline" size={48} className="mx-auto mb-3 text-brand/40" />
          <p className="text-ink-2 mb-4">{loadError}</p>
          <Button onClick={loadData} className="bg-brand hover:bg-brand-dark text-white rounded-xl">
            Tentar de novo
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface p-4 cmd:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Franqueado sem franquia */}
        {!isAdmin && currentUser && franchises.length === 0 && (
          <div className="p-8 text-center">
            <MaterialIcon icon="store" size={40} className="mx-auto mb-3 text-ink-3" />
            <h1 className="text-xl font-bold text-ink">Seu acesso ainda não tem unidade</h1>
            <p className="mt-2 text-base text-ink-2">Chame a equipe Maxi no grupo da sua unidade para ligar o seu acesso.</p>
          </div>
        )}

        {/* Franqueado com 2+ unidades e nenhuma escolhida */}
        {!isAdmin && !selectedFranchise && franchises.length > 1 && (
          <FranchisePicker franchises={franchises} title="Primeiros passos de qual unidade?" />
        )}

        {/* ADMIN */}
        {isAdmin && (
          <>
            {/* PageHeader já põe a volta para a ficha quando a tela foi aberta por ela. */}
            <PageHeader titulo="Primeiros passos" subtitulo="A jornada de cada unidade nova, até a primeira venda." className="mb-5" />

            {!selectedFranchise && (
              <div className="bg-white rounded-2xl border border-surface-line p-4 mb-6">
                <label className="text-sm font-medium text-ink-2 mb-2 flex items-center gap-2">
                  Começar os primeiros passos de uma unidade
                </label>
                <Select value="" onValueChange={handleSelectFranchise}>
                  <SelectTrigger className="w-full md:w-96 mt-2">
                    <SelectValue placeholder="Escolha a unidade" />
                  </SelectTrigger>
                  <SelectContent>
                    {franchises.map((f) => {
                      const ob = allChecklists.find((c) => c.franchise_id === f.evolution_instance_id);
                      return (
                        <SelectItem key={f.id} value={f.evolution_instance_id}>
                          <span className="font-medium">{f.franchise_name || f.owner_name}</span>
                          <span className="text-ink-3 ml-2">{f.city}</span>
                          {ob && <span className="ml-2 text-sm text-ink-3">{ob.completion_percentage}%</span>}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}

            {!selectedFranchise && (
              <div className="bg-white rounded-2xl border border-surface-line overflow-hidden mb-6">
                {unidadesComTrilha.length === 0 ? (
                  <p className="p-8 text-center text-base text-ink-2">Nenhuma unidade começou os primeiros passos ainda.</p>
                ) : (
                  <div className="divide-y divide-surface-line">
                    {unidadesComTrilha.map(({ f, ob }) => {
                      const pct = ob.completion_percentage || 0;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => handleSelectFranchise(f.evolution_instance_id)}
                          className="flex min-h-16 w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-surface csm:flex-nowrap csm:px-5"
                        >
                          <span className="min-w-0 basis-full csm:flex-1 csm:basis-0">
                            <span className="block text-base font-semibold leading-snug text-ink">{f.franchise_name || f.owner_name}</span>
                            <span className="block text-sm text-ink-2">{f.owner_name}{f.city ? ` · ${f.city}` : ""}</span>
                          </span>
                          <span className="flex flex-1 items-center gap-2 csm:w-40 csm:flex-none">
                            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                              <span className={`block h-2 rounded-full ${pct === 100 ? "bg-ok" : "bg-brand-gold"}`} style={{ width: `${pct}%` }} />
                            </span>
                            <span className="w-10 text-right text-sm tabular-nums text-ink-2">{pct}%</span>
                          </span>
                          <StatusBadge status={ob.status || "in_progress"} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {selectedFranchise && !voltaFicha && (
              <button type="button" onClick={handleBackToList} className={`${LINK_VOLTAR} mb-4`}>
                ← Voltar para a lista
              </button>
            )}

            {selectedFranchise && !checklist && (
              <div className="text-center border-2 border-dashed border-brand-gold-line bg-brand-gold-soft rounded-2xl p-8 mb-6">
                <MaterialIcon icon="rocket_launch" size={48} className="mx-auto mb-3 text-brand-gold" />
                <h3 className="font-bold text-ink text-lg mb-1">Esta unidade ainda não começou</h3>
                <p className="text-ink-2 text-base mb-4">Ao começar, a trilha aparece no app dela.</p>
                <Button onClick={handleStartOnboarding} className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl px-6 py-3">
                  Iniciar primeiros passos
                </Button>
              </div>
            )}

            {selectedFranchise && checklist && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                  <div>
                    <h2 className="font-plus-jakarta font-extrabold text-2xl text-ink">
                      {selectedFranchise.franchise_name || selectedFranchise.owner_name}
                    </h2>
                    <p className="text-ink-2 text-sm">
                      {selectedFranchise.owner_name}
                      {selectedFranchise.city ? ` · ${selectedFranchise.city}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={checklist.status} />
                    {!confirmingStatusAction && (
                      <Button
                        size="sm"
                        onClick={() => handleSetOnboardingStatus(checklist.status === "approved" ? "in_progress" : "approved")}
                        className={`min-h-[40px] rounded-lg px-3 text-sm font-semibold ${
                          checklist.status === "approved"
                            ? "bg-white border border-surface-line text-ink-2 hover:bg-surface-2"
                            : "bg-ok hover:bg-ok-ink text-white"
                        }`}
                      >
                        <MaterialIcon icon={checklist.status === "approved" ? "replay" : "task_alt"} size={16} />
                        {checklist.status === "approved" ? "Reabrir" : "Concluir primeiros passos"}
                      </Button>
                    )}
                    {confirmingStatusAction && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-ink-2">
                          {checklist.status === "approved" ? "Reabrir?" : "Concluir?"}
                        </span>
                        <Button
                          size="sm"
                          onClick={() => handleSetOnboardingStatus(checklist.status === "approved" ? "in_progress" : "approved")}
                          className="min-h-[40px] text-sm bg-ok hover:bg-ok-ink text-white"
                        >
                          Sim
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmingStatusAction(false)} className="min-h-[40px] text-sm text-ink-2">
                          Não
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 mb-5">
                  <div className="flex-1 bg-surface-2 rounded-full h-2.5 overflow-hidden">
                    <div
                      className="h-2.5 rounded-full bg-ok transition-all duration-500"
                      style={{ width: `${porcentagemAtual}%` }}
                    />
                  </div>
                  <span className="text-sm font-bold text-ink whitespace-nowrap">{porcentagemAtual}%</span>
                </div>

                <div className="flex flex-col gap-2.5 mb-5">
                  {jornada.passos.map((passo) => (
                    <JourneyStep
                      key={passo.id}
                      passo={passo}
                      isOpen={openStepId === passo.id}
                      onToggleOpen={() => setOpenStepId((prev) => (prev === passo.id ? null : passo.id))}
                      linhaAberta={linhaAberta}
                      onAlternarLinha={alternarLinha}
                      readOnly
                    />
                  ))}
                </div>

                <div className="flex flex-col gap-4 mb-5">
                  <div className="bg-brand-gold-soft border border-brand-gold-line rounded-[20px] p-5 flex flex-col gap-3">
                    <div>
                      <h3 className="font-plus-jakarta font-extrabold text-[17px] text-ink">A Maxi faz</h3>
                      <p className="text-sm text-ink-2">A franqueada vê esta lista, só para leitura.</p>
                    </div>
                    <div className="flex flex-col divide-y divide-brand-gold-line/60">
                      {jornada.passos.flatMap((p) => p.maxi).map((m) => (
                        <label key={m.id} className="min-h-[44px] flex items-center gap-3 py-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.feito}
                            disabled={m.automatico}
                            onChange={() => handleToggleMaxi(m.id, m.feito)}
                            className="w-5 h-5 accent-brand-gold-ink shrink-0"
                          />
                          <span className="flex-1 text-[15px] text-ink">{m.nome}</span>
                          {m.feitoEm && <span className="text-sm font-semibold text-brand-gold-ink">{formatarData(m.feitoEm)}</span>}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-surface-line rounded-[20px] p-5 flex flex-col gap-2">
                    <label htmlFor="admin-notes" className="text-[15px] font-bold text-ink">Anotações da equipe</label>
                    <textarea
                      id="admin-notes"
                      rows={3}
                      value={adminNotesDraft}
                      onChange={(e) => setAdminNotesDraft(e.target.value)}
                      onBlur={handleAdminNotesBlur}
                      className="border border-surface-line rounded-xl px-3 py-2.5 text-[15px] bg-surface resize-y focus:outline-none focus:ring-2 focus:ring-brand/30"
                    />
                    <p className="text-sm text-ink-2">Ao concluir, o menu e o cartão somem para a franqueada. Dá para reabrir.</p>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* FRANQUEADA */}
        {!isAdmin && selectedFranchise && !checklist && (
          <div className="text-center py-16 px-4">
            <MaterialIcon icon="rocket_launch" size={48} className="mx-auto mb-3 text-ink-4" />
            <h1 className="mb-1 text-lg font-bold text-ink">Nenhum passo pendente</h1>
            <p className="mb-5 text-base text-ink-2">Quer rever algum? O passo a passo de tudo está na Ajuda.</p>
            <Link to={`${createPageUrl("Tutoriais")}`} className={BTN_PRIMARIO}>Abrir a Ajuda</Link>
          </div>
        )}

        {!isAdmin && selectedFranchise && checklist && (
          <>
            <header className="mb-4">
              <h1 className={H1}>Primeiros passos</h1>
              {comecando && (
                <p className="mt-1 text-base leading-relaxed text-ink-2">
                  {primeiroNome ? `${primeiroNome}, boas-vindas! ` : "Boas-vindas! "}
                  A Maxi faz massa artesanal desde 1994, e {UNIDADES_NA_REDE} unidades vendem com este mesmo app.
                </p>
              )}
              {!concluida && (
                <p className="mt-3 text-base font-semibold text-ink">
                  Passo {jornada.agora?.passoNumero ?? 5} de 5: {passoAgora?.titulo}
                </p>
              )}
              {(jornada.completo || !concluida) && <div
                role="img"
                aria-label={`${jornada.prontos} de 5 passos prontos`}
                className="mt-2 grid grid-cols-5 gap-1.5"
              >
                {jornada.passos.map((p) => (
                  <span
                    key={p.id}
                    className={`h-2 rounded-full ${p.pronto ? "bg-ok" : jornada.agora?.passoId === p.id ? "bg-brand" : "bg-surface-line"}`}
                  />
                ))}
              </div>}
            </header>

            {!concluida && jornada.avisos?.length > 0 && (
              <div className="bg-warn-soft border border-warn/30 rounded-2xl p-4 flex items-start gap-3 mb-4">
                <MaterialIcon icon="info" size={20} className="text-warn-ink mt-0.5 shrink-0" />
                <div className="flex flex-col gap-1">
                  {jornada.avisos.map((aviso, i) => (
                    <p key={i} className="text-base text-warn-ink">{aviso}</p>
                  ))}
                </div>
              </div>
            )}

            {!concluida && (
              <div className="mb-6">
                <NextActionCard
                  agora={jornada.agora}
                  ganho={proximoGanho(jornada)}
                  onAction={handleAgoraAction}
                  onVerPasso={abrirTarefa}
                />
              </div>
            )}

            {concluida && (
              <section className={`${CARTAO} mb-6 flex flex-col items-center gap-2 text-center`}>
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ok text-white">
                  <MaterialIcon icon="celebration" size={30} />
                </span>
                <h2 className="font-plus-jakarta text-xl font-extrabold text-ink">Você completou os primeiros passos</h2>
                <p className="text-base text-ink-2">Daqui em diante, a Início mostra o que fazer a cada dia.</p>
                <Link to="/" className={`${BTN_PRIMARIO} mt-2 w-full !min-h-[52px] !text-base csm:w-auto csm:px-8`}>
                  Ir para a Início
                </Link>
              </section>
            )}

            <h2 className="mb-2 font-plus-jakarta text-lg font-extrabold text-ink">Os 5 passos</h2>
            <div className="flex flex-col gap-2.5 mb-5">
              {jornada.passos.map((passo) => (
                <JourneyStep
                  key={passo.id}
                  passo={passo}
                  isOpen={openStepId === passo.id}
                  onToggleOpen={() => setOpenStepId((prev) => (prev === passo.id ? null : passo.id))}
                  linhaAberta={linhaAberta}
                  onAlternarLinha={alternarLinha}
                  onDestino={(destino) => handleDestino(destino, passo.id)}
                  fiscalGate={
                    passo.id === "dados"
                      ? <FiscalDataGate franchise={selectedFranchise} onReady={handleFiscalReady} />
                      : null
                  }
                />
              ))}
            </div>

            {(jornada.completo || !concluida) && <MaxiDoesList passos={jornada.passos} />}
            <InstalarAppDica className="mt-4" />

            <Link
              to={`${createPageUrl("Tutoriais")}?abrir=primeiros-passos`}
              className="mt-3 flex min-h-[44px] items-center justify-center gap-2 text-base font-semibold text-brand"
            >
              Ver o guia
              <MaterialIcon icon="arrow_forward" size={18} />
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
