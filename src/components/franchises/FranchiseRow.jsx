// Uma unidade na lista de cadastro: grade no computador, cartão de 3 linhas no celular.
// A linha inteira abre o cadastro; o botão "Abrir cadastro" é o mesmo caminho para o teclado.
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_SECUNDARIO, LINK_ACAO } from "@/components/shared/adminUi";

export const GRADE_CADASTRO = "lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1.9fr)_minmax(0,0.85fr)_16rem]";

const STATUS = { inactive: "Inativa", suspended: "Suspensa" };
const TOM_CONVITE = { alerta: "text-warn-ink", ok: "text-ok-ink", neutro: "text-ink-3" };
const CHIP = "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold";
const CHIP_AVISO = `${CHIP} border-warn/40 bg-warn-soft text-warn-ink`;
const CHIP_NEUTRO = `${CHIP} border-surface-line bg-surface-2 text-ink-2`;

function Selos({ linha }) {
  const status = STATUS[linha.franchise.status];
  return (
    <>
      {linha.teste && <span className={`${CHIP_NEUTRO} ml-2`}>Teste</span>}
      {status && <span className={`${CHIP_AVISO} ml-2`}>{status}</span>}
    </>
  );
}

function SinalCelular({ linha }) {
  if (linha.semEmail) return <span className={CHIP_AVISO}>Sem e-mail</span>;
  if (linha.convitePendente) return <span className={CHIP_AVISO}>Convite pendente</span>;
  if (linha.emPassos) return <span className={CHIP_NEUTRO}>Primeiros passos {linha.passos}%</span>;
  return null;
}

function Passos({ linha }) {
  if (linha.passos === null) return <span className="text-sm text-ink-3"><span aria-hidden="true">—</span><span className="sr-only">Sem primeiros passos</span></span>;
  if (!linha.emPassos) return <span className="text-sm text-ok-ink">Concluído</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full max-w-24 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-brand-gold" style={{ width: `${linha.passos}%` }} />
      </div>
      <span className="text-sm font-semibold tabular-nums text-ink-2">{linha.passos}%</span>
    </div>
  );
}

export default function FranchiseRow({ linha, onAbrir, onConvidar }) {
  const { franchise, nome, vinculados, convite, conviteEmail } = linha;
  const email = vinculados[0]?.email || conviteEmail;
  const outros = vinculados.length - 1;
  const convidar = (e) => { e.stopPropagation(); onConvidar(linha); };
  const abrir = (e) => { e.stopPropagation(); onAbrir(franchise); };

  const botoes = (
    <>
      <button type="button" onClick={convidar} className={BTN_SECUNDARIO} aria-label={`Convidar para ${nome}`}>
        <MaterialIcon icon="mail" size={18} aria-hidden="true" />
        Convidar
      </button>
      <button type="button" onClick={abrir} className={LINK_ACAO} aria-label={`Abrir cadastro de ${nome}`}>
        Abrir cadastro →
      </button>
    </>
  );

  return (
    <li onClick={() => onAbrir(franchise)} className="cursor-pointer border-t border-surface-line transition-colors first:border-t-0 hover:bg-surface">
      <div className="space-y-1 p-4 lg:hidden">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 font-semibold leading-snug text-ink">
            {nome}
            <Selos linha={linha} />
          </p>
          <SinalCelular linha={linha} />
        </div>
        <p className="truncate text-sm text-ink-3">
          {franchise.owner_name || "Sem responsável"}
          {email ? ` · ${email}` : ""}
        </p>
        <div className="flex items-center justify-between gap-2 pt-1">{botoes}</div>
      </div>

      <div className={`hidden items-center gap-4 px-5 py-3 lg:grid ${GRADE_CADASTRO}`}>
        <div className="min-w-0">
          <p className="font-semibold leading-snug text-ink">
            {nome}
            <Selos linha={linha} />
          </p>
          <p className="truncate text-sm text-ink-3">{franchise.owner_name || "Sem responsável"}</p>
        </div>
        <div className="min-w-0">
          {linha.semEmail && <p className="text-sm font-semibold text-warn-ink">Sem e-mail ligado</p>}
          {email && (
            <p className="truncate text-sm text-ink-2" title={email}>
              {email}
              {outros > 0 ? <span className="text-ink-3"> e mais {outros}</span> : null}
            </p>
          )}
          {convite && <p className={`text-xs ${TOM_CONVITE[convite.tom]}`}>{convite.texto}</p>}
        </div>
        <Passos linha={linha} />
        <div className="flex items-center justify-end gap-3">{botoes}</div>
      </div>
    </li>
  );
}
