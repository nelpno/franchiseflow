// Gera a base do Assistente da franqueada (Edge `assistente-franqueada`, 15/12/2026).
// Junta: os guias da Ajuda só da franqueada (src/lib/guiasAjuda.js) + as perguntas frequentes +
// `supabase/functions/assistente-franqueada/base-maxi.md` (regras da rede escritas à mão) + `universidade.md`
// (resumo das apostilas da Universidade Maxi, do Drive dos franqueados).
// Saída: supabase/functions/assistente-franqueada/conhecimento.ts (não editar à mão).
// Mudou um guia ou o base-maxi.md? Rode `node scripts/gerar-conhecimento-assistente.mjs` e faça o deploy da função.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GUIAS, PERGUNTAS_FREQUENTES, PUBLICO } from "../src/lib/guiasAjuda.js";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PASTA = path.join(RAIZ, "supabase", "functions", "assistente-franqueada");

const guias = GUIAS.filter((g) => g.publico === PUBLICO.franqueado);
const slugs = new Set(guias.map((g) => g.slug));

const partes = [];
partes.push("# REGRAS E INFORMAÇÕES DA REDE MAXI MASSAS\n");
partes.push(fs.readFileSync(path.join(PASTA, "base-maxi.md"), "utf8").trim());

partes.push("\n\n# GUIAS DO APP (passo a passo conferido com o app de verdade)\n");
for (const g of guias) {
  const linhas = [`## Guia "${g.titulo}" [guia:${g.slug}]`, `Área: ${g.area}. ${g.resumo}`];
  g.passos.forEach((p, i) => {
    const botao = p.botao ? ` (botão: ${p.botao})` : "";
    linhas.push(`${i + 1}. ${p.titulo}${botao}: ${p.texto}`);
  });
  if (g.dica) linhas.push(`Dica: ${g.dica}`);
  if (g.erroComum) linhas.push(`Erro comum: ${g.erroComum}`);
  partes.push(linhas.join("\n"));
}

// Apostilas da Universidade Maxi (resumo fiel em universidade.md, 15/12/2026): gestão, vendas, clientes, preço, marketing.
// Fica fora do git (repo público): sem ele a base sairia sem as apostilas e ninguém veria. Copie da pasta principal
// do dashboard antes de gerar numa worktree.
const UNI = path.join(PASTA, "universidade.md");
if (!fs.existsSync(UNI)) {
  console.error(`falta ${UNI}: a base não foi gerada`);
  process.exit(1);
}
partes.push("\n\n# UNIVERSIDADE MAXI (apostilas de gestão e vendas da rede)\n");
partes.push(fs.readFileSync(UNI, "utf8").trim());

partes.push("\n\n# PERGUNTAS FREQUENTES\n");
for (const f of PERGUNTAS_FREQUENTES) {
  const guia = f.guiaSlug && slugs.has(f.guiaSlug) ? ` [guia:${f.guiaSlug}]` : "";
  partes.push(`P: ${f.pergunta}\nR: ${f.resposta}${guia}`);
}

const texto = partes.join("\n\n");
const saida = `// GERADO por scripts/gerar-conhecimento-assistente.mjs em ${new Date().toISOString().slice(0, 10)}. Não editar à mão.
export const SLUGS_GUIAS: string[] = ${JSON.stringify([...slugs])};
export const CONHECIMENTO = ${JSON.stringify(texto)};
`;
fs.writeFileSync(path.join(PASTA, "conhecimento.ts"), saida);
console.log(`ok: ${guias.length} guias, ${PERGUNTAS_FREQUENTES.length} perguntas, ${texto.length} caracteres (~${Math.round(texto.length / 4)} tokens)`);
