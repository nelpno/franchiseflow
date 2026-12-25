import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useVisibilityPolling } from "@/hooks/useVisibilityPolling";
import { useNavigate } from "react-router-dom";
import { Sale, DailySummary, getFranchiseRanking, getFranchiseRankingMonthly, getFranchiseFunnelStats, getFranchiseBotPulse, PurchaseOrder, FranchiseConfiguration, MarketingPayment, OnboardingChecklist, getOnboardingFacts } from "@/entities/all";
import { montarJornada } from "@/lib/onboardingJourney";
import { useAuth } from "@/lib/AuthContext";
import { format, subDays, differenceInDays, subMonths } from "date-fns";
import { Button } from "@/components/ui/button";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { toast } from "sonner";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { PointOfSaleIcon } from "./CriticalIcons";
import FranchiseeGreeting from "./FranchiseeGreeting";
import FirstStepsCard from "./FirstStepsCard";
import PrimeiroMesCard from "./PrimeiroMesCard";
import { marcosIniciais } from "@/lib/marcosIniciais";
import { useSubscriptionStatus } from "@/hooks/useSubscriptionStatus";
import { RESUMOS_PARA_SEQUENCIA, janelasInicio, estadoDaCargaV2, planoRevalidacao, janelaConversao, escolherMarketing, mesAlvoMarketing } from "@/lib/inicioMes";
import InicioV2, { InicioV2Esqueleto, PAGINA_INICIO } from "./inicio/InicioV2";

export default function FranchiseeDashboard() {
  const { user, selectedFranchise: ctxFranchise } = useAuth();
  const navigate = useNavigate();
  const mountedRef = useRef(true);
  const abortControllerRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [franchise, setFranchise] = useState(null);
  const [allSales, setAllSales] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [ranking, setRanking] = useState(null);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [botPulse, setBotPulse] = useState(null);
  const [franchiseConfig, setFranchiseConfig] = useState(null);
  const [marketingPayments, setMarketingPayments] = useState([]);
  const [onboardingChecklist, setOnboardingChecklist] = useState(null);
  const [onboardingFacts, setOnboardingFacts] = useState(null);
  const [funnel, setFunnel] = useState(null);
  const { subscription, checkPaymentNow, isChecking } = useSubscriptionStatus();
  // S18.3: o do mês-alvo entre os 3 últimos (verba do mês seguinte já registrada não esconde a do mês-alvo).
  const marketingPayment = escolherMarketing(marketingPayments, mesAlvoMarketing());
  // Vendas mais antigas que a janela principal: evolução de 6 meses e o
  // "a receber" com o mesmo recorte da tela Vendas. Carrega 1 vez, fora do polling.
  const [historico, setHistorico] = useState({ status: "idle", sales: [], chave: null });
  // P3 S18 (#1, #2): cada carga registra PARA QUAL unidade veio, com que corte, o dia do ranking
  // e o que falhou — a Início nova nunca desenha dado de outra unidade nem trata falha como zero.
  const [cargaV2, setCargaV2] = useState({ evo: null, falhas: [], corte: null, diaRanking: null });
  const [rankingMesV2, setRankingMesV2] = useState({ evo: null, mes: null, status: "idle", dado: null });
  const [recargaRankingMes, setRecargaRankingMes] = useState(0);
  const [recargaHistorico, setRecargaHistorico] = useState(0);
  const ultimaCargaHistoricoRef = useRef(0);
  const [funnelTag, setFunnelTag] = useState(null); // "unidade|início|fim" da conversão carregada
  const [onboardingEvo, setOnboardingEvo] = useState(null); // unidade da trilha carregada
  const timerRevalidarRef = useRef(null);

  const franchiseId = ctxFranchise?.id;

  // O Layout resolve a unidade DEPOIS do primeiro render, entao `ctxFranchise` nasce
  // null mesmo para quem tem unidade. Desligar o loading aqui pintava "R$ 0,00" nos
  // quatro cards antes de existir qualquer dado — zero falso que a franqueada le como
  // "nao vendi nada hoje" e sai da tela (auditoria 07/09/2026: 75% de quickback e 11%
  // de tempo ativo na home mobile).
  const temUnidadeVinculada = (user?.managed_franchise_ids?.length ?? 0) > 0;
  const [resolveUnidadeExpirou, setResolveUnidadeExpirou] = useState(false);

  useEffect(() => {
    if (franchiseId || !temUnidadeVinculada) return;
    // rede de seguranca: nao dependurar a tela em skeleton para sempre
    const t = setTimeout(() => setResolveUnidadeExpirou(true), 10000);
    return () => clearTimeout(t);
  }, [franchiseId, temUnidadeVinculada]);

  const loadData = useCallback(async () => {
    if (!franchiseId) {
      // segue no skeleton enquanto a unidade nao chega
      if (temUnidadeVinculada && !resolveUnidadeExpirou) return;
      setIsLoading(false);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;

    if (!hasLoadedOnceRef.current) setIsLoading(true);
    setLoadError(null);
    // Safety timeout: garante que loading é desligado mesmo se queries travarem
    const safetyTimer = setTimeout(() => {
      if (mountedRef.current) {
        // S18 P3-2 #1: esta carga ainda é a vigente e não foi cancelada (troca de unidade ou
        // desmontagem abortam antes)? Então foi TEMPO ESGOTADO: a Início nova mostra "não
        // consegui carregar" + tentar de novo para a unidade consultada, nunca esqueleto eterno.
        const estourouEsta = abortControllerRef.current === controller && !controller.signal.aborted;
        console.warn('[Dashboard] Safety timeout fired — forçando fim do loading');
        controller.abort();
        setIsLoading(false);
        hasLoadedOnceRef.current = true;
        if (estourouEsta) {
          setCargaV2({ evo: ctxFranchise?.evolution_instance_id ?? null, falhas: [], tempoEsgotado: true, corte: null, diaRanking: null });
        }
      }
    }, 10000);
    try {
      setFranchise(ctxFranchise);

      // P3 S18 #3: o corte das vendas e o dia do ranking vêm do dia civil de Brasília, não do relógio do aparelho.
      const { inicioJanela: corteVendas, hoje: diaRanking } = janelasInicio();
      const evoId = ctxFranchise?.evolution_instance_id;
      const results = await Promise.allSettled([
        evoId ? Sale.filter({ franchise_id: evoId }, "-sale_date", null,
          { columns: 'id, franchise_id, value, delivery_fee, discount_amount, card_fee_amount, sale_date, contact_id, created_at, payment_method, source, payment_confirmed', signal, fetchAll: true, gte: { sale_date: corteVendas } })
          : Promise.resolve([]),                          // [0] vendas desde o 3º mês anterior
        // S18: 120 linhas (era 30) — a sequência de "dias batendo a meta" compara cada dia com a
        // meta DAQUELE dia (média dos 30 anteriores a ele). A meta de hoje segue igual.
        evoId ? DailySummary.filter({ franchise_id: evoId }, "-date", RESUMOS_PARA_SEQUENCIA,
          { columns: 'id, franchise_id, date, sales_count, sales_value, unique_contacts', signal })
          : Promise.resolve([]),                          // [1] resumos do dia (meta e sequência)
        evoId ? getFranchiseBotPulse(evoId, { signal }) : Promise.resolve(null),
                                                          // [2] pulso do robô (última conversa)
        evoId ? getFranchiseRanking(diaRanking, evoId, { signal }) : Promise.resolve(null), // [3] ranking do dia
        evoId ? PurchaseOrder.filter({ franchise_id: evoId }, "-ordered_at", 50, { signal })
          : Promise.resolve([]),                          // [4] pedidos à fábrica
        evoId ? FranchiseConfiguration.filter({ franchise_evolution_instance_id: evoId }, null, 1, { signal })
          : Promise.resolve([]),                          // [5] configuração
        evoId ? MarketingPayment.filter({ franchise_id: evoId, kind: "mensal" }, "-reference_month", 3, { signal })
          : Promise.resolve([]),                          // [6] verba de anúncio
      ]);

      if (!mountedRef.current || signal.aborted) return;

      const getValue = (i) => results[i].status === "fulfilled" ? results[i].value : [];
      const allSalesData = getValue(0);
      const summariesData = getValue(1);

      const queryNames = ["vendas", "resumos", "robô", "ranking", "pedidos", "config", "marketing"];
      const failedQueries = results
        .map((r, i) => r.status === "rejected" ? queryNames[i] : null)
        .filter(Boolean);
      if (failedQueries.length > 0) {
        console.warn("Dashboard queries falharam:", failedQueries);
        toast.error(`Alguns dados não carregaram: ${failedQueries.join(", ")}`);
      }

      setAllSales(allSalesData);
      setSummaries(summariesData);

      setBotPulse(results[2].status === "fulfilled" ? results[2].value : null);
      setRanking(results[3].status === "fulfilled" ? results[3].value : null);
      setPurchaseOrders(getValue(4));
      setFranchiseConfig(getValue(5)?.[0] || null);
      setMarketingPayments(getValue(6) || []);
      setCargaV2({ evo: evoId, falhas: failedQueries, corte: corteVendas, diaRanking });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (!mountedRef.current) return;
      console.error("Erro ao carregar dashboard:", err);
      const msg = safeErrorMessage(err, "Erro ao carregar o painel");
      setLoadError(msg);
      toast.error(msg);
    } finally {
      clearTimeout(safetyTimer);
      if (mountedRef.current) {
        setIsLoading(false);
        hasLoadedOnceRef.current = true;
      }
    }
  }, [franchiseId, temUnidadeVinculada, resolveUnidadeExpirou]);

  useEffect(() => {
    mountedRef.current = true;
    loadData();
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, [loadData]);

  useVisibilityPolling(loadData, 300000);

  const evoId = franchise?.evolution_instance_id;

  // S18: janela do histórico = do corte da caixa "A receber" da tela Vendas (6 meses) até a
  // véspera do corte da janela principal (1º dia do 3º mês anterior, em Brasília). As duas não
  // se cruzam; a chave muda na virada do mês e o efeito roda de novo.
  const janelas = janelasInicio();
  const janelaHistorico = evoId ? `${evoId}|${janelas.historicoDesde}|${janelas.historicoAte}` : null;
  useEffect(() => {
    if (!janelaHistorico) return undefined;
    const [evo, desde, ate] = janelaHistorico.split("|");
    const controller = new AbortController();
    ultimaCargaHistoricoRef.current = Date.now();
    // revalidar a MESMA janela mantém o que já está na tela até a resposta chegar
    setHistorico((prev) => (prev.chave === janelaHistorico && prev.status === "ok"
      ? prev
      : { status: "loading", sales: [], chave: janelaHistorico }));
    Sale.filter({ franchise_id: evo }, "-sale_date", null, {
      columns: 'id, franchise_id, value, delivery_fee, discount_amount, sale_date, created_at, payment_confirmed',
      signal: controller.signal, fetchAll: true, gte: { sale_date: desde }, lte: { sale_date: ate },
    })
      .then((rows) => {
        if (mountedRef.current && !controller.signal.aborted) setHistorico({ status: "ok", sales: rows || [], chave: janelaHistorico });
      })
      .catch((err) => {
        if (err?.name === "AbortError" || controller.signal.aborted || !mountedRef.current) return;
        console.warn("Início: histórico de vendas não carregou", err);
        setHistorico({ status: "erro", sales: [], chave: janelaHistorico });
      });
    return () => controller.abort();
  }, [janelaHistorico, recargaHistorico]);

  // P3 S18 #5: venda editada, recebida ou apagada em outra tela/aba — ao voltar para a Início o
  // histórico é lido de novo (no máximo 1 vez por minuto). Abrir a Início de novo também relê.
  // P3-2 #3: voltar ANTES do minuto agenda a releitura para o fim do intervalo (um timer só,
  // cancelado na troca de unidade e ao sair da tela) — antes o pedido se perdia.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      const plano = planoRevalidacao({ agora: Date.now(), ultimaCarga: ultimaCargaHistoricoRef.current });
      if (plano.ja) {
        setRecargaHistorico((n) => n + 1);
        return;
      }
      if (timerRevalidarRef.current) return; // já agendada
      timerRevalidarRef.current = setTimeout(() => {
        timerRevalidarRef.current = null;
        setRecargaHistorico((n) => n + 1);
      }, plano.esperarMs);
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      clearTimeout(timerRevalidarRef.current);
      timerRevalidarRef.current = null;
    };
  }, [evoId]);

  // P3 S18 #4: ranking do mês da Início nova pela competência de BRASÍLIA — vira com o mês mesmo
  // com a tela aberta; o anterior é limpo e só aparece o que veio desta unidade e deste mês.
  const mesV2 = janelas?.mes || null;
  useEffect(() => {
    if (!evoId || !mesV2) return undefined;
    const controller = new AbortController();
    setRankingMesV2({ evo: evoId, mes: mesV2, status: "loading", dado: null, anterior: null });
    // Posição FECHADA do mês passado (01/10/2026, Mogi: "onde está o ranking do mês passado?").
    // Falha nela não derruba o cartão: só some a linha.
    const mesAnterior = format(subMonths(new Date(`${mesV2}-01T12:00:00`), 1), "yyyy-MM");
    Promise.allSettled([
      getFranchiseRankingMonthly(mesV2, evoId, { signal: controller.signal }),
      getFranchiseRankingMonthly(mesAnterior, evoId, { signal: controller.signal }),
    ]).then(([atual, anterior]) => {
      if (!mountedRef.current || controller.signal.aborted) return;
      if (atual.status === "rejected") {
        setRankingMesV2({ evo: evoId, mes: mesV2, status: "erro", dado: null, anterior: null });
        return;
      }
      const dadoAnterior = anterior.status === "fulfilled" && anterior.value?.rank_position ? anterior.value : null;
      setRankingMesV2({ evo: evoId, mes: mesV2, status: "ok", dado: atual.value, anterior: dadoAnterior ? { ...dadoAnterior, mes: mesAnterior } : null });
    });
    return () => controller.abort();
  }, [evoId, mesV2, recargaRankingMes]);

  // Guarda: se o relógio do aparelho mudar com a tela aberta e a carga não cobrir mais o 3º mês anterior, recarrega.
  const cargaCobre = !janelas || !cargaV2.corte || cargaV2.corte <= janelas.inicioJanela;
  useEffect(() => {
    if (cargaV2.evo && cargaV2.evo === evoId && !cargaCobre) loadData();
  }, [cargaV2.evo, evoId, cargaCobre, loadData]);

  const tentarDeNovoV2 = useCallback(() => {
    // depois de tempo esgotado, a nova tentativa mostra o esqueleto (não o erro parado)
    setCargaV2((c) => (c.tempoEsgotado ? { ...c, evo: null } : c));
    loadData();
    setRecargaHistorico((n) => n + 1);
    setRecargaRankingMes((n) => n + 1);
  }, [loadData]);

  // Primeiros passos: efeito LEVE e separado, fora do polling de 5min (status do
  // checklist não muda nesse ritmo). Só para franqueada — CS também cai no
  // FranchiseeDashboard (Dashboard.jsx: "!isAdmin"), mas a trilha é da franquia dela,
  // não da equipe. Falha aqui NUNCA trava a Início — sem checklist, sem cartão.
  useEffect(() => {
    if (!evoId || user?.role !== "franchisee") {
      setOnboardingChecklist(null);
      setOnboardingFacts(null);
      setOnboardingEvo(evoId ?? null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [checklists, facts] = await Promise.all([
          OnboardingChecklist.filter({ franchise_id: evoId }, null, 1),
          getOnboardingFacts(evoId),
        ]);
        if (cancelled) return;
        setOnboardingChecklist(checklists?.[0] || null);
        setOnboardingFacts(facts);
        setOnboardingEvo(evoId);
      } catch (err) {
        if (cancelled) return;
        console.warn("Primeiros passos: falha ao carregar checklist/fatos", err);
        setOnboardingChecklist(null);
        setOnboardingFacts(null);
        setOnboardingEvo(evoId);
      }
    })();
    return () => { cancelled = true; };
  }, [evoId, user?.role]);

  const primeirosPassosAtivo = !!onboardingChecklist && onboardingChecklist.status !== "approved";
  const modoReduzidoPrimeirosPassos = primeirosPassosAtivo && !onboardingFacts?.first_sale_at;

  // S18 P3-2 #2: a Início nova confere a unidade SELECIONADA no contexto no próprio render (o
  // estado local `franchise` só muda quando a carga começa): carga e trilha têm de ser dela.
  const evoSelecionada = ctxFranchise?.evolution_instance_id ?? null;
  const onboardingDestaUnidade = onboardingEvo === evoSelecionada;
  const estadoCargaV2 = estadoDaCargaV2({ carga: cargaV2, evoSelecionada, evoLocal: evoId, cobre: cargaCobre, onboardingEvo });

  const jornadaPrimeirosPassos = useMemo(() => {
    if (!primeirosPassosAtivo) return null;
    return montarJornada({
      franchise,
      config: franchiseConfig,
      facts: onboardingFacts,
      items: onboardingChecklist?.items,
    });
  }, [primeirosPassosAtivo, franchise, franchiseConfig, onboardingFacts, onboardingChecklist]);
  // Quem ainda não recebeu o 1º pedido não é cobrado de verba de anúncio (fatos que não vieram = mostra como sempre).
  const verbaSoDepoisDaEntrega =
    modoReduzidoPrimeirosPassos && !!onboardingFacts && !onboardingFacts.first_delivered_at && !onboardingFacts.stock_now;
  // Depois da trilha: os marcos do primeiro mês (some sozinho 30 dias depois da 1ª venda).
  const trilhaAberta = primeirosPassosAtivo && !jornadaPrimeirosPassos?.completo;
  const primeiroMes = useMemo(() => {
    if (trilhaAberta || !onboardingFacts?.first_sale_at) return null;
    return marcosIniciais({
      facts: onboardingFacts,
      config: franchiseConfig,
      sales: allSales,
      hoje: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10),
    });
  }, [trilhaAberta, onboardingFacts, franchiseConfig, allSales]);

  // S18 P3-2 #4: a conversão é a do mês de BRASÍLIA até hoje (a mesma competência do cartão do mês).
  const janelaFunil = janelaConversao(janelas);

  // Funil — fora do useVisibilityPolling (métrica mensal, não muda a cada 5min).
  useEffect(() => {
    if (!evoId) return;
    const controller = new AbortController();
    getFranchiseFunnelStats(evoId, janelaFunil.start, janelaFunil.end, { signal: controller.signal })
      .then((f) => {
        if (!mountedRef.current) return;
        setFunnel(f);
        // S18: a Início nova só mostra a conversão desta unidade e desta janela
        setFunnelTag(`${evoId}|${janelaFunil.start}|${janelaFunil.end}`);
      })
      .catch(() => { /* abort ou erro: o cartão segue sem a conversão */ });
    return () => controller.abort();
  }, [evoId, janelaFunil.start, janelaFunil.end]);

  // "Configurado" e "ativo" sao coisas DIFERENTES — ate 07/09/2026 o app tratava as
  // duas como a mesma, e por isso `botActive` nunca ficava falso: bastava existir
  // linha em franchise_configurations. Medido no banco naquele dia: 8 franquias
  // vendendo, com o robo sem UMA conversa ha 7+ dias, viam "Tudo em dia!".
  const botConfigured = !!(franchiseConfig && evoId);
  const botActive = botConfigured && (botPulse?.conversations_7d ?? 0) > 0;

  // null = nunca conversou (unidade nova, nao e "robo parado")
  const botSilentDays = botPulse?.last_conversation_at
    ? differenceInDays(new Date(), new Date(botPulse.last_conversation_at))
    : null;

  // Unidade que ainda nao vendeu esta em implantacao: nao alarmar. Mesma guarda
  // (`d_sale is not null`) que o radar do CS usa no SQL.
  const hasRecentSales = useMemo(() => {
    const cutoff = format(subDays(new Date(), 30), "yyyy-MM-dd");
    return allSales.some(sale => sale.sale_date >= cutoff);
  }, [allSales]);

  if (isLoading) return <InicioV2Esqueleto />;

  // Sem unidade resolvida: dizer isso em voz alta. Antes daqui a tela caia direto no
  // corpo do dashboard e mostrava quatro "R$ 0,00" como se fossem numeros reais.
  if (!franchiseId) {
    return (
      <div className="p-4 md:px-12 max-w-lg mx-auto md:max-w-none bg-surface">
        <div className="flex flex-col items-center justify-center h-64 gap-3">
          <MaterialIcon icon="storefront" className="text-5xl text-ink-3" aria-hidden="true" />
          <p className="text-ink-2 text-center max-w-xs">
            {temUnidadeVinculada
              ? "Não consegui carregar sua unidade. Verifique a conexão e tente de novo."
              : "Nenhuma unidade vinculada a este acesso. Fale com a franqueadora."}
          </p>
          {temUnidadeVinculada && (
            <button
              onClick={() => window.location.reload()}
              className="mt-2 px-4 py-2 min-h-[44px] border border-ink-4 rounded-lg text-sm text-ink-2 hover:bg-white"
            >
              <MaterialIcon icon="refresh" className="mr-2 text-lg align-middle" aria-hidden="true" />
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-4 md:px-12 max-w-lg mx-auto md:max-w-none bg-surface">
        <div className="flex flex-col items-center justify-center h-64 gap-3">
          <MaterialIcon icon="cloud_off" className="text-5xl text-ink-3" />
          <p className="text-ink-2 text-center">{loadError}</p>
          <button onClick={loadData} className="mt-2 px-4 py-2 border border-ink-4 rounded-lg text-sm text-ink-2 hover:bg-white">
            <MaterialIcon icon="refresh" className="mr-2 text-lg align-middle" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={PAGINA_INICIO}>
      <div className="mb-4">
        {/* na Início nova a unidade já está no alto da tela (Layout) */}
        <FranchiseeGreeting
          userName={user?.full_name}
        />
      </div>

      {primeirosPassosAtivo && onboardingDestaUnidade && <FirstStepsCard jornada={jornadaPrimeirosPassos} />}

      {onboardingDestaUnidade && estadoCargaV2 === "ok" && <PrimeiroMesCard dados={primeiroMes} />}

      <InicioV2
        modoReduzido={modoReduzidoPrimeirosPassos}
        ocultarVerba={verbaSoDepoisDaEntrega}
        evoId={evoId}
        franchise={franchise}
        config={franchiseConfig}
        onConfigMudou={(patch) => setFranchiseConfig((atual) => (atual ? { ...atual, ...patch } : atual))}
        allSales={allSales}
        historico={historico.chave === janelaHistorico ? historico : { status: "loading", sales: [] }}
        estadoCarga={estadoCargaV2}
        falhas={cargaV2.falhas}
        janelas={janelas}
        summaries={summaries}
        ranking={ranking}
        rankingDiaOk={cargaV2.diaRanking === janelas?.hoje}
        rankingDiaFalhou={cargaV2.falhas.includes("ranking")}
        rankingMes={rankingMesV2.evo === evoId && rankingMesV2.mes === mesV2 ? rankingMesV2 : { status: "loading" }}
        onTentarDeNovo={tentarDeNovoV2}
        purchaseOrders={purchaseOrders}
        subscription={subscription}
        checkPaymentNow={checkPaymentNow}
        isChecking={isChecking}
        marketingPayment={marketingPayment}
        botActive={botActive}
        botConfigured={botConfigured}
        botSilentDays={botSilentDays}
        hasRecentSales={hasRecentSales}
        funnel={funnelTag === `${evoSelecionada}|${janelaFunil.start}|${janelaFunil.end}` ? funnel : null}
        funnelRange={janelaFunil}
      />

      {/* CTA — hidden on mobile (FAB "Vender" in bottom nav handles it) */}
      <div className="hidden md:flex fixed bottom-10 right-10 z-50">
        <Button
          onClick={() => navigate("/Vendas?action=nova-venda")}
          className="h-12 bg-brand hover:bg-brand-dark text-white font-bold rounded-xl shadow-lg flex items-center gap-2 px-6 md:h-12"
        >
          <PointOfSaleIcon size={18} />
          Nova venda
        </Button>
      </div>
    </div>
  );
}
