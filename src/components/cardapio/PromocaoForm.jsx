// Bloco "Promoções" do Cardápio digital (até 3 ativas, 12/11/2026) (ESPEC § 4.5–4.6; junção Meu robô × Cardápio 10/11/2026: a promoção inteira mora aqui).
// "Kit com preço fechado" ou "Leve N e ganhe %": o banco valida e gera o texto que o robô lê (promotions_combo), com a
// mesma regra e o mesmo texto em lib/promocaoRegras.js para a prévia. "Escrever do meu jeito": frase do cliente + detalhes.
import { useEffect, useMemo, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, CHIP, CHIP_ATIVO, CHIP_INATIVO, H2, H3_CARTAO } from "@/components/shared/adminUi";
import {
  TIPOS, erroDaRegra, limparRegra, precoNormal, regraVazia, reais, textoDaRegra, trocaRegra, tiraRegra, regrasAtivas, produtosDivididos,
  ehEscolha, nomesDoItem, MAX_PROMOS, NOME_MAX, ROTULO_MAX, MIN_OPCOES, MAX_OPCOES, maxItens, nomeDoBrinde, regraVendavel,
} from "@/lib/promocaoRegras";
import { PROMO_CLIENTE_MAX, avisoTextoPromocao, detalhesDoRobo, nomeCurtoProduto, sugestaoPromocaoCliente, textoPromocaoRobo, vencimentoPromocao } from "@/lib/cardapioDigital";

const CAMPO = "h-11 w-full rounded-xl border border-surface-line bg-white px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/30";
const ROTULO_CAMPO = "mb-1 block text-sm font-semibold text-ink";

function brl(v) {
  return `R$ ${reais(v)}`;
}

function EscolherProduto({ aberto, onFechar, produtos, jaEscolhidos, onEscolher }) {
  const [busca, setBusca] = useState("");
  useEffect(() => { if (!aberto) setBusca(""); }, [aberto]);
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    return (produtos || [])
      .filter((p) => !jaEscolhidos.includes(p.produto))
      .filter((p) => !q || p.produto.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(q));
  }, [produtos, jaEscolhidos, busca]);
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Escolher produto</DialogTitle>
          <DialogDescription>Os produtos do seu Estoque, com o preço de agora.</DialogDescription>
        </DialogHeader>
        <label className="sr-only" htmlFor="busca-produto-promo">Buscar produto</label>
        <input id="busca-produto-promo" className={CAMPO} placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <ul className="max-h-[50vh] divide-y divide-surface-line overflow-y-auto">
          {lista.map((p) => (
            <li key={p.id}>
              <button type="button" className="flex min-h-11 w-full items-center gap-3 px-1 py-2 text-left text-sm hover:bg-surface" onClick={() => { onEscolher(p.produto); onFechar(); }}>
                <span className="min-w-0 flex-1 text-ink">{p.produto}</span>
                {p.zerado && <span className="shrink-0 text-xs font-semibold text-warn-ink">Em falta</span>}
                <span className="shrink-0 tabular-nums text-ink-2">{brl(p.preco)}</span>
              </button>
            </li>
          ))}
          {!lista.length && <li className="py-4 text-sm text-ink-3">Nenhum produto com esse nome.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

// 24/11/2026 (brinde, Suzano "qualquer massa de 700g"): marcar VÁRIOS produtos de uma vez (busca + "Marcar as N da busca")
function EscolherVarios({ aberto, onFechar, produtos, jaEscolhidos, bloqueados, max, onSalvar }) {
  const [marcados, setMarcados] = useState([]);
  const [busca, setBusca] = useState("");
  // só o que ainda dá para marcar: produto que saiu do Estoque ou foi escondido sai da lista (o banco recusaria ao salvar)
  useEffect(() => { if (aberto) { setMarcados(jaEscolhidos.filter((n) => (produtos || []).some((p) => p.produto === n))); setBusca(""); } }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  const lista = useMemo(() => {
    const q = semAcento(busca.trim());
    return (produtos || []).filter((p) => !bloqueados.includes(p.produto) && (!q || semAcento(p.produto).includes(q)));
  }, [produtos, bloqueados, busca]);
  const naoMarcados = lista.filter((p) => !marcados.includes(p.produto));
  const alterna = (nome) => setMarcados((m) => (m.includes(nome) ? m.filter((x) => x !== nome) : [...m, nome]));
  const passou = marcados.length > max;
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Produtos que contam</DialogTitle>
          <DialogDescription>Marque os produtos que contam para ganhar o brinde (até {max}).</DialogDescription>
        </DialogHeader>
        <label className="sr-only" htmlFor="varios-busca">Buscar produto</label>
        <input id="varios-busca" className={CAMPO} placeholder="Buscar (ex.: 700g)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {busca.trim() && naoMarcados.length > 1 && (
          <button type="button" className="self-start text-sm font-semibold text-brand-dark underline-offset-2 hover:underline"
            onClick={() => setMarcados((m) => [...m, ...naoMarcados.map((p) => p.produto)])} data-varios-marcar>
            Marcar os {naoMarcados.length} da busca
          </button>
        )}
        <ul className="max-h-[45vh] divide-y divide-surface-line overflow-y-auto">
          {lista.map((p) => (
            <li key={p.id}>
              <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-1 py-2 text-sm hover:bg-surface">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={marcados.includes(p.produto)} onChange={() => alterna(p.produto)} />
                <span className="min-w-0 flex-1 text-ink">{p.produto}</span>
                {p.zerado && <span className="shrink-0 text-xs font-semibold text-warn-ink">Em falta</span>}
                <span className="shrink-0 tabular-nums text-ink-2">{brl(p.preco)}</span>
              </label>
            </li>
          ))}
          {!lista.length && <li className="py-4 text-sm text-ink-3">Nenhum produto com esse nome.</li>}
        </ul>
        {passou && <p className="text-sm font-semibold text-err" role="alert">No máximo {max} produtos: desmarque {marcados.length - max}.</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className={`${BTN_PRIMARIO} min-h-11`} disabled={passou}
            onClick={() => { onSalvar(marcados); onFechar(); }}>Pôr {marcados.length} na promoção</button>
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={onFechar}>Cancelar</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Um item do kit em poucas palavras: "1 Nhoque de Batata 1kg" ou "1 Massa recheada 700g à escolha"
function itemCurto(i) {
  return ehEscolha(i) ? `${i.qtd} ${String(i.rotulo || "").trim()} à escolha` : `${i.qtd} ${nomeCurtoProduto(i.product_name)}`;
}

// A opção mais cara de um item à escolha (a que o "de R$" conta e a que o cardápio já deixa marcada)
function opcaoMaisCara(i, produtos) {
  let melhor = null;
  for (const n of nomesDoItem(i)) {
    const p = (produtos || []).find((x) => x.produto === n);
    if (p && (!melhor || Number(p.preco) > Number(melhor.preco))) melhor = p;
  }
  return melhor;
}

// 19/11/2026: item à escolha do kit ("1 massa recheada 700g à escolha"): nome, as opções do Estoque e quantas.
// O preço normal conta a opção mais cara; no pedido vale a que o cliente escolher (a conta é do banco, promocao_aplicar).
function ItemEscolha({ aberto, onFechar, produtos, inicial, bloqueados, onSalvar }) {
  const [rotulo, setRotulo] = useState("");
  const [opcoes, setOpcoes] = useState([]);
  const [qtd, setQtd] = useState(1);
  const [busca, setBusca] = useState("");
  const [tentou, setTentou] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setRotulo(inicial?.rotulo || "");
    setOpcoes(Array.isArray(inicial?.opcoes) ? [...inicial.opcoes] : []);
    setQtd(Number(inicial?.qtd) || 1);
    setBusca("");
    setTentou(false);
  }, [aberto, inicial]);
  // escondido do cardápio não entra; mas a opção já marcada que foi escondida (ou saiu do Estoque) aparece, para poder desmarcar
  const lista = useMemo(() => {
    const q = semAcento(busca.trim());
    return (produtos || [])
      .filter((p) => !bloqueados.includes(p.produto) && (p.visivel !== false || opcoes.includes(p.produto)))
      .filter((p) => !q || semAcento(p.produto).includes(q));
  }, [produtos, bloqueados, busca, opcoes]);
  const foraDoEstoque = opcoes.filter((n) => !(produtos || []).some((p) => p.produto === n));
  const rot = rotulo.trim();
  // o banco (promocao_regra_erro) diz "opções"; aqui fala em sabores (24/11/2026, Jacqueline leu "2 opções" como "2 massas" e desistiu do kit)
  const erro = rot.length < 3 || rot.length > ROTULO_MAX ? "Dê um nome ao item à escolha (ex.: Massa recheada 700g)."
    : opcoes.length < MIN_OPCOES ? "Marque pelo menos 2 sabores: o cliente escolhe entre eles. Kit com um sabor só? Cancele e use “+ produto”."
      : opcoes.length > MAX_OPCOES ? "No máximo 30 opções no item à escolha." : "";
  const alterna = (nome) => setOpcoes((o) => (o.includes(nome) ? o.filter((x) => x !== nome) : [...o, nome]));
  const naoMarcadas = lista.filter((p) => !opcoes.includes(p.produto));
  const maisCara = opcaoMaisCara({ escolha: true, opcoes }, produtos);
  const salvar = () => {
    setTentou(true);
    if (erro) return;
    onSalvar({ escolha: true, rotulo: rot, opcoes, qtd });
    onFechar();
  };
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Item à escolha</DialogTitle>
          <DialogDescription>Marque todos os sabores que o cliente pode escolher. O preço normal do kit conta o mais caro.</DialogDescription>
        </DialogHeader>
        <div>
          <label className={ROTULO_CAMPO} htmlFor="escolha-rotulo">Nome do item</label>
          <input id="escolha-rotulo" className={CAMPO} maxLength={ROTULO_MAX} value={rotulo} placeholder="Ex.: Massa recheada 700g"
            onChange={(e) => setRotulo(e.target.value)} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink">Quantas vêm no kit</p>
          <div className="inline-flex items-center rounded-full border border-surface-line">
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-surface disabled:opacity-40"
              aria-label="Menos" disabled={qtd <= 1} onClick={() => setQtd((n) => Math.max(1, n - 1))}>
              <MaterialIcon icon="remove" size={16} aria-hidden="true" />
            </button>
            <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{qtd}</span>
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-surface disabled:opacity-40"
              aria-label="Mais" disabled={qtd >= 20} onClick={() => setQtd((n) => Math.min(20, n + 1))}>
              <MaterialIcon icon="add" size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-ink">
            Opções ({opcoes.length} marcada{opcoes.length === 1 ? "" : "s"})
            {maisCara && <span className="font-normal text-ink-3"> · conta {brl(maisCara.preco)}</span>}
          </p>
          <label className="sr-only" htmlFor="escolha-busca">Buscar produto</label>
          <input id="escolha-busca" className={CAMPO} placeholder="Buscar (ex.: 700g, recheado)" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {opcoes.length < MIN_OPCOES && !busca.trim() && (
            <p className="text-xs text-ink-3" data-escolha-dica>Dica: busque “700g” e toque em “Marcar as … da busca” para marcar todos os sabores de uma vez.</p>
          )}
          {busca.trim() && naoMarcadas.length > 1 && opcoes.length + naoMarcadas.length <= MAX_OPCOES && (
            <button type="button" className="text-sm font-semibold text-brand-dark underline-offset-2 hover:underline"
              onClick={() => setOpcoes((o) => [...o, ...naoMarcadas.map((p) => p.produto)])}>
              Marcar as {naoMarcadas.length} da busca
            </button>
          )}
          <ul className="max-h-[40vh] divide-y divide-surface-line overflow-y-auto" data-escolha-lista>
            {foraDoEstoque.map((n) => (
              <li key={`fora-${n}`}>
                <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-1 py-2 text-sm hover:bg-surface">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked onChange={() => alterna(n)} />
                  <span className="min-w-0 flex-1 text-ink-3 line-through">{n}</span>
                  <span className="shrink-0 text-xs font-semibold text-warn-ink">Saiu do Estoque</span>
                </label>
              </li>
            ))}
            {lista.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-1 py-2 text-sm hover:bg-surface">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={opcoes.includes(p.produto)} onChange={() => alterna(p.produto)} />
                  <span className="min-w-0 flex-1 text-ink">{p.produto}</span>
                  {p.visivel === false
                    ? <span className="shrink-0 text-xs font-semibold text-warn-ink">Escondido</span>
                    : p.zerado && <span className="shrink-0 text-xs font-semibold text-warn-ink">Em falta</span>}
                  <span className="shrink-0 tabular-nums text-ink-2">{brl(p.preco)}</span>
                </label>
              </li>
            ))}
            {!lista.length && <li className="py-4 text-sm text-ink-3">Nenhum produto com esse nome.</li>}
          </ul>
        </div>
        {tentou && erro && <p className="text-sm font-semibold text-err" role="alert">{erro}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className={`${BTN_PRIMARIO} min-h-11`} onClick={salvar}>{inicial ? "Salvar item" : "Pôr no kit"}</button>
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={onFechar}>Cancelar</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreviaCliente({ regra, produtos, texto, kitNoCardapio }) {
  const normal = precoNormal(regra, produtos);
  if (regra.tipo === "kit" && kitNoCardapio) {
    return (
      <div className="rounded-2xl border border-surface-line bg-white p-3">
        <span className="inline-block rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-white">
          Promoção{regra.vale_ate ? ` até ${regra.vale_ate.slice(8, 10)}/${regra.vale_ate.slice(5, 7)}` : ""}
        </span>
        <p className="mt-1 font-plus-jakarta text-base font-bold text-ink">{regra.nome || "Nome do kit"}</p>
        <p className="text-sm text-ink-2">{regra.itens.map(itemCurto).join(" + ") || "Escolha os produtos"}</p>
        {/* item à escolha: no cardápio, uma caixinha por UNIDADE (27/11/2026: "2 massas à escolha" = 2 caixinhas, sabores diferentes), já na mais cara */}
        {regra.itens.filter(ehEscolha).flatMap((i, k, todos) => {
          const q = Math.max(1, Math.round(Number(i.qtd) || 1));
          return Array.from({ length: q }, (_, u) => {
            const ord = q > 1 ? `${u + 1}ª` : "";
            const rot = todos.length > 1 ? `${String(i.rotulo || "").trim()}${ord ? ` (${ord})` : ""}:` : ord ? `${ord} escolha:` : "Escolha:";
            return (
              <p key={`${k}-${u}`} className="mt-1 flex items-center gap-2 text-xs text-ink-2" data-previa-escolha>
                <span className="shrink-0">{rot}</span>
                <span className="min-w-0 flex-1 truncate rounded-lg border border-surface-line bg-surface px-2 py-1">
                  {opcaoMaisCara(i, produtos) ? nomeCurtoProduto(opcaoMaisCara(i, produtos).produto) : "—"} ▾
                </span>
              </p>
            );
          });
        })}
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm">
            {normal != null && <s className="text-ink-3">{brl(normal)}</s>}{" "}
            <b className="font-plus-jakarta text-xl font-extrabold text-brand-dark">{regra.preco ? brl(regra.preco) : "R$ —"}</b>
          </p>
          {/* desenho do botão do cardápio, não clica aqui (24/11/2026: tocado 3× sem resposta); tracejado para não parecer botão */}
          <span className="pointer-events-none inline-flex min-h-11 select-none items-center rounded-xl border-2 border-dashed border-brand/50 px-3 text-sm font-semibold text-brand-dark" aria-hidden="true">Pôr o kit no pedido</span>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-surface-line bg-white p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-3">Promoção da unidade</p>
      <p className="mt-1 line-clamp-2 text-sm text-ink">{texto || "O texto aparece aqui."}</p>
    </div>
  );
}

const TIPO_LIVRE = { id: "livre", rotulo: "Escrever do meu jeito" };
const ROBO_MAX = 1500;

function ddmm(iso) {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "";
}

// Resumo de uma linha do que a promoção é (o cartão da lista)
function resumoDaRegra(r, produtos) {
  if (r.tipo === "kit") {
    const normal = precoNormal(r, produtos);
    return (
      <>
        {r.itens.map(itemCurto).join(" + ")}
        {" · "}
        {normal != null && normal > Number(r.preco) && <s className="text-ink-3">{brl(normal)}</s>}{" "}
        <b className="text-brand-dark">{brl(r.preco)}</b>
      </>
    );
  }
  if (r.tipo === "brinde") {
    return `Na compra de ${r.min_qtd} ou mais (${r.itens.length} produto${r.itens.length === 1 ? "" : "s"} contam), ganhe 1 ${nomeCurtoProduto(nomeDoBrinde(r))} de brinde (limite 1 por pedido)`;
  }
  const nomes = r.itens.map((i) => nomeCurtoProduto(i.product_name)).join(" e ");
  return `Leve ${r.min_qtd} ou mais${nomes ? ` (${nomes})` : ""} e ganhe ${r.pct}% de desconto`;
}

// Junção Meu robô × Cardápio (10/11/2026) + várias promoções (12/11/2026): até 3 promoções ativas, cada uma no seu cartão.
// Kit / leve N = regra estruturada (o banco valida, gera o texto do robô e soma as promoções no pedido). "Escrever do meu jeito" =
// a frase que o cliente lê (promocao_cliente, ≤ 160) + detalhes para o robô: só existe SEM kit/leve N ativo (o banco recusa os dois juntos).
// Nada é preenchido sozinho: a sugestão da frase aparece no campo, mas só vale depois de "Salvar promoção".
export default function PromocaoForm({ painel, hojeISO, salvando, onSalvar, onSalvarLivre, onEncerrar, secaoRef }) {
  const lista = useMemo(() => regrasAtivas(painel?.promocao_regras), [painel?.promocao_regras]);
  const textoRobo = painel?.promocao_texto || "";
  const clienteSalvo = painel?.promocao_cliente || "";
  const exibida = painel?.promocao_cliente_exibida || "";
  const temLivre = lista.length === 0 && !!(textoRobo || clienteSalvo);
  // Base do "Escrever do meu jeito": o texto LIVRE de agora. Com kit/leve N ativo o texto do robô é GERADO pelo trigger e
  // nunca vira texto livre (salvá-lo como livre deixava o robô oferecendo o kit sem a regra: code review 10/11): começa vazio.
  const textoLivre = lista.length ? "" : textoRobo;
  const clienteLivre = lista.length ? "" : clienteSalvo;
  const produtos = useMemo(() => (painel?.produtos || []).map((p) => ({ ...p, ativo: true })), [painel?.produtos]);
  const paraEscolher = useMemo(() => produtos.filter((p) => p.visivel !== false), [produtos]); // escondido não entra
  const venceLivre = temLivre ? vencimentoPromocao(null, textoRobo, hojeISO) : null;
  // editando: null = só a lista; -1 = promoção nova; 0..2 = a promoção da lista; "livre" = o texto escrito do meu jeito
  const [editando, setEditando] = useState(null);
  const [tipo, setTipo] = useState("kit");
  const [regra, setRegra] = useState(() => regraVazia("kit"));
  const clienteInicial = () => clienteLivre || sugestaoPromocaoCliente(textoLivre);
  const [cliente, setCliente] = useState(clienteInicial);
  const [detalhes, setDetalhes] = useState(() => detalhesDoRobo(textoLivre, clienteInicial()));
  const [escolhendo, setEscolhendo] = useState(false);
  const [itemEscolha, setItemEscolha] = useState(null); // null = fechado; -1 = novo item à escolha; n = editar o item n do kit
  const [escolhendoVarios, setEscolhendoVarios] = useState(false); // brinde: os produtos que contam
  const [escolhendoBrinde, setEscolhendoBrinde] = useState(false); // brinde: o produto que é o brinde
  const [tentou, setTentou] = useState(false);
  const [confirmarFim, setConfirmarFim] = useState(null); // índice da promoção a encerrar

  // a promoção salva mudou no banco (salvou, encerrou, venceu): a tela volta para a lista
  // (o mesmo ao tocar em Cancelar: nada do que foi mexido fica)
  const chaveAtiva = JSON.stringify([lista, textoRobo, clienteSalvo]);
  const voltarAoSalvo = () => {
    setEditando(null);
    setTipo("kit");
    setRegra(regraVazia("kit"));
    const c = clienteInicial();
    setCliente(c);
    setDetalhes(detalhesDoRobo(textoLivre, c));
    setTentou(false);
  };
  useEffect(voltarAoSalvo, [chaveAtiva]); // eslint-disable-line react-hooks/exhaustive-deps

  const abrirEdicao = (i) => {
    const r = lista[i];
    setRegra({ ...regraVazia(r.tipo), ...r });
    setTipo(r.tipo);
    setTentou(false);
    setEditando(i);
  };
  const abrirNova = () => {
    setRegra(regraVazia("kit"));
    setTipo("kit");
    setTentou(false);
    setEditando(-1);
  };
  const abrirLivre = () => {
    setTipo("livre");
    const c = clienteInicial();
    setCliente(c);
    setDetalhes(detalhesDoRobo(textoLivre, c));
    setTentou(false);
    setEditando("livre");
  };

  const emEdicao = editando !== null;
  const livre = tipo === "livre";
  const outras = typeof editando === "number" && editando >= 0 ? lista.filter((_, i) => i !== editando) : lista;
  // "Escrever do meu jeito" só aparece quando não sobraria nenhuma promoção estruturada (o banco não deixa as duas convivendo)
  const podeLivre = lista.length === 0 || (lista.length === 1 && editando === 0);
  const clienteLimpo = cliente.replace(/\s+/g, " ").trim();
  // texto do robô: o antigo intacto (já tem a oferta) quando ela não mexeu nos detalhes e a frase é a 1ª vez; senão frase + detalhes
  const textoRoboNovo = livre
    ? (!clienteLivre && textoLivre && detalhes.trim() === textoLivre.trim() ? textoLivre.trim() : textoPromocaoRobo(clienteLimpo, detalhes))
    : null;
  const erroLivre = !clienteLimpo ? "Escreva o que o cliente lê no cardápio."
    : (textoRoboNovo || "").length > ROBO_MAX ? `A frase e os detalhes para o robô passaram de ${ROBO_MAX} letras: encurte os detalhes.` : "";
  const erro = livre ? erroLivre : erroDaRegra(regra, produtos, hojeISO, outras);
  const semPreco = (regra.tipo === "kit" && !(Number(regra.preco) > 0)) || (regra.tipo === "brinde" && !nomeDoBrinde(regra));
  const texto = !livre && regra.itens.length && !semPreco ? textoDaRegra(limparRegra(regra), produtos) : null;
  const normal = precoNormal(regra, produtos);
  const desconto = regra.tipo === "kit" && normal && Number(regra.preco) > 0 ? Math.round((1 - Number(regra.preco) / normal) * 100) : null;
  const avisoRobo = livre ? avisoTextoPromocao(detalhes) : "";
  // aviso (não bloqueia): esta promoção usa produto que outra também usa
  // (as opções de um item à escolha contam como produtos da promoção)
  const meusNomes = regra.itens.flatMap(nomesDoItem);
  const divide = !livre && regra.itens.length
    ? [...new Set(outras.filter((o) => (o.itens || []).some((x) => nomesDoItem(x).some((n) => meusNomes.includes(n)))).map((o) => String(o.nome || "").trim()))]
    : [];
  const temEscolha = regra.tipo === "kit" && regra.itens.some(ehEscolha);
  const mudarTipo = (t) => {
    if (t === "livre") { abrirLivre(); return; }
    setTipo(t);
    // item à escolha só existe no kit: no "Leve N" ele sai
    setRegra((r) => ({ ...regraVazia(t), nome: r.nome, itens: r.itens.filter((i) => t === "kit" || !ehEscolha(i)).map((i) => ({ ...i, qtd: t === "kit" ? i.qtd : 1 }))
      .filter((i) => t !== "brinde" || i.product_name !== nomeDoBrinde(r)), vale_ate: r.vale_ate, ...(r.so_pix === true ? { so_pix: true } : {}), ...(t === "brinde" && r.brinde ? { brinde: r.brinde } : {}) }));
  };
  const setQtd = (nome, d) => setRegra((r) => ({ ...r, itens: r.itens.map((i) => (!ehEscolha(i) && i.product_name === nome ? { ...i, qtd: Math.min(20, Math.max(1, (Number(i.qtd) || 1) + d)) } : i)) }));
  const tirar = (nome) => setRegra((r) => ({ ...r, itens: r.itens.filter((i) => ehEscolha(i) || i.product_name !== nome) }));
  const tirarIndice = (k) => setRegra((r) => ({ ...r, itens: r.itens.filter((_, j) => j !== k) }));
  const salvarEscolha = (item) => setRegra((r) => ({
    ...r,
    itens: typeof itemEscolha === "number" && itemEscolha >= 0 ? r.itens.map((x, j) => (j === itemEscolha ? item : x)) : [...r.itens, item],
  }));
  // na caixa do item à escolha não aparecem os produtos que já estão em OUTRO item do kit (o mesmo produto não entra duas vezes)
  const bloqueadosEscolha = regra.itens.filter((_, j) => j !== itemEscolha).flatMap(nomesDoItem);
  // item zerado: fixo zerado, ou item à escolha com todas as opções zeradas
  const zerado = (i) => nomesDoItem(i).every((n) => produtos.find((p) => p.produto === n)?.zerado);
  const salvar = () => {
    setTentou(true);
    if (erro) return;
    if (livre) onSalvarLivre({ cliente: clienteLimpo, robo: textoRoboNovo });
    else onSalvar(trocaRegra(lista, typeof editando === "number" ? editando : -1, limparRegra(regra)));
  };

  return (
    <section ref={secaoRef} id="bloco-promocao" className="scroll-mt-20 space-y-3" aria-labelledby="cardapio-promocao">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="cardapio-promocao" className={H2}>Promoções</h2>
        <p className="text-sm text-ink-3">Até {MAX_PROMOS} kits, leve N ou brindes ao mesmo tempo, ou um texto do seu jeito com quantas promoções quiser. Valem para o cardápio e para o robô.</p>
      </div>

      {!emEdicao && lista.length > 0 && (
        <div className="space-y-3" data-promo-lista>
          {lista.map((r, i) => {
            const divididos = produtosDivididos(lista, i);
            const outrosNomes = [...new Set(divididos.flatMap((d) => d.com))];
            const sumiu = !regraVendavel(r, produtos); // item à escolha: só quando TODAS as opções saíram; brinde: sem o brinde ou sem nenhum que conta
            const v = r.vale_ate ? vencimentoPromocao(r, null, hojeISO) : null;
            return (
              <div key={`${i}-${r.nome}`} className={`${CARTAO} space-y-2`} data-promo-cartao>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className={H3_CARTAO}>{r.nome}</h3>
                  <span className="rounded-full bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok-ink">
                    {r.tipo === "kit" ? "Kit" : r.tipo === "brinde" ? "Brinde" : "Leve N"} · ativa{r.vale_ate ? ` até ${ddmm(r.vale_ate)}` : ""}
                  </span>
                  {v && v.dias >= 0 && v.dias <= 3 && (
                    <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-warn-ink">
                      vence {v.dias === 0 ? "hoje" : v.dias === 1 ? "amanhã" : `em ${v.dias} dias`}
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink">{resumoDaRegra(r, produtos)}</p>
                {sumiu && (
                  <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">
                    Um produto desta promoção saiu do Estoque ou foi escondido do cardápio: o robô parou de oferecer só esta. Mostre o produto de novo, edite ou encerre.
                  </p>
                )}
                {!sumiu && outrosNomes.length > 0 && (
                  <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2" data-promo-divide>
                    Divide produtos com {outrosNomes.map((n) => `“${n}”`).join(" e ")}. Se o cliente pedir os dois, o sistema escolhe a combinação que dá mais desconto.
                  </p>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={() => abrirEdicao(i)} disabled={salvando}>
                    <MaterialIcon icon="edit" size={18} aria-hidden="true" /> Editar
                  </button>
                  <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={() => setConfirmarFim(i)} disabled={salvando}>
                    Encerrar
                  </button>
                </div>
              </div>
            );
          })}
          {!painel?.kit_no_cardapio && lista.some((r) => r.tipo === "kit") && (
            <p className="text-sm text-ink-3">No cardápio, por enquanto, elas aparecem como texto no topo.</p>
          )}
          {lista.length > 1 && (
            <p className="text-sm text-ink-3" data-promo-regra>
              O cliente pode levar mais de uma no mesmo pedido. Cada produto entra em uma promoção só; se dois kits servem para o mesmo pedido, vale a combinação de maior desconto. Se o cupom der mais desconto que as promoções somadas, vale o cupom (nunca os dois).
            </p>
          )}
          {lista.length < MAX_PROMOS ? (
            <button type="button" className={`${BTN_SECUNDARIO} min-h-11 w-full sm:w-auto`} onClick={abrirNova} disabled={salvando} data-promo-adicionar>
              <MaterialIcon icon="add" size={18} aria-hidden="true" /> Adicionar promoção ({lista.length} de {MAX_PROMOS})
            </button>
          ) : (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2" data-promo-cheio>
              Você já tem {MAX_PROMOS} promoções ativas. Encerre uma para criar outra.
            </p>
          )}
        </div>
      )}

      {!emEdicao && lista.length === 0 && temLivre && (
        <div className={`${CARTAO} space-y-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={H3_CARTAO}>Promoção de agora</h3>
            {venceLivre && venceLivre.dias >= 0 && (
              <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-warn-ink">vence {venceLivre.ddmm}</span>
            )}
          </div>
          {/* os dois textos abrem a edição: em 30 dias 15 unidades tocaram neles esperando editar (clique_sem_resposta, 16/12/2026) */}
          <button type="button" onClick={abrirLivre} className="block w-full text-left">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-3">O cliente lê no cardápio</p>
            {exibida
              ? <p className="mt-1 rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-dark" data-promo-previa>{exibida}</p>
              : <p className="mt-1 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink" data-promo-sem-frase>Nada ainda. Para aparecer no cardápio, toque em Editar promoção e escreva uma frase curta (ex.: Combos a partir de R$ 69). O robô continua com o texto abaixo.</p>}
          </button>
          <button type="button" onClick={abrirLivre} className="block w-full text-left">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-3">O robô oferece</p>
            <p className="mt-1 whitespace-pre-line text-sm text-ink">{textoRobo || "Nada: o robô não está oferecendo promoção."}</p>
          </button>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={abrirLivre}>
              <MaterialIcon icon="edit" size={18} aria-hidden="true" /> Editar promoção
            </button>
            <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={() => setConfirmarFim(-1)} disabled={salvando}>
              Encerrar promoção
            </button>
            <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={abrirNova} disabled={salvando}>
              <MaterialIcon icon="add" size={18} aria-hidden="true" /> Criar kit, leve N ou brinde
            </button>
          </div>
        </div>
      )}

      {!emEdicao && lista.length === 0 && !temLivre && (
        <div className={`${CARTAO} space-y-3`}>
          <p className="text-sm text-ink-2">Sem promoção agora.</p>
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11 w-full sm:w-auto`} onClick={abrirNova}>
            <MaterialIcon icon="add" size={18} aria-hidden="true" /> Criar promoção
          </button>
        </div>
      )}

      {emEdicao && (
        <div className={`${CARTAO} space-y-4`}>
          <p className="text-sm font-semibold text-ink-2" data-promo-titulo-edicao>
            {editando === -1 ? `Nova promoção (${lista.length + 1} de ${MAX_PROMOS})` : editando === "livre" ? "Promoção do meu jeito" : `Editando “${lista[editando]?.nome || ""}”`}
          </p>
          <div>
            <p className={ROTULO_CAMPO}>Tipo</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo da promoção">
              {[...TIPOS, ...(podeLivre ? [TIPO_LIVRE] : [])].map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={tipo === t.id} onClick={() => mudarTipo(t.id)}
                  className={`${CHIP} ${tipo === t.id ? CHIP_ATIVO : CHIP_INATIVO}`}>{t.rotulo}</button>
              ))}
            </div>
            {!livre && temLivre && (
              // 24/11/2026: era cinza e passou batido (Santo André salvou 1 kit, os outros kits e combos sumiram do robô, encerrou e ficou sem nada)
              <p className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink" data-promo-aviso-texto>
                Atenção: ao salvar, o robô para de oferecer o seu texto de agora (todos os kits e combos escritos nele). Aqui cabem até {MAX_PROMOS}. Quer manter tudo e só aparecer no cardápio? Escolha Escrever do meu jeito.
              </p>
            )}
            {livre && lista.length === 1 && (
              <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">Ao salvar, “{lista[0].nome}” é encerrada e o seu texto fica no lugar.</p>
            )}
          </div>

          {livre ? (
            <>
              <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">
                É um texto só: tem mais de uma promoção? Escreva todas aqui, uma embaixo da outra (ex.: Kit Natal 1 e Kit Natal 2). Kit em que o cliente escolhe a massa também cabe em Kit com preço fechado, com “item à escolha”.
              </p>
              <div>
                <label htmlFor="promo-cliente" className={ROTULO_CAMPO}>O que o cliente lê no cardápio (até {PROMO_CLIENTE_MAX} letras)</label>
                <textarea id="promo-cliente" rows={2} maxLength={PROMO_CLIENTE_MAX} value={cliente} onChange={(e) => setCliente(e.target.value)}
                  placeholder="Ex.: Leve 2 kg de nhoque e ganhe 5% de desconto."
                  className="w-full resize-y rounded-xl border border-surface-line bg-white px-3 py-2 text-base text-ink focus:border-brand focus:outline-none" />
                <p className="mt-1 text-xs text-ink-3">
                  {clienteLimpo.length}/{PROMO_CLIENTE_MAX}{!clienteLivre && clienteLimpo && clienteLimpo === sugestaoPromocaoCliente(textoLivre) ? " · sugestão tirada do texto do robô: confira antes de salvar" : ""}
                </p>
              </div>
              <div>
                <label htmlFor="promo-robo" className={ROTULO_CAMPO}>Detalhes para o robô (opcional)</label>
                <textarea id="promo-robo" rows={4} maxLength={ROBO_MAX} value={detalhes} onChange={(e) => setDetalhes(e.target.value)}
                  placeholder="Ex.: Vale até sábado, só para retirada."
                  className="w-full resize-y rounded-xl border border-surface-line bg-white px-3 py-2 text-base text-ink focus:border-brand focus:outline-none" />
                <p className="mt-1 text-xs text-ink-3">Regras que o cliente não precisa ler: até quando vale, para quem, como combinar. O robô oferece uma vez por conversa.</p>
                {avisoRobo && <p className="mt-1 text-xs text-warn-ink" role="note">{avisoRobo}</p>}
              </div>
              {clienteLimpo && (
                <div>
                  <p className={ROTULO_CAMPO}>Como o cliente vê</p>
                  <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-dark">{clienteLimpo}</p>
                  <p className="mt-1 text-xs text-ink-3">O desconto é confirmado no WhatsApp.</p>
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className={ROTULO_CAMPO} htmlFor="promo-nome">Nome</label>
                <input id="promo-nome" className={CAMPO} maxLength={NOME_MAX} value={regra.nome}
                  placeholder={regra.tipo === "kit" ? "Ex.: Kit Nhoque com molho" : regra.tipo === "brinde" ? "Ex.: Black Friday" : "Ex.: Leve 2 kg de nhoque"}
                  onChange={(e) => setRegra((r) => ({ ...r, nome: e.target.value }))} />
                <p className="mt-1 text-xs text-ink-3">É o que o cliente e o robô leem ({regra.nome.length}/{NOME_MAX}). Cada promoção tem um nome diferente.</p>
              </div>

              <div>
                <p className={ROTULO_CAMPO}>{regra.tipo === "kit" ? "O que vem no kit" : regra.tipo === "brinde" || regra.itens.length > 1 ? `Produtos que contam (${regra.itens.length})` : "Produto(s) da promoção"}</p>
                <ul className="flex flex-wrap gap-2">
                  {regra.itens.map((i, k) => (ehEscolha(i) ? (
                    <li key={`escolha-${k}`} className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-2xl border border-brand/40 bg-brand-soft pl-3 text-sm text-ink" data-promo-escolha>
                      <span className="min-w-0 py-1">
                        <span className="font-semibold">{itemCurto(i)}</span>
                        <span className="text-ink-2"> · {nomesDoItem(i).length} opç{nomesDoItem(i).length === 1 ? "ão" : "ões"}</span>
                      </span>
                      <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface"
                        aria-label={`Editar ${i.rotulo}`} onClick={() => setItemEscolha(k)}>
                        <MaterialIcon icon="edit" size={16} aria-hidden="true" />
                      </button>
                      <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface"
                        aria-label={`Tirar ${i.rotulo}`} onClick={() => tirarIndice(k)}>
                        <MaterialIcon icon="close" size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ) : (
                    // max-w-full + nome min-w-0 (24/11/2026): nome longo ("Molho Tomate ao sugo 500ml ( caseiro ...") vazava do cartão a 390 px e escondia o X
                    <li key={i.product_name} className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border border-surface-line bg-white pl-3 text-sm text-ink">
                      {regra.tipo === "kit" && (
                        <>
                          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface disabled:opacity-40"
                            aria-label={`Menos ${i.product_name}`} disabled={Number(i.qtd) <= 1} onClick={() => setQtd(i.product_name, -1)}>
                            <MaterialIcon icon="remove" size={16} aria-hidden="true" />
                          </button>
                          <span className="shrink-0 whitespace-nowrap tabular-nums font-semibold">{i.qtd} ×</span>
                          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface"
                            aria-label={`Mais ${i.product_name}`} onClick={() => setQtd(i.product_name, 1)}>
                            <MaterialIcon icon="add" size={16} aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <span className="min-w-0 max-w-[16rem] flex-1 truncate">{i.product_name}</span>
                      <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-ink-3 hover:bg-surface"
                        aria-label={`Tirar ${i.product_name}`} onClick={() => tirar(i.product_name)}>
                        <MaterialIcon icon="close" size={16} aria-hidden="true" />
                      </button>
                    </li>
                  )))}
                  {regra.itens.length < maxItens(regra.tipo) && (
                    <li>
                      <button type="button" className={`${BTN_SECUNDARIO} min-h-11 rounded-full`} onClick={() => (regra.tipo === "kit" ? setEscolhendo(true) : setEscolhendoVarios(true))}>
                        <MaterialIcon icon="add" size={18} aria-hidden="true" /> produto
                      </button>
                    </li>
                  )}
                  {regra.tipo === "kit" && regra.itens.length < maxItens("kit") && (
                    <li>
                      <button type="button" className={`${BTN_SECUNDARIO} min-h-11 rounded-full`} onClick={() => setItemEscolha(-1)} data-promo-add-escolha>
                        <MaterialIcon icon="add" size={18} aria-hidden="true" /> item à escolha
                      </button>
                    </li>
                  )}
                </ul>
                {regra.tipo === "kit" && !temEscolha && (
                  <p className="mt-1 text-xs text-ink-3">O cliente escolhe o sabor? Use “item à escolha” (ex.: 1 massa recheada 700g à escolha).</p>
                )}
                {divide.length > 0 && (
                  <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2" data-promo-divide-form>
                    Esta promoção divide produtos com {divide.map((n) => `“${n}”`).join(" e ")}. Pode: se o cliente pedir as duas, o sistema escolhe a combinação que dá mais desconto.
                  </p>
                )}
              </div>

              {regra.tipo === "kit" && regra.itens.some(zerado) && (
                <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">
                  Um produto do kit está zerado: o kit só aparece no cardápio depois que você repor. O robô continua oferecendo pelo texto.
                </p>
              )}

              {regra.tipo === "brinde" ? (
                <div className="grid gap-3 sm:grid-cols-2" data-promo-brinde>
                  <div>
                    <label className={ROTULO_CAMPO} htmlFor="promo-min-brinde">Quantas para ganhar (somando os produtos)</label>
                    <select id="promo-min-brinde" className={CAMPO} value={regra.min_qtd} onChange={(e) => setRegra((r) => ({ ...r, min_qtd: Number(e.target.value) }))}>
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <div>
                    <p className={ROTULO_CAMPO}>Brinde (1 por pedido)</p>
                    {nomeDoBrinde(regra) ? (
                      <p className="flex min-h-11 items-center gap-2 text-sm text-ink">
                        <span className="min-w-0 flex-1 truncate">{nomeDoBrinde(regra)}</span>
                        <span className="shrink-0 tabular-nums text-ink-2">{(() => { const p = produtos.find((x) => x.produto === nomeDoBrinde(regra)); return p ? brl(p.preco) : ""; })()}</span>
                        <button type="button" className="shrink-0 text-sm font-semibold text-brand-dark underline-offset-2 hover:underline" onClick={() => setEscolhendoBrinde(true)}>Trocar</button>
                      </p>
                    ) : (
                      <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={() => setEscolhendoBrinde(true)} data-promo-escolher-brinde>
                        <MaterialIcon icon="add" size={18} aria-hidden="true" /> Escolher o brinde
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-ink-3 sm:col-span-2">O brinde não conta para a quantidade. O cliente põe o brinde no pedido e o desconto sai sozinho, no cardápio e no robô.</p>
                  {nomeDoBrinde(regra) && produtos.find((x) => x.produto === nomeDoBrinde(regra))?.zerado && (
                    <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink sm:col-span-2">O brinde está zerado: a promoção só aparece no cardápio depois que você repor.</p>
                  )}
                </div>
              ) : regra.tipo === "kit" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className={ROTULO_CAMPO}>Preço normal</p>
                    <p className="flex min-h-11 items-center text-sm tabular-nums text-ink-2">
                      {normal != null ? `${brl(normal)}, a soma dos produtos (automático)` : "Escolha os produtos"}
                    </p>
                    {temEscolha && <p className="text-xs text-ink-3" data-promo-nota-escolha>Item à escolha conta pela opção mais cara.</p>}
                  </div>
                  <div>
                    <label className={ROTULO_CAMPO} htmlFor="promo-preco">Preço do kit</label>
                    <input id="promo-preco" className={CAMPO} type="number" inputMode="decimal" min="0" step="0.01" value={regra.preco ?? ""}
                      onChange={(e) => setRegra((r) => ({ ...r, preco: e.target.value === "" ? null : e.target.value }))} />
                    {desconto != null && desconto > 0 && <p className="mt-1 text-xs text-ink-3">{desconto}% de desconto (máximo 35%).</p>}
                  </div>
                  {/* 19/11/2026 (Bárbara, Jd. Santa Maria): kit de Natal com bolsa térmica ficava acima da soma e era recusado.
                      Item extra (bolsa, embalagem) vira produto do Estoque e entra no kit; Itápolis já faz assim. */}
                  {normal > 0 && Number(regra.preco) > 0 && Number(regra.preco) >= normal && (
                    <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink sm:col-span-2">
                      O kit está acima da soma dos produtos ({brl(normal)}). Tem bolsa térmica, embalagem ou outro item no kit? Cadastre ele no Estoque, com o preço de venda, e escolha ele aqui em “O que vem no kit”.
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={ROTULO_CAMPO} htmlFor="promo-min">Quantas (somando os produtos)</label>
                    <select id="promo-min" className={CAMPO} value={regra.min_qtd} onChange={(e) => setRegra((r) => ({ ...r, min_qtd: Number(e.target.value) }))}>
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={ROTULO_CAMPO} htmlFor="promo-pct">Desconto (%)</label>
                    <input id="promo-pct" className={CAMPO} type="number" inputMode="numeric" min="1" max="35" step="1" value={regra.pct ?? ""}
                      onChange={(e) => setRegra((r) => ({ ...r, pct: e.target.value === "" ? null : Number(e.target.value) }))} />
                  </div>
                </div>
              )}

              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink" data-promo-so-pix>
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={regra.so_pix === true}
                  onChange={(e) => setRegra((r) => ({ ...r, so_pix: e.target.checked }))} />
                <span>Só no Pix <span className="text-ink-3">(o robô avisa o cliente)</span></span>
              </label>

              <div className="sm:max-w-xs">
                <label className={ROTULO_CAMPO} htmlFor="promo-ate">Vale até</label>
                <input id="promo-ate" className={CAMPO} type="date" min={hojeISO} value={regra.vale_ate || ""}
                  onChange={(e) => setRegra((r) => ({ ...r, vale_ate: e.target.value || null }))} />
                <p className="mt-1 text-xs text-ink-3">Sem data, vale até você encerrar. No dia seguinte à data, sai sozinha do cardápio e do robô.</p>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <p className={ROTULO_CAMPO}>Como o cliente vê <span className="font-normal text-ink-3">(prévia, só para ver)</span></p>
                  <PreviaCliente regra={regra} produtos={produtos} texto={texto} kitNoCardapio={!!painel?.kit_no_cardapio} />
                </div>
                <div>
                  <p className={ROTULO_CAMPO}>Como o robô vai dizer <span className="font-normal text-ink-3">(prévia: muda sozinha com os produtos e o preço acima)</span></p>
                  <p className="rounded-2xl bg-surface-2 p-3 text-sm text-ink">{texto || (!regra.itens.length ? "Escolha os produtos para ver a frase." : regra.tipo === "brinde" ? "Escolha o brinde para ver a frase." : "Digite o preço do kit para ver a frase.")}</p>
                </div>
              </div>

              {regra.tipo === "kit" && <p className="text-sm text-ink-3">Um item do kit ficou em falta? O kit some do cardápio e volta quando repor.</p>}
            </>
          )}

          {tentou && erro && <p className="text-sm font-semibold text-err" role="alert">{erro}</p>}

          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className={`${BTN_PRIMARIO} min-h-11`} onClick={salvar} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar promoção"}
            </button>
            <button type="button" className={`${BTN_SECUNDARIO} min-h-11`} onClick={voltarAoSalvo} disabled={salvando}>Cancelar</button>
          </div>
        </div>
      )}

      <EscolherProduto aberto={escolhendo} onFechar={() => setEscolhendo(false)} produtos={paraEscolher}
        jaEscolhidos={meusNomes}
        onEscolher={(nome) => setRegra((r) => ({ ...r, itens: [...r.itens, { product_name: nome, qtd: 1 }] }))} />

      <EscolherVarios aberto={escolhendoVarios} onFechar={() => setEscolhendoVarios(false)} produtos={paraEscolher}
        jaEscolhidos={meusNomes} bloqueados={regra.tipo === "brinde" && nomeDoBrinde(regra) ? [nomeDoBrinde(regra)] : []} max={maxItens(regra.tipo)}
        onSalvar={(nomes) => setRegra((r) => ({ ...r, itens: nomes.map((product_name) => ({ product_name, qtd: 1 })) }))} />

      <EscolherProduto aberto={escolhendoBrinde} onFechar={() => setEscolhendoBrinde(false)} produtos={paraEscolher}
        jaEscolhidos={meusNomes}
        onEscolher={(nome) => setRegra((r) => ({ ...r, brinde: { product_name: nome } }))} />

      <ItemEscolha aberto={itemEscolha !== null} onFechar={() => setItemEscolha(null)} produtos={produtos}
        inicial={typeof itemEscolha === "number" && itemEscolha >= 0 ? regra.itens[itemEscolha] : null}
        bloqueados={bloqueadosEscolha} onSalvar={salvarEscolha} />

      <AlertDialog open={confirmarFim !== null} onOpenChange={(v) => { if (!v) setConfirmarFim(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar a promoção?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmarFim !== null && confirmarFim >= 0 && lista[confirmarFim] ? `“${lista[confirmarFim].nome}”` : "A promoção"} sai do cardápio e o robô para de oferecer agora.
              {confirmarFim !== null && confirmarFim >= 0 && lista.length > 1 ? " As outras continuam." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Voltar</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => { const i = confirmarFim; setConfirmarFim(null); onEncerrar(i !== null && i >= 0 ? tiraRegra(lista, i) : []); }}>Encerrar promoção</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
