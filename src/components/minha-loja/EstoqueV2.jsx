// S25 (29/09/2026): peças do Estoque refeito pelo padrão novo (docs/claude/padrao-visual-admin.md).
// Lista enxuta (produto, quanto tem, situação só quando importa, quanto vende, quanto pedir) e o
// resto (custo, venda, markup, mínimo, categoria) ao abrir o produto. A conta da sugestão é a
// mesma da Reposição e do Novo Pedido (src/lib/stockSuggestion.js › sugestaoDeCompra).
import React from "react";
import { Link } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { contaSemNatal, explicarSugestao, textoVenda } from "@/lib/stockSuggestion";
import {
  BTN_PRIMARIO,
  BTN_SECUNDARIO,
  LINK_ACAO,
  LISTA,
  CABECALHO_LISTA,
  ROTULO,
} from "@/components/shared/adminUi";

const CHIP_BASE = "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold";

/** Chip de situação: só aparece quando importa (acabou, acabando, negativo). */
export function ChipSituacao({ s }) {
  if (!s) return null;
  if (s.estoqueNegativo) {
    return <span className={`${CHIP_BASE} bg-err-soft text-err`}>Conte o estoque</span>;
  }
  if (s.situacao === "acabou") return <span className={`${CHIP_BASE} bg-err-soft text-err`}>Acabou</span>;
  if (s.situacao === "acabando") return <span className={`${CHIP_BASE} bg-warn-soft text-warn-ink`}>Acabando</span>;
  return null;
}

const fmtQtd = (v) => {
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }).replace("-", "−");
};

/** Markup = quanto o preço de venda está acima do custo. null sem custo ou sem preço. */
export function markupDe(item) {
  const custo = parseFloat(item?.cost_price) || 0;
  const venda = parseFloat(item?.sale_price) || 0;
  if (custo <= 0 || venda <= 0) return null;
  return ((venda - custo) / custo) * 100;
}

// ---------------------------------------------------------------------------- resumo do topo

// Celular: quatro números em duas linhas baixas, para a lista aparecer sem rolar (24/12/2026).
const CARTAO_NUMERO = "rounded-2xl border border-surface-line bg-white p-3.5 text-left xl:p-5";
const NUMERO = "mt-1 font-plus-jakarta text-2xl font-extrabold tabular-nums text-ink xl:mt-2 xl:text-3xl";
const VALOR = "mt-1 font-plus-jakarta text-lg font-extrabold tabular-nums text-ink xl:mt-2 xl:text-2xl";

export function ResumoEstoque({ resumo, sugestaoStatus, onTentarDeNovo, onContar, onVerLista }) {
  const { acabando, negativos, valorCusto, valorVenda, paraPedir, massas = 0, molhos = 0, outros = 0 } = resumo;
  // "mais 33 molhos e 29 outros": só o que existe
  const resto = [
    molhos > 0 && `${fmtQtd(molhos)} ${molhos === 1 ? "molho" : "molhos"}`,
    outros > 0 && `${fmtQtd(outros)} ${outros === 1 ? "outro" : "outros"}`,
  ].filter(Boolean);
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {sugestaoStatus === "erro" ? (
        <div className={CARTAO_NUMERO}>
          <p className={ROTULO}>Acabando</p>
          <p className="mt-1 text-sm text-ink-2">Não deu para ver seus pedidos abertos.</p>
          <button type="button" onClick={onTentarDeNovo} className={LINK_ACAO}>Tentar de novo</button>
        </div>
      ) : (
        // O cartão inteiro leva à Reposição (24/11/2026): a franqueada tocava no número "17 produtos"
        // e só o link de baixo respondia.
        <Link to="/Gestao?tab=reposicao" className={`${CARTAO_NUMERO} block touch-manipulation transition-colors active:bg-surface md:hover:border-ink-4`}>
          <p className={ROTULO}>Acabando</p>
          <p className={NUMERO}>
            {sugestaoStatus === "ok" ? acabando : "…"}
            <span className="ml-1.5 text-base font-semibold text-ink-2">{acabando === 1 ? "produto" : "produtos"}</span>
          </p>
          <p className="mt-1 flex items-center text-sm font-semibold text-brand-dark">
            {paraPedir > 0 ? "Ver o que pedir" : "Ver a reposição"}
            <MaterialIcon icon="chevron_right" size={18} aria-hidden="true" />
          </p>
        </Link>
      )}
      {/* 09/12/2026 (Suzano): quantas peças tem, não só quanto valem. Toque = a lista inteira. */}
      <button type="button" onClick={onVerLista} className={`${CARTAO_NUMERO} flex flex-col items-start touch-manipulation transition-colors active:bg-surface md:hover:border-ink-4`}>
        <span className={ROTULO}>No estoque</span>
        <span className={`${NUMERO} flex flex-wrap items-baseline gap-x-1.5`}>
          {fmtQtd(massas)}
          <span className="text-base font-semibold text-ink-2">{massas === 1 ? "massa" : "massas"}</span>
        </span>
        <span className="mt-1 text-sm leading-5 text-ink-2 xl:text-sm">{resto.length ? `mais ${resto.join(" e ")}` : "pacotes no estoque"}</span>
      </button>
      <div className={CARTAO_NUMERO}>
        <p className={ROTULO}>Valor no custo</p>
        <p className={VALOR}>{formatBRL(valorCusto)}</p>
        <p className="mt-1 hidden text-sm text-ink-2 xl:block">o que você pagou por ele</p>
      </div>
      <div className={CARTAO_NUMERO}>
        <p className={ROTULO}>Se vender tudo</p>
        <p className={VALOR}>{formatBRL(valorVenda)}</p>
        <p className="mt-1 hidden text-sm text-ink-2 xl:block">pelo seu preço de venda</p>
      </div>
      {negativos > 0 && (
        <div className="col-span-2 flex flex-col gap-2 rounded-2xl border border-warn/40 bg-warn-soft p-4 sm:flex-row sm:items-center xl:col-span-4">
          <MaterialIcon icon="warning" size={20} className="shrink-0 text-warn-ink" aria-hidden="true" />
          <p className="flex-1 text-sm text-ink">
            {negativos === 1 ? "1 produto está" : `${negativos} produtos estão`} com estoque abaixo de zero. Isso acontece
            quando sai venda de produto que não estava lançado. Conte o estoque para acertar.
          </p>
          <button type="button" onClick={onContar} className={`${BTN_SECUNDARIO} shrink-0`}>
            <MaterialIcon icon="checklist" size={18} aria-hidden="true" />
            Contar estoque
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------- lista

function TextoPedir({ info }) {
  if (!info?.daFabrica) return <span className="text-ink-3">—</span>;
  if (!info.pronta) return <span className="text-ink-3">{info.status === "erro" ? "—" : "…"}</span>;
  const s = info.s;
  // Com pedido a caminho, mostra os dois: só "Pedir 1" fazia a unidade achar que o pedido não salvou (Santos, 04/10).
  if (s.repor > 0 && s.aCaminho > 0)
    return (
      <span className="inline-flex flex-col items-end leading-tight">
        <span className="text-ok-ink">{fmtQtd(s.aCaminho)} a caminho</span>
        <span className="font-semibold text-brand-dark">pedir +{s.reporTexto}</span>
      </span>
    );
  if (s.repor > 0) return <span className="font-semibold text-brand-dark">Pedir {s.reporTexto}</span>;
  if (s.aCaminho > 0) return <span className="text-ok-ink">{fmtQtd(s.aCaminho)} a caminho</span>;
  return <span className="text-ink-3">—</span>;
}

export function ListaEstoqueV2({ grupos, infoDe, onAbrir }) {
  return (
    <div className="space-y-4">
      <div className={LISTA}>
        <div className={`hidden xl:grid xl:grid-cols-[minmax(0,1fr)_110px_170px_130px_20px] xl:items-center xl:gap-4 ${CABECALHO_LISTA}`}>
          <span>Produto</span>
          <span className="text-right">Tem</span>
          <span>Vende</span>
          <span className="text-right">Sugestão</span>
          <span />
        </div>
        {grupos.map((grupo) => (
          <div key={grupo.label}>
            <p className="flex items-baseline justify-between gap-3 border-t border-surface-line bg-surface-2 px-4 py-2 text-sm font-bold text-ink-2 xl:px-5">
              <span>{grupo.label}</span>
              {/* total do grupo (09/12/2026): soma do que tem, sem contar o negativo */}
              <span className="font-semibold tabular-nums text-ink-3">
                {fmtQtd(grupo.items.reduce((t, i) => t + Math.max(parseFloat(i.quantity) || 0, 0), 0))} no estoque
              </span>
            </p>
            {grupo.items.map((item) => {
              const info = infoDe(item);
              const s = info?.s;
              const qtd = parseFloat(item.quantity) || 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onAbrir(item)}
                  className="flex w-full items-center gap-3 border-t border-surface-line px-4 py-2.5 text-left touch-manipulation transition-colors active:bg-surface focus-visible:bg-surface focus-visible:outline-none xl:py-3 md:hover:bg-surface xl:grid xl:grid-cols-[minmax(0,1fr)_110px_170px_130px_20px] xl:items-center xl:gap-4 xl:px-5"
                  aria-label={`${item.product_name}: abrir detalhes`}
                >
                  <span className="min-w-0 flex-1 xl:flex xl:items-center xl:gap-2">
                    <span className="line-clamp-2 text-pretty font-semibold leading-snug text-ink">{nomeProduto(item.product_name)}</span>
                    <span className="hidden xl:inline-flex"><ChipSituacao s={s} /></span>
                    {/* celular: nome e números à esquerda; situação e pedido à direita, sempre no mesmo lugar */}
                    <span className="mt-0.5 block text-sm text-ink-2 tabular-nums xl:hidden">
                      Tem <b className={qtd < 0 ? "text-err" : "text-ink"}>{fmtQtd(qtd)}</b> · {textoVenda(s)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-sm tabular-nums xl:hidden">
                    <ChipSituacao s={s} />
                    <TextoPedir info={info} />
                  </span>
                  {/* computador: colunas */}
                  <span className={`hidden text-right tabular-nums xl:block ${qtd < 0 ? "font-semibold text-err" : "text-ink"}`}>
                    {fmtQtd(qtd)} {item.unit || "un"}
                  </span>
                  <span className="hidden text-sm text-ink-2 xl:block">{s && s.porSemana > 0 ? textoVenda(s).replace("vende ", "") : "sem venda"}</span>
                  <span className="hidden text-right text-sm tabular-nums xl:block"><TextoPedir info={info} /></span>
                  <MaterialIcon icon="chevron_right" size={18} className="hidden text-ink-3 xl:block" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------- detalhe do produto

// 23/11/2026: com onEditar o dado vira botão (preço, custo e mínimo recebiam toque sem resposta; abre o Editar produto)
function Dado({ rotulo, valor, apoio, onEditar }) {
  const corpo = (
    <>
      <span className="flex items-center justify-between gap-1 text-sm font-semibold text-ink-3">
        {rotulo}
        {onEditar && <MaterialIcon icon="edit" size={14} className="text-ink-3" aria-hidden="true" />}
      </span>
      <span className="mt-0.5 block font-semibold tabular-nums text-ink">{valor}</span>
      {apoio && <span className="mt-0.5 block text-sm text-ink-3">{apoio}</span>}
    </>
  );
  if (!onEditar) return <div className="rounded-xl bg-surface-2 px-3 py-2.5">{corpo}</div>;
  return (
    <button type="button" onClick={onEditar} aria-label={`Editar ${rotulo.toLowerCase()}`} className="rounded-xl bg-surface-2 px-3 py-2.5 text-left transition-colors hover:bg-surface-line">
      {corpo}
    </button>
  );
}

export function ItemEstoqueSheet({
  item,
  info,
  intervaloDias,
  categoria,
  onFechar,
  onEditar,
  onOcultar,
  onExcluir,
  onContar,
}) {
  const aberto = !!item;
  const s = info?.s;
  const qtd = parseFloat(item?.quantity) || 0;
  const markup = item ? markupDe(item) : null;
  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <SheetContent
        side="bottom"
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="rounded-t-2xl p-5 sm:bottom-8 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:rounded-2xl"
      >
        {item && (
          <div className="space-y-4">
            <SheetHeader className="pr-10 text-left">
              <SheetTitle className="font-plus-jakarta text-lg font-bold leading-snug text-ink">{item.product_name}</SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                <span>{info?.daFabrica ? "Produto da fábrica" : "Produto seu"}</span>
                <ChipSituacao s={s} />
              </SheetDescription>
            </SheetHeader>

            <div className="grid grid-cols-2 gap-3">
              {/* 23/11/2026: o número grande recebia toque (parece editável): abre o Editar produto, que tem a Quantidade */}
              <button type="button" onClick={onEditar} aria-label="Editar quantidade" className="-m-1 rounded-xl p-1 text-left transition-colors hover:bg-surface-2">
                <span className={`${ROTULO} flex items-center gap-1`}>Tem agora <MaterialIcon icon="edit" size={14} className="text-ink-3" aria-hidden="true" /></span>
                <span className={`mt-1 block font-plus-jakarta text-3xl font-extrabold tabular-nums ${qtd < 0 ? "text-err" : "text-ink"}`}>
                  {fmtQtd(qtd)} <span className="text-base font-semibold text-ink-2">{item.unit || "un"}</span>
                </span>
              </button>
              <div>
                <p className={ROTULO}>Vende</p>
                <p className="mt-1 text-sm text-ink">{s && s.porSemana > 0 ? `${textoVenda(s).replace("vende ", "")}` : "Sem venda nos últimos 3 meses"}</p>
                {s && s.porSemana > 0 && <p className="text-sm text-ink-3">média das últimas semanas{contaSemNatal() ? ", sem o Natal" : ""}</p>}
              </div>
            </div>

            {qtd < 0 && (
              <div className="rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm text-ink">
                O estoque ficou abaixo de zero: saiu venda deste produto sem ele estar lançado. Conte o que tem no freezer
                para acertar. Para a sugestão, contamos como zero.
                <button type="button" onClick={onContar} className={`${LINK_ACAO} block`}>Contar estoque →</button>
              </div>
            )}

            {info?.daFabrica && (
              <div className="rounded-xl border border-surface-line p-3">
                <p className="text-sm font-semibold text-ink">
                  {!info.pronta
                    ? "Calculando a sugestão…"
                    : s.repor > 0
                      ? `Sugestão: pedir ${s.reporTexto}`
                      : "Sugestão: nada a pedir agora"}
                </p>
                {info.pronta && <p className="mt-1 text-sm text-ink-2">{explicarSugestao(s, intervaloDias)}</p>}
                <Link to="/Gestao?tab=reposicao" onClick={onFechar} className={LINK_ACAO}>Ir para a Reposição →</Link>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Dado rotulo="Preço de venda" valor={parseFloat(item.sale_price) > 0 ? formatBRL(item.sale_price) : "Sem preço"} onEditar={onEditar} />
              <Dado rotulo="Custo" valor={parseFloat(item.cost_price) > 0 ? formatBRL(item.cost_price) : "—"} onEditar={onEditar} />
              <Dado
                rotulo="Markup"
                valor={markup === null ? "—" : `${Math.round(markup)}%`}
                apoio="quanto a venda está acima do custo (recomendado: 100%)"
              />
              <Dado
                rotulo="Mínimo"
                onEditar={onEditar}
                valor={fmtQtd(item.min_stock)}
                apoio={info?.daFabrica ? "para o que vende, a sugestão nunca fica abaixo disso" : "abaixo disso, aparece como acabando"}
              />
              <Dado rotulo="Categoria" valor={categoria || "—"} />
              <Dado rotulo="Unidade" valor={item.unit || "un"} />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" onClick={onEditar} className={`${BTN_PRIMARIO} min-h-11 flex-1`}>
                <MaterialIcon icon="edit" size={18} aria-hidden="true" />
                Editar produto
              </button>
              <button type="button" onClick={onOcultar} className={`${BTN_SECUNDARIO} min-h-11`}>
                <MaterialIcon icon="visibility_off" size={18} aria-hidden="true" />
                Ocultar
              </button>
            </div>
            <p className="text-sm text-ink-3">Ocultar: o robô deixa de oferecer e o produto sai da reposição. Dá para reativar depois.</p>
            <button type="button" onClick={onExcluir} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-err hover:underline">
              <MaterialIcon icon="delete" size={18} aria-hidden="true" />
              Excluir produto
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
