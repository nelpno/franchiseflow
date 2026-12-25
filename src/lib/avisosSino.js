// O que o sino mostra (24/12/2026). "Estoque baixo" é uma foto do dia: sai um por dia e o de hoje já diz tudo
// o que o de ontem dizia. Em 60 dias eles eram 8 em cada 10 avisos, e o "Pedido entregue" sumia no meio.
// Só o mais novo aparece e conta; os outros avisos ficam todos.
const SO_O_MAIS_NOVO = ["Estoque baixo"];
// Avisos antigos da conferência automática (até 25/12/2026): alarme falso ou texto técnico. Os novos dizem o que fazer.
const ANTIGOS = /^Sentinela:/;

// `avisos` vem do mais novo para o mais antigo (é a ordem da busca).
export function avisosDoSino(avisos) {
  const vistos = new Set();
  return (avisos || []).filter((aviso) => {
    if (ANTIGOS.test(aviso.title || "")) return false;
    if (!SO_O_MAIS_NOVO.includes(aviso.title)) return true;
    if (vistos.has(aviso.title)) return false;
    vistos.add(aviso.title);
    return true;
  });
}
