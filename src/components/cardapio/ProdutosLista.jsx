// Produtos no cardápio (ESPEC § 4.7). Ajuste raro: esconder o que não quer vender online. Preço e estoque vêm do Estoque
// (nada digitado duas vezes). 24/12/2026: bloco fechado com as contagens à vista; aberto, a lista inteira com busca (saiu o
// passo "Ver a lista inteira"). Abre sozinho por ?bloco=produtos e por ?produtos=<filtro> (links do Gerar cardápio).
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Bloco from "@/components/vendedor/Bloco";
import { DICA, ENTRADA } from "@/components/vendedor/campos";
import { CHIP, CHIP_ATIVO, CHIP_INATIVO, LINK_ACAO } from "@/components/shared/adminUi";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { FILTROS_PRODUTOS, ROTULO_SITUACAO, diasDesde, resumoZerados, situacaoProduto } from "@/lib/cardapioDigital";
import { BotaoChave } from "./Interruptor";

const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
// "no cardápio" é o normal: só o que foge dele ganha etiqueta
const TOM_SITUACAO = { acabou: "text-warn-ink", escondido: "text-ink-3", fora: "text-ink-3" };

function Situacao({ p, s }) {
  if (s === "no_cardapio") return null;
  const dias = s === "fora" ? diasDesde(p.zerado_desde) : null;
  return <span className={`font-semibold ${TOM_SITUACAO[s]}`}>{" · "}{dias != null ? `Em falta há ${dias} dias` : ROTULO_SITUACAO[s]}</span>;
}

const CABECALHO = "flex items-center justify-between gap-3 bg-surface-2 px-4 py-2 text-xs font-semibold text-ink-3 sm:px-5";

export default function ProdutosLista({ produtos, salvandoIds, onMostrar }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const daUrl = searchParams.get("produtos");
  const urlValida = FILTROS_PRODUTOS.some((f) => f.id === daUrl);
  const [aberto, setAberto] = useState(urlValida || searchParams.get("bloco") === "produtos");
  const [confirmarLimpeza, setConfirmarLimpeza] = useState(false);
  const [busca, setBusca] = useState("");
  const lista = useMemo(() => (produtos || []).map((p) => ({ p, s: situacaoProduto(p) })), [produtos]);
  const contagem = useMemo(() => Object.fromEntries(FILTROS_PRODUTOS.map((f) => [f.id, lista.filter((x) => f.teste(x.s)).length])), [lista]);
  const filtroId = urlValida ? daUrl : "todos";
  const filtro = FILTROS_PRODUTOS.find((f) => f.id === filtroId);
  const q = semAcento(busca.trim());
  // a busca procura em tudo (quem digita o nome não sabe em qual filtro o produto está)
  const visiveis = lista.filter((x) => (q ? semAcento(x.p.produto).includes(q) : filtro.teste(x.s)));
  const fora = resumoZerados(produtos).foraHaMais30;

  const escolherFiltro = (id) => {
    const u = new URLSearchParams(searchParams);
    u.set("produtos", id);
    setSearchParams(u, { replace: true });
    setBusca("");
  };

  const resumo = [
    contagem["em-falta"] > 0 && `${contagem["em-falta"]} em falta`,
    contagem.escondidos > 0 && `${contagem.escondidos} ${contagem.escondidos === 1 ? "escondido" : "escondidos"}`,
  ].filter(Boolean).join(" · ") || "Todos com estoque";

  return (
    <Bloco id="produtos" prefixo="bloco" icone="inventory_2" titulo={`${contagem.todos} ${contagem.todos === 1 ? "produto" : "produtos"} no cardápio`} resumo={resumo}
      aberto={aberto} onAlternar={() => setAberto((v) => !v)}>
      <p className="text-sm leading-relaxed text-ink-2">Desligue o que não quer vender pelo link. O robô continua vendendo o que tiver estoque.</p>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <label className="sr-only" htmlFor="busca-produto-cardapio">Buscar produto</label>
        <input id="busca-produto-cardapio" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" className={`${ENTRADA} xl:max-w-xs`} />
        <div className="flex gap-2" role="group" aria-label="Filtrar produtos">
          {FILTROS_PRODUTOS.map((f) => (
            <button key={f.id} type="button" aria-pressed={!q && filtroId === f.id} onClick={() => escolherFiltro(f.id)}
              className={`${CHIP} flex-1 justify-center !px-2 sm:flex-none sm:!px-3.5 ${!q && filtroId === f.id ? CHIP_ATIVO : CHIP_INATIVO}`}>
              {f.rotulo} {contagem[f.id]}
            </button>
          ))}
        </div>
      </div>

      <div className="-mx-4 border-y border-surface-line sm:-mx-5">
        <div className="grid xl:grid-cols-2" aria-hidden="true">
          <p className={CABECALHO}><span>Produto</span><span>Mostrar</span></p>
          <p className={`${CABECALHO} hidden border-l border-surface-line xl:flex`}><span>Produto</span><span>Mostrar</span></p>
        </div>
        <ul className="grid xl:grid-cols-2">
          {visiveis.map(({ p, s }) => {
            const ligado = p.visivel !== false;
            return (
              <li key={p.id} className="flex min-w-0 items-center gap-3 border-t border-surface-line px-4 py-2 sm:px-5 xl:even:border-l">
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold leading-snug ${ligado ? "text-ink" : "text-ink-3"}`}>{nomeProduto(p.produto)}</p>
                  <p className="mt-0.5 text-sm leading-snug text-ink-2">
                    <span className="tabular-nums">{formatBRL(p.preco)}</span><Situacao p={p} s={s} />
                  </p>
                </div>
                <label className={`-mr-1 inline-flex min-h-11 shrink-0 items-center px-1 ${salvandoIds.has(p.id) ? "opacity-60" : "cursor-pointer"}`}>
                  <BotaoChave checked={ligado} disabled={salvandoIds.has(p.id)} onCheckedChange={(v) => onMostrar([p.id], v)} ariaLabel={`Mostrar ${p.produto} no cardápio`} />
                </label>
              </li>
            );
          })}
          {!visiveis.length && (
            <li className="border-t border-surface-line px-4 py-6 text-sm text-ink-3 sm:px-5 xl:col-span-2">
              {q ? "Nenhum produto com esse nome." : filtroId === "em-falta" ? "Nada em falta." : filtroId === "escondidos" ? "Nada escondido." : "Nenhum produto com preço no Estoque."}
            </li>
          )}
        </ul>
      </div>

      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p className={DICA}>
          Nome, preço e quantidade mudam no Estoque. As fotos de massas e molhos vêm da Maxi.{" "}
          <Link to="/Gestao?tab=estoque" className={`${LINK_ACAO} min-h-0 text-xs`}>Abrir o Estoque</Link>
        </p>
        {fora.length > 0 && (
          <button type="button" className={`${LINK_ACAO} min-h-11 shrink-0 self-start`} onClick={() => setConfirmarLimpeza(true)}>
            {fora.length === 1 ? "Esconder 1 produto parado" : `Esconder ${fora.length} produtos parados`}
          </button>
        )}
      </div>

      <AlertDialog open={confirmarLimpeza} onOpenChange={setConfirmarLimpeza}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Esconder {fora.length} {fora.length === 1 ? "produto" : "produtos"}?</AlertDialogTitle>
            <AlertDialogDescription>
              Em falta há mais de 30 dias: {fora.map((x) => x.produto).join(", ")}. O cliente já não vê. Escondidos, eles não voltam
              sozinhos quando você repor: para mostrar de novo, ligue a chave do produto.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Voltar</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => onMostrar(fora.map((x) => x.id), false)}>Esconder</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Bloco>
  );
}
