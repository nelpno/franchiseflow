// Busca de nome como a pessoa digita: sem acento, sem diferença de maiúscula e com as palavras em qualquer ordem
// ("brocolis canelone" acha "Canelone Brócolis e Mussarela"). Uso: casaBusca(produto.product_name, termo).
export function semAcento(s) {
  return String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** `textos`: um texto ou vários (nome, categoria...). Termo vazio casa com tudo. */
export function casaBusca(textos, termo) {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return true;
  const alvo = (Array.isArray(textos) ? textos : [textos]).map(semAcento).join(" ");
  return palavras.every((p) => alvo.includes(p));
}

/** Nome OU telefone: com 4 dígitos ou mais, o número casa mesmo digitado com parênteses, espaço ou traço. */
export function casaPessoa({ nome, telefone }, termo) {
  if (casaBusca(nome, termo)) return true;
  const letras = /\p{L}/u.test(String(termo ?? ""));
  const digitos = String(termo ?? "").replace(/\D/g, "");
  return !letras && digitos.length >= 3 && String(telefone ?? "").replace(/\D/g, "").includes(digitos);
}
