// A mesma leitura pedida por dois lugares ao mesmo tempo vira uma viagem só ao banco (24/12/2026).
// O menu, a página e os cartões pedem `onboarding_checklists`, `purchase_orders` etc. no mesmo instante; aqui, no
// fetch do cliente do Supabase, quem chega com o pedido idêntico em andamento recebe a mesma resposta.
// NÃO é cache: terminou, saiu da lista; quem pedir depois vai ao banco de novo. E gravação nunca lê dado de antes
// dela: qualquer escrita esvazia a lista ao começar e ao terminar.
// Sem import de propósito: roda em Node (leituraUnica.test.mjs).

const LEITURA_RPC = /\/rest\/v1\/rpc\/(get|is)_[a-z0-9_]+$/;
const JUNTA_ATE_MS = 3000; // pedido travado há mais tempo que isto não segura quem chega (a tela tenta de novo)
const FOLGA_CANCELAR_MS = 300; // todos desistiram: espera este tanto, porque a tela costuma pedir igual em seguida

function caminho(url) {
  const i = url.indexOf("?");
  return i < 0 ? url : url.slice(0, i);
}

/** GET de tabela ou RPC de leitura (get_/is_). O resto conta como escrita. */
export function ehLeitura(url, metodo) {
  const c = caminho(url);
  if (!c.includes("/rest/v1/")) return false;
  if (metodo === "GET") return true;
  return metodo === "POST" && LEITURA_RPC.test(c);
}

function podeGravar(url, metodo) {
  return metodo !== "GET" && metodo !== "HEAD" && /\/(rest|functions)\/v1\//.test(url);
}

function erroDeCancelamento() {
  return new DOMException("Aborted", "AbortError");
}

export function criarLeituraUnica(buscar, { agora = Date.now } = {}) {
  const emAndamento = new Map();

  function entrar(item, signal) {
    return new Promise((resolve, reject) => {
      const quem = { resolve, reject, ativo: true };
      item.quem.push(quem);
      if (!signal) return;
      signal.addEventListener("abort", () => {
        if (!quem.ativo) return;
        quem.ativo = false;
        reject(erroDeCancelamento());
        if (item.quem.some((q) => q.ativo)) return;
        if (item.respondeu) { item.controle.abort(); return; }
        setTimeout(() => {
          if (!item.quem.some((q) => q.ativo)) item.controle.abort();
        }, FOLGA_CANCELAR_MS);
      }, { once: true });
    });
  }

  function tirar(chave, item) {
    if (emAndamento.get(chave) === item) emAndamento.delete(chave);
  }

  return async function leituraUnica(entrada, opcoes = {}) {
    const url = typeof entrada === "string" ? entrada : entrada?.url || String(entrada);
    const metodo = String(opcoes.method || "GET").toUpperCase();

    if (!ehLeitura(url, metodo)) {
      if (!podeGravar(url, metodo)) return buscar(entrada, opcoes);
      emAndamento.clear();
      try {
        return await buscar(entrada, opcoes);
      } finally {
        emAndamento.clear();
      }
    }

    const { signal, ...resto } = opcoes;
    if (signal?.aborted) throw erroDeCancelamento();
    // Os cabeçalhos entram na chave: a sessão (Authorization) e a página pedida (Range) mudam a resposta.
    const cabecalhos = JSON.stringify([...new Headers(opcoes.headers || {})].sort());
    const chave = `${metodo} ${url} ${cabecalhos} ${typeof opcoes.body === "string" ? opcoes.body : ""}`;
    const igual = emAndamento.get(chave);
    if (igual && !igual.controle.signal.aborted && agora() - igual.inicio < JUNTA_ATE_MS) return entrar(igual, signal);

    const item = { quem: [], controle: new AbortController(), inicio: agora(), respondeu: false };
    emAndamento.set(chave, item);
    const minha = entrar(item, signal);
    buscar(entrada, { ...resto, signal: item.controle.signal }).then(
      (resposta) => {
        item.respondeu = true;
        tirar(chave, item);
        const ativos = item.quem.filter((q) => q.ativo);
        // Cópias antes de alguém ler o corpo; o último fica com a original.
        const respostas = ativos.map((_, i) => (i === ativos.length - 1 ? resposta : resposta.clone()));
        ativos.forEach((q, i) => q.resolve(respostas[i]));
      },
      (erro) => {
        tirar(chave, item);
        item.quem.filter((q) => q.ativo).forEach((q) => q.reject(erro));
      }
    );
    return minha;
  };
}
