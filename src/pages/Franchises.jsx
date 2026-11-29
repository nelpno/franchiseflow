import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Franchise, FranchiseConfiguration, DailyUniqueContact, User, FranchiseInvite, OnboardingChecklist, SystemSubscription, getConvitesStatus } from "@/entities/all";
import { statusDoConvite, normalizarEmailConvite, primeiroNome } from "@/lib/convitesStatus";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import { supabase } from "@/api/supabaseClient";
import { inviteFranchisee, staffInvite } from "@/api/functions";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { saveFiscalData } from "@/lib/saveFiscalData";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { toast } from "sonner";
import FranchiseForm from "@/components/franchises/FranchiseForm";
import { listarFranquias, invalidarFranquias } from "@/lib/franchisesCache";
import { Skeleton } from "@/components/ui/skeleton";
import {
  resumirExclusao,
  totalDeLinhas,
  separarUsuarios,
  limparStorageDaFranquia,
} from "@/lib/franchiseTeardown";
import { precisaSincronizarDocumento } from "@/lib/fiscalSync";
import SincronizarDocAsaasDialog from "@/components/franchises/SincronizarDocAsaasDialog";


/** Retorna nome legível da franquia: nome da loja (sem "Maxi Massas") ou cidade */
function getDisplayName(franchise) {
  if (!franchise) return "";
  if (franchise.name) {
    const clean = franchise.name.replace(/^Maxi\s*Massas\s*/i, "").trim();
    if (clean) return clean;
  }
  return franchise.city || "";
}

export default function Franchises() {
  const [franchises, setFranchises] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const mountedRef = useRef(true);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // Equipe section
  const [equipeOpen, setEquipeOpen] = useState(false);
  const [editingStaffRole, setEditingStaffRole] = useState(null); // { userId, currentRole }
  const [staffNewRole, setStaffNewRole] = useState("");
  const [deletingStaff, setDeletingStaff] = useState(null);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [addStaffEmail, setAddStaffEmail] = useState("");
  const [addStaffRole, setAddStaffRole] = useState("manager");
  const [isAddingStaff, setIsAddingStaff] = useState(false);

  // Permissions dialog
  const [editingPermissions, setEditingPermissions] = useState(null); // franchise object
  const [selectedUserIds, setSelectedUserIds] = useState({}); // { userId: [franchiseIds] }
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);

  // Invite
  const [invitingFranchise, setInvitingFranchise] = useState(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isSendingInvite, setIsSendingInvite] = useState(false);

  // Detail sheet
  const [selectedFranchise, setSelectedFranchise] = useState(null);

  // Edit fiscal data dialog
  const [editingFiscal, setEditingFiscal] = useState(null); // { franchise, config } | null
  const [isSavingFiscal, setIsSavingFiscal] = useState(false);

  // Delete franchise confirmation
  const [deletingFranchise, setDeletingFranchise] = useState(null);
  // Documento mudou numa franquia que já tem cliente ASAAS -> perguntar o que fazer lá.
  const [syncDocAsaas, setSyncDocAsaas] = useState(null);
  // Preflight da exclusão: o que a RPC diz que vai apagar (dry-run), ou o erro que ela deu.
  const [previewExclusao, setPreviewExclusao] = useState(null);
  const [erroPreview, setErroPreview] = useState(null);
  const [isDeletingFranchise, setIsDeletingFranchise] = useState(false);
  const [isDeletingStaff, setIsDeletingStaff] = useState(false);

  // Unlink user confirmation
  const [unlinkingUser, setUnlinkingUser] = useState(null); // { user, franchise }
  const [isUnlinking, setIsUnlinking] = useState(false);

  // Onboarding progress
  const [onboardingMap, setOnboardingMap] = useState({}); // { franchise_evo_id: { pct, status } }
  const [convitesMap, setConvitesMap] = useState({}); // { franchise_evo_id: linha de get_convites_status }

  useEffect(() => {
    mountedRef.current = true;
    loadData();
    return () => { mountedRef.current = false; };
  }, []);

  const loadData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    if (!silent) setLoadError(null);
    try {
      const todayStr = format(new Date(), "yyyy-MM-dd");
      const results = await Promise.allSettled([
        listarFranquias(),
        DailyUniqueContact.filter({ date: todayStr }),
        User.list(),
        User.me(),
        OnboardingChecklist.list("franchise_id", 200),
        getConvitesStatus(),
      ]);

      if (!mountedRef.current) return;

      const getValue = (r) => r.status === "fulfilled" ? r.value : [];
      const franchisesData = getValue(results[0]);
      const dailyContactsToday = getValue(results[1]);
      const usersData = getValue(results[2]);
      const currentUserData = results[3].status === "fulfilled" ? results[3].value : null;

      // Build onboarding progress map
      const onboardingData = getValue(results[4]);
      const obMap = {};
      onboardingData.forEach(ob => {
        if (ob.franchise_id) obMap[ob.franchise_id] = { pct: ob.completion_percentage || 0, status: ob.status };
      });
      setOnboardingMap(obMap);

      // Status do convite por unidade (evolution_instance_id), para o cartão (29/11/2026).
      const convMap = {};
      getValue(results[5]).forEach((c) => { if (c?.franchise_id) convMap[c.franchise_id] = c; });
      setConvitesMap(convMap);

      const failedQueries = results
        .map((r, i) => r.status === "rejected" ? ["franchises","contacts","users","currentUser","onboarding","convites"][i] : null)
        .filter(Boolean);
      if (failedQueries.length > 0) {
        console.warn("Queries parcialmente falharam:", failedQueries);
        toast.error(`Alguns dados não carregaram: ${failedQueries.join(", ")}`);
      }

      const franchisesWithContacts = franchisesData.map((f) => ({
        ...f,
        daily_unique_contacts: dailyContactsToday.filter(
          (c) => c.franchise_id === f.evolution_instance_id
        ).length,
      }));

      setFranchises(franchisesWithContacts);
      setUsers(usersData);
      if (currentUserData) setCurrentUser(currentUserData);
    } catch (error) {
      if (!mountedRef.current) return;
      console.error("Erro ao carregar dados:", error);
      setLoadError("Erro ao carregar franquias. Tente novamente.");
      toast.error("Erro ao carregar dados das franquias.");
      setFranchises([]);
      setUsers([]);
    }
    if (mountedRef.current) setIsLoading(false);
  };

  // --- Franchise CRUD ---

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Abre o detail sheet via query param ?id=<evolution_instance_id>&openSheet=1
  useEffect(() => {
    const id = searchParams.get("id");
    const openSheet = searchParams.get("openSheet");
    if (!id || openSheet !== "1") return;
    if (!franchises || franchises.length === 0) return;
    const match = franchises.find(
      (f) => f.evolution_instance_id === id || f.id === id
    );
    if (match) {
      setSelectedFranchise(match);
      setSearchParams({}, { replace: true });
    }
  }, [franchises, searchParams, setSearchParams]);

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
      // Etapa 1: Criar franquia (triggers populam config + 28 produtos — pode demorar)
      // billing_email e endereço de franchise_configurations gravados no passo 1b via saveFiscalData
      const { billing_email, ...franchiseCore } = franchiseData;
      const newFranchise = await Franchise.create({
        ...franchiseCore,
        name: franchiseCore.name || `MaxiMassas ${franchiseCore.city}`,
      });

      // Etapa 1b: Persistir billing_email (franchises) + endereço (franchise_configurations)
      // ⚠️ Mandar o endereço INTEIRO, não só cep/rua: o unit_address (endereço da ficha
      // do motorista) é montado a partir do que chega aqui. Enviando só cep+rua ele
      // nascia "Rua X - CEP", sem número/bairro/cidade — foi assim que as fichas de Leme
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
        // Não bloqueia — franqueado completa depois via onboarding ou AsaasSetupPanel.
        // Mas precisa AVISAR: antes só logava e a tela seguia como se tivesse dado tudo certo.
        toast.error(safeErrorMessage(addrErr, "A unidade foi criada, mas os dados fiscais não foram salvos. Complete no cadastro da unidade."));
      }

      // Franquia criada — fechar form e atualizar lista imediatamente
      setShowForm(false);
      setIsSubmitting(false);
      invalidarFranquias();
      loadData(true);

      if (!franchiseeEmail) {
        toast.success("Franquia criada com sucesso!");
        return;
      }

      // Etapa 2: Enviar convite em background (não bloqueia UI)
      toast.success("Franquia criada! Enviando convite...");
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
        toast.success(`Email de primeiro acesso enviado para ${franchiseeEmail}`);
      } catch (inviteError) {
        console.error("Erro ao enviar convite:", inviteError);
        toast.error(`Convite não enviado: ${safeErrorMessage(inviteError, "erro desconhecido")}. Reenvie manualmente.`);
      }
    } catch (error) {
      console.error("Erro ao criar franquia:", error);
      setIsSubmitting(false);
      const msg = safeErrorMessage(error, "Erro ao criar franquia.");
      if (error?.message?.includes("Tempo limite")) {
        toast.error("Tempo limite excedido ao criar franquia. A franquia pode ter sido criada — atualize a página para verificar.");
      } else {
        toast.error(msg);
      }
      invalidarFranquias();
      loadData(true); // Recarrega mesmo em caso de erro (franquia pode ter sido criada server-side)
    }
  };

  // Abrir edição de dados fiscais: carrega config (cep, street_address) e abre dialog
  const openEditFiscal = async (franchise) => {
    try {
      const configs = await FranchiseConfiguration.filter({
        franchise_evolution_instance_id: franchise.evolution_instance_id,
      });
      setEditingFiscal({ franchise, config: configs[0] || null });
    } catch (error) {
      console.error("Erro ao carregar config:", error);
      toast.error("Erro ao carregar dados da franquia.");
    }
  };

  const handleSaveFiscal = async (franchiseData, _email, addressExtras) => {
    if (!editingFiscal) return;
    setIsSavingFiscal(true);
    try {
      await saveFiscalData(
        editingFiscal.franchise.id,
        editingFiscal.franchise.evolution_instance_id,
        {
          billing_email: franchiseData.billing_email,
          cpf_cnpj: franchiseData.cpf_cnpj,
          address_number: franchiseData.address_number,
          address_complement: franchiseData.address_complement,
          neighborhood: franchiseData.neighborhood,
          state_uf: franchiseData.state_uf,
          city: franchiseData.city,
          cep: addressExtras?.cep,
          street_address: addressExtras?.street_address,
        }
      );
      // Nome da franquia + nome do franqueado (editáveis só na edição admin via allowNameEdit).
      const namePatch = {};
      if (franchiseData.name) namePatch.name = franchiseData.name;
      if (franchiseData.owner_name) namePatch.owner_name = franchiseData.owner_name;
      if (Object.keys(namePatch).length > 0) {
        await Franchise.update(editingFiscal.franchise.id, namePatch);
      }
      toast.success("Dados atualizados!");

      // Salvar no painel NUNCA propagou para o ASAAS — a NFe de Bragança e Cajamar saiu
      // semanas no CPF da pessoa física com o CNPJ já cadastrado aqui (09/09/2026).
      const docAntigo = editingFiscal.franchise.cpf_cnpj;
      const docNovo = franchiseData.cpf_cnpj;
      const franquiaSalva = editingFiscal.franchise;
      setEditingFiscal(null);
      invalidarFranquias();
      loadData(true);

      if (precisaSincronizarDocumento({ docAntigo, docNovo, temClienteAsaas: true })) {
        const subs = await SystemSubscription.filter(
          { franchise_id: franquiaSalva.evolution_instance_id },
          null,
          1
        );
        if (subs[0]?.asaas_customer_id) {
          setSyncDocAsaas({ franquia: franquiaSalva, docAntigo, docNovo });
        }
      }
      return;
    } catch (error) {
      console.error("Erro ao salvar dados fiscais:", error);
      toast.error(safeErrorMessage(error, "Erro ao salvar dados fiscais."));
    } finally {
      setIsSavingFiscal(false);
    }
  };

  // Roda o dry-run assim que o diálogo abre: mostra ao admin o que some e, principalmente,
  // prova que a exclusão vai passar antes de qualquer efeito irreversível.
  useEffect(() => {
    if (!deletingFranchise) {
      setPreviewExclusao(null);
      setErroPreview(null);
      return;
    }
    let ativo = true;
    setPreviewExclusao(null);
    setErroPreview(null);
    Franchise.deleteCascade(deletingFranchise.id, deletingFranchise.evolution_instance_id, { dryRun: true })
      .then((r) => ativo && setPreviewExclusao(r))
      .catch((e) => {
        console.error("Preflight da exclusão falhou:", e);
        if (ativo) setErroPreview(safeErrorMessage(e, "Não consegui conferir o que seria apagado."));
      });
    return () => {
      ativo = false;
    };
  }, [deletingFranchise]);

  const handleDeleteFranchise = async () => {
    if (!deletingFranchise) return;
    // O preflight (dry-run da RPC) tem de ter passado ANTES de tocar no ASAAS. É ele que
    // impede o estado meio-excluído: em 09/09/2026 a Cataguases teve a cobrança cancelada
    // e continuou viva, porque o cascade morreu depois do cancelamento.
    if (!previewExclusao) {
      toast.error("Espere a conferência terminar antes de excluir.");
      return;
    }
    setIsDeletingFranchise(true);
    const evoId = deletingFranchise.evolution_instance_id;
    const nome = getDisplayName(deletingFranchise);
    try {
      // Cancela a cobrança ASAAS ANTES de apagar (a linha some no cascade do banco, então
      // não dá pra cancelar depois). Aborta a exclusão se o cancelamento falhar — assim
      // nunca fica uma assinatura órfã cobrando uma franquia que não existe mais (Indaiatuba).
      const subRows = await SystemSubscription.filter({ franchise_id: evoId }, null, 1);
      if (subRows[0]?.asaas_subscription_id) {
        const { error: cancelErr } = await supabase.functions.invoke("asaas-billing", {
          body: { action: "cancel-subscription", franchise_id: evoId },
        });
        if (cancelErr) {
          toast.error(
            "Não consegui cancelar a cobrança no ASAAS — a franquia NÃO foi excluída. Cancele a cobrança no ASAAS e tente novamente."
          );
          setIsDeletingFranchise(false);
          return;
        }
      }

      const resumo = await Franchise.deleteCascade(deletingFranchise.id, evoId);

      // Storage não sai no cascade e o `evolution_instance_id` é derivado da CIDADE: uma
      // franquia nova em Cataguases recebe o mesmo id e herdaria o catálogo desta aqui
      // (o bot remonta a URL por path fixo). Falha aqui não desfaz a exclusão — avisa.
      const { falhas } = await limparStorageDaFranquia(supabase, evoId);

      const apagadas = separarUsuarios(resumo?.usuarios).apagados.length;
      toast.success(`${nome} excluída — ${totalDeLinhas(resumo?.tabelas)} registros e cobrança cancelada.`, {
        description: apagadas > 0 ? `${apagadas} conta(s) de acesso também foram apagadas.` : undefined,
      });
      if (falhas.length > 0) {
        toast.warning("Sobraram arquivos no armazenamento.", {
          description: `Apague à mão a pasta ${evoId}/ em: ${falhas.map((f) => f.bucket).join(", ")}.`,
          duration: 12000,
        });
      }
      // A instância do WhatsApp fica: apagá-la exige o token de admin do ZuckZapGo, que não
      // pode ir para o browser. Script: supabase/scripts/limpar-instancia-zuck.mjs
      toast.info("Falta apagar a instância do WhatsApp.", {
        description: `A instância "${evoId}" continua no ZuckZapGo — peça para o suporte removê-la.`,
        duration: 12000,
      });

      setDeletingFranchise(null);
      setSelectedFranchise(null);
      invalidarFranquias();
      loadData(true);
    } catch (error) {
      console.error("Erro ao excluir franquia:", error);
      toast.error(safeErrorMessage(error, "Erro ao excluir franquia."));
    } finally {
      setIsDeletingFranchise(false);
    }
  };

  // --- Staff (Equipe) ---

  const staffUsers = users.filter((u) => u.role === "admin" || u.role === "manager");
  const franchiseeUsers = users.filter((u) => u.role === "franchisee" || (!u.role));

  const handleUpdateStaffRole = async () => {
    if (!editingStaffRole || !staffNewRole) return;
    try {
      await User.update(editingStaffRole.userId, { role: staffNewRole });
      setUsers((prev) =>
        prev.map((u) => (u.id === editingStaffRole.userId ? { ...u, role: staffNewRole } : u))
      );
      toast.success("Cargo atualizado!");
      setEditingStaffRole(null);
      setStaffNewRole("");
    } catch (error) {
      console.error("Erro ao atualizar cargo:", error);
      toast.error("Erro ao atualizar cargo.");
    }
  };

  const handleDeleteStaff = async () => {
    if (!deletingStaff) return;
    setIsDeletingStaff(true);
    try {
      // RPC delete_user_complete: limpa notifications, audit_logs + deleta auth.users (cascadeia profile)
      const { error } = await supabase.rpc('delete_user_complete', { p_user_id: deletingStaff.id });
      if (error) throw error;
      setUsers((prev) => prev.filter((u) => u.id !== deletingStaff.id));
      toast.success("Usuário removido completamente.");
      setDeletingStaff(null);
    } catch (error) {
      console.error("Erro ao excluir usuário:", error);
      const msg = error?.message || "Erro ao excluir usuário.";
      if (msg.includes('admin')) toast.error("Apenas admins podem remover usuários.");
      else if (msg.includes('si mesmo')) toast.error("Você não pode remover a si mesmo.");
      else toast.error(msg);
    } finally {
      setIsDeletingStaff(false);
    }
  };

  const handleAddStaff = async () => {
    if (!addStaffEmail || isAddingStaff) return;
    setIsAddingStaff(true);
    try {
      // Procurar usuário existente pelo email
      const existingUser = users.find((u) => u.email === addStaffEmail);
      if (existingUser) {
        await User.update(existingUser.id, { role: addStaffRole });
        toast.success(`${existingUser.full_name || addStaffEmail} agora é ${addStaffRole === "admin" ? "Admin" : "Gerente"}`);
      } else {
        await staffInvite(addStaffEmail, addStaffRole);
        toast.success(`Convite enviado para ${addStaffEmail}. Ele receberá um email para criar a senha.`);
      }
      setShowAddStaff(false);
      setAddStaffEmail("");
      setAddStaffRole("manager");
      invalidarFranquias();
      loadData(true);
    } catch (error) {
      console.error("Erro ao adicionar membro:", error);
      if (error.message?.includes("duplicate") || error.message?.includes("already")) {
        toast.error("Este email já tem conta no sistema. Peça para ele fazer login primeiro.");
      } else {
        toast.error(safeErrorMessage(error, "Erro ao adicionar membro à equipe."));
      }
    } finally {
      setIsAddingStaff(false);
    }
  };

  const handleUnlinkUser = async () => {
    if (!unlinkingUser) return;
    const { user, franchise } = unlinkingUser;
    setIsUnlinking(true);
    try {
      const currentIds = user.managed_franchise_ids || [];
      const newIds = currentIds.filter(
        (id) => id !== franchise.id && id !== franchise.evolution_instance_id
      );

      if (newIds.length > 0) {
        // Ainda tem outras franquias — apenas atualizar
        await User.update(user.id, { managed_franchise_ids: newIds });
      } else {
        // Órfão — deletar usuário completamente
        const { error: rpcError } = await supabase.rpc('delete_user_complete', { p_user_id: user.id });
        if (rpcError) throw rpcError;
      }

      // Limpar franchise_invites para este email+franquia
      try {
        const invites = await FranchiseInvite.filter({
          franchise_id: franchise.evolution_instance_id,
        });
        const userInvites = invites.filter((inv) => normalizarEmailConvite(inv.email) === normalizarEmailConvite(user.email));
        for (const inv of userInvites) {
          await FranchiseInvite.delete(inv.id);
        }
      } catch (invErr) {
        console.warn("Erro ao limpar invites (não-crítico):", invErr);
      }

      toast.success(
        newIds.length > 0
          ? `${user.full_name || user.email} desvinculado de ${getDisplayName(franchise)}`
          : `${user.full_name || user.email} desvinculado e conta removida`
      );
      setUnlinkingUser(null);
      invalidarFranquias();
      loadData(true);
    } catch (error) {
      console.error("Erro ao desvincular:", error);
      toast.error(safeErrorMessage(error, "Erro ao desvincular usuário."));
    } finally {
      setIsUnlinking(false);
    }
  };

  const handleDeleteFranchiseQuick = (e, franchise) => {
    e.stopPropagation();
    setDeletingFranchise(franchise);
  };

  // --- Permissions ---

  const getLinkedUsers = (franchise) => {
    return users.filter((u) => {
      const ids = u.managed_franchise_ids || [];
      return ids.includes(franchise.id) || ids.includes(franchise.evolution_instance_id);
    });
  };

  const openPermissionsDialog = (franchise) => {
    setEditingPermissions(franchise);
    // Build initial state: which users have this franchise in their managed_franchise_ids
    const initial = {};
    users.forEach((u) => {
      if (u.role === "admin") return; // admins see everything
      const ids = u.managed_franchise_ids || [];
      const hasAccess = ids.includes(franchise.id) || ids.includes(franchise.evolution_instance_id);
      if (hasAccess) {
        initial[u.id] = true;
      }
    });
    setSelectedUserIds(initial);
  };

  const handleToggleUserPermission = (userId) => {
    setSelectedUserIds((prev) => ({
      ...prev,
      [userId]: !prev[userId],
    }));
  };

  const handleSavePermissions = async () => {
    if (!editingPermissions) return;
    setIsSavingPermissions(true);
    try {
      const franchiseInstanceId = editingPermissions.evolution_instance_id;

      // For each non-admin user, update their managed_franchise_ids
      for (const user of users) {
        if (user.role === "admin") continue;

        const currentIds = user.managed_franchise_ids || [];
        const hasAccess =
          currentIds.includes(editingPermissions.id) ||
          currentIds.includes(franchiseInstanceId);
        const shouldHaveAccess = !!selectedUserIds[user.id];

        if (hasAccess && !shouldHaveAccess) {
          // Remove access
          const newIds = currentIds.filter(
            (id) => id !== editingPermissions.id && id !== franchiseInstanceId
          );
          await User.update(user.id, { managed_franchise_ids: newIds });
        } else if (!hasAccess && shouldHaveAccess) {
          // Add access (use evolution_instance_id)
          const newIds = [...currentIds, franchiseInstanceId];
          await User.update(user.id, { managed_franchise_ids: newIds });
        }
      }

      toast.success("Permissões atualizadas!");
      setEditingPermissions(null);
      invalidarFranquias();
      loadData(true);
    } catch (error) {
      console.error("Erro ao salvar permissões:", error);
      toast.error("Erro ao salvar permissões.");
    }
    setIsSavingPermissions(false);
  };

  // --- Invite ---

  const handleSendInvite = async () => {
    if (!invitingFranchise || !inviteEmail) return;
    setIsSendingInvite(true);
    try {
      // Cria convite no banco (via entity — timeout de escrita + detecção de RLS)
      try {
        await FranchiseInvite.create({
          franchise_id: invitingFranchise.evolution_instance_id,
          email: normalizarEmailConvite(inviteEmail),
          status: "pending",
        });
      } catch (createErr) {
        // Constraint de duplicata (23505) = convite já existe, prosseguir com reenvio
        const isDuplicate = createErr?.code === "23505" || createErr?.message?.includes("duplicate");
        if (!isDuplicate) throw createErr;
      }

      // Fechar modal imediatamente
      const emailToInvite = normalizarEmailConvite(inviteEmail);
      const extraConvite = { nome: primeiroNome(invitingFranchise.owner_name), unidade: nomeDaUnidade(invitingFranchise) };
      setInvitingFranchise(null);
      setInviteEmail("");
      setIsSendingInvite(false);
      toast.success("Convite registrado! Enviando email...");

      // Atualiza lista para refletir o novo convite
      invalidarFranquias();
      loadData(true);

      // Dispara convite n8n em background (não bloqueia UI)
      inviteFranchisee(emailToInvite, extraConvite).then(() => {
        toast.success(`Email de primeiro acesso enviado para ${emailToInvite}`);
      }).catch(() => {
        toast.error("Convite salvo, mas email pode não ter sido enviado. Reenvie se necessário.");
      });
      return;
    } catch (error) {
      console.error("Erro ao enviar convite:", error);
      toast.error(safeErrorMessage(error, "Erro ao enviar convite."));
    }
    setIsSendingInvite(false);
  };

  // --- Helpers ---

  const getStatusColor = (status) => {
    switch (status) {
      case "active":
        return "bg-brand/10 text-brand";
      case "inactive":
        return "bg-gray-100 text-gray-800";
      case "suspended":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case "active":
        return "Ativa";
      case "inactive":
        return "Inativa";
      case "suspended":
        return "Suspensa";
      default:
        return "Desconhecido";
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case "admin":
        return (
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-brand/10 text-brand">
            Admin
          </span>
        );
      case "manager":
        // Texto sobre dourado usa gold-ink (6,44:1) — gold puro como texto e 2,10:1, reprova AA.
        return (
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-brand-gold/15 text-brand-gold-ink">
            Gerente
          </span>
        );
      case "franchisee":
        return (
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-brand/10 text-brand">
            Franqueado
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-gray-100 text-gray-600">
            {role || "Sem role"}
          </span>
        );
    }
  };

  return (
    <div className="p-4 md:p-8 bg-surface">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6 sm:mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-plus-jakarta text-ink">Franqueados</h1>
            <p className="text-sm sm:text-base text-ink-2 mt-1">Gerencie franquias, equipe e permissões</p>
          </div>
          {(currentUser?.role === "admin" || currentUser?.role === "manager") && (
            <Button
              onClick={() => setShowForm(true)}
              className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 self-start sm:self-auto"
            >
              <MaterialIcon icon="add" size={16} className="mr-2" />
              Nova Franquia
            </Button>
          )}
        </div>

        {/* Equipe Section (Collapsible) */}
        {isStaff && !isLoading && (
          <Collapsible open={equipeOpen} onOpenChange={setEquipeOpen} className="mb-8">
            <Card className="bg-white rounded-2xl shadow-sm border border-ink-shadow/5">
              <CollapsibleTrigger asChild>
                <button className="w-full px-6 py-4 flex items-center justify-between hover:bg-surface/50 transition-colors rounded-2xl">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-brand-gold/15 rounded-lg flex items-center justify-center">
                      <MaterialIcon icon="shield_person" size={18} className="text-[#8a7023]" />
                    </div>
                    <div className="text-left">
                      <h2 className="text-base font-bold font-plus-jakarta text-ink">
                        Equipe
                      </h2>
                      <p className="text-xs text-ink-2">
                        {staffUsers.length} {staffUsers.length === 1 ? "membro" : "membros"} (admins e gerentes)
                      </p>
                    </div>
                  </div>
                  <MaterialIcon
                    icon={equipeOpen ? "expand_less" : "expand_more"}
                    size={20}
                    className="text-ink-2"
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="px-6 pb-5 border-t border-ink-shadow/5">
                  <div className="mt-4 space-y-3">
                    <div className="flex justify-end mb-2">
                      <Button
                        size="sm"
                        className="bg-brand-gold hover:bg-[#b8941f] text-white font-bold rounded-xl text-xs h-8"
                        onClick={() => setShowAddStaff(true)}
                      >
                        <MaterialIcon icon="person_add" size={14} className="mr-1" />
                        Adicionar Membro
                      </Button>
                    </div>
                    {staffUsers.length === 0 ? (
                      <p className="text-sm text-ink-2 py-4 text-center">Nenhum membro na equipe</p>
                    ) : (
                      staffUsers.map((staff) => (
                        <div
                          key={staff.id}
                          className="flex items-center justify-between p-3 rounded-xl bg-surface border border-ink-shadow/5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-brand-gold-ink flex items-center justify-center text-white font-bold text-xs shrink-0">
                              {staff.full_name?.charAt(0).toUpperCase() || "?"}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-ink truncate">
                                  {staff.full_name || "Sem nome"}
                                </p>
                                {getRoleBadge(staff.role)}
                              </div>
                              <p className="text-xs text-ink-2 truncate">{staff.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 ml-3 shrink-0">
                            {staff.id !== currentUser?.id && currentUser?.role === "admin" && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 text-ink-2 hover:text-ink hover:bg-white"
                                  onClick={() => {
                                    setEditingStaffRole({ userId: staff.id, currentRole: staff.role });
                                    setStaffNewRole(staff.role);
                                  }}
                                  title="Editar cargo"
                                >
                                  <MaterialIcon icon="edit" size={16} />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50"
                                  onClick={() => setDeletingStaff(staff)}
                                  title="Remover"
                                >
                                  <MaterialIcon icon="delete" size={16} />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        )}

        {/* Franchise Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            [...Array(6)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader className="pb-3">
                  <div className="h-6 bg-slate-200 rounded w-3/4"></div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="h-4 bg-slate-200 rounded w-full"></div>
                    <div className="h-4 bg-slate-200 rounded w-5/6"></div>
                    <div className="h-4 bg-slate-200 rounded w-4/6"></div>
                  </div>
                </CardContent>
              </Card>
            ))
          ) : loadError ? (
            <div className="col-span-full flex flex-col items-center justify-center py-16 gap-3">
              <MaterialIcon icon="cloud_off" className="text-5xl text-ink-3" />
              <p className="text-ink-2 text-center">{loadError}</p>
              <Button variant="outline" onClick={loadData} className="mt-2">
                <MaterialIcon icon="refresh" className="mr-2 text-lg" />
                Tentar novamente
              </Button>
            </div>
          ) : (
            franchises.map((franchise) => {
              const linked = getLinkedUsers(franchise);
              return (
                <Card
                  key={franchise.id}
                  className="bg-white rounded-2xl shadow-sm border border-ink-shadow/5 hover:shadow-lg transition-all duration-300 cursor-pointer"
                  onClick={() => setSelectedFranchise(franchise)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-xl font-bold font-plus-jakarta text-ink">
                        {getDisplayName(franchise)}
                      </CardTitle>
                      <Badge className={getStatusColor(franchise.status)}>
                        <MaterialIcon icon="monitoring" size={12} className="mr-1" />
                        {getStatusText(franchise.status)}
                      </Badge>
                    </div>
                    {franchise.name && (
                      <p className="text-sm text-ink-2 mt-1">
                        <MaterialIcon icon="location_on" size={14} className="inline mr-1 align-text-bottom" />
                        {franchise.city}
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-3 text-ink-2">
                      <MaterialIcon icon="person" size={16} />
                      <span className="text-sm">{franchise.owner_name}</span>
                    </div>
                    {franchise.phone_number && (
                      <div className="flex items-center gap-3 text-ink-2">
                        <MaterialIcon icon="phone" size={16} />
                        <span className="text-sm">{franchise.phone_number}</span>
                      </div>
                    )}

                    {/* Onboarding Progress — só mostra enquanto não aprovado */}
                    {(() => {
                      const ob = onboardingMap[franchise.evolution_instance_id];
                      if (!ob || ob.status === "approved") return null;
                      const pct = ob.pct;
                      return (
                        <div className="flex items-center gap-2">
                          <MaterialIcon icon="school" size={14} className="text-brand-gold" />
                          <div className="flex-1 h-1.5 bg-ink-shadow/5 rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-brand-gold" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-semibold text-brand-gold-ink">{pct}%</span>
                        </div>
                      );
                    })()}

                    {/* Linked Users */}
                    <div className="pt-3 border-t border-ink-shadow/5">
                      {linked.length > 0 ? (
                        <div className="space-y-2">
                          {linked.map((u) => (
                            <div key={u.id} className="flex items-center justify-between">
                              <div className="flex items-center gap-2 min-w-0">
                                <MaterialIcon icon="account_circle" size={14} className="text-ink-2" />
                                <span className="text-xs text-ink-2 truncate">{u.email}</span>
                                {getRoleBadge(u.role)}
                              </div>
                              {currentUser?.role === "admin" && u.role === "franchisee" && (
                                <button
                                  className="text-ink-4 hover:text-brand transition-colors ml-2 shrink-0"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUnlinkingUser({ user: u, franchise });
                                  }}
                                  title="Desvincular"
                                >
                                  <MaterialIcon icon="link_off" size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-brand-gold-ink">
                          <MaterialIcon icon="warning" size={14} />
                          <span className="text-xs font-medium">Sem usuário vinculado</span>
                        </div>
                      )}
                      {(() => {
                        // Status do convite enquanto a unidade não fez o 1º pedido (29/11/2026).
                        const st = statusDoConvite(convitesMap[franchise.evolution_instance_id]);
                        if (!st || (st.tom === "ok" && onboardingMap[franchise.evolution_instance_id]?.status === "approved")) return null;
                        const cor = st.tom === "alerta" ? "text-brand" : st.tom === "ok" ? "text-ok-ink" : "text-ink-3";
                        return (
                          <div className={`mt-2 flex items-start gap-1.5 text-xs font-medium ${cor}`}>
                            <MaterialIcon icon={st.tom === "alerta" ? "schedule" : st.tom === "ok" ? "check_circle" : "mail"} size={14} className="shrink-0 mt-px" />
                            <span className="min-w-0">{st.texto}</span>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Action buttons */}
                    {isStaff && (
                      <div className="pt-3 border-t border-ink-shadow/5 flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-8 rounded-lg border-ink-shadow/10"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInvitingFranchise(franchise);
                            // Reenviar sem redigitar: e-mail do último convite ou o de cobrança.
                            setInviteEmail(convitesMap[franchise.evolution_instance_id]?.email || franchise.billing_email || "");
                          }}
                        >
                          <MaterialIcon icon="mail" size={14} className="mr-1" />
                          Convidar
                        </Button>
                        {currentUser?.role === "admin" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs h-8 rounded-lg text-brand hover:bg-brand/10"
                            onClick={(e) => handleDeleteFranchiseQuick(e, franchise)}
                          >
                            <MaterialIcon icon="delete" size={14} />
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* Empty state */}
        {!isLoading && franchises.length === 0 && (
          <div className="text-center py-16">
            <div className="w-24 h-24 bg-brand/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <MaterialIcon icon="store" size={48} className="text-brand/40" />
            </div>
            <h3 className="text-xl font-semibold text-ink mb-2">Nenhuma franquia cadastrada</h3>
            {isStaff ? (
              <>
                <p className="text-ink-2 mb-6">Comece adicionando sua primeira franquia ao sistema</p>
                <Button
                  onClick={() => setShowForm(true)}
                  className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl"
                >
                  <MaterialIcon icon="add" size={16} className="mr-2" />
                  Adicionar Franquia
                </Button>
              </>
            ) : (
              <p className="text-ink-2 mb-6">Contate um administrador para adicionar novas franquias.</p>
            )}
          </div>
        )}

        {/* ===== DIALOGS & SHEETS ===== */}

        {/* New Franchise Form Modal */}
        {showForm && isStaff && (
          <FranchiseForm
            onSubmit={handleCreateFranchise}
            onCancel={() => setShowForm(false)}
            isSubmitting={isSubmitting}
          />
        )}

        {/* Edit Fiscal Data Dialog */}
        <Dialog
          open={!!editingFiscal}
          onOpenChange={(open) => {
            if (!open && !isSavingFiscal) setEditingFiscal(null);
          }}
        >
          <DialogContent className="max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain p-0">
            {editingFiscal && (() => {
              const f = editingFiscal.franchise;
              const c = editingFiscal.config;
              return (
                <div>
                  <DialogHeader className="sr-only">
                    <DialogTitle>Editar dados fiscais de {getDisplayName(f)}</DialogTitle>
                  </DialogHeader>
                  <div className="px-5 pt-4 pb-3 bg-amber-50 border-b border-amber-200 flex items-start gap-2">
                    <MaterialIcon icon="info" size={18} className="text-amber-700 mt-0.5 shrink-0" />
                    <div className="text-xs text-amber-800">
                      <p className="font-semibold">ASAAS não é sincronizado automaticamente.</p>
                      <p>Se esta franquia já tem assinatura ativa, após salvar vá em <strong>Financeiro → Mensalidades</strong> e clique em <strong>Criar</strong> novamente para atualizar os dados na cobrança.</p>
                    </div>
                  </div>
                  <FranchiseForm
                    mode="fiscal-only"
                    allowNameEdit
                    initialData={{
                      name: f.name,
                      owner_name: f.owner_name,
                      city: f.city,
                      status: f.status,
                      billing_email: f.billing_email,
                      cpf_cnpj: f.cpf_cnpj,
                      cep: c?.cep,
                      street_address: c?.street_address,
                      address_number: f.address_number,
                      address_complement: f.address_complement,
                      neighborhood: f.neighborhood,
                      state_uf: f.state_uf,
                    }}
                    onSubmit={handleSaveFiscal}
                    onCancel={isSavingFiscal ? undefined : () => setEditingFiscal(null)}
                    isSubmitting={isSavingFiscal}
                  />
                </div>
              );
            })()}
          </DialogContent>
        </Dialog>

        {/* Edit Staff Role Dialog */}
        <Dialog
          open={!!editingStaffRole}
          onOpenChange={(open) => {
            if (!open) {
              setEditingStaffRole(null);
              setStaffNewRole("");
            }
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
                <MaterialIcon icon="edit" size={20} />
                Alterar Cargo
              </DialogTitle>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-ink-2">Novo cargo</Label>
                <Select value={staffNewRole} onValueChange={setStaffNewRole}>
                  <SelectTrigger className="bg-surface-line border-none rounded-xl">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Administrador</SelectItem>
                    <SelectItem value="manager">Gerente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingStaffRole(null);
                    setStaffNewRole("");
                  }}
                  className="rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleUpdateStaffRole}
                  disabled={!staffNewRole}
                  className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl"
                >
                  Salvar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Staff Confirmation Dialog */}
        <Dialog
          open={!!deletingStaff}
          onOpenChange={(open) => {
            if (!open) setDeletingStaff(null);
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-red-600">
                <MaterialIcon icon="warning" size={20} />
                Confirmar Exclusão
              </DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-ink-2">
                Tem certeza que deseja excluir o usuário{" "}
                <strong>{deletingStaff?.full_name}</strong>? Esta ação não pode ser desfeita.
              </p>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={() => setDeletingStaff(null)} disabled={isDeletingStaff} className="rounded-xl">
                  Cancelar
                </Button>
                <Button
                  onClick={handleDeleteStaff}
                  disabled={isDeletingStaff}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl min-w-[100px]"
                >
                  {isDeletingStaff ? "Excluindo..." : "Excluir"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Franchise Confirmation Dialog */}
        <Dialog
          open={!!deletingFranchise}
          onOpenChange={(open) => {
            if (!open) setDeletingFranchise(null);
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-red-600">
                <MaterialIcon icon="warning" size={20} />
                Excluir Franquia
              </DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-ink-2">
                Tem certeza que deseja excluir a franquia de{" "}
                <strong>{getDisplayName(deletingFranchise)}</strong>? Esta ação não pode ser desfeita.
              </p>

              {/* O que some. Conferido no banco antes de qualquer efeito. */}
              {!previewExclusao && !erroPreview && (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-16 w-full" />
                </div>
              )}

              {erroPreview && (
                <div className="mt-4 rounded-xl border border-err/30 bg-err/5 p-3">
                  <p className="text-sm font-bold text-err">Não dá para excluir agora</p>
                  <p className="text-sm text-ink-2 mt-1">{erroPreview}</p>
                  <p className="text-xs text-ink-3 mt-2">
                    Nada foi alterado — nem no painel, nem na cobrança.
                  </p>
                </div>
              )}

              {previewExclusao && (
                <div className="mt-4 space-y-3">
                  <div className="rounded-xl bg-surface-2 p-3">
                    <p className="text-sm font-bold text-ink">
                      Vão ser apagados {totalDeLinhas(previewExclusao.tabelas).toLocaleString("pt-BR")} registros
                    </p>
                    <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                      {resumirExclusao(previewExclusao.tabelas).map((item) => (
                        <li key={item.tabela} className="text-sm text-ink-2 flex justify-between gap-2">
                          <span className="truncate">{item.rotulo}</span>
                          <span className="font-bold text-ink tabular-nums">
                            {item.quantidade.toLocaleString("pt-BR")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {separarUsuarios(previewExclusao.usuarios).apagados.length > 0 && (
                    <div className="rounded-xl border border-warn/40 bg-warn/10 p-3">
                      <p className="text-sm font-bold text-ink flex items-center gap-1">
                        <MaterialIcon icon="person_remove" size={16} />
                        Estas contas de acesso serão apagadas
                      </p>
                      <p className="text-sm text-ink-2 mt-1">
                        {separarUsuarios(previewExclusao.usuarios)
                          .apagados.map((u) => u.nome)
                          .join(", ")}{" "}
                        — não têm outra unidade. Vão precisar de convite novo.
                      </p>
                    </div>
                  )}

                  <p className="text-xs text-ink-3">
                    Também cancela a cobrança no ASAAS e apaga os arquivos da unidade. A instância do
                    WhatsApp ({deletingFranchise?.evolution_instance_id}) precisa ser removida à parte.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={() => setDeletingFranchise(null)} disabled={isDeletingFranchise} className="rounded-xl">
                  Cancelar
                </Button>
                <Button
                  onClick={handleDeleteFranchise}
                  disabled={isDeletingFranchise || !previewExclusao}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl min-w-[100px]"
                >
                  {isDeletingFranchise ? "Excluindo..." : previewExclusao ? "Excluir" : "Conferindo..."}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {syncDocAsaas && (
          <SincronizarDocAsaasDialog
            franquia={syncDocAsaas.franquia}
            docAntigo={syncDocAsaas.docAntigo}
            docNovo={syncDocAsaas.docNovo}
            onClose={() => setSyncDocAsaas(null)}
          />
        )}

        {/* Unlink User Confirmation Dialog */}
        <Dialog
          open={!!unlinkingUser}
          onOpenChange={(open) => {
            if (!open && !isUnlinking) setUnlinkingUser(null);
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-brand">
                <MaterialIcon icon="link_off" size={20} />
                Desvincular Usuário
              </DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-ink-2">
                Deseja desvincular{" "}
                <strong>{unlinkingUser?.user?.full_name || unlinkingUser?.user?.email}</strong> de{" "}
                <strong>{getDisplayName(unlinkingUser?.franchise)}</strong>?
              </p>
              {(() => {
                if (!unlinkingUser) return null;
                const currentIds = unlinkingUser.user.managed_franchise_ids || [];
                const remaining = currentIds.filter(
                  (id) => id !== unlinkingUser.franchise.id && id !== unlinkingUser.franchise.evolution_instance_id
                );
                if (remaining.length === 0) {
                  return (
                    <p className="text-xs text-brand mt-2 flex items-start gap-1.5">
                      <MaterialIcon icon="warning" size={14} className="shrink-0 mt-0.5" />
                      Este usuário não tem outras franquias e será removido do sistema.
                    </p>
                  );
                }
                return null;
              })()}
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={() => setUnlinkingUser(null)} disabled={isUnlinking} className="rounded-xl">
                  Cancelar
                </Button>
                <Button
                  onClick={handleUnlinkUser}
                  disabled={isUnlinking}
                  className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl min-w-[120px]"
                >
                  {isUnlinking ? "Desvinculando..." : "Desvincular"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Permissions Dialog */}
        <Dialog
          open={!!editingPermissions}
          onOpenChange={(open) => {
            if (!open) setEditingPermissions(null);
          }}
        >
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
                <MaterialIcon icon="settings" size={20} />
                Permissões - {getDisplayName(editingPermissions)}
              </DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-ink-2 mb-4">
                Selecione quais usuários podem gerenciar esta franquia:
              </p>
              <div className="space-y-3 max-h-60 overflow-y-auto">
                {users
                  .filter((u) => u.role !== "admin")
                  .map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center space-x-3 p-3 rounded-xl bg-surface border border-ink-shadow/5"
                    >
                      <Checkbox
                        id={`perm-user-${user.id}`}
                        checked={!!selectedUserIds[user.id]}
                        onCheckedChange={() => handleToggleUserPermission(user.id)}
                      />
                      <label
                        htmlFor={`perm-user-${user.id}`}
                        className="flex-1 text-sm font-medium cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-ink">{user.full_name || "Sem nome"}</p>
                          {getRoleBadge(user.role)}
                        </div>
                        <p className="text-ink-2 text-xs">{user.email}</p>
                      </label>
                    </div>
                  ))}
                {users.filter((u) => u.role !== "admin").length === 0 && (
                  <p className="text-sm text-ink-2 text-center py-4">
                    Nenhum usuário disponível (exceto admins)
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setEditingPermissions(null)}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleSavePermissions}
                disabled={isSavingPermissions}
                className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl"
              >
                <MaterialIcon icon="save" size={16} className="mr-2" />
                {isSavingPermissions ? "Salvando..." : "Salvar Permissões"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Invite Dialog */}
        <Dialog
          open={!!invitingFranchise}
          onOpenChange={(open) => {
            if (!open) {
              setInvitingFranchise(null);
              setInviteEmail("");
            }
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
                <MaterialIcon icon="mail" size={20} />
                Convidar - {getDisplayName(invitingFranchise)}
              </DialogTitle>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-ink-2">Email do franqueado</Label>
                <Input
                  type="email"
                  placeholder="email@exemplo.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="bg-surface-line border-none rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setInvitingFranchise(null);
                    setInviteEmail("");
                  }}
                  className="rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleSendInvite}
                  disabled={!inviteEmail || isSendingInvite}
                  className="bg-brand hover:bg-brand-dark text-white font-bold rounded-xl"
                >
                  <MaterialIcon icon="send" size={16} className="mr-2" />
                  {isSendingInvite ? "Enviando..." : "Enviar Convite"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Add Staff Dialog */}
        <Dialog open={showAddStaff} onOpenChange={setShowAddStaff}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
                <MaterialIcon icon="person_add" size={20} className="text-brand-gold" />
                Adicionar Membro à Equipe
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-2">
              <div>
                <Label className="text-ink">Email do usuário</Label>
                <Input
                  type="email"
                  placeholder="email@exemplo.com"
                  value={addStaffEmail}
                  onChange={(e) => setAddStaffEmail(e.target.value)}
                  className="mt-1 bg-surface-line border-none rounded-xl"
                />
                <p className="text-xs text-ink-2 mt-1">Se não tiver conta, enviaremos um convite por email</p>
              </div>
              <div>
                <Label className="text-ink">Cargo</Label>
                <Select value={addStaffRole} onValueChange={setAddStaffRole}>
                  <SelectTrigger className="mt-1 bg-surface-line border-none rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin — acesso total</SelectItem>
                    <SelectItem value="manager">Gerente — visualiza tudo, sem excluir</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowAddStaff(false)} className="rounded-xl">
                  Cancelar
                </Button>
                <Button
                  onClick={handleAddStaff}
                  disabled={!addStaffEmail || isAddingStaff}
                  className="bg-brand-gold hover:bg-[#b8941f] text-white font-bold rounded-xl"
                >
                  <MaterialIcon icon={isAddingStaff ? "hourglass_empty" : "person_add"} size={16} className="mr-2" />
                  {isAddingStaff ? "Enviando..." : "Adicionar"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Franchise Detail Sheet */}
        <Sheet
          open={!!selectedFranchise}
          onOpenChange={(open) => {
            if (!open) setSelectedFranchise(null);
          }}
        >
          <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto bg-white">
            <SheetHeader className="mb-6">
              <SheetTitle className="text-xl font-bold font-plus-jakarta text-ink flex items-center gap-2">
                <MaterialIcon icon="store" size={22} className="text-brand" />
                {getDisplayName(selectedFranchise)}
              </SheetTitle>
              <SheetDescription className="text-ink-2">
                Detalhes da franquia e usuários vinculados
              </SheetDescription>
            </SheetHeader>

            {selectedFranchise && (
              <div className="space-y-6">
                {/* Status */}
                <div className="flex items-center gap-2">
                  <Badge className={getStatusColor(selectedFranchise.status)}>
                    {getStatusText(selectedFranchise.status)}
                  </Badge>
                  {selectedFranchise.evolution_instance_id && (
                    <span className="text-[10px] font-mono text-ink-2 bg-surface px-2 py-0.5 rounded">
                      {selectedFranchise.evolution_instance_id}
                    </span>
                  )}
                </div>

                {/* Dados */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-ink-2 uppercase tracking-wider">
                    Dados da Franquia
                  </h3>
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 text-ink-2">
                      <MaterialIcon icon="person" size={16} />
                      <span className="text-sm">{selectedFranchise.owner_name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-ink-2">
                      <MaterialIcon icon="location_on" size={16} />
                      <span className="text-sm">{selectedFranchise.city}</span>
                    </div>
                    {selectedFranchise.phone_number && (
                      <div className="flex items-center gap-3 text-ink-2">
                        <MaterialIcon icon="phone" size={16} />
                        <span className="text-sm">{selectedFranchise.phone_number}</span>
                      </div>
                    )}
                    {selectedFranchise.name && selectedFranchise.name !== selectedFranchise.city && (
                      <div className="flex items-center gap-3 text-ink-2">
                        <MaterialIcon icon="apartment" size={16} />
                        <span className="text-sm">{selectedFranchise.name}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Linked Users */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-ink-2 uppercase tracking-wider">
                    Usuários Vinculados
                  </h3>
                  {(() => {
                    const linked = getLinkedUsers(selectedFranchise);
                    if (linked.length === 0) {
                      return (
                        <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
                          <MaterialIcon icon="warning" size={16} className="text-amber-600" />
                          <span className="text-sm text-amber-700">Nenhum usuário vinculado a esta franquia</span>
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        {linked.map((u) => (
                          <div
                            key={u.id}
                            className="flex items-center gap-3 p-3 rounded-xl bg-surface border border-ink-shadow/5"
                          >
                            <div className="w-8 h-8 rounded-full bg-[#f2e7e7] flex items-center justify-center shrink-0">
                              <MaterialIcon icon="account_circle" size={16} className="text-ink-2" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-ink truncate">
                                  {u.full_name || "Sem nome"}
                                </p>
                                {getRoleBadge(u.role)}
                              </div>
                              <p className="text-xs text-ink-2 truncate">{u.email}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Onboarding */}
                <div className="space-y-3 pt-4 border-t border-ink-shadow/5">
                  {(() => {
                    const ob = onboardingMap[selectedFranchise.evolution_instance_id];
                    const isApproved = ob?.status === "approved";
                    const pct = isApproved ? 100 : (ob?.pct ?? 0);
                    return (
                      <>
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-ink-2 uppercase tracking-wider">
                            Onboarding
                          </h3>
                          <span className="text-sm font-semibold text-ink-2">
                            {isApproved ? "Concluído" : `${pct}%`}
                          </span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2">
                          <div
                            className="h-2 rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: isApproved ? '#16a34a' : '#b91c1c',
                            }}
                          />
                        </div>
                      </>
                    );
                  })()}
                  <Button
                    variant="outline"
                    className="w-full rounded-xl border-ink-shadow/10"
                    onClick={() => {
                      setSelectedFranchise(null);
                      navigate(`/Onboarding?franchise=${selectedFranchise.evolution_instance_id}`);
                    }}
                  >
                    <MaterialIcon icon="checklist" size={16} className="mr-2" />
                    Ver Onboarding
                  </Button>
                </div>

                {/* Actions */}
                {currentUser?.role === "admin" && (
                  <div className="space-y-3 pt-4 border-t border-ink-shadow/5">
                    <Button
                      className="w-full bg-brand-gold hover:bg-[#b8941f] text-white font-bold rounded-xl"
                      onClick={() => {
                        setSelectedFranchise(null);
                        openEditFiscal(selectedFranchise);
                      }}
                    >
                      <MaterialIcon icon="receipt_long" size={16} className="mr-2" />
                      Editar dados fiscais
                    </Button>
                    <Button
                      className="w-full bg-brand hover:bg-brand-dark text-white font-bold rounded-xl"
                      onClick={() => {
                        openPermissionsDialog(selectedFranchise);
                      }}
                    >
                      <MaterialIcon icon="settings" size={16} className="mr-2" />
                      Editar Permissões
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full rounded-xl border-ink-shadow/10"
                      onClick={() => {
                        setInvitingFranchise(selectedFranchise);
                        setInviteEmail("");
                      }}
                    >
                      <MaterialIcon icon="mail" size={16} className="mr-2" />
                      Convidar Franqueado
                    </Button>
                    {currentUser?.role === "admin" && (
                      <Button
                        variant="ghost"
                        className="w-full text-red-500 hover:text-red-700 hover:bg-red-50 rounded-xl"
                        onClick={() => {
                          setDeletingFranchise(selectedFranchise);
                        }}
                      >
                        <MaterialIcon icon="delete" size={16} className="mr-2" />
                        Excluir Franquia
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
