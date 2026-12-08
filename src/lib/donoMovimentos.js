// Dinheiro do dono (08/12/2026, pedido do Marcos de Eng. Coelho): aporte = dinheiro do bolso que
// entrou na unidade para cobrir o caixa; retirada = dinheiro que o dono tirou da unidade para ele.
// Fica FORA do Sobrou (não é venda nem gasto). Tabela `dono_movimentos`
// (supabase/2026-12-08-dono-movimentos.sql). A conta que importa ao dono é a de sempre:
// quanto colocou desde o começo e quanto já voltou.

export const TIPOS_DONO = {
  aporte: {
    valor: "aporte",
    rotulo: "Coloquei dinheiro",
    curto: "Aporte",
    icone: "savings",
    ajuda: "Dinheiro seu que entrou na unidade para pagar contas, comprar estoque ou cobrir o mês.",
  },
  retirada: {
    valor: "retirada",
    rotulo: "Tirei dinheiro",
    curto: "Retirada",
    icone: "payments",
    ajuda: "Dinheiro que você tirou da unidade para você. Salário de quem trabalha com você é gasto, não retirada.",
  },
};

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Ordem da lista: mais recente primeiro; empate pela criação. */
export function ordenarMovimentos(movs = []) {
  return [...movs].sort(
    (a, b) => String(b.data || "").localeCompare(String(a.data || "")) || String(b.created_at || "").localeCompare(String(a.created_at || ""))
  );
}

/**
 * Resumo para a tela. `de`/`ate` ('yyyy-MM-dd') = recorte em tela (o mês ou o período);
 * o acumulado é SEMPRE desde o começo (a pergunta do dono é "já voltou o que eu pus?").
 * `faltaVoltar` > 0: ainda não voltou tudo; `voltouAMais` > 0: já tirou mais do que pôs.
 */
export function resumirDono(movs = [], { de = null, ate = null } = {}) {
  const dentro = (m) => (!de || m.data >= de) && (!ate || m.data <= ate);
  let aportado = 0;
  let retirado = 0;
  let aportadoNoRecorte = 0;
  let retiradoNoRecorte = 0;
  const noRecorte = [];
  for (const m of movs) {
    const v = num(m.valor);
    if (m.tipo === "aporte") aportado += v;
    else if (m.tipo === "retirada") retirado += v;
    else continue;
    if (dentro(m)) {
      noRecorte.push(m);
      if (m.tipo === "aporte") aportadoNoRecorte += v;
      else retiradoNoRecorte += v;
    }
  }
  const saldo = aportado - retirado;
  return {
    temAlgum: movs.some((m) => m.tipo === "aporte" || m.tipo === "retirada"),
    aportado,
    retirado,
    faltaVoltar: saldo > 0 ? saldo : 0,
    voltouAMais: saldo < 0 ? -saldo : 0,
    pctVoltou: aportado > 0 ? Math.min(100, Math.round((retirado / aportado) * 100)) : null,
    aportadoNoRecorte,
    retiradoNoRecorte,
    noRecorte: ordenarMovimentos(noRecorte),
  };
}

/**
 * Valor digitado no jeito brasileiro: "1.500,50", "1500,50", "1.500" (milhar) e "1500.5".
 * Com vírgula, os pontos são de milhar. Sem vírgula, ponto seguido de 3 dígitos em grupos é
 * milhar ("1.500" = 1500, nunca R$ 1,50); senão é decimal. Inválido = NaN.
 */
export function lerValorBR(texto) {
  const s = String(texto ?? "").trim().replace(/\s|R\$/g, "");
  if (!s) return NaN;
  if (s.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s)) return NaN;
    return Number(s.replace(/\./g, "").replace(",", "."));
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Number(s);
}

/** Valida o formulário. Devolve a mensagem de erro ou null. */
export function validarMovimento({ tipo, valor, data }) {
  if (!TIPOS_DONO[tipo]) return "Escolha se você colocou ou tirou dinheiro.";
  const v = lerValorBR(valor);
  if (Number.isNaN(v)) return "Valor inválido. Escreva assim: 1.500,00";
  if (!(v > 0)) return "Informe um valor maior que zero.";
  if (v >= 10000000) return "Valor alto demais. Confira os zeros.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ""))) return "Informe a data.";
  return null;
}
