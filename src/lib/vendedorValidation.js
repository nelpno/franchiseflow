/**
 * Regras da tela "Meu robô" (plano 06 revisado + plano de frete 12/09/2026). Funções puras.
 *
 * Cada regra diz de quais campos depende e em qual bloco da tela eles estão (o "mr-<bloco>" de FranchiseSettings). Se esta tela mexeu num deles, a regra BARRA o avanço e
 * o salvar; se não mexeu, aparece só como aviso. Ninguém fica preso por um problema antigo que não
 * criou agora — medido em 12/09: 9 unidades têm "bot"/"IA" no nome da atendente, 11 têm raio fora
 * de 1 a 60 km, 3 repassam a taxa de cartão sem percentual, 5 têm entrega sem horário.
 *
 * O que NÃO é regra (revisão adversarial do plano 06):
 *   - link de pagamento sem URL é o normal (a unidade manda o link na hora) — só aviso de formato;
 *   - corte de pedidos igual ao início da entrega é a operação da Bauru — só barra corte DEPOIS do fim.
 */
import { validateDeliverySchedule, rotuloDias } from "./configSave.js";
import { modoDoFrete, legadoParaModelo, problemasDoModelo } from "./freteModelo.js";
import { hojeBRT, problemasHorarioEspecial, normalizarInstagram, instagramValido } from "./horarioEspecial.js";

// Acima disso a janela não responde "em quanto tempo chega" (Bauru, 3 h, é a operação dela e fica de fora).
const JANELA_LONGA_MIN = 180;
const horaCurta = (hhmm) => String(hhmm || "").replace(/^0?(\d{1,2}):(\d{2}).*$/, (_, h, m) => (m === "00" ? `${h}h` : `${h}h${m}`));
function entregaSoNaJanelaLonga(f) {
  if (f.has_delivery === false) return null;
  const modo = modoDoFrete(f);
  if (modo === "modalidade") return null;
  const modelo = modo === "estruturado" ? f.delivery_pricing : f._frete_modelo || legadoParaModelo(f);
  const tipos = (modelo?.grupos || []).filter((g) => (g?.dias || []).length).flatMap((g) => g.tipos || []);
  if (!tipos.length || tipos.some((t) => t?.promessa === "minutos")) return null;
  let maior = null;
  for (const t of tipos) {
    const ini = minutos(t?.inicio), fim = minutos(t?.fim);
    if (ini !== null && fim !== null && fim - ini > JANELA_LONGA_MIN && (!maior || fim - ini > maior.dur)) maior = { dur: fim - ini, t };
  }
  return maior &&
    `A entrega está "Dentro do horário" (das ${horaCurta(maior.t.inicio)} às ${horaCurta(maior.t.fim)}): quando o cliente pergunta em quanto tempo chega, o robô só diz esse horário. Se você entrega em até um tempo depois do pedido, marque "Em até X min" em Como chega ao cliente.`;
}

const digitos = (v) => String(v ?? "").replace(/\D/g, "");
const vazio = (v) => v === null || v === undefined || String(v).trim() === "";
const minutos = (hhmm) => {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const entrega = (f) => f.has_delivery !== false;
const usaMetodo = (f, metodo) =>
  (entrega(f) && (f.payment_delivery || []).includes(metodo)) ||
  (!!f.has_pickup && (f.payment_pickup || []).includes(metodo));

const METODOS_COM_TAXA = ["credit", "debit", "nfc", "payment_link", "meal_voucher", "food_voucher"];
const ROTULO_METODO = { credit: "Crédito", debit: "Débito", nfc: "Aproximação", payment_link: "Link", meal_voucher: "Vale-refeição", food_voucher: "Vale-alimentação" };

// Palavra inteira, não pedaço: "Roberta" e "Maria" passam; "Ana IA", "Robô Ana" e "Assistente" não.
const PALAVRAS_DE_ROBO = ["bot", "chatbot", "virtual", "assistente", "robo", "robô", "ia"];
export function nomeDeRobo(nome) {
  return String(nome || "").toLowerCase().split(/[^a-z0-9à-öø-ÿ]+/).some((p) => PALAVRAS_DE_ROBO.includes(p));
}

function maiorFaixaKm(schedule) {
  let maior = null;
  for (const g of Array.isArray(schedule) ? schedule : []) {
    if (g?.charges_fee === false || !Array.isArray(g?.fee_rules)) continue;
    for (const r of g.fee_rules) {
      const km = Number(String(r?.max_km ?? "").replace(",", "."));
      if (!vazio(r?.fee) && km > 0 && (maior === null || km > maior)) maior = km;
    }
  }
  return maior;
}

const temHorario = (schedule) =>
  Array.isArray(schedule) && schedule.length > 0 &&
  schedule.every((g) => (g?.days || []).length > 0 && !vazio(g?.delivery_start) && !vazio(g?.delivery_end));

function corteDepoisDoFim(schedule) {
  for (const g of Array.isArray(schedule) ? schedule : []) {
    const corte = minutos(g?.order_cutoff), fim = minutos(g?.delivery_end);
    if (corte !== null && fim !== null && corte > fim) {
      return `${rotuloDias(g.days)}: o limite de pedidos (${g.order_cutoff}) passa do fim da entrega (${g.delivery_end}).`;
    }
  }
  return null;
}

function retiradaInvertida(pickupSchedule) {
  for (const g of Array.isArray(pickupSchedule) ? pickupSchedule : []) {
    const abre = minutos(g?.open), fecha = minutos(g?.close);
    if (abre !== null && fecha !== null && abre >= fecha) {
      return `Retirada ${rotuloDias(g.days)}: abre ${g.open} e fecha ${g.close}. O fechamento tem de ser depois.`;
    }
  }
  return null;
}

function formatoPixEstranho(f) {
  const chave = String(f.pix_key_data || "").trim();
  if (!chave || !f.pix_key_type) return null;
  const n = digitos(chave);
  const ok = {
    cpf: () => n.length === 11,
    cnpj: () => n.length === 14,
    phone: () => n.replace(/^55(?=\d{10,11}$)/, "").length >= 10 && n.replace(/^55(?=\d{10,11}$)/, "").length <= 11,
    email: () => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chave),
    random: () => /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(chave),
  }[f.pix_key_type];
  if (!ok || ok()) return null;
  const tipo = { cpf: "CPF (11 números)", cnpj: "CNPJ (14 números)", phone: "telefone (DDD + número)", email: "e-mail", random: "chave aleatória" }[f.pix_key_type];
  return `A chave Pix não parece ${tipo}. Confira: o robô manda exatamente o que está escrito.`;
}

const REGRAS = [
  // Etapa 1 — Sua unidade
  {
    etapa: 1, bloco: "nome", campos: ["social_media_links"],
    checar: (f) => { const v = normalizarInstagram(f.social_media_links?.instagram); return v !== "" && !instagramValido(v) && "Instagram da loja: só o nome do perfil, com letras, números, ponto ou _ (sem espaço)."; },
  },
  { etapa: 1, bloco: "nome", campos: ["franchise_name"], checar: (f) => vazio(f.franchise_name) && "Preencha o nome da unidade." },
  {
    etapa: 1, bloco: "endereco", campos: ["street_address", "neighborhood", "city"],
    checar: (f) => (vazio(f.street_address) || vazio(f.neighborhood) || vazio(f.city)) &&
      "Preencha rua e número, bairro e cidade: o robô calcula a distância da entrega a partir daqui.",
  },
  {
    etapa: 1, bloco: "avisos", campos: ["personal_phone_for_summary"],
    checar: (f) => {
      const n = digitos(f.personal_phone_for_summary).replace(/^55(?=\d{10,11}$)/, "");
      return (n.length < 10 || n.length > 11) && "Seu WhatsApp precisa de DDD + número (10 ou 11 dígitos): é para ele que vão os pedidos fechados.";
    },
  },
  {
    etapa: 1, bloco: "avisos", campos: ["personal_phone_extra"],
    checar: (f) => {
      const n = digitos(f.personal_phone_extra).replace(/^55(?=\d{10,11}$)/, "");
      if (!n) return false;
      if (n.length < 10 || n.length > 11) return "O 2º WhatsApp precisa de DDD + número (10 ou 11 dígitos), ou fique vazio.";
      const p = digitos(f.personal_phone_for_summary).replace(/^55(?=\d{10,11}$)/, "");
      return n === p && "O 2º WhatsApp é igual ao primeiro: deixe vazio ou coloque o número de outra pessoa.";
    },
  },

  // Etapa 2 — Entrega e retirada
  { etapa: 2, bloco: "entrega", campos: ["has_delivery", "has_pickup"], checar: (f) => !entrega(f) && !f.has_pickup && "Ligue a entrega ou a retirada: sem nenhuma, o robô não tem como vender." },
  {
    etapa: 2, bloco: "entrega", campos: ["has_delivery", "delivery_schedule"],
    checar: (f) => {
      if (!entrega(f)) return null;
      const s = f.delivery_schedule;
      // No cartão "Entrega", janela em branco sai pela regra do cartão, com o dia e como fechar o dia (Imirim 16/09:
      // a mensagem genérica vinha na frente e não dizia que era a terça em "--:--").
      const falta = modoDoFrete(f) === "modalidade"
        ? !temHorario(s)
        : !(Array.isArray(s) && s.length > 0 && s.every((g) => (g?.days || []).length > 0));
      return falta && "Defina os dias e o horário de entrega (sem isso o WhatsApp não conecta).";
    },
  },
  {
    etapa: 2, bloco: "entrega", campos: ["delivery_schedule"],
    checar: (f) => {
      const p = entrega(f) && modoDoFrete(f) === "modalidade" ? validateDeliverySchedule(f.delivery_schedule) : [];
      return p.length > 0 && `Frete: ${p[0]}${p.length > 1 ? ` (e mais ${p.length - 1})` : ""}. Preencha ou apague a linha.`;
    },
  },
  { etapa: 2, bloco: "entrega", campos: ["delivery_schedule"], checar: (f) => entrega(f) && modoDoFrete(f) === "modalidade" && corteDepoisDoFim(f.delivery_schedule) },
  // Cartão "Entrega" (frete por km/valor único e frete calculado): a regra lê o que a tela mostra.
  {
    etapa: 2, bloco: "entrega", campos: ["_frete_modelo", "delivery_pricing", "delivery_schedule", "avg_prep_time_minutes"],
    checar: (f) => {
      if (!entrega(f)) return null;
      const modo = modoDoFrete(f);
      if (modo === "modalidade") return null;
      const modelo = modo === "estruturado" ? f.delivery_pricing : f._frete_modelo || legadoParaModelo(f);
      const p = problemasDoModelo(modelo, { estruturado: modo === "estruturado" });
      return p.length > 0 && `${p[0].msg}${p.length > 1 ? ` (e mais ${p.length - 1})` : ""}`;
    },
  },
  // O raio vem depois das faixas, como na tela: a primeira mensagem é a do primeiro campo errado.
  {
    etapa: 2, bloco: "entrega", campos: ["has_delivery", "max_delivery_radius_km"],
    checar: (f) => entrega(f) && !(Number(f.max_delivery_radius_km) >= 1 && Number(f.max_delivery_radius_km) <= 60) &&
      "Preencha o raio máximo de entrega, entre 1 e 60 km.",
  },
  {
    etapa: 2, bloco: "entrega", campos: ["max_delivery_radius_km", "delivery_schedule"],
    checar: (f) => {
      const maior = entrega(f) ? maiorFaixaKm(f.delivery_schedule) : null;
      return maior !== null && Number(f.max_delivery_radius_km) > 0 && Number(f.max_delivery_radius_km) < maior &&
        `O raio (${f.max_delivery_radius_km} km) é menor que a maior faixa de frete (${maior} km): o robô recusaria quem está nessa faixa.`;
    },
  },
  // Entrega só "Dentro do horário" com horário longo (23/11/2026, 16 unidades): "quando chega?" vira "entre 9h e 18h".
  // Só aviso: a janela é escolha válida (Bauru 16h–19h não aparece); some quando alguém marca "Em até X min".
  { etapa: 2, bloco: "entrega", soAviso: true, campos: ["_frete_modelo", "delivery_pricing", "delivery_schedule", "avg_prep_time_minutes"], checar: entregaSoNaJanelaLonga },
  { etapa: 2, bloco: "retirada", campos: ["pickup_schedule", "has_custom_pickup_hours", "has_pickup"], checar: (f) => !!f.has_pickup && retiradaInvertida(f.pickup_schedule) },
  { etapa: 2, bloco: "horario-especial", campos: ["horario_especial"], checar: (f) => problemasHorarioEspecial(f.horario_especial, hojeBRT())[0] || null },

  // Etapa 3 — Pagamento
  { etapa: 3, bloco: "formas", campos: ["has_delivery", "payment_delivery"], checar: (f) => entrega(f) && !(f.payment_delivery || []).length && "Marque ao menos uma forma de pagamento na entrega." },
  { etapa: 3, bloco: "formas", campos: ["has_pickup", "payment_pickup"], checar: (f) => !!f.has_pickup && !(f.payment_pickup || []).length && "Marque ao menos uma forma de pagamento na retirada." },
  {
    etapa: 3, bloco: "pix", campos: ["payment_delivery", "payment_pickup", "pix_key_data"],
    checar: (f) => usaMetodo(f, "pix") && vazio(f.pix_key_data) && "Pix marcado: preencha a chave (o robô manda essa chave para o cliente pagar).",
  },
  { etapa: 3, bloco: "pix", soAviso: true, campos: ["pix_key_data", "pix_key_type"], checar: formatoPixEstranho },
  {
    // Pix no cardápio (retirada): o código sai da chave, do tipo e do titular; faltando, o botão não aparece certo (só aviso)
    etapa: 3, bloco: "pix", soAviso: true, campos: ["pix_no_cardapio", "has_pickup", "payment_pickup", "pickup_pay_on_pickup", "pix_on_delivery", "pix_key_data", "pix_key_type", "pix_holder_name"],
    checar: (f) => {
      if (!f.pix_no_cardapio || !f.has_pickup || !(f.payment_pickup || []).includes("pix")) return null; // 15/11/2026: vale também para quem recebe na hora
      const falta = [vazio(f.pix_key_data) && "a chave Pix", vazio(f.pix_key_type) && "o tipo da chave", vazio(f.pix_holder_name) && "o nome do titular"].filter(Boolean);
      return falta.length > 0 && `Pix no cardápio está ligado: preencha ${falta.join(", ")} (o código Pix e o nome de quem recebe saem daí).`;
    },
  },
  {
    etapa: 3, bloco: "taxas", campos: ["charges_card_fee_to_customer", "payment_fees", "payment_delivery", "payment_pickup"],
    checar: (f) => {
      if (!f.charges_card_fee_to_customer) return null;
      const faltam = METODOS_COM_TAXA.filter((m) => usaMetodo(f, m) && vazio(f.payment_fees?.[m]));
      return faltam.length > 0 &&
        `"Repassar taxa" está ligado: preencha o percentual de ${faltam.map((m) => ROTULO_METODO[m]).join(", ")} (0 também vale).`;
    },
  },
  {
    etapa: 3, bloco: "link", soAviso: true, campos: ["payment_link"],
    checar: (f) => !vazio(f.payment_link) && !/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(String(f.payment_link).trim()) &&
      "O link de pagamento não parece um endereço (https://...). Sem link, o robô diz que a unidade envia na hora.",
  },

  // Etapa 4 — Seu vendedor
  {
    etapa: 4, bloco: "atendente", campos: ["agent_name"],
    checar: (f) => (vazio(f.agent_name) ? "Preencha o nome da atendente." :
      nomeDeRobo(f.agent_name) && 'Use nome de pessoa para a atendente, sem "bot", "IA", "robô", "assistente" ou "virtual".'),
  },
];

/**
 * @param {number|null} etapa  1-4, ou null para todas
 * @param {object} form        formData da tela
 * @param {string[]} alterados campos que esta tela mudou desde que abriu
 * @param {{novo?: boolean}} opts novo = configuração ainda não existe (tudo barra)
 * @returns {{erros: string[], avisos: string[], etapaErro: number|null, itens: {etapa:number, bloco:string, msg:string, barra:boolean}[]}}
 *   etapaErro = etapa do primeiro erro; itens = as mesmas mensagens com o bloco da tela em que se conserta
 */
export function validarEtapa(etapa, form, alterados = [], { novo = false } = {}) {
  const mexeu = new Set(alterados);
  const erros = [];
  const avisos = [];
  const itens = [];
  let etapaErro = null;
  for (const regra of REGRAS) {
    if (etapa && regra.etapa !== etapa) continue;
    const msg = regra.checar(form || {});
    if (!msg) continue;
    const barra = !regra.soAviso && (novo || regra.campos.some((c) => mexeu.has(c)));
    if (barra && etapaErro === null) etapaErro = regra.etapa;
    (barra ? erros : avisos).push(msg);
    itens.push({ etapa: regra.etapa, bloco: regra.bloco, msg, barra });
  }
  return { erros, avisos, etapaErro, itens };
}

export function validarTudo(form, alterados, opts) {
  return validarEtapa(null, form, alterados, opts);
}
