/**
 * Horário especial com data e Instagram da loja (06/11/2026; SPEC bots/vendedor/docs/plans/2026-11-dados-da-loja).
 * Funções puras. O formato é o que o robô lê (V5 › Customer Context, DistanceService › Cota Frete,
 * EnviaPedidoFechado › Prepare Sale Data): franchise_configurations.horario_especial =
 *   [{ de: "AAAA-MM-DD", ate: "AAAA-MM-DD", tipo: "fechado" | "horario", abre: "HH:MM", fecha: "HH:MM",
 *      vale: "ambos" | "entrega" | "retirada", motivo?: "Férias" | "Evento externo" | … }]
 * motivo (26/11/2026, pedido de Suzano): opcional, texto curto que o robô conta ao cliente ("fechado por férias"), para
 * ele saber que é só naquela data. Sem motivo, o item sai igual ao de antes (sem a chave).
 * "Horário diferente" no BANCO é sempre de um dia só (de = ate): o robô e as funções SQL do cardápio assumem isso.
 * Na TELA (07/12/2026, pedido de Suzano) ele aceita período De/Até: normalizarHorarioEspecial desdobra em um item por dia
 * ao salvar e agruparHorarioDiferente junta de volta os dias seguidos iguais ao abrir. "Fechado" segue como período no banco.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^\d{2}:\d{2}$/;
const minutos = (t) => (HHMM.test(String(t || "")) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
export const MAX_DIAS_PERIODO = 62;

/** Motivos prontos do horário especial (o select da tela); "Outro" abre o campo de texto. */
export const MOTIVOS_HORARIO_ESPECIAL = ["Feriado", "Férias", "Recesso", "Evento externo", "Manutenção"];
export const MAX_MOTIVO = 40;

/** Motivo como vai ao banco e ao robô: uma linha, sem aspas nem símbolos, até 40 letras; vazio = sem motivo. */
export function limparMotivo(v) {
  return String(v ?? "").replace(/[^\p{L}\p{N} .,()/-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, MAX_MOTIVO).trim();
}

/** Hoje em São Paulo, "AAAA-MM-DD" (nunca toISOString: em BRT volta um dia depois das 21h). */
export function hojeBRT(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

const somarDias = (iso, n) => { const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)); return d.toISOString().slice(0, 10); };
const diasEntre = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);

// sem data válida não é "vencido": é item incompleto (o salvar avisa)
export const vencido = (item, hoje) => { const fim = String(item?.ate || item?.de || ""); return ISO.test(fim) && fim < hoje; };

/** Item novo SEM data: a pessoa escolhe (nascer "fechado hoje" fecharia o robô hoje num toque sem querer). */
export function novoItem() {
  return { de: "", ate: "", tipo: "fechado", vale: "ambos" };
}

/**
 * O que vai ao banco: tira os vencidos (até < hoje), completa "até" e "vale", limpa abre/fecha do "fechado", desdobra
 * "horário diferente" com período em um item por dia (de = ate) e ordena.
 * Idempotente (roda no que a tela abriu e no que vai salvar: só o que a pessoa mudou entra no diff).
 */
export function normalizarHorarioEspecial(lista, hoje, { hasDelivery = true, hasPickup = true } = {}) {
  const duas = hasDelivery && hasPickup;
  return (Array.isArray(lista) ? lista : [])
    .filter((x) => x && ISO.test(String(x.de || "")))
    // "só entrega"/"só retirada" de uma modalidade que a unidade desligou sai (virar "ambos" fecharia a outra)
    .filter((x) => !(x.vale === "entrega" && !hasDelivery) && !(x.vale === "retirada" && !hasPickup))
    .flatMap((x) => {
      const tipo = x.tipo === "horario" ? "horario" : "fechado";
      const ate = ISO.test(String(x.ate || "")) && x.ate >= x.de ? x.ate : x.de;
      const vale = duas && (x.vale === "entrega" || x.vale === "retirada") ? x.vale : "ambos";
      const out = { de: x.de, ate, tipo, vale };
      if (tipo === "horario") { out.abre = String(x.abre || ""); out.fecha = String(x.fecha || ""); }
      const motivo = limparMotivo(x.motivo);
      if (motivo) out.motivo = motivo;
      if (tipo !== "horario" || ate === x.de) return [out];
      // período sem fim razoável não se desdobra (o salvar já barra; aqui só não explode a lista)
      const dias = Math.min(diasEntre(x.de, ate) + 1, MAX_DIAS_PERIODO);
      return Array.from({ length: dias }, (_, k) => { const d = somarDias(x.de, k); return { ...out, de: d, ate: d }; });
    })
    .filter((x) => !vencido(x, hoje))
    .sort((a, b) => (a.de < b.de ? -1 : a.de > b.de ? 1 : a.vale < b.vale ? -1 : a.vale > b.vale ? 1 : a.tipo < b.tipo ? -1 : a.tipo > b.tipo ? 1 : 0));
}

/**
 * Para a TELA: junta em um item só os "horário diferente" de dias seguidos com abre, fecha, vale e motivo iguais
 * (até MAX_DIAS_PERIODO dias). Inverso de desdobrar em normalizarHorarioEspecial: desdobrar(agrupar(x)) = x.
 * "Fechado" e item incompleto passam como estão.
 */
export function agruparHorarioDiferente(lista) {
  const itens = (Array.isArray(lista) ? lista : []).filter(Boolean);
  const chave = (x) => [x.abre || "", x.fecha || "", x.vale || "ambos", x.motivo || ""].join("|");
  const abertos = new Map(); // chave -> grupo que termina em "ate"
  const saida = [];
  [...itens].sort((a, b) => (String(a.de) < String(b.de) ? -1 : String(a.de) > String(b.de) ? 1 : 0)).forEach((x) => {
    const diaUnico = x.tipo === "horario" && ISO.test(String(x.de || "")) && (!x.ate || x.ate === x.de);
    if (!diaUnico) { saida.push(x); return; }
    const g = abertos.get(chave(x));
    if (g && somarDias(g.ate, 1) === x.de && diasEntre(g.de, x.de) + 1 <= MAX_DIAS_PERIODO) { g.ate = x.de; return; }
    const novo = { ...x, ate: x.de };
    abertos.set(chave(x), novo);
    saida.push(novo);
  });
  return saida;
}

const cruza = (a, b) => a.de <= b.ate && b.de <= a.ate && (a.vale === "ambos" || b.vale === "ambos" || a.vale === b.vale);
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Problemas que barram o salvar (lista normalizada ou não). Vencido não é problema: sai ao salvar. */
export function problemasHorarioEspecial(lista, hoje) {
  const itens = (Array.isArray(lista) ? lista : []).filter((x) => x && !vencido(x, hoje));
  const erros = [];
  itens.forEach((x) => {
    const de = String(x.de || ""), ate = String(x.ate || de);
    if (!ISO.test(de)) { erros.push("Horário especial: escolha a data."); return; }
    if (!ISO.test(ate) || ate < de) erros.push(`Horário especial de ${ddmm(de)}: a data final vem antes da inicial.`);
    else if (diasEntre(de, ate) + 1 > MAX_DIAS_PERIODO) erros.push(`Horário especial de ${ddmm(de)}: período de até ${MAX_DIAS_PERIODO} dias.`);
    if (x.tipo === "horario") {
      const a = minutos(x.abre), f = minutos(x.fecha);
      if (a === null || f === null) erros.push(`Horário especial de ${ddmm(de)}: preencha a hora de abrir e de fechar.`);
      else if (a >= f) erros.push(`Horário especial de ${ddmm(de)}: a hora de fechar tem de ser depois da de abrir.`);
    }
  });
  const norm = itens.map((x) => ({ de: String(x.de || ""), ate: String(x.ate || x.de || ""), vale: x.vale || "ambos" })).filter((x) => ISO.test(x.de) && ISO.test(x.ate));
  for (let i = 0; i < norm.length; i++) for (let j = i + 1; j < norm.length; j++) {
    if (cruza(norm[i], norm[j])) { erros.push(`Horário especial: dois itens caem no mesmo dia (${ddmm(norm[i].de > norm[j].de ? norm[i].de : norm[j].de)}). Deixe um só por dia.`); return [...new Set(erros)]; }
  }
  return [...new Set(erros)];
}

// ---------- Instagram da loja ----------
/** Só o usuário: sem @, sem instagram.com/, sem ?igsh=…, em minúsculas. */
export function normalizarInstagram(v) {
  return String(v ?? "").trim().replace(/^@+/, "").replace(/^(https?:\/\/)?([a-z0-9-]+\.)?(instagram\.com|instagr\.am)\//i, "").replace(/[/?#].*$/, "").trim().toLowerCase();
}
export const instagramValido = (v) => { const u = normalizarInstagram(v); return /^[a-z0-9._]{1,30}$/.test(u) && !/instagram\.com|instagr\.am/.test(u); };
