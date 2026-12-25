// node src/lib/cadastroUnidade.test.mjs
import assert from "node:assert/strict";
import {
  aplicarCep, CAMPOS_FISCAIS, enderecoCompleto, errosDoCadastro, faltaNoCadastro, formDoCadastro, formatarCep, formatarCpfCnpj,
  linhaDoEndereco, mudancasDoCadastro, separarMudancas, sugerirNome, telefoneLocal,
} from "./cadastroUnidade.js";
import { missingFiscalFields } from "./fiscalFields.js";

const f = { name: "Maxi Massas Sorocaba", owner_name: "Ana", billing_email: "ana@x.com", cpf_cnpj: "111.444.777-35", address_number: "10", address_complement: null, neighborhood: "Centro", state_uf: "SP", city: "Sorocaba - SP" };
const c = { cep: "18035-000", street_address: "Rua A", personal_phone_for_summary: "5515987654321", billing_phone: null };
const form = formDoCadastro(f, c);

assert.equal(form.cep, "18035000");
assert.equal(form.personal_phone_for_summary, "15987654321");
assert.equal(form.address_complement, "");
assert.equal(formDoCadastro(null, null).name, "");

// nada mudou = nada a gravar, mesmo com o banco guardando pontuação e 55
assert.deepEqual(mudancasDoCadastro(form, { ...form }), {});
assert.deepEqual(mudancasDoCadastro(form, { ...form, personal_phone_for_summary: "(15) 98765-4321", cpf_cnpj: "11144477735" }), {});
const mud = mudancasDoCadastro(form, { ...form, owner_name: " Bia ", address_complement: "Fundos", billing_phone: "15 3333-4444", billing_email: "" });
assert.deepEqual(mud, { owner_name: "Bia", billing_email: null, address_complement: "Fundos", billing_phone: "1533334444" });
assert.deepEqual(separarMudancas(mud), {
  fiscal: { billing_email: null, address_complement: "Fundos" }, nomes: { owner_name: "Bia" }, telefones: { billing_phone: "1533334444" },
});

// validação: obrigatório vazio, formato errado e telefone opcional
assert.deepEqual(errosDoCadastro(form, { obrigatorios: ["name", "owner_name", ...CAMPOS_FISCAIS] }), {});
assert.deepEqual(Object.keys(errosDoCadastro(formDoCadastro({}, {}), { obrigatorios: CAMPOS_FISCAIS })).sort(), [...CAMPOS_FISCAIS].sort());
assert.ok(errosDoCadastro({ ...form, cpf_cnpj: "11144477736" }).cpf_cnpj);
assert.ok(errosDoCadastro({ ...form, billing_phone: "123" }).billing_phone);
assert.ok(errosDoCadastro({ ...form, billing_email: "ana@x" }).billing_email);
assert.deepEqual(errosDoCadastro({ ...form, cpf_cnpj: "1" }, { conferir: ["name"] }), {});
// os obrigatórios fiscais são os mesmos que travam a mensalidade
assert.equal(missingFiscalFields({}, {}).length, CAMPOS_FISCAIS.length);

// CEP
const via = { logradouro: "Rua B", bairro: "Vila", localidade: "Votorantim", uf: "SP" };
assert.equal(aplicarCep(form, { erro: true }), form);
assert.equal(aplicarCep(form, via).city, "Votorantim - SP");
assert.equal(aplicarCep(form, via).name, "Maxi Massas Sorocaba"); // sem pedir, o nome não muda
assert.equal(aplicarCep({ ...form, city: "São Paulo" }, { localidade: "Sao Paulo", uf: "SP" }).city, "São Paulo"); // mesma cidade fica como estava
assert.equal(aplicarCep(formDoCadastro({}, {}), via, { sugerir: true }).name, "Maxi Massas Votorantim");
assert.equal(aplicarCep(form, via, { sugerir: true }).name, "Maxi Massas Votorantim"); // era a sugestão do CEP anterior
assert.equal(aplicarCep({ ...form, name: "Maxi Massas Éden" }, via, { sugerir: true }).name, "Maxi Massas Éden");
assert.equal(aplicarCep(form, { localidade: "Leme", uf: "SP", logradouro: "", bairro: "" }).street_address, "Rua A");

assert.equal(sugerirNome("Sorocaba - SP"), "Maxi Massas Sorocaba");
assert.equal(sugerirNome(""), "");
assert.equal(linhaDoEndereco(form), "Rua A, Centro, Sorocaba - SP");
assert.equal(enderecoCompleto(form), true);
assert.equal(enderecoCompleto({ ...form, neighborhood: " " }), false);
assert.deepEqual(faltaNoCadastro({ ...form, personal_phone_for_summary: "", cep: "" }), ["WhatsApp do responsável", "CEP"]);
assert.equal(telefoneLocal("+55 (15) 98765-4321"), "15987654321");
assert.equal(telefoneLocal("5532221111"), "5532221111"); // DDD 55 sem código do país
assert.equal(formatarCpfCnpj("20101159000100"), "20.101.159/0001-00");
assert.equal(formatarCpfCnpj("11144477735"), "111.444.777-35");
assert.equal(formatarCep("18035000"), "18035-000");
console.log("OK cadastroUnidade");
