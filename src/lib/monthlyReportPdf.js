import { format } from "date-fns";
import { linhasDeOndeVeio, nomeDoMes, rotuloMesLongo } from "./monthlyReport.js";
import { textoPdf } from "./exportSheet.js";

// PDF do relatório do mês (o arquivo mais baixado do app: 74 vezes em 60 dias até 16/12/2026).
// Mesmo vocabulário da tela Resultado: Entrou − Saiu = Sobrou. Refeito em 16/12/2026 com o que a
// franqueada pergunta e a tela já mostrava: quanto ainda falta receber, frete e descontos, como
// pagaram e robô × lançada à mão; gastos nos mesmos grupos da tela (pedido à fábrica numa linha).
// Fonte padrão do jsPDF (helvetica) só desenha o Windows-1252: nome de produto e de unidade passam
// pelo textoPdf (emoji quebrava a célula).
const MARCA = [185, 28, 28];
const OURO = [212, 175, 55];
const TINTA = [40, 40, 40];
const APAGADO = [110, 110, 110];
const VERDE = [21, 128, 61];
const LARANJA = [146, 64, 14];

/** "R$ 1.234,50"; negativo "-R$ 1.337,78" (era "R$ -1.337,78"). */
export function brl(v) {
  const n = Number(v) || 0;
  const s = "R$ " + Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n <= -0.005 ? `-${s}` : s;
}
const inteiro = (v) => (Number(v) || 0).toLocaleString("pt-BR");
const negrito = (content, extra = {}) => ({ content, styles: { fontStyle: "bold", ...extra } });
const plural = (n, um, varios) => `${inteiro(n)} ${n === 1 ? um : varios}`;

async function carregarLibs() {
  const [jspdfModule, autoTableModule] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { jsPDF: jspdfModule.jsPDF || jspdfModule.default, autoTable: autoTableModule.default };
}

// avisoFabrica (S17.2): { aCaminho: {n, valor}, semGasto: {n, valor} } de avaliarComprasFabrica,
// { naoConferido: true } quando a leitura dos pedidos falhou, ou null/undefined = nada a avisar.
export async function gerarRelatorioMensalPdf({ relatorio, anuncio, avisoFabrica, textoNovo = true, nomeUnidade, mesSelecionado, hoje = new Date() }) {
  // textoNovo (S17.2, chave ui_v2, ligada na rede inteira): "Sobrou", a palavra da tela; sem ela, "Lucro em caixa".
  const SOBROU = textoNovo ? "Sobrou" : "Lucro em caixa";
  const { jsPDF, autoTable } = await carregarLibs();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const larg = doc.internal.pageSize.getWidth();
  const alt = doc.internal.pageSize.getHeight();
  const m = 14;
  const util = larg - 2 * m;
  const { meses, emAndamento, diaCorte } = relatorio;
  const atual = meses[meses.length - 1];
  const nomeMes = nomeDoMes(mesSelecionado);
  const unidade = textoPdf(nomeUnidade) || "Maxi Massas";
  const cab = ["", ...meses.map((x) => x.rotulo)];
  // Mês sem nada lançado: traço em todas as células (era "R$ 0,00", que lia como mês ruim).
  const cel = (x, fn) => (x.temDado ? fn(x) : "-");

  // Cabeçalho
  doc.setFillColor(...MARCA);
  doc.rect(0, 0, larg, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("Relatório do mês", m, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(`${unidade}  ·  ${rotuloMesLongo(mesSelecionado)}`, m, 19.5);
  doc.setFontSize(8);
  doc.text(`Gerado em ${format(hoje, "dd/MM/yyyy")}`, larg - m, 19.5, { align: "right" });
  doc.setFillColor(...OURO);
  doc.rect(0, 26, larg, 1.2, "F");

  let y = 33;
  const cabe = (h) => {
    if (y + h > alt - 8) {
      doc.addPage();
      y = 18;
    }
  };
  const paragrafo = (texto, { cor = APAGADO, estilo = "normal", tamanho = 8, passo = 3.8 } = {}) => {
    doc.setTextColor(...cor);
    doc.setFont("helvetica", estilo);
    doc.setFontSize(tamanho);
    const partes = doc.splitTextToSize(texto, util);
    cabe(partes.length * passo);
    doc.text(partes, m, y);
    y += partes.length * passo;
  };

  if (emAndamento) {
    // Venda com data futura no mês já conta (contrato do Sobrou): não dizer "até hoje".
    paragrafo(`Mês em andamento (gerado no dia ${diaCorte}): os totais somam tudo o que já foi lançado no mês.`, { estilo: "italic", tamanho: 8.5, passo: 4 });
    y += 1;
  }

  if (avisoFabrica) {
    const { aCaminho, semGasto, naoConferido } = avisoFabrica;
    const frases = [];
    if (naoConferido) {
      frases.push("Não foi possível conferir os pedidos à fábrica agora: o número pode ainda não ter a compra que está a caminho. Baixe de novo mais tarde.");
    }
    if (aCaminho?.n > 0) {
      frases.push(`Compra da fábrica ainda não lançada: ${aCaminho.n === 1 ? "1 pedido" : `${aCaminho.n} pedidos`} (${brl(aCaminho.valor)}) ainda não ${aCaminho.n === 1 ? "chegou" : "chegaram"}. Entra como gasto na entrega, e o ${textoNovo ? "Sobrou" : "lucro"} vai baixar.`);
    }
    if (semGasto?.n > 0) {
      frases.push(`${semGasto.n === 1 ? "1 pedido entregue" : `${semGasto.n} pedidos entregues`} neste mês sem o gasto lançado (${brl(semGasto.valor)}).`);
    }
    for (const f of frases) paragrafo(f, { cor: LARANJA, estilo: "bold", tamanho: 8.8, passo: 4.2 });
    if (frases.length) y += 2;
  }

  const secao = (titulo) => {
    cabe(16);
    doc.setTextColor(...MARCA);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.text(titulo, m, y);
    y += 2.5;
  };
  const ESTILO = { fontSize: 8.4, cellPadding: 1.3, textColor: TINTA, lineColor: [225, 225, 225], lineWidth: 0.2 };
  // Desenha a tabela e devolve onde ela terminou (sem mexer no y: as do lado a lado começam juntas).
  const desenhar = (opts) => {
    let fim = opts.startY ?? y;
    autoTable(doc, {
      startY: y,
      margin: { left: m, right: m },
      theme: "grid",
      styles: ESTILO,
      headStyles: { fillColor: MARCA, textColor: [255, 255, 255], fontStyle: "bold", halign: "center" },
      didDrawPage: (d) => { fim = d.cursor.y; },
      ...opts,
    });
    return fim;
  };
  const tabela = (opts) => {
    y = desenhar(opts) + 5.5;
  };

  // 1. A conta do mês, como no topo da tela: Entrou, Saiu, Sobrou (ou Faltou).
  if (atual.temDado) {
    const gap = 4;
    const w = (util - 2 * gap) / 3;
    const h = 13.5;
    const positivo = atual.lucroCaixa >= 0;
    const caixas = [
      { rotulo: "ENTROU", valor: brl(atual.faturamento), fundo: [240, 248, 243], cor: VERDE },
      { rotulo: "SAIU", valor: brl(atual.saiu), fundo: [252, 243, 243], cor: MARCA },
      positivo
        ? { rotulo: `= ${SOBROU.toUpperCase()}`, valor: brl(atual.lucroCaixa), fundo: [222, 247, 230], cor: VERDE }
        : { rotulo: "= FALTOU", valor: brl(Math.abs(atual.lucroCaixa)), fundo: [254, 228, 228], cor: MARCA },
    ];
    caixas.forEach((c, i) => {
      const x = m + i * (w + gap);
      doc.setFillColor(...c.fundo);
      doc.roundedRect(x, y, w, h, 2, 2, "F");
      doc.setTextColor(...c.cor);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      doc.text(c.rotulo, x + 3.5, y + 4.8);
      doc.setFontSize(13);
      doc.setTextColor(...(i === 2 ? c.cor : TINTA));
      doc.text(c.valor, x + 3.5, y + 11);
    });
    y += h + 6.5;
  } else {
    paragrafo(`Nada lançado em ${nomeMes}${emAndamento ? " ainda" : ""}: sem venda e sem gasto no painel.`, { cor: TINTA, tamanho: 9.5, passo: 4.5 });
    y += 4;
  }

  // 2. O mês selecionado por dentro: de onde veio o dinheiro (com o que falta receber), como
  //    pagaram e quem lançou a venda. Duas colunas, como os blocos da tela.
  if (atual.vendas > 0) {
    secao(`Em ${nomeMes}`);
    const inicio = y;
    const gap = 6;
    const wEsq = 96;
    const wDir = util - wEsq - gap;
    const lado = (titulo, linhas, x, largura, extra = {}) =>
      desenhar({
        startY: extra.startY ?? inicio,
        head: [[{ content: titulo, colSpan: 2, styles: { halign: "left" } }]],
        body: linhas,
        margin: { left: x, right: larg - x - largura },
        tableWidth: largura,
        columnStyles: { 1: { halign: "right", cellWidth: 30 } },
      });

    const ROTULO = { frete: (l) => `Frete cobrado (${plural(l.n, "entrega", "entregas")})`, descontos: () => "Descontos que você deu" };
    const veio = linhasDeOndeVeio(atual).map((l) => [
      l.chave === "vendas" ? plural(l.n, "venda", "vendas") : (ROTULO[l.chave]?.(l) ?? l.rotulo),
      brl(l.valor),
    ]);
    veio.push([negrito("Entrou"), negrito(brl(atual.faturamento))]);
    const ar = atual.aReceber || { n: 0, valor: 0 };
    if (ar.n > 0) {
      veio.push(["Já recebido", brl(atual.faturamento - ar.valor)]);
      veio.push([
        negrito(`Ainda a receber (${plural(ar.n, "venda", "vendas")})`, { textColor: LARANJA }),
        negrito(brl(ar.valor), { textColor: LARANJA }),
      ]);
    } else {
      veio.push(["Ainda a receber", "nada"]);
    }
    const fimEsq = lado("De onde veio o dinheiro", veio, m, wEsq);

    const xDir = m + wEsq + gap;
    let fimDir = inicio;
    if (atual.porPagamento.length) {
      fimDir = lado(
        "Como pagaram",
        atual.porPagamento.map((p) => [`${textoPdf(p.rotulo)} (${inteiro(p.n)})`, brl(p.valor)]),
        xDir,
        wDir,
      );
    }
    const { robo, manual } = atual.porOrigem;
    if (robo.n > 0) {
      fimDir = lado(
        "Quem lançou a venda",
        [
          [`Robô (${plural(robo.n, "venda", "vendas")})`, brl(robo.valor)],
          [`Você lançou (${plural(manual.n, "venda", "vendas")})`, brl(manual.valor)],
        ],
        xDir,
        wDir,
        { startY: fimDir + 3 },
      );
    }
    y = Math.max(fimEsq, fimDir) + 5.5;
  }

  // 3. Mês a mês (3 meses): os gastos nos mesmos grupos da tela (pedido à fábrica = compra + frete).
  secao("Mês a mês");
  const linhas = [
    ["Vendas", ...meses.map((x) => cel(x, (r) => inteiro(r.vendas)))],
    ["Valor médio por venda", ...meses.map((x) => cel(x, (r) => (r.vendas ? brl(r.valorMedio) : "-")))],
    // venda sem cliente ligado não conta: sem nenhum, traço (0 cliente com venda leria errado)
    ["Clientes diferentes", ...meses.map((x) => cel(x, (r) => (r.clientes ? inteiro(r.clientes) : "-")))],
    [negrito("Entrou"), ...meses.map((x) => cel(x, (r) => negrito(brl(r.faturamento))))],
  ];
  if (emAndamento) {
    linhas.push([`Entrou até o dia ${diaCorte}`, ...meses.map((x) => cel(x, (r) => brl(r.faturamentoAteDia)))]);
  }
  const grupos = new Map();
  for (const x of meses) {
    for (const g of x.paraOndeFoi || []) {
      const e = grupos.get(g.chave) || { rotulo: g.rotulo, total: 0 };
      e.total += g.valor;
      grupos.set(g.chave, e);
    }
  }
  linhas.push([negrito("Saiu"), ...meses.map((x) => cel(x, (r) => negrito(brl(r.saiu))))]);
  const recuo = { cellPadding: { top: 1.3, bottom: 1.3, left: 5.5, right: 1.3 }, textColor: [80, 80, 80] };
  for (const [chave, g] of [...grupos.entries()].sort((a, b) => b[1].total - a[1].total)) {
    linhas.push([
      { content: textoPdf(g.rotulo), styles: recuo },
      ...meses.map((x) =>
        cel(x, (r) => {
          const v = r.paraOndeFoi.find((p) => p.chave === chave)?.valor;
          return v ? brl(v) : "-";
        }),
      ),
    ]);
  }
  const fundo = { fillColor: [250, 245, 230] };
  linhas.push([
    negrito(`${SOBROU} no mês`, fundo),
    ...meses.map((x) => (x.temDado ? negrito(brl(x.lucroCaixa), { ...fundo, textColor: x.lucroCaixa < 0 ? MARCA : TINTA }) : { content: "-", styles: fundo })),
  ]);
  tabela({
    head: [cab],
    body: linhas,
    columnStyles: { 0: { cellWidth: 70 }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
  });

  // 4. Mais vendidos do mês, com a quantidade de cada um nos 3 meses (era um nome por célula, que
  //    quebrava e não comparava o mesmo produto).
  secao(`Mais vendidos em ${nomeMes} (unidades)`);
  if (atual.maisVendidos.length) {
    tabela({
      head: [["Produto", ...meses.map((x) => x.rotulo)]],
      body: atual.maisVendidos.map((p) => [
        textoPdf(p.name),
        ...meses.map((x) => {
          const q = x.quantidades?.[p.name];
          return q ? inteiro(Math.round(q * 1000) / 1000) : "-";
        }),
      ]),
      columnStyles: { 0: { halign: "left" }, 1: { halign: "right", cellWidth: 26 }, 2: { halign: "right", cellWidth: 26 }, 3: { halign: "right", cellWidth: 26 } },
    });
  } else {
    y += 2;
    paragrafo(`Nenhuma venda com produto lançada em ${nomeMes}.`, { tamanho: 8.5 });
    y += 5;
  }

  // 5. Anúncio
  if (anuncio) {
    secao("Seu anúncio");
    tabela({
      head: [cab],
      body: [
        ["Verba paga", ...anuncio.map((a) => (a.verba ? brl(a.verba) : "-"))],
        ["Pessoas novas que vieram do anúncio", ...anuncio.map((a) => inteiro(a.clientesNovos))],
        ["Vendas para quem veio do anúncio", ...anuncio.map((a) => inteiro(a.vendas))],
        [negrito("Valor dessas vendas"), ...anuncio.map((a) => negrito(brl(a.receita)))],
      ],
      columnStyles: { 0: { cellWidth: 70 }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  } else if (anuncio === undefined) {
    paragrafo("Os números do anúncio não carregaram agora. Tente baixar de novo mais tarde.", { estilo: "italic", tamanho: 8.5 });
    y += 4;
  }

  // Como ler
  const notas = [
    textoNovo
      ? "Sobrou = o que entrou menos o que saiu no mês. Venda ainda a receber já conta no Entrou. Ele sobe e desce com a data da compra na fábrica."
      : "Lucro em caixa = o que entrou menos o que saiu no mês. Ele sobe e desce com a data da compra na fábrica.",
    "Vendas e despesas são as lançadas no painel. Venda que não foi lançada não aparece aqui.",
  ];
  if (meses.some((x) => !x.temDado)) notas.push("Traço (-) no mês = nada lançado nele.");
  const comEstoqueInicial = meses.filter((x) => x.estoqueInicial > 0);
  if (comEstoqueInicial.length) {
    notas.push(`Estoque inicial (pedido de abertura, pago com o investimento): ${comEstoqueInicial.map((x) => `${brl(x.estoqueInicial)} em ${x.rotulo}`).join(", ")}. Fica fora do ${textoNovo ? "Sobrou" : "lucro"} e dos gastos acima.`);
  }
  if (anuncio) notas.push("Quem veio do anúncio: o robô marca a pessoa quando ela chega pelo clique no anúncio.");
  // num parágrafo só, letra menor: no mês cheio (anúncio + aviso da fábrica) a nota ia sozinha para a 2ª página
  paragrafo(notas.join(" "), { tamanho: 7.6, passo: 3.4 });

  const slug = String(nomeUnidade || "unidade").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  doc.save(`Relatorio_${slug}_${format(mesSelecionado, "yyyy-MM")}.pdf`);
}
