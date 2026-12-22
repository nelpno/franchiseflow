// Desenho do cardápio A4 (12/11/2026) no padrão do site novo: Roboto, vinho #9A1915 chapado, papel #FFF7EC, foto de prato.
// Gabarito: cs-celso/unidades/uberaba/2026-11-12-cardapio (o feito à mão para Uberaba). Coordenadas em mm; o canvas
// escala para a saída (150 dpi = imagem do robô/WhatsApp, 300 dpi = PDF para gráfica). Recursos em public/cardapio-arte/
// (mesma origem: imagem de outro domínio "suja" o canvas e o toBlob falha).
import { RECHEADAS, DESTAQUES } from "./cardapioArte.js";

const W = 210, H = 297, X0 = 14, X1 = 196;
const FONTE = "RobotoCardapio";
const COR = {
  vinho: "#9A1915", ouro: "#FBB900", papel: "#FFF7EC", noite: "#2B1A17", texto: "#4A3A35",
  creme: "#FEE9CA", linha: "#EAD9C8", ponto: "#CDB8A4", branco: "#FFFFFF",
};
const RODAPE_Y = 276;

let recursosPromessa = null;
let fontesProntas = false;

function carregarImagem(src) {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error(`Não carregou ${src}`));
    i.src = src;
  });
}

export function carregarRecursos() {
  if (!recursosPromessa) recursosPromessa = carregar().catch((e) => { recursosPromessa = null; throw e; });
  return recursosPromessa;
}

async function carregar() {
  const base = `${import.meta.env?.BASE_URL || "/"}cardapio-arte/`;
  if (!fontesProntas) {
    const fontes = await Promise.all([["400", "Roboto-400.ttf"], ["700", "Roboto-700.ttf"], ["900", "Roboto-900.ttf"]]
      .map(([peso, arq]) => new FontFace(FONTE, `url(${base}${arq})`, { weight: peso }).load()));
    fontes.forEach((ff) => document.fonts.add(ff));
    fontesProntas = true;
  }
  const pacotes = Object.values(DESTAQUES).map((d) => d.foto);
  const [logo, ...resto] = await Promise.all([
    carregarImagem(`${base}logo.png`),
    ...pacotes.map((f) => carregarImagem(`${base}${f}`)),
    ...RECHEADAS.map((f) => carregarImagem(`${base}${f.foto}`)),
  ]);
  const fotos = {};
  [...pacotes, ...RECHEADAS.map((f) => f.foto)].forEach((f, i) => { fotos[f] = resto[i]; });
  return { logo, fotos };
}

const fonte = (ctx, tam, peso = 400) => { ctx.font = `${peso} ${tam}px ${FONTE}`; };

// Texto espaçado em caixa alta (o "olho" do site). Devolve a largura.
function olho(ctx, txt, x, y, tam, cor, maxW) {
  const t = String(txt).toUpperCase();
  let esp = tam * 0.16;
  fonte(ctx, tam, 700);
  const larg = () => [...t].reduce((s, ch) => s + ctx.measureText(ch).width + esp, -esp);
  if (maxW && larg() > maxW) { esp = Math.max(0, esp * 0.4); if (larg() > maxW) { tam *= maxW / larg(); fonte(ctx, tam, 700); } }
  ctx.fillStyle = cor;
  ctx.textBaseline = "top";
  let cx = x;
  for (const ch of t) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + esp; }
  return cx - x;
}

function quebrar(ctx, txt, maxW) {
  const palavras = String(txt || "").split(/ +/).filter(Boolean); // só espaço comum: "500 g" com espaço fixo não quebra
  const linhas = [];
  let atual = "";
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width <= maxW || !atual) atual = teste;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [""];
}

function retanguloArredondado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fotoCobrindo(ctx, img, x, y, w, h, r) {
  ctx.save();
  retanguloArredondado(ctx, x, y, w, h, r);
  ctx.clip();
  const escala = Math.max(w / img.width, h / img.height);
  const iw = img.width * escala, ih = img.height * escala;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  ctx.restore();
}

// Linha "sabores ........ R$ 39,80". Mede (desenhar=false) ou desenha. Devolve a altura usada.
function linhaPreco(ctx, { x, y, w, rotulo, preco, tam, lh, desenhar = true, corRotulo = COR.texto }) {
  const precoTxt = `R$ ${preco}`;
  fonte(ctx, tam * 1.1, 900);
  const pw = ctx.measureText(precoTxt).width;
  fonte(ctx, tam, 400);
  const linhas = quebrar(ctx, rotulo, w - pw - 6);
  if (desenhar) {
    ctx.textBaseline = "alphabetic";
    linhas.forEach((l, i) => { ctx.fillStyle = corRotulo; ctx.fillText(l, x, y + tam * 0.95 + i * lh); });
    const ultima = linhas[linhas.length - 1];
    const by = y + tam * 0.95 + (linhas.length - 1) * lh;
    const ini = x + ctx.measureText(ultima).width + 1.6;
    const fim = x + w - pw - 1.6;
    ctx.fillStyle = COR.ponto;
    for (let px = ini; px < fim; px += 0.9) ctx.fillRect(px, by - 0.5, 0.3, 0.3);
    fonte(ctx, tam * 1.1, 900);
    ctx.fillStyle = COR.noite;
    ctx.fillText(precoTxt, x + w - pw, by);
  }
  return linhas.length * lh;
}

// Selo da gramagem ao lado do nome (6,2 mm, Roboto 900). Variante B (pílula vinho chapado, texto creme) é a padrão;
// A (só rótulo espaçado em caixa alta com fio) e C (pílula só com contorno) ficam para comparar (dados.varianteSelo).
const VARIANTE_SELO = "B";
function seloPeso(ctx, txt, x, yTopoNome, variante = VARIANTE_SELO) {
  // cap do nome medido na própria fonte: tudo se alinha pela base e pelo centro das maiúsculas do nome
  fonte(ctx, 6.2, 900); ctx.textBaseline = "top";
  const m = ctx.measureText("H"); // com baseline "top": ascent é negativo (topo da maiúscula abaixo do topo da caixa)
  const base = yTopoNome + m.actualBoundingBoxDescent; // linha de base do nome
  const altCap = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const meio = base - altCap / 2;
  ctx.textBaseline = "alphabetic";
  if (variante === "A") {
    // rótulo espaçado como "MASSAS RECHEADAS", dourado escurecido para ler no creme, fio fino separando do nome
    const cor = "#9A6B00", tam = 4.1, esp = tam * 0.16, t = txt.toUpperCase();
    ctx.fillStyle = COR.ponto; ctx.fillRect(x, base - altCap, 0.35, altCap);
    fonte(ctx, tam, 700); ctx.fillStyle = cor;
    let cx = x + 3.2;
    for (const ch of t) { ctx.fillText(ch, cx, base); cx += ctx.measureText(ch).width + esp; }
  } else {
    const h = altCap * 1.32, tam = h * 0.6, padX = h * 0.5;
    fonte(ctx, tam, 900);
    const w = ctx.measureText(txt).width + padX * 2;
    const y = meio - h / 2;
    if (variante === "C") {
      const lw = 0.36;
      ctx.lineWidth = lw; ctx.strokeStyle = COR.vinho;
      retanguloArredondado(ctx, x + lw / 2, y + lw / 2, w - lw, h - lw, (h - lw) / 2); ctx.stroke();
      ctx.fillStyle = COR.vinho;
    } else {
      ctx.fillStyle = COR.vinho; retanguloArredondado(ctx, x, y, w, h, h / 2); ctx.fill();
      ctx.fillStyle = COR.creme;
    }
    const d = ctx.measureText("0"); // centra pelos algarismos (o "g" desce, não conta)
    ctx.fillText(txt, x + padX, meio + (d.actualBoundingBoxAscent - d.actualBoundingBoxDescent) / 2);
  }
  ctx.textBaseline = "top";
}

// ---------- layout ----------

function alturaGrupo(ctx, g, colW, k) {
  const tam = 3.6 * k, lh = 4.8 * k;
  let h = 5.4 * k;
  for (const l of g.linhas) h += linhaPreco(ctx, { x: 0, y: 0, w: colW, rotulo: l.rotulo, preco: l.preco, tam, lh, desenhar: false });
  return h + 3.2 * k;
}

// Cartão de destaque (pão de queijo, molho Mariolla): foto do pacote à esquerda, título, frase e preços à direita.
const FOTO_DESTAQUE = 22, PAD = 2.6;
function cartaoDestaque(ctx, d, { x, y, w, k, desenhar, rec, alturaFixa }) {
  const tx = x + PAD + FOTO_DESTAQUE + 3, tw = x + w - PAD - tx;
  let ty = y + PAD;
  fonte(ctx, 4.2 * k, 900);
  const titulo = quebrar(ctx, d.titulo.toUpperCase(), tw);
  fonte(ctx, 3.3 * k, 400);
  const frase = d.texto ? quebrar(ctx, d.texto, tw) : [];
  const altTexto = titulo.length * 4.6 * k + (frase.length ? 1 + frase.length * 3.6 * k : 0) + 1.6;
  const altLinhas = d.linhas.reduce((s, l) => s + linhaPreco(ctx, { x: 0, y: 0, w: tw, rotulo: l.rotulo, preco: l.preco, tam: 3.6 * k, lh: 4.8 * k, desenhar: false }), 0);
  const h = alturaFixa || PAD * 2 + Math.max(FOTO_DESTAQUE, altTexto + altLinhas);
  if (!desenhar) return h;
  ctx.save();
  ctx.shadowColor = "rgba(43,26,23,.18)"; ctx.shadowBlur = 1.4; ctx.shadowOffsetY = 0.3;
  ctx.fillStyle = COR.branco; retanguloArredondado(ctx, x, y, w, h, 2.4); ctx.fill();
  ctx.restore();
  const img = rec.fotos[d.foto];
  if (img) {
    const esc = Math.min(FOTO_DESTAQUE / img.width, FOTO_DESTAQUE / img.height);
    const iw = img.width * esc, ih = img.height * esc;
    ctx.drawImage(img, x + PAD + (FOTO_DESTAQUE - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  ctx.textBaseline = "top";
  fonte(ctx, 4.2 * k, 900); ctx.fillStyle = COR.vinho;
  titulo.forEach((l) => { ctx.fillText(l, tx, ty); ty += 4.6 * k; });
  if (frase.length) {
    ty += 1;
    fonte(ctx, 3.3 * k, 400); ctx.fillStyle = COR.texto;
    frase.forEach((l) => { ctx.fillText(l, tx, ty); ty += 3.6 * k; });
  }
  ty += 1.6;
  for (const l of d.linhas) ty += linhaPreco(ctx, { x: tx, y: ty, w: tw, rotulo: l.rotulo, preco: l.preco, tam: 3.6 * k, lh: 4.8 * k });
  return h;
}

const fotoDe = (base) => { const h = Math.max(18, base - 4); return { h, w: Math.min(46, h * 1.77) }; };

// Unidade com muito produto próprio (Uberaba 22/12/2026: 15 doces e geleias cortados atrás do rodapé): "Outros produtos"
// sai das 3 colunas de cima e ganha uma seção só dele, na largura toda, em ordem alfabética descendo cada coluna.
function partirOutros(ctx, linhas, colW, k, ncol) {
  const alts = linhas.map((l) => linhaPreco(ctx, { x: 0, y: 0, w: colW, rotulo: l.rotulo, preco: l.preco, tam: 3.6 * k, lh: 4.8 * k, desenhar: false }));
  const divide = (teto) => {
    const cols = [{ h: 0, linhas: [] }];
    linhas.forEach((l, i) => {
      if (cols[cols.length - 1].h + alts[i] > teto + 0.01) cols.push({ h: 0, linhas: [] });
      const c = cols[cols.length - 1];
      c.linhas.push(l); c.h += alts[i];
    });
    return cols;
  };
  // menor altura em que tudo cabe nas ncol colunas
  let teto = Math.max(...alts, alts.reduce((a, b) => a + b, 0) / ncol);
  let cols = divide(teto);
  while (cols.length > ncol) { teto += 0.5; cols = divide(teto); }
  return cols;
}

function planejar(ctx, cardapio, base, k, separarOutros = false) {
  const linhasX = X0 + fotoDe(base).w + 6, linhasW = X1 - linhasX;
  const tam = 4.0, lh = 5.2;
  let y = cardapio.principais.length ? 59.5 : 53;
  const linhas = cardapio.principais.map((p) => {
    const alt = p.linhas.reduce((s, l) => s + linhaPreco(ctx, { x: 0, y: 0, w: linhasW, rotulo: l.rotulo, preco: l.preco, tam, lh, desenhar: false }), 0);
    const altura = Math.max(base, 10.6 + alt + 3);
    const item = { ...p, y, altura };
    y += altura;
    return item;
  });
  const colGap = 6, ncol = 3;
  const colW = (X1 - X0 - colGap * (ncol - 1)) / ncol;
  // destaques: até 2 cartões lado a lado, mesma altura
  const destaques = cardapio.destaques || [];
  const cardW = (X1 - X0 - colGap) / 2;
  const destY = linhas.length ? y + 3 : 53;
  const destH = destaques.length ? Math.max(...destaques.map((d) => cartaoDestaque(ctx, d, { x: 0, y: 0, w: cardW, k, desenhar: false }))) : 0;
  if (destaques.length) y = destY + 6 + destH;
  const outros = separarOutros ? cardapio.grupos.find((g) => g.chave === "outros") : null;
  const grupos = outros ? cardapio.grupos.filter((g) => g !== outros) : cardapio.grupos;
  const secY = grupos.length ? (linhas.length || destaques.length ? y + 3 : 53) : y;
  const cols = Array.from({ length: ncol }, () => ({ h: 0, grupos: [] }));
  for (const g of grupos) {
    const h = alturaGrupo(ctx, g, colW, k);
    const alvo = cols.reduce((m, c) => (c.h < m.h ? c : m), cols[0]);
    alvo.grupos.push({ ...g, y: alvo.h, h });
    alvo.h += h;
  }
  const secH = grupos.length ? 6 + Math.max(...cols.map((c) => c.h)) : 0;
  let fim = Math.max(y, secY + secH);
  const outrosY = fim > 53 ? fim + 1.6 : 53;
  const colsOutros = outros ? partirOutros(ctx, outros.linhas, colW, k, ncol) : [];
  if (outros) fim = outrosY + 6 + Math.max(...colsOutros.map((c) => c.h));
  return { linhas, linhasX, destaques, destY, destH, cardW, grupos, secY, cols, outros, outrosY, colsOutros, colW, colGap, k, base, fim };
}

// Escolhe o tamanho que cabe no A4: a foto encolhe primeiro, depois a letra de baixo, depois "Outros produtos" ganha
// seção própria. Ainda assim não coube: a folha cresce (altura maior que o A4), nunca corta produto.
function escolherPlano(ctx, cardapio) {
  const tamanhos = [];
  for (const base of [30, 28, 26, 24, 22]) tamanhos.push([base, 1]);
  for (const k of [0.95, 0.9, 0.85, 0.78, 0.72]) tamanhos.push([22, k]);
  const temOutros = cardapio.grupos.some((g) => g.chave === "outros");
  for (const separar of temOutros ? [false, true] : [false]) {
    for (const [base, k] of tamanhos) {
      const plano = planejar(ctx, cardapio, base, k, separar);
      if (plano.fim <= RODAPE_Y - 2) return { ...plano, extra: 0 };
    }
  }
  const plano = planejar(ctx, cardapio, 22, 0.9, temOutros);
  return { ...plano, extra: Math.max(0, plano.fim - (RODAPE_Y - 2)) };
}

export function desenharCardapio(canvas, dados, rec, pxPorMm) {
  const ctx = canvas.getContext("2d");
  const plano = escolherPlano(ctx, dados.cardapio); // mede em mm; mudar o tamanho do canvas depois zera a fonte e a escala
  const altura = H + plano.extra;
  canvas.width = Math.round(W * pxPorMm);
  canvas.height = Math.round(altura * pxPorMm);
  ctx.setTransform(pxPorMm, 0, 0, pxPorMm, 0, 0);
  ctx.imageSmoothingQuality = "high";

  // fundo + topo vinho
  ctx.fillStyle = COR.papel; ctx.fillRect(0, 0, W, altura);
  ctx.fillStyle = COR.vinho; ctx.fillRect(0, 0, W, 46);
  const lw = 40, lh = lw * (rec.logo.height / rec.logo.width);
  ctx.drawImage(rec.logo, X0, 6 + (34 - lh) / 2, lw, lh);
  olho(ctx, `Cardápio · ${dados.unidade}`, 70, 8.5, 3.3, COR.ouro, 126);
  fonte(ctx, 9.4, 900);
  ctx.fillStyle = COR.branco; ctx.textBaseline = "top";
  ctx.fillText("MASSA ARTESANAL", 70, 14);
  ctx.fillText("CONGELADA", 70, 23.4);
  fonte(ctx, 3.6, 400);
  ctx.fillStyle = COR.creme;
  quebrar(ctx, "Feita na nossa fábrica em Araraquara desde 1994. Embalada e congelada para você servir quando quiser.", 126)
    .forEach((l, i) => ctx.fillText(l, 70, 34.6 + i * 4.6));

  // massas recheadas
  if (plano.linhas.length) {
    olho(ctx, "Massas recheadas · servem de 2 a 3 pessoas", X0, 53, 3.3, COR.vinho, X1 - X0);
    plano.linhas.forEach((p, i) => {
      const { h: fh, w: fw } = fotoDe(plano.base);
      const tx = plano.linhasX;
      const foto = rec.fotos[p.foto];
      if (foto) fotoCobrindo(ctx, foto, X0, p.y, fw, fh, 2.4);
      fonte(ctx, 6.2, 900); ctx.fillStyle = COR.vinho; ctx.textBaseline = "top";
      ctx.fillText(p.nome.toUpperCase(), tx, p.y + 1.2);
      // gramagem em destaque ao lado do nome (pedido de Cotia, 07/12/2026): selo ouro com o peso do dado do produto;
      // linha com mais de um peso mostra todos ("500 g · 1 kg")
      if (p.pesos?.length) seloPeso(ctx, p.pesos.join(" · "), tx + ctx.measureText(p.nome.toUpperCase()).width + 3.4, p.y + 1.2, dados.varianteSelo);
      let ly = p.y + 9.4;
      for (const l of p.linhas) ly += linhaPreco(ctx, { x: tx, y: ly, w: X1 - tx, rotulo: l.rotulo, preco: l.preco, tam: 4.0, lh: 5.2 });
      if (i < plano.linhas.length - 1) { ctx.fillStyle = COR.linha; ctx.fillRect(tx, p.y + p.altura - 1.8, X1 - tx, 0.3); }
    });
  }

  // para acompanhar (destaques da fábrica)
  if (plano.destaques.length) {
    if (plano.linhas.length) { ctx.fillStyle = COR.linha; ctx.fillRect(0, plano.destY - 1.6, W, 0.4); }
    olho(ctx, "Para acompanhar", X0, plano.destY + 1, 3.0, COR.vinho);
    plano.destaques.forEach((d, i) => cartaoDestaque(ctx, d, {
      x: X0 + i * (plano.cardW + plano.colGap), y: plano.destY + 6, w: plano.cardW, k: plano.k, desenhar: true, rec, alturaFixa: plano.destH,
    }));
  }

  // também temos (colunas)
  if (plano.grupos.length) {
    if (plano.linhas.length || plano.destaques.length) { ctx.fillStyle = COR.linha; ctx.fillRect(0, plano.secY - 1.6, W, 0.4); }
    olho(ctx, "Também temos", X0, plano.secY + 1, 3.0, COR.vinho);
    const k = plano.k;
    plano.cols.forEach((c, ci) => {
      const cx = X0 + ci * (plano.colW + plano.colGap);
      for (const g of c.grupos) {
        let y = plano.secY + 6 + g.y;
        fonte(ctx, 3.7 * k, 700); ctx.fillStyle = COR.noite; ctx.textBaseline = "top";
        ctx.fillText(g.titulo, cx, y);
        y += 4.6 * k;
        for (const l of g.linhas) {
          y += linhaPreco(ctx, { x: cx, y, w: plano.colW, rotulo: l.rotulo, preco: l.preco, tam: 3.6 * k, lh: 4.8 * k });
        }
      }
    });
  }

  // outros produtos da unidade, na largura toda (só quando não couberam nas colunas de cima)
  if (plano.outros) {
    ctx.fillStyle = COR.linha; ctx.fillRect(0, plano.outrosY - 1.6, W, 0.4);
    olho(ctx, plano.outros.titulo, X0, plano.outrosY + 1, 3.0, COR.vinho);
    plano.colsOutros.forEach((c, ci) => {
      let y = plano.outrosY + 6;
      for (const l of c.linhas) {
        y += linhaPreco(ctx, { x: X0 + ci * (plano.colW + plano.colGap), y, w: plano.colW, rotulo: l.rotulo, preco: l.preco, tam: 3.6 * plano.k, lh: 4.8 * plano.k });
      }
    });
  }

  // rodapé vinho (desce junto quando a folha cresce)
  const by0 = plano.extra;
  ctx.fillStyle = COR.vinho; ctx.fillRect(0, RODAPE_Y + by0, W, H - RODAPE_Y);
  const temQr = Boolean(rec.qr);
  const meioX = 86, meioW = (temQr ? 172 : X1) - meioX;
  if (dados.whatsapp) {
    olho(ctx, "Peça pelo WhatsApp", X0, 279.6 + by0, 2.8, COR.ouro);
    fonte(ctx, 7.4, 900); ctx.fillStyle = COR.branco; ctx.textBaseline = "top";
    ctx.fillText(dados.whatsapp, X0, 283.6 + by0);
  } else if (dados.link) {
    olho(ctx, "Peça pelo cardápio online", X0, 279.6 + by0, 2.8, COR.ouro, meioX - X0 - 4);
  }
  const meio = [];
  if (dados.link) meio.push([dados.whatsapp ? "Ou monte o pedido no cardápio online" : "Monte o pedido em", 400], [dados.link, 700]);
  if (dados.atendimento) meio.push([dados.atendimento, 400]);
  ctx.textBaseline = "top";
  meio.forEach(([txt, peso], i) => {
    let tam = 3.0;
    fonte(ctx, tam, peso);
    const larg = ctx.measureText(txt).width;
    if (larg > meioW) { tam *= meioW / larg; fonte(ctx, tam, peso); }
    ctx.fillStyle = peso === 700 ? COR.branco : COR.creme;
    ctx.fillText(txt, meioX, 280.2 + by0 + i * 4.3 + (meio.length < 3 ? 2.1 : 0));
  });
  if (temQr) {
    // QR desenhado módulo a módulo, com as bordas no pixel inteiro (14/11/2026: o antigo era um canvas de 400 px
    // reduzido a ~90 px, módulos de 2 e 3 px e borda branca de ~2 módulos: impresso em jato de tinta não lia).
    const caixa = 19, bx = X1 - caixa + 0.4, by = 277 + by0;
    ctx.fillStyle = COR.branco; retanguloArredondado(ctx, bx, by, caixa, caixa, 1.2); ctx.fill();
    const { n, escuro } = rec.qr, margem = 2;
    const passo = (caixa * pxPorMm) / (n + 2 * margem);
    const x0 = bx * pxPorMm + margem * passo, y0 = by * pxPorMm + margem * passo;
    const borda = (o, i) => Math.round(o + i * passo);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!escuro(r, c)) continue;
      const x = borda(x0, c), y = borda(y0, r);
      ctx.fillRect(x, y, borda(x0, c + 1) - x, borda(y0, r + 1) - y);
    }
    ctx.restore();
  }
  return plano;
}

/** Matriz do QR. Correção "L": menos módulos = módulo maior na folha, que é o que conta em impressão borrada. */
async function qrMatriz(url) {
  const QRCode = (await import("qrcode")).default;
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "L" });
  return { n: modules.size, escuro: (r, c) => Boolean(modules.get(r, c)) };
}

/** Canvas pronto; `alturaMm` passa de 297 quando a lista é grande demais para o A4. pxPorMm: 1240/210 ≈ 5,9 (imagem 1240 x 1754) · 300/25,4 (PDF). */
export async function gerarCardapioCanvas(dados, { pxPorMm = 1240 / 210 } = {}) {
  const rec = await carregarRecursos();
  const qr = dados.qrUrl ? await qrMatriz(dados.qrUrl) : null;
  const canvas = document.createElement("canvas");
  const plano = desenharCardapio(canvas, dados, { ...rec, qr }, pxPorMm);
  return { canvas, alturaMm: H + plano.extra };
}

export const canvasParaJpeg = (canvas, qualidade = 0.9) =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao gerar a imagem"))), "image/jpeg", qualidade));

export async function baixarCardapioPdf(dados, nomeArquivo) {
  const { canvas, alturaMm } = await gerarCardapioCanvas(dados, { pxPorMm: 300 / 25.4 });
  const mod = await import("jspdf");
  const JsPDF = mod.jsPDF || mod.default;
  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: alturaMm > H ? [W, alturaMm] : "a4" });
  doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, W, alturaMm);
  doc.save(nomeArquivo);
}
