// O que o sino mostra (24/12/2026). "Estoque baixo" é uma foto do dia: sai um por dia e o de hoje já diz tudo
// o que o de ontem dizia. Em 60 dias eles eram 8 em cada 10 avisos, e o "Pedido entregue" sumia no meio.
// Só o mais novo aparece e conta; os outros avisos ficam todos.
const SO_O_MAIS_NOVO = ["Estoque baixo"];
// Voltam a cada 3 dias enquanto ninguém resolve: a mesma unidade, com o mesmo texto, aparece uma vez só.
const REPETE_IGUAL = ["Unidade nova parada", "Convite sem senha há mais de 24 h"];
// Avisos antigos da conferência automática (até 25/12/2026): alarme falso ou texto técnico. Os novos dizem o que fazer.
const ANTIGOS = /^Sentinela:/;

// `avisos` vem do mais novo para o mais antigo (é a ordem da busca).
export function avisosDoSino(avisos) {
  const vistos = new Set();
  return (avisos || []).filter((aviso) => {
    if (ANTIGOS.test(aviso.title || "")) return false;
    const chave = SO_O_MAIS_NOVO.includes(aviso.title) ? aviso.title : REPETE_IGUAL.includes(aviso.title) ? `${aviso.title}|${aviso.message}` : null;
    if (!chave) return true;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}
