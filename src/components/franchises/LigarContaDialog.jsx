// Dar acesso a quem já tem conta (dono de duas unidades, conta criada sem convite). Quem não tem conta recebe convite.
import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ENTRADA, DICA } from "@/components/vendedor/campos";
import { BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { User } from "@/entities/all";
import { contasParaLigar } from "@/lib/acessosUnidade";
import { safeErrorMessage } from "@/lib/safeErrorMessage";

export default function LigarContaDialog({ franchise, nome, pessoas, onClose, onFeito }) {
  const [termo, setTermo] = useState("");
  const [ligando, setLigando] = useState(null);
  const achadas = contasParaLigar(pessoas, franchise, termo);

  const ligar = async (u) => {
    setLigando(u.id);
    try {
      await User.update(u.id, { managed_franchise_ids: [...(u.managed_franchise_ids || []), franchise.evolution_instance_id] });
      toast.success(`${u.full_name || u.email} agora entra em ${nome}.`);
      onFeito();
      onClose();
    } catch (error) {
      toast.error(safeErrorMessage(error, "Não deu para dar o acesso."));
      setLigando(null);
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && !ligando) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta">Dar acesso a quem já tem conta</DialogTitle>
          <DialogDescription className="text-sm text-ink-2">A pessoa passa a ver {nome} com o mesmo e-mail e a mesma senha.</DialogDescription>
        </DialogHeader>
        <input type="search" autoFocus value={termo} onChange={(e) => setTermo(e.target.value)} aria-label="Buscar por nome ou e-mail" placeholder="Nome ou e-mail" className={ENTRADA} />
        <div className="min-h-24">
          {termo.trim().length < 2 ? (
            <p className={DICA}>Digite pelo menos duas letras.</p>
          ) : achadas.length === 0 ? (
            <p className={DICA}>Ninguém com esse nome ou e-mail. Quem ainda não tem conta precisa de convite.</p>
          ) : (
            <ul className="divide-y divide-surface-line">
              {achadas.map((u) => (
                <li key={u.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{u.full_name || "Sem nome"}</span>
                    <span className="block truncate text-sm text-ink-3">{u.email}</span>
                  </span>
                  <button type="button" disabled={!!ligando} onClick={() => ligar(u)} className={BTN_SECUNDARIO}>{ligando === u.id ? "Dando..." : "Dar acesso"}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
