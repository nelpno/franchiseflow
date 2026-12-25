// "Pôr o app na tela do celular" (24/12/2026). O manifest já existia (public/manifest.json); aqui só se guarda
// o convite que o Chrome do Android oferece logo ao abrir (beforeinstallprompt), para a tela usar quando a
// pessoa tocar. Por isso Login.jsx importa este arquivo: ele precisa estar de pé antes da trilha abrir.
let convite = null;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    convite = e;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    convite = null;
    avisar();
  });
}

export const conviteGuardado = () => convite;

export function ouvirConvite(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

// true = a pessoa aceitou. O convite só serve uma vez.
export async function instalar() {
  const atual = convite;
  if (!atual) return false;
  convite = null;
  avisar();
  atual.prompt();
  const { outcome } = await atual.userChoice;
  return outcome === "accepted";
}

// "app" = já abriu pelo ícone; "iphone" e "droid" (Android) = celular no navegador; null = computador (não mostra nada).
// iPad novo se apresenta como Mac: o toque múltiplo entrega.
export function ondeEstou({ userAgent = "", maxTouchPoints = 0, standalone = false } = {}) {
  if (standalone) return "app";
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return "iphone";
  if (/Android/i.test(userAgent)) return "droid";
  return null;
}
