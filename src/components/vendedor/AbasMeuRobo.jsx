// As cinco abas do Meu robô. No celular, ícone em cima e uma palavra embaixo (cabe em 320 px sem rolar de lado);
// no computador largo (xl, por causa do menu lateral de 260 px), o nome inteiro ao lado do ícone. O ponto âmbar diz em qual aba há algo para conferir.
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import MaterialIcon from "@/components/ui/MaterialIcon";

export const ABAS = [
  { n: 1, icone: "storefront", curto: "Unidade", nome: "Sua unidade" },
  { n: 2, icone: "local_shipping", curto: "Entrega", nome: "Entrega e retirada" },
  { n: 3, icone: "payments", curto: "Pagamento", nome: "Pagamento" },
  { n: 4, icone: "smart_toy", curto: "Vendedor", nome: "Vendedor" },
  { n: 5, icone: "chat", curto: "Respostas", nome: "Como o robô responde" },
];

/** aConferir = números das abas com aviso; prontas = as completas (só aparece com a unidade em montagem). */
export default function AbasMeuRobo({ aConferir = [], prontas = null }) {
  return (
    <TabsList className="flex h-auto w-full justify-start gap-0 overflow-x-auto overflow-y-hidden rounded-none border-b border-surface-line bg-transparent p-0 xl:gap-1">
      {ABAS.map((a) => {
        const avisa = aConferir.includes(a.n);
        const pronta = !avisa && prontas?.includes(a.n);
        return (
          <TabsTrigger
            key={a.n}
            value={String(a.n)}
            className="relative min-h-14 min-w-fit flex-1 flex-col gap-0.5 rounded-none border-b-2 border-transparent px-0 pb-1.5 pt-1.5 text-xs font-medium sm:text-sm text-ink-2 shadow-none data-[state=active]:border-brand data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-ink data-[state=active]:shadow-none md:min-h-14 xl:min-h-11 xl:flex-none xl:flex-row xl:gap-1.5 xl:px-3 xl:pb-2.5 xl:pt-2 xl:text-sm"
          >
            <span className="relative inline-flex">
              <MaterialIcon icon={a.icone} size={20} aria-hidden="true" />
              {avisa && <span className="absolute -right-1.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-warn" aria-hidden="true" />}
              {pronta && (
                <span className="absolute -right-2 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ok text-white" aria-hidden="true">
                  <MaterialIcon icon="check" size={12} />
                </span>
              )}
            </span>
            <span className="xl:hidden">{a.curto}</span>
            <span className="hidden xl:inline">{a.nome}</span>
            {avisa && <span className="sr-only">, tem algo para conferir</span>}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}
