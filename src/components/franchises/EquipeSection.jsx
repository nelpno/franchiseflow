// Equipe da Maxi (administradores e gerentes), recolhida no pé de Unidades. Só o administrador vê; as contas só são
// lidas quando a seção abre.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/api/supabaseClient";
import { User } from "@/entities/all";
import { staffInvite } from "@/api/functions";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import RoleBadge from "./RoleBadge";

const BOTAO_ICONE = "inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white";

const CHAVE_PERFIS = ["perfis"];

export default function EquipeSection({ currentUser }) {
  const [aberta, setAberta] = useState(false);
  const queryClient = useQueryClient();
  const perfis = useQuery({ queryKey: CHAVE_PERFIS, queryFn: () => User.list(), enabled: aberta, staleTime: 60 * 1000 });
  const users = perfis.data || [];
  const recarregar = () => queryClient.invalidateQueries({ queryKey: CHAVE_PERFIS });
  const [editando, setEditando] = useState(null); // { userId }
  const [novoCargo, setNovoCargo] = useState("");
  const [excluir, setExcluir] = useState(null);
  const [excluindo, setExcluindo] = useState(false);
  const [adicionando, setAdicionando] = useState(false);
  const [email, setEmail] = useState("");
  const [cargo, setCargo] = useState("manager");
  const [enviando, setEnviando] = useState(false);

  const equipe = users.filter((u) => u.role === "admin" || u.role === "manager");

  const fecharEdicao = () => { setEditando(null); setNovoCargo(""); };

  const salvarCargo = async () => {
    if (!editando || !novoCargo) return;
    try {
      await User.update(editando.userId, { role: novoCargo });
      recarregar();
      toast.success("Cargo atualizado!");
      fecharEdicao();
    } catch (error) {
      console.error("Erro ao atualizar cargo:", error);
      toast.error("Erro ao atualizar cargo.");
    }
  };

  const remover = async () => {
    if (!excluir) return;
    setExcluindo(true);
    try {
      // RPC delete_user_complete: limpa notifications, audit_logs + deleta auth.users (cascadeia profile)
      const { error } = await supabase.rpc("delete_user_complete", { p_user_id: excluir.id });
      if (error) throw error;
      recarregar();
      toast.success("Usuário removido completamente.");
      setExcluir(null);
    } catch (error) {
      console.error("Erro ao excluir usuário:", error);
      const msg = error?.message || "Erro ao excluir usuário.";
      if (msg.includes("admin")) toast.error("Apenas admins podem remover usuários.");
      else if (msg.includes("si mesmo")) toast.error("Você não pode remover a si mesmo.");
      else toast.error(safeErrorMessage(error, "Erro ao excluir usuário."));
    } finally {
      setExcluindo(false);
    }
  };

  const adicionar = async () => {
    if (!email || enviando) return;
    setEnviando(true);
    try {
      const existente = users.find((u) => String(u.email || "").toLowerCase() === email.trim().toLowerCase());
      if (existente) {
        await User.update(existente.id, { role: cargo });
        toast.success(`${existente.full_name || email} agora é ${cargo === "admin" ? "Admin" : "Gerente"}`);
      } else {
        await staffInvite(email.trim().toLowerCase(), cargo);
        toast.success(`Convite enviado para ${email}. A pessoa recebe um e-mail para criar a senha.`);
      }
      setAdicionando(false);
      setEmail("");
      setCargo("manager");
      recarregar();
    } catch (error) {
      console.error("Erro ao adicionar membro:", error);
      if (error.message?.includes("duplicate") || error.message?.includes("already")) {
        toast.error("Este e-mail já tem conta no sistema. Peça para a pessoa fazer login primeiro.");
      } else {
        toast.error(safeErrorMessage(error, "Erro ao adicionar membro à equipe."));
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Collapsible open={aberta} onOpenChange={setAberta} className="rounded-2xl border border-surface-line bg-white">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left text-sm text-ink-2 hover:bg-surface csm:px-5">
            <MaterialIcon icon="shield_person" size={20} className="text-brand-gold-ink" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-ink">Equipe da Maxi</span> · quem entra como administrador ou gerente
            </span>
            <MaterialIcon icon={aberta ? "expand_less" : "expand_more"} size={20} className="text-ink-3" aria-hidden="true" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-3 border-t border-surface-line px-4 py-4 csm:px-5">
            {perfis.isLoading ? (
              <Skeleton className="h-14 rounded-xl motion-reduce:animate-none" />
            ) : perfis.isError ? (
              <p className="py-2 text-sm text-ink-2">Não deu para abrir a equipe agora. Feche e abra de novo.</p>
            ) : (
              equipe.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-surface-line bg-surface p-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span className="truncate">{p.full_name || "Sem nome"}</span>
                      <RoleBadge role={p.role} />
                    </p>
                    <p className="truncate text-xs text-ink-2">{p.email}</p>
                  </div>
                  {p.id !== currentUser?.id && currentUser?.role === "admin" && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" title="Editar cargo" aria-label="Editar cargo" className={`${BOTAO_ICONE} text-ink-2`} onClick={() => { setEditando({ userId: p.id }); setNovoCargo(p.role); }}>
                        <MaterialIcon icon="edit" size={18} />
                      </button>
                      <button type="button" title="Remover" aria-label="Remover" className={`${BOTAO_ICONE} text-err`} onClick={() => setExcluir(p)}>
                        <MaterialIcon icon="delete" size={18} />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
            <button type="button" className={BTN_SECUNDARIO} onClick={() => setAdicionando(true)}>
              <MaterialIcon icon="person_add" size={18} aria-hidden="true" />
              Adicionar pessoa
            </button>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <Dialog open={!!editando} onOpenChange={(open) => { if (!open) fecharEdicao(); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
              <MaterialIcon icon="edit" size={20} />
              Alterar cargo
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-ink-2">Novo cargo</Label>
              <Select value={novoCargo} onValueChange={setNovoCargo}>
                <SelectTrigger className="rounded-xl border-none bg-surface-line">
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Administrador</SelectItem>
                  <SelectItem value="manager">Gerente</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={fecharEdicao} className="rounded-xl">Cancelar</Button>
              <Button onClick={salvarCargo} disabled={!novoCargo} className="rounded-xl bg-brand font-bold text-white hover:bg-brand-dark">Salvar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!excluir} onOpenChange={(open) => { if (!open) setExcluir(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-err">
              <MaterialIcon icon="warning" size={20} />
              Confirmar exclusão
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-ink-2">
              Excluir o usuário <strong>{excluir?.full_name || excluir?.email}</strong>? Não dá para desfazer.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setExcluir(null)} disabled={excluindo} className="rounded-xl">Cancelar</Button>
              <Button onClick={remover} disabled={excluindo} className="min-w-[100px] rounded-xl bg-err font-bold text-white hover:bg-err/90">
                {excluindo ? "Excluindo..." : "Excluir"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={adicionando} onOpenChange={setAdicionando}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
              <MaterialIcon icon="person_add" size={20} />
              Adicionar pessoa à equipe
            </DialogTitle>
          </DialogHeader>
          <div className="mt-2 space-y-4">
            <div>
              <Label htmlFor="equipe-email" className="text-ink">E-mail</Label>
              <Input id="equipe-email" type="email" placeholder="email@exemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 rounded-xl border-none bg-surface-line" />
              <p className="mt-1 text-xs text-ink-2">Se não tiver conta, mandamos um convite por e-mail.</p>
            </div>
            <div>
              <Label className="text-ink">Cargo</Label>
              <Select value={cargo} onValueChange={setCargo}>
                <SelectTrigger className="mt-1 rounded-xl border-none bg-surface-line">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin: acesso total</SelectItem>
                  <SelectItem value="manager">Gerente: vê tudo, sem excluir</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAdicionando(false)} className="rounded-xl">Cancelar</Button>
              <Button onClick={adicionar} disabled={!email || enviando} className="rounded-xl bg-brand font-bold text-white hover:bg-brand-dark">
                <MaterialIcon icon={enviando ? "hourglass_empty" : "person_add"} size={16} className="mr-2" />
                {enviando ? "Enviando..." : "Adicionar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
