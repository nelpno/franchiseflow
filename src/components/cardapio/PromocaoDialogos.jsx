// Janelas da promoção: marcar vários produtos (kit, leve N, brinde), escolher um (o brinde) e montar o item à escolha do kit.
// 24/12/2026: só a lista rola (cabeçalho e botões ficam à vista) e o kit também marca vários de uma vez (antes a janela
// abria e fechava a cada produto).
import { useEffect, useMemo, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Campo, DICA, ENTRADA, ROTULO } from "@/components/vendedor/campos";
import { BTN_PRIMARIO, BTN_SECUNDARIO, LINK_ACAO } from "@/components/shared/adminUi";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { MAX_OPCOES, MIN_OPCOES, ROTULO_MAX, nomesDoItem } from "@/lib/promocaoRegras";

const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const CAIXA = "flex h-[85dvh] flex-col gap-3 overflow-hidden p-4 sm:h-[min(40rem,85dvh)] sm:max-w-md sm:p-5";
const ROLA = "-mx-4 min-h-0 flex-1 divide-y divide-surface-line overflow-y-auto overscroll-contain border-y border-surface-line sm:-mx-5";
const LINHA = "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm active:bg-surface sm:px-5 md:hover:bg-surface";

/** A opção mais cara de um item à escolha (a que o "de R$" conta e a que o cardápio já deixa marcada). */
export function opcaoMaisCara(i, produtos) {
  let melhor = null;
  for (const n of nomesDoItem(i)) {
    const p = (produtos || []).find((x) => x.produto === n);
    if (p && (!melhor || Number(p.preco) > Number(melhor.preco))) melhor = p;
  }
  return melhor;
}

const filtra = (produtos, busca) => {
  const q = semAcento(busca.trim());
  return q ? produtos.filter((p) => semAcento(p.produto).includes(q)) : produtos;
};
/** Os já marcados primeiro (a ordem é a de quando a janela abriu: nada pula de lugar ao tocar). */
const marcadosPrimeiro = (produtos, marcados) => [...produtos.filter((p) => marcados.includes(p.produto)), ...produtos.filter((p) => !marcados.includes(p.produto))];

function Linha({ p, children }) {
  return (
    <>
      {children}
      <span className="min-w-0 flex-1 leading-snug text-ink">{nomeProduto(p.produto)}</span>
      {p.visivel === false
        ? <span className="shrink-0 text-xs font-semibold text-warn-ink">Escondido</span>
        : p.zerado && <span className="shrink-0 text-xs font-semibold text-warn-ink">Em falta</span>}
      <span className="shrink-0 tabular-nums text-ink-2">{formatBRL(p.preco)}</span>
    </>
  );
}
const Caixinha = (props) => <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" {...props} />;
const Vazia = () => <li className="px-4 py-6 text-sm text-ink-3 sm:px-5">Nenhum produto com esse nome.</li>;

/** Um produto só: tocar já escolhe. */
export function EscolherUm({ aberto, titulo, descricao, onFechar, produtos, jaEscolhidos, onEscolher }) {
  const [busca, setBusca] = useState("");
  useEffect(() => { if (!aberto) setBusca(""); }, [aberto]);
  const lista = filtra((produtos || []).filter((p) => !jaEscolhidos.includes(p.produto)), busca);
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className={CAIXA}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        <input id="busca-produto-promo" type="search" aria-label="Buscar produto" className={ENTRADA} placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <ul className={`${ROLA} !-mb-4 border-b-0 sm:!-mb-5`}>
          {lista.map((p) => (
            <li key={p.id}><button type="button" className={LINHA} onClick={() => { onEscolher(p.produto); onFechar(); }}><Linha p={p} /></button></li>
          ))}
          {!lista.length && <Vazia />}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** Vários de uma vez (busca + "Marcar os N da busca"): Suzano marca 20 massas de 700g para o brinde. */
export function EscolherVarios({ aberto, titulo, descricao, acao, onFechar, produtos, jaEscolhidos, bloqueados, max, onSalvar }) {
  const [marcados, setMarcados] = useState([]);
  const [ordem, setOrdem] = useState([]);
  const [busca, setBusca] = useState("");
  // só o que ainda dá para marcar: produto que saiu do Estoque ou foi escondido sai da lista (o banco recusaria ao salvar)
  useEffect(() => {
    if (!aberto) return;
    const m = jaEscolhidos.filter((n) => (produtos || []).some((p) => p.produto === n));
    setMarcados(m);
    setOrdem(marcadosPrimeiro(produtos || [], m));
    setBusca("");
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  const lista = filtra(ordem.filter((p) => !bloqueados.includes(p.produto)), busca);
  const naoMarcados = lista.filter((p) => !marcados.includes(p.produto));
  const alterna = (nome) => setMarcados((m) => (m.includes(nome) ? m.filter((x) => x !== nome) : [...m, nome]));
  const passou = marcados.length > max;
  const tinha = jaEscolhidos.length > 0;
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className={CAIXA}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        <input id="varios-busca" type="search" aria-label="Buscar produto" className={ENTRADA} placeholder="Buscar (ex.: 700g)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {busca.trim() && naoMarcados.length > 1 && (
          <button type="button" className={`${LINK_ACAO} -my-1 self-start`} onClick={() => setMarcados((m) => [...m, ...naoMarcados.map((p) => p.produto)])} data-varios-marcar>
            Marcar os {naoMarcados.length} da busca
          </button>
        )}
        <ul className={ROLA}>
          {lista.map((p) => (
            <li key={p.id}>
              <label className={`${LINHA} cursor-pointer`}><Linha p={p}><Caixinha checked={marcados.includes(p.produto)} onChange={() => alterna(p.produto)} /></Linha></label>
            </li>
          ))}
          {!lista.length && <Vazia />}
        </ul>
        {passou && <p className="text-sm font-semibold text-err" role="alert">No máximo {max} {max === 1 ? "produto" : "produtos"}: desmarque {marcados.length - max}.</p>}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={onFechar}>Cancelar</button>
          <button type="button" className={`${BTN_PRIMARIO} min-h-11`} disabled={passou || (!marcados.length && !tinha)} onClick={() => { onSalvar(marcados); onFechar(); }}>
            {marcados.length ? acao(marcados.length) : tinha ? "Tirar todos" : "Marque os produtos"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// 19/11/2026: item à escolha do kit ("1 massa recheada 700g à escolha"): nome, os sabores e quantas.
// O preço normal conta o sabor mais caro; no pedido vale o que o cliente escolher (a conta é do banco, promocao_aplicar).
export function ItemEscolha({ aberto, onFechar, produtos, inicial, bloqueados, onSalvar }) {
  const [rotulo, setRotulo] = useState("");
  const [opcoes, setOpcoes] = useState([]);
  const [ordem, setOrdem] = useState([]);
  const [qtd, setQtd] = useState(1);
  const [busca, setBusca] = useState("");
  const [tentou, setTentou] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    const o = Array.isArray(inicial?.opcoes) ? [...inicial.opcoes] : [];
    setRotulo(inicial?.rotulo || "");
    setOpcoes(o);
    setOrdem(marcadosPrimeiro(produtos || [], o));
    setQtd(Number(inicial?.qtd) || 1);
    setBusca("");
    setTentou(false);
  }, [aberto, inicial]); // eslint-disable-line react-hooks/exhaustive-deps
  // escondido do cardápio não entra; mas a opção já marcada que foi escondida (ou saiu do Estoque) aparece, para poder desmarcar
  const lista = useMemo(
    () => filtra(ordem.filter((p) => !bloqueados.includes(p.produto) && (p.visivel !== false || opcoes.includes(p.produto))), busca),
    [ordem, bloqueados, busca, opcoes]);
  const foraDoEstoque = opcoes.filter((n) => !(produtos || []).some((p) => p.produto === n));
  const rot = rotulo.trim();
  // o banco (promocao_regra_erro) diz "opções"; aqui fala em sabores (24/11/2026, Jacqueline leu "2 opções" como "2 massas" e desistiu do kit)
  const erroNome = rot.length < 3 || rot.length > ROTULO_MAX;
  const erro = erroNome ? "Dê um nome ao item à escolha (ex.: Massa recheada 700g)."
    : opcoes.length < MIN_OPCOES ? "Marque pelo menos 2 sabores: o cliente escolhe entre eles. Kit com um sabor só? Cancele e use “Produto”."
      : opcoes.length > MAX_OPCOES ? "No máximo 30 sabores no item à escolha." : "";
  const alterna = (nome) => setOpcoes((o) => (o.includes(nome) ? o.filter((x) => x !== nome) : [...o, nome]));
  const naoMarcadas = lista.filter((p) => !opcoes.includes(p.produto));
  const maisCara = opcaoMaisCara({ escolha: true, opcoes }, produtos);
  const salvar = () => {
    setTentou(true);
    if (erro) { if (erroNome) document.getElementById("escolha-rotulo")?.focus(); return; }
    onSalvar({ escolha: true, rotulo: rot, opcoes, qtd });
    onFechar();
  };
  const BOTAO = "flex h-11 w-10 items-center justify-center text-ink-2 active:bg-surface-2 disabled:opacity-40 md:hover:bg-surface";
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className={CAIXA}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>Item à escolha</DialogTitle>
          <DialogDescription>Marque os sabores que o cliente pode escolher.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <Campo rotulo="Nome do item">
            <input id="escolha-rotulo" className={ENTRADA} maxLength={ROTULO_MAX} value={rotulo} placeholder="Massa recheada 700g" onChange={(e) => setRotulo(e.target.value)} />
          </Campo>
          <div>
            <p className={ROTULO}>Quantas</p>
            <div className="mt-1.5 inline-flex h-11 items-center overflow-hidden rounded-xl border border-surface-line">
              <button type="button" className={BOTAO} aria-label="Menos" disabled={qtd <= 1} onClick={() => setQtd((n) => Math.max(1, n - 1))}><MaterialIcon icon="remove" size={18} aria-hidden="true" /></button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">{qtd}</span>
              <button type="button" className={BOTAO} aria-label="Mais" disabled={qtd >= 20} onClick={() => setQtd((n) => Math.min(20, n + 1))}><MaterialIcon icon="add" size={18} aria-hidden="true" /></button>
            </div>
          </div>
        </div>
        <input id="escolha-busca" type="search" aria-label="Buscar produto" className={ENTRADA} placeholder="Buscar (ex.: 700g)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {busca.trim() && naoMarcadas.length > 1 && opcoes.length + naoMarcadas.length <= MAX_OPCOES ? (
          <button type="button" className={`${LINK_ACAO} -my-1 self-start`} onClick={() => setOpcoes((o) => [...o, ...naoMarcadas.map((p) => p.produto)])}>
            Marcar as {naoMarcadas.length} da busca
          </button>
        ) : (
          <p className={DICA} data-escolha-dica>
            {opcoes.length < MIN_OPCOES
              ? "Busque “700g” e marque todos os sabores de uma vez."
              : <>{opcoes.length} sabores marcados. No preço conta o mais caro{maisCara ? `, ${formatBRL(maisCara.preco)}` : ""}.</>}
          </p>
        )}
        <ul className={ROLA} data-escolha-lista>
          {foraDoEstoque.map((n) => (
            <li key={`fora-${n}`}>
              <label className={`${LINHA} cursor-pointer`}>
                <Caixinha checked onChange={() => alterna(n)} />
                <span className="min-w-0 flex-1 text-ink-3 line-through">{n}</span>
                <span className="shrink-0 text-xs font-semibold text-warn-ink">Saiu do Estoque</span>
              </label>
            </li>
          ))}
          {lista.map((p) => (
            <li key={p.id}>
              <label className={`${LINHA} cursor-pointer`}><Linha p={p}><Caixinha checked={opcoes.includes(p.produto)} onChange={() => alterna(p.produto)} /></Linha></label>
            </li>
          ))}
          {!lista.length && <Vazia />}
        </ul>
        {tentou && erro && <p className="text-sm font-semibold leading-snug text-err" role="alert">{erro}</p>}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={onFechar}>Cancelar</button>
          <button type="button" className={`${BTN_PRIMARIO} min-h-11`} onClick={salvar}>{inicial ? "Salvar item" : "Pôr no kit"}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
