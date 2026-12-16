// Monta a planilha do <ExportButtons>. Coluna com `type` vai CRUA para o Excel, com o
// formato de célula certo (número soma, data filtra); coluna sem `type` segue como antes
// (o texto do `format`). Separado do componente para testar em Node com o xlsx de verdade.
//
// Linha com `__resumo: true` (TOTAL, "Falta receber"...) vai para baixo dos dados, depois de uma
// linha em branco, e fica fora do filtro: ordenar ou filtrar a lista não mistura o total com as
// vendas (16/12/2026). No PDF ela sai no rodapé da tabela, em negrito.

const CELL_FORMAT = {
  date: "dd/mm/yyyy",
  datetime: "dd/mm/yyyy hh:mm",
  time: "hh:mm",
  brl: "#,##0.00",
  int: "0",
  pct: "0.0%", // valor em fração: 0,4237 = 42,4%
  num: "General", // quantidade com casas (kg): mostra só as que tem
};

/** Coluna de número: alinhada à direita no PDF. */
export const COLUNA_NUMERICA = new Set(["brl", "int", "pct", "num"]);

/** Coluna mais larga que isso no Excel vira texto cortado na tela, não coluna gigante. */
const LARGURA_MAXIMA = 50;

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
 * @param XLSX módulo `xlsx` (import dinâmico no navegador, import normal no teste)
 * @param data linhas (objetos indexados pela chave da coluna); `__resumo: true` = linha de total
 * @param columns [{ key, header, type?, format? }]
 * @returns worksheet
 */
export function buildExportWorksheet(XLSX, data, columns) {
  const { dados, resumo } = separarResumo(data);
  const linha = (row) => columns.map((col) => cellValue(col, row[col.key]));
  const aoa = [
    columns.map((c) => c.header),
    ...dados.map(linha),
    ...(dados.length && resumo.length ? [[]] : []),
    ...resumo.map(linha),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  columns.forEach((col, c) => {
    const z = CELL_FORMAT[col.type];
    if (!z) return;
    for (let r = 1; r < aoa.length; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cell || cell.v == null || cell.v === "") continue;
      cell.z = z;
    }
  });

  ws["!cols"] = columns.map((col) => ({
    wch: Math.min(LARGURA_MAXIMA, Math.max(col.header.length, ...[...dados, ...resumo].map((r) => displayLength(col, r[col.key]))) + 2),
  }));
  if (dados.length) {
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: dados.length, c: columns.length - 1 } }) };
  }
  return ws;
}
