// "Clientes esperam sua resposta" (Início): regras puras. O banco já tira quem foi respondido, quem comprou e quem
// se despediu; aqui sai o aviso que acabou de chegar (a pessoa ainda está lendo o WhatsApp) e quem ela já abriu hoje.
const MIN = 60 * 1000;
export const ESPERA_MINIMA_MS = 15 * MIN;
export const VALE_JA_ABRI_MS = 24 * 60 * MIN;

export const chaveJaAbri = (evoId) => `esperando_abertos_${evoId}`;

/** abertos = { [tel]: hora em que tocou em Responder }. Aviso novo do mesmo cliente volta a aparecer. */
export function quemEspera(lista, abertos = {}, agora = Date.now()) {
  return (lista || []).filter((c) => {
    const ultimo = Date.parse(c?.ultimo);
    if (!c?.tel || !Number.isFinite(ultimo) || agora - ultimo < ESPERA_MINIMA_MS) return false;
    return !(abertos[c.tel] > ultimo);
  });
}

export function marcarAberto(abertos, tel, agora = Date.now()) {
  const vivos = Object.entries(abertos || {}).filter(([, quando]) => agora - quando < 2 * VALE_JA_ABRI_MS);
  return { ...Object.fromEntries(vivos), [tel]: agora };
}

export function haQuantoTempo(iso, agora = Date.now()) {
  const min = Math.max(0, Math.round((agora - Date.parse(iso)) / MIN));
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `há ${h} h` : h < 36 ? "há 1 dia" : "há 2 dias";
}

export const tituloEspera = (n) => (n === 1 ? "1 cliente espera sua resposta" : `${n} clientes esperam sua resposta`);

/** O aviso do robô fala com a unidade ("Favor confirmar..."); tira só o "Cliente Fulana" repetido do nome em cima. */
export function motivoCurto(motivo) {
  const t = String(motivo || "").replace(/\s+/g, " ").trim().replace(/^(aviso|lembrete):\s*/i, "");
  return t.length > 180 ? `${t.slice(0, 177).replace(/\s+\S*$/, "")}...` : t;
}
