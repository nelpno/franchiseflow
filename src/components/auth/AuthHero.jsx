import MaterialIcon from "@/components/ui/MaterialIcon";
import logoMaxiMassas from "@/assets/logo-maxi-massas-optimized.png";

const O_QUE_TEM = [
  { icone: "point_of_sale", texto: "Vendas, estoque e clientes num lugar só" },
  { icone: "smart_toy", texto: "O robô atende no WhatsApp da unidade" },
  { icone: "local_shipping", texto: "O pedido à fábrica sai daqui" },
];

export function LogoMaxi({ className = "" }) {
  // O arquivo é quadrado, com sobra em volta: o recorte deixa a marca legível.
  return (
    <span className={`inline-block w-fit overflow-hidden rounded-2xl bg-white px-3 py-1 ${className}`}>
      <img src={logoMaxiMassas} alt="Maxi Massas" width="120" height="56" className="block h-14 w-[120px] object-cover" />
    </span>
  );
}

/**
 * Vitrine ao lado do formulário nas telas de entrada (só no computador). Três frases do que o app faz.
 * Até 24/12/2026 havia aqui uma maquete com números inventados em letra de 9 px.
 */
export default function AuthHero({ titulo }) {
  return (
    <aside className="hidden bg-brand bg-farinha p-12 text-white lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:gap-10 xl:p-14">
      <LogoMaxi />
      <p className="max-w-md font-plus-jakarta text-4xl font-extrabold leading-[1.15] tracking-tight">{titulo}</p>
      <ul className="flex flex-col gap-4">
        {O_QUE_TEM.map((item) => (
          <li key={item.icone} className="flex items-center gap-3 text-lg">
            <MaterialIcon icon={item.icone} size={24} className="shrink-0" />
            {item.texto}
          </li>
        ))}
      </ul>
    </aside>
  );
}
