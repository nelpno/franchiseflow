// Campos do cadastro da unidade, um lugar só: unidade nova, aba Cadastro da ficha e passo de cobrança da franqueada.
// O CEP preenche rua, bairro, cidade e UF; eles só viram campo se o CEP não achar ou se alguém pedir para corrigir.
import { useRef, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { ENTRADA, INVALIDO, DICA } from "@/components/vendedor/campos";
import { aplicarCep, enderecoCompleto, formatarCep, formatarCpfCnpj, linhaDoEndereco } from "@/lib/cadastroUnidade";
import { formatPhone } from "@/lib/whatsappUtils";

const digitos = (v) => String(v ?? "").replace(/\D/g, "");
const TELEFONE = { type: "tel", inputMode: "numeric", placeholder: "(16) 98765-4321", mostrar: formatPhone, guardar: (v) => digitos(v).slice(0, 13) };

export default function CamposCadastro({ form, onMudar, erros = {}, equipe = false, criando = false, focar }) {
  const [cepStatus, setCepStatus] = useState(null); // buscando | nao_achou
  const [corrigir, setCorrigir] = useState(() => !!form.cep && !enderecoCompleto(form));
  const buscaRef = useRef(0);
  const mudar = (campo, valor) => onMudar((f) => ({ ...f, [campo]: valor }));

  const mudarCep = async (valor) => {
    const cep = digitos(valor).slice(0, 8);
    mudar("cep", cep);
    const vez = ++buscaRef.current;
    if (cep.length !== 8) { setCepStatus(null); return; }
    setCepStatus("buscando");
    let via = null;
    try {
      via = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
    } catch { /* sem internet ou fora do ar: a pessoa digita */ }
    if (vez !== buscaRef.current) return; // já digitou outro CEP
    const achou = !!via && !via.erro;
    setCepStatus(achou ? null : "nao_achou");
    // CEP de cidade pequena não traz rua nem bairro: aí os campos abrem
    setCorrigir(!achou || !via.logradouro || !via.bairro);
    if (achou) onMudar((f) => aplicarCep(f, via, { sugerir: criando }));
  };

  // função, e não componente: criar um componente aqui dentro tiraria o foco do campo a cada letra
  const campo = (nome, rotulo, { mostrar, guardar, dica, opcional, className = "", ...props } = {}) => {
    const erro = erros[nome];
    return (
      <label key={nome} className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
        <span className="text-sm font-semibold text-ink-2">{rotulo}{opcional && <span className="font-normal text-ink-3"> (opcional)</span>}</span>
        <input
          type="text" autoComplete="off" name={`cadastro-${nome}`} data-campo={nome} autoFocus={focar === nome}
          value={mostrar ? mostrar(form[nome]) : form[nome] || ""}
          onChange={(e) => (nome === "cep" ? mudarCep(e.target.value) : mudar(nome, guardar ? guardar(e.target.value) : e.target.value))}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `erro-${nome}` : undefined}
          className={`${ENTRADA} ${erro ? INVALIDO : ""}`}
          {...props}
        />
        {erro ? <span id={`erro-${nome}`} role="alert" className="text-sm font-medium text-err">{erro}</span> : dica && <span className={DICA}>{dica}</span>}
      </label>
    );
  };

  const errosDoEndereco = ["street_address", "neighborhood", "city", "state_uf"].some((c) => erros[c]);
  const aberto = corrigir || errosDoEndereco;

  return (
    <div className="space-y-6">
      {equipe && (
        <Grupo titulo="Quem cuida">
          {campo("owner_name", "Nome do responsável", { placeholder: "Nome e sobrenome", className: "csm:col-span-2" })}
          {campo("personal_phone_for_summary", "WhatsApp do responsável", {
            ...TELEFONE, opcional: criando,
            dica: "É por ele que falamos com a unidade. O robô também manda aqui cada pedido fechado.",
          })}
          {!criando && campo("billing_phone", "WhatsApp da cobrança", { ...TELEFONE, opcional: true, dica: "Só se o lembrete da mensalidade for para outra pessoa." })}
          {criando && campo("billing_email", "E-mail", { type: "email", inputMode: "email", placeholder: "nome@exemplo.com", dica: "Recebe o convite para entrar no app, a mensalidade e a nota fiscal." })}
        </Grupo>
      )}

      <Grupo titulo={equipe ? "Nota fiscal e cobrança" : null}>
        {!criando && campo("billing_email", "E-mail de cobrança", { type: "email", inputMode: "email", placeholder: "nome@exemplo.com" })}
        {campo("cpf_cnpj", "CPF ou CNPJ", { inputMode: "numeric", placeholder: "00.000.000/0001-00", mostrar: formatarCpfCnpj, guardar: (v) => digitos(v).slice(0, 14), dica: "Se tem CNPJ, use o CNPJ: é ele que sai na nota fiscal." })}
      </Grupo>

      <Grupo titulo="Endereço">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 csm:col-span-2 csm:grid-cols-[10rem_8rem_minmax(0,1fr)]">
          {campo("cep", "CEP", { inputMode: "numeric", placeholder: "00000-000", mostrar: formatarCep })}
          {campo("address_number", "Número", { placeholder: "123" })}
          {campo("address_complement", "Complemento", { opcional: true, placeholder: "Sala, bloco, fundos", className: "col-span-2 csm:col-span-1" })}
        </div>
        <div className="csm:col-span-2" role="status">
          {cepStatus === "buscando" ? (
            <p className={DICA}>Buscando o endereço...</p>
          ) : cepStatus === "nao_achou" ? (
            <p className="text-sm font-medium text-warn-ink">Não achamos esse CEP. Confira os números ou escreva o endereço abaixo.</p>
          ) : !aberto && enderecoCompleto(form) ? (
            <p className="flex flex-wrap items-center gap-x-3 rounded-xl bg-surface px-3 py-1 text-sm text-ink">
              <span className="flex min-w-0 flex-1 items-center gap-2 py-1.5">
                <MaterialIcon icon="location_on" size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
                {linhaDoEndereco(form)}
              </span>
              <button type="button" onClick={() => setCorrigir(true)} className="min-h-10 font-semibold text-brand-dark hover:underline">Corrigir</button>
            </p>
          ) : !aberto ? (
            <p className={DICA}>Rua, bairro e cidade aparecem sozinhos com o CEP.</p>
          ) : null}
        </div>
        {aberto && (
          <>
            {campo("street_address", "Rua", { className: "csm:col-span-2" })}
            {campo("neighborhood", "Bairro")}
            <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
              {campo("city", "Cidade")}
              {campo("state_uf", "UF", { maxLength: 2, placeholder: "SP", guardar: (v) => v.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2) })}
            </div>
          </>
        )}
      </Grupo>

      {equipe && (
        <Grupo titulo="Nome da unidade">
          {campo("name", "Como ela aparece no app", {
            className: "csm:col-span-2",
            dica: criando ? "Vem do CEP. Se a cidade já tem unidade, use o bairro: Maxi Massas Vila Maria." : undefined,
          })}
        </Grupo>
      )}
    </div>
  );
}

function Grupo({ titulo, children }) {
  return (
    <fieldset className="min-w-0">
      {titulo && <legend className="mb-3 font-plus-jakarta text-base font-bold text-ink">{titulo}</legend>}
      <div className="grid grid-cols-1 gap-x-4 gap-y-4 csm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Leva a pessoa ao primeiro campo com erro. */
export function irAoPrimeiroErro(raiz) {
  requestAnimationFrame(() => {
    const el = raiz?.querySelector('[aria-invalid="true"]');
    el?.focus();
    el?.scrollIntoView({ block: "center" });
  });
}
