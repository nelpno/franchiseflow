// "Promoções" do Cardápio digital: até 3 ativas (12/11/2026) ou um texto livre. A linha inteira abre a edição (PromocaoForm).
// 24/12/2026: uma lista só (nome, o que vem, preço e validade); só o "Encerrar" não abre a edição. Sem promoção, os tipos
// aparecem direto: tocar já abre o formulário certo.
import { useMemo, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AvisoLinha from "@/components/shared/AvisoLinha";
import HelpTip from "@/components/shared/HelpTip";
import { H3_CARTAO, LINK_ACAO, LISTA } from "@/components/shared/adminUi";
import { formatBRL } from "@/lib/formatters";
import { MAX_PROMOS, TIPOS, ehEscolha, nomeDoBrinde, precoNormal, regraVendavel, regrasAtivas, tiraRegra } from "@/lib/promocaoRegras";
import { nomeCurtoProduto, ocasiaoPassada, vencimentoPromocao } from "@/lib/cardapioDigital";
import { emFaltaNaPromocao } from "@/lib/promocaoTela";

/** Um item do kit como o cardápio escreve: "2× Massa recheada 700g à escolha" (com o "×" o nome no singular lê certo). */
export function itemCurto(i) {
  return `${i.qtd}×\u00a0${ehEscolha(i) ? `${String(i.rotulo || "").trim()} à escolha` : nomeCurtoProduto(i.product_name)}`;
}

const TIPO_TELA = {
  kit: { icone: "inventory_2", detalhe: "Ex.: 2 massas e 1 molho por R$ 79,90" },
  percentual: { icone: "percent", detalhe: "Ex.: leve 3 e ganhe 10% de desconto" },
  brinde: { icone: "celebration", detalhe: "Ex.: na compra de 3 massas, 1 molho" },
  livre: { icone: "edit", titulo: "Escrever do meu jeito", detalhe: "Um texto seu, com quantas promoções quiser" },
};

function oQueE(r) {
  if (r.tipo === "kit") return r.itens.map(itemCurto).join(" + ");
  const n = r.itens.length;
  const quais = n > 3 ? `${n} produtos contam` : r.itens.map((i) => nomeCurtoProduto(i.product_name)).join(", ");
  return r.tipo === "brinde" ? `Leve ${r.min_qtd} (${quais}) e ganhe 1 ${nomeCurtoProduto(nomeDoBrinde(r))}` : `Leve ${r.min_qtd} ou mais (${quais})`;
}

function Preco({ r, produtos }) {
  const FORTE = "text-base font-bold tabular-nums text-brand-dark";
  if (r.tipo === "brinde") return <span className={FORTE}>1 brinde</span>;
  if (r.tipo !== "kit") return <span className={FORTE}>−{r.pct}%</span>;
  const normal = precoNormal(r, produtos);
  return (
    <>
      <span className={FORTE}>{formatBRL(r.preco)}</span>
      {normal != null && normal > Number(r.preco) && <s className="text-sm tabular-nums text-ink-3">{formatBRL(normal)}</s>}
    </>
  );
}

function validade(r, hojeISO) {
  const v = r.vale_ate ? vencimentoPromocao(r, null, hojeISO) : null;
  if (!v) return { texto: "Sem data para acabar" };
  if (v.dias === 0) return { texto: "Acaba hoje", perto: true };
  if (v.dias === 1) return { texto: "Acaba amanhã", perto: true };
  return { texto: `Até ${v.ddmm}`, perto: v.dias > 1 && v.dias <= 3 };
}

/** O que está errado com a promoção, em uma frase (null = tudo certo). */
function problema(r, produtos, hojeISO) {
  // item à escolha: só quando TODAS as opções saíram; brinde: sem o brinde ou sem nenhum que conta
  if (!regraVendavel(r, produtos)) return "Um produto saiu do Estoque ou está escondido: o robô parou de oferecer.";
  const falta = emFaltaNaPromocao(r, produtos);
  if (falta.length) return `Em falta: ${falta.join(", ")}. Volta ao cardápio quando você repor.`;
  const passou = ocasiaoPassada(r, hojeISO);
  return passou ? `${passou} já passou. Mude o nome ou encerre.` : null;
}

export default function PromocoesLista({ painel, hojeISO, salvando, onAbrir, onEncerrar }) {
  const lista = useMemo(() => regrasAtivas(painel?.promocao_regras), [painel?.promocao_regras]);
  const produtos = useMemo(() => (painel?.produtos || []).map((p) => ({ ...p, ativo: true })), [painel?.produtos]);
  const texto = painel?.promocao_texto || "";
  const exibida = painel?.promocao_cliente_exibida || "";
  const temLivre = lista.length === 0 && !!(texto || painel?.promocao_cliente);
  const [fim, setFim] = useState(null); // índice da promoção a encerrar (-1 = o texto livre)
  const ENCERRAR = "inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-ink-2 active:text-brand-dark md:hover:underline disabled:opacity-50";

  return (
    <section id="bloco-promocao" className={`${LISTA} scroll-mt-24`} aria-labelledby="cardapio-promocao">
      <div className="flex min-h-14 items-center gap-2 py-1.5 pl-4 pr-4 sm:px-5">
        <h2 id="cardapio-promocao" className={`${H3_CARTAO} flex min-w-0 flex-1 items-center`}>
          Promoções
          <HelpTip titulo="Como funciona"
            texto={`Valem para o cardápio e para o robô, até ${MAX_PROMOS} ao mesmo tempo. O cliente pode levar mais de uma, e cada produto entra em uma só. Com cupom, vale o desconto maior.`} />
        </h2>
        {lista.length > 0 && (lista.length < MAX_PROMOS ? (
          <button type="button" className={`${LINK_ACAO} min-h-11 gap-1`} onClick={() => onAbrir("nova")} disabled={salvando} data-promo-adicionar>
            <MaterialIcon icon="add" size={20} aria-hidden="true" /> Nova
          </button>
        ) : (
          <span className="text-sm font-semibold text-ink-3" data-promo-cheio>{MAX_PROMOS} de {MAX_PROMOS} em uso</span>
        ))}
      </div>

      {lista.length > 0 && (
        <ul className="divide-y divide-surface-line border-t border-surface-line" data-promo-lista>
          {lista.map((r, i) => {
            const v = validade(r, hojeISO);
            const p = problema(r, produtos, hojeISO);
            return (
              <li key={`${i}-${r.nome}`} className="relative" data-promo-cartao>
                <button type="button" onClick={() => onAbrir(String(i))} disabled={salvando}
                  className="block w-full touch-manipulation px-4 py-3 text-left transition-colors active:bg-surface sm:px-5 md:hover:bg-surface">
                  <span className="flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{r.nome}</span>
                      <span className="mt-0.5 block text-pretty text-sm leading-snug text-ink-2">{oQueE(r)}</span>
                    </span>
                    <MaterialIcon icon="chevron_right" size={20} className="-mr-1 shrink-0 text-ink-3" aria-hidden="true" />
                  </span>
                  {p && (
                    <span className="mt-2 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium leading-snug text-warn-ink" data-promo-problema>
                      <MaterialIcon icon="error_outline" size={16} className="shrink-0" aria-hidden="true" />{p}
                    </span>
                  )}
                  <span className="mt-1.5 block pr-20 leading-6">
                    <span className="mr-2.5 inline-flex items-baseline gap-1.5 whitespace-nowrap"><Preco r={r} produtos={produtos} /></span>
                    <span className={`text-sm ${v.perto ? "font-semibold text-warn-ink" : "text-ink-3"}`}>{v.texto}{r.so_pix === true ? " · Só no Pix" : ""}</span>
                  </span>
                </button>
                <button type="button" className={`${ENCERRAR} absolute bottom-0.5 right-4 sm:right-5`} onClick={() => setFim(i)} disabled={salvando} aria-label={`Encerrar ${r.nome}`}>Encerrar</button>
              </li>
            );
          })}
        </ul>
      )}

      {temLivre && (
        <div className="border-t border-surface-line" data-promo-livre>
          <button type="button" onClick={() => onAbrir("livre")} disabled={salvando} className="block w-full touch-manipulation space-y-3 px-4 pb-1 pt-3 text-left transition-colors active:bg-surface sm:px-5 md:hover:bg-surface">
            <span className="block">
              <span className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink-3">O cliente lê no cardápio</span>
                <span className="flex items-center text-sm font-semibold text-brand-dark">Editar<MaterialIcon icon="chevron_right" size={20} aria-hidden="true" /></span>
              </span>
              {exibida
                ? <span className="mt-1 block rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold leading-relaxed text-brand-dark" data-promo-previa>{exibida}</span>
                : <span className="mt-1 block rounded-xl bg-warn-soft px-3 py-2 text-sm leading-relaxed text-warn-ink" data-promo-sem-frase>Nada: falta a frase do cardápio. Toque e escreva uma, curta.</span>}
            </span>
            <span className="block">
              <span className="block text-sm font-semibold text-ink-3">O robô oferece</span>
              <span className="mt-1 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-ink-2">{texto || "Nada: o robô não está oferecendo promoção."}</span>
            </span>
          </button>
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5">
            <button type="button" className={`${LINK_ACAO} min-h-11`} onClick={() => onAbrir("nova")} disabled={salvando}>Trocar por kit ou brinde</button>
            <button type="button" className={ENCERRAR} onClick={() => setFim(-1)} disabled={salvando}>Encerrar</button>
          </div>
        </div>
      )}

      {!lista.length && !temLivre && (
        <div className="divide-y divide-surface-line border-t border-surface-line" data-promo-tipos>
          {[...TIPOS, { id: "livre", rotulo: TIPO_TELA.livre.titulo }].map((t) => (
            <AvisoLinha key={t.id} tom="neutro" icone={TIPO_TELA[t.id].icone} titulo={t.rotulo} detalhe={TIPO_TELA[t.id].detalhe} onClick={() => onAbrir(t.id)} />
          ))}
        </div>
      )}

      <AlertDialog open={fim !== null} onOpenChange={(v) => { if (!v) setFim(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar a promoção?</AlertDialogTitle>
            <AlertDialogDescription>
              {fim !== null && fim >= 0 && lista[fim] ? `“${lista[fim].nome}”` : "Ela"} sai do cardápio e o robô para de oferecer agora.
              {fim !== null && fim >= 0 && lista.length > 1 ? " As outras continuam." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Voltar</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => { const i = fim; setFim(null); onEncerrar(i !== null && i >= 0 ? tiraRegra(lista, i) : []); }}>Encerrar promoção</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
