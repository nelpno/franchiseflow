// Gestão da unidade (Ficha): transforma o jsonb de get_gestao_unidade em linhas por mês e nos
// "Pontos para a conversa". Puro, sem alias "@/": node src/lib/gestaoUnidade.test.mjs
import { formatBRLInteger } from "./formatters.js";
import { nomeMes } from "./adminFormat.js";
import { marketingLiquid } from "./franchiseUtils.js";

const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const plural = (n, um, varios) => (n === 1 ? um : varios);

// "Nhoque Recheado com 4 Queijos - 700g" → "Nhoque Recheado com 4 Queijos 700g"; "COOKIE TRADICIONAL" → "Cookie tradicional"
export const nomeProduto = (p) => {
  const s = String(p || "").replace(/\s+-\s+/g, " ").trim();
  return /[A-ZÀ-Ú]{4}/.test(s) && s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
};
// "Vários" é item de acerto do caixa, não produto que se peça ou se elogie
const ehProduto = (p) => !/^(v[áa]rios|diversos|outros)$/i.test(nomeProduto(p));

/** 4.234 → "R$ 4,23"; de R$ 100 para cima, sem centavos. */
const reais = (v) => (v >= 100 ? formatBRLInteger(v) : `R$ ${v.toFixed(2).replace(".", ",")}`);

/** Quanto voltou em venda de cada R$ 1 de anúncio, na régua do quadro "Retorno do anúncio" (verba já sem o imposto do Meta). */
export function retornoDoAnuncio(m) {
  const verba = marketingLiquid(num(m?.verba_anuncio_bruta) || 0);
  if (!(verba > 0) || !m?.anuncio) return null;
  const vendas = num(m.anuncio.vendas) || 0;
  const porReal = (num(m.anuncio.receita) || 0) / verba;
  return {
    porReal,
    texto: `voltou ${porReal.toFixed(1).replace(".", ",")}×`,
    dica: `${vendas} ${plural(vendas, "venda", "vendas")} de quem chegou pelo anúncio, somando ${formatBRLInteger(num(m.anuncio.receita) || 0)}.${vendas ? ` Cada venda custou ${reais(verba / vendas)} de anúncio.` : ""}`,
    custoPorVenda: vendas ? verba / vendas : null,
  };
}

/** Uma linha por mês, do mais novo ao mais velho, com a barra de faturamento em % do maior mês. */
export function mesesDaGestao(rel) {
  const meses = (rel?.meses || []).filter((m) => m?.mes);
  const maior = Math.max(1, ...meses.map((m) => num(m.faturamento) || 0));
  return [...meses]
    .sort((a, b) => String(b.mes).localeCompare(String(a.mes)))
    .map((m) => {
      const anuncio = num(m.vieram_do_anuncio?.compraram) || 0;
      const conta = num(m.escreveram_por_conta?.compraram) || 0;
      const pessoas = num(m.pessoas_que_escreveram) || 0;
      return {
        mes: m.mes,
        rotulo: nomeMes(m.mes, { curto: true }),
        parcial: !!m.parcial,
        faturamento: num(m.faturamento) || 0,
        barra: Math.round(((num(m.faturamento) || 0) / maior) * 100),
        vendas: num(m.vendas) || 0,
        ticket: num(m.ticket_medio),
        compras: num(m.compras_a_fabrica) || 0,
        verba: num(m.verba_anuncio_bruta) || 0,
        retorno: retornoDoAnuncio(m),
        pessoas,
        conversao: pessoas > 0 ? Math.round((100 * (anuncio + conta)) / pessoas) : null,
      };
    });
}

/** Posição do último mês fechado: { texto, abaixo } ou null. */
export function posicaoFechada(rel) {
  const parcial = new Set((rel?.meses || []).filter((m) => m?.parcial).map((m) => m.mes));
  const p = [...(rel?.posicao_na_rede || [])].filter((x) => x?.faturamento?.posicao && !parcial.has(x.mes)).sort((a, b) => String(b.mes).localeCompare(String(a.mes)))[0];
  if (!p) return null;
  const f = p.faturamento;
  const doMes = (rel.meses || []).find((m) => m.mes === p.mes);
  const abaixo = num(doMes?.faturamento) !== null && num(f.mediana_rede) !== null && Number(doMes.faturamento) < Number(f.mediana_rede);
  return {
    mes: p.mes,
    abaixo,
    texto: `${f.posicao}ª de ${f.de} em ${nomeMes(p.mes)}`,
    detalhe: `Metade da rede vendeu ${formatBRLInteger(f.mediana_rede)} ou mais.`,
  };
}

/**
 * O que vale falar com a unidade, do que mais segura a venda ao que menos segura. Só número medido;
 * nunca culpa. `pedidoAberto` = pedido à fábrica ainda não entregue (aí não se cobra pedido). → [{ chave, titulo, texto, bom }] (até `max`)
 */
export function pontosDaGestao(rel, { max = 5, sinais = null, pedidoAberto = null } = {}) {
  if (!rel) return [];
  const pontos = [];
  const atual = [...(rel.meses || [])].sort((a, b) => String(b.mes).localeCompare(String(a.mes)))[0] || {};
  const mes = nomeMes(atual.mes);

  const campeoes = (rel.estoque?.campeoes_de_venda_zerados || []).filter((c) => ehProduto(c.produto));
  if (campeoes.length) {
    const nomes = campeoes.slice(0, 5).map((c) => `${nomeProduto(c.produto)} (${c.vendidos_60d})`);
    pontos.push({
      chave: "estoque",
      produtos: campeoes.map((c) => nomeProduto(c.produto)),
      titulo: campeoes.length === 1 ? "Um dos mais vendidos está zerado" : `${campeoes.length} dos mais vendidos estão zerados`,
      texto: `${nomes.join(", ")}${campeoes.length > 5 ? ` e mais ${campeoes.length - 5}` : ""}. Entre parênteses, quantos vendeu em 60 dias.`,
    });
  }

  const falta = num(atual.robo_disse_que_acabou) || 0;
  if (falta >= 10) {
    pontos.push({ chave: "faltou", titulo: `O robô respondeu ${falta} vezes que não tinha o produto`, texto: `Contagem de ${mes}. Conferir com a unidade o que está zerado no app.` });
  }

  const semCompra = num(atual.chegaram_ao_pagamento_e_nao_compraram) || 0;
  if (semCompra >= 2) {
    pontos.push({ chave: "pagamento", titulo: `${semCompra} pessoas chegaram ao pagamento e não compraram`, texto: `Em ${mes}. Vale chamar uma por uma.` });
  }

  const comp = rel.comprovantes || {};
  const semVenda = num(comp.imagens_depois_do_pix_sem_venda_lancada) || 0;
  if (semVenda >= 1) {
    const datas = [...new Set(comp.datas || [])].slice(0, 4).join(", ");
    pontos.push({
      chave: "comprovante",
      titulo: `${semVenda} ${plural(semVenda, "imagem enviada", "imagens enviadas")} depois do Pix sem venda lançada`,
      texto: `${datas ? `Dias ${datas}. ` : ""}Pode ser comprovante de venda que ficou sem lançar: conferir a conversa antes de perguntar.`,
    });
  }

  const dias = num(rel.compras_a_fabrica?.dias_desde_o_ultimo_entregue);
  if (dias !== null && dias >= 30 && !pedidoAberto) {
    pontos.push({ chave: "pedido", titulo: `Último pedido chegou há ${dias} dias`, texto: "Perguntar como está o estoque e ajudar a montar o próximo." });
  }

  // Anúncio do último mês fechado contra a metade da rede no MESMO mês. Só fala quando está bem abaixo (menos da metade).
  const mesAnuncio = (rel.meses || []).find((m) => m.mes === rel.retorno_rede?.mes);
  const ret = retornoDoAnuncio(mesAnuncio);
  const redeRet = num(rel.retorno_rede?.mediana_por_real_bruto);
  const redePorReal = redeRet === null ? null : redeRet / marketingLiquid(1);
  if (ret && redePorReal && ret.porReal < redePorReal / 2) {
    pontos.push({
      chave: "anuncio",
      titulo: `Cada R$ 1 de anúncio voltou ${reais(ret.porReal)} em venda`,
      texto: `Em ${nomeMes(mesAnuncio.mes)}. Metade da rede teve ${reais(redePorReal)} ou mais.${ret.custoPorVenda ? ` Cada venda custou ${reais(ret.custoPorVenda)}.` : ""}`,
    });
  }

  const mix = num(sinais?.mix_distinct_30d);
  const mixAntes = num(sinais?.mix_distinct_prev);
  if (mix && mixAntes >= 10 && mix <= mixAntes * 0.6) {
    pontos.push({ chave: "variedade", titulo: `Comprou ${mix} produtos diferentes, antes eram ${mixAntes}`, texto: "Em 30 dias. Menos sabores no freezer é menos venda pelo robô e pelo cardápio." });
  }

  const margem = num(sinais?.gross_margin_pct_30d);
  if (margem !== null && (margem < 40 || margem > 65)) {
    pontos.push({ chave: "margem", titulo: `Margem de ${Math.round(margem)}% nos produtos`, texto: margem > 65 ? "Alta demais: algum produto deve estar sem o custo certo no Estoque." : "Metade da rede fica perto de 50%. Conferir os preços de venda no Estoque." });
  }

  const pos = posicaoFechada(rel);
  if (pos?.abaixo) pontos.push({ chave: "posicao", titulo: `${pos.texto} em venda`, texto: pos.detalhe });

  const subiu = (rel.produtos?.mais_vendidos_30d || [])
    .filter((p) => ehProduto(p.produto))
    .map((p) => ({ nome: nomeProduto(p.produto), agora: num(p.unidades_30d) || 0, antes: num(p.unidades_30d_anteriores) || 0 }))
    .filter((p) => p.agora >= 5 && p.agora >= p.antes * 2)
    .sort((a, b) => b.agora - b.antes - (a.agora - a.antes))[0];
  const cortados = pontos.slice(0, subiu ? max - 1 : max);
  if (subiu) cortados.push({ chave: "bom", bom: true, produto: subiu.nome, antes: subiu.antes, agora: subiu.agora, titulo: subiu.antes ? `${subiu.nome} subiu de ${subiu.antes} para ${subiu.agora}` : `${subiu.nome} começou a vender: ${subiu.agora} em 30 dias`, texto: subiu.antes ? "Unidades em 30 dias. Bom para começar a conversa." : "Nos 30 dias anteriores não vendeu nenhum. Bom para começar a conversa." });
  return cortados;
}
