// Regras puras da lista "Cadastro e convites": o que cada linha mostra, filtros e busca.
// Sem alias "@/": roda em `node src/components/franchises/cadastroLista.test.mjs`.
import { casaPessoa } from "../../lib/busca.js";
import { statusDoConvite } from "../../lib/convitesStatus.js";

/** Nome legível: nome da loja sem "Maxi Massas", ou a cidade. */
export function getDisplayName(franchise) {
  if (!franchise) return "";
  if (franchise.name) {
    const clean = franchise.name.replace(/^Maxi\s*Massas\s*/i, "").trim();
    if (clean) return clean;
  }
  return franchise.city || "";
}

export function usuariosDaUnidade(users, franchise) {
  return users.filter((u) => {
    const ids = u.managed_franchise_ids || [];
    return ids.includes(franchise.id) || ids.includes(franchise.evolution_instance_id);
  });
}

export function montarLinha(franchise, { users, convitesMap, onboardingMap }) {
  const evo = franchise.evolution_instance_id;
  // franqueado primeiro: é o e-mail que a linha mostra
  const vinculados = usuariosDaUnidade(users, franchise)
    .sort((a, b) => (b.role === "franchisee") - (a.role === "franchisee"));
  const convite = convitesMap[evo] || null;
  const ob = onboardingMap[evo] || null;
  const aprovado = ob?.status === "approved";
  const status = statusDoConvite(convite);
  return {
    franchise,
    nome: getDisplayName(franchise),
    vinculados,
    // com tudo certo e a trilha concluída, o convite não é mais assunto
    convite: status && !(status.tom === "ok" && aprovado) ? status : null,
    conviteEmail: convite?.email || "",
    convitePendente: !!convite?.email && !convite.conta_criada_em && !convite.primeiro_pedido_em,
    emPassos: !!ob && !aprovado,
    passos: ob ? (aprovado ? 100 : ob.pct || 0) : null,
    semEmail: vinculados.length === 0,
    teste: !!franchise.is_test,
  };
}

export const FILTROS_CADASTRO = [
  { chave: "todas", rotulo: "Todas", casa: () => true },
  { chave: "convite", rotulo: "Convite pendente", casa: (l) => l.convitePendente },
  { chave: "passos", rotulo: "Em primeiros passos", casa: (l) => l.emPassos },
  { chave: "sem_email", rotulo: "Sem e-mail ligado", casa: (l) => l.semEmail },
];

/** Unidade de teste fica fora da contagem. */
export function contarCadastro(linhas) {
  const reais = linhas.filter((l) => !l.teste);
  return Object.fromEntries(FILTROS_CADASTRO.map((f) => [f.chave, reais.filter(f.casa).length]));
}

export function buscaCasa(linha, termo) {
  const f = linha.franchise;
  const textos = [
    linha.nome, f.name, f.city, f.owner_name, f.billing_email, linha.conviteEmail,
    ...linha.vinculados.flatMap((u) => [u.email, u.full_name]),
  ].filter(Boolean);
  return casaPessoa({ nome: textos, telefone: f.phone_number }, termo);
}

/** Teste só aparece em "Todas" (e na busca); ordem: por nome, teste no fim. */
export function filtrarCadastro(linhas, filtro, termo) {
  const f = FILTROS_CADASTRO.find((x) => x.chave === filtro) || FILTROS_CADASTRO[0];
  return linhas
    .filter((l) => (f.chave === "todas" || !l.teste) && f.casa(l) && buscaCasa(l, termo))
    .sort((a, b) => a.teste - b.teste || a.nome.localeCompare(b.nome, "pt-BR"));
}
