// Monta a planilha do <ExportButtons>. Coluna com `type` vai CRUA para o Excel, com o
// formato de célula certo (número soma, data filtra); coluna sem `type` segue como antes
// (o texto do `format`). Separado do componente para testar em Node com o xlsx de verdade.
//
// Linha com `__resumo: true` (TOTAL, "Falta receber"...) vai para baixo dos dados, depois de uma
// linha em branco, e fica fora do filtro: ordenar ou filtrar a lista não mistura o total com as
// vendas (16/12/2026). No PDF ela sai no rodapé da tabela, em negrito.
//
// Também de 16/12/2026 (auditoria dos relatórios, B2 a B8):
// - coluna com `excel: false` só vai ao PDF; com `pdf: false`, só ao Excel (o PDF de vendas tinha as
//   13 colunas do Excel numa folha e quebrava palavra no meio: "Recebid/o");
// - linha com `__soma: true` (o TOTAL) leva no Excel a fórmula SUBTOTAL nas colunas de número: acompanha
//   o filtro (só "A receber", por exemplo) e não soma linha escondida. O valor já calculado fica guardado
//   na célula, então quem abre sem recalcular vê o mesmo número;
// - linha com `__nota: "texto"` é uma frase só: no Excel na 1ª coluna, sem alargar a coluna; no PDF numa
//   célula que ocupa a largura toda do rodapé;
// - várias abas num arquivo (`buildExportWorkbook`), cada uma com o seu nome.

const CELL_FORMAT = {
  date: "dd/mm/yyyy",
  datetime: "dd/mm/yyyy hh:mm",
  time: "hh:mm",
  brl: "#,##0.00",
  int: "0",
  pct: "0.0%", // valor em fração: 0,4237 = 42,4%
  num: "General", // quantidade com casas (kg): mostra só as que tem
};

/** Coluna de número: alinhada à direita no PDF e somada pelo SUBTOTAL do TOTAL no Excel. */
export const COLUNA_NUMERICA = new Set(["brl", "int", "pct", "num"]);

/** No PDF, coluna que não quebra linha (data, hora e número saíam "01/09/202/6"). */
const SEM_QUEBRA_NO_PDF = new Set(["date", "datetime", "time", "brl", "int", "pct", "num"]);

/** Coluna mais larga que isso no Excel vira texto cortado na tela, não coluna gigante. */
const LARGURA_MAXIMA = 40;

export const colunasDoExcel = (columns) => (columns || []).filter((c) => c.excel !== false);
export const colunasDoPdf = (columns) => (columns || []).filter((c) => c.pdf !== false);

/** Coluna do PDF que fica na largura do texto, sem quebrar (`semQuebra: true` vale para texto curto, como Status). */
export const pdfSemQuebra = (col) => Boolean(col?.semQuebra) || SEM_QUEBRA_NO_PDF.has(col?.type);

/** Pedaço de nome de arquivo: sem acento, minúsculo, hífen no lugar do resto ("Itápolis Centro" → "itapolis-centro"). */
export function slugArquivo(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Nome do arquivo (sem extensão): as partes com "_", pulando a vazia. ("vendas", "Jardim", "2026-12") → "vendas_jardim_2026-12". */
export function nomeArquivo(...partes) {
  return partes.map(slugArquivo).filter(Boolean).join("_");
}

// 16/12/2026: o xlsx 0.18.5 converte Date pelo fuso de 1899 (São Paulo = -3:06:28), e no Brasil
// o 01/09 saía 31/08 23:59:32 na planilha (a data filtrava e somava no dia anterior). A data vai como
// número de série do Excel montado pelas partes locais, o mesmo dia e hora que a tela mostra.
export function serialExcel(d) {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) / 864e5 + 25569;
}

function cellValue(col, raw) {
  if (!col.type || col.type === "text") {
    const texto = col.format ? col.format(raw) : raw ?? "";
    // O tab que o sanitizeCSVCell põe antes de = + - @ só protege o CSV: no .xlsx a célula de texto
    // nunca vira fórmula, e o tab aparecia como recuo ("+55 16...", "- sem cebola"). 16/12/2026.
    return typeof texto === "string" && /^\t[=+\-@]/.test(texto) ? texto.slice(1) : texto;
  }
  if (col.type === "date" || col.type === "datetime") return raw instanceof Date && !Number.isNaN(raw.getTime()) ? serialExcel(raw) : null;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function displayLength(col, raw) {
  const text = col.format ? col.format(raw) : raw;
  return String(text ?? "").length;
}

// jsPDF com a Helvetica desenha só o Windows-1252 (Latin-1 + — – … “ ” • €). Um emoji no nome que
// vem do WhatsApp fazia a célula INTEIRA sair em 16 bits: "M a r i a Ø<ß]..." (16/12/2026).
// Fica fora o que ela não desenha; o resto do texto sai igual.
const FORA_DO_PDF = /[^\n\x20-\x7E\xA0-\xFFŒœŠšŸŽžƒˆ˜–—‘-‚“-„†-•…‰‹›€™]/g;

/** Texto de uma célula do PDF: sem o que a fonte não desenha (emoji etc.). */
export function textoPdf(valor) {
  const original = String(valor ?? "").normalize("NFC").replace(/\t/g, " ");
  const limpo = original.replace(FORA_DO_PDF, "").replace(/ {2,}/g, " ").replace(/ *\n */g, "\n").trim();
  return limpo || (original.trim() ? "-" : "");
}

/** Separa as linhas de dados das de resumo, na ordem em que vieram. */
export function separarResumo(data) {
  const lista = Array.isArray(data) ? data : [];
  return { dados: lista.filter((r) => !r?.__resumo), resumo: lista.filter((r) => r?.__resumo) };
}

/**
 * Partes da tabela do PDF (para o autoTable): só as colunas do PDF, texto que a fonte desenha, linhas de
 * total no rodapé e a nota (`__nota`) numa célula da largura toda. `cols` = as colunas usadas, na ordem.
 */
export function montarTabelaPdf(data, columns) {
  const cols = colunasDoPdf(columns);
  const celula = (row, col) => textoPdf(col.format ? col.format(row[col.key]) : row[col.key] ?? "");
  const { dados, resumo } = separarResumo(data);
  return {
    cols,
    head: [cols.map((c) => textoPdf(c.header))],
    body: dados.filter((row) => !row.__nota).map((row) => cols.map((col) => celula(row, col))),
    foot: resumo.map((row) =>
      row.__nota
        ? [{ content: textoPdf(row.__nota), colSpan: cols.length, styles: { fontStyle: "normal", fontSize: 8, textColor: [110, 110, 110], fillColor: [255, 255, 255] } }]
        : cols.map((col) => celula(row, col))
    ),
    // data, hora, número e status na largura do texto (sem "Recebid/o", "01/09/202/6")
    columnStyles: Object.fromEntries(cols.map((c, i) => [i, pdfSemQuebra(c) ? { cellWidth: "wrap" } : {}])),
    larga: cols.length > 9, // muitas colunas: letra menor para caber sem quebrar palavra
  };
}

/**
 * @param XLSX módulo `xlsx` (import dinâmico no navegador, import normal no teste)
 * @param data linhas (objetos indexados pela chave da coluna); `__resumo: true` = linha de total,
 *   `__soma: true` = total com SUBTOTAL, `__nota: "texto"` = uma frase só
 * @param columns [{ key, header, type?, format?, excel?, pdf? }] (`excel: false` fica fora daqui)
 * @param opcoes `titulo`: 1ª linha da aba, antes do cabeçalho · `filtro: false`: sem o filtro do Excel
 * @returns worksheet
 */
export function buildExportWorksheet(XLSX, data, columns, { titulo = null, filtro = true } = {}) {
  const cols = colunasDoExcel(columns);
  const { dados, resumo } = separarResumo(data);
  const linha = (row) => (row?.__nota ? [String(row.__nota)] : cols.map((col) => cellValue(col, row?.[col.key])));
  const topo = titulo ? [[String(titulo)], []] : [];
  const h = topo.length; // linha do cabeçalho (contando do 0)
  const aoa = [
    ...topo,
    cols.map((c) => c.header),
    ...dados.map(linha),
    ...(dados.length && resumo.length ? [[]] : []),
    ...resumo.map(linha),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Formato só em célula de número (data também é número de série); nota e texto ficam como estão.
  cols.forEach((col, c) => {
    const z = CELL_FORMAT[col.type];
    if (!z) return;
    for (let r = h + 1; r < aoa.length; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && typeof cell.v === "number") cell.z = z;
    }
  });

  // TOTAL que acompanha o filtro: SUBTOTAL(109) soma só as linhas à vista. As linhas de dados vão
  // da h+2 à h+1+n na contagem do Excel (que começa no 1).
  if (dados.length) {
    const ini = h + 2;
    const fim = h + 1 + dados.length;
    const primeiraDoResumo = h + dados.length + 2; // depois da linha em branco (contando do 0)
    resumo.forEach((row, i) => {
      if (!row?.__soma || row.__nota) return;
      cols.forEach((col, c) => {
        if (!COLUNA_NUMERICA.has(col.type)) return;
        const cell = ws[XLSX.utils.encode_cell({ r: primeiraDoResumo + i, c })];
        if (!cell || typeof cell.v !== "number") return;
        const L = XLSX.utils.encode_col(c);
        cell.f = `SUBTOTAL(109,${L}${ini}:${L}${fim})`;
      });
    });
  }

  // A nota não tem as chaves das colunas: não conta na largura (a frase passa por cima das vazias ao lado).
  ws["!cols"] = cols.map((col) => ({
    wch: Math.min(LARGURA_MAXIMA, Math.max(col.header.length, ...[...dados, ...resumo].map((r) => displayLength(col, r?.[col.key]))) + 2),
  }));
  if (filtro && dados.length) {
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: h, c: 0 }, e: { r: h + dados.length, c: cols.length - 1 } }) };
  }
  return ws;
}

/** Nome de aba que o Excel aceita: sem [ ] : * ? / \, até 31 letras, sem repetir. */
function nomeDeAba(nome, usados) {
  const base = String(nome || "Dados").replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Dados";
  let final = base;
  for (let n = 2; usados.has(final.toLowerCase()); n++) final = `${base.slice(0, 26)} (${n})`;
  usados.add(final.toLowerCase());
  return final;
}

/**
 * Arquivo com uma ou mais abas, na ordem dada.
 * @param abas [{ nome, data, columns, titulo?, filtro? }]
 */
export function buildExportWorkbook(XLSX, abas) {
  const wb = XLSX.utils.book_new();
  const usados = new Set();
  for (const aba of abas || []) {
    XLSX.utils.book_append_sheet(wb, buildExportWorksheet(XLSX, aba.data, aba.columns, aba), nomeDeAba(aba.nome, usados));
  }
  return wb;
}
