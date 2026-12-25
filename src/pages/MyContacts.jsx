import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Contact, Sale, ClienteCreditoSaldo } from "@/entities/all";
import CreditoClienteDialog from "@/components/clientes/CreditoClienteDialog";
import { mapaDeSaldos } from "@/lib/creditoCliente";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { getAvailableFranchises, resolveActiveFranchise, nomeDaUnidade } from "@/lib/franchiseUtils";
import FranchisePicker from "@/components/shared/FranchisePicker";
import EmptyState from "@/components/shared/EmptyState";
import ExportButtons from "@/components/shared/ExportButtons";
import PageHeader, { AcaoPrincipal } from "@/components/shared/PageHeader";
import { CABECALHO_LISTA, LISTA } from "@/components/shared/adminUi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { casaPessoa } from "@/lib/busca";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import DailyActionsList from "@/components/clientes/DailyActionsList";
import ContactFilterChips from "@/components/clientes/ContactFilterChips";
import ClienteLinha, { GRADE_CLIENTES } from "@/components/clientes/ClienteLinha";
import { cidadeDaUnidade, filtrarClientes } from "@/lib/customerActions";
import { buildClientesExportRows, CLIENTES_EXPORT_COLUMNS } from "@/lib/clientesExport";
import { nomeArquivo } from "@/lib/exportSheet";
import { safeErrorMessage } from "@/lib/safeErrorMessage";

import { normalizePhone, isInternationalPhone } from "@/lib/whatsappUtils";
import { formatBRL as formatCurrency } from "@/lib/formatters";
import { toast } from "sonner";
import { format } from "date-fns";
import { listarFranquias } from "@/lib/franchisesCache";
import { hojeBrasilia } from "@/lib/inicioMes";
import { chaveTelefone, listarBloqueios, bloquearNumero, desbloquearNumero } from "@/lib/roboBloqueios";

// Linhas de 50 em 50 (há unidade com 4 mil contatos)
const PAGE_SIZE = 50;

const ORIGENS = [
  { value: "all", label: "Qualquer origem" },
  { value: "bot", label: "Chegou pelo robô" },
  { value: "manual", label: "Cadastrado por nós" },
];
const ULTIMO_CONTATO = [
  { value: "all", label: "Qualquer conversa" },
  { value: "7d", label: "Falou nos últimos 7 dias" },
  { value: "30d", label: "Falou nos últimos 30 dias" },
  { value: "90d", label: "Falou nos últimos 90 dias" },
];
const ORDENS = [
  { value: "recent", label: "Chegaram por último" },
  { value: "last_purchase", label: "Compraram por último" },
  { value: "purchases", label: "Mais compras" },
  { value: "spent", label: "Maior gasto" },
  { value: "name", label: "Nome de A a Z" },
];
const NOVO_VAZIO = { nome: "", telefone: "", endereco: "", bairro: "", notas: "" };

function Escolha({ rotulo, valor, onChange, opcoes }) {
  return (
    <Select value={valor} onValueChange={onChange}>
      <SelectTrigger aria-label={rotulo} className="h-11 w-full min-w-0 rounded-xl border-surface-line bg-white text-sm shadow-none md:h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoes.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

// Os mesmos campos no Novo cliente e no Editar. `repetido` = outro cliente da lista com este telefone:
// antes só aparecia depois de salvar, e sem dizer quem era.
const CAMPO = "rounded-xl border-surface-line bg-white md:h-10";
function CamposCliente({ prefixo, valores, mudar, repetido, onAbrirRepetido }) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefixo}-nome`} className="text-ink">Nome</Label>
        <Input id={`${prefixo}-nome`} value={valores.nome || ""} onChange={(e) => mudar({ nome: e.target.value })} autoComplete="off" className={CAMPO} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefixo}-telefone`} className="text-ink">Telefone</Label>
        <Input
          id={`${prefixo}-telefone`}
          type="tel"
          inputMode="tel"
          value={valores.telefone || ""}
          onChange={(e) => mudar({ telefone: e.target.value })}
          placeholder="(16) 99999-9999"
          autoComplete="off"
          className={CAMPO}
        />
        {repetido ? (
          <p role="status" className="flex flex-wrap items-center gap-x-2 text-sm text-warn-ink">
            Este telefone já é de {repetido.nome || "outro cliente"}.
            {onAbrirRepetido && (
              <button type="button" onClick={() => onAbrirRepetido(repetido)} className="min-h-10 font-semibold text-brand-dark hover:underline">
                Abrir o cadastro
              </button>
            )}
          </p>
        ) : (
          <p className="text-sm text-ink-3">Com DDD. De outro país, comece com + e o código do país.</p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor={`${prefixo}-endereco`} className="text-ink">Endereço</Label>
          <Input id={`${prefixo}-endereco`} value={valores.endereco || ""} onChange={(e) => mudar({ endereco: e.target.value })} placeholder="Rua das Flores, 123" autoComplete="off" className={CAMPO} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${prefixo}-bairro`} className="text-ink">Bairro</Label>
          <Input id={`${prefixo}-bairro`} value={valores.bairro || ""} onChange={(e) => mudar({ bairro: e.target.value })} placeholder="Centro" autoComplete="off" className={CAMPO} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefixo}-notas`} className="text-ink">Observação</Label>
        <Textarea id={`${prefixo}-notas`} value={valores.notas || ""} onChange={(e) => mudar({ notas: e.target.value })} rows={2} className="resize-none rounded-xl border-surface-line bg-white text-base md:text-sm" />
      </div>
    </>
  );
}

// Salvar sempre à vista, mesmo com o teclado aberto (o conteúdo da janela é que rola).
const RODAPE_JANELA = "sticky -bottom-6 z-10 -mx-6 -mb-6 flex items-center gap-3 border-t border-surface-line bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6";

// "Rua Fernando Fiamini, 597 - Cep..." e "Rua Fernando Fiamini, 597, Parque..." = mesma rua:
// compara a última palavra antes do 1º número + o número (sem acento, caixa ou pontuação).
function chaveRua(endereco) {
  const t = (endereco || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const m = /([a-z]+)[^a-z0-9]*(\d+)/.exec(t);
  return m ? `${m[1]}${m[2]}` : t.replace(/[^a-z0-9]/g, "");
}
function mesmaRua(a, b) {
  const ka = chaveRua(a);
  return !!ka && ka === chaveRua(b);
}

export default function MyContacts() {
  const { user: currentUser, selectedFranchise } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [contacts, setContacts] = useState([]);
  const [franchises, setFranchises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState("todos");
  // Veio do nome em "Quem chamar hoje": abre "Todos" já no cliente. O telefone chega no state, nunca na URL (LGPD).
  const { state: veioCom } = useLocation();
  useEffect(() => {
    if (typeof veioCom?.cliente !== "string") return;
    const digitos = veioCom.cliente.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    setSearchTerm(digitos.length >= 8 ? digitos : veioCom.cliente);
    setActiveFilter("todos");
  }, [veioCom]);
  const [editingContact, setEditingContact] = useState(null);
  const [editForm, setEditForm] = useState({});
  // Robô não responde este número (bot_blocked_numbers). carregado=false: a lista não veio, não mexe no bloqueio ao salvar
  const [bloqueioEdit, setBloqueioEdit] = useState({ carregado: false, id: null, chave: null });
  const [isCreating, setIsCreating] = useState(false);
  const [newContactForm, setNewContactForm] = useState(NOVO_VAZIO);
  const [abertoId, setAbertoId] = useState(null); // cliente aberto na lista (um por vez)
  const [filtrosAbertos, setFiltrosAbertos] = useState(false); // celular: origem, data e ordem ficam recolhidas
  const [isSaving, setIsSaving] = useState(false);
  const [sortBy, setSortBy] = useState("recent");
  const [dateFilter, setDateFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const mountedRef = useRef(true);
  const abortControllerRef = useRef(null);

  const capitalize = (str) => {
    if (!str) return str;
    const lower = ["da", "de", "do", "das", "dos", "e", "a", "o", "em", "na", "no", "nas", "nos"];
    return str.trim().replace(/\s+/g, " ").split(" ").map((word, i) => {
      const w = word.toLowerCase();
      if (i > 0 && lower.includes(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  };

  const checkSession = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      toast.error("Sessão expirada. Faça login novamente.");
      return false;
    }
    return true;
  };

  const getErrorMessage = (error) => {
    const msg = error?.message || "";
    if (msg.includes("JWT") || msg.includes("token") || msg.includes("expired") || error?.status === 401) {
      return "Sessão expirada. Faça login novamente.";
    }
    if (msg.includes("duplicate") || msg.includes("unique") || error?.code === "23505") {
      return "Já existe um cliente com este telefone.";
    }
    if (msg.includes("Tempo limite")) {
      return "Servidor demorou para responder. Tente novamente.";
    }
    return safeErrorMessage(error, "Não deu para salvar o cliente. Tente novamente.");
  };

  const isAdmin = currentUser?.role === "admin" || currentUser?.role === "manager";

  const availableFranchises = useMemo(
    () => getAvailableFranchises(franchises, currentUser),
    [franchises, currentUser]
  );

  // Unidade ativa = a do seletor do topo. Sem ela, a lista sairia com os clientes
  // das DUAS unidades (a RLS libera as duas) — foi o que misturou Araras × Limeira.
  const activeFranchise = useMemo(
    () => resolveActiveFranchise(franchises, currentUser, selectedFranchise),
    [franchises, currentUser, selectedFranchise]
  );
  const activeEvoId = activeFranchise?.evolution_instance_id;
  // Crédito do cliente (23/11/2026): saldo por cliente (view cliente_credito_saldos) + janela "Dar crédito".
  const creditoLigado = useFeatureFlag(FEATURE_KEYS.CREDITO_CLIENTE, activeEvoId);
  const [saldosCredito, setSaldosCredito] = useState({});
  const [creditoContato, setCreditoContato] = useState(null);
  const saldosPedidoRef = useRef(0); // resposta atrasada de outra unidade não pisa na atual
  const carregarSaldos = useCallback(async () => {
    const pedido = ++saldosPedidoRef.current;
    if (!creditoLigado || (!isAdmin && !activeEvoId)) { setSaldosCredito({}); return; }
    try {
      const linhas = isAdmin && !activeEvoId
        ? await ClienteCreditoSaldo.list(null, null, { fetchAll: true, columns: "contact_id, saldo", chave: "contact_id" })
        : await ClienteCreditoSaldo.filter({ franchise_id: activeEvoId }, null, null, { fetchAll: true, columns: "contact_id, saldo", chave: "contact_id" });
      if (pedido === saldosPedidoRef.current) setSaldosCredito(mapaDeSaldos(linhas));
    } catch {
      if (pedido === saldosPedidoRef.current) setSaldosCredito({}); // sem saldo na tela não impede nada: a venda confere no banco
    }
  }, [creditoLigado, isAdmin, activeEvoId]);
  useEffect(() => { carregarSaldos(); }, [carregarSaldos]);
  // "Hoje" (quem chamar) é a aba padrão do franqueado. Admin sem unidade escolhida só tem "Todos".
  const abaParam = searchParams.get("aba");
  const activeTab =
    activeEvoId && (abaParam === "hoje" || (!isAdmin && abaParam !== "todos")) ? "hoje" : "todos";
  const changeTab = (tab) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("aba", tab);
        return next;
      },
      { replace: true }
    );
  const cidade = cidadeDaUnidade(activeFranchise);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setAbertoId(null);
  }, [activeFilter, searchTerm, dateFilter, sourceFilter, sortBy, activeEvoId]);

  const CONTACT_COLUMNS =
    'id, franchise_id, nome, telefone, status, source, last_contact_at, last_purchase_at, purchase_count, total_spent, created_at, updated_at, endereco, bairro, notas, do_not_contact_at';

  const loadContacts = useCallback(async (retryCount = 0) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      setLoading(true);
      setLoadError(null);
      // Franqueado: sempre escopado à unidade ativa. Admin: rede inteira (comportamento antigo).
      const data = isAdmin
        ? await Contact.list("-created_at", null, {
            fetchAll: true,
            columns: CONTACT_COLUMNS,
            signal: controller.signal,
          })
        : await Contact.filter({ franchise_id: activeEvoId }, "-created_at", null, {
            fetchAll: true,
            columns: CONTACT_COLUMNS,
            signal: controller.signal,
          });
      if (!mountedRef.current || controller.signal.aborted) return;
      setContacts(data);
    } catch (error) {
      if (error?.name === 'AbortError' || controller.signal.aborted) return;
      if (!mountedRef.current) return;
      if (retryCount < 1) {
        await new Promise(r => setTimeout(r, 1000));
        if (mountedRef.current && !controller.signal.aborted) return loadContacts(retryCount + 1);
        return;
      }
      console.error("Erro ao carregar contatos:", error);
      setLoadError(safeErrorMessage(error, "Erro ao carregar contatos. Tente novamente."));
      toast.error("Erro ao carregar contatos");
    } finally {
      if (mountedRef.current && !controller.signal.aborted) setLoading(false);
    }
  }, [isAdmin, activeEvoId]);  

  useEffect(() => {
    mountedRef.current = true;
    listarFranquias()
      .then((data) => { if (mountedRef.current) setFranchises(data); })
      .catch((error) => {
        console.error("Erro ao carregar franquias:", error);
        if (!mountedRef.current) return;
        setLoadError(safeErrorMessage(error, "Erro ao carregar suas unidades. Tente novamente."));
        setLoading(false);
      });
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  // Recarrega ao trocar de unidade no seletor do topo. Enquanto a unidade não
  // resolve (franqueado com 2+ e nada escolhido), NÃO carrega — melhor lista
  // vazia por um instante que lista com o cliente da outra unidade.
  useEffect(() => {
    if (!isAdmin && !activeEvoId) {
      setContacts([]);
      if (franchises.length > 0) setLoading(false);
      return;
    }
    loadContacts();
  }, [isAdmin, activeEvoId, franchises.length, loadContacts]);

  // Busca, origem e data valem ANTES dos chips: assim os números dos chips seguem os filtros
  // (01/10/2026, Vila Formosa: "selecionando os últimos 30 dias, permanece os mesmos números").
  const baseContacts = useMemo(() => {
    let result = contacts;

    // Filter by search term
    if (searchTerm.trim()) {
      result = result.filter((c) => casaPessoa(c, searchTerm));
    }

    // Filter by source
    if (sourceFilter !== "all") {
      result = result.filter((c) => (c.source || "manual") === sourceFilter);
    }

    // Filter by last contact date
    if (dateFilter !== "all") {
      const now = new Date();
      const daysMap = { "7d": 7, "30d": 30, "90d": 90 };
      const days = daysMap[dateFilter];
      if (days) {
        const cutoff = new Date(now.getTime() - days * 86400000).toISOString();
        result = result.filter(
          (c) => c.last_contact_at && c.last_contact_at >= cutoff
        );
      }
    }
    return result;
  }, [contacts, searchTerm, dateFilter, sourceFilter]);

  const filteredContacts = useMemo(() => {
    // Chips: Todos / Fiéis / Nunca compraram / Sumidos / Sem telefone / Não chamar
    let result = filtrarClientes(baseContacts, activeFilter);

    // Sort
    result = [...result].sort((a, b) => {
      switch (sortBy) {
        case "name":
          return (a.nome || a.customer_name || "").localeCompare(
            b.nome || b.customer_name || ""
          );
        case "purchases":
          return (b.purchase_count || 0) - (a.purchase_count || 0);
        case "spent":
          return (b.total_spent || 0) - (a.total_spent || 0);
        case "last_purchase":
          return new Date(b.last_purchase_at || 0) - new Date(a.last_purchase_at || 0);
        case "recent":
        default:
          return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
    });

    return result;
  }, [baseContacts, activeFilter, sortBy]);
  // Busca que achou uma pessoa só: já abre o cliente (um toque a menos). Vem depois do efeito que fecha a linha.
  const achouId = searchTerm.trim() && filteredContacts.length === 1 ? filteredContacts[0].id : null;
  useEffect(() => {
    if (achouId) setAbertoId(achouId);
  }, [achouId, searchTerm]);
  const linhasDoExport = useMemo(() => buildClientesExportRows(filteredContacts), [filteredContacts]);

  const openEdit = (contact) => {
    const telefone = contact.telefone || contact.contact_phone || "";
    setEditingContact(contact);
    setEditForm({
      nome: contact.nome || contact.customer_name || "",
      // Estrangeiro abre com "+" para a franquia reconhecer o DDI (salvar tira o "+" de novo)
      telefone: isInternationalPhone(telefone) ? "+" + telefone : telefone,
      endereco: contact.endereco || "",
      bairro: contact.bairro || "",
      notas: contact.notas || "",
      do_not_contact_at: contact.do_not_contact_at || null,
      robo_bloqueado: false,
    });
    setBloqueioEdit({ carregado: false, id: null, chave: null });
    const unidade = contact.franchise_id;
    const chave = chaveTelefone(telefone);
    if (unidade && chave) {
      listarBloqueios(unidade)
        .then((linhas) => {
          const achado = linhas.find((l) => chaveTelefone(l.phone_raw) === chave);
          setBloqueioEdit({ carregado: true, id: achado?.id || null, chave });
          setEditForm((atual) => ({ ...atual, robo_bloqueado: !!achado }));
        })
        .catch(() => setBloqueioEdit({ carregado: false, id: null, chave: null }));
    } else if (unidade) {
      setBloqueioEdit({ carregado: true, id: null, chave: null });
    }
  };

  const handleCreate = async () => {
    if (!newContactForm.nome?.trim()) {
      toast.error("Nome é obrigatório");
      return;
    }
    try {
      setIsSaving(true);
      if (!(await checkSession())) return;
      // Grava na unidade ATIVA (a do seletor do topo). Antes usava
      // managed_franchise_ids[0], que jogava todo contato novo na mesma unidade
      // independentemente da que estava selecionada.
      if (!activeEvoId) {
        toast.error("Selecione a unidade no topo antes de cadastrar o cliente.");
        return;
      }
      const criado = await Contact.create({
        franchise_id: activeEvoId,
        nome: capitalize(newContactForm.nome),
        telefone: normalizePhone(newContactForm.telefone),
        endereco: capitalize(newContactForm.endereco) || null,
        bairro: capitalize(newContactForm.bairro) || null,
        notas: newContactForm.notas?.trim() || null,
        source: "manual",
      });
      toast.success("Cliente cadastrado");
      setIsCreating(false);
      setNewContactForm(NOVO_VAZIO);
      limparFiltros();
      changeTab("todos");
      if (criado?.id) {
        setContacts((lista) => [criado, ...lista]);
        setTimeout(() => { if (mountedRef.current) setAbertoId(criado.id); }, 0); // depois do efeito que fecha a linha ao mudar o filtro
      } else loadContacts();
    } catch (error) {
      console.error("Erro ao criar contato:", error);
      toast.error(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!editingContact) return;
    try {
      setIsSaving(true);
      if (!(await checkSession())) return;
      const updateData = {
        nome: capitalize(editForm.nome),
        telefone: normalizePhone(editForm.telefone),
        endereco: capitalize(editForm.endereco) || null,
        bairro: capitalize(editForm.bairro) || null,
        notas: editForm.notas?.trim() || null,
      };
      // Só grava "não chamar" se a pessoa mexeu na caixa (a lista pode estar velha)
      if ((editForm.do_not_contact_at || null) !== (editingContact.do_not_contact_at || null)) {
        updateData.do_not_contact_at = editForm.do_not_contact_at || null;
      }
      await Contact.update(editingContact.id, updateData);
      // A venda guarda uma CÓPIA do endereço (sales.customer_address). Corrigir o cadastro
      // leva a correção às entregas de hoje em diante (Suzano, 13/10/2026), senão o comprovante
      // e o botão da Uber seguem com o endereço errado. Só reescreve a venda que ainda tem o
      // endereço ANTIGO (ou nenhum): endereço digitado de propósito para um pedido (presente,
      // trabalho) fica. Compara rua+número por mesmaRua porque o robô grava a venda e o contato
      // em formatos diferentes ("Rua X, 597, Bairro" × "Rua X, 597 - Cep: ...").
      const mexeuNoEndereco =
        (editForm.endereco || "").trim() !== (editingContact.endereco || "").trim() ||
        (editForm.bairro || "").trim() !== (editingContact.bairro || "").trim();
      if (mexeuNoEndereco && updateData.endereco) {
        try {
          const vendas = await Sale.filter(
            { contact_id: editingContact.id, delivery_method: "delivery" },
            null,
            null,
            { columns: "id, customer_address", gte: { sale_date: hojeBrasilia().str } }
          );
          const abertas = vendas.filter(
            (s) => !s.customer_address?.trim() || mesmaRua(s.customer_address, editingContact.endereco)
          );
          const patch = { customer_address: updateData.endereco };
          if (updateData.bairro) patch.customer_neighborhood = updateData.bairro;
          const res = await Promise.allSettled(abertas.map((s) => Sale.update(s.id, patch)));
          const ok = res.filter((r) => r.status === "fulfilled").length;
          if (ok) {
            toast.success(ok === 1 ? "Endereço corrigido também na entrega em aberto." : `Endereço corrigido também nas ${ok} entregas em aberto.`);
          }
          if (ok < res.length) {
            toast.error(`Cliente salvo, mas ${res.length - ok} venda(s) ficaram com o endereço antigo. Abra a venda e corrija lá.`);
          }
        } catch (erroVendas) {
          toast.error(safeErrorMessage(erroVendas, "Cliente salvo, mas não consegui corrigir o endereço na venda. Abra a venda e corrija lá."));
        }
      }
      // Robô não responde: grava só se a lista carregou e algo mudou (marcação ou o próprio telefone)
      if (bloqueioEdit.carregado && editingContact.franchise_id) {
        const quer = !!editForm.robo_bloqueado;
        const chaveNova = chaveTelefone(updateData.telefone);
        const mudouNumero = !!bloqueioEdit.id && chaveNova !== bloqueioEdit.chave;
        try {
          if (bloqueioEdit.id && (!quer || mudouNumero)) await desbloquearNumero(bloqueioEdit.id);
          if (quer && chaveNova && (!bloqueioEdit.id || mudouNumero)) {
            await bloquearNumero(editingContact.franchise_id, updateData.telefone, updateData.nome || "cliente");
          }
          if (quer && !chaveNova) toast.error("Para o robô não responder, o cliente precisa de telefone com DDD.");
        } catch (erroBloqueio) {
          toast.error(safeErrorMessage(erroBloqueio, "Cliente salvo, mas não consegui mudar o bloqueio do robô."));
        }
      }
      toast.success("Cliente atualizado");
      setEditingContact(null);
      // Só a linha muda: recarregar os ~1.100 contatos piscava a lista e perdia o lugar.
      setContacts((lista) => lista.map((c) => (c.id === editingContact.id ? { ...c, ...updateData } : c)));
    } catch (error) {
      console.error("Erro ao atualizar contato:", error);
      toast.error(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const [deletingContactId, setDeletingContactId] = useState(null);

  const handleDelete = async (contact) => {
    if (deletingContactId) return;
    try {
      setDeletingContactId(contact.id);
      if (!(await checkSession())) return;
      await Contact.delete(contact.id);
      toast.success("Cliente excluído");
      setEditingContact(null);
      setContacts((lista) => lista.filter((c) => c.id !== contact.id));
    } catch (error) {
      console.error("Erro ao excluir contato:", error);
      toast.error(getErrorMessage(error));
    } finally {
      setDeletingContactId(null);
    }
  };

  const [confirmDelete, setConfirmDelete] = useState(null);

  function limparFiltros() {
    setSearchTerm("");
    setActiveFilter("todos");
    setSourceFilter("all");
    setDateFilter("all");
  }
  const temFiltro = !!searchTerm || activeFilter !== "todos" || sourceFilter !== "all" || dateFilter !== "all";
  const filtrosDoPainel = (sourceFilter !== "all") + (dateFilter !== "all") + (sortBy !== "recent");

  // Outro cliente da mesma unidade com o telefone que está sendo digitado
  const donoDoTelefone = (telefone, menosId = null) => {
    const chave = chaveTelefone(telefone);
    return chave ? contacts.find((c) => c.id !== menosId && c.franchise_id === (editingContact?.franchise_id || activeEvoId) && chaveTelefone(c.telefone) === chave) : null;
  };

  const getContactName = (contact) =>
    contact.nome || contact.customer_name || "Sem nome";

  const getContactPhone = (contact) =>
    contact.telefone || contact.contact_phone || "";

  const navigateToSales = (contact) => {
    const params = new URLSearchParams({ action: "nova-venda" });
    if (contact.id) params.set("contact_id", contact.id);
    const phone = getContactPhone(contact);
    // Telefone vai no state, nunca na URL: a URL e gravada pelo Clarity (LGPD, 27/09/2026).
    navigate(`/Vendas?${params.toString()}`, { state: phone ? { phone } : undefined });
  };

  // "Ver compras" (Mogi, 28/11/2026: a franqueada queria ver o que a cliente comprou e o cartao
  // so mostrava quantas compras e o total): abre Vendas em "Todas" buscando pelo telefone.
  // Telefone no state, nunca na URL (Clarity, LGPD). Sem telefone, busca pelo nome.
  const verCompras = (contact) => {
    const digitos = getContactPhone(contact).replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    const busca = digitos.length >= 8 ? digitos : getContactName(contact);
    navigate("/Vendas", { state: { verCompras: busca } });
  };

  // 2+ unidades e nenhuma escolhida: perguntar em vez de listar as duas juntas
  if (!isAdmin && !activeEvoId && availableFranchises.length > 1) {
    return <FranchisePicker franchises={availableFranchises} title="Clientes de qual unidade?" />;
  }

  // A unidade ainda não resolveu: sem isto a tela abria em "Todos" e pulava para "Quem chamar hoje".
  const resolvendoUnidade = !isAdmin && !activeEvoId && loading;

  const lista = loadError ? (
    <EmptyState icone="cloud_off" titulo="Não deu para carregar" texto={loadError} acao={{ rotulo: "Tentar novamente", onClick: () => loadContacts() }} className="py-16" />
  ) : loading ? (
    <div className={LISTA} aria-busy="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-surface-line px-4 py-4 last:border-b-0">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40 motion-reduce:animate-none" />
            <Skeleton className="h-3 w-56 max-w-full motion-reduce:animate-none" />
          </div>
          <Skeleton className="h-11 w-11 rounded-xl motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  ) : filteredContacts.length === 0 ? (
    <EmptyState
      icone="group"
      titulo="Nenhum cliente encontrado"
      texto={temFiltro ? "Mude a busca ou os filtros." : "Quem compra ou conversa com o robô aparece aqui."}
      acao={temFiltro ? { rotulo: "Limpar filtros", onClick: limparFiltros } : { rotulo: "Novo cliente", onClick: () => setIsCreating(true) }}
      className="py-16"
    />
  ) : (
    <>
      <div className={LISTA}>
        <div className={`${CABECALHO_LISTA} hidden ${GRADE_CLIENTES}`}>
          <span>Cliente</span>
          <span>Última compra</span>
          <span className="text-right">Compras</span>
          <span className="text-right">Total</span>
          <span />
        </div>
        <ul className="divide-y divide-surface-line">
          {filteredContacts.slice(0, visibleCount).map((contact) => (
            <ClienteLinha
              key={contact.id}
              contato={contact}
              aberta={abertoId === contact.id}
              onAlternar={(c) => setAbertoId((atual) => (atual === c.id ? null : c.id))}
              onEditar={openEdit}
              onVender={navigateToSales}
              onVerCompras={verCompras}
              onCredito={creditoLigado ? setCreditoContato : null}
              saldo={creditoLigado ? saldosCredito[contact.id] || 0 : 0}
            />
          ))}
        </ul>
      </div>
      {filteredContacts.length > visibleCount && (
        <button
          type="button"
          onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          className="min-h-11 w-full rounded-xl border border-surface-line bg-white px-4 text-sm font-semibold text-ink-2 transition-colors hover:bg-surface"
        >
          Mostrar mais <span className="font-mono-numbers font-normal text-ink-3">(faltam {(filteredContacts.length - visibleCount).toLocaleString("pt-BR")})</span>
        </button>
      )}
    </>
  );

  const propsDoExport = {
    data: linhasDoExport,
    columns: CLIENTES_EXPORT_COLUMNS,
    filename: nomeArquivo("clientes", activeFranchise ? nomeDaUnidade(activeFranchise) : "rede", format(new Date(), "yyyy-MM-dd")),
    title: `Clientes${activeFranchise ? ` · ${nomeDaUnidade(activeFranchise)}` : ""}`,
    evento: "planilha_clientes",
    nomeAba: "Clientes",
  };
  const escolhas = (
    <>
      <Escolha rotulo="Ordenar por" valor={sortBy} onChange={setSortBy} opcoes={ORDENS} />
      <Escolha rotulo="Última conversa" valor={dateFilter} onChange={setDateFilter} opcoes={ULTIMO_CONTATO} />
      <Escolha rotulo="Origem" valor={sourceFilter} onChange={setSourceFilter} opcoes={ORIGENS} />
    </>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-3 px-4 pb-6 pt-4 sm:px-6 md:space-y-4 md:pt-6 lg:px-8">
      <PageHeader
        titulo="Meus Clientes"
        acaoNaLinha
        acao={<AcaoPrincipal icone="add" rotulo="Novo cliente" onClick={() => setIsCreating(true)} sempreComTexto />}
      />

      {resolvendoUnidade && !loadError ? (
        <div className="space-y-3">
          <Skeleton className="h-11 rounded-xl motion-reduce:animate-none" />
          <Skeleton className="h-72 rounded-2xl motion-reduce:animate-none" />
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={changeTab}>
          {activeEvoId && (
            <TabsList className="mb-3">
              <TabsTrigger value="hoje">Quem chamar hoje</TabsTrigger>
              <TabsTrigger value="todos">Todos os clientes</TabsTrigger>
            </TabsList>
          )}

          <TabsContent value="hoje" className="mt-0">
            {activeEvoId && (
              <DailyActionsList
                variant="full"
                franchiseId={activeEvoId}
                cidade={cidade}
                onContactChanged={(id, patch) =>
                  setContacts((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
                }
                onVerSemTelefone={() => {
                  limparFiltros();
                  setActiveFilter("sem_telefone");
                  changeTab("todos");
                }}
              />
            )}
          </TabsContent>

          <TabsContent value="todos" className="mt-0 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="busca-clientes" className="sr-only">Buscar cliente por nome ou telefone</label>
                <MaterialIcon icon="search" size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                <input
                  id="busca-clientes"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar nome ou telefone"
                  autoComplete="off"
                  className="h-11 w-full min-w-0 rounded-xl border border-surface-line bg-white pl-9 pr-3 text-base text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none md:text-sm"
                />
              </div>
              <button
                type="button"
                aria-expanded={filtrosAbertos}
                aria-controls="filtros-clientes"
                aria-label={`Ordenar e filtrar${filtrosDoPainel ? `: ${filtrosDoPainel} em uso` : ""}`}
                onClick={() => setFiltrosAbertos((v) => !v)}
                className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors xl:hidden ${filtrosAbertos ? "border-brand-dark bg-brand-soft text-brand-dark" : "border-surface-line bg-white text-ink-2"}`}
              >
                <MaterialIcon icon="tune" size={20} aria-hidden="true" />
                {filtrosDoPainel > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-brand" />}
              </button>
              <div className="hidden w-[40rem] shrink-0 grid-cols-[1fr_1.2fr_1fr] gap-2 xl:grid">{escolhas}</div>
              <ExportButtons {...propsDoExport} compacto />
            </div>
            {filtrosAbertos && <div id="filtros-clientes" className="grid gap-2 sm:grid-cols-3 xl:hidden">{escolhas}</div>}

            <ContactFilterChips contacts={baseContacts} activeFilter={activeFilter} onChange={setActiveFilter} />
            {lista}
          </TabsContent>
        </Tabs>
      )}

      {/* Novo cliente */}
      <Dialog open={isCreating} onOpenChange={setIsCreating}>
        <DialogContent onInteractOutside={(e) => e.preventDefault()} className="sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle className="font-plus-jakarta">Novo cliente</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); handleCreate(); }}>
            <CamposCliente
              prefixo="novo"
              valores={newContactForm}
              mudar={(parte) => setNewContactForm((atual) => ({ ...atual, ...parte }))}
              repetido={donoDoTelefone(newContactForm.telefone)}
              onAbrirRepetido={(c) => { setIsCreating(false); openEdit(c); }}
            />
            <div className={RODAPE_JANELA}>
              <Button type="button" variant="outline" onClick={() => setIsCreating(false)} className="hidden h-11 rounded-xl px-4 sm:inline-flex">
                Cancelar
              </Button>
              <Button type="submit" disabled={isSaving || !newContactForm.nome?.trim()} className="h-11 min-w-0 flex-1 rounded-xl bg-brand text-base text-white hover:bg-brand-dark">
                {isSaving ? "Salvando..." : "Cadastrar cliente"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={!!editingContact}
        onOpenChange={(open) => {
          if (!open) { setEditingContact(null); setConfirmDelete(null); }
        }}
      >
        <DialogContent onInteractOutside={(e) => e.preventDefault()} className="sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle className="font-plus-jakarta">Editar cliente</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); handleSave(); }}>
            <CamposCliente
              prefixo="edit"
              valores={editForm}
              mudar={(parte) => setEditForm((atual) => ({ ...atual, ...parte }))}
              repetido={editingContact ? donoDoTelefone(editForm.telefone, editingContact.id) : null}
            />

            {/* Cliente pediu para não receber mensagem: sai de "Quem chamar hoje" */}
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-surface-line p-3 text-sm text-ink">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                checked={!!editForm.do_not_contact_at}
                onChange={(event) =>
                  setEditForm({
                    ...editForm,
                    do_not_contact_at: event.target.checked ? new Date().toISOString() : null,
                  })
                }
              />
              <span>
                <span className="block font-medium">Não chamar mais</span>
                <span className="block text-sm text-ink-3">Não aparece em &quot;Quem chamar hoje&quot;.</span>
              </span>
            </label>

            {/* Robô não responde este número (fornecedor, família, maquininha) */}
            {bloqueioEdit.carregado && (
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-surface-line p-3 text-sm text-ink">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                  checked={!!editForm.robo_bloqueado}
                  onChange={(event) => setEditForm({ ...editForm, robo_bloqueado: event.target.checked })}
                />
                <span>
                  <span className="block font-medium">Robô não responde este número</span>
                  <span className="block text-sm text-ink-3">Para quem não é cliente: fornecedor, família, maquininha. Você continua conversando normalmente.</span>
                </span>
              </label>
            )}

            {confirmDelete === editingContact?.id ? (
              <div className={`${RODAPE_JANELA} flex-wrap`}>
                <p className="w-full text-sm text-ink">
                  {saldosCredito[editingContact?.id] > 0
                    ? `Tem ${formatCurrency(saldosCredito[editingContact.id])} de crédito, que some junto. Excluir mesmo assim?`
                    : "Excluir este cliente? As vendas dele continuam em Vendas."}
                </p>
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(null)} className="h-11 flex-1 rounded-xl">
                  Não excluir
                </Button>
                <Button
                  type="button"
                  onClick={() => { setConfirmDelete(null); handleDelete(editingContact); }}
                  disabled={!!deletingContactId}
                  className="h-11 flex-1 rounded-xl bg-err text-white hover:bg-brand-dark"
                >
                  {deletingContactId ? "Excluindo..." : "Sim, excluir"}
                </Button>
              </div>
            ) : (
              <div className={RODAPE_JANELA}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmDelete(editingContact?.id)}
                  className="h-11 shrink-0 rounded-xl px-2 text-err hover:bg-err-soft hover:text-err"
                >
                  Excluir
                </Button>
                <Button type="submit" disabled={isSaving} className="h-11 min-w-0 flex-1 rounded-xl bg-brand text-base text-white hover:bg-brand-dark">
                  {isSaving ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            )}
          </form>
        </DialogContent>
      </Dialog>

      <CreditoClienteDialog
        contact={creditoContato}
        saldo={creditoContato ? saldosCredito[creditoContato.id] || 0 : 0}
        onOpenChange={(open) => { if (!open) setCreditoContato(null); }}
        onChanged={carregarSaldos}
      />
    </div>
  );
}
