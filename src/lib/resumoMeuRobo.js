/**
 * O que cada bloco do Meu robô mostra fechado (24/12/2026). Funções puras, testadas em resumoMeuRobo.test.mjs.
 *
 * A tela abre com os blocos fechados e o valor atual à vista: quem veio conferir não abre nada, quem veio mudar
 * toca no bloco certo. O texto sai do mesmo formulário que o robô lê, nunca de um campo à parte.
 */
import { rotuloDias } from "./configSave.js";
import { dinheiro, horaCurta, legadoParaModelo, minutosDe, modoDoFrete, numero, preenchido } from "./freteModelo.js";
import { normalizarInstagram, vencido } from "./horarioEspecial.js";

const cheios = (xs) => xs.filter((x) => x !== false && preenchido(x)).map((x) => String(x).trim());
const comMaiuscula = (t) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
const ddmm = (iso) => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`;
const pct = (v) => `${String(numero(v)).replace(".", ",")}%`;

const NOME_FORMA = {
  pix: "Pix", credit: "crédito", debit: "débito", nfc: "aproximação", payment_link: "link",
  meal_voucher: "vale-refeição", food_voucher: "vale-alimentação", cash: "dinheiro",
};

/** (11) 91234-5678, com ou sem o 55 na frente. */
export function telefoneNaTela(v) {
  const n = String(v ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  const m = n.match(/^(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : n;
}

/* ---- Sua unidade ---- */

export function resumoEndereco(f) {
  return cheios([f?.street_address, f?.neighborhood, f?.city]).join(", ") || "Falta o endereço da unidade.";
}

export function resumoNome(f) {
  const perfil = normalizarInstagram(f?.social_media_links?.instagram);
  return cheios([f?.franchise_name || "Falta o nome da unidade.", perfil && `@${perfil}`]).join(" · ");
}

export function resumoAvisos(f) {
  const primeiro = telefoneNaTela(f?.personal_phone_for_summary);
  return primeiro ? cheios([primeiro, telefoneNaTela(f?.personal_phone_extra)]).join(" e ") : "Falta o seu WhatsApp.";
}

/* ---- Entrega e retirada ---- */

const hora = (tipos, campo, lado) =>
  (tipos || []).map((t) => t?.[campo]).filter(preenchido).sort((a, b) => lado * (minutosDe(a) - minutosDe(b)))[0] || "";

function precoDoFrete(modelo) {
  const valores = [];
  let confirma = false;
  for (const tipo of (modelo.grupos || []).flatMap((g) => g.tipos || [])) {
    const taxa = tipo.taxa || {};
    if (taxa.modo === "fixa") valores.push(numero(taxa.valor));
    else if (taxa.modo === "faixas") valores.push(...(taxa.faixas || []).filter((x) => preenchido(x.ate)).map((x) => numero(x.valor)));
    else confirma = true;
  }
  for (const z of modelo.zonas || []) if (!z.nao_atende && !z.especial) valores.push(numero(z.valor));
  const n = valores.filter((x) => x !== null && x !== undefined);
  if (!n.length) return confirma ? "a unidade confirma a taxa" : "";
  const min = Math.min(...n), max = Math.max(...n);
  if (max === 0) return "frete grátis";
  return min === max ? `frete de ${dinheiro(min)}` : `frete de ${dinheiro(min)} a ${dinheiro(max)}`;
}

const diasEHoras = (grupos) => grupos
  .filter((g) => (g.dias || []).length && g.abre && g.fecha)
  .map((g) => `${rotuloDias(g.dias)}, das ${horaCurta(g.abre)} às ${horaCurta(g.fecha)}`)
  .join(" · ");

/** Linhas do bloco Entrega: dias e horário; distância e frete. */
export function resumoEntrega(f) {
  if (f?.has_delivery === false) return ["Desligada"];
  const modo = modoDoFrete(f || {});
  const modelo = modo === "modalidade" ? null : modo === "estruturado" ? f.delivery_pricing : f?._frete_modelo || legadoParaModelo(f || {});
  const grupos = modelo
    ? (modelo.grupos || []).map((g) => ({ dias: g.dias, abre: hora(g.tipos, "inicio", 1), fecha: hora(g.tipos, "fim", -1) }))
    : (f?.delivery_schedule || []).map((g) => ({ dias: g.days, abre: g.delivery_start, fecha: g.delivery_end }));
  const dias = diasEHoras(grupos);
  if (!dias) return ["Falta o dia e o horário de entrega."];
  const raio = numero(modelo ? modelo.raio_km ?? f?.max_delivery_radius_km : f?.max_delivery_radius_km);
  const frete = modelo ? precoDoFrete(modelo) : "frete em texto livre";
  return [dias, cheios([raio ? `Até ${String(raio).replace(".", ",")} km` : "", frete]).join(" · ")].filter(Boolean);
}

/** Linhas do bloco Retirada: como é e onde; horário próprio, quando tem. */
export function resumoRetirada(f) {
  if (!f?.has_pickup) return ["Desligada"];
  const como = `${f.pickup_is_store ? "loja, " : ""}${f.pickup_requires_scheduling !== false ? "com hora combinada" : "é só chegar no horário"}`;
  const onde = preenchido(f.pickup_address) ? String(f.pickup_address).trim() : "no endereço da unidade";
  const dias = f.has_custom_pickup_hours
    ? diasEHoras((f.pickup_schedule || []).map((g) => ({ dias: g?.days, abre: g?.open, fecha: g?.close })))
    : "";
  return [`${comMaiuscula(como)} · ${onde}`, dias].filter(Boolean);
}

/** Os próximos dias marcados: "25/12 fechado · 31/12 das 9h às 13h". */
export function resumoHorarioEspecial(f, hoje) {
  const itens = (Array.isArray(f?.horario_especial) ? f.horario_especial : [])
    .filter((x) => x?.de && !vencido(x, hoje))
    .sort((a, b) => (a.de < b.de ? -1 : a.de > b.de ? 1 : 0));
  if (!itens.length) return "Nenhum dia marcado";
  const frase = (x) => {
    const quando = x.ate && x.ate !== x.de ? `${ddmm(x.de)} a ${ddmm(x.ate)}` : ddmm(x.de);
    const oque = x.tipo === "horario" ? `das ${horaCurta(x.abre)} às ${horaCurta(x.fecha)}` : "fechado";
    const vale = x.vale === "entrega" ? " (só entrega)" : x.vale === "retirada" ? " (só retirada)" : "";
    return `${quando} ${oque}${vale}`;
  };
  return itens.slice(0, 3).map(frase).join(" · ") + (itens.length > 3 ? ` · e mais ${itens.length - 3}` : "");
}

/* ---- Pagamento ---- */

export function resumoVale(f) {
  return cheios(Array.isArray(f?.vale_bandeiras) ? f.vale_bandeiras : []).join(", ") || "Nenhuma bandeira marcada";
}

export function resumoQuandoPaga(f, { temPix = true } = {}) {
  return comMaiuscula(cheios([
    temPix && f?.has_delivery !== false && (f?.pix_on_delivery ? "Pix pode ser pago na entrega" : "Pix pago antes da entrega"),
    f?.has_pickup && (f?.pickup_pay_on_pickup ? "retirada paga ao buscar" : "retirada paga antes"),
    f?.accepts_reservation_without_payment ? "pedido para outro dia sem pagar antes" : "",
  ]).join(" · "));
}

/** Linhas do bloco Pix: a chave; titular e banco. */
export function resumoPix(f) {
  const chave = String(f?.pix_key_data || "").trim();
  return chave ? [chave, cheios([f?.pix_holder_name, f?.pix_bank]).join(", ")].filter(Boolean) : ["Falta a chave Pix."];
}

export const resumoLink = (f) => (preenchido(f?.payment_link) ? String(f.payment_link).trim() : "Você manda o link na hora");

/** metodos = as formas marcadas que têm taxa ({ value, label }). */
export function resumoTaxas(f, metodos = []) {
  const taxas = metodos.filter((m) => numero(f?.payment_fees?.[m.value]) > 0)
    .map((m) => `${NOME_FORMA[m.value] || String(m.label).toLowerCase()} ${pct(f.payment_fees[m.value])}`)
    .join(", ");
  return cheios([f?.charges_card_fee_to_customer ? "O cliente paga a taxa" : "Você paga a taxa", taxas]).join(" · ");
}

/* ---- Vendedor ---- */

export const resumoAtendente = (f) => String(f?.agent_name || "").trim() || "Falta o nome da atendente.";
export const resumoCardapio = (f) => (f?.catalog_image_url ? "Imagem pronta para o robô mandar" : "Sem cardápio para mandar ao cliente");
