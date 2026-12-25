import { Suspense, useEffect, useRef } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { pagesConfig } from './pages.config'
import { baixarTela, tela } from '@/lib/telas'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { ligarTelemetria, registrarEvento, definirFranquiaTelemetria, telaDe } from '@/lib/telemetria';
import { entradaDe } from '@/lib/menuApp';
import { anteciparTelas } from '@/lib/aquecer';
import ErrorBoundary from './components/ErrorBoundary';
import PageErrorBoundary from './components/PageErrorBoundary';
import MaterialIcon from '@/components/ui/MaterialIcon';
import Avisos from '@/components/shared/Avisos';
import { Button } from '@/components/ui/button';

// Só quem está fora baixa as telas de entrar e de criar senha.
const Login = tela('Login');
const SetPassword = tela('SetPassword');

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const ADMIN_ONLY_PAGES = new Set([
  'Franchises', 'PurchaseOrders', 'Financeiro'
]);

// Páginas liberadas para o papel customer_success (+ admin/manager)
const CS_PAGES = new Set(['CustomerSuccess', 'Unidades', 'Unidade', 'CanaisVenda']);
const CS_ROLES = ['customer_success', 'admin', 'manager'];

function AdminRoute({ children }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <PageFallback />;
  if (!user || (user.role !== 'admin' && user.role !== 'manager')) {
    return <Navigate to="/Dashboard" replace />;
  }
  return children;
}

function CsRoute({ children }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <PageFallback />;
  if (!user || !CS_ROLES.includes(user.role)) {
    return <Navigate to="/Dashboard" replace />;
  }
  return children;
}

const PageFallback = () => (
  <div className="p-4 md:p-8 space-y-4 animate-pulse">
    <div className="h-8 w-48 bg-brand/10 rounded-md" />
    <div className="h-64 bg-brand/10 rounded-xl" />
  </div>
);

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

// "/" é a porta de entrada: quem acompanha as unidades (gerente e CS) cai no Mural; /Dashboard segue abrindo a Hoje.
function Entrada({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const destino = entradaDe(user?.role, location);
  return destino ? <Navigate to={destino} replace /> : children;
}

const AuthenticatedApp = () => {
  const location = useLocation();
  const { selectedFranchise, user } = useAuth();
  // Vendas, Estoque e as outras telas de todo dia chegam com o aparelho parado: o toque no menu abre na hora.
  useEffect(() => anteciparTelas(user?.role, baixarTela), [user?.role]);
  // Telemetria no nosso banco (src/lib/telemetria.js): tela aberta + clique sem resposta.
  useEffect(() => { ligarTelemetria(); }, []);
  useEffect(() => { definirFranquiaTelemetria(selectedFranchise?.id); }, [selectedFranchise?.id]);
  const tela = telaDe(window.location.href);
  useEffect(() => { registrarEvento('tela_aberta', { semClarity: true }); }, [tela]);
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={
          <Entrada>
            <LayoutWrapper currentPageName={mainPageKey}>
              <PageErrorBoundary key={location.pathname}>
                <MainPage />
              </PageErrorBoundary>
            </LayoutWrapper>
          </Entrada>
        } />
        {/* Progresso do CS passou para dentro do Mural (24/12/2026): link antigo cai lá. */}
        <Route path="/ProgressoCS" element={<Navigate to="/CustomerSuccess" replace />} />
        {Object.entries(Pages).map(([path, Page]) => {
          const pageElement = (
            <LayoutWrapper currentPageName={path}>
              <PageErrorBoundary key={location.pathname}>
                <Page />
              </PageErrorBoundary>
            </LayoutWrapper>
          );
          return (
            <Route
              key={path}
              path={`/${path}`}
              element={
                CS_PAGES.has(path)
                  ? <CsRoute>{pageElement}</CsRoute>
                  : ADMIN_ONLY_PAGES.has(path)
                    ? <AdminRoute>{pageElement}</AdminRoute>
                    : pageElement
              }
            />
          );
        })}
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Suspense>
  );
};

function ProfileRetryScreen({ onRetry, onLogout }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-surface p-6">
      <div className="text-center max-w-sm space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-brand/10 flex items-center justify-center mx-auto">
          <MaterialIcon icon="cloud_off" size={32} className="text-brand" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-ink mb-1">Erro de conexão</h2>
          <p className="text-sm text-ink-2">
            Não foi possível carregar seu perfil. Verifique sua conexão e tente novamente.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button onClick={onRetry} className="gap-2 bg-brand hover:bg-brand-dark text-white w-full">
            <MaterialIcon icon="refresh" size={16} />
            Tentar novamente
          </Button>
          <button onClick={onLogout} className="text-sm text-ink-2 hover:text-brand transition-colors py-2">
            Voltar ao login
          </button>
        </div>
      </div>
    </div>
  );
}

const Girando = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-surface-line border-t-brand rounded-full animate-spin"></div>
  </div>
);

function AppRoutes() {
  const { isAuthenticated, isLoading, needsPasswordSetup, profileLoadFailed, retryProfile, logout } = useAuth();

  // Show spinner while checking auth — prevents flash of login page
  if (isLoading) return <Girando />;

  // Profile failed to load — show retry instead of broken app
  if (profileLoadFailed) {
    return <ProfileRetryScreen onRetry={retryProfile} onLogout={logout} />;
  }

  return (
    <ErrorBoundary>
    <Suspense fallback={<Girando />}>
    <Routes>
      <Route path="/login" element={
        isAuthenticated ? <Navigate to="/" replace /> : <Login />
      } />
      <Route path="/set-password" element={
        isAuthenticated ? <SetPassword /> :
        <Navigate to="/login" replace />
      } />
      {/* A tela de boas-vindas saiu em 29/11/2026: link antigo cai na trilha. */}
      <Route path="/OnboardingWelcome" element={<Navigate to="/Onboarding" replace />} />
      <Route path="/*" element={
        !isAuthenticated ? <Navigate to="/login" replace /> :
        needsPasswordSetup ? <Navigate to="/set-password" replace /> :
        <AuthenticatedApp />
      } />
    </Routes>
    </Suspense>
    </ErrorBoundary>
  );
}

// Versão nova no ar: a página recarrega sozinha na próxima troca de tela, quando nada está sendo digitado
// (24/12/2026). Antes um aviso sem prazo cobria o menu do celular até a pessoa tocar em "Atualizar".
function TrocaDeVersao() {
  const { pathname, search } = useLocation();
  const telaAtual = useRef(pathname);
  const temVersaoNova = useRef(false);
  useEffect(() => {
    let parar;
    const espera = setTimeout(() => {
      import('@/lib/versionCheck').then(({ startVersionCheck }) => {
        parar = startVersionCheck(() => { temVersaoNova.current = true; });
      });
    }, 3000);
    return () => { clearTimeout(espera); parar?.(); };
  }, []);
  useEffect(() => {
    if (telaAtual.current === pathname) return;
    telaAtual.current = pathname;
    // sem internet a recarga cai na página de erro do navegador; com ?action= a tela está abrindo um formulário: fica para a próxima troca
    if (temVersaoNova.current && navigator.onLine !== false && !new URLSearchParams(search).has('action')) window.location.reload();
  }, [pathname, search]);
  return null;
}

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <TrocaDeVersao />
          <AppRoutes />
        </Router>
        <Avisos />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
