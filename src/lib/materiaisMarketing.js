// Materiais de Marketing (tabela marketing_files): tipo do arquivo, link e o que vai em cada parte da tela.
// Regras puras, testadas em materiaisMarketing.test.mjs. A biblioteca real (dez/2026) são 12 links de pasta do
// Google Drive, um por mês, então a tela da franqueada mostra o mês em cima e dobra o resto, sem busca nem filtro.

export function isImageFile(filePath) {
  if (!filePath) return false;
  const ext = filePath.split(".").pop().toLowerCase();
  return ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"].includes(ext);
}

export function isPdfFile(filePath) {
  if (!filePath) return false;
  return filePath.split(".").pop().toLowerCase() === "pdf";
}

export function isExternalUrl(filePath) {
  if (!filePath) return false;
  return filePath.startsWith("http") && !filePath.includes("supabase");
}

export function isYouTubeUrl(url) {
  if (!url) return false;
  return url.includes("youtube.com") || url.includes("youtu.be");
}

export function isDriveUrl(url) {
  if (!url) return false;
  return url.includes("drive.google.com");
}

export function getYouTubeVideoId(url) {
  if (!url) return null;
  // youtube.com/watch?v=ID
  const watchMatch = url.match(/[?&]v=([^&]+)/);
  if (watchMatch) return watchMatch[1];
  // youtu.be/ID
  const shortMatch = url.match(/youtu\.be\/([^?&]+)/);
  if (shortMatch) return shortMatch[1];
  // youtube.com/embed/ID
  const embedMatch = url.match(/embed\/([^?&]+)/);
  if (embedMatch) return embedMatch[1];
  return null;
}

export function getYouTubeThumbnail(url) {
  const videoId = getYouTubeVideoId(url);
  if (!videoId) return null;
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}

export function detectFileType(filePath) {
  if (!filePath) return "image";
  if (isYouTubeUrl(filePath)) return "video";
  if (isDriveUrl(filePath)) return "link";
  if (isExternalUrl(filePath)) return "link";
  if (isPdfFile(filePath)) return "pdf";
  if (isImageFile(filePath)) return "image";
  return "image";
}

// "yyyy-MM" em America/Sao_Paulo — nunca o fuso do aparelho. O franqueado pode estar
// viajando (ou o QA testando com o relógio do celular errado); o corte de mês da arte em
// destaque tem de bater com o que o resto do app considera "mês atual" (mesma regra do
// banco: (now() at time zone 'America/Sao_Paulo')::date).
export function mesAtualBR(agora = new Date()) {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
}

// Link do Drive copiado de um navegador com várias contas traz "/drive/u/1/": em quem tem uma conta só, isso
// abre a conta errada. 5 dos 12 materiais estavam assim em 24/12/2026.
export function linkDoMaterial(filePath) {
  if (!filePath) return null;
  return isDriveUrl(filePath) ? filePath.replace(/\/drive\/u\/\d+\//, "/drive/") : filePath;
}

export function tipoDoMaterial(file) {
  return file?.file_type || detectFileType(file?.file_path);
}

// O que dizer embaixo do título e no botão, por tipo.
export function rotuloDoMaterial(file) {
  const tipo = tipoDoMaterial(file);
  if (tipo === "video") return { tipo, onde: isYouTubeUrl(file.file_path) ? "Vídeo no YouTube" : "Vídeo", abrir: "Assistir", icone: "play_circle" };
  if (tipo === "pdf") return { tipo, onde: "PDF", abrir: "Abrir o PDF", icone: "picture_as_pdf" };
  if (tipo === "link") {
    if (!isDriveUrl(file.file_path)) return { tipo, onde: "Link", abrir: "Abrir", icone: "link" };
    const pasta = /\/folders\//.test(file.file_path);
    return { tipo, onde: pasta ? "Pasta no Google Drive" : "Arquivo no Google Drive", abrir: pasta ? "Abrir a pasta" : "Abrir o arquivo", icone: pasta ? "folder_open" : "link" };
  }
  return { tipo: "image", onde: "Imagem", abrir: "Abrir a imagem", icone: "image" };
}

// Serve em qualquer mês: o que não é post nem stories (catálogo, impressos, Drive) e as campanhas da casa
// (artes do cardápio digital, fichas de produto), que valem depois que o mês vira.
const CATEGORIAS_DO_MES = new Set(["posts", "stories"]);
export function valeOAnoTodo(file) {
  return !CATEGORIAS_DO_MES.has(file?.category) || file?.campaign === "Institucional";
}

/**
 * Separa os materiais que a unidade ABERTA na tela pode ver (os da rede e os só dela).
 * @param {Array<object>} files  como vêm do banco (mais novo primeiro)
 * @param {{mesAtual?: string, evoId?: string|null}} opcoes
 * @returns {{doMes: object[], fixos: object[], anteriores: object[], atrasado: boolean}}
 *   doMes      = mês atual em diante; sem nenhum, os do último mês que chegou (atrasado = true)
 *   fixos      = valem o ano todo
 *   anteriores = os outros meses, do mais novo ao mais velho
 */
export function separarMateriais(files, { mesAtual = mesAtualBR(), evoId = null } = {}) {
  const visiveis = (Array.isArray(files) ? files : []).filter((f) => f && (!f.franchise_id || f.franchise_id === evoId));
  const porMes = (a, b) =>
    String(b.month || "").localeCompare(String(a.month || "")) || String(b.created_at || "").localeCompare(String(a.created_at || ""));
  const fixos = visiveis.filter(valeOAnoTodo).sort(porMes);
  const mensais = visiveis.filter((f) => !valeOAnoTodo(f)).sort(porMes);
  let doMes = mensais.filter((f) => (f.month || "") >= mesAtual);
  const atrasado = doMes.length === 0 && mensais.length > 0;
  if (atrasado) doMes = mensais.filter((f) => f.month === mensais[0].month);
  return { doMes, fixos, anteriores: mensais.filter((f) => !doMes.includes(f)), atrasado };
}
