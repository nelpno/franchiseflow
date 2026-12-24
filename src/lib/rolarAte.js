// Leva até um cartão da própria tela e o destaca por um instante (atalho ?ir=verba em Marketing).
// Já inteiro na tela (computador, duas colunas): só destaca, sem mexer na rolagem.
export function rolarAte(id) {
  const el = document.getElementById(id);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (r.top < 64 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: "smooth", block: "start" });
  el.classList.add("ring-2", "ring-brand/40");
  setTimeout(() => el.classList.remove("ring-2", "ring-brand/40"), 2500);
  return true;
}
