import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { User } from "@/entities/all";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { getDisplayName, usuariosDaUnidade } from "./cadastroLista";
import RoleBadge from "./RoleBadge";

// Montado só quando aberto: a marcação inicial é quem já tem acesso hoje.
export default function PermissionsDialog({ franchise, users, onClose, onSalvo }) {
  const semAdmin = users.filter((u) => u.role !== "admin"); // admin vê tudo
  const [marcados, setMarcados] = useState(() =>
    Object.fromEntries(usuariosDaUnidade(semAdmin, franchise).map((u) => [u.id, true]))
  );
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setSalvando(true);
    try {
      const evo = franchise.evolution_instance_id;
      for (const user of semAdmin) {
        const atuais = user.managed_franchise_ids || [];
        const tem = atuais.includes(franchise.id) || atuais.includes(evo);
        const deveTer = !!marcados[user.id];
        if (tem && !deveTer) {
          await User.update(user.id, { managed_franchise_ids: atuais.filter((id) => id !== franchise.id && id !== evo) });
        } else if (!tem && deveTer) {
          await User.update(user.id, { managed_franchise_ids: [...atuais, evo] });
        }
      }
      toast.success("Permissões atualizadas!");
      onClose();
      invalidarFranquias();
      onSalvo();
    } catch (error) {
      console.error("Erro ao salvar permissões:", error);
      toast.error("Erro ao salvar permissões.");
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
            <MaterialIcon icon="settings" size={20} />
            Permissões de {getDisplayName(franchise)}
          </DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className="mb-4 text-sm text-ink-2">Marque quem pode cuidar desta unidade:</p>
          <div className="max-h-60 space-y-3 overflow-y-auto">
            {semAdmin.map((user) => (
              <div key={user.id} className="flex items-center space-x-3 rounded-xl border border-surface-line bg-surface p-3">
                <Checkbox
                  id={`perm-user-${user.id}`}
                  checked={!!marcados[user.id]}
                  onCheckedChange={() => setMarcados((m) => ({ ...m, [user.id]: !m[user.id] }))}
                />
                <label htmlFor={`perm-user-${user.id}`} className="min-w-0 flex-1 cursor-pointer text-sm font-medium">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold text-ink">{user.full_name || "Sem nome"}</span>
                    <RoleBadge role={user.role} />
                  </span>
                  <span className="block truncate text-xs text-ink-2">{user.email}</span>
                </label>
              </div>
            ))}
            {semAdmin.length === 0 && (
              <p className="py-4 text-center text-sm text-ink-2">Nenhum usuário disponível (fora os admins)</p>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
          <Button onClick={salvar} disabled={salvando} className="rounded-xl bg-brand font-bold text-white hover:bg-brand-dark">
            <MaterialIcon icon="save" size={16} className="mr-2" />
            {salvando ? "Salvando..." : "Salvar permissões"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
