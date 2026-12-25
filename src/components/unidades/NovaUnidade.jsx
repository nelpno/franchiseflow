// Cria a unidade, grava endereço e telefone, manda o convite e abre a ficha dela no Cadastro.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import FranchiseForm from "@/components/franchises/FranchiseForm";
import { Franchise, FranchiseConfiguration, FranchiseInvite } from "@/entities/all";
import { inviteFranchisee } from "@/api/functions";
import { CHAVE_CONVITES } from "@/hooks/useCadastroUnidade";
import { invalidarAdmin } from "@/hooks/useAdminNetworkOverview";
import { normalizarEmailConvite, primeiroNome } from "@/lib/convitesStatus";
import { nomeDaUnidade } from "@/lib/franchiseUtils";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { saveFiscalData } from "@/lib/saveFiscalData";

export default function NovaUnidade({ onClose }) {
  const [criando, setCriando] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const atualizar = () => {
    invalidarFranquias();
    invalidarAdmin(queryClient);
    queryClient.invalidateQueries({ queryKey: CHAVE_CONVITES });
  };

  const criar = async (dados, email, extras) => {
    setCriando(true);
    let nova;
    try {
      // 1. A unidade (o banco cria junto a configuração, o estoque e a trilha: pode demorar)
      const { billing_email, ...franquia } = dados;
      nova = await Franchise.create(franquia);
    } catch (error) {
      console.error("Erro ao criar unidade:", error);
      setCriando(false);
      atualizar(); // no tempo esgotado ela pode ter sido criada
      toast.error(error?.message?.includes("Tempo limite")
        ? "Demorou demais. A unidade pode ter sido criada: procure na lista antes de tentar de novo."
        : safeErrorMessage(error, "Não deu para criar a unidade."));
      return;
    }
    const evo = nova.evolution_instance_id;

    // 2. E-mail e endereço inteiro (é dele que sai a ficha do motorista) e o telefone. Falhou = avisa e segue.
    try {
      await saveFiscalData(nova.id, evo, {
        billing_email: dados.billing_email, cep: extras.cep, street_address: extras.street_address,
        address_number: dados.address_number, address_complement: dados.address_complement,
        neighborhood: dados.neighborhood, city: dados.city, state_uf: dados.state_uf,
      });
      if (extras.personal_phone_for_summary) {
        const [config] = await FranchiseConfiguration.filter({ franchise_evolution_instance_id: evo });
        if (config) await FranchiseConfiguration.update(config.id, { personal_phone_for_summary: extras.personal_phone_for_summary });
      }
    } catch (error) {
      console.error("Erro ao salvar o cadastro da unidade nova:", error);
      toast.error("A unidade foi criada, mas o endereço ou o telefone não foi salvo. Complete em Cadastro.");
    }

    // 3. O convite: o registro vem antes do e-mail, é por ele que a conta nova encontra a unidade.
    const destino = normalizarEmailConvite(email);
    try {
      await FranchiseInvite.create({ franchise_id: evo, email: destino, status: "pending" });
      await inviteFranchisee(destino, { nome: primeiroNome(nova.owner_name), unidade: nomeDaUnidade(nova) });
      toast.success(`Unidade criada. Convite enviado para ${destino}.`);
    } catch (error) {
      console.error("Erro ao enviar convite:", error);
      toast.error("Unidade criada, mas o convite não saiu. Mande de novo em Cadastro.");
    }
    atualizar();
    navigate(`/Unidade?id=${encodeURIComponent(evo)}&aba=cadastro`, { replace: true, state: { from: "/Unidades", label: "Unidades" } });
  };

  return <FranchiseForm onSubmit={criar} onCancel={onClose} isSubmitting={criando} />;
}
