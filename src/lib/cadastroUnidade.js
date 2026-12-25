// Regras puras do cadastro da unidade (nova, aba Cadastro da ficha e passo de cobrança da franqueada).
// Sem alias "@/": roda em `node src/lib/cadastroUnidade.test.mjs`.
import { cpfCnpjError } from "./documentUtils.js";
import { stripCityUf } from "./addressUtils.js";

const digitos = (v) => String(v ?? "").replace(/\D/g, "");
const texto = (v) => String(v ?? "").trim();
const semAcento = (v) => texto(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Telefone como o banco guarda: DDD + número, só dígitos, sem o 55. */
export const telefoneLocal = (v) => digitos(v).replace(/^55(?=\d{10,11}$)/, "");

export function formatarCpfCnpj(v) {
  const d = digitos(v).slice(0, 14);
  return d.length <= 11
    ? d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2")
    : d.replace(/(\d{2})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1/$2").replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

export const formatarCep = (v) => digitos(v).slice(0, 8).replace(/(\d{5})(\d{1,3})/, "$1-$2");

// Onde cada campo mora: franchises (f) ou franchise_configurations (c).
const CAMPOS = {
  name: "f", owner_name: "f", billing_email: "f", cpf_cnpj: "f",
  address_number: "f", address_complement: "f", neighborhood: "f", state_uf: "f", city: "f",
  cep: "c", street_address: "c", personal_phone_for_summary: "c", billing_phone: "c",
};
const SO_DIGITOS = new Set(["cpf_cnpj", "cep"]);
const TELEFONES = new Set(["personal_phone_for_summary", "billing_phone"]);

const limpar = (campo, v) => {
  if (TELEFONES.has(campo)) return telefoneLocal(v);
  return SO_DIGITOS.has(campo) ? digitos(v) : texto(v);
};

export function formDoCadastro(franchise, config) {
  return Object.fromEntries(
    Object.entries(CAMPOS).map(([campo, onde]) => [campo, limpar(campo, (onde === "f" ? franchise : config)?.[campo])]),
  );
}

/** Os campos sem os quais a mensalidade e a nota não saem (os mesmos de fiscalFields.js). */
export const CAMPOS_FISCAIS = ["billing_email", "cpf_cnpj", "cep", "street_address", "address_number", "neighborhood", "city", "state_uf"];

const FALTA = {
  name: "Dê um nome à unidade.",
  owner_name: "Escreva o nome de quem cuida da unidade.",
  personal_phone_for_summary: "Escreva o WhatsApp de quem cuida da unidade.",
  billing_email: "Escreva o e-mail.",
  cep: "Digite o CEP com 8 números.",
  street_address: "Escreva a rua.",
  address_number: "Escreva o número.",
  neighborhood: "Escreva o bairro.",
  city: "Escreva a cidade.",
  state_uf: "Escreva a UF.",
};

const FORMATO = {
  billing_email: (v) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? null : "Confira o e-mail: falta o @ ou o final."),
  cpf_cnpj: (v) => cpfCnpjError(v),
  cep: (v) => (v.length === 8 ? null : "O CEP tem 8 números."),
  state_uf: (v) => (/^[A-Za-z]{2}$/.test(v) ? null : "Use as duas letras, como SP."),
  personal_phone_for_summary: (v) => (v.length === 10 || v.length === 11 ? null : "Use DDD + número."),
  billing_phone: (v) => (v.length === 10 || v.length === 11 ? null : "Use DDD + número, ou deixe vazio."),
};

/** { campo: "o que arrumar" }. `obrigatorios` não podem ficar vazios; o que está preenchido precisa ter forma de verdade. */
export function errosDoCadastro(form, { obrigatorios = [], conferir = Object.keys(form) } = {}) {
  const erros = {};
  for (const campo of new Set([...obrigatorios, ...conferir])) {
    const v = limpar(campo, form[campo]);
    if (!v) {
      if (obrigatorios.includes(campo)) erros[campo] = FALTA[campo] || cpfCnpjError(v);
      continue;
    }
    const erro = FORMATO[campo]?.(v);
    if (erro) erros[campo] = erro;
  }
  return erros;
}

/** Só o que mudou, limpo. Vazio vira null (o banco recusa e-mail vazio). */
export function mudancasDoCadastro(antes, depois) {
  const out = {};
  for (const campo of Object.keys(CAMPOS)) {
    const novo = limpar(campo, depois[campo]);
    if (novo !== limpar(campo, antes[campo])) out[campo] = novo || null;
  }
  return out;
}

const FISCAIS = new Set([...CAMPOS_FISCAIS, "address_complement"]);

/** Separa o que saveFiscalData grava (documento e endereço), os nomes e os telefones. */
export function separarMudancas(mud) {
  const pegar = (casa) => Object.fromEntries(Object.entries(mud).filter(([k]) => casa(k)));
  return {
    fiscal: pegar((k) => FISCAIS.has(k)),
    nomes: pegar((k) => k === "name" || k === "owner_name"),
    telefones: pegar((k) => TELEFONES.has(k)),
  };
}

/** Todas as 77 unidades se chamam "Maxi Massas Cidade"; a sugestão antiga vinha com traço e era redigitada. */
export const sugerirNome = (cidade) => (stripCityUf(cidade) ? `Maxi Massas ${stripCityUf(cidade)}` : "");

/** O que o ViaCEP devolve, em cima do formulário. Mesma cidade escrita de outro jeito fica como estava. */
export function aplicarCep(form, via, { sugerir = false } = {}) {
  if (!via || via.erro) return form;
  const cidade = via.localidade ? `${via.localidade}${via.uf ? ` - ${via.uf}` : ""}` : "";
  const mesma = cidade && semAcento(stripCityUf(form.city)) === semAcento(via.localidade);
  const city = cidade && !mesma ? cidade : form.city;
  const nomeAntes = sugerirNome(form.city);
  return {
    ...form,
    street_address: via.logradouro || form.street_address,
    neighborhood: via.bairro || form.neighborhood,
    state_uf: via.uf || form.state_uf,
    city,
    name: sugerir && (!texto(form.name) || form.name === nomeAntes) ? sugerirNome(city) : form.name,
  };
}

export const enderecoCompleto = (form) =>
  ["street_address", "neighborhood", "city", "state_uf"].every((c) => texto(form[c]));

/** "Rua X, Centro, Sorocaba - SP" */
export function linhaDoEndereco(form) {
  const cidade = stripCityUf(form.city);
  return [form.street_address, form.neighborhood, [cidade, form.state_uf].filter(Boolean).join(" - ")].map(texto).filter(Boolean).join(", ");
}

/** O que falta no cadastro, na língua de quem lê. */
const NOME_DO_CAMPO = {
  personal_phone_for_summary: "WhatsApp do responsável", billing_email: "e-mail de cobrança", cpf_cnpj: "CPF ou CNPJ", cep: "CEP",
  street_address: "rua", address_number: "número", neighborhood: "bairro", city: "cidade", state_uf: "UF",
};
export const faltaNoCadastro = (form) =>
  ["personal_phone_for_summary", ...CAMPOS_FISCAIS].filter((c) => !limpar(c, form[c])).map((c) => NOME_DO_CAMPO[c]);
