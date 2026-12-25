// Quem entra em cada unidade e em que pé está o convite. Puro: `node src/lib/acessosUnidade.test.mjs`.
import { casaPessoa } from "./busca.js";

const temUnidade = (u, f) => {
  const ids = u.managed_franchise_ids || [];
  return ids.includes(f.id) || ids.includes(f.evolution_instance_id);
};

/** Franqueada primeiro. */
export const usuariosDaUnidade = (users, franchise) =>
  (users || []).filter((u) => temUnidade(u, franchise)).sort((a, b) => (b.role === "franchisee") - (a.role === "franchisee"));

/** Contas que já existem e ainda não entram nesta unidade (administrador já vê todas). */
export function contasParaLigar(users, franchise, termo) {
  if (String(termo || "").trim().length < 2) return [];
  return (users || [])
    .filter((u) => u.role === "franchisee" && !temUnidade(u, franchise) && casaPessoa({ nome: [u.full_name, u.email].filter(Boolean) }, termo))
    .slice(0, 6);
}

/** Convite que ninguém abriu: mandou o e-mail e a pessoa ainda não criou a senha. */
export const conviteParado = (c) => !!c?.email && !c.conta_criada_em && !c.primeiro_pedido_em;

/** Põe o convite em cada linha da lista de unidades (é o que o filtro "Convite sem resposta" olha). */
export function comConvites(rows, convites) {
  const porUnidade = new Map((convites || []).map((c) => [c.franchise_id, c]));
  return rows.map((r) => ({ ...r, convite_parado: conviteParado(porUnidade.get(r.franchise_id)) }));
}
