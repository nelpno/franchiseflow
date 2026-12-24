import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FranchiseConfiguration, User, salvarFreteEstruturado } from "@/entities/all";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { PAYMENT_METHODS, PIX_KEY_TYPES, resolveActiveFranchise, nomeDaUnidade } from "@/lib/franchiseUtils";
import { useAuth } from "@/lib/AuthContext";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { assembleUnitAddress, foldStreetNumber, stripCityUf } from "@/lib/addressUtils";
import { diffPatch, findConflicts, nomesDosCampos, camposDoRascunhoADescartar, sameValue } from "@/lib/configSave";
import { validarEtapa, validarTudo } from "@/lib/vendedorValidation";
import { etapasVendedor } from "@/lib/vendedorCompleteness";
import { modoDoFrete, legadoParaModelo, modeloParaLegado, problemasDoModelo, limparPricing, modeloInicial } from "@/lib/freteModelo";
import { buscarCep, formatarCep, normalizarCep, ruaJaContem } from "@/lib/cep";
import { BANDEIRAS_CREDITO } from "@/lib/saleCalc";

import FranchisePicker from "@/components/shared/FranchisePicker";
import WhatsAppConnectionModal from "../components/whatsapp/WhatsAppConnectionModal";
import ErrorBoundary from "../components/ErrorBoundary";
import WizardStepper from "@/components/vendedor/WizardStepper";
import WizardStep from "@/components/vendedor/WizardStep";
import DeliveryScheduleEditor from "@/components/vendedor/DeliveryScheduleEditor";
import PaymentMatrix from "@/components/vendedor/PaymentMatrix";
import ValeBandeiras from "@/components/vendedor/ValeBandeiras";
import { valesMarcados, mexeuEmVale, normalizarBandeiras } from "@/lib/vales";
import ComoRoboResponde from "@/components/vendedor/ComoRoboResponde";
import EntregaCard, { QuemEntrega } from "@/components/vendedor/EntregaCard";
import HorarioEspecialCard from "@/components/vendedor/HorarioEspecialCard";
import { hojeBRT, normalizarHorarioEspecial, agruparHorarioDiferente, normalizarInstagram } from "@/lib/horarioEspecial";
import HelpTip from "@/components/shared/HelpTip";
import OperatingHoursEditor from "@/components/vendedor/OperatingHoursEditor";
import CatalogUpload from "@/components/vendedor/CatalogUpload";
import NumerosBloqueados from "@/components/vendedor/NumerosBloqueados";
import { ToggleCard, RadioCards } from "@/components/vendedor/WizardFields";
import useWhatsAppConnection from "@/hooks/useWhatsAppConnection";
import { listarFranquias } from "@/lib/franchisesCache";
import { useFeatureFlag, useFeatureFlagState } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";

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

const inputClass = "w-full bg-surface-line border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-brand/20 text-base md:text-sm outline-none";
const labelClass = "block text-xs font-semibold text-ink-2 mb-2";

// Na retirada, quando o cliente paga (pickup_pay_on_pickup, 10/11/2026, decisão do Nelson pelo caso do Imirim)
const PICKUP_PAY_WHEN = [
  { value: 'antes', label: 'Antes, para reservar', description: 'No Pix, o cliente paga e manda o comprovante antes; dinheiro e cartão, na hora. É o padrão.' },
  { value: 'na_hora', label: 'Na hora da retirada', description: 'O robô fecha o pedido para o dia escolhido sem pedir comprovante: o cliente paga quando vier buscar, inclusive no Pix.' },
];

const PICKUP_TYPES = [
  { value: 'simple', label: '🏠 Retirada simples', description: 'Cliente combina e busca com você (sem ponto comercial).' },
  { value: 'store', label: '🏪 Loja / ponto físico', description: 'Você tem um ponto comercial. O bot fala "nossa loja" e informa o endereço.' },
];

function FieldHint({ text }) {
  return (
    <p className="text-[11px] text-ink-2/70 mt-1.5 flex items-start gap-1">
      <MaterialIcon icon="info" size={12} className="mt-0.5 shrink-0" />
      <span>{text}</span>
    </p>
  );
}

function RequiredDot() {
  return <span className="text-brand ml-0.5">*</span>;
}

const CAMPOS_DE_TEXTO = ['franchise_name', 'street_address', 'neighborhood', 'city', 'cep', 'address_reference', 'agent_name',
  'pix_key_data', 'pix_holder_name', 'pix_bank', 'payment_link', 'pickup_address', 'promotions_combo', 'facebook_page_id'];

// Entrega e retirada dividem a etapa 2: nenhuma etapa é pulada.
const SEM_ETAPAS_PULADAS = [];

// Unidade no frete calculado: estas colunas vão juntas pela RPC salvar_frete_estruturado (o delivery_pricing
// só muda pelo servidor; o trigger descarta, calado, o que chega pela via comum).
const COLUNAS_FRETE = ['delivery_pricing', 'delivery_schedule', 'delivery_fee_rules', 'charges_delivery_fee',
  'max_delivery_radius_km', 'opening_hours', 'working_days'];

function avisarErros(erros) {
  const mais = erros.length > 1 ? ` (e mais ${erros.length - 1})` : '';
  toast.error(`${erros[0]}${mais}`, { duration: 8000 });
}

// Problema que já estava no cadastro e que esta tela não criou: aparece em amarelo, sem travar.
function AvisosDaEtapa({ avisos }) {
  if (!avisos || avisos.length === 0) return null;
  return (
    <div className="rounded-xl border border-warn/30 bg-warn-soft p-3 space-y-1">
      <p className="text-xs font-bold text-warn-ink flex items-center gap-1.5">
        <MaterialIcon icon="warning" size={14} />
        Vale corrigir
      </p>
      {avisos.map((a) => (
        <p key={a} className="text-xs text-warn-ink">{a}</p>
      ))}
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
  // Título igual ao menu novo (S24.1/7c): com a chave, "Meu robô"; sem ela, como era.
  const uiV2 = useFeatureFlag(FEATURE_KEYS.UI_V2);
  const { selectedFranchise, setSelectedFranchise } = useAuth();
  // Deep-link do admin/gerente: /FranchiseSettings?franchise=<evolution_instance_id>
  // (Ficha da unidade, "Configurar robô →"). Antes o wizard sempre abria a 1ª config
  // da lista, ignorando qual unidade o admin queria ver.
  const [searchParams] = useSearchParams();
  const franchiseParam = searchParams.get('franchise');
  // Junção com o Cardápio digital (10/11/2026): ?etapa=N&bloco=<cartão>&de=cardapio abre a etapa, rola até o cartão
  // (id "mr-<bloco>") e mostra o caminho de volta ao cardápio.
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
  const [isDirty, setIsDirty] = useState(false);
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
  // Campos que bateram de frente com outra pessoa: ficam fora do rascunho até recarregar. Sem isso o rascunho,
  // reescrito a cada tecla, traria o valor velho de volta e o próximo salvar gravaria por cima da correção.
  const foraDoRascunhoRef = useRef(new Set());
  const [cepStatus, setCepStatus] = useState('');
  const [pickupAddrMode, setPickupAddrMode] = useState('same');
  useEffect(() => {
    setPickupAddrMode(formData.pickup_address ? 'other' : 'same');
  }, [editingConfig?.id, formData.pickup_is_store]); // eslint-disable-line react-hooks/exhaustive-deps
  const cadastroAddress = [formData.street_address, formData.neighborhood, formData.city].filter(Boolean).join(', ');

  const updateConfigurationStatus = useCallback((configId, updates) => {
    setConfigurations((prev) => prev.map((config) =>
      config.id === configId ? { ...config, ...updates } : config
    ));
  }, []);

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

  // Auto-check WhatsApp status when config is selected/loaded
  useEffect(() => {
    if (currentConfig && currentConfig.franchise_evolution_instance_id && !checkingStatusFor) {
      handleCheckStatusFromBadge(currentConfig);
    }
  }, [selectedConfigId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ?bloco=<cartão> (atalho do Cardápio digital): depois que a etapa abriu, rola até o cartão e o destaca. Uma vez só.
  useEffect(() => {
    if (!blocoParam || blocoFeitoRef.current || isLoading || !editingConfig) return undefined;
    const t = setTimeout(() => {
      const el = document.getElementById(`mr-${blocoParam}`);
      if (!el) return;
      blocoFeitoRef.current = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('ring-2', 'ring-brand/40', 'rounded-2xl');
      setTimeout(() => el.classList.remove('ring-2', 'ring-brand/40'), 2500);
    }, 400);
    return () => clearTimeout(t);
  }, [blocoParam, currentStep, isLoading, editingConfig]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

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
    const seededStreet = streetHasNumber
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

    // Restore draft from localStorage only for franchisees (admin edits directly, no drafts)
    if (currentUser?.role !== 'admin') {
      const draftKey = `wizard_draft_${config.franchise_evolution_instance_id}`;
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
          if (draft.v === 2 && draftAge < maxDraftAge && draft.savedAt > configUpdatedAt) {
            setFormData({ ...baseData, ...draft.data });
            setCurrentStep(draft.step || 1);
            setIsDirty(true);
            toast.info("Rascunho restaurado. Suas alterações não salvas foram recuperadas.", { duration: 5000 });
            return;
          } else {
            localStorage.removeItem(draftKey);
          }
        }
      } catch { /* corrupted draft — ignore */ }
    }

    setFormData(baseData);
    setIsDirty(false);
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
      loadConfigIntoForm(config);
      setCurrentStep(1);
      // Uma escolha só para o app inteiro: trocar aqui move o seletor do topo junto
      // (e vice-versa, no efeito abaixo). Duas fontes de verdade foi o que confundiu.
      if (!isAdminUser && config.franchise) setSelectedFranchise(config.franchise);
    }
    setPendingConfigId(null);
  };

  // Seletor do topo mudou -> o wizard acompanha (com o mesmo aviso de edição não salva).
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
    const draftKey = `wizard_draft_${editingConfig?.franchise_evolution_instance_id}`;
    try {
      const draftRaw = localStorage.getItem(draftKey);
      if (!draftRaw) return;
      const draft = JSON.parse(draftRaw);
      for (const c of camposDoRascunhoADescartar(campos)) delete draft.data?.[c];
      draft.savedAt = Date.now();
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch { /* ignore */ }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (isSubmitting) return false; // Prevent double-click
    setIsSubmitting(true);

    // Show slow-save warning after 8s
    const slowTimer = setTimeout(() => {
      toast.info("Salvamento em andamento... A conexão está lenta.");
    }, 8000);

    const finalData = buildDbPayload(formData);

    // Regras da tela (lib/vendedorValidation.js): barram só o que esta tela mexeu; o resto vira aviso.
    const { erros, etapaErro } = validarTudo(formData, Object.keys(diffPatch(baselineFormRef.current || {}, formData)), { novo: !editingConfig });
    if (erros.length > 0) {
      clearTimeout(slowTimer);
      setIsSubmitting(false);
      avisarErros(erros);
      // O erro pode ser de outra etapa (o "Próximo" salva a tela inteira): leva a pessoa até ele. Sem isso a Imirim
      // ficou presa na etapa 1 com um aviso da etapa 2, que voltava a cada recarga pelo rascunho (16/09/2026).
      if (etapaErro && etapaErro !== currentStep) goToStep(etapaErro);
      return false;
    }

    try {
      if (editingConfig) {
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
          if (conflitos.length > 0) {
            descartarDoRascunho(conflitos);
            toast.error(
              `Nada foi salvo. Enquanto esta tela estava aberta, alguém (outra aba ou o suporte) mudou: ${nomesDosCampos(conflitos)}. Recarregue para ver a versão atual e refaça só essa parte.`,
              { duration: 15000, action: { label: 'Recarregar', onClick: () => window.location.reload() } }
            );
            return false;
          }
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
                const cols = String(err?.message || '').split(':')[1]?.split(',').filter(Boolean) || Object.keys(patchFrete);
                descartarDoRascunho(cols);
                toast.error(
                  `Nada foi salvo. Enquanto esta tela estava aberta, alguém (outra aba ou o suporte) mudou: ${nomesDosCampos(cols)}. Recarregue para ver a versão atual e refaça só essa parte.`,
                  { duration: 15000, action: { label: 'Recarregar', onClick: () => window.location.reload() } }
                );
                return false;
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
              updateConfigurationStatus(editingConfig.id, salvo);
              toast.error(`O frete foi salvo, mas o resto não: ${safeErrorMessage(err, 'falha de conexão')}. Tente salvar de novo.`, { duration: 10000 });
              return false;
            }
          }
          updateConfigurationStatus(editingConfig.id, salvo);
        }
        baselineRef.current = finalData;
        baselineFormRef.current = formData;
      } else {
        const newConfig = await FranchiseConfiguration.create(finalData);
        setConfigurations((prev) => [...prev, newConfig]);
      }
      setIsDirty(false);
      setLastSavedAt(new Date());
      // Clear draft from localStorage after successful save
      const draftKey = `wizard_draft_${editingConfig?.franchise_evolution_instance_id || formData.franchise_evolution_instance_id}`;
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
      toast.success("Configurações salvas com sucesso!");
      return true;
    } catch (error) {
      console.error("Erro ao salvar:", error);
      const msg = safeErrorMessage(error, "Falha ao salvar configurações.");
      toast.error(msg, error?.message?.includes("Tempo limite") ? { duration: 6000 } : undefined);
      return false;
    } finally {
      clearTimeout(slowTimer);
      setIsSubmitting(false);
    }
  };

  // Botao final do wizard. Com algo por salvar, salva. Sem nada por salvar (o caso
  // normal, porque cada "Proximo" ja salvou), confirma em voz alta em vez de ficar
  // inerte — um clique que nao produz nada e a falha mais cara desta tela.
  const handleFinish = async (e) => {
    e?.preventDefault();
    if (isDirty) {
      const ok = await handleSubmit(e);
      if (!ok) return;
    } else {
      toast.success("Tudo salvo! Seu vendedor está configurado.");
    }
  };

  const handleInputChange = (field, value) => aplicarCampos({ [field]: value });
  // Tabela de pagamento: mexer num vale conta como "revisou os vales" (vale_bandeiras null → [], src/lib/vales.js)
  const mudarPagamento = (field, value) => aplicarCampos(
    mexeuEmVale(formData[field], value) && !Array.isArray(formData.vale_bandeiras) ? { [field]: value, vale_bandeiras: [] } : { [field]: value });

  // Vários campos numa mudança só (o cartão "Entrega" mexe em 6-8 de uma vez): um render e um rascunho.
  const aplicarCampos = (patch) => {
    setFormData((prev) => {
      const updated = { ...prev, ...patch };
      // Auto-save draft to localStorage only for franchisees (admin edits directly)
      if (currentUser?.role !== 'admin') {
        const draftKey = `wizard_draft_${editingConfig?.franchise_evolution_instance_id || 'new'}`;
        try {
          // só o que mudou desde que a tela abriu (restaurar a tela inteira desfaria correção do suporte)
          const draftData = diffPatch(baselineFormRef.current || {}, updated);
          delete draftData.pix_key;
          delete draftData.pix_key_data; // a chave Pix não fica guardada no navegador
          delete draftData.cpf_cnpj;
          delete draftData.asaas_customer_id;
          delete draftData.asaas_subscription_id;
          for (const c of foraDoRascunhoRef.current) delete draftData[c];
          localStorage.setItem(draftKey, JSON.stringify({ v: 2, data: draftData, step: currentStep, savedAt: Date.now() }));
        } catch { /* quota exceeded — ignore */ }
      }
      return updated;
    });
    setIsDirty(true);
  };


  // CEP -> ViaCEP preenche bairro e cidade. A rua só muda se o CEP for de outra rua (preserva o número).
  const handleCepChange = async (valor) => {
    handleInputChange('cep', formatarCep(valor));
    if (normalizarCep(valor).length !== 8) { setCepStatus(''); return; }
    setCepStatus('Buscando o CEP...');
    const achado = await buscarCep(valor);
    if (!achado) { setCepStatus('CEP não encontrado. Confira ou preencha rua, bairro e cidade à mão.'); return; }
    if (achado.rua && !ruaJaContem(formData.street_address, achado.rua)) handleInputChange('street_address', `${achado.rua}, `);
    if (achado.bairro) handleInputChange('neighborhood', achado.bairro);
    if (achado.cidade) handleInputChange('city', achado.cidade);
    setCepStatus(achado.rua ? 'Endereço preenchido pelo CEP. Confira o número da casa.' : 'CEP geral da cidade: preencha a rua e o bairro.');
  };

  // Horários de entrega e o que ainda é derivado deles: opening_hours e working_days (robô e checagem do QR)
  // e delivery_fee_rules (venda manual, 1º grupo). "Cobra frete" = algum grupo cobra: antes vinha só do
  // 1º grupo, e um grupo grátis anunciava frete grátis para a semana toda.
  // delivery_start_time e order_cutoff_time saíram do formData (S8.4, 28/09/2026); delivery_method voltou em 03/12/2026
  // ("Quem leva os pedidos?", o robô lê: Suzano entrega por Uber/99 e o robô dizia "terceirizado, não por Uber"):
  // não tinham leitor nenhum e a tela parou de gravar neles em 12/09. operating_hours continua no
  // formData só como reserva do editor de retirada de unidade sem entrega (unidade com dado antigo; code review 10/11/2026).
  const handleScheduleChange = (val) => {
    handleInputChange('delivery_schedule', val);
    if (val.length > 0) {
      handleInputChange('charges_delivery_fee', val.some((r) => r.charges_fee !== false));
      handleInputChange('delivery_fee_rules', val[0].fee_rules || [{ max_km: '', fee: '' }]);
    }
    handleInputChange('opening_hours', val.map((r) => `${r.days.join(',')}: ${r.delivery_start}-${r.delivery_end}`).join(' | '));
    handleInputChange('working_days', [...new Set(val.flatMap((r) => r.days))].join(','));
  };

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
  const whatsappStatus = currentConfig?.whatsapp_status || 'disconnected';
  const isConnected = whatsappStatus === 'connected';

  const getLastSavedText = () => {
    if (!lastSavedAt) return null;
    const diffMs = Date.now() - lastSavedAt.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Salvo agora.";
    return `Salvo há ${diffMin} min.`;
  };

  // Determine which steps to skip
  const hasDelivery = formData.has_delivery ?? true;
  const hasPickup = formData.has_pickup ?? false;
  const skippedSteps = SEM_ETAPAS_PULADAS;

  // Determine completed steps — mesma regra de src/lib/vendedorCompleteness.js
  // (etapasVendedor), reusada pela trilha "Primeiros passos" (Passo 2, sinal
  // "vendedor"). Mudar a completude do wizard é mudar SÓ lá — ver o comentário no topo
  // daquele arquivo.
  const completedSteps = useMemo(() => {
    const { identidade, entrega, pagamento, vendedor, completo } = etapasVendedor(formData, { skippedSteps });
    const done = [];
    if (identidade) done.push(1);
    if (entrega) done.push(2);
    if (pagamento) done.push(3);
    if (vendedor) done.push(4);
    if (completo) done.push(5);
    return done;
  }, [formData, skippedSteps]);

  // Campos que esta tela mudou desde que abriu (ou desde o último salvar): as regras só barram o que depende deles.
  const alterados = useMemo(
    () => Object.keys(diffPatch(baselineFormRef.current || {}, formData)),
    [formData, lastSavedAt] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const validacaoEtapa = useMemo(
    () => validarEtapa(currentStep, formData, alterados, { novo: !editingConfig }),
    [currentStep, formData, alterados, editingConfig]
  );
  const validacaoTudo = useMemo(
    () => validarTudo(formData, alterados, { novo: !editingConfig }),
    [formData, alterados, editingConfig]
  );

  const goToStep = (step) => {
    if (skippedSteps.includes(step)) return;
    setCurrentStep(step);
    // Persist current step in draft only for franchisees
    if (currentUser?.role !== 'admin') {
      const draftKey = `wizard_draft_${editingConfig?.franchise_evolution_instance_id}`;
      try {
        const draftRaw = localStorage.getItem(draftKey);
        if (draftRaw) {
          const draft = JSON.parse(draftRaw);
          draft.step = step;
          localStorage.setItem(draftKey, JSON.stringify(draft));
        }
      } catch { /* ignore */ }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const nextStep = async () => {
    // Regras da etapa: barram o que esta tela mexeu; problema antigo aparece só como aviso.
    const { erros } = validarEtapa(currentStep, formData, alterados, { novo: !editingConfig });
    if (erros.length > 0) { avisarErros(erros); return; }
    if (isDirty) {
      const ok = await handleSubmit();
      if (!ok) return;
    }
    let next = currentStep + 1;
    while (next <= 5 && skippedSteps.includes(next)) next++;
    if (next <= 5) goToStep(next);
  };

  const prevStep = () => {
    let prev = currentStep - 1;
    while (prev >= 1 && skippedSteps.includes(prev)) prev--;
    if (prev >= 1) goToStep(prev);
  };

  // Formas marcadas em alguma modalidade ligada: Pix, link e taxa só aparecem quando fazem sentido.
  const metodosMarcados = PAYMENT_METHODS.filter((pm) =>
    (hasDelivery && (formData.payment_delivery || []).includes(pm.value)) ||
    (hasPickup && (formData.payment_pickup || []).includes(pm.value)));
  const usaPix = metodosMarcados.some((pm) => pm.value === 'pix');
  // Pix marcado na retirada (a tela exige lista própria da retirada: não herda a da entrega)
  const pixNaRetirada = hasPickup && (formData.payment_pickup || []).includes('pix');
  // paga ao buscar: "Na hora da retirada" ou "Pix na entrega" (que vale também na retirada): o cardápio não mostra código (o banco ignora a opção)
  const usaLink = metodosMarcados.some((pm) => pm.value === 'payment_link');
  const metodosComTaxa = metodosMarcados.filter((pm) => pm.value !== 'cash');
  const vales = valesMarcados(formData, { hasDelivery, hasPickup });

  if (isLoading) {
    return (
      <div className="px-4 md:px-8 pt-12 min-h-[60vh]">
        <div className="max-w-4xl mx-auto space-y-6">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-10 w-full" />
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if ((displayConfigurations.length === 0 || activeHasNoConfig) && !isLoading) {
    return (
      <div className="px-4 md:px-8 pt-12">
        <div className="max-w-4xl mx-auto text-center py-24">
          <MaterialIcon icon="info" filled size={64} className="text-ink-4 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-ink mb-2">Nenhuma configuração encontrada</h3>
          <p className="text-ink-2/60 mb-6">Comece adicionando a primeira configuração de franquia.</p>
          {franchisesWithoutConfig.length > 0 && (
            <div className="max-w-xs mx-auto space-y-3">
              <Select onValueChange={(value) => {
                setFormData(prev => ({ ...prev, franchise_evolution_instance_id: value }));
              }}>
                <SelectTrigger className="bg-surface-line border-none rounded-xl">
                  <SelectValue placeholder="Selecione uma franquia..." />
                </SelectTrigger>
                <SelectContent>
                  {[...franchisesWithoutConfig].sort((a, b) => (a.city || '').localeCompare(b.city || '', 'pt-BR')).map((f) =>
                    <SelectItem key={f.id} value={f.evolution_instance_id}>{f.city}</SelectItem>
                  )}
                </SelectContent>
              </Select>
              <button
                onClick={async () => {
                  if (!formData.franchise_evolution_instance_id) {
                    toast.error("Selecione uma franquia primeiro.");
                    return;
                  }
                  setIsSubmitting(true);
                  try {
                    const newConfig = await FranchiseConfiguration.create(formData);
                    setConfigurations((prev) => [...prev, newConfig]);
                    toast.success("Configuração criada! Preencha os dados.");
                  } catch (error) {
                    toast.error("Falha ao criar configuração.");
                  }
                  setIsSubmitting(false);
                }}
                disabled={isSubmitting}
                className="w-full bg-brand hover:bg-brand-dark text-white rounded-xl font-bold py-3 px-6 text-sm disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting && <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />}
                Criar Configuração
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Franqueado com 2+ unidades e nenhuma escolhida: perguntar. Abrir "a primeira"
  // aqui faria ele editar o bot da unidade errada achando que era a outra.
  if (!isAdminUser && !currentConfig && availableFranchisesForUser.length > 1) {
    return (
      <FranchisePicker
        franchises={availableFranchisesForUser}
        title="Configurar o vendedor de qual unidade?"
      />
    );
  }

  // Admin chegou pela Ficha (?franchise=<evo>) numa unidade sem config ainda — não
  // mostrar o formulário de outra unidade no lugar dela (ver o toast acima).
  if (isAdminUser && franchiseParam && !currentConfig && displayConfigurations.length > 0
      && !displayConfigurations.some((c) => c.franchise_evolution_instance_id === franchiseParam)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 text-center space-y-2">
        <MaterialIcon icon="tune" size={32} className="text-ink-3 mx-auto" aria-hidden="true" />
        <p className="text-base font-semibold text-ink">Esta unidade ainda não tem robô configurado.</p>
        <p className="text-sm text-ink-2">Assim que o cadastro fiscal da franquia for concluído, a configuração é criada automaticamente.</p>
      </div>
    );
  }

  return (
    <div className="pb-32">
      {/* Contêiner externo igual ao de Marketing/Meus Clientes (mesma margem/padding nas
          telas do franqueado, S19.1); o formulário em si fica mais estreito por dentro
          (max-w-3xl, SEM mx-auto) para a borda esquerda alinhar com as outras telas em
          vez de ficar centralizado sozinho dentro da área larga. */}
      <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <div className="max-w-3xl space-y-6">

        {/* Junção 10/11/2026: veio de um atalho do Cardápio digital (?de=cardapio): caminho de volta */}
        {deCardapio && (
          <Link to="/CardapioDigital" className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-dark hover:underline">
            <MaterialIcon icon="arrow_back" size={16} /> Voltar ao Cardápio digital
          </Link>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ink">{uiV2 ? "Meu robô" : "Meu Vendedor"}</h2>
            <p className="text-sm text-ink-2/70 mt-0.5">
              {/* Com 2+ unidades, dizer QUAL está aberta — o wizard mostra o nome
                  da unidade nos campos, e sem isso não dá pra ter certeza. */}
              {availableFranchisesForUser.length > 1 && currentFranchise
                ? `Unidade ${nomeDaUnidade(currentFranchise)}`
                : "Configure o assistente de vendas da sua unidade"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {displayConfigurations.length > 1 && (
              <Select value={selectedConfigId} onValueChange={handleSelectConfig}>
                <SelectTrigger className="bg-surface-line border-none rounded-xl text-sm w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...displayConfigurations].sort((a, b) => (a.franchise_name || a.franchise?.city || '').localeCompare(b.franchise_name || b.franchise?.city || '', 'pt-BR')).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.franchise_name || c.franchise?.city || 'Franquia'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <button
              onClick={() => currentConfig && handleCheckStatusFromBadge(currentConfig)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full border transition-colors ${
                isConnected
                  ? 'bg-ok-soft border-ok/30'
                  : 'bg-surface-line/50 border-surface-line/30'
              }`}
              title="Clique para verificar o status atual"
            >
              {checkingStatusFor === currentConfig?.id ? (
                <MaterialIcon icon="progress_activity" size={8} className="animate-spin text-ink-2" />
              ) : (
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-ok animate-pulse' : 'bg-ink-3'}`} />
              )}
              <span className={`text-xs font-semibold ${isConnected ? 'text-ok-ink' : 'text-ink-2'}`}>
                {checkingStatusFor === currentConfig?.id ? 'Verificando...' : isConnected ? 'Conectado' : 'Não conectado'}
              </span>
            </button>
          </div>
        </div>

        {/* WhatsApp Connection Card */}
        <section className={`rounded-2xl shadow-sm border p-5 flex flex-col sm:flex-row items-center justify-between gap-4 ${
          isConnected ? 'bg-ok-soft border-ok/30' : 'bg-white border-surface-line/5'
        }`}>
          <div className="flex items-center gap-5">
            <div className="relative">
              <div className={`w-16 h-16 rounded-xl flex items-center justify-center overflow-hidden ${
                isConnected ? 'bg-ok-soft' : 'bg-surface-line/50'
              }`}>
                {isConnected ? (
                  <MaterialIcon icon="check_circle" filled size={32} className="text-ok" />
                ) : (
                  <MaterialIcon icon="qr_code_2" size={36} className="text-ink-4/60" />
                )}
              </div>
            </div>
            <div>
              <h3 className="text-base font-bold text-ink">
                {isConnected ? 'WhatsApp ativo' : 'Conectar WhatsApp'}
              </h3>
              <p className="text-xs text-ink-2 mt-0.5">
                {isConnected
                  ? 'Seu vendedor está recebendo mensagens'
                  : 'Escaneie o QR Code para ativar seu vendedor'}
              </p>
            </div>
          </div>
          <button
            onClick={() => currentConfig && handleConnectWhatsApp(currentConfig)}
            disabled={isConnectingWhatsApp}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap ${
              isConnected
                ? 'border border-ink-3/30 text-ink-2 hover:bg-surface-line/50'
                : 'bg-brand text-white hover:bg-brand-dark'
            }`}
          >
            {isConnectingWhatsApp ? (
              <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
            ) : (
              <MaterialIcon icon={isConnected ? 'refresh' : 'qr_code_2'} size={16} />
            )}
            {isConnectingWhatsApp ? 'Gerando QR Code...' : isConnected ? 'Reconectar' : 'Gerar QR Code'}
          </button>
        </section>

        {/* Wizard Stepper */}
        <div className="bg-white rounded-2xl shadow-sm border border-surface-line/5 p-4 md:p-6">
          <WizardStepper
            currentStep={currentStep}
            completedSteps={completedSteps}
            skippedSteps={skippedSteps}
            onStepClick={goToStep}
          />
        </div>

        {/* Step Content */}
        <form onSubmit={(e) => e.preventDefault()} className="space-y-6">

          {/* Etapa 1: Sua unidade — o CEP preenche rua, bairro e cidade */}
          {currentStep === 1 && (
            <WizardStep icon="storefront" title="Sua unidade" subtitle="Onde fica e como falar com você. O robô usa o endereço para calcular a distância até o cliente.">
              <AvisosDaEtapa avisos={validacaoEtapa.avisos} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={labelClass}>CEP</label>
                  <input className={`${inputClass} font-mono`} type="text" inputMode="numeric" value={formData.cep || ''}
                    onChange={(e) => handleCepChange(e.target.value)}
                    placeholder="00000-000" />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Rua e número<RequiredDot /></label>
                  <input className={inputClass} type="text" value={formData.street_address || ''}
                    onChange={(e) => handleInputChange('street_address', e.target.value)}
                    placeholder="Ex: Rua das Flores, 123" />
                </div>
              </div>
              <FieldHint text={cepStatus || 'Digite o CEP: rua, bairro e cidade vêm sozinhos. Depois confira o número.'} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Bairro<RequiredDot /></label>
                  <input className={inputClass} type="text" value={formData.neighborhood || ''}
                    onChange={(e) => handleInputChange('neighborhood', e.target.value)}
                    placeholder="Ex: Centro" />
                </div>
                <div>
                  <label className={labelClass}>Cidade<RequiredDot /></label>
                  <input className={inputClass} type="text" value={formData.city || ''}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                    placeholder="Ex: São João da Boa Vista" />
                </div>
              </div>
              <div>
                <label className={labelClass}>Como os clientes conhecem sua unidade?<RequiredDot /></label>
                <input className={inputClass} type="text" value={formData.franchise_name || ''}
                  onChange={(e) => handleInputChange('franchise_name', e.target.value)}
                  placeholder="Ex: Maxi Massas - Itaim Bibi" />
                <FieldHint text="Esse nome aparece nas mensagens do robô para o cliente." />
              </div>
              <div>
                <label className={labelClass}>Ponto de referência para clientes</label>
                <textarea className={`${inputClass} resize-none`} rows={2} maxLength={400} value={formData.address_reference || ''}
                  onChange={(e) => handleInputChange('address_reference', e.target.value)}
                  placeholder="Ex: Próximo à praça, casa com portão azul..." />
                <FieldHint text={`SÓ ponto de referência (Ex: "casa azul ao lado do mercado"). NÃO coloque horários, endereço completo nem promoções. (${(formData.address_reference || '').length}/400)`} />
              </div>
              <div>
                <label className={`${labelClass} flex items-center gap-1`}>Instagram da loja <HelpTip tip="instagramLoja" /></label>
                <div className="flex items-center gap-1 bg-surface-line rounded-xl px-4 focus-within:ring-2 focus-within:ring-brand/20">
                  <span className="text-sm text-ink-2/60 shrink-0">instagram.com/</span>
                  <input className="w-full min-w-0 bg-transparent border-none py-3 text-base md:text-sm outline-none" type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    maxLength={80} value={formData.social_media_links?.instagram || ''}
                    onChange={(e) => handleInputChange('social_media_links', { ...(formData.social_media_links || {}), instagram: e.target.value })}
                    placeholder="maximassas.suacidade" />
                </div>
              </div>
              <div>
                <label className={labelClass}>Seu WhatsApp (recebe cada pedido fechado e os avisos do robô)<RequiredDot /></label>
                <input className={inputClass} type="tel" inputMode="numeric"
                  value={formData.personal_phone_for_summary?.replace(/\D/g, '').replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3').replace(/^(\d{2})(\d{1,5})$/, '($1) $2').replace(/^(\d{1,2})$/, '($1') || ''}
                  onChange={(e) => handleInputChange('personal_phone_for_summary', e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="(11) 98765-4321" />
                <FieldHint text="Não é o número que atende os clientes (esse fica no card do WhatsApp, no topo). É para onde o robô manda os pedidos fechados e pede ajuda. DDD + número." />
              </div>
              <div>
                <label className={labelClass}>2º WhatsApp para os avisos (opcional)</label>
                <input className={inputClass} type="tel" inputMode="numeric"
                  value={formData.personal_phone_extra?.replace(/\D/g, '').replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3').replace(/^(\d{2})(\d{1,5})$/, '($1) $2').replace(/^(\d{1,2})$/, '($1') || ''}
                  onChange={(e) => handleInputChange('personal_phone_extra', e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="(11) 98765-4321" />
                <FieldHint text="Se outra pessoa da unidade também precisa receber os pedidos fechados e os avisos do robô, coloque o número dela aqui. Deixe vazio se for só você." />
              </div>
            </WizardStep>
          )}

          {/* Etapa 2: Entrega e retirada — como o cliente recebe */}
          {currentStep === 2 && (
            <WizardStep icon="local_shipping" title="Entrega e retirada" subtitle="Como o cliente recebe o pedido. O robô só oferece o que estiver ligado aqui.">
              <AvisosDaEtapa avisos={validacaoEtapa.avisos} />
              <ToggleCard
                icon="delivery_dining"
                label="Sua unidade faz ENTREGA?"
                description="O cliente recebe o pedido em casa"
                checked={hasDelivery}
                onChange={(val) => handleInputChange('has_delivery', val)}
              />
              {hasDelivery && modeloFrete && (
                <div id="mr-entrega" className="scroll-mt-24 sm:rounded-2xl sm:border sm:border-surface-line/20 sm:p-4">
                  <EntregaCard
                    modelo={modeloFrete}
                    onChange={handleFreteChange}
                    estruturado={modoFrete === 'estruturado'}
                    minOrder={formData.min_order_value}
                    onMinOrderChange={(v) => handleInputChange('min_order_value', v)}
                    quemEntrega={formData.delivery_method}
                    onQuemEntregaChange={(v) => handleInputChange('delivery_method', v)}
                    periodoUnico={formData.entrega_periodo_unico}
                    onPeriodoUnicoChange={(v) => handleInputChange('entrega_periodo_unico', v)}
                    problemas={problemasFrete}
                    semHorarioSalvo={semHorarioSalvo}
                    onUsarSugestao={() => handleFreteChange(modeloFrete)}
                  />
                </div>
              )}
              {hasDelivery && !modeloFrete && (
                <div id="mr-entrega" className="scroll-mt-24 space-y-4 sm:rounded-2xl sm:border sm:border-surface-line/20 sm:p-4">
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-warn-soft border border-warn/30">
                    <MaterialIcon icon="info" size={16} className="text-warn-ink mt-0.5 shrink-0" />
                    <p className="text-xs text-warn-ink">
                      Seu frete está em texto livre ("por modalidade"). O cartão novo, com tipos de entrega e bairros com preço próprio, entra quando o suporte passar o seu frete para o formato novo com você.
                    </p>
                  </div>
                  <QuemEntrega value={formData.delivery_method} onChange={(v) => handleInputChange('delivery_method', v)} />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className={labelClass}>Raio máximo (km)<RequiredDot /></label>
                      <input className={`${inputClass} font-mono`} type="number" inputMode="decimal" min="1" max="60"
                        value={formData.max_delivery_radius_km ?? ''}
                        onChange={(e) => handleInputChange('max_delivery_radius_km', e.target.value ? Number(e.target.value) : null)}
                        placeholder="7" />
                    </div>
                    <div>
                      <label className={labelClass}>Pedido mínimo (entrega e retirada)</label>
                      <input className={`${inputClass} font-mono`} type="number" inputMode="decimal" min="0"
                        value={formData.min_order_value ?? ''}
                        onChange={(e) => handleInputChange('min_order_value', e.target.value ? Number(e.target.value) : null)}
                        placeholder="Sem mínimo" />
                    </div>
                    <div>
                      <label className={labelClass}>Prazo de entrega (15 a 180 min)</label>
                      <input className={`${inputClass} font-mono`} type="number" inputMode="numeric" min="15" max="180"
                        value={formData.avg_prep_time_minutes ?? ''}
                        onChange={(e) => handleInputChange('avg_prep_time_minutes', e.target.value ? Number(e.target.value) : null)}
                        placeholder="Vazio" />
                    </div>
                  </div>
                  <FieldHint text='O robô recusa endereço fora do raio. Prazo: ele diz "em até X min" depois de confirmado. Se você entrega por janela de horário, deixe vazio.' />
                  <div>
                    <label className={labelClass}>Dias, horários e taxas de entrega</label>
                    <DeliveryScheduleEditor value={formData.delivery_schedule} onChange={handleScheduleChange} />
                  </div>
                </div>
              )}

              <ToggleCard
                icon="store"
                label="Aceita RETIRADA?"
                description="O cliente busca o pedido com você"
                checked={hasPickup}
                onChange={(val) => handleInputChange('has_pickup', val)}
              />
              {hasPickup && (
                <div id="mr-retirada" className="scroll-mt-24 space-y-4 sm:rounded-2xl sm:border sm:border-surface-line/20 sm:p-4">
                  <div className="space-y-2">
                    <label className={labelClass}>Como funciona a retirada?</label>
                    <RadioCards
                      options={PICKUP_TYPES}
                      value={formData.pickup_is_store ? 'store' : 'simple'}
                      onChange={(val) => aplicarCampos(val === 'store' ? { pickup_is_store: true } : { pickup_is_store: false, pickup_walk_in: false })}
                    />
                  </div>
                  {/* Pedido da Nathallie (São Miguel, 05/12/2026): cliente mais velho acha golpe pedir antes e desiste. Só loja; padrão desligado. */}
                  {formData.pickup_is_store && (
                    <ToggleCard
                      icon="storefront"
                      label="Cliente pode vir comprar sem pedir antes"
                      description="O robô diz que o cliente pode vir no horário e escolher o que tiver. Ele oferece separar pelo WhatsApp para garantir o sabor."
                      checked={formData.pickup_walk_in ?? false}
                      onChange={(val) => handleInputChange('pickup_walk_in', val)}
                    />
                  )}
                  <ToggleCard
                    icon="calendar_clock"
                    label="Só com hora combinada"
                    description="O robô pede para o cliente combinar dia e horário antes de vir buscar. Desligue se o cliente pode chegar sem avisar."
                    checked={formData.pickup_requires_scheduling ?? true}
                    onChange={(val) => handleInputChange('pickup_requires_scheduling', val)}
                  />
                  <div className="space-y-2">
                    <label className={labelClass}>Endereço de retirada</label>
                    <RadioCards
                      options={[
                        { value: 'same', label: 'O da unidade', description: cadastroAddress || 'Preencha o endereço na etapa "Sua unidade"' },
                        { value: 'other', label: 'Outro endereço', description: 'A retirada é em outro lugar.' },
                      ]}
                      value={pickupAddrMode}
                      onChange={(val) => {
                        setPickupAddrMode(val);
                        if (val === 'same') handleInputChange('pickup_address', '');
                      }}
                    />
                    {pickupAddrMode === 'other' && (
                      <input className={inputClass} type="text" value={formData.pickup_address || ''}
                        onChange={(e) => handleInputChange('pickup_address', e.target.value)}
                        placeholder="Ex: Av. Brasil, 500 - Centro" />
                    )}
                    <FieldHint text="Só o endereço, sem instrução de acesso (portão, interfone): o robô não passa isso ao cliente." />
                  </div>
                  {hasDelivery ? (
                    <div>
                      <ToggleCard
                        icon="schedule"
                        label="Horário de retirada diferente da entrega?"
                        description="Desligado, a retirada segue o horário da entrega"
                        checked={formData.has_custom_pickup_hours ?? false}
                        onChange={(val) => {
                          handleInputChange('has_custom_pickup_hours', val);
                          if (!val) handleInputChange('pickup_schedule', []);
                        }}
                      />
                      {(formData.has_custom_pickup_hours ?? false) && (
                        <div className="mt-3">
                          <label className={labelClass}>Horários de retirada</label>
                          <OperatingHoursEditor
                            value={formData.pickup_schedule || []}
                            onChange={(val) => handleInputChange('pickup_schedule', val)}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className={labelClass}>Horários de retirada</label>
                      <FieldHint text="Quando o cliente pode buscar. Sem entrega, esses horários também são o horário de funcionamento da unidade." />
                      <div className="mt-3">
                        <OperatingHoursEditor
                          value={formData.pickup_schedule?.length > 0 ? formData.pickup_schedule : (formData.operating_hours || [])}
                          onChange={(val) => {
                            handleInputChange('pickup_schedule', val);
                            handleInputChange('has_custom_pickup_hours', true);
                            const summary = val.map((r) => `${r.days.join(',')}: ${r.open}-${r.close}`).join(' | ');
                            handleInputChange('opening_hours', summary);
                            handleInputChange('working_days', [...new Set(val.flatMap((r) => r.days))].join(','));
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              {(hasDelivery || hasPickup) && (
                <div id="mr-horario-especial" className="scroll-mt-24">
                  <HorarioEspecialCard
                    value={formData.horario_especial}
                    onChange={(val) => handleInputChange('horario_especial', val)}
                    hasDelivery={hasDelivery}
                    hasPickup={hasPickup}
                  />
                </div>
              )}
            </WizardStep>
          )}

          {/* Etapa 3: Pagamento — uma tabela forma × entrega/retirada */}
          {currentStep === 3 && (
            <WizardStep icon="payments" title="Pagamento" subtitle="O que o cliente pode usar em cada caso. O robô só oferece o que estiver marcado.">
              <AvisosDaEtapa avisos={validacaoEtapa.avisos} />
              <PaymentMatrix
                methods={PAYMENT_METHODS}
                entrega={hasDelivery ? (formData.payment_delivery || []) : null}
                retirada={hasPickup ? (formData.payment_pickup || []) : null}
                onChangeEntrega={(val) => mudarPagamento('payment_delivery', val)}
                onChangeRetirada={(val) => mudarPagamento('payment_pickup', val)}
              />
              {(vales.vr || vales.va) && (
                <ValeBandeiras value={formData.vale_bandeiras} onChange={(val) => handleInputChange('vale_bandeiras', val)} vr={vales.vr} va={vales.va} />
              )}

              {/* Junção 10/11/2026: "quando o cliente paga" num bloco só (antes: Pix na entrega aqui, reserva na etapa 4 e
                  pagar na retirada na etapa 2). Mesmas colunas, mesmo texto que o robô lê. */}
              <div id="mr-quando-paga" className="scroll-mt-24 border-t border-surface-line/10 pt-4 space-y-4">
                <h4 className="text-xs font-bold text-ink-2 flex items-center gap-1.5">
                  <MaterialIcon icon="schedule" size={14} />
                  Quando o cliente paga
                </h4>
                {(usaPix || formData.pix_on_delivery) && (
                  <div>
                    <ToggleCard
                      icon="delivery_dining"
                      label="Pix na entrega: o cliente pode pagar quando receber"
                      description="Ligado, o cliente que quiser pagar o Pix só quando receber fecha o pedido com o robô na hora: sem chave antes e sem comprovante. O pedido entra em Vendas como “a receber” e você cobra o Pix na entrega. Quem quiser pagar antes continua recebendo a chave. Ligado, vale também na retirada."
                      checked={formData.pix_on_delivery ?? false}
                      onChange={(val) => handleInputChange('pix_on_delivery', val)}
                    />
                    <p className="text-xs text-ink-3 mt-1 ml-1">Desligado por padrão: o robô pede o Pix antes de sair a entrega.</p>
                  </div>
                )}
                {hasPickup && (
                  <div className="space-y-2">
                    <label className={labelClass}>Na retirada, o cliente pode pagar:</label>
                    <RadioCards
                      options={PICKUP_PAY_WHEN}
                      value={formData.pickup_pay_on_pickup ? 'na_hora' : 'antes'}
                      onChange={(val) => handleInputChange('pickup_pay_on_pickup', val === 'na_hora')}
                    />
                    <FieldHint text="Na hora da retirada: o pedido entra em Vendas como “a receber” e você cobra quando o cliente buscar. Se o cliente sumir, exclua a venda. A entrega não muda." />
                  </div>
                )}
                {hasPickup && pixNaRetirada && (
                  <div>
                    <ToggleCard
                      icon="qr_code_2"
                      label="Pix no cardápio: mostrar o código Pix na retirada"
                      description="Ligado, quem escolhe retirada e Pix no cardápio digital vê o botão Copiar código Pix, com o valor do pedido já preenchido e o nome de quem recebe. O cliente paga e manda o comprovante no WhatsApp; o robô só pede o comprovante e confere o valor. É opcional para o cliente: quem não copiar paga como sempre (inclusive ao buscar, se você recebe na hora). A sua chave Pix fica dentro do código (quem colar no banco a vê, como já vê ao receber a chave pelo robô). Entrega não muda."
                      checked={formData.pix_no_cardapio ?? false}
                      onChange={(val) => handleInputChange('pix_no_cardapio', val)}
                    />
                    <p className="text-xs text-ink-3 mt-1 ml-1">Desligado por padrão.</p>
                  </div>
                )}
                <div>
                  <ToggleCard
                    icon="event_available"
                    label="Pedido para outro dia sem pagar antes (reserva)"
                    description="Vale para entrega e retirada. Ligado, quando o cliente pede para outro dia (até 14 dias à frente, só em dia que você atende), o robô fecha o pedido sem cobrar na hora: ele entra em Vendas como “a receber”, na data da entrega, e você recebe o resumo no WhatsApp. O cliente paga na entrega ou na retirada (no Pix, paga no dia). Pedido para hoje continua como sempre."
                    checked={formData.accepts_reservation_without_payment ?? false}
                    onChange={(val) => handleInputChange('accepts_reservation_without_payment', val)}
                  />
                  <p className="text-xs text-ink-3 mt-1 ml-1">
                    Desligado por padrão. Desligado, para outro dia o robô só fecha sem cobrar na hora se o cliente pagar em dinheiro ou cartão na entrega/retirada; no Pix, o cliente paga hoje. Se o cliente sumir, exclua a venda em Vendas.
                  </p>
                </div>
              </div>

              {(usaPix || formData.pix_key_data) && (
                <div className="border-t border-surface-line/10 pt-4 space-y-4">
                  <h4 className="text-xs font-bold text-ink-2 flex items-center gap-1.5">
                    <MaterialIcon icon="qr_code_2" size={14} />
                    Pix
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Tipo da chave</label>
                      <select
                        className={inputClass}
                        value={formData.pix_key_type || ''}
                        onChange={(e) => handleInputChange('pix_key_type', e.target.value)}
                      >
                        <option value="">Selecione...</option>
                        {PIX_KEY_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Chave Pix{usaPix && <RequiredDot />}</label>
                      <input className={inputClass} type="text" value={formData.pix_key_data || ''}
                        onChange={(e) => handleInputChange('pix_key_data', e.target.value)}
                        placeholder="Chave Pix" />
                    </div>
                    <div>
                      <label className={labelClass}>Nome do titular</label>
                      <input className={inputClass} type="text" value={formData.pix_holder_name || ''}
                        onChange={(e) => handleInputChange('pix_holder_name', e.target.value)}
                        placeholder="Ex: Nelson Pulitano" />
                    </div>
                    <div>
                      <label className={labelClass}>Banco</label>
                      <input className={inputClass} type="text" value={formData.pix_bank || ''}
                        onChange={(e) => handleInputChange('pix_bank', e.target.value)}
                        placeholder="Ex: Itaú, Nubank..." />
                    </div>
                  </div>
                  <FieldHint text="O robô manda a chave exatamente como está aqui, com o titular e o banco, para o cliente conferir para quem está pagando." />
                </div>
              )}

              {(usaLink || formData.payment_link) && (
                <div className="border-t border-surface-line/10 pt-4">
                  <label className={labelClass}>Link de pagamento (opcional)</label>
                  <input className={inputClass} type="url" value={formData.payment_link || ''}
                    onChange={(e) => handleInputChange('payment_link', e.target.value)}
                    placeholder="https://..." />
                  <FieldHint text="Sem link fixo aqui, o robô diz que a unidade envia o link na hora. É o normal." />
                </div>
              )}

              <div className="border-t border-surface-line/10 pt-4 space-y-3">
                <ToggleCard
                  icon="request_quote"
                  label="Repassar a taxa de cartão ao cliente?"
                  description="Ligado, a taxa é somada ao total que o cliente paga, no robô e no caixa (dá para mudar em cada venda)."
                  checked={formData.charges_card_fee_to_customer ?? false}
                  onChange={(val) => handleInputChange('charges_card_fee_to_customer', val)}
                />
                {metodosComTaxa.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-ink-2 mb-1 flex items-center gap-1.5">
                      <MaterialIcon icon="percent" size={14} />
                      Taxa da operadora (%)
                    </h4>
                    <p className="text-[11px] text-ink-2/70 mb-3">
                      Só das formas que você marcou. Entra no cálculo do caixa; com "repassar" ligado, é somada ao total do cliente.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {metodosComTaxa.map((pm) => (
                        <div key={pm.value}>
                          <label className="text-xs font-medium text-ink-2 flex items-center gap-1 mb-1">
                            <MaterialIcon icon={pm.icon} size={14} />
                            {pm.label}
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max="100"
                              step="0.01"
                              placeholder="0"
                              className="w-full bg-surface-line border-none rounded-xl px-3 py-2 pr-8 text-sm text-right font-mono"
                              value={formData.payment_fees?.[pm.value] ?? ""}
                              onChange={(e) => {
                                const val = e.target.value === "" ? null : parseFloat(e.target.value);
                                handleInputChange('payment_fees', { ...(formData.payment_fees || {}), [pm.value]: val });
                              }}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-2/50">%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    {metodosComTaxa.some((pm) => pm.value === 'credit') && (
                      <div className="mt-4">
                        <h4 className="text-xs font-bold text-ink-2 mb-1 flex items-center gap-1.5">
                          <MaterialIcon icon="credit_card" size={14} />
                          Crédito por bandeira (opcional)
                        </h4>
                        <p className="text-[11px] text-ink-2/70 mb-3">
                          Se a sua maquininha cobra diferente por bandeira, preencha aqui. Na venda no crédito, você toca na bandeira e a taxa certa já entra. O robô continua usando a taxa de Crédito acima.
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {BANDEIRAS_CREDITO.map((b) => (
                            <div key={b.chave}>
                              <label className="text-xs font-medium text-ink-2 mb-1 block">{b.label}</label>
                              <div className="relative">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  max="100"
                                  step="0.01"
                                  placeholder="—"
                                  className="w-full bg-surface-line border-none rounded-xl px-3 py-2 pr-8 text-sm text-right font-mono"
                                  value={formData.card_brand_fees?.[b.chave] ?? ""}
                                  onChange={(e) => {
                                    const val = e.target.value === "" ? null : parseFloat(e.target.value);
                                    const prox = { ...(formData.card_brand_fees || {}), [b.chave]: val };
                                    const algum = Object.values(prox).some((v) => Number(v) > 0);
                                    handleInputChange('card_brand_fees', algum ? prox : null);
                                  }}
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-2/50">%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </WizardStep>
          )}

          {/* Etapa 4: Seu vendedor */}
          {currentStep === 4 && (
            <WizardStep icon="smart_toy" title="Seu vendedor" subtitle="Nome, catálogo e promoção: o que o robô usa para vender.">
              <AvisosDaEtapa avisos={validacaoEtapa.avisos} />
              <div>
                <label className={labelClass}>Nome da atendente (ex.: Ana)<RequiredDot /></label>
                <input className={inputClass} type="text" value={formData.agent_name || ''}
                  onChange={(e) => handleInputChange('agent_name', e.target.value)}
                  placeholder="Ex: Ana" />
                <FieldHint text='É o nome com que o robô se apresenta no WhatsApp. Use nome de pessoa, sem "bot", "IA" ou "assistente".' />
              </div>
              <div>
                <label className={labelClass}>Imagem do catálogo (o robô manda como foto)</label>
                <CatalogUpload
                  value={formData.catalog_image_url}
                  onChange={(url) => handleInputChange('catalog_image_url', url)}
                  franchiseId={editingConfig?.franchise_evolution_instance_id || 'default'}
                />
              </div>
              <div>
                <label className={labelClass}>Números que o robô não responde</label>
                <NumerosBloqueados franchiseId={editingConfig?.franchise_evolution_instance_id} />
                <FieldHint text="Fornecedor, maquininha, banco, família: quem não é cliente. O robô ignora esse número na hora; você continua conversando normalmente. Pode digitar do jeito que quiser, com ou sem o 9." />
              </div>
              {/* Junção 10/11/2026: a promoção inteira mora no Cardápio digital (vale para o robô e o cardápio). Aqui só
                  mostra o que o robô oferece. Chave do cardápio desligada na unidade (emergência): o texto volta a ser editável. */}
              {promocaoNoCardapio ? (
                // 19/11/2026: a caixa inteira é o link (o texto recebia toque esperando editar: 36 cliques sem resposta em 7 dias)
                <Link id="mr-promocao" to="/CardapioDigital?bloco=promocao" className="block scroll-mt-24 rounded-xl bg-surface-2 p-3 text-sm text-ink space-y-1 hover:bg-surface-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" data-promo-mr>
                  <p className="text-xs font-semibold text-ink-2">Promoção que o robô oferece:</p>
                  <p className="whitespace-pre-line">{editingConfig?.promotions_combo ? `“${editingConfig.promotions_combo}”` : "Nenhuma promoção agora."}</p>
                  <span className="inline-flex min-h-10 items-center font-semibold text-brand-dark">Mudar em Cardápio digital › Promoção →</span>
                </Link>
              ) : (
                <div>
                  <label className={labelClass}>Promoções ativas (o robô oferece uma vez por conversa) <HelpTip tip="promocoes" /></label>
                  {/* Cardápio digital (10/11/2026): com promoção estruturada, o texto é GERADO pelo banco (trigger
                      franchise_configurations_promocao_texto) e qualquer edição aqui seria sobrescrita. */}
                  {promocaoDoCardapio && (
                    <p className="text-xs text-ink-2 mb-1 flex items-start gap-1">
                      <MaterialIcon icon="info" size={14} className="mt-0.5 shrink-0" />
                      <span>Gerado pela Promoção do cardápio. Para escrever à mão, encerre a promoção lá. <Link to="/CardapioDigital" className="font-semibold text-brand-dark hover:underline">Abrir o Cardápio digital →</Link></span>
                    </p>
                  )}
                  <textarea className={`${inputClass} resize-y min-h-[120px] ${promocaoDoCardapio ? 'bg-surface-2 text-ink-2' : ''}`} rows={5} maxLength={1500}
                    value={promocaoDoCardapio ? (editingConfig?.promotions_combo || '') : (formData.promotions_combo || '')}
                    readOnly={promocaoDoCardapio}
                    onChange={(e) => { if (!promocaoDoCardapio) handleInputChange('promotions_combo', e.target.value); }}
                    placeholder="Ex: COMBO 1 (serve 5): 1 nhoque muçarela + 1 canelone brócolis — R$ 74,90&#10;COMBO 2 (serve 8): ... — R$ 99,90&#10;Pagamento via PIX." />
                  <FieldHint text={`Use SÓ para ofertas ATIVAS: combo, brinde, desconto. Frete por bairro, horário, endereço e ingrediente têm lugar próprio (toque no ?). DEIXE VAZIO se não houver promoção. (${(formData.promotions_combo || '').length}/1500)`} />
                  {(() => {
                    const t = (formData.promotions_combo || '').toLowerCase();
                    const flag = ['não temos promo', 'nao temos promo', 'no momento não', 'no momento nao', 'sendo elaborado', 'não há', 'nao ha', 'em breve', 'aguardando'].some(p => t.includes(p));
                    // 06/11/2026 (Éden): frete grátis por condomínio/bairro escrito aqui. Com o frete calculado o robô cobra
                    // o frete do cadastro; sem ele, às vezes segue o texto. O lugar é a lista de bairros da etapa 2.
                    const fretePorLugar = /\b(frete|entrega|taxa)\b/.test(t) && /(condom|bairro|regi[aã]o|residencial|\bresd?\b|\bcond\b)/.test(t);
                    if (fretePorLugar) return (
                      <p className="text-xs text-warn-ink mt-1 flex items-start gap-1">
                        <MaterialIcon icon="warning" size={14} className="mt-0.5 shrink-0" />
                        <span>
                          {modoFrete === 'estruturado'
                            ? 'Frete por bairro ou condomínio não vale aqui: o robô cobra o frete do cadastro. Cadastre na etapa Entrega e retirada, em Bairros com preço próprio (R$ 0 é grátis), e apague daqui.'
                            : 'Frete por bairro ou condomínio não vale aqui: o robô pode cobrar errado. Fale com o suporte para ligar o frete calculado e cadastrar o lugar com a taxa certa.'}
                        </span>
                      </p>
                    );
                    return flag ? (
                      <p className="text-xs text-warn-ink mt-1 flex items-start gap-1">
                        <MaterialIcon icon="warning" size={14} className="mt-0.5 shrink-0" />
                        <span>Esse texto não é uma promoção — apague o campo (deixe vazio). Texto "não temos promoção" polui o robô e gasta tokens à toa.</span>
                      </p>
                    ) : null;
                  })()}
                </div>
              )}
              {(currentUser?.role === 'admin' || currentUser?.role === 'manager') && (
              <div>
                <label className={labelClass}>ID da Página do Facebook (Meta Ads)</label>
                <input className={inputClass} type="text" value={formData.facebook_page_id || ''}
                  onChange={(e) => handleInputChange('facebook_page_id', e.target.value)}
                  placeholder="Ex: 123456789012345" />
                <FieldHint text="Necessário para rastrear conversões via WhatsApp (CAPI). Encontre em: Página do Facebook → Sobre → ID da Página." />
              </div>
              )}
            </WizardStep>
          )}

          {/* Step 5: Revisão */}
          {currentStep === 5 && (
            <WizardStep icon="chat" title="Como o robô vai responder" subtitle="Confira antes de deixar o robô atender.">
              <ComoRoboResponde formData={formData} erros={validacaoTudo.erros} avisos={validacaoTudo.avisos} onGoToStep={goToStep} />
            </WizardStep>
          )}
        </form>
      </div>
      </div>

      {/* WhatsApp Modal */}
      {showWhatsAppModal && modalData && (
        <WhatsAppConnectionModal
          isOpen={showWhatsAppModal}
          onClose={handleCloseModalAndCheckStatus}
          qrCode={modalData.qrCode}
          status={modalData.status}
          onCheckStatus={handleCheckWhatsAppStatus}
          isCheckingStatus={isCheckingStatus}
        />
      )}

      {/* Junção 10/11/2026: aberto por um atalho do Cardápio digital e já salvo: barra de volta logo acima do rodapé */}
      {deCardapio && lastSavedAt && !isDirty && (
        <div className="fixed bottom-[calc(8rem+env(safe-area-inset-bottom))] md:bottom-[4.75rem] right-0 left-0 md:left-[260px] z-40 px-4 md:px-8" data-volta-cardapio>
          <Link to="/CardapioDigital" className="max-w-3xl mx-auto flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ok-soft border border-ok/30 px-4 text-sm font-semibold text-ok-ink shadow-lg">
            <MaterialIcon icon="check_circle" size={18} /> Salvo. Voltar ao Cardápio digital →
          </Link>
        </div>
      )}
      {/* Fixed Bottom Navigation */}
      {/* No celular o rodape fica ACIMA do menu de baixo (que ja tem sua propria area
          segura); no desktop/PWA ele encosta no fim real da tela — pb soma a area segura
          do iPhone (home indicator) só quando isso importa (bottom-0), sem mexer no py-3
          do celular. */}
      <footer className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 right-0 left-0 md:left-[260px] bg-white border-t border-surface-line px-4 md:px-8 pt-3 pb-3 md:pb-[max(0.75rem,env(safe-area-inset-bottom))] z-40">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          {/* Left: Voltar */}
          <div className="w-28">
            {currentStep > 1 && (
              <button
                type="button"
                onClick={prevStep}
                className="flex items-center gap-1.5 px-5 min-h-11 md:min-h-0 md:py-2.5 rounded-xl border border-brand text-brand font-bold text-sm hover:bg-brand/5 transition-all touch-manipulation active:scale-95"
              >
                <MaterialIcon icon="arrow_back" size={16} />
                Voltar
              </button>
            )}
          </div>

          {/* Center: step dots (mobile) + save status */}
          <div className="flex flex-col items-center gap-1">
            <div className="flex gap-1.5 md:hidden">
              {[1, 2, 3, 4, 5].map((s) => (
                <div
                  key={s}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    skippedSteps.includes(s)
                      ? 'bg-surface-line/50'
                      : s === currentStep
                      ? 'bg-brand'
                      : completedSteps.includes(s)
                      ? 'bg-brand/30'
                      : 'bg-surface-line'
                  }`}
                />
              ))}
            </div>
            {/* text-ink-3 solido no lugar do hex avulso com opacidade (~2:1 de contraste, abaixo do AA). */}
            <span className="text-[10px] text-ink-3 italic">
              {getLastSavedText() || (isDirty ? "Alterações não salvas" : "")}
            </span>
          </div>

          {/* Right: Próximo / Salvar */}
          <div className="w-28 flex justify-end">
            {currentStep < 5 ? (
              <button
                type="button"
                onClick={nextStep}
                disabled={isSubmitting}
                className="flex items-center gap-1.5 px-5 min-h-11 md:min-h-0 md:py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white font-bold text-sm shadow-lg shadow-brand/20 transition-all disabled:opacity-60 touch-manipulation active:scale-95"
              >
                {isSubmitting && <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />}
                Próximo
                {!isSubmitting && <MaterialIcon icon="arrow_forward" size={16} />}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                /* NUNCA voltar a por `!isDirty` aqui. O "Proximo" ja salva sozinho a
                   cada etapa (nextStep -> handleSubmit quando isDirty), entao ao
                   chegar na Revisao nao ha nada sujo e o botao nascia MORTO: a
                   franqueada clicava em "Salvar" e nao acontecia nada. Era o
                   candidato mais forte aos 26,3% de sessoes com dead click nesta
                   tela (Clarity, 3 dias, auditoria 07/09/2026). */
                disabled={isSubmitting}
                className="flex items-center gap-1.5 px-6 min-h-11 md:min-h-0 md:py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white font-bold text-sm shadow-lg shadow-brand/20 transition-all disabled:opacity-50 touch-manipulation active:scale-95"
              >
                {isSubmitting && <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />}
                Concluir
              </button>
            )}
          </div>
        </div>
      </footer>
      {/* Discard changes dialog (replaces window.confirm) */}
      {pendingConfigId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 max-w-sm mx-4 shadow-xl">
            <h3 className="text-lg font-bold text-ink mb-2">Alterações não salvas</h3>
            <p className="text-sm text-ink-2 mb-6">Você tem alterações não salvas. Deseja descartá-las?</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setPendingConfigId(null);
                  // Se a troca veio do seletor do topo, devolve o topo para a unidade
                  // que continua aberta aqui — senão o topo diz uma e o wizard mostra outra.
                  if (!isAdminUser && currentFranchise) setSelectedFranchise(currentFranchise);
                }}
                className="px-4 py-2 rounded-xl border border-surface-line text-ink-2 text-sm font-medium hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                onClick={() => { setIsDirty(false); applyConfigSelection(pendingConfigId); }}
                className="px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark"
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}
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
