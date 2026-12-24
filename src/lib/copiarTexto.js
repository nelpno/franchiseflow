// Copiar para a área de transferência. Navegador sem permissão (http, iframe, Safari antigo): seleção
// à moda antiga. Devolve true quando copiou, para a tela só dizer "copiado" quando for verdade.
export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = document.createElement("textarea");
    t.value = texto;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    document.body.removeChild(t);
    return ok;
  }
}
