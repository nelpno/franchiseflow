// O que a TELA da promoção decide sozinha (24/12/2026): sugestões de um toque e em qual campo está o erro. A regra da
// promoção (o que pode salvar, o texto do robô) é de promocaoRegras.js, igual ao banco. Teste: node src/lib/promocaoTela.test.mjs
import { ehEscolha, nomeDoBrinde, nomesDoItem } from "./promocaoRegras.js";
import { familiaDe, nomeCurtoProduto } from "./cardapioDigital.js";

const arred = (v) => Math.round(v * 100) / 100;
const iso = (d) => d.toISOString().slice(0, 10);
const ddmm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

/** Preços de kit com cerca de 5, 10 e 15% de desconto, terminados em ,90 e abaixo do normal: [{ preco, pct }]. */
export function sugestoesDePreco(normal) {
  const n = Number(normal);
  if (!(n > 0)) return [];
  const out = [];
  for (const alvo of [5, 10, 15]) {
    let p = arred(Math.round(n * (1 - alvo / 100) - 0.9) + 0.9);
    if (p >= n) p = arred(p - 1);
    const pct = Math.round((1 - p / n) * 100);
    if (p <= 0 || pct < 1 || pct > 35 || out.some((x) => x.preco === p)) continue;
    out.push({ preco: p, pct });
  }
  return out;
}

/** Datas de um toque para o "Vale até": o próximo domingo e o fim do mês (faltando até 3 dias, o do mês que vem). */
export function atalhosDeData(hojeISO) {
  const hoje = new Date(`${hojeISO}T12:00:00Z`);
  const domingo = new Date(hoje);
  domingo.setUTCDate(domingo.getUTCDate() + (7 - domingo.getUTCDay()));
  const fimDoMes = (mais) => new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1 + mais, 0, 12));
  let fim = fimDoMes(0);
  if (fim - hoje <= 3 * 864e5) fim = fimDoMes(1);
  const datas = [{ data: iso(domingo), rotulo: `Domingo ${ddmm(iso(domingo))}` }];
  if (iso(fim) !== iso(domingo)) datas.push({ data: iso(fim), rotulo: `Até ${ddmm(iso(fim))}` });
  return datas;
}

const OCASIOES = [
  { re: /natal/i, nome: "Natal", fim: "12-25" },
  { re: /ano\s*novo|r[eé]veillon|virada|fi(m|nal) (de|do) ano/i, nome: "Ano-Novo", fim: "12-31" },
  { re: /black/i, nome: "Black Friday", fim: "11-30" },
];
/** "Kit Natal" sem data: até quando faz sentido ({ nome, data }); null se o nome não cita uma data ou se ela já passou. */
export function dataDaOcasiao(nome, hojeISO) {
  const o = OCASIOES.find((x) => x.re.test(String(nome || "")));
  if (!o) return null;
  const data = `${String(hojeISO).slice(0, 4)}-${o.fim}`;
  return data >= hojeISO ? { nome: o.nome, data } : null;
}

const familia = (nome) => {
  const f = familiaDe(nome);
  if (f) return f.replace(/^Massa de /, "").replace(/^Nhoque .*/, "Nhoque").toLowerCase();
  return /^molho\b/i.test(nome) ? "molho" : "";
};
const DE_FAMILIA = { lasanha: "massa de lasanha", pastel: "massa de pastel" };
/** "Leve 4 pacotes de nhoque" (uma família), "Leve 4 pacotes de massa" (várias) ou "Leve 4 molhos". Vazio com produto que não conhece. */
function nomeDoLeve(regra) {
  const fams = [...new Set((regra.itens || []).flatMap(nomesDoItem).map(familia))];
  if (!fams.length || fams.includes("")) return "";
  if (fams.length === 1) return fams[0] === "molho" ? `Leve ${regra.min_qtd} molhos` : `Leve ${regra.min_qtd} pacotes de ${DE_FAMILIA[fams[0]] || fams[0]}`;
  return fams.includes("molho") ? "" : `Leve ${regra.min_qtd} pacotes de massa`;
}
/** Nome pronto pelo que ela já preencheu: "Kit canelone e molho", "Leve 4 pacotes de nhoque", "Molho de presente". Vazio quando não dá para dizer em até 40 letras. */
export function nomeSugerido(regra) {
  if (regra?.tipo === "percentual") return regra.itens?.length ? nomeDoLeve(regra) : "";
  if (regra?.tipo === "brinde") {
    const b = nomeDoBrinde(regra);
    if (!b || !regra.itens?.length) return "";
    const f = DE_FAMILIA[familia(b)] || familia(b);
    return f ? `${f[0].toUpperCase()}${f.slice(1)} de presente` : `Compre ${regra.min_qtd} e ganhe 1 brinde`;
  }
  if (regra?.tipo !== "kit") return "";
  const partes = [];
  for (const it of regra.itens || []) {
    const doItem = [...new Set(nomesDoItem(it).map(familia))];
    const f = doItem.length === 1 ? doItem[0] : ehEscolha(it) ? "massa à escolha" : "";
    if (!f) return "";
    if (!partes.includes(f)) partes.push(f);
  }
  if (!partes.length || partes.length > 3) return "";
  const nome = `Kit ${partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0]}`;
  return nome.length <= 40 ? nome : "";
}

// A mensagem do erro (a mesma do banco) diz o campo; a tela rola até ele e marca. Ordem importa: "brinde" antes de "produto".
const CAMPO_DO_ERRO = [
  [/^o nome da promo|mesmo nome/i, "nome"],
  [/brinde/i, "brinde"],
  [/preço do kit|^o desconto passou/i, "preco"],
  [/validade/i, "ate"],
  [/^quantas/i, "min"],
  [/^desconto:/i, "pct"],
  [/cliente lê/i, "cliente"],
  [/detalhes/i, "robo"],
  [/produto|itens|item|opções/i, "itens"],
];
/** "nome" | "itens" | "brinde" | "preco" | "min" | "pct" | "ate" | "cliente" | "robo" | null (nenhum campo resolve). */
export function campoDoErro(msg) {
  return CAMPO_DO_ERRO.find(([re]) => re.test(String(msg || "")))?.[1] || null;
}

/** O que falta para a promoção aparecer no cardápio: nomes em falta (zerados) que tiram a promoção da vista do cliente. */
export function emFaltaNaPromocao(regra, produtos) {
  const zerado = (n) => !!(produtos || []).find((p) => p.produto === n)?.zerado;
  const itens = regra?.itens || [];
  const parados = itens.filter((i) => nomesDoItem(i).length && nomesDoItem(i).every(zerado));
  const nome = (i) => (ehEscolha(i) ? String(i.rotulo || "").trim() : nomeCurtoProduto(i.product_name));
  if (regra?.tipo === "kit") return parados.map(nome);
  if (regra?.tipo === "brinde" && zerado(nomeDoBrinde(regra))) return [nomeCurtoProduto(nomeDoBrinde(regra))];
  return itens.length && parados.length === itens.length ? parados.map(nome) : [];
}
