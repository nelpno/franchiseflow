// Dois usos: "create" (equipe cadastra unidade nova, em janela) e "fiscal-only" (franqueada confirma os dados de cobrança
// na trilha). A equipe edita na aba Cadastro da ficha (CadastroUnidade.jsx); os campos são os mesmos (CamposCadastro.jsx).
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, H2 } from "@/components/shared/adminUi";
import { CAMPOS_FISCAIS, errosDoCadastro, formDoCadastro, telefoneLocal } from "@/lib/cadastroUnidade";
import CamposCadastro, { irAoPrimeiroErro } from "./CamposCadastro";

export default function FranchiseForm({ onSubmit, onCancel, isSubmitting = false, mode = "create", initialData = null }) {
  const criando = mode === "create";
  const [form, setForm] = useState(() => formDoCadastro(initialData, initialData));
  const [erros, setErros] = useState({});
  const ref = useRef(null);

  const mudar = (fn) => setForm((antes) => {
    const depois = fn(antes);
    // o aviso some assim que a pessoa mexe no campo
    setErros((e) => Object.fromEntries(Object.entries(e).filter(([c]) => depois[c] === antes[c])));
    return depois;
  });

  const enviar = (e) => {
    e.preventDefault();
    const achados = errosDoCadastro(form, { obrigatorios: criando ? ["owner_name", ...CAMPOS_FISCAIS, "name"] : CAMPOS_FISCAIS });
    setErros(achados);
    if (Object.keys(achados).length) { irAoPrimeiroErro(ref.current); return; }
    const t = (v) => String(v || "").trim() || null;
    onSubmit(
      {
        name: t(form.name) || "", owner_name: t(form.owner_name) || "", city: t(form.city) || "",
        status: initialData?.status || "active",
        cpf_cnpj: form.cpf_cnpj, billing_email: t(form.billing_email), state_uf: t(form.state_uf),
        address_number: t(form.address_number), address_complement: t(form.address_complement), neighborhood: t(form.neighborhood),
      },
      form.billing_email.trim(),
      { cep: form.cep, street_address: t(form.street_address), personal_phone_for_summary: telefoneLocal(form.personal_phone_for_summary) || null },
    );
  };

  const corpo = (
    <form ref={ref} onSubmit={enviar} noValidate className="space-y-6">
      <CamposCadastro form={form} onMudar={mudar} erros={erros} equipe={criando} criando={criando} />
      <div className="flex flex-col-reverse gap-2 border-t border-surface-line pt-4 csm:flex-row csm:justify-end">
        {onCancel && <button type="button" onClick={onCancel} disabled={isSubmitting} className={`${BTN_SECUNDARIO} min-h-11`}>Cancelar</button>}
        <button type="submit" disabled={isSubmitting} className={`${BTN_PRIMARIO} min-h-11 ${criando ? "" : "w-full"}`}>
          {isSubmitting ? (criando ? "Criando..." : "Salvando...") : criando ? "Criar e mandar o convite" : "Salvar e continuar"}
        </button>
      </div>
    </form>
  );

  if (!criando) {
    return (
      <section className={`${CARTAO} space-y-5`}>
        <div>
          <h2 className={H2}>Seus dados de cobrança</h2>
          <p className="mt-1 text-sm text-ink-2">Usamos na mensalidade e na nota fiscal. O robô calcula a entrega por este endereço.</p>
        </div>
        {corpo}
      </section>
    );
  }
  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && !isSubmitting) onCancel?.(); }}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto overscroll-contain" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="font-plus-jakarta text-xl font-bold text-ink">Nova unidade</DialogTitle>
          <DialogDescription className="text-sm text-ink-2">O estoque já nasce com os produtos da fábrica e o convite sai para o e-mail.</DialogDescription>
        </DialogHeader>
        {corpo}
      </DialogContent>
    </Dialog>
  );
}
