// "Antes de divulgar": o que atrapalha a venda agora (ESPEC do cardápio § 4.3), uma linha por pendência e a linha inteira
// leva para arrumar. Sem pendência o quadro some (o cartão do link diz "Tudo em dia"). Tudo é calculado em
// lib/cardapioDigital.pendencias; nada é digitado.
import { H3_CARTAO, LISTA } from "@/components/shared/adminUi";
import { LinhaPendencia } from "./ChecklistCard";

export default function PendenciasCard({ itens, nomeUnidade, onBio, marcandoBio, onPromocao }) {
  if (!itens.length) return null;
  return (
    <section className={LISTA} aria-labelledby="cardapio-pendencias">
      <h2 id="cardapio-pendencias" className={`${H3_CARTAO} px-4 pb-1 pt-4 sm:px-5`}>Antes de divulgar</h2>
      <div className="divide-y divide-surface-line">
        {itens.map((p) => (
          <LinhaPendencia key={p.id} item={p} tom={p.tom} nomeUnidade={nomeUnidade} onBio={onBio} marcandoBio={marcandoBio} onPromocao={onPromocao} />
        ))}
      </div>
    </section>
  );
}
