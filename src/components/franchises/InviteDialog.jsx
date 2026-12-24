import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { FranchiseInvite } from "@/entities/all";
import { inviteFranchisee } from "@/api/functions";
import { normalizarEmailConvite, primeiroNome } from "@/lib/convitesStatus";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { getDisplayName } from "./cadastroLista";

// Montado só quando há unidade a convidar; `emailInicial` evita redigitar no reenvio.
export default function InviteDialog({ franchise, emailInicial = "", onClose, onRegistrado }) {
  const [email, setEmail] = useState(emailInicial);
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    if (!email) return;
    setEnviando(true);
    try {
      // Cria convite no banco (via entity: timeout de escrita + detecção de RLS)
      try {
        await FranchiseInvite.create({
          franchise_id: franchise.evolution_instance_id,
          email: normalizarEmailConvite(email),
          status: "pending",
        });
      } catch (createErr) {
        // Constraint de duplicata (23505) = convite já existe, prosseguir com reenvio
        const isDuplicate = createErr?.code === "23505" || createErr?.message?.includes("duplicate");
        if (!isDuplicate) throw createErr;
      }

      const destino = normalizarEmailConvite(email);
      const extra = { nome: primeiroNome(franchise.owner_name), unidade: nomeDaUnidade(franchise) };
      onClose();
      toast.success("Convite registrado. Enviando o e-mail...");
      invalidarFranquias();
      onRegistrado();

      // Envio em background (não bloqueia a tela)
      inviteFranchisee(destino, extra).then(() => {
        toast.success(`E-mail de primeiro acesso enviado para ${destino}`);
      }).catch(() => {
        toast.error("Convite salvo, mas o e-mail pode não ter sido enviado. Reenvie se precisar.");
      });
    } catch (error) {
      console.error("Erro ao enviar convite:", error);
      toast.error(safeErrorMessage(error, "Erro ao enviar convite."));
      setEnviando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-plus-jakarta">
            <MaterialIcon icon="mail" size={20} />
            Convidar para {getDisplayName(franchise)}
          </DialogTitle>
        </DialogHeader>
        <form className="space-y-4 py-4" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          <div className="space-y-2">
            <Label htmlFor="convite-email" className="text-sm font-semibold text-ink-2">E-mail do franqueado</Label>
            <Input
              id="convite-email"
              type="email"
              placeholder="email@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-xl border-none bg-surface-line"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancelar
            </Button>
            <Button type="submit" disabled={!email || enviando} className="rounded-xl bg-brand font-bold text-white hover:bg-brand-dark">
              <MaterialIcon icon="send" size={16} className="mr-2" />
              {enviando ? "Enviando..." : "Enviar convite"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
