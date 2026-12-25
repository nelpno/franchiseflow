// O que deu errado ao entrar, pedir o link ou criar a senha, em português e com o que fazer (24/12/2026).
// Puro. `tipo` decide a ação da tela: "senha" oferece o link, e só ele conta para a pausa de 5 tentativas
// (antes, internet caída também contava e travava quem estava com a senha certa).
export function erroEntrada(error) {
  const code = String(error?.code || "");
  const msg = String(error?.message || "");
  const status = Number(error?.status) || 0;

  if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) {
    return { tipo: "senha", texto: "E-mail ou senha não conferem. Toque no olho para ver o que digitou." };
  }
  if (code === "email_not_confirmed" || /email not confirmed/i.test(msg)) {
    return { tipo: "senha", texto: "Falta criar a sua senha. Peça o link e crie agora." };
  }
  if (status === 429 || /rate.?limit|only request this after|too many/i.test(`${code} ${msg}`)) {
    const segundos = msg.match(/after (\d+) seconds?/i)?.[1];
    return { tipo: "limite", texto: segundos ? `Espere ${segundos} segundos e tente de novo.` : "Muitos pedidos seguidos. Espere alguns minutos e tente de novo." };
  }
  // Chrome: Failed to fetch. Firefox: NetworkError. Safari: Load failed.
  if (/failed to fetch|networkerror|load failed|network request failed|tempo limite/i.test(msg)) {
    return { tipo: "rede", texto: "Sem conexão. Confira a internet e tente de novo." };
  }
  if (code === "session_not_found" || code === "session_expired" || /session missing|session.*(expired|not found)|jwt expired/i.test(msg)) {
    return { tipo: "sessao", texto: "Este link venceu. Peça outro para criar a senha." };
  }
  if (code === "weak_password" || /password.*(weak|leaked|pwned|at least)/i.test(msg)) {
    return { tipo: "fraca", texto: "Essa senha é fácil de adivinhar. Escolha outra." };
  }
  if (code === "user_banned") return { tipo: "outro", texto: "Este acesso está desligado. Fale com a Maxi." };
  return { tipo: "outro", texto: "Não deu certo agora. Tente de novo em instantes." };
}
