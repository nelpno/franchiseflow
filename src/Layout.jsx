import { useState, useEffect, useRef } from "react";
import { Link, useLocation, Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import MaterialIcon from "@/components/ui/MaterialIcon";
import NotificationBell from "@/components/ui/NotificationBell";
import NonnaGaveta from "@/components/ajuda/NonnaGaveta";
import SubscriptionPaywall from "@/components/shared/SubscriptionPaywall";
import logoImg from "@/assets/logo-maxi-massas-optimized.png";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { OnboardingChecklist } from "@/entities/all";
import { useAuth } from "@/lib/AuthContext";
import { useAdminPendingCounts } from "@/hooks/useAdminPendingCounts";
import { getAvailableFranchises, getPrimaryFranchise, nomeDaUnidade, resolveActiveFranchise } from "@/lib/franchiseUtils";
import FranchiseSelector from "@/components/shared/FranchiseSelector";
import { listarFranquias } from "@/lib/franchisesCache";
import VoltarTrilhaBar from "@/components/onboarding/VoltarTrilhaBar";
import { useFeatureFlagState } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { useIsMobile } from "@/hooks/use-mobile";
import { guiaDaRota } from "@/lib/ajudaRotaGuia";
import ContaSemUnidade from "@/components/onboarding/ContaSemUnidade";
import { ehEquipe, itemAtivo, menuPara, rotuloDoPapel, tituloDaRota } from "@/lib/menuApp";

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50";
const CLASSE_ITEM =
  "h-11 gap-3 rounded-xl px-3 text-ink-2 hover:bg-brand/5 hover:text-ink-2 active:bg-brand-soft active:text-brand-dark focus-visible:ring-brand/50 " +
  "data-[active=true]:bg-brand-soft data-[active=true]:font-semibold data-[active=true]:text-brand-dark data-[active=true]:hover:bg-brand-soft data-[active=true]:hover:text-brand-dark";

// Canais de venda: baixa a tela e os números de 7 dias antes do clique (import dinâmico: nada disso
// entra no pacote que o franqueado baixa).
const anteciparCanais = (queryClient, uid) => {
  import("./pages/CanaisVenda").catch(() => {});
  import("@/entities/canaisVenda").then((m) => m.prefetchCanaisVenda(queryClient, "7d", uid)).catch(() => {});
};

function ItemDoMenu({ item, contador, antecipar }) {
  const location = useLocation();
  const { setOpenMobile } = useSidebar();
  const ativo = itemAtivo(item, location);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={ativo} className={CLASSE_ITEM}>
        <Link
          to={item.url}
          aria-current={ativo ? "page" : undefined}
          // Fecha o "Mais" no toque: ir para a tela em que já se está não muda a rota.
          onClick={() => setOpenMobile(false)}
          onMouseEnter={antecipar}
          onFocus={antecipar}
          onTouchStart={antecipar}
        >
          <MaterialIcon icon={item.icone} size={20} filled={ativo} aria-hidden="true" />
          <span className="flex-1 text-sm">{item.titulo}</span>
          {contador > 0 && (
            // Neutro (R3 do padrão): pedido ou verba a confirmar não é atraso.
            <span className="rounded-full border border-surface-line bg-surface-2 px-2 py-0.5 text-xs font-bold leading-none text-ink-2">
              {contador}
            </span>
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

// Voltar/avançar do navegador não passa pelo toque no item: fecha o "Mais" também.
function FecharMaisAoNavegar() {
  const { setOpenMobile } = useSidebar();
  const { pathname, search } = useLocation();
  useEffect(() => { setOpenMobile(false); }, [pathname, search, setOpenMobile]);
  return null;
}

function BarraDeBaixo({ itens, contadores }) {
  const location = useLocation();
  const { toggleSidebar } = useSidebar();
  const botao = `flex min-h-[48px] flex-1 flex-col items-center justify-center gap-1 rounded-lg py-1 touch-manipulation active:opacity-60 ${FOCO}`;
  return (
    // A área segura do iPhone soma à altura, senão o indicador cobre os botões.
    <nav aria-label="Menu de baixo" className="fixed bottom-0 left-0 right-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-center justify-around border-t border-surface-line bg-white px-2 pb-[env(safe-area-inset-bottom)] md:hidden">
      {itens.map((item) => {
        if (item.destaque) {
          return (
            <Link key={item.id} to={item.url} className={`-mt-10 flex flex-col items-center rounded-2xl ${FOCO}`}>
              <span className="flex h-12 w-12 items-center justify-center rounded-full border-4 border-surface bg-brand text-white shadow-lg transition-transform active:scale-95">
                <MaterialIcon icon={item.icone} size={24} aria-hidden="true" />
              </span>
              <span className="mt-1 text-xs font-bold text-brand">{item.titulo}</span>
            </Link>
          );
        }
        const ativo = itemAtivo(item, location);
        const contador = contadores?.[item.contador];
        return (
          <Link key={item.id} to={item.url} aria-current={ativo ? "page" : undefined} className={`${botao} ${ativo ? "text-brand" : "text-ink-2"}`}>
            <span className="relative flex">
              <MaterialIcon icon={item.icone} size={20} filled={ativo} aria-hidden="true" />
              {contador > 0 && (
                <span className="absolute -top-1.5 left-3 rounded-full border border-surface-line bg-surface-2 px-1.5 text-xs font-bold leading-4 text-ink-2">
                  {contador}
                </span>
              )}
            </span>
            <span className={`text-xs ${ativo ? "font-bold" : "font-medium"}`}>{item.curto || item.titulo}</span>
          </Link>
        );
      })}
      <button type="button" onClick={toggleSidebar} className={`${botao} text-ink-2`}>
        <MaterialIcon icon="menu" size={20} aria-hidden="true" />
        <span className="text-xs font-medium">Mais</span>
      </button>
    </nav>
  );
}

export default function Layout({ children, currentPageName }) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { logout, user: currentUser, selectedFranchise, setSelectedFranchise, profileLoadFailed } = useAuth();
  const [hasActiveOnboarding, setHasActiveOnboarding] = useState(false);
  const [onboardingLoaded, setOnboardingLoaded] = useState(false);
  const [onboardingChangeTick, setOnboardingChangeTick] = useState(0);
  const [availableFranchises, setAvailableFranchises] = useState([]);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    // Marca desta execução: resposta atrasada de uma unidade anterior é descartada.
    let cancelado = false;
    if (!currentUser) return;

    // Zera a cada nova avaliação (usuário OU unidade mudou, ou chegou o evento
    // onboarding-status-changed) — senão o item "Onboarding" e o redirect de
    // boas-vindas ficam grudados no estado da unidade anterior ao trocar de
    // franquia no seletor, ou depois que a equipe Maxi conclui pelo admin.
    setHasActiveOnboarding(false);
    // Estado da trilha volta a "desconhecido" (o "?" da Início espera por ele, P3 7c)
    setOnboardingLoaded(false);

    if (currentUser.role === "admin" || currentUser.role === "manager") {
      setOnboardingLoaded(true);
      return () => { cancelado = true; mountedRef.current = false; };
    }
    if (currentUser.managed_franchise_ids?.length > 0) {
      listarFranquias()
        .then((allFranchises) => {
          if (cancelado) return;
          const userFranchises = getAvailableFranchises(allFranchises, currentUser);
          setAvailableFranchises(userFranchises);

          // Initialize selectedFranchise if not set or invalid
          if (!selectedFranchise || !userFranchises.find((f) => f.id === selectedFranchise.id)) {
            const savedId = localStorage.getItem("selected_franchise_id");
            const savedFranchise = savedId ? userFranchises.find((f) => f.id === savedId) : null;
            setSelectedFranchise(savedFranchise || userFranchises[0] || null);
          }

          // Unidade ativa = a do seletor do topo (FranchiseSelector); só cai na
          // primária quando ainda não há seleção válida.
          const activeFranchise =
            resolveActiveFranchise(allFranchises, currentUser, selectedFranchise) ||
            getPrimaryFranchise(allFranchises, currentUser);
          const franchiseId = activeFranchise?.evolution_instance_id;
          if (!franchiseId) {
            if (!cancelado) setOnboardingLoaded(true);
            return;
          }
          return OnboardingChecklist.filter({ franchise_id: franchiseId });
        })
        .then((obs) => {
          if (cancelado) return;
          if (!obs) {
            // Sem evolution_instance_id nao da para dizer nada sobre o onboarding
            // desta unidade — e mandar para o tour com base so em localStorage era o
            // que jogava franqueada veterana nas 7 telas de boas-vindas em todo
            // aparelho novo (auditoria 07/09/2026).
            setOnboardingLoaded(true);
            return;
          }
          if (obs.length > 0 && obs[0].status !== "approved") {
            setHasActiveOnboarding(true);
          }

          // Sem linha de checklist = unidade de ANTES do trigger de Primeiros Passos
          // (16/09/2026): toda franquia nova nasce com checklist agora
          // (trg_franchise_onboarding_checklist), então "sem linha" não é mais sinal de
          // "unidade nova" — era essa a premissa da antiga heurística de 30 dias, que
          // jogava franqueada veterana nas telas de boas-vindas em todo aparelho novo
          // (auditoria 07/09/2026). Sem checklist agora = veterana mesmo; não mostra.

          setOnboardingLoaded(true);
        })
        .catch((error) => {
          console.error("Erro ao carregar onboarding:", error);
          if (!cancelado) setOnboardingLoaded(true);
        });
    } else {
      // Franqueada sem unidade vinculada: o render mostra <ContaSemUnidade> (29/11/2026).
      setOnboardingLoaded(true);
    }

    return () => { cancelado = true; mountedRef.current = false; };
    // selectedFranchise entra só pelo id: o objeto pode trocar de referência (novo
    // fetch) sem trocar de unidade, e isso reavaliaria à toa.
  }, [currentUser, selectedFranchise?.evolution_instance_id, selectedFranchise?.id, onboardingChangeTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // A marca "acabou de criar a senha" só vale para o 1º carregamento: sem trilha ativa, apaga.
  useEffect(() => {
    if (onboardingLoaded && !hasActiveOnboarding) {
      try { sessionStorage.removeItem("abrir_trilha_apos_senha"); } catch { /* sem storage */ }
    }
  }, [onboardingLoaded, hasActiveOnboarding]);

  // Listen for onboarding-started event from Onboarding page
  useEffect(() => {
    const handler = () => setHasActiveOnboarding(true);
    window.addEventListener("onboarding-started", handler);
    return () => window.removeEventListener("onboarding-started", handler);
  }, []);

  // Admin concluiu/reabriu os primeiros passos (Onboarding.jsx) — reavaliar o
  // efeito acima (o item do menu e o redirect de boas-vindas usam esse estado).
  useEffect(() => {
    const handler = () => setOnboardingChangeTick((t) => t + 1);
    window.addEventListener("onboarding-status-changed", handler);
    return () => window.removeEventListener("onboarding-status-changed", handler);
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.error('[Layout] Logout failed:', e);
    }
  };

  const role = currentUser?.role;
  const equipe = ehEquipe(role);
  // "/" tambem abre a home (App.jsx renderiza o MainPage sem redirecionar)
  const isHomePath = location.pathname === "/" || location.pathname === "/Dashboard";
  const { pending: pendingCounts } = useAdminPendingCounts();
  const { value: cardapioDigitalOn } = useFeatureFlagState(FEATURE_KEYS.CARDAPIO_DIGITAL);
  const isMobile = useIsMobile();
  const { grupos, rodape, barra } = menuPara({
    role,
    trilhaAtiva: hasActiveOnboarding,
    cardapioDigital: cardapioDigitalOn,
    celular: isMobile,
  });
  const titulo = tituloDaRota(location, role);
  // Guia da tela para a Nonna (mapa em ajudaRotaGuia.js), só para a franqueada. Na Início, espera
  // saber se a trilha está ativa, senão abriria o guia errado.
  const guiaDaTela = !equipe && !(currentPageName === "Dashboard" && !onboardingLoaded)
    ? guiaDaRota(currentPageName, new URLSearchParams(location.search).get("tab"), { trilhaAtiva: hasActiveOnboarding })
    : null;
  // Sem o botão onde a tela já tem assistente: Ajuda (Nonna no topo) e, para a equipe, o "Assessor".
  const semBotaoNonna = currentPageName === "Tutoriais" || (equipe && ["CustomerSuccess", "Unidade"].includes(currentPageName));
  // A Hoje da equipe tem cabeçalho próprio no PC.
  const semCabecalhoPc = equipe && isHomePath;
  // Uma gaveta só montada por vez (a do cabeçalho que está visível): ela escuta `nonna:abrir`.
  const nonna = (semBotao) => currentUser && (
    <NonnaGaveta role={role} tela={titulo} guiaDaTela={guiaDaTela} semBotao={semBotao} />
  );
  const rotulo = rotuloDoPapel(role);
  const unidade = equipe ? null : resolveActiveFranchise(availableFranchises, currentUser, selectedFranchise);

  const itemDoMenu = (item) => (
    <ItemDoMenu
      key={item.id}
      item={item}
      contador={pendingCounts?.[item.contador]}
      antecipar={item.prefetch ? () => anteciparCanais(queryClient, currentUser?.id) : undefined}
    />
  );

  // Conta de franqueada sem unidade vinculada (convite com e-mail diferente do da conta, ou
  // vínculo ainda não feito): em vez de um app inteiro de telas vazias, uma tela só que diz o
  // que fazer (26-29/11/2026: visitas tocando no texto de aviso).
  if (!profileLoadFailed && role === "franchisee" && !(currentUser.managed_franchise_ids?.length > 0)) {
    return <ContaSemUnidade />;
  }

  // Acabou de criar a senha (SetPassword marca) e a unidade está em Primeiros passos: abre a
  // trilha direto, sem a antiga tela de boas-vindas. Unidade concluída fica na Início (e a marca
  // é apagada no efeito acima, para não valer depois numa troca de unidade).
  let abrirTrilha = false;
  try { abrirTrilha = sessionStorage.getItem("abrir_trilha_apos_senha") === "1"; } catch { /* sem storage */ }
  if (!equipe && abrirTrilha && onboardingLoaded && hasActiveOnboarding && location.pathname !== "/Onboarding") {
    return <Navigate to="/Onboarding" replace />;
  }

  return (
    <SidebarProvider>
      <FecharMaisAoNavegar />
      {/* Paywall: blocks franchisees with overdue subscription */}
      <SubscriptionPaywall availableFranchises={availableFranchises} />

      <div className="min-h-screen flex w-full bg-surface">
        {/* Menu lateral no PC; no celular, o mesmo conteúdo abre pelo "Mais" */}
        <Sidebar className="border-surface-line">
          <SidebarHeader className="h-20 shrink-0 items-center justify-center border-b border-surface-line">
            {/* A arte é um quadrado com margem transparente: cover corta a margem em vez de encolher o logo. */}
            <img src={logoImg} alt="Maxi Massas" className="h-14 w-24 object-cover" />
          </SidebarHeader>

          <SidebarContent className="px-3 py-3">
            {grupos.map((g) => (
              <SidebarGroup key={g.titulo || g.itens[0].id} className="p-0">
                {g.titulo && (
                  <SidebarGroupLabel className="h-6 px-3 text-xs font-bold uppercase tracking-wide text-ink-3">
                    {g.titulo}
                  </SidebarGroupLabel>
                )}
                <SidebarGroupContent>
                  <SidebarMenu className="gap-0.5">{g.itens.map(itemDoMenu)}</SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>

          <SidebarFooter className="border-t border-surface-line p-3">
            {rodape.length > 0 && (
              <SidebarMenu className="border-b border-surface-line pb-2">{rodape.map(itemDoMenu)}</SidebarMenu>
            )}
            <div className="flex items-center gap-3 pl-2">
              {currentUser ? (
                <>
                  {equipe ? (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-gold-ink text-xs font-bold text-white">
                      {currentUser.full_name?.charAt(0).toUpperCase()}
                    </div>
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2">
                      <MaterialIcon icon="account_circle" size={16} className="text-ink-2" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{currentUser.full_name}</p>
                    {rotulo ? (
                      <p className="text-xs leading-tight text-ink-2">{rotulo}</p>
                    ) : (
                      unidade && <p className="truncate text-xs text-ink-2">{nomeDaUnidade(unidade)}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-brand/5 hover:text-brand ${FOCO}`}
                    title="Sair"
                    aria-label="Sair da conta"
                  >
                    <MaterialIcon icon="logout" size={20} />
                  </button>
                </>
              ) : (
                <div className="flex animate-pulse items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-surface-2" />
                  <div className="space-y-2">
                    <div className="h-3 w-24 rounded bg-surface-2" />
                    <div className="h-3 w-32 rounded bg-surface-2" />
                  </div>
                </div>
              )}
            </div>
          </SidebarFooter>
        </Sidebar>

        {/* Main content area */}
        <main className="flex-1 flex flex-col min-w-0">
          {/* Cabeçalho do PC: sem o nome da tela, que já é o título da própria página */}
          {!semCabecalhoPc && (
            <header className="hidden md:flex fixed top-0 right-0 z-40 h-16 w-[calc(100%-16rem)] items-center justify-end gap-3 px-8 bg-surface/80 backdrop-blur-md">
              {!equipe && availableFranchises.length > 0 && (
                <FranchiseSelector franchises={availableFranchises} />
              )}
              {!isMobile && nonna(semBotaoNonna)}
              <NotificationBell size={20} />
            </header>
          )}
          {!isMobile && semCabecalhoPc && nonna(true)}

          {/* Cabeçalho do celular */}
          <header className="md:hidden sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b border-surface-line bg-surface/80 px-4 backdrop-blur-md">
            {/* min-w-0+flex-1: nome comprido de unidade encolhe em vez de empurrar o resto para fora */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {/* O nome da tela já é o título dela, logo abaixo: o alto diz a UNIDADE (franqueada) ou leva a marca (equipe) */}
              {!equipe && availableFranchises.length > 0 ? (
                <FranchiseSelector franchises={availableFranchises} />
              ) : (
                <img src={logoImg} alt="Maxi Massas" className="h-11 w-20 object-cover" />
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isMobile && nonna(semBotaoNonna)}
              <div className="flex min-h-[40px] min-w-[40px] items-center justify-center">
                <NotificationBell size={20} />
              </div>
              {currentUser && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowMobileMenu(!showMobileMenu)}
                    aria-label="Sua conta"
                    aria-expanded={showMobileMenu}
                    className={`flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-ink-2 ${FOCO}`}
                  >
                    {currentUser.full_name?.charAt(0).toUpperCase()}
                  </button>
                  {showMobileMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowMobileMenu(false)} />
                      <div className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-xl border border-surface-line bg-white py-2 shadow-lg">
                        <div className="border-b border-surface-line px-4 py-3">
                          <p className="truncate text-sm font-semibold text-ink">{currentUser.full_name || "Usuário"}</p>
                          <p className="truncate text-xs text-ink-2">{currentUser.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setShowMobileMenu(false); handleLogout(); }}
                          className="flex w-full items-center gap-2 px-4 py-3 text-sm text-brand transition-colors hover:bg-brand/5"
                        >
                          <MaterialIcon icon="logout" size={18} />
                          Sair da conta
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </header>

          {/* Page content */}
          {/* pb cobre o menu de baixo mais a área segura do iPhone, senão o fim da tela fica atrás. */}
          {/* Franqueada: quem rola é a página. Com overflow-auto aqui, nada com "sticky" grudava no topo (24/12/2026). */}
          <div className={`flex-1 min-h-0 ${equipe ? "overflow-auto" : "overflow-x-clip"} ${
            semCabecalhoPc ? "" : "md:pt-16"
          } pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0`}>
            <VoltarTrilhaBar />
            <div className="max-w-6xl mx-auto w-full">
              {children}
            </div>
          </div>
        </main>

        <BarraDeBaixo itens={barra} contadores={pendingCounts} />
      </div>
    </SidebarProvider>
  );
}
