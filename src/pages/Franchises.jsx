// Cadastro e convites: achar UMA unidade, convidar e abrir o cadastro. Excluir fica dentro do cadastro.
// Links: ?id=<evo>&openSheet=1 (abre o cadastro), ?novo=1 (formulário), ?filtro=convite|passos|sem_email.
import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Franchise, FranchiseConfiguration, User, FranchiseInvite, OnboardingChecklist, getConvitesStatus } from "@/entities/all";
import { inviteFranchisee } from "@/api/functions";
import { normalizarEmailConvite, primeiroNome } from "@/lib/convitesStatus";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import { listarFranquias, invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { saveFiscalData } from "@/lib/saveFiscalData";
import { voltarDaFicha } from "@/lib/networkOverview";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader, { AcaoPrincipal, BuscaCabecalho } from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import { CABECALHO_LISTA, CHIP, CHIP_ATIVO, CHIP_INATIVO, LISTA, PAGINA } from "@/components/shared/adminUi";
import FranchiseForm from "@/components/franchises/FranchiseForm";
import SincronizarDocAsaasDialog from "@/components/franchises/SincronizarDocAsaasDialog";
import EquipeSection from "@/components/franchises/EquipeSection";
import FranchiseRow, { GRADE_CADASTRO } from "@/components/franchises/FranchiseRow";
import FranchiseDetailSheet from "@/components/franchises/FranchiseDetailSheet";
import InviteDialog from "@/components/franchises/InviteDialog";
import PermissionsDialog from "@/components/franchises/PermissionsDialog";
import UnlinkUserDialog from "@/components/franchises/UnlinkUserDialog";
import DeleteFranchiseDialog from "@/components/franchises/DeleteFranchiseDialog";
import EditFiscalDialog from "@/components/franchises/EditFiscalDialog";
import { FILTROS_CADASTRO, contarCadastro, filtrarCadastro, montarLinha } from "@/components/franchises/cadastroLista";

export default function Franchises() {
  const [franchises, setFranchises] = useState([]);
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [onboardingMap, setOnboardingMap] = useState({}); // { evo: { pct, status } }
  const [convitesMap, setConvitesMap] = useState({}); // { evo: linha de get_convites_status }
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const mountedRef = useRef(true);

  const [busca, setBusca] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [abertaId, setAbertaId] = useState(null);
  const [origem, setOrigem] = useState(null); // { id, to, label } quando veio da Ficha
  const [convidando, setConvidando] = useState(null); // { franchise, email }
  const [permissoes, setPermissoes] = useState(null);
  const [desvinculando, setDesvinculando] = useState(null); // { user, franchise }
  const [excluindo, setExcluindo] = useState(null);
  const [fiscal, setFiscal] = useState(null); // { franchise, config }
  // Documento mudou numa franquia que já tem cliente ASAAS -> perguntar o que fazer lá.
  const [syncDocAsaas, setSyncDocAsaas] = useState(null);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const loadData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    if (!silent) setLoadError(null);
    try {
      const results = await Promise.allSettled([
        listarFranquias(),
        User.list(),
        User.me(),
        OnboardingChecklist.list("franchise_id", 200),
        getConvitesStatus(),
      ]);
      if (!mountedRef.current) return;
      // sem a lista de unidades não há tela: vira estado de erro, não "nenhuma cadastrada"
      if (results[0].status === "rejected") throw results[0].reason;

      const getValue = (r) => (r.status === "fulfilled" ? r.value : []);

      const obMap = {};
      getValue(results[3]).forEach((ob) => {
        if (ob.franchise_id) obMap[ob.franchise_id] = { pct: ob.completion_percentage || 0, status: ob.status };
      });
      setOnboardingMap(obMap);

      const convMap = {};
      getValue(results[4]).forEach((c) => { if (c?.franchise_id) convMap[c.franchise_id] = c; });
      setConvitesMap(convMap);

      const falhas = results
        .map((r, i) => (r.status === "rejected" ? ["unidades", "pessoas", "seu usuário", "primeiros passos", "convites"][i] : null))
        .filter(Boolean);
      if (falhas.length > 0) toast.error(`Alguns dados não carregaram: ${falhas.join(", ")}`);

      setFranchises(getValue(results[0]));
      setUsers(getValue(results[1]));
      if (results[2].status === "fulfilled" && results[2].value) setCurrentUser(results[2].value);
    } catch (error) {
      if (!mountedRef.current) return;
      console.error("Erro ao carregar dados:", error);
      setLoadError("Confira a internet e tente de novo.");
      setFranchises([]);
      setUsers([]);
    }
    if (mountedRef.current) setIsLoading(false);
  };

  const recarregar = () => loadData(true);

  useEffect(() => {
    mountedRef.current = true;
    loadData();
    return () => { mountedRef.current = false; };
  }, []);

  // Abre o cadastro via ?id=<evolution_instance_id>&openSheet=1 (o state da Ficha alimenta o "← Voltar")
  useEffect(() => {
    const id = searchParams.get("id");
    if (!id || searchParams.get("openSheet") !== "1") return;
    const match = franchises.find((f) => f.evolution_instance_id === id || f.id === id);
    if (!match) return;
    setAbertaId(match.id);
    setOrigem(location.state?.from ? { id: match.id, ...voltarDaFicha(location) } : null);
    setSearchParams({}, { replace: true, state: location.state });
  }, [franchises, searchParams, setSearchParams, location]);

  // Abre direto o formulário de criação via ?novo=1 (atalho vindo de Unidades)
  useEffect(() => {
    if (searchParams.get("novo") !== "1") return;
    setShowForm(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const isStaff = currentUser?.role === "admin" || currentUser?.role === "manager";

  const handleCreateFranchise = async (franchiseData, franchiseeEmail, addressExtras) => {
    if (!isStaff) {
      toast.error("Apenas a equipe pode criar novas franquias.");
      return;
    }
    setIsSubmitting(true);
    try {
      // Etapa 1: Criar franquia (triggers populam config + 28 produtos, pode demorar)
      // billing_email e endereço de franchise_configurations gravados no passo 1b via saveFiscalData
      const { billing_email, ...franchiseCore } = franchiseData;
      const newFranchise = await Franchise.create({
        ...franchiseCore,
        name: franchiseCore.name || `MaxiMassas ${franchiseCore.city}`,
      });

      // Etapa 1b: Persistir billing_email (franchises) + endereço (franchise_configurations)
      // ⚠️ Mandar o endereço INTEIRO, não só cep/rua: o unit_address (endereço da ficha
      // do motorista) é montado a partir do que chega aqui. Enviando só cep+rua ele
      // nascia "Rua X - CEP", sem número/bairro/cidade. Foi assim que as fichas de Leme
      // e Itapevi foram impressas sem endereço em 23/08/2026.
      try {
        await saveFiscalData(newFranchise.id, newFranchise.evolution_instance_id, {
          billing_email,
          cep: addressExtras?.cep,
          street_address: addressExtras?.street_address,
          address_number: franchiseCore.address_number,
          address_complement: franchiseCore.address_complement,
          neighborhood: franchiseCore.neighborhood,
          city: franchiseCore.city,
          state_uf: franchiseCore.state_uf,
        });
      } catch (addrErr) {
        console.error("Erro ao salvar dados fiscais:", addrErr);
        // Não bloqueia: o franqueado completa depois via onboarding ou AsaasSetupPanel.
        // Mas precisa AVISAR: antes só logava e a tela seguia como se tivesse dado tudo certo.
        toast.error(safeErrorMessage(addrErr, "A unidade foi criada, mas os dados fiscais não foram salvos. Complete no cadastro da unidade."));
      }

      // Franquia criada: fechar form e atualizar lista imediatamente
      setShowForm(false);
      setIsSubmitting(false);
      invalidarFranquias();
      recarregar();

      if (!franchiseeEmail) {
        toast.success("Unidade criada com sucesso!");
        return;
      }

      // Etapa 2: Enviar convite em background (não bloqueia UI)
      toast.success("Unidade criada! Enviando convite...");
      try {
        // E-mail em minúscula (29/11/2026): o Auth grava assim e o vínculo da conta compara assim.
        await FranchiseInvite.create({
          franchise_id: newFranchise.evolution_instance_id,
          email: normalizarEmailConvite(franchiseeEmail),
          status: "pending",
        });
        await inviteFranchisee(normalizarEmailConvite(franchiseeEmail), {
          nome: primeiroNome(newFranchise.owner_name),
          unidade: nomeDaUnidade(newFranchise),
        });
        toast.success(`E-mail de primeiro acesso enviado para ${franchiseeEmail}`);
      } catch (inviteError) {
        console.error("Erro ao enviar convite:", inviteError);
        toast.error(`Convite não enviado: ${safeErrorMessage(inviteError, "erro desconhecido")}. Reenvie manualmente.`);
      }
    } catch (error) {
      console.error("Erro ao criar franquia:", error);
      setIsSubmitting(false);
      if (error?.message?.includes("Tempo limite")) {
        toast.error("Tempo limite excedido ao criar a unidade. Ela pode ter sido criada: atualize a página para verificar.");
      } else {
        toast.error(safeErrorMessage(error, "Erro ao criar unidade."));
      }
      invalidarFranquias();
      recarregar(); // Recarrega mesmo em caso de erro (franquia pode ter sido criada server-side)
    }
  };

  // Abrir edição de dados fiscais: carrega config (cep, street_address) e abre dialog
  const openEditFiscal = async (franchise) => {
    setAbertaId(null);
    try {
      const configs = await FranchiseConfiguration.filter({
        franchise_evolution_instance_id: franchise.evolution_instance_id,
      });
      setFiscal({ franchise, config: configs[0] || null });
    } catch (error) {
      console.error("Erro ao carregar config:", error);
      toast.error("Erro ao carregar dados da unidade.");
    }
  };

  const linhas = useMemo(
    () => franchises.map((f) => montarLinha(f, { users, convitesMap, onboardingMap })),
    [franchises, users, convitesMap, onboardingMap]
  );
  const contagens = useMemo(() => contarCadastro(linhas), [linhas]);
  const filtroParam = searchParams.get("filtro");
  const filtro = FILTROS_CADASTRO.some((f) => f.chave === filtroParam) ? filtroParam : "todas";
  const visiveis = useMemo(() => filtrarCadastro(linhas, filtro, busca), [linhas, filtro, busca]);
  const linhaAberta = abertaId ? linhas.find((l) => l.franchise.id === abertaId) || null : null;

  const setFiltro = (chave) =>
    setSearchParams(chave === "todas" ? {} : { filtro: chave }, { replace: true, state: location.state });

  // Reenviar sem redigitar: e-mail do último convite ou o de cobrança.
  const convidar = (linha) =>
    setConvidando({ franchise: linha.franchise, email: linha.conviteEmail || linha.franchise.billing_email || "" });

  const limpar = () => { setBusca(""); setFiltro("todas"); };

  return (
    <div className={PAGINA}>
      <PageHeader
        voltar={origem ? { to: origem.to, label: origem.label } : undefined}
        titulo="Cadastro e convites"
        subtitulo="Ache a unidade, convide quem vai cuidar dela e abra o cadastro."
        acao={
          <>
            <BuscaCabecalho
              id="busca-cadastro"
              value={busca}
              onChange={setBusca}
              placeholder="Buscar unidade ou pessoa"
              rotulo="Buscar por unidade, pessoa, cidade ou e-mail"
            />
            {isStaff && <AcaoPrincipal icone="add" rotulo="Nova unidade" onClick={() => setShowForm(true)} />}
          </>
        }
      />

      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-10 max-w-md rounded-full motion-reduce:animate-none" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 rounded-xl motion-reduce:animate-none" />
          ))}
        </div>
      ) : loadError ? (
        <ErrorState texto={loadError} onTentarNovamente={() => loadData()} cartao />
      ) : (
        <>
          <div role="group" aria-label="Filtros" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
            {FILTROS_CADASTRO
              // chip zerado não ajuda a agir; o ativo (vindo da URL) fica
              .filter((f) => f.chave === "todas" || f.chave === filtro || contagens[f.chave] > 0)
              .map((f) => (
                <button
                  key={f.chave}
                  type="button"
                  aria-pressed={filtro === f.chave}
                  onClick={() => setFiltro(f.chave)}
                  className={`${CHIP} ${filtro === f.chave ? CHIP_ATIVO : CHIP_INATIVO}`}
                >
                  {f.rotulo} · {contagens[f.chave]}
                </button>
              ))}
          </div>

          {linhas.length === 0 ? (
            <EmptyState
              icone="store"
              titulo="Nenhuma unidade cadastrada"
              acao={isStaff ? { rotulo: "Nova unidade", onClick: () => setShowForm(true) } : undefined}
              cartao
            />
          ) : visiveis.length === 0 ? (
            <EmptyState
              icone="search_off"
              titulo={busca ? `Nenhum resultado para "${busca}"` : "Nenhuma unidade aqui agora"}
              acao={{ rotulo: "Ver todas", onClick: limpar }}
              cartao
            />
          ) : (
            <div className={LISTA}>
              <div className={`hidden gap-4 lg:grid ${GRADE_CADASTRO} ${CABECALHO_LISTA}`}>
                <span>Unidade</span>
                <span>Acesso</span>
                <span>Primeiros passos</span>
                <span />
              </div>
              <ul className="lg:border-t lg:border-surface-line">
                {visiveis.map((linha) => (
                  <FranchiseRow
                    key={linha.franchise.id}
                    linha={linha}
                    onAbrir={(f) => setAbertaId(f.id)}
                    onConvidar={convidar}
                  />
                ))}
              </ul>
            </div>
          )}

          {isStaff && <EquipeSection users={users} setUsers={setUsers} currentUser={currentUser} onRecarregar={recarregar} />}
        </>
      )}

      {showForm && isStaff && (
        <FranchiseForm onSubmit={handleCreateFranchise} onCancel={() => setShowForm(false)} isSubmitting={isSubmitting} />
      )}

      <FranchiseDetailSheet
        linha={linhaAberta}
        currentUser={currentUser}
        voltar={origem && origem.id === abertaId ? origem : null}
        onClose={() => setAbertaId(null)}
        onVerPassos={(f) => { setAbertaId(null); navigate(`/Onboarding?franchise=${f.evolution_instance_id}`); }}
        onEditarFiscal={openEditFiscal}
        onPermissoes={setPermissoes}
        onConvidar={convidar}
        onDesvincular={(user, franchise) => setDesvinculando({ user, franchise })}
        onExcluir={setExcluindo}
      />

      {convidando && (
        <InviteDialog
          franchise={convidando.franchise}
          emailInicial={convidando.email}
          onClose={() => setConvidando(null)}
          onRegistrado={recarregar}
        />
      )}
      {permissoes && (
        <PermissionsDialog franchise={permissoes} users={users} onClose={() => setPermissoes(null)} onSalvo={recarregar} />
      )}
      {desvinculando && (
        <UnlinkUserDialog {...desvinculando} onClose={() => setDesvinculando(null)} onFeito={recarregar} />
      )}
      {excluindo && (
        <DeleteFranchiseDialog
          franchise={excluindo}
          onClose={() => setExcluindo(null)}
          onExcluida={() => { setAbertaId(null); recarregar(); }}
        />
      )}
      {fiscal && (
        <EditFiscalDialog
          franchise={fiscal.franchise}
          config={fiscal.config}
          onClose={() => setFiscal(null)}
          onSalvo={recarregar}
          onSincronizar={setSyncDocAsaas}
        />
      )}
      {syncDocAsaas && (
        <SincronizarDocAsaasDialog
          franquia={syncDocAsaas.franquia}
          docAntigo={syncDocAsaas.docAntigo}
          docNovo={syncDocAsaas.docNovo}
          onClose={() => setSyncDocAsaas(null)}
        />
      )}
    </div>
  );
}
