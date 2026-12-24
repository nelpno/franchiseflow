// Criar ou editar UMA promoção do Cardápio digital (ESPEC § 4.5–4.6; junção Meu robô × Cardápio 10/11/2026: ela mora aqui).
// "Kit com preço fechado", "Leve N e ganhe %" e "Compre N, ganhe 1 brinde": o banco valida e gera o texto que o robô lê
// (promotions_combo), com a mesma regra e o mesmo texto em lib/promocaoRegras.js para a prévia. "Escrever do meu jeito" =
// a frase que o cliente lê (promocao_cliente, ≤ 160) + detalhes para o robô: só existe SEM kit/leve N/brinde ativo.
// 24/12/2026: ocupa a tela inteira (?promo=nova|kit|percentual|brinde|livre|0..2; o voltar do celular fecha só o formulário),
// o preço e a data têm sugestão de um toque, as prévias levam ao campo que as muda (39 toques sem resposta na frase do robô
// e 33 no preço da prévia em 30 dias) e o erro rola até o campo.
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { ACRESCENTAR, AREA, AvisoCampo, Campo, Chave, DICA, ENTRADA, INVALIDO, ROTULO, Seletor } from "@/components/vendedor/campos";
import RodapeFixo from "@/components/vendedor/RodapeFixo";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import {
  MAX_PROMOS, NOME_MAX, TIPOS, ehEscolha, erroDaRegra, limparRegra, maxItens, nomeDoBrinde, nomesDoItem, precoNormal, regraVazia, regrasAtivas,
  textoDaRegra, trocaRegra,
} from "@/lib/promocaoRegras";
import { PROMO_CLIENTE_MAX, avisoTextoPromocao, detalhesDoRobo, nomeCurtoProduto, sugestaoPromocaoCliente, textoPromocaoRobo } from "@/lib/cardapioDigital";
import { atalhosDeData, campoDoErro, dataDaOcasiao, emFaltaNaPromocao, nomeSugerido, sugestoesDePreco } from "@/lib/promocaoTela";
import { formatBRL } from "@/lib/formatters";
import { itemCurto } from "./PromocoesLista";
import { EscolherUm, EscolherVarios, ItemEscolha, opcaoMaisCara } from "./PromocaoDialogos";

const TIPO_LIVRE = { id: "livre", rotulo: "Escrever do meu jeito" };
const ROBO_MAX = 1500;
const QUANTAS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const NOME_EX = { kit: "Ex.: Kit canelone e molho", percentual: "Ex.: Leve 2 kg de nhoque", brinde: "Ex.: Molho de presente" };

const comCentavos = (v) => (Number(v) > 0 ? Number(v).toFixed(2) : v ?? null); // 109.9 no campo aparecia "109,9"

/** Rola até o campo e põe o cursor nele. */
function irAoCampo(campo) {
  const el = campo && document.getElementById(`promo-${campo}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}

function Contador({ nome, qtd, onMudar, onTirar }) {
  const um = Number(qtd) <= 1;
  const BOTAO = "flex h-11 w-10 items-center justify-center text-ink-2 active:bg-surface-2 disabled:opacity-40 md:hover:bg-surface";
  return (
    <span className="inline-flex h-11 shrink-0 items-center overflow-hidden rounded-xl border border-surface-line bg-white">
      <button type="button" className={BOTAO} aria-label={`${um ? "Tirar" : "Menos"} ${nome}`} onClick={() => (um ? onTirar() : onMudar(-1))}>
        <MaterialIcon icon={um ? "delete" : "remove"} size={18} aria-hidden="true" />
      </button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">{qtd}</span>
      <button type="button" className={BOTAO} aria-label={`Mais ${nome}`} disabled={Number(qtd) >= 20} onClick={() => onMudar(1)}>
        <MaterialIcon icon="add" size={18} aria-hidden="true" />
      </button>
    </span>
  );
}

const TOQUE = "block w-full touch-manipulation text-left active:bg-surface md:hover:bg-surface";

/** O kit como o cliente vê; cada parte leva ao campo que a muda. */
function PreviaKit({ regra, normal, produtos, onEscolha }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-surface-line bg-white" data-promo-previa-kit>
      <button type="button" className={`${TOQUE} px-4 pb-1 pt-3`} onClick={() => irAoCampo("nome")}>
        <span className="inline-block rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-white">
          Promoção{regra.vale_ate ? ` até ${regra.vale_ate.slice(8, 10)}/${regra.vale_ate.slice(5, 7)}` : ""}
        </span>
        <span className="mt-1.5 block font-plus-jakarta text-base font-bold leading-snug text-ink [overflow-wrap:anywhere]">{regra.nome || "Nome do kit"}</span>
      </button>
      <button type="button" className={`${TOQUE} px-4 pb-2 text-sm leading-snug text-ink-2`} onClick={() => irAoCampo("itens")}>
        {regra.itens.map(itemCurto).join(" + ") || "Escolha os produtos"}
      </button>
      {/* item à escolha: no cardápio, uma caixinha por UNIDADE (27/11/2026: "2 massas à escolha" = 2 caixinhas), já na mais cara */}
      {regra.itens.map((i, k) => ({ i, k })).filter((x) => ehEscolha(x.i)).flatMap(({ i, k }, _, todos) => {
        const q = Math.max(1, Math.round(Number(i.qtd) || 1));
        return Array.from({ length: q }, (_u, u) => {
          const ord = q > 1 ? `${u + 1}ª` : "";
          const rot = todos.length > 1 ? `${String(i.rotulo || "").trim()}${ord ? ` (${ord})` : ""}` : ord ? `${ord} escolha` : "Escolha";
          const op = opcaoMaisCara(i, produtos);
          return (
            <button key={`${k}-${u}`} type="button" className={`${TOQUE} flex min-h-11 items-center gap-2 px-4 py-1 text-xs text-ink-2`} onClick={() => onEscolha(k)} data-previa-escolha>
              <span className="max-w-[45%] shrink-0">{rot}</span>
              <span className="flex min-w-0 flex-1 items-center justify-between gap-1 rounded-lg border border-surface-line px-2.5 py-1.5">
                <span className="min-w-0 truncate">{op ? nomeCurtoProduto(op.produto) : "Escolha os sabores"}</span>
                <MaterialIcon icon="expand_more" size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
              </span>
            </button>
          );
        });
      })}
      <button type="button" className={`${TOQUE} flex items-center justify-between gap-3 px-4 pb-3 pt-2`} onClick={() => irAoCampo("preco")}>
        <span className="min-w-0 text-sm">
          {normal != null && <s className="mr-1 tabular-nums text-ink-3">{formatBRL(normal)}</s>}
          <b className="font-plus-jakarta text-xl font-extrabold tabular-nums text-brand-dark">{Number(regra.preco) > 0 ? formatBRL(regra.preco) : "R$ —"}</b>
        </span>
        <span className="shrink-0 rounded-xl border border-dashed border-brand/50 px-3 py-2 text-xs font-semibold text-brand-dark" aria-hidden="true">Pôr o kit no pedido</span>
      </button>
    </div>
  );
}

function PreviaTexto({ texto, vazio, onClick }) {
  return (
    <button type="button" onClick={onClick} className="block w-full touch-manipulation rounded-xl bg-brand-soft px-4 py-3 text-left text-sm font-semibold leading-relaxed text-brand-dark active:bg-brand/15 md:hover:bg-brand/15">
      {texto || vazio}
    </button>
  );
}

const Erro = ({ children }) => (children ? <p className="text-sm font-semibold leading-snug text-err" role="alert">{children}</p> : null);

// `inicial` = o que ela tinha preenchido antes de sair sem salvar; `onLargou(dados)` avisa a página quando isso acontece de novo
export default function PromocaoForm({ painel, hojeISO, aberto, salvando, inicial = null, onSalvar, onSalvarLivre, onLargou, onFechar }) {
  const lista = useMemo(() => regrasAtivas(painel?.promocao_regras), [painel?.promocao_regras]);
  const indice = /^\d$/.test(aberto) ? Number(aberto) : -1; // -1 = promoção nova (ou o texto livre)
  const produtos = useMemo(() => (painel?.produtos || []).map((p) => ({ ...p, ativo: true })), [painel?.produtos]);
  const paraEscolher = useMemo(() => produtos.filter((p) => p.visivel !== false), [produtos]); // escondido não entra
  // Base do "Escrever do meu jeito": o texto LIVRE de agora. Com kit/leve N ativo o texto do robô é GERADO pelo trigger e
  // nunca vira texto livre (salvá-lo como livre deixava o robô oferecendo o kit sem a regra: code review 10/11): começa vazio.
  const textoLivre = lista.length ? "" : painel?.promocao_texto || "";
  const clienteLivre = lista.length ? "" : painel?.promocao_cliente || "";
  const temLivre = !!(textoLivre || clienteLivre);
  const clienteInicial = clienteLivre || sugestaoPromocaoCliente(textoLivre);

  const zero = useMemo(() => {
    const r = lista[indice];
    const base = r ? { ...regraVazia(r.tipo), ...r, ...(r.tipo === "kit" ? { preco: comCentavos(r.preco) } : {}) } : regraVazia(TIPOS.some((t) => t.id === aberto) ? aberto : "kit");
    return { regra: base, tipo: aberto === "livre" ? "livre" : base.tipo, cliente: clienteInicial, detalhes: detalhesDoRobo(textoLivre, clienteInicial) };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [regra, setRegra] = useState((inicial || zero).regra);
  const [tipo, setTipo] = useState((inicial || zero).tipo);
  const [cliente, setCliente] = useState((inicial || zero).cliente);
  const [detalhes, setDetalhes] = useState((inicial || zero).detalhes);
  const [janela, setJanela] = useState(null); // "produtos" | "brinde" | { escolha: n } (n = -1: item novo)
  const [tentou, setTentou] = useState(false);

  // outro aparelho salvou ou encerrou no meio da edição: o índice já não é o mesmo, então fecha em vez de gravar por cima
  const chave = JSON.stringify(lista.length ? lista : [painel?.promocao_texto, painel?.promocao_cliente]);
  const inicio = useRef(chave);
  const gravando = useRef(false); // fica ligado depois de salvar: a lista nova chega antes de a tela fechar
  // saiu (Cancelar, voltar do celular, menu) com algo preenchido e sem salvar: a página oferece continuar de onde parou
  const aoSair = useRef(null);
  aoSair.current = () => {
    const dados = { regra, tipo, cliente, detalhes };
    const mexeu = tipo === "livre" ? cliente !== zero.cliente || detalhes !== zero.detalhes : JSON.stringify(regra) !== JSON.stringify(zero.regra) && (regra.itens.length > 0 || !!regra.nome.trim());
    if (mexeu && !gravando.current && chave === inicio.current) onLargou?.(dados);
  };
  useEffect(() => () => aoSair.current?.(), []);
  useEffect(() => {
    if (chave === inicio.current || gravando.current) return;
    toast.info("A promoção mudou em outro aparelho. Abra de novo para editar.");
    onFechar();
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps

  const livre = tipo === "livre";
  const kit = tipo === "kit";
  const outras = indice >= 0 ? lista.filter((_, i) => i !== indice) : lista;
  // "Escrever do meu jeito" só aparece quando não sobraria nenhuma promoção estruturada (o banco não deixa as duas convivendo)
  const podeLivre = lista.length === 0 || (lista.length === 1 && indice === 0);
  const clienteLimpo = cliente.replace(/\s+/g, " ").trim();
  // texto do robô: o antigo intacto (já tem a oferta) quando ela não mexeu nos detalhes e a frase é a 1ª vez; senão frase + detalhes
  const textoRoboNovo = !livre ? null
    : !clienteLivre && textoLivre && detalhes.trim() === textoLivre.trim() ? textoLivre.trim() : textoPromocaoRobo(clienteLimpo, detalhes);
  const erroLivre = !clienteLimpo ? "Escreva o que o cliente lê no cardápio."
    : (textoRoboNovo || "").length > ROBO_MAX ? `A frase e os detalhes para o robô passaram de ${ROBO_MAX} letras: encurte os detalhes.` : "";
  // o nome vem DEPOIS dos produtos e do preço na tela: com ele vazio, primeiro o que falta acima dele (o banco confere o nome antes)
  const semNome = !livre && String(regra.nome || "").trim().length < 3;
  const erro = livre ? erroLivre : (semNome && erroDaRegra({ ...regra, nome: "\u2014\u2014\u2014" }, produtos, hojeISO, outras)) || erroDaRegra(regra, produtos, hojeISO, outras);
  const erroEm = (campo) => (tentou && erro && campoDoErro(erro) === campo ? erro : "");

  const normal = precoNormal(regra, produtos);
  const preco = Number(regra.preco) || 0;
  const desconto = kit && normal && preco > 0 ? Math.round((1 - preco / normal) * 100) : null;
  const semPreco = (kit && !(preco > 0)) || (tipo === "brinde" && !nomeDoBrinde(regra));
  const texto = !livre && regra.itens.length && !semPreco ? textoDaRegra(limparRegra(regra), produtos) : null;
  const avisoRobo = livre ? avisoTextoPromocao(detalhes) : "";
  const fixos = regra.itens.filter((i) => !ehEscolha(i)).map((i) => i.product_name);
  const falta = livre ? [] : emFaltaNaPromocao(regra, produtos);
  const sugestao = nomeSugerido(regra);
  const ocasiao = !livre && !regra.vale_ate ? dataDaOcasiao(regra.nome, hojeISO) : null;
  const itemAberto = janela && typeof janela === "object" ? janela.escolha : null;
  const precoDeAgora = (nome) => produtos.find((p) => p.produto === nome);

  const por = (campos) => setRegra((r) => ({ ...r, ...campos }));
  const mudarTipo = (t) => {
    setTentou(false);
    setTipo(t);
    if (t === "livre") return;
    // item à escolha só existe no kit: no "Leve N" ele sai
    setRegra((r) => ({
      ...regraVazia(t), nome: r.nome, vale_ate: r.vale_ate, ...(r.so_pix === true ? { so_pix: true } : {}), ...(t === "brinde" && r.brinde ? { brinde: r.brinde } : {}),
      itens: r.itens.filter((i) => t === "kit" || !ehEscolha(i)).map((i) => ({ ...i, qtd: t === "kit" ? i.qtd : 1 })).filter((i) => t !== "brinde" || i.product_name !== nomeDoBrinde(r)),
    }));
  };
  const mudarQtd = (k, d) => setRegra((r) => ({ ...r, itens: r.itens.map((i, j) => (j === k ? { ...i, qtd: Math.min(20, Math.max(1, (Number(i.qtd) || 1) + d)) } : i)) }));
  const tirar = (k) => setRegra((r) => ({ ...r, itens: r.itens.filter((_, j) => j !== k) }));
  // a janela devolve os fixos marcados: quem já estava fica com a quantidade; os itens à escolha não passam por ela
  const porFixos = (nomes) => setRegra((r) => ({
    ...r,
    itens: [...r.itens.filter((i) => ehEscolha(i) || nomes.includes(i.product_name)),
      ...nomes.filter((n) => !r.itens.some((i) => !ehEscolha(i) && i.product_name === n)).map((product_name) => ({ product_name, qtd: 1 }))],
  }));
  const porEscolha = (item) => setRegra((r) => ({ ...r, itens: itemAberto >= 0 ? r.itens.map((x, j) => (j === itemAberto ? item : x)) : [...r.itens, item] }));

  const salvar = async () => {
    setTentou(true);
    if (erro) {
      toast.error(erro, { id: "promo-erro" });
      irAoCampo(campoDoErro(erro));
      return;
    }
    gravando.current = true;
    const ok = livre ? await onSalvarLivre({ cliente: clienteLimpo, robo: textoRoboNovo }) : await onSalvar(trocaRegra(lista, indice, limparRegra(regra)));
    if (ok) onFechar();
    else gravando.current = false;
  };

  const camposLivre = (
    <>
      <Campo rotulo="O que o cliente lê no cardápio"
        dica={`${clienteLimpo.length}/${PROMO_CLIENTE_MAX}${!clienteLivre && clienteLimpo && clienteLimpo === sugestaoPromocaoCliente(textoLivre) ? " · tirado do texto do robô, confira" : ""}`}>
        <textarea id="promo-cliente" rows={2} maxLength={PROMO_CLIENTE_MAX} value={cliente} onChange={(e) => setCliente(e.target.value)} aria-invalid={!!erroEm("cliente") || undefined}
          placeholder="Ex.: Leve 2 kg de nhoque e ganhe 5% de desconto." className={`${AREA} ${erroEm("cliente") ? INVALIDO : ""}`} />
      </Campo>
      <Erro>{erroEm("cliente")}</Erro>
      <Campo rotulo="Detalhes para o robô (opcional)" dica="Tem mais de uma promoção? Escreva todas aqui, uma embaixo da outra. Vale também até quando e para quem.">
        <textarea id="promo-robo" rows={5} maxLength={ROBO_MAX} value={detalhes} onChange={(e) => setDetalhes(e.target.value)} aria-invalid={!!erroEm("robo") || undefined}
          placeholder="Ex.: Vale até sábado, só para retirada." className={`${AREA} ${erroEm("robo") ? INVALIDO : ""}`} />
      </Campo>
      <Erro>{erroEm("robo")}</Erro>
      {avisoRobo && <AvisoCampo>{avisoRobo}</AvisoCampo>}
    </>
  );

  const itensDoKit = (
    <>
      {regra.itens.length > 0 && (
        <ul className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line">
          {regra.itens.map((i, k) => {
            const p = ehEscolha(i) ? null : precoDeAgora(i.product_name);
            const nome = ehEscolha(i) ? `${String(i.rotulo || "").trim()} à escolha` : nomeCurtoProduto(i.product_name);
            return (
              <li key={ehEscolha(i) ? `escolha-${k}` : i.product_name} className="flex items-center gap-2 py-1.5 pl-3 pr-1.5" data-promo-item>
                {ehEscolha(i) ? (
                  <button type="button" className="min-w-0 flex-1 touch-manipulation py-1 text-left active:text-brand-dark" onClick={() => setJanela({ escolha: k })} data-promo-escolha>
                    <span className="block text-sm font-semibold leading-snug text-ink">{nome}</span>
                    <span className="mt-0.5 flex items-center text-xs font-semibold text-brand-dark">{nomesDoItem(i).length} sabores, mudar<MaterialIcon icon="chevron_right" size={16} aria-hidden="true" /></span>
                  </button>
                ) : (
                  <span className="min-w-0 flex-1 py-1">
                    <span className="block text-sm font-semibold leading-snug text-ink">{nome}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-2">
                      {p ? <span className="tabular-nums">{formatBRL(p.preco)}</span> : <span className="font-semibold text-warn-ink">Saiu do Estoque</span>}
                      {p?.zerado && <span className="font-semibold text-warn-ink"> · Em falta</span>}
                    </span>
                  </span>
                )}
                <Contador nome={nome} qtd={i.qtd} onMudar={(d) => mudarQtd(k, d)} onTirar={() => tirar(k)} />
              </li>
            );
          })}
        </ul>
      )}
      {regra.itens.length < maxItens("kit") && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11 whitespace-nowrap !px-2`} onClick={() => setJanela("produtos")} data-promo-add-produto>
            <MaterialIcon icon="add" size={18} aria-hidden="true" /> Produto
          </button>
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11 whitespace-nowrap !px-2`} onClick={() => setJanela({ escolha: -1 })} data-promo-add-escolha>
            <MaterialIcon icon="add" size={18} aria-hidden="true" /> Item à escolha
          </button>
        </div>
      )}
      {!regra.itens.some(ehEscolha) && <p className={DICA}>Item à escolha é quando o cliente escolhe o sabor. Ex.: 1 massa recheada 700g.</p>}
    </>
  );

  const quaisContam = regra.itens.length > 0 ? (
    <button type="button" onClick={() => setJanela("produtos")} className="flex min-h-14 w-full touch-manipulation items-center gap-3 rounded-xl border border-surface-line px-3 py-2 text-left active:bg-surface md:hover:bg-surface" data-promo-add-produto>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{regra.itens.length === 1 ? "1 produto" : `${regra.itens.length} produtos`}</span>
        <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-ink-2">{fixos.map(nomeCurtoProduto).join(", ")}</span>
      </span>
      <span className="flex shrink-0 items-center text-sm font-semibold text-brand-dark">Mudar<MaterialIcon icon="chevron_right" size={20} aria-hidden="true" /></span>
    </button>
  ) : (
    <button type="button" className={`${BTN_SECUNDARIO} min-h-11 w-full`} onClick={() => setJanela("produtos")} data-promo-add-produto>
      <MaterialIcon icon="add" size={18} aria-hidden="true" /> Escolher produtos
    </button>
  );

  const campoPreco = (
    <div className="space-y-2">
      <Campo rotulo="Preço do kit">
        <span className="relative block">
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-3">R$</span>
          <input id="promo-preco" className={`${ENTRADA} pl-10 font-semibold tabular-nums ${erroEm("preco") ? INVALIDO : ""}`} type="number" inputMode="decimal" min="0" step="0.01" value={regra.preco ?? ""}
            aria-invalid={!!erroEm("preco") || undefined} onChange={(e) => por({ preco: e.target.value === "" ? null : e.target.value })} onBlur={() => por({ preco: comCentavos(regra.preco) })} />
        </span>
      </Campo>
      {normal > 0 && (
        <>
          <p className="text-sm leading-relaxed text-ink-2" data-promo-normal>
            Separado sai <strong className="font-semibold tabular-nums text-ink">{formatBRL(normal)}</strong>
            {regra.itens.some(ehEscolha) ? ", contando o sabor mais caro" : ""}
            {desconto > 0 ? <>. Desconto de <strong className="font-semibold text-ink">{desconto}%</strong>.</> : "."}
          </p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Preços sugeridos">
            {sugestoesDePreco(normal).map((s) => (
              <button key={s.preco} type="button" aria-pressed={preco === s.preco} onClick={() => por({ preco: comCentavos(s.preco) })} data-promo-sugestao
                className={`${CHIP} min-h-12 flex-col justify-center gap-0 !rounded-xl px-1 leading-tight ${preco === s.preco ? CHIP_ATIVO : CHIP_INATIVO}`}>
                <span className="font-semibold tabular-nums">{formatBRL(s.preco)}</span>
                <span className="text-xs opacity-80">−{s.pct}%</span>
              </button>
            ))}
          </div>
        </>
      )}
      {/* 19/11/2026 (Bárbara, Jd. Santa Maria): kit de Natal com bolsa térmica ficava acima da soma e era recusado.
          Item extra (bolsa, embalagem) vira produto do Estoque e entra no kit; Itápolis já faz assim. */}
      {normal > 0 && preco >= normal && (
        <AvisoCampo>Está acima da soma dos produtos. Tem bolsa térmica ou embalagem no kit? Cadastre no Estoque, com o preço de venda, e ponha aqui como produto.</AvisoCampo>
      )}
      <Erro>{erroEm("preco")}</Erro>
    </div>
  );

  const quantas = (id, rotulo) => (
    <Campo rotulo={rotulo}>
      <Seletor id={id} value={regra.min_qtd} onChange={(e) => por({ min_qtd: Number(e.target.value) })}>
        {QUANTAS.map((n) => <option key={n} value={n}>{n}</option>)}
      </Seletor>
    </Campo>
  );
  const brinde = precoDeAgora(nomeDoBrinde(regra));
  const camposLeve = tipo === "percentual" ? (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        {quantas("promo-min", "Quantas levar")}
        <Campo rotulo="Desconto">
          <span className="relative block">
            <input id="promo-pct" className={`${ENTRADA} pr-8 tabular-nums ${erroEm("pct") ? INVALIDO : ""}`} type="number" inputMode="numeric" min="1" max="35" step="1" value={regra.pct ?? ""}
              onChange={(e) => por({ pct: e.target.value === "" ? null : Number(e.target.value) })} />
            <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-3">%</span>
          </span>
        </Campo>
      </div>
      <p className={DICA}>Conta a soma dos produtos marcados, misturados ou iguais.</p>
      <Erro>{erroEm("min") || erroEm("pct")}</Erro>
    </div>
  ) : (
    <div className="space-y-5" data-promo-brinde>
      <div className="space-y-2">
        {quantas("promo-min", "Quantas comprar para ganhar")}
        <Erro>{erroEm("min")}</Erro>
      </div>
      <div className="space-y-2">
        <p className={ROTULO}>Brinde</p>
        <button id="promo-brinde" type="button" onClick={() => setJanela("brinde")} data-promo-escolher-brinde
          className={nomeDoBrinde(regra) ? `flex min-h-12 w-full touch-manipulation items-center gap-3 rounded-xl border border-surface-line px-3 py-2 text-left active:bg-surface md:hover:bg-surface ${erroEm("brinde") ? INVALIDO : ""}` : `${BTN_SECUNDARIO} min-h-11 w-full ${erroEm("brinde") ? INVALIDO : ""}`}>
          {nomeDoBrinde(regra) ? (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-snug text-ink">{nomeCurtoProduto(nomeDoBrinde(regra))}</span>
                {brinde && <span className="mt-0.5 block text-xs tabular-nums text-ink-2">{formatBRL(brinde.preco)}</span>}
              </span>
              <span className="flex shrink-0 items-center text-sm font-semibold text-brand-dark">Mudar<MaterialIcon icon="chevron_right" size={20} aria-hidden="true" /></span>
            </>
          ) : <><MaterialIcon icon="add" size={18} aria-hidden="true" /> Escolher o brinde</>}
        </button>
        <p className={DICA}>É 1 por pedido e o desconto entra sozinho. O brinde não conta na quantidade.</p>
        <Erro>{erroEm("brinde")}</Erro>
      </div>
    </div>
  );

  const camposRegra = (
    <>
      <div id="promo-itens" tabIndex={-1} className="scroll-mt-24 space-y-2 outline-none">
        <p className={ROTULO}>{kit ? "O que vem no kit" : "Produtos que contam"}</p>
        {kit ? itensDoKit : quaisContam}
        {falta.length > 0 && <AvisoCampo>Em falta: {falta.join(", ")}. A promoção aparece no cardápio quando você repor.</AvisoCampo>}
        <Erro>{erroEm("itens")}</Erro>
      </div>

      {kit ? campoPreco : camposLeve}

      <div className="space-y-2">
        <Campo rotulo="Nome" dica={`O cliente e o robô leem. ${regra.nome.length}/${NOME_MAX}`}>
          <input id="promo-nome" className={`${ENTRADA} ${erroEm("nome") ? INVALIDO : ""}`} maxLength={NOME_MAX} value={regra.nome} placeholder={NOME_EX[tipo]}
            aria-invalid={!!erroEm("nome") || undefined} onChange={(e) => por({ nome: e.target.value })} />
        </Campo>
        {sugestao && !regra.nome.trim() && (
          <button type="button" className={`${ACRESCENTAR} -mt-1`} onClick={() => por({ nome: sugestao })} data-promo-usar-nome>Usar “{sugestao}”</button>
        )}
        <Erro>{erroEm("nome")}</Erro>
      </div>

      <div className="space-y-2">
        <Campo rotulo="Vale até" dica={regra.vale_ate ? "No dia seguinte sai sozinha do cardápio e do robô." : "Sem data, vale até você encerrar."}>
          <input id="promo-ate" className={`${ENTRADA} ${erroEm("ate") ? INVALIDO : ""}`} type="date" min={hojeISO} value={regra.vale_ate || ""} onChange={(e) => por({ vale_ate: e.target.value || null })} />
        </Campo>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Datas prontas">
          {[...atalhosDeData(hojeISO), { data: null, rotulo: "Sem data" }].map((a) => (
            <button key={a.rotulo} type="button" aria-pressed={(regra.vale_ate || null) === a.data} onClick={() => por({ vale_ate: a.data })}
              className={`${CHIP} !px-3 ${(regra.vale_ate || null) === a.data ? CHIP_ATIVO : CHIP_INATIVO}`}>{a.rotulo}</button>
          ))}
        </div>
        {ocasiao && (
          <AvisoCampo icone="calendar_clock">
            Promoção de {ocasiao.nome} sem data continua no ar depois do dia.{" "}
            <button type="button" className="min-h-8 font-semibold underline underline-offset-2" onClick={() => por({ vale_ate: ocasiao.data })} data-promo-ocasiao>
              Pôr até {ocasiao.data.slice(8, 10)}/{ocasiao.data.slice(5, 7)}
            </button>
          </AvisoCampo>
        )}
        <Erro>{erroEm("ate")}</Erro>
      </div>

      <div data-promo-so-pix>
        <Chave titulo="Só no Pix" texto="O robô avisa o cliente." checked={regra.so_pix === true} onChange={(v) => por({ so_pix: v })} />
      </div>
    </>
  );

  return (
    <>
      <div className="grid gap-3 md:gap-4 xl:grid-cols-[minmax(0,1fr)_23rem] xl:items-start">
        <section className={`${CARTAO} min-w-0 space-y-5`} aria-label="Dados da promoção">
          <div className="space-y-2">
            <Campo rotulo="Tipo">
              <Seletor id="promo-tipo" value={tipo} onChange={(e) => mudarTipo(e.target.value)}>
                {[...TIPOS, ...(podeLivre ? [TIPO_LIVRE] : [])].map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
              </Seletor>
            </Campo>
            {!livre && temLivre && (
              // 24/11/2026: era cinza e passou batido (Santo André salvou 1 kit, os outros kits e combos sumiram do robô, encerrou e ficou sem nada)
              <div data-promo-aviso-texto>
                <AvisoCampo>
                  Ao salvar, o robô para de oferecer o seu texto de agora, com tudo o que está escrito nele. Aqui cabem até {MAX_PROMOS} promoções.{" "}
                  <button type="button" className="min-h-8 font-semibold underline underline-offset-2" onClick={() => mudarTipo("livre")}>Manter o texto</button>
                </AvisoCampo>
              </div>
            )}
            {livre && lista.length === 1 && <AvisoCampo>Ao salvar, “{lista[0].nome}” é encerrada e o seu texto fica no lugar.</AvisoCampo>}
          </div>
          {livre ? camposLivre : camposRegra}
        </section>

        <aside className="min-w-0 space-y-4 xl:sticky xl:top-20" aria-label="Como fica">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink-2">O cliente vê</p>
            {livre ? <PreviaTexto texto={clienteLimpo} vazio="A sua frase aparece aqui." onClick={() => irAoCampo("cliente")} />
              : kit && painel?.kit_no_cardapio ? <PreviaKit regra={regra} normal={normal} produtos={produtos} onEscolha={(k) => setJanela({ escolha: k })} />
                : <PreviaTexto texto={texto} vazio="Escolha os produtos para ver." onClick={() => irAoCampo(regra.itens.length ? "nome" : "itens")} />}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink-2">O robô diz</p>
            <button type="button" onClick={() => irAoCampo(livre ? "robo" : !regra.itens.length ? "itens" : semPreco ? (kit ? "preco" : "brinde") : "nome")} data-promo-robo-diz
              className="block w-full touch-manipulation whitespace-pre-line rounded-2xl rounded-bl-md bg-ok-soft px-4 py-3 text-left text-sm leading-relaxed text-ink ring-1 ring-inset ring-ok/20 active:ring-ok/50 md:hover:ring-ok/50">
              {(livre ? textoRoboNovo : texto) || (livre ? "O que você escrever aparece aqui." : !regra.itens.length ? "Escolha os produtos para ver a frase." : kit ? "Falta o preço do kit." : "Falta o brinde.")}
            </button>
            {!livre && <p className={DICA}>A frase se monta sozinha com o que você preenche.</p>}
          </div>
        </aside>
      </div>

      <RodapeFixo rotulo="Salvar a promoção">
        <button type="button" className={`${BTN_SECUNDARIO} min-h-11 flex-1 sm:flex-none sm:px-6`} onClick={onFechar} disabled={salvando}>Cancelar</button>
        <button type="button" className={`${BTN_PRIMARIO} min-h-11 flex-[2] sm:ml-auto sm:flex-none sm:px-8`} onClick={salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar promoção"}
        </button>
      </RodapeFixo>

      <EscolherVarios aberto={janela === "produtos"} onFechar={() => setJanela(null)} produtos={paraEscolher}
        titulo={kit ? "Produtos do kit" : "Produtos que contam"}
        descricao={kit ? "Marque o que vem no kit. A quantidade você muda depois." : `Marque os que contam para a promoção (até ${maxItens(tipo)}).`}
        acao={(n) => (kit ? `Pôr ${n} no kit` : `Pôr ${n} na promoção`)}
        jaEscolhidos={fixos} max={maxItens(tipo) - (regra.itens.length - fixos.length)}
        bloqueados={kit ? regra.itens.filter(ehEscolha).flatMap(nomesDoItem) : nomeDoBrinde(regra) ? [nomeDoBrinde(regra)] : []} onSalvar={porFixos} />

      <EscolherUm aberto={janela === "brinde"} onFechar={() => setJanela(null)} produtos={paraEscolher} titulo="Escolher o brinde"
        descricao="Os produtos do seu Estoque, com o preço de agora." jaEscolhidos={fixos} onEscolher={(nome) => por({ brinde: { product_name: nome } })} />

      <ItemEscolha aberto={itemAberto !== null} onFechar={() => setJanela(null)} produtos={produtos} inicial={itemAberto >= 0 ? regra.itens[itemAberto] : null}
        bloqueados={regra.itens.filter((_, j) => j !== itemAberto).flatMap(nomesDoItem)} onSalvar={porEscolha} />
    </>
  );
}
