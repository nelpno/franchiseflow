import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { supabase } from "@/api/supabaseClient";
import { FranchiseInvite, User } from "@/entities/all";
import { normalizarEmailConvite } from "@/lib/convitesStatus";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { nomeDaUnidade } from "@/lib/franchiseUtils";

// Desligar uma pessoa da unidade. Sem outra unidade, a conta é apagada.
export default function UnlinkUserDialog({ user, franchise, onClose, onFeito }) {
  const [desligando, setDesligando] = useState(false);
  const restantes = (user.managed_franchise_ids || []).filter(
    (id) => id !== franchise.id && id !== franchise.evolution_instance_id
  );
  const quem = user.full_name || user.email;

  const desligar = async () => {
    setDesligando(true);
    try {
      if (restantes.length > 0) {
        await User.update(user.id, { managed_franchise_ids: restantes });
      } else {
        const { error: rpcError } = await supabase.rpc("delete_user_complete", { p_user_id: user.id });
        if (rpcError) throw rpcError;
      }

      // Limpar franchise_invites deste e-mail nesta unidade
      try {
        const invites = await FranchiseInvite.filter({ franchise_id: franchise.evolution_instance_id });
        const doUsuario = invites.filter((inv) => normalizarEmailConvite(inv.email) === normalizarEmailConvite(user.email));
        for (const inv of doUsuario) await FranchiseInvite.delete(inv.id);
      } catch (invErr) {
        console.warn("Erro ao limpar invites (não-crítico):", invErr);
      }

      toast.success(
        restantes.length > 0 ? `${quem} não entra mais em ${nomeDaUnidade(franchise)}.` : `${quem} não entra mais no app. A conta foi apagada.`
      );
      onClose();
      invalidarFranquias();
      onFeito();
    } catch (error) {
      console.error("Erro ao desvincular:", error);
      toast.error(safeErrorMessage(error, "Não deu para tirar o acesso."));
      setDesligando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !desligando) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-brand">
            <MaterialIcon icon="link_off" size={20} />
            Tirar o acesso
          </DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className="text-sm text-ink-2">
            Tirar o acesso de <strong>{quem}</strong> a <strong>{nomeDaUnidade(franchise)}</strong>?
          </p>
          {restantes.length === 0 && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-brand">
              <MaterialIcon icon="warning" size={14} className="mt-0.5 shrink-0" />
              Não tem outra unidade: a conta também é apagada. Para voltar, precisa de convite novo.
            </p>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="outline" onClick={onClose} disabled={desligando} className="rounded-xl">Cancelar</Button>
            <Button onClick={desligar} disabled={desligando} className="min-w-[120px] rounded-xl bg-brand font-bold text-white hover:bg-brand-dark">
              {desligando ? "Tirando..." : "Tirar o acesso"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
