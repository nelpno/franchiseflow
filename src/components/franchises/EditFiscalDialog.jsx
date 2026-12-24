import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Franchise, SystemSubscription } from "@/entities/all";
import { saveFiscalData } from "@/lib/saveFiscalData";
import { precisaSincronizarDocumento } from "@/lib/fiscalSync";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import FranchiseForm from "./FranchiseForm";
import { getDisplayName } from "./cadastroLista";

// Montado só quando aberto. `onSincronizar` é chamado quando o documento mudou e a unidade já tem cliente no ASAAS.
export default function EditFiscalDialog({ franchise: f, config: c, onClose, onSalvo, onSincronizar }) {
  const [salvando, setSalvando] = useState(false);

  const salvar = async (dados, _email, endereco) => {
    setSalvando(true);
    try {
      await saveFiscalData(f.id, f.evolution_instance_id, {
        billing_email: dados.billing_email,
        cpf_cnpj: dados.cpf_cnpj,
        address_number: dados.address_number,
        address_complement: dados.address_complement,
        neighborhood: dados.neighborhood,
        state_uf: dados.state_uf,
        city: dados.city,
        cep: endereco?.cep,
        street_address: endereco?.street_address,
      });
      // Nome da franquia + nome do franqueado (editáveis só na edição admin via allowNameEdit).
      const namePatch = {};
      if (dados.name) namePatch.name = dados.name;
      if (dados.owner_name) namePatch.owner_name = dados.owner_name;
      if (Object.keys(namePatch).length > 0) await Franchise.update(f.id, namePatch);
      toast.success("Dados atualizados!");

      // Salvar no painel NUNCA propagou para o ASAAS: a NFe de Bragança e Cajamar saiu
      // semanas no CPF da pessoa física com o CNPJ já cadastrado aqui (09/09/2026).
      const docAntigo = f.cpf_cnpj;
      const docNovo = dados.cpf_cnpj;
      onClose();
      invalidarFranquias();
      onSalvo();

      if (precisaSincronizarDocumento({ docAntigo, docNovo, temClienteAsaas: true })) {
        const subs = await SystemSubscription.filter({ franchise_id: f.evolution_instance_id }, null, 1);
        if (subs[0]?.asaas_customer_id) onSincronizar({ franquia: f, docAntigo, docNovo });
      }
    } catch (error) {
      console.error("Erro ao salvar dados fiscais:", error);
      toast.error(safeErrorMessage(error, "Erro ao salvar dados fiscais."));
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !salvando) onClose(); }}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto overscroll-contain p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Editar dados fiscais de {getDisplayName(f)}</DialogTitle>
        </DialogHeader>
        <div className="flex items-start gap-2 border-b border-warn/40 bg-warn-soft px-5 pb-3 pt-4">
          <MaterialIcon icon="info" size={18} className="mt-0.5 shrink-0 text-warn-ink" />
          <div className="text-xs text-warn-ink">
            <p className="font-semibold">O ASAAS não é sincronizado sozinho.</p>
            <p>Se esta unidade já tem assinatura ativa, depois de salvar vá em <strong>Financeiro → Mensalidades</strong> e clique em <strong>Criar</strong> de novo para atualizar os dados na cobrança.</p>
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
          onSubmit={salvar}
          onCancel={salvando ? undefined : onClose}
          isSubmitting={salvando}
        />
      </DialogContent>
    </Dialog>
  );
}
