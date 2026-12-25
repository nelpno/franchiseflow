// A marca da Nonna. Separada da conversa para o botão do cabeçalho não carregar o chat inteiro.
export default function MarcaNonna({ tamanho = "md" }) {
  const t = tamanho === "lg" ? "h-14 w-14 text-2xl" : tamanho === "sm" ? "h-7 w-7 text-xs" : "h-10 w-10 text-base";
  return (
    <span
      aria-hidden="true"
      className={`${t} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-gold font-plus-jakarta font-extrabold text-white shadow-sm`}
    >
      N
    </span>
  );
}
