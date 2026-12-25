import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ENTRADA, ROTULO } from "@/components/vendedor/campos";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { FranchiseInvite } from "@/entities/all";
import { inviteFranchisee } from "@/api/functions";
import { normalizarEmailConvite, primeiroNome } from "@/lib/convitesStatus";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";

// Montado só quando há unidade a convidar; `emailInicial` evita redigitar no reenvio.
export default function InviteDialog({ franchise, emailInicial = "", onClose, onRegistrado }) {
  const [email, setEmail] = useState(emailInicial);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErro("Confira o e-mail: precisa ter @ e o final, como .com.");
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta">Convidar para {nomeDaUnidade(franchise)}</DialogTitle>
          <DialogDescription className="text-sm text-ink-2">A pessoa recebe um e-mail para criar a senha e entrar no app.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          <div>
            <label htmlFor="convite-email" className={ROTULO}>E-mail</label>
            <input
              id="convite-email"
              type="email"
              inputMode="email"
              autoFocus
              placeholder="nome@exemplo.com"
              value={email}
              aria-invalid={!!erro}
              aria-describedby={erro ? "convite-erro" : undefined}
              onChange={(e) => { setEmail(e.target.value); setErro(""); }}
              className={ENTRADA}
            />
            {erro && <p id="convite-erro" className="mt-1.5 text-sm text-err">{erro}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={`${BTN_SECUNDARIO} min-h-11`}>Cancelar</button>
            <button type="submit" disabled={enviando} className={`${BTN_PRIMARIO} min-h-11`}>{enviando ? "Enviando..." : "Enviar convite"}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
