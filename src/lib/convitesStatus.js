// Status do convite da unidade para o cartão em Franquias (29/11/2026, jornada da franqueada nova).
// Antes o admin só via "Sem usuário vinculado": não sabia se o convite foi aberto, se a senha foi
// criada nem quando a pessoa entrou. Linha vem da RPC get_convites_status (uma por unidade). Puro.

const DIA_MS = 24 * 60 * 60 * 1000;

function dataCurta(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // dd/mm no horário de Brasília (UTC-3 fixo)
  const brt = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return `${String(brt.getUTCDate()).padStart(2, "0")}/${String(brt.getUTCMonth() + 1).padStart(2, "0")}`;
}

// Normaliza o e-mail do convite: o Auth grava em minúscula e o vínculo compara assim.
export function normalizarEmailConvite(email) {
  return String(email || "").trim().toLowerCase();
}

// Primeiro nome do responsável, para o e-mail do convite ("Danilo"). Vazio se não houver.
export function primeiroNome(nome) {
  const n = String(nome || "").trim();
  if (!n || n.includes("@")) return "";
  return n.split(/\s+/)[0];
}

/**
 * @param {object|null} st  linha da RPC: { email, invited_at, conta_criada_em, ultimo_acesso_em, primeiro_pedido_em }
 * @param {Date} agora
 * @returns {{ texto: string, tom: 'alerta'|'ok'|'neutro' } | null}  null = nada a mostrar
 */
export function statusDoConvite(st, agora = new Date()) {
  if (!st || !st.email) return null;
  if (st.primeiro_pedido_em) {
    return { texto: `1º pedido enviado ${dataCurta(st.primeiro_pedido_em)}`, tom: "ok" };
  }
  if (!st.conta_criada_em) {
    const venceu = st.invited_at && agora.getTime() - new Date(st.invited_at).getTime() > DIA_MS;
    return {
      texto: `Convite enviado ${dataCurta(st.invited_at)} · ainda não criou a senha${venceu ? " (link vencido: reenvie)" : ""}`,
      tom: "alerta",
    };
  }
  const ultimo = st.ultimo_acesso_em || st.conta_criada_em;
  const parado = agora.getTime() - new Date(ultimo).getTime() > 2 * DIA_MS;
  return {
    texto: `Criou a senha ${dataCurta(st.conta_criada_em)} · último acesso ${dataCurta(ultimo)} · sem 1º pedido`,
    tom: parado ? "alerta" : "neutro",
  };
}
