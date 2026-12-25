// Uma linha de aviso dentro de uma lista (bloco "Agora" da Início, obrigações do mês): ícone, título, detalhe e a
// ação à direita. A linha INTEIRA é o botão. O tom pinta só o ícone; "urgente" pinta a linha toda.
//   <AvisoLinha tom="maxi" icone="payments" titulo="2 vendas a receber" detalhe="R$ 130" acao="Ver" to="/Vendas" />
// `aberta` (true/false) = a linha abre uma lista embaixo dela: a seta aponta para cima ou para baixo.
// Sem `to`, `href` nem `onClick` é só informação (sem seta). `href` abre em outra aba (WhatsApp da Maxi, página do cliente).
import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";

const TOM = {
  maxi: { linha: "bg-white", icone: "bg-brand-gold-soft text-brand-gold-ink" },
  atencao: { linha: "bg-white", icone: "bg-warn-soft text-warn-ink" },
  urgente: { linha: "bg-brand-soft", icone: "bg-white text-brand" },
  ok: { linha: "bg-white", icone: "bg-ok-soft text-ok-ink" },
  neutro: { linha: "bg-white", icone: "bg-surface-2 text-ink-2" },
};

export default function AvisoLinha({ tom = "maxi", icone, titulo, detalhe, acao, selo, to, href, onClick, aberta, solto = false }) {
  const t = TOM[tom] || TOM.maxi;
  // Explicação comprida com ação ao lado virava uma coluna de 3 palavras por linha no celular: a ação desce.
  const desce = !!acao && !selo && typeof detalhe === "string" && detalhe.length > 70;
  const clicavel = !!(to || href || onClick);
  const seta = href ? "open_in_new" : aberta === undefined ? "chevron_right" : aberta ? "expand_less" : "expand_more";
  const classe = [
    "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left sm:px-5",
    t.linha,
    clicavel ? "touch-manipulation transition-colors active:bg-surface md:hover:bg-surface" : "",
    solto ? "mb-4 rounded-2xl border border-surface-line" : "", // fora de lista (Início antiga)
  ].join(" ");
  const dentro = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${t.icone}`}>
        <MaterialIcon icon={icone} size={22} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug text-ink">{titulo}</span>
        {detalhe && <span className="mt-0.5 block text-sm leading-snug text-ink-2">{detalhe}</span>}
        {desce && (
          <span className="mt-2 flex items-center text-sm font-semibold text-brand-dark sm:hidden">
            {acao}
            <MaterialIcon icon={seta} size={href ? 18 : 20} className={href ? "ml-1" : ""} aria-hidden="true" />
          </span>
        )}
      </span>
      {selo}
      {(acao || clicavel) && (
        <span className={`shrink-0 items-center text-sm font-semibold text-brand-dark ${desce ? "hidden sm:flex" : "flex"}`}>
          {acao}
          {clicavel && <MaterialIcon icon={seta} size={href ? 18 : 20} className={href && acao ? "ml-1" : ""} aria-hidden="true" />}
        </span>
      )}
    </>
  );
  if (to) return <Link to={to} className={classe}>{dentro}</Link>;
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={classe}>{dentro}</a>;
  if (onClick) return <button type="button" onClick={onClick} aria-expanded={aberta} className={classe}>{dentro}</button>;
  return <div className={classe}>{dentro}</div>;
}
