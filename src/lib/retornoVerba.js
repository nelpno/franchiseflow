// Retorno do anúncio por unidade (Marketing da equipe). Entra a linha de get_marketing_attribution, sai o que a tela mostra.
// A régua por unidade é a mesma da ficha (retornoDoAnuncio). Puro, sem alias "@/": node src/lib/retornoVerba.test.mjs
import { retornoDoAnuncio } from "./gestaoUnidade.js";
import { marketingLiquid } from "./franchiseUtils.js";

const num = (v) => Number(v) || 0;

export function mediana(valores) {
  const v = valores.filter((x) => x !== null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * Só quem pagou verba no mês tem retorno. `baixo` = menos da metade do que voltou na unidade do meio da rede
 * (a mesma régua do ponto "anúncio" da ficha). `semRegistro` = pagou verba e o robô não viu ninguém chegar pelo anúncio
 * enquanto a rede viu: não é anúncio ruim, é robô desligado ou anúncio que leva a outro número.
 */
export function resumoDoRetorno(linhas) {
  const todas = (linhas || []).map((l) => {
    const r = retornoDoAnuncio({ verba_anuncio_bruta: l.verba_bruta, anuncio: { vendas: l.vendas_anuncio, receita: l.receita_anuncio } });
    return {
      evo: l.franchise_id, nome: l.franchise_name, verba: marketingLiquid(num(l.verba_bruta)), receita: num(l.receita_anuncio),
      receitaTotal: num(l.receita_total), vendas: num(l.vendas_anuncio), novos: num(l.clientes_novos_anuncio),
      porReal: r ? r.porReal : null, custoPorVenda: r ? r.custoPorVenda : null,
    };
  });
  const comVerba = todas.filter((l) => l.porReal !== null);
  const redeRegistra = (mediana(comVerba.map((l) => l.novos)) || 0) >= 10; // dia 1 do mês todo mundo está em zero
  const semRegistro = (l) => redeRegistra && l.novos === 0;
  const meio = mediana(comVerba.filter((l) => !semRegistro(l)).map((l) => l.porReal));
  const unidades = comVerba.map((l) => ({ ...l, semRegistro: semRegistro(l), baixo: !semRegistro(l) && meio !== null && l.porReal < meio / 2 }));
  const soma = (k, lista = unidades) => lista.reduce((t, l) => t + l[k], 0);
  const verba = soma("verba"), receita = soma("receita"), vendas = soma("vendas"), total = soma("receitaTotal", todas);
  return {
    unidades,
    baixos: unidades.filter((l) => l.baixo).length,
    semRegistro: unidades.filter((l) => l.semRegistro).length,
    semVerba: todas.length - comVerba.length,
    rede: {
      verba, receita, vendas, novos: soma("novos"), meio,
      porReal: verba > 0 ? receita / verba : null,
      custoPorVenda: verba > 0 && vendas > 0 ? verba / vendas : null,
      parteDaVenda: total > 0 ? (100 * soma("receita", todas)) / total : null,
    },
  };
}

export const ORDENS_RETORNO = [
  { id: "menor", rotulo: "Menor retorno" },
  { id: "maior", rotulo: "Maior retorno" },
  { id: "verba", rotulo: "Maior verba" },
  { id: "receita", rotulo: "Mais venda do anúncio" },
];

export function ordenarRetorno(unidades, ordem) {
  const por = {
    menor: (a, b) => a.porReal - b.porReal || b.verba - a.verba,
    maior: (a, b) => b.porReal - a.porReal || b.verba - a.verba,
    verba: (a, b) => b.verba - a.verba || a.porReal - b.porReal,
    receita: (a, b) => b.receita - a.receita || a.porReal - b.porReal,
  };
  return [...unidades].sort(por[ordem] || por.menor);
}
