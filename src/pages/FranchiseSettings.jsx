import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FranchiseConfiguration, User, salvarFreteEstruturado } from "@/entities/all";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { resolveActiveFranchise, nomeDaUnidade } from "@/lib/franchiseUtils";
import { useAuth } from "@/lib/AuthContext";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { assembleUnitAddress, foldStreetNumber, stripCityUf } from "@/lib/addressUtils";
import { camposMudados, diffPatch, findConflicts, nomesDosCampos, camposDoRascunhoADescartar, sameValue } from "@/lib/configSave";
import { validarEtapa, validarTudo } from "@/lib/vendedorValidation";
import { etapasVendedor } from "@/lib/vendedorCompleteness";
import { modoDoFrete, legadoParaModelo, modeloParaLegado, problemasDoModelo, limparPricing, modeloInicial } from "@/lib/freteModelo";
import { buscarCep, formatarCep, normalizarCep, ruaJaContem } from "@/lib/cep";
import { normalizarBandeiras } from "@/lib/vales";
import { hojeBRT, normalizarHorarioEspecial, agruparHorarioDiferente, normalizarInstagram } from "@/lib/horarioEspecial";
import { rolarAte } from "@/lib/rolarAte";
import { registrarEvento } from "@/lib/telemetria";
import { listarFranquias } from "@/lib/franchisesCache";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { useFeatureFlagState } from "@/hooks/useFeatureFlag";
import useWhatsAppConnection from "@/hooks/useWhatsAppConnection";

import ErrorBoundary from "@/components/ErrorBoundary";
import EmptyState from "@/components/shared/EmptyState";
import FranchisePicker from "@/components/shared/FranchisePicker";
import PageHeader from "@/components/shared/PageHeader";
import { ehEquipe } from "@/lib/menuApp";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CONTROLE_CABECALHO, LISTA } from "@/components/shared/adminUi";
import WhatsAppConnectionModal from "@/components/whatsapp/WhatsAppConnectionModal";
import AbasMeuRobo from "@/components/vendedor/AbasMeuRobo";
import AbaUnidade from "@/components/vendedor/AbaUnidade";
import AbaEntrega from "@/components/vendedor/AbaEntrega";
import AbaPagamento from "@/components/vendedor/AbaPagamento";
import AbaVendedor from "@/components/vendedor/AbaVendedor";
import ComoRoboResponde from "@/components/vendedor/ComoRoboResponde";
import ConexaoWhatsApp from "@/components/vendedor/ConexaoWhatsApp";
import AvisoLinha from "@/components/shared/AvisoLinha";
import PreviaRespostas from "@/components/vendedor/PreviaRespostas";
import RodapeFixo from "@/components/vendedor/RodapeFixo";

const initialFormData = {
  franchise_evolution_instance_id: '',
  franchise_name: '',
  accepted_payment_methods: '',
  opening_hours: '',
  working_days: '',
  operating_hours: [],
  price_table_url: '',
  agent_name: '',
  promotions_combo: '',
  shipping_rules_costs: '',
  unit_address: '',
  address_reference: '',
  pix_key_data: '',
  personal_phone_for_summary: '',
  personal_phone_extra: '',
  payment_link: '',
  social_media_links: { instagram: '' },
  horario_especial: [],
  max_delivery_radius_km: null,
  min_order_value: null,
  delivery_method: null,
  entrega_periodo_unico: false,
  avg_prep_time_minutes: null,
  welcome_message: '',
  // New wizard fields (may not exist in DB yet)
  has_delivery: true,
  has_pickup: false,
  pickup_requires_scheduling: true,
  pickup_is_store: false,
  pickup_walk_in: false,
  pickup_address: '',
  accepts_reservation_without_payment: false,
  pix_on_delivery: false,
  pickup_pay_on_pickup: false,
  pix_no_cardapio: false,
  charges_card_fee_to_customer: false,
  payment_delivery: [],
  payment_pickup: [],
  vale_bandeiras: null, // null = vales não revisados (src/lib/vales.js)
  delivery_fee_rules: [{ max_km: '', fee: '' }],
  pix_key_type: '',
  pix_holder_name: '',
  pix_bank: '',
  city: '',
  neighborhood: '',
  charges_delivery_fee: true,
  delivery_schedule: [],
  catalog_image_url: '',
  payment_fees: null,
  card_brand_fees: null, // crédito por bandeira, só o caixa usa (lib/saleCalc.js)
  facebook_page_id: '',
};

const CAMPOS_DE_TEXTO = ['franchise_name', 'street_address', 'neighborhood', 'city', 'cep', 'address_reference', 'agent_name',
  'pix_key_data', 'pix_holder_name', 'pix_bank', 'payment_link', 'pickup_address', 'promotions_combo', 'facebook_page_id'];

// Unidade no frete calculado: estas colunas vão juntas pela RPC salvar_frete_estruturado (o delivery_pricing
// só muda pelo servidor; o trigger descarta, calado, o que chega pela via comum).
const COLUNAS_FRETE = ['delivery_pricing', 'delivery_schedule', 'delivery_fee_rules', 'charges_delivery_fee',
  'max_delivery_radius_km', 'opening_hours', 'working_days'];

function avisarErros(erros) {
  const mais = erros.length > 1 ? ` (e mais ${erros.length - 1})` : '';
  toast.error(`${erros[0]}${mais}`, { id: 'mr-erro', duration: 8000 }); // id fixo: tocar de novo troca o aviso, não empilha
}

// Rascunho no navegador: nada de chave Pix, documento nem cobrança.
const FORA_DO_NAVEGADOR = ['pix_key', 'pix_key_data', 'cpf_cnpj', 'asaas_customer_id', 'asaas_subscription_id'];

// No computador os assuntos curtos já abrem (sobra tela); no celular tudo começa fechado, com o valor atual à vista.
const ABERTOS_NO_PC = new Set(['endereco', 'nome', 'avisos', 'atendente', 'cardapio', 'numeros', 'promocao', 'pagina']);
// Unidade em montagem: tudo aberto, menos o que é opcional.
const OPCIONAIS = new Set(['teste', 'horario-especial', 'taxas', 'numeros', 'promocao', 'pagina']);

const ULTIMA_ETAPA = 5;
const TELA = "mx-auto max-w-6xl space-y-3 px-4 pt-4 sm:px-6 md:space-y-4 md:pt-6 lg:px-8";

// Quem rola é o body: window.scrollTo não mexe nele.
const irAoTopo = () => document.getElementById('mr-topo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** O campo do bloco marcado em vermelho; sem nenhum, o primeiro obrigatório vazio. */
function campoParaConsertar(idDoBloco) {
  const bloco = document.getElementById(`mr-${idDoBloco}`);
  return bloco?.querySelector('[aria-invalid="true"]')
    || [...(bloco?.querySelectorAll('[data-obrigatorio] :is(input, select, textarea)') || [])].find((e) => !e.value.trim());
}

function Carregando() {
  return (
    <div className={`${TELA} pb-6`} aria-busy="true">
      <div className="space-y-2 pb-1">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
      {[1, 2, 3].map((n) => <Skeleton key={n} className="h-[4.5rem] w-full rounded-2xl" />)}
    </div>
  );
}

// Unidade sem linha em franchise_configurations (nasce sozinha no cadastro fiscal; aqui é a saída de emergência).
function SemConfiguracao({ unidades, criando, onCriar, equipe = false }) {
  const [escolhida, setEscolhida] = useState(unidades.length === 1 ? unidades[0].evolution_instance_id : '');
  return (
    <div className={`${TELA} pb-6`}>
      <PageHeader titulo={equipe ? "Robô da unidade" : "Meu robô"} subtitulo={equipe ? undefined : "Como a sua unidade entrega, cobra e atende."} />
      <div className="rounded-2xl border border-surface-line bg-white px-4 pb-6 sm:px-5">
        <EmptyState icone="smart_toy" titulo="O robô desta unidade ainda não foi configurado" texto={unidades.length ? "São cinco passos: unidade, entrega, pagamento, vendedor e as respostas." : "Fale com a Maxi para liberar o cadastro."} className="!pb-5" />
        {unidades.length > 0 && (
          <div className="mx-auto max-w-xs space-y-3">
            {unidades.length > 1 && (
              <Select value={escolhida || undefined} onValueChange={setEscolhida}>
                <SelectTrigger aria-label="Unidade" className={`border-surface-line bg-white ${CONTROLE_CABECALHO}`}><SelectValue placeholder="Escolha a unidade" /></SelectTrigger>
                <SelectContent>
                  {[...unidades].sort((a, b) => nomeDaUnidade(a).localeCompare(nomeDaUnidade(b), 'pt-BR')).map((f) => (
                    <SelectItem key={f.id} value={f.evolution_instance_id}>{nomeDaUnidade(f)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <button type="button" disabled={criando || !escolhida} onClick={() => onCriar(escolhida)} className={`${BTN_PRIMARIO} min-h-11 w-full`}>
              {criando ? "Preparando…" : "Começar a configurar"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// O que vai ao banco a partir do formulário. Roda 2x: no que a tela abriu (baseline) e no que ela
// vai salvar. A diferença entre as duas é exatamente o que a pessoa mudou.
function buildDbPayload(form) {
  // Strip UI-only / read-only fields before sending to DB
  // _frete_modelo = o que o cartão "Entrega" está editando (só da tela; vira os campos de frete abaixo)
  const { id, created_at, updated_at, franchise, whatsapp_status, whatsapp_qr, _frete_modelo, ...dbFields } = form;

  // Monta o unit_address pelo helper compartilhado (mesmo formato do fluxo fiscal).
  // O campo "Rua e número" do wizard já traz o número embutido -> number vazio aqui.
  const assembledAddress = assembleUnitAddress({
    street: dbFields.street_address,
    neighborhood: dbFields.neighborhood,
    city: dbFields.city,
    cep: dbFields.cep,
  });

  const finalData = {
    ...dbFields,
    unit_address: assembledAddress,
    accepted_payment_methods: typeof dbFields.accepted_payment_methods === 'string' ?
      dbFields.accepted_payment_methods :
      Array.isArray(dbFields.accepted_payment_methods) ?
        dbFields.accepted_payment_methods.join(', ') : '',
    address_reference: dbFields.address_reference || '',
    personal_phone_for_summary: dbFields.personal_phone_for_summary
      ? dbFields.personal_phone_for_summary.replace(/\D/g, '')
      : '',
    personal_phone_extra: dbFields.personal_phone_extra
      ? dbFields.personal_phone_extra.replace(/\D/g, '')
      : ''
  };

  // Texto que vai ao cliente sem espaço sobrando (um "Itaú " cortado ia literal na mensagem)
  for (const campo of CAMPOS_DE_TEXTO) {
    if (typeof finalData[campo] === 'string') finalData[campo] = finalData[campo].trim();
  }
  // Link sem protocolo vira https:// (o robô manda o link como está)
  if (finalData.payment_link && !/^https?:\/\//i.test(finalData.payment_link)) finalData.payment_link = `https://${finalData.payment_link}`;
  // Sem retirada, sem loja nem horário próprio de retirada (loja exige retirada ligada)
  if (finalData.has_pickup === false) {
    finalData.pickup_is_store = false;
    finalData.has_custom_pickup_hours = false;
    finalData.pickup_schedule = [];
  }
  // "Vir comprar sem pedir antes" só existe em loja
  if (!finalData.pickup_is_store) finalData.pickup_walk_in = false;
  // Instagram: só o usuário (sem @ nem URL); o robô monta o link instagram.com/<usuário> na confirmação
  finalData.social_media_links = { ...(dbFields.social_media_links || {}), instagram: normalizarInstagram(dbFields.social_media_links?.instagram) };
  // Horário especial: vencido (até < hoje) sai ao salvar; "vale" vira ambos quando só há uma modalidade
  finalData.vale_bandeiras = normalizarBandeiras(dbFields.vale_bandeiras);
  finalData.horario_especial = normalizarHorarioEspecial(dbFields.horario_especial, hojeBRT(), { hasDelivery: finalData.has_delivery !== false, hasPickup: !!finalData.has_pickup });
  // Frete calculado: tira linha em branco e normaliza números (idempotente com o que veio do banco)
  if (finalData.delivery_pricing && typeof finalData.delivery_pricing === 'object') {
    finalData.delivery_pricing = limparPricing(finalData.delivery_pricing);
  }
  return finalData;
}

function FranchiseSettingsContent() {
  const { selectedFranchise, setSelectedFranchise, user } = useAuth();
  // Deep-link do admin/gerente: /FranchiseSettings?franchise=<evolution_instance_id>
  // (Ficha da unidade, "Configurar robô →"). Antes a tela sempre abria a 1ª config
  // da lista, ignorando qual unidade o admin queria ver.
  const [searchParams] = useSearchParams();
  const franchiseParam = searchParams.get('franchise');
  // Junção com o Cardápio digital (10/11/2026): ?etapa=N&bloco=<bloco>&de=cardapio abre a aba, abre e mostra o bloco
  // (id "mr-<bloco>") e deixa o caminho de volta ao cardápio.
  const deCardapio = searchParams.get('de') === 'cardapio';
  const blocoParam = searchParams.get('bloco');
  const blocoFeitoRef = useRef(false);
  // A promoção mora no Cardápio digital; com a chave do cardápio desligada na unidade (emergência), o texto volta a ser editável aqui.
  // Enquanto a chave carrega, vale "ligada" (só leitura): nunca abre um editor que vai sumir.
  const chaveCardapio = useFeatureFlagState(FEATURE_KEYS.CARDAPIO_DIGITAL);
  const promocaoNoCardapio = !chaveCardapio.resolved || chaveCardapio.value;
  const [configurations, setConfigurations] = useState([]);
  const [franchises, setFranchises] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editingConfig, setEditingConfig] = useState(null);
  // Promoção estruturada do Cardápio digital ativa: o texto de promoções vira só leitura (o banco gera).
  const promocaoDoCardapio = Array.isArray(editingConfig?.promocao_regras) && editingConfig.promocao_regras.length > 0;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState(initialFormData);
  const [displayConfigurations, setDisplayConfigurations] = useState([]);
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedConfigId, setSelectedConfigId] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  // O que a tela abriu (ou como ficou no último salvar): é contra isso que o salvar calcula o que
  // mudou e confere se alguém mexeu nas mesmas colunas no banco. Ver src/lib/configSave.js.
  const avisouSemConfigRef = useRef(false); // ?franchise= sem config: avisa 1x só (achado ALTO, 26/09)
  const loadedRowRef = useRef(null);    // linha do banco
  const baselineRef = useRef(null);     // o mesmo, no formato que vai ao banco
  const baselineFormRef = useRef(null); // o mesmo, no formato do formulário (base do rascunho)
  const [marco, setMarco] = useState(0); // sobe a cada troca dessas bases: refaz o "o que mudou"
  // Campos que bateram de frente com outra pessoa: ficam fora do rascunho até recarregar. Sem isso o rascunho,
  // reescrito a cada tecla, traria o valor velho de volta e o próximo salvar gravaria por cima da correção.
  const foraDoRascunhoRef = useRef(new Set());
  const [cepStatus, setCepStatus] = useState('');
  const [pickupAddrMode, setPickupAddrMode] = useState('same');
  useEffect(() => {
    setPickupAddrMode(formData.pickup_address ? 'other' : 'same');
  }, [editingConfig?.id, formData.pickup_is_store]); // eslint-disable-line react-hooks/exhaustive-deps
  const cadastroAddress = [formData.street_address, formData.neighborhood, formData.city].filter(Boolean).join(', ');

  // Blocos: o que a pessoa abriu ou fechou à mão (por id) por cima do estado inicial de cada um.
  const [abertos, setAbertos] = useState({});
  const [emMontagem, setEmMontagem] = useState(false); // robô nunca configurado: guia em 5 passos
  const [tentou, setTentou] = useState(0); // na montagem, até que passo já tocou em Continuar com algo faltando (só daí o vermelho aparece)
  const [remonta, setRemonta] = useState(0); // descartar: refaz os editores que guardam estado próprio
  const [telaLarga] = useState(() => window.matchMedia?.('(min-width: 1280px)').matches ?? false);
  const [conferidoEm, setConferidoEm] = useState(null); // hora da última conferência do WhatsApp

  const updateConfigurationStatus = useCallback((configId, updates) => {
    setConfigurations((prev) => prev.map((config) =>
      config.id === configId ? { ...config, ...updates } : config
    ));
    if ('whatsapp_status' in updates) setConferidoEm(new Date());
  }, []);
  // A linha que volta do salvar traz o whatsapp_status gravado (nunca "connected"): sem tirar, salvar qualquer campo
  // fazia a tela dizer "Não conectado" com o robô no ar.
  const refletirSalvo = useCallback((configId, linha) => {
    const { whatsapp_status: _status, whatsapp_qr_code: _qr, ...resto } = linha || {};
    updateConfigurationStatus(configId, resto);
  }, [updateConfigurationStatus]);

  const {
    isConnectingWhatsApp, showWhatsAppModal, isCheckingStatus,
    checkingStatusFor, modalData,
    handleConnectWhatsApp, handleCheckWhatsAppStatus,
    handleCloseModalAndCheckStatus, handleCheckStatusFromBadge,
  } = useWhatsAppConnection({ currentUser, updateConfigurationStatus });

  const isAdminUser = currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const availableFranchisesForUser = useMemo(() => {
    if (!currentUser) return [];
    return isAdminUser
      ? franchises
      : franchises.filter((f) =>
          currentUser.managed_franchise_ids?.includes(f.id) ||
          currentUser.managed_franchise_ids?.includes(f.evolution_instance_id)
        );
  }, [currentUser, franchises, isAdminUser]);

  // Unidade ativa = a do seletor do topo (franqueado). O wizard TEM que seguir ela:
  // salvar/conectar WhatsApp na config errada mexeria no bot da outra unidade.
  const activeFranchise = useMemo(
    () => resolveActiveFranchise(franchises, currentUser, selectedFranchise),
    [franchises, currentUser, selectedFranchise]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const results = await Promise.allSettled([
        FranchiseConfiguration.list(),
        listarFranquias(),
        User.me()
      ]);

      const configsData = results[0].status === "fulfilled" ? results[0].value : [];
      const franchisesData = results[1].status === "fulfilled" ? results[1].value : [];
      const currentUserData = results[2].status === "fulfilled" ? results[2].value : null;

      const failedQueries = results
        .map((r, i) => r.status === "rejected" ? ["configs","franchises","user"][i] : null)
        .filter(Boolean);
      if (failedQueries.length > 0) {
        console.warn("Queries parcialmente falharam:", failedQueries);
        toast.error(`Alguns dados não carregaram: ${failedQueries.join(", ")}`);
      }

      setConfigurations(configsData);
      setFranchises(franchisesData);
      if (currentUserData) setCurrentUser(currentUserData);
    } catch (error) {
      console.error("Erro ao carregar dados:", error);
      toast.error("Erro ao carregar configurações. Por favor, recarregue a página.");
    }
    setIsLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!isLoading && currentUser && franchises.length > 0 && configurations.length > 0) {
      const availableFranchises = availableFranchisesForUser;

      const availableFranchiseIds = availableFranchises.map(f => f.evolution_instance_id);
      const filteredConfigs = configurations.filter(config =>
        availableFranchiseIds.includes(config.franchise_evolution_instance_id)
      );

      const configsToDisplay = filteredConfigs.map(config => {
        const franchise = availableFranchises.find(f => f.evolution_instance_id === config.franchise_evolution_instance_id);
        return { ...config, franchise };
      });

      setDisplayConfigurations(configsToDisplay);

      if (!selectedConfigId && configsToDisplay.length > 0) {
        // Abre a config da unidade ATIVA. Antes abria configsToDisplay[0] (ordem do
        // banco) — com 2 unidades o wizard mostrava a errada com o seletor do topo
        // dizendo outra coisa (bug Araras × Limeira, 05/08/2026).
        const targetByParam = franchiseParam && isAdminUser
          ? configsToDisplay.find((c) => c.franchise_evolution_instance_id === franchiseParam)
          : null;
        const targetByActive = activeFranchise
          ? configsToDisplay.find(
              (c) => c.franchise_evolution_instance_id === activeFranchise.evolution_instance_id
            )
          : null;
        const target = targetByParam || targetByActive;
        // Admin chegou com ?franchise=<evo> mas essa unidade não tem config nesta
        // lista (unidade nova, antes do seed de franchise_configurations): NÃO abrir
        // configsToDisplay[0] no lugar dela — antes abria o robô de OUTRA unidade em
        // silêncio (achado ALTO, 26/09; hoje 0/68 unidades sem config, mas a unidade
        // seguinte pode nascer nesse intervalo).
        const paramSemMatch = !!franchiseParam && isAdminUser && !targetByParam;
        // Admin (seletor próprio, não é dono de unidade) e quem só tem UMA unidade
        // seguem abrindo a primeira — mas só quando não veio um ?franchise= que não
        // bateu com nada. Franqueado com 2+ unidades: nada abre sem seleção — o
        // render pede a unidade em vez de adivinhar. O teto é availableFranchisesForUser,
        // não configsToDisplay: com 2 unidades e só 1 configurada, "a única config"
        // ainda seria a unidade errada.
        const chosen =
          target || (!paramSemMatch && (isAdminUser || availableFranchisesForUser.length === 1) ? configsToDisplay[0] : null);
        if (chosen) {
          setSelectedConfigId(chosen.id);
          loadConfigIntoForm(chosen);
          // ?etapa=N (Cardápio digital › "Arrumar no Meu robô →"): abre direto na etapa que falta, por cima do rascunho
          const etapa = Number(searchParams.get('etapa'));
          if (Number.isInteger(etapa) && etapa >= 1 && etapa <= 5) setCurrentStep(etapa);
        } else if (paramSemMatch && !avisouSemConfigRef.current) {
          avisouSemConfigRef.current = true;
          toast.error("Esta unidade ainda não tem robô configurado.");
        }
      }
    } else if (!isLoading && currentUser) {
      setDisplayConfigurations([]);
    }
  }, [isLoading, currentUser, franchises, configurations, activeFranchise, availableFranchisesForUser, isAdminUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // Confere o WhatsApp ao abrir a unidade
  useEffect(() => {
    if (currentConfig && currentConfig.franchise_evolution_instance_id && !checkingStatusFor) {
      handleCheckStatusFromBadge(currentConfig);
    }
  }, [selectedConfigId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ?bloco=<bloco> (cartões da Início e do Cardápio digital): depois que a aba abriu, abre o bloco e rola até ele. Uma vez só.
  useEffect(() => {
    if (!blocoParam || blocoFeitoRef.current || isLoading || !editingConfig) return undefined;
    setAbertos((a) => ({ ...a, [blocoParam]: true }));
    const t = setTimeout(() => { if (rolarAte(`mr-${blocoParam}`)) blocoFeitoRef.current = true; }, 400);
    return () => clearTimeout(t);
  }, [blocoParam, currentStep, isLoading, editingConfig]);

  // Campos que esta tela mudou desde que abriu (ou desde o último salvar). Acende o Salvar e diz às regras o que barrar.
  // _frete_modelo é só da tela: o que vale são os campos de frete que ele preenche.
  const alterados = useMemo(
    () => camposMudados(baselineFormRef.current, formData),
    [formData, marco] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const isDirty = !!editingConfig && alterados.some((c) => c !== '_frete_modelo');

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Rascunho no navegador, só da franqueada (a equipe edita direto): guarda o que mudou desde que a tela abriu.
  // Restaurar a tela inteira desfaria correção do suporte.
  const chaveDoRascunho = (evo) => `wizard_draft_${evo || 'new'}`;
  const apagarRascunho = (evo) => { try { localStorage.removeItem(chaveDoRascunho(evo)); } catch { /* ignore */ } };
  const gravarRascunho = (form, etapa = currentStep) => {
    if (currentUser?.role === 'admin') return;
    const evo = editingConfig?.franchise_evolution_instance_id;
    const data = {};
    for (const c of camposMudados(baselineFormRef.current, form)) {
      if (!FORA_DO_NAVEGADOR.includes(c) && !foraDoRascunhoRef.current.has(c)) data[c] = form[c];
    }
    if (Object.keys(data).length === 0) { apagarRascunho(evo); return; }
    try {
      localStorage.setItem(chaveDoRascunho(evo), JSON.stringify({ v: 2, data, step: etapa, savedAt: Date.now() }));
    } catch { /* sem espaço: segue sem rascunho */ }
  };

  const loadConfigIntoForm = (config) => {
    setEditingConfig(config);

    // Semeia bairro/cidade/número do cadastro fiscal (tabela franchises) quando a config
    // ainda não os tem — evita que um "salvar" no wizard apague o endereço já montado.
    // Só dobra o número na rua se ela ainda NÃO terminar em número (não mexe no que o
    // franqueado digitou).
    const fiscal = franchises.find(
      (f) => f.evolution_instance_id === config.franchise_evolution_instance_id
    );
    const streetHasNumber = /\d\s*$/.test((config.street_address || '').trim());
    // Rua vazia fica vazia: só o número do cadastro ("120") parecia endereço preenchido.
    const seededStreet = streetHasNumber || !(config.street_address || '').trim()
      ? (config.street_address || '')
      : foldStreetNumber(config.street_address || '', fiscal?.address_number);
    const seededNeighborhood = config.neighborhood || fiscal?.neighborhood || '';
    const seededCity = config.city || stripCityUf(fiscal?.city) || '';

    const baseData = {
      ...initialFormData,
      ...config,
      accepted_payment_methods: Array.isArray(config.accepted_payment_methods)
        ? config.accepted_payment_methods.join(', ')
        : config.accepted_payment_methods || '',
      address_reference: config.address_reference || '',
      // as outras chaves do jsonb ficam (salvar o Instagram não pode apagá-las)
      social_media_links: { ...(config.social_media_links && typeof config.social_media_links === 'object' ? config.social_media_links : {}), instagram: config.social_media_links?.instagram || '' },
      // dias seguidos de "horário diferente" aparecem como um período (o banco guarda um item por dia)
      horario_especial: agruparHorarioDiferente(Array.isArray(config.horario_especial) ? config.horario_especial : []),
      franchise_name: config.franchise_name || '',
      working_days: config.working_days || '',
      max_delivery_radius_km: config.max_delivery_radius_km ?? null,
      min_order_value: config.min_order_value ?? null,
      delivery_method: config.delivery_method ?? null,
      entrega_periodo_unico: config.entrega_periodo_unico ?? false,
      avg_prep_time_minutes: config.avg_prep_time_minutes ?? null,
      welcome_message: config.welcome_message || '',
      has_delivery: config.has_delivery ?? true,
      has_pickup: config.has_pickup ?? false,
      payment_delivery: config.payment_delivery || [],
      payment_pickup: config.payment_pickup || [],
      vale_bandeiras: normalizarBandeiras(config.vale_bandeiras),
      delivery_fee_rules: config.delivery_fee_rules || [{ max_km: '', fee: '' }],
      delivery_schedule: config.delivery_schedule || [],
      pix_key_type: config.pix_key_type || '',
      // operating_hours: só a reserva do editor de retirada de unidade SEM entrega (23 unidades têm, todas com entrega hoje)
      operating_hours: config.operating_hours || [],
      pix_holder_name: config.pix_holder_name || '',
      pix_bank: config.pix_bank || '',
      city: seededCity,
      neighborhood: seededNeighborhood,
      street_address: seededStreet || config.unit_address || '',
      cep: config.cep || '',
      pickup_schedule: config.pickup_schedule || [],
      has_custom_pickup_hours: config.has_custom_pickup_hours ?? false,
      pickup_requires_scheduling: config.pickup_requires_scheduling ?? true,
      pickup_is_store: config.pickup_is_store ?? false,
      pickup_walk_in: config.pickup_walk_in ?? false,
      pickup_address: config.pickup_address || '',
      accepts_reservation_without_payment: config.accepts_reservation_without_payment ?? false,
      pix_on_delivery: config.pix_on_delivery ?? false,
      pickup_pay_on_pickup: config.pickup_pay_on_pickup ?? false,
      pix_no_cardapio: config.pix_no_cardapio ?? false,
      charges_card_fee_to_customer: config.charges_card_fee_to_customer ?? false,
      catalog_image_url: config.catalog_image_url || '',
      facebook_page_id: config.facebook_page_id || '',
      payment_fees: config.payment_fees || null,
      card_brand_fees: config.card_brand_fees || null,
    };

    loadedRowRef.current = config;
    baselineFormRef.current = baseData;
    baselineRef.current = buildDbPayload(baseData);
    setMarco((m) => m + 1);
    // Endereço incompleto sozinho não conta: unidade rodando não volta ao passo a passo (Itapevi, sem bairro).
    const pronto = etapasVendedor(baseData);
    setEmMontagem(!(pronto.entrega && pronto.pagamento && pronto.vendedor));
    setTentou(0);
    setAbertos({});
    setCepStatus('');
    setConferidoEm(null);
    setLastSavedAt(null);

    // Rascunho só da franqueada (a equipe edita direto, sem rascunho)
    if (currentUser?.role !== 'admin') {
      const draftKey = chaveDoRascunho(config.franchise_evolution_instance_id);
      try {
        const draftRaw = localStorage.getItem(draftKey);
        if (draftRaw) {
          const draft = JSON.parse(draftRaw);
          const maxDraftAge = 24 * 60 * 60 * 1000; // 24h max
          const draftAge = Date.now() - (draft.savedAt || 0);
          // If updated_at missing, treat config as "just now" to avoid stale drafts overriding
          const configUpdatedAt = config.updated_at ? new Date(config.updated_at).getTime() : Date.now();

          // v2 = só o que a pessoa mudou. O formato antigo (tela inteira) traria valores velhos de volta.
          // A promoção mora no Cardápio digital desde 10/11/2026: rascunho velho com o texto dela não volta (gravaria por cima)
          // (com a chave do cardápio desligada na unidade a promoção volta a ser editada aqui: o rascunho dela fica)
          if (draft?.data && promocaoNoCardapio) delete draft.data.promotions_combo;
          const restaurado = { ...baseData, ...(draft?.data || {}) };
          if (draft.v === 2 && draftAge < maxDraftAge && draft.savedAt > configUpdatedAt && camposMudados(baseData, restaurado).length > 0) {
            setFormData(restaurado);
            setCurrentStep(draft.step || 1);
            toast.info("Trouxe de volta o que você tinha mudado e não salvou.");
            return;
          }
          localStorage.removeItem(draftKey);
        }
      } catch { /* corrupted draft — ignore */ }
    }

    setFormData(baseData);
  };

  const [pendingConfigId, setPendingConfigId] = useState(null);

  const handleSelectConfig = (configId) => {
    if (isDirty) {
      setPendingConfigId(configId);
      return;
    }
    applyConfigSelection(configId);
  };

  const applyConfigSelection = (configId) => {
    const config = displayConfigurations.find(c => c.id === configId);
    if (config) {
      setSelectedConfigId(configId);
      setCurrentStep(1);
      loadConfigIntoForm(config);
      // Uma escolha só para o app inteiro: trocar aqui move o seletor do topo junto
      // (e vice-versa, no efeito abaixo). Duas fontes de verdade foi o que confundiu.
      if (!isAdminUser && config.franchise) setSelectedFranchise(config.franchise);
    }
    setPendingConfigId(null);
  };

  // Seletor do topo mudou -> a tela acompanha (com o mesmo aviso de edição não salva).
  useEffect(() => {
    if (isAdminUser || !activeFranchise || displayConfigurations.length === 0) return;
    const target = displayConfigurations.find(
      (c) => c.franchise_evolution_instance_id === activeFranchise.evolution_instance_id
    );
    if (target && target.id !== selectedConfigId) handleSelectConfig(target.id);
  }, [activeFranchise?.evolution_instance_id, displayConfigurations, selectedConfigId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Conflito: tira do rascunho local só o que outra pessoa mudou (e o que é gravado junto). Depois
  // de recarregar, a tela mostra a versão do banco nesses campos e mantém o resto do que foi feito.
  const descartarDoRascunho = (campos) => {
    for (const c of camposDoRascunhoADescartar(campos)) foraDoRascunhoRef.current.add(c);
    gravarRascunho(formData);
  };

  const validacaoTudo = useMemo(
    () => validarTudo(formData, alterados, { novo: !editingConfig || emMontagem }),
    [formData, alterados, editingConfig, emMontagem]
  );
  // Na montagem, nada de vermelho num passo antes de a pessoa tentar passar dele; os avisos ficam para o último passo.
  const itensNaTela = emMontagem ? validacaoTudo.itens.filter((i) => i.barra && i.etapa <= tentou) : validacaoTudo.itens;
  const completedSteps = useMemo(() => {
    const e = etapasVendedor(formData);
    return [e.identidade && 1, e.entrega && 2, e.pagamento && 3, e.vendedor && 4, e.completo && 5].filter(Boolean);
  }, [formData]);

  const goToStep = (step, { topo = true } = {}) => {
    setCurrentStep(step);
    // a aba em que a pessoa parou volta junto com o rascunho
    if (currentUser?.role !== 'admin') {
      const draftKey = chaveDoRascunho(editingConfig?.franchise_evolution_instance_id);
      try {
        const draftRaw = localStorage.getItem(draftKey);
        if (draftRaw) localStorage.setItem(draftKey, JSON.stringify({ ...JSON.parse(draftRaw), step }));
      } catch { /* ignore */ }
    }
    if (topo) irAoTopo();
  };

  /** Leva ao bloco (abre a aba, abre o bloco, rola e destaca). Sem bloco, só troca de aba. */
  const irPara = (etapa, idDoBloco, { aoCampo = false } = {}) => {
    goToStep(etapa, { topo: !idDoBloco });
    if (!idDoBloco) return;
    setAbertos((a) => ({ ...a, [idDoBloco]: true }));
    setTimeout(() => {
      rolarAte(`mr-${idDoBloco}`);
      const campo = aoCampo && campoParaConsertar(idDoBloco);
      if (!campo) return;
      campo.focus({ preventScroll: true });
      const r = campo.getBoundingClientRect();
      if (r.top < 140 || r.bottom > window.innerHeight - 160) campo.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  };

  const abertoDeInicio = (id) => (emMontagem ? !OPCIONAIS.has(id) : telaLarga && ABERTOS_NO_PC.has(id));
  /** Props do <Bloco>: id, o que conferir e se está aberto. */
  const bloco = (id) => ({
    id,
    itens: itensNaTela.filter((i) => i.bloco === id),
    aberto: abertos[id] ?? abertoDeInicio(id),
    onAlternar: () => setAbertos((a) => ({ ...a, [id]: !(a[id] ?? abertoDeInicio(id)) })),
  });

  const avisarEMostrar = ({ erros, itens }) => {
    avisarErros(erros);
    // O erro pode ser de outra aba (o Salvar grava a tela inteira): leva a pessoa até o campo. Sem isso a Imirim
    // ficou presa na etapa 1 com um aviso da etapa 2, que voltava a cada recarga pelo rascunho (16/09/2026).
    const primeiro = itens.find((i) => i.barra);
    if (primeiro) irPara(primeiro.etapa, primeiro.bloco, { aoCampo: true });
  };

  /**
   * Grava só o que esta tela mudou. Devolve true se gravou.
   * calado = sem o aviso de "Salvo!"; ate = na montagem, não cobra os passos que ainda vêm (ligar a retirada no 2 pede pagamento no 3).
   */
  const salvar = async ({ calado = false, ate = ULTIMA_ETAPA } = {}) => {
    if (isSubmitting || !editingConfig) return false; // Prevent double-click
    // Regras da tela (lib/vendedorValidation.js): barram só o que esta tela mexeu; o resto vira aviso.
    const itens = validarTudo(formData, camposMudados(baselineFormRef.current, formData), { novo: false }).itens.filter((i) => i.barra && i.etapa <= ate);
    if (itens.length > 0) { avisarEMostrar({ erros: itens.map((i) => i.msg), itens }); return false; }

    setIsSubmitting(true);
    const slowTimer = setTimeout(() => {
      toast.info("Ainda salvando: a conexão está lenta.");
    }, 8000);
    const finalData = buildDbPayload(formData);
    const conflito = (campos) => {
      descartarDoRascunho(campos);
      toast.error(
        `Nada foi salvo. Enquanto esta tela estava aberta, alguém (outra aba ou o suporte) mudou: ${nomesDosCampos(campos)}. Recarregue para ver a versão atual e refaça só essa parte.`,
        { duration: 15000, action: { label: 'Recarregar', onClick: () => window.location.reload() } }
      );
      return false;
    };

    try {
      // Só as colunas que esta tela mudou, e só se ninguém mudou as mesmas no banco depois que ela abriu.
      const patch = diffPatch(baselineRef.current, finalData);
      const colunas = Object.keys(patch);
      if (colunas.length > 0) {
        // delivery_pricing sempre entra na leitura: se o suporte ligou ou desligou o frete calculado depois que a
        // tela abriu, salvar o frete no formato em que ela abriu gravaria campos que não batem com o robô.
        const lidas = [...new Set([...colunas, 'delivery_pricing'])];
        const [atual] = await FranchiseConfiguration.filter({ id: editingConfig.id }, null, 1, { columns: lidas.join(',') });
        const conflitos = findConflicts(loadedRowRef.current, atual, patch);
        const mexeuNoFrete = colunas.some((k) => COLUNAS_FRETE.includes(k) || k === 'avg_prep_time_minutes');
        if (mexeuNoFrete && !conflitos.includes('delivery_pricing') &&
            !sameValue(loadedRowRef.current?.delivery_pricing ?? null, atual?.delivery_pricing ?? null)) {
          conflitos.push('delivery_pricing');
        }
        if (conflitos.length > 0) return conflito(conflitos);
        // Frete calculado: o frete e os campos que saem dele vão juntos pela RPC, que confere conflito de novo,
        // agora dentro da transação. O resto segue pela via comum; delivery_pricing nunca vai por ela.
        const estruturado = modoDoFrete(loadedRowRef.current) === 'estruturado';
        const patchFrete = estruturado ? Object.fromEntries(Object.entries(patch).filter(([k]) => COLUNAS_FRETE.includes(k))) : {};
        const patchResto = Object.fromEntries(Object.entries(patch).filter(([k]) => k !== 'delivery_pricing' && !(k in patchFrete)));
        let salvo = {};
        if (Object.keys(patchFrete).length > 0) {
          const esperado = Object.fromEntries(Object.keys(patchFrete).map((k) => [k, loadedRowRef.current?.[k] ?? null]));
          try {
            salvo = await salvarFreteEstruturado(editingConfig.id, patchFrete, esperado);
          } catch (err) {
            if (err?.code === '40001' || String(err?.message || '').startsWith('CONFLITO_FRETE')) {
              return conflito(String(err?.message || '').split(':')[1]?.split(',').filter(Boolean) || Object.keys(patchFrete));
            }
            throw err;
          }
          loadedRowRef.current = { ...loadedRowRef.current, ...salvo };
        }
        if (Object.keys(patchResto).length > 0) {
          try {
            const resto = await FranchiseConfiguration.update(editingConfig.id, patchResto);
            salvo = { ...salvo, ...resto };
            loadedRowRef.current = { ...loadedRowRef.current, ...resto };
          } catch (err) {
            if (Object.keys(patchFrete).length === 0) throw err;
            // O frete já está gravado: a tela passa a considerá-lo salvo (senão o próximo salvar acusaria
            // conflito com a própria franqueada) e diz com clareza o que faltou.
            const gravadas = Object.keys(patchFrete);
            baselineRef.current = { ...baselineRef.current, ...Object.fromEntries(gravadas.map((k) => [k, finalData[k]])) };
            baselineFormRef.current = { ...baselineFormRef.current, ...Object.fromEntries(gravadas.map((k) => [k, formData[k]])) };
            setMarco((m) => m + 1);
            refletirSalvo(editingConfig.id, salvo);
            toast.error(`O frete foi salvo, mas o resto não: ${safeErrorMessage(err, 'falha de conexão')}. Tente salvar de novo.`, { duration: 10000 });
            return false;
          }
        }
        refletirSalvo(editingConfig.id, salvo);
        registrarEvento("robo_salvo", { detalhe: colunas.join(","), alvo: `etapa ${currentStep}` });
      }
      baselineRef.current = finalData;
      baselineFormRef.current = formData;
      setMarco((m) => m + 1);
      setLastSavedAt(new Date());
      apagarRascunho(editingConfig.franchise_evolution_instance_id);
      if (!calado) toast.success("Salvo!");
      return true;
    } catch (error) {
      console.error("Erro ao salvar:", error);
      const msg = safeErrorMessage(error, "Não consegui salvar. Tente de novo.");
      toast.error(msg, error?.message?.includes("Tempo limite") ? { duration: 6000 } : undefined);
      return false;
    } finally {
      clearTimeout(slowTimer);
      setIsSubmitting(false);
    }
  };

  // Imagem do cardápio: o robô usa o arquivo assim que ele sobe (caminho fixo), então o campo grava na hora,
  // sem esperar o Salvar e sem levar junto o que ainda não foi salvo.
  const salvarImagem = async (url) => {
    const linha = await FranchiseConfiguration.update(editingConfig.id, { catalog_image_url: url });
    const gravado = { catalog_image_url: linha?.catalog_image_url ?? url, updated_at: linha?.updated_at };
    loadedRowRef.current = { ...loadedRowRef.current, ...gravado };
    baselineRef.current = { ...baselineRef.current, catalog_image_url: url };
    baselineFormRef.current = { ...baselineFormRef.current, catalog_image_url: url };
    setMarco((m) => m + 1);
    refletirSalvo(editingConfig.id, gravado);
    aplicarCampos({ catalog_image_url: url }); // regrava o rascunho com hora nova (mais velho que updated_at ele seria descartado)
  };

  const descartar = () => {
    const antes = { form: formData, modo: pickupAddrMode, linha: loadedRowRef.current };
    const base = baselineFormRef.current;
    setFormData(base);
    setPickupAddrMode(base.pickup_address ? 'other' : 'same');
    setCepStatus('');
    setRemonta((n) => n + 1);
    apagarRascunho(editingConfig?.franchise_evolution_instance_id);
    toast("Mudanças descartadas.", {
      action: {
        label: "Desfazer",
        onClick: () => {
          if (loadedRowRef.current !== antes.linha) return; // trocou de unidade ou salvou outra coisa: não volta por cima
          setFormData(antes.form);
          setPickupAddrMode(antes.modo);
          setRemonta((n) => n + 1);
          gravarRascunho(antes.form);
        },
      },
    });
  };

  // Vários campos numa mudança só (o cartão "Entrega" mexe em 6-8 de uma vez): um render e um rascunho.
  const aplicarCampos = (patch) => {
    setFormData((prev) => {
      const updated = { ...prev, ...patch };
      gravarRascunho(updated);
      return updated;
    });
  };
  const handleInputChange = (field, value) => aplicarCampos({ [field]: value });

  // CEP -> ViaCEP preenche bairro e cidade. A rua só muda se o CEP for de outra rua (preserva o número).
  const handleCepChange = async (valor) => {
    handleInputChange('cep', formatarCep(valor));
    if (normalizarCep(valor).length !== 8) { setCepStatus(''); return; }
    setCepStatus('Buscando o CEP...');
    const linha = loadedRowRef.current;
    const achado = await buscarCep(valor);
    if (loadedRowRef.current !== linha) return; // trocou de unidade enquanto buscava
    if (!achado) { setCepStatus('CEP não encontrado. Confira ou preencha rua, bairro e cidade à mão.'); return; }
    aplicarCampos({
      ...(achado.rua && !ruaJaContem(formData.street_address, achado.rua) ? { street_address: `${achado.rua}, ` } : {}),
      ...(achado.bairro ? { neighborhood: achado.bairro } : {}),
      ...(achado.cidade ? { city: achado.cidade } : {}),
    });
    setCepStatus(achado.rua ? 'Endereço preenchido pelo CEP. Confira o número da casa.' : 'CEP geral da cidade: preencha a rua e o bairro.');
  };

  // Horários de entrega e o que ainda é derivado deles: opening_hours e working_days (robô e checagem do QR)
  // e delivery_fee_rules (venda manual, 1º grupo). "Cobra frete" = algum grupo cobra: antes vinha só do
  // 1º grupo, e um grupo grátis anunciava frete grátis para a semana toda.
  // delivery_start_time e order_cutoff_time saíram do formData (S8.4, 28/09/2026); delivery_method voltou em 03/12/2026
  // ("Quem leva os pedidos?", o robô lê: Suzano entrega por Uber/99 e o robô dizia "terceirizado, não por Uber"):
  // não tinham leitor nenhum e a tela parou de gravar neles em 12/09. operating_hours continua no
  // formData só como reserva do editor de retirada de unidade sem entrega (unidade com dado antigo; code review 10/11/2026).
  const handleScheduleChange = (val) => aplicarCampos({
    delivery_schedule: val,
    ...(val.length > 0 ? {
      charges_delivery_fee: val.some((r) => r.charges_fee !== false),
      delivery_fee_rules: val[0].fee_rules || [{ max_km: '', fee: '' }],
    } : {}),
    opening_hours: val.map((r) => `${r.days.join(',')}: ${r.delivery_start}-${r.delivery_end}`).join(' | '),
    working_days: [...new Set(val.flatMap((r) => r.days))].join(','),
  });

  // Cartão "Entrega" (plano de frete 12/09/2026, Fase 5b). O modelo que a tela edita vira os campos antigos —
  // no modo simples o robô continua lendo o texto das faixas, como antes — e, no frete calculado, também o
  // delivery_pricing. Frete em texto livre ("por modalidade") fica no editor antigo (modeloFrete = null).
  const modoFrete = modoDoFrete(formData);
  const modeloFrete = modoFrete === 'estruturado'
    ? formData.delivery_pricing
    : modoFrete === 'simples'
      ? formData._frete_modelo || (formData.delivery_schedule?.length > 0 ? legadoParaModelo(formData) : modeloInicial(formData.max_delivery_radius_km))
      : null;
  const semHorarioSalvo = modoFrete === 'simples' && !(formData.delivery_schedule?.length > 0);
  const problemasFrete = modeloFrete ? problemasDoModelo(modeloFrete, { estruturado: modoFrete === 'estruturado' }) : [];
  // o raio é regra da validação (vai à mensagem do bloco); aqui só pinta o campo
  if (modeloFrete && !(Number(modeloFrete.raio_km) >= 1 && Number(modeloFrete.raio_km) <= 60)) problemasFrete.push({ chave: 'raio', msg: '' });
  const handleFreteChange = (novo) => {
    const estruturado = modoFrete === 'estruturado';
    aplicarCampos({ [estruturado ? 'delivery_pricing' : '_frete_modelo']: novo, ...modeloParaLegado(novo, { estruturado }) });
  };

  const configuredInstanceIds = configurations.map((c) => c.franchise_evolution_instance_id);
  const franchisesWithoutConfig = availableFranchisesForUser.filter((f) => !configuredInstanceIds.includes(f.evolution_instance_id));

  const currentConfig = displayConfigurations.find(c => c.id === selectedConfigId);
  // Unidade ativa existe mas ainda não tem config: mostra a tela de "criar
  // configuração" (abaixo), nunca a config da outra unidade.
  const activeHasNoConfig = Boolean(
    !isAdminUser &&
    activeFranchise &&
    !displayConfigurations.some(
      (c) => c.franchise_evolution_instance_id === activeFranchise.evolution_instance_id
    )
  );
  const currentFranchise = currentConfig?.franchise;

  // Unidade em montagem: um passo por vez, salvando a cada Continuar.
  const continuar = async () => {
    const doPasso = validarEtapa(currentStep, formData, alterados, { novo: true }); // o que falta também barra
    if (doPasso.erros.length > 0) { setTentou((t) => Math.max(t, currentStep)); avisarEMostrar(doPasso); return; }
    if (isDirty && !(await salvar({ calado: true, ate: currentStep }))) return;
    goToStep(currentStep + 1);
  };
  const concluir = async () => {
    if (validacaoTudo.erros.length > 0) { setTentou(ULTIMA_ETAPA); avisarEMostrar(validacaoTudo); return; }
    if (isDirty && !(await salvar({ calado: true }))) return;
    setEmMontagem(false);
    setAbertos({});
    irAoTopo();
    toast.success(currentConfig?.whatsapp_status === 'connected'
      ? "Pronto! O robô já atende com estes dados."
      : "Cadastro pronto. Agora leia o QR Code para o robô começar a atender.", { duration: 8000 });
  };

  if (!isLoading && (displayConfigurations.length === 0 || activeHasNoConfig)) {
    return (
      <SemConfiguracao equipe={ehEquipe(user?.role)}
        unidades={franchisesWithoutConfig}
        criando={isSubmitting}
        onCriar={async (evo) => {
          setIsSubmitting(true);
          try {
            const newConfig = await FranchiseConfiguration.create({ ...formData, franchise_evolution_instance_id: evo });
            setConfigurations((prev) => [...prev, newConfig]);
          } catch (error) {
            console.error("Erro ao criar configuração:", error);
            toast.error("Não consegui criar a configuração. Tente de novo.");
          }
          setIsSubmitting(false);
        }}
      />
    );
  }

  // Franqueado com 2+ unidades e nenhuma escolhida: perguntar. Abrir "a primeira"
  // aqui faria ele editar o bot da unidade errada achando que era a outra.
  if (!isLoading && !isAdminUser && !currentConfig && !activeFranchise && availableFranchisesForUser.length > 1) {
    return <FranchisePicker franchises={availableFranchisesForUser} title="Configurar o robô de qual unidade?" />;
  }

  // Admin chegou pela Ficha (?franchise=<evo>) numa unidade sem config ainda — não
  // mostrar o formulário de outra unidade no lugar dela (ver o toast acima).
  if (!isLoading && isAdminUser && franchiseParam && !currentConfig
      && !displayConfigurations.some((c) => c.franchise_evolution_instance_id === franchiseParam)) {
    return (
      <div className={`${TELA} pb-6`}>
        <EmptyState
          cartao icone="tune" titulo="Esta unidade ainda não tem robô configurado"
          texto="A configuração nasce sozinha quando o cadastro fiscal da franquia é concluído."
        />
      </div>
    );
  }

  if (isLoading || !currentConfig || !editingConfig) return <Carregando />;

  const aConferir = [...new Set(itensNaTela.map((i) => i.etapa))];
  const comum = { form: formData, mudar: handleInputChange, bloco };
  const mostraVolta = deCardapio && lastSavedAt && !isDirty && !emMontagem;
  const temRodape = emMontagem || isDirty || mostraVolta;
  const nomeAtual = nomeDaUnidade(currentFranchise);
  const nomePendente = nomeDaUnidade(displayConfigurations.find((c) => c.id === pendingConfigId)?.franchise);
  const maisDeUma = availableFranchisesForUser.length > 1;

  return (
    <div id="mr-topo" className={`scroll-mt-20 ${TELA} ${temRodape ? "pb-28" : "pb-6"}`}>
      <PageHeader
        voltar={deCardapio ? { to: "/CardapioDigital", label: "o Cardápio digital" } : undefined}
        titulo={isAdminUser ? `Robô de ${nomeAtual}` : "Meu robô"}
        // Com 2+ unidades, dizer QUAL está aberta: sem isso não dá para ter certeza de onde se mexe.
        subtitulo={isAdminUser ? undefined : maisDeUma ? `Unidade ${nomeAtual}` : "Como a unidade entrega, cobra e atende."}
        acao={isAdminUser && displayConfigurations.length > 1 && (
          <Select value={selectedConfigId || undefined} onValueChange={handleSelectConfig}>
            <SelectTrigger aria-label="Unidade" className={`w-full border-surface-line bg-white sm:w-72 ${CONTROLE_CABECALHO}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {[...displayConfigurations].sort((a, b) => nomeDaUnidade(a.franchise).localeCompare(nomeDaUnidade(b.franchise), 'pt-BR')).map((c) => (
                <SelectItem key={c.id} value={c.id}>{nomeDaUnidade(c.franchise)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />

      {emMontagem && currentConfig.whatsapp_status !== 'connected' ? (
        <div className={LISTA}>
          <AvisoLinha icone="checklist" titulo="Configure em 5 passos" detalhe="Continuar já salva. No fim, você lê o QR Code do WhatsApp e o robô começa a atender." />
        </div>
      ) : (
        <ConexaoWhatsApp
          status={currentConfig.whatsapp_status}
          conferindo={checkingStatusFor === currentConfig.id}
          gerando={isConnectingWhatsApp}
          conferidoEm={conferidoEm}
          onConferir={() => handleCheckStatusFromBadge(currentConfig)}
          onGerar={() => handleConnectWhatsApp(currentConfig)}
        />
      )}

      <Tabs value={String(currentStep)} onValueChange={(v) => goToStep(Number(v), { topo: false })}>
        <AbasMeuRobo aConferir={aConferir} prontas={emMontagem ? completedSteps : null} />
        <TabsContent key={remonta} value={String(currentStep)} className="mt-3 md:mt-4">
          {currentStep === 1 && <AbaUnidade {...comum} cepStatus={cepStatus} onCep={handleCepChange} />}
          {(currentStep === 2 || currentStep === 3) && (
            <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start xl:gap-4">
              {currentStep === 2 ? (
                <AbaEntrega
                  {...comum} aplicar={aplicarCampos}
                  frete={{ modelo: modeloFrete, modo: modoFrete, problemas: emMontagem && tentou < 2 ? [] : problemasFrete, semHorarioSalvo, onChange: handleFreteChange }}
                  onHorarios={handleScheduleChange}
                  enderecoDaUnidade={cadastroAddress}
                  outroEndereco={pickupAddrMode === 'other'}
                  onOutroEndereco={(outro) => setPickupAddrMode(outro ? 'other' : 'same')}
                />
              ) : <AbaPagamento {...comum} aplicar={aplicarCampos} />}
              <div className="hidden xl:sticky xl:top-20 xl:block">
                <PreviaRespostas form={formData} etapa={currentStep} irPara={irPara} />
              </div>
            </div>
          )}
          {currentStep === 4 && (
            <AbaVendedor
              {...comum} franchiseId={editingConfig.franchise_evolution_instance_id} onImagem={salvarImagem}
              promocao={{ noCardapio: promocaoNoCardapio, gerada: promocaoDoCardapio, atual: editingConfig.promotions_combo }}
              freteCalculado={modoFrete === 'estruturado'} ehEquipe={isAdminUser}
            />
          )}
          {currentStep === 5 && <ComoRoboResponde form={formData} validacao={validacaoTudo.itens} irPara={irPara} />}
        </TabsContent>
      </Tabs>

      {showWhatsAppModal && (
        <WhatsAppConnectionModal
          isOpen={showWhatsAppModal}
          onClose={handleCloseModalAndCheckStatus}
          qrCode={modalData.qrCode}
          status={modalData.status}
          onCheckStatus={handleCheckWhatsAppStatus}
          isCheckingStatus={isCheckingStatus}
          onGerar={() => handleConnectWhatsApp(currentConfig)}
          gerando={isConnectingWhatsApp}
        />
      )}

      {emMontagem ? (
        <RodapeFixo rotulo="Passos da configuração">
          {currentStep > 1 && (
            <button type="button" onClick={() => goToStep(currentStep - 1)} className={`${BTN_SECUNDARIO} min-h-11`}>Voltar</button>
          )}
          <p className="min-w-0 flex-1 text-center text-sm text-ink-2 sm:text-left">Passo {currentStep} de {ULTIMA_ETAPA}</p>
          <button type="button" onClick={currentStep < ULTIMA_ETAPA ? continuar : concluir} disabled={isSubmitting} className={`${BTN_PRIMARIO} min-h-11 min-w-32`}>
            {isSubmitting ? "Salvando…" : currentStep < ULTIMA_ETAPA ? "Continuar" : "Concluir"}
          </button>
        </RodapeFixo>
      ) : isDirty ? (
        <RodapeFixo rotulo="Mudanças ainda não salvas">
          <p className="hidden min-w-0 flex-1 text-sm text-ink-2 sm:block">Mudanças ainda não salvas.</p>
          <button type="button" onClick={descartar} disabled={isSubmitting} className={`${BTN_SECUNDARIO} min-h-11`}>Descartar</button>
          <button type="button" onClick={() => salvar()} disabled={isSubmitting} className={`${BTN_PRIMARIO} min-h-11 flex-1 sm:min-w-40 sm:flex-none`}>
            {isSubmitting ? "Salvando…" : "Salvar"}
          </button>
        </RodapeFixo>
      ) : mostraVolta && (
        <RodapeFixo rotulo="Voltar ao Cardápio digital">
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-ok-ink">
            <MaterialIcon icon="check_circle" size={20} aria-hidden="true" /> Salvo
          </p>
          <Link to="/CardapioDigital" data-volta-cardapio className={`${BTN_PRIMARIO} min-h-11`}>Voltar ao Cardápio digital</Link>
        </RodapeFixo>
      )}

      <AlertDialog open={!!pendingConfigId}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Salvar antes de trocar?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Você mudou o robô de ${nomeAtual} e ainda não salvou.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel
              onClick={() => {
                setPendingConfigId(null);
                // Se a troca veio do seletor do topo, devolve o topo para a unidade
                // que continua aberta aqui — senão o topo diz uma e a tela mostra outra.
                if (!isAdminUser && currentFranchise) setSelectedFranchise(currentFranchise);
              }}
              className={`${BTN_SECUNDARIO} mt-0 min-h-11`}
            >
              Ficar aqui
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                apagarRascunho(editingConfig.franchise_evolution_instance_id);
                applyConfigSelection(pendingConfigId);
              }}
              className={`${BTN_SECUNDARIO} min-h-11`}
            >
              Trocar sem salvar
            </AlertDialogAction>
            <AlertDialogAction
              onClick={async () => {
                const destino = pendingConfigId;
                setPendingConfigId(null);
                if (await salvar({ calado: true })) {
                  toast.success(`${nomeAtual} salva. Agora você está em ${nomePendente}.`);
                  applyConfigSelection(destino);
                } else if (!isAdminUser && currentFranchise) setSelectedFranchise(currentFranchise);
              }}
              className={`${BTN_PRIMARIO} min-h-11`}
            >
              Salvar e trocar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function FranchiseSettings() {
  return (
    <ErrorBoundary>
      <FranchiseSettingsContent />
    </ErrorBoundary>
  );
}
