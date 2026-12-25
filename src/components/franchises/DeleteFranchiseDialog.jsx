import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { supabase } from "@/api/supabaseClient";
import { Franchise, SystemSubscription } from "@/entities/all";
import { resumirExclusao, totalDeLinhas, separarUsuarios, limparStorageDaFranquia } from "@/lib/franchiseTeardown";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { nomeDaUnidade } from "@/lib/franchiseUtils";

// Montado só quando há unidade a excluir.
export default function DeleteFranchiseDialog({ franchise, onClose, onExcluida }) {
  // Preflight: o que a RPC diz que vai apagar (dry-run), ou o erro que ela deu.
  const [preview, setPreview] = useState(null);
  const [erroPreview, setErroPreview] = useState(null);
  const [excluindo, setExcluindo] = useState(false);

  // Roda o dry-run assim que o diálogo abre: mostra ao admin o que some e, principalmente,
  // prova que a exclusão vai passar antes de qualquer efeito irreversível.
  useEffect(() => {
    let ativo = true;
    Franchise.deleteCascade(franchise.id, franchise.evolution_instance_id, { dryRun: true })
      .then((r) => ativo && setPreview(r))
      .catch((e) => {
        console.error("Preflight da exclusão falhou:", e);
        if (ativo) setErroPreview(safeErrorMessage(e, "Não consegui conferir o que seria apagado."));
      });
    return () => { ativo = false; };
  }, [franchise]);

  const excluir = async () => {
    // O preflight (dry-run da RPC) tem de ter passado ANTES de tocar no ASAAS. É ele que
    // impede o estado meio-excluído: em 09/09/2026 a Cataguases teve a cobrança cancelada
    // e continuou viva, porque o cascade morreu depois do cancelamento.
    if (!preview) {
      toast.error("Espere a conferência terminar antes de excluir.");
      return;
    }
    setExcluindo(true);
    const evoId = franchise.evolution_instance_id;
    const nome = nomeDaUnidade(franchise);
    try {
      // Cancela a cobrança ASAAS ANTES de apagar (a linha some no cascade do banco, então
      // não dá pra cancelar depois). Aborta a exclusão se o cancelamento falhar: assim
      // nunca fica uma assinatura órfã cobrando uma franquia que não existe mais (Indaiatuba).
      const subRows = await SystemSubscription.filter({ franchise_id: evoId }, null, 1);
      if (subRows[0]?.asaas_subscription_id) {
        const { error: cancelErr } = await supabase.functions.invoke("asaas-billing", {
          body: { action: "cancel-subscription", franchise_id: evoId },
        });
        if (cancelErr) {
          toast.error("Não consegui cancelar a cobrança no ASAAS. A franquia NÃO foi excluída. Cancele a cobrança no ASAAS e tente de novo.");
          setExcluindo(false);
          return;
        }
      }

      const resumo = await Franchise.deleteCascade(franchise.id, evoId);

      // Storage não sai no cascade e o `evolution_instance_id` é derivado da CIDADE: uma
      // franquia nova em Cataguases recebe o mesmo id e herdaria o catálogo desta aqui
      // (o bot remonta a URL por path fixo). Falha aqui não desfaz a exclusão, só avisa.
      const { falhas } = await limparStorageDaFranquia(supabase, evoId);

      const apagadas = separarUsuarios(resumo?.usuarios).apagados.length;
      toast.success(`${nome} excluída: ${totalDeLinhas(resumo?.tabelas)} registros e cobrança cancelada.`, {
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
        description: `A instância "${evoId}" continua no ZuckZapGo. Peça para o suporte removê-la.`,
        duration: 12000,
      });

      onClose();
      invalidarFranquias();
      onExcluida();
    } catch (error) {
      console.error("Erro ao excluir franquia:", error);
      toast.error(safeErrorMessage(error, "Erro ao excluir franquia."));
      setExcluindo(false);
    }
  };

  const contasApagadas = preview ? separarUsuarios(preview.usuarios).apagados : [];

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-plus-jakarta text-err">
            <MaterialIcon icon="warning" size={20} />
            Excluir unidade
          </DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className="text-sm text-ink-2">
            Excluir a unidade <strong>{nomeDaUnidade(franchise)}</strong>? Não dá para desfazer.
          </p>

          {/* O que some. Conferido no banco antes de qualquer efeito. */}
          {!preview && !erroPreview && (
            <div className="mt-4 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-16 w-full" />
            </div>
          )}

          {erroPreview && (
            <div className="mt-4 rounded-xl border border-err/30 bg-err-soft p-3">
              <p className="text-sm font-bold text-err">Não dá para excluir agora</p>
              <p className="mt-1 text-sm text-ink-2">{erroPreview}</p>
              <p className="mt-2 text-xs text-ink-3">Nada foi alterado, nem no painel nem na cobrança.</p>
            </div>
          )}

          {preview && (
            <div className="mt-4 space-y-3">
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-sm font-bold text-ink">
                  Vão ser apagados {totalDeLinhas(preview.tabelas).toLocaleString("pt-BR")} registros
                </p>
                <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                  {resumirExclusao(preview.tabelas).map((item) => (
                    <li key={item.tabela} className="flex justify-between gap-2 text-sm text-ink-2">
                      <span className="truncate">{item.rotulo}</span>
                      <span className="font-bold tabular-nums text-ink">{item.quantidade.toLocaleString("pt-BR")}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {contasApagadas.length > 0 && (
                <div className="rounded-xl border border-warn/40 bg-warn-soft p-3">
                  <p className="flex items-center gap-1 text-sm font-bold text-ink">
                    <MaterialIcon icon="person_remove" size={16} />
                    Estas contas de acesso serão apagadas
                  </p>
                  <p className="mt-1 text-sm text-ink-2">
                    {contasApagadas.map((u) => u.nome).join(", ")}: não têm outra unidade. Vão precisar de convite novo.
                  </p>
                </div>
              )}

              <p className="text-xs text-ink-3">
                Também cancela a cobrança no ASAAS e apaga os arquivos da unidade. A instância do
                WhatsApp ({franchise.evolution_instance_id}) precisa ser removida à parte.
              </p>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <Button variant="outline" onClick={onClose} disabled={excluindo} className="rounded-xl">Cancelar</Button>
            <Button onClick={excluir} disabled={excluindo || !preview} className="min-w-[100px] rounded-xl bg-err font-bold text-white hover:bg-err/90">
              {excluindo ? "Excluindo..." : preview ? "Excluir" : "Conferindo..."}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
