// Adianta o que a abertura vai pedir de qualquer jeito, em vez de esperar em fila (24/12/2026).
// Antes: baixar o app → perfil → lista de unidades → dados da tela. Agora a lista de unidades sai junto com o perfil.
import { supabase } from '@/api/supabaseClient';
import { listarFranquias } from '@/lib/franchisesCache';

// Só o cargo (franchisee, admin...), para saber o que adiantar na próxima abertura. Não decide acesso a nada:
// quem libera tela é o perfil do banco (AuthContext) e quem libera dado é o RLS.
const CHAVE_PAPEL = 'ff:papel';

export function guardarPapel(papel) {
  try { localStorage.setItem(CHAVE_PAPEL, papel); } catch { /* storage bloqueado */ }
}

export function papelGuardado() {
  try { return localStorage.getItem(CHAVE_PAPEL); } catch { return null; }
}

/** Chamado uma vez, na largada (main.jsx). A lista fica no cache de 1 minuto que o Layout e as telas já usam. */
export async function aquecerUnidades() {
  if (papelGuardado() !== 'franchisee') return; // a equipe só usa a lista em algumas telas
  try {
    // Sem sessão válida o banco responde lista vazia, e ela ficaria no cache: só pede com a pessoa dentro.
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) await listarFranquias();
  } catch {
    /* o Layout pede de novo e trata o erro */
  }
}

const PROXIMAS = {
  franchisee: ['Dashboard', 'FranchiseeDashboard', 'Vendas', 'Gestao', 'MyContacts'],
  customer_success: ['CustomerSuccess', 'Unidade', 'Unidades'],
  manager: ['PurchaseOrders', 'Unidades', 'CustomerSuccess'],
  admin: ['Dashboard', 'AdminHoje', 'PurchaseOrders', 'Unidades'],
};

/** Conexão que não é para gastar: economia de dados ligada ou 2G/3G. */
export function conexaoFraca(c = navigator.connection) {
  return !!c && (c.saveData === true || /(^|-)[23]g$/.test(c.effectiveType || ''));
}

/** Com a tela pronta e o aparelho parado, baixa as próximas telas prováveis, uma por vez. Devolve o cancelar. */
export function anteciparTelas(papel, baixarTela) {
  if (conexaoFraca()) return () => {};
  const fila = [...(PROXIMAS[papel] || [])];
  let parou = false;
  const quandoLivre = window.requestIdleCallback
    ? (f) => window.requestIdleCallback(f, { timeout: 5000 })
    : (f) => setTimeout(f, 300);
  const proxima = async () => {
    if (parou || !fila.length) return;
    await baixarTela(fila.shift());
    quandoLivre(proxima);
  };
  const espera = setTimeout(() => quandoLivre(proxima), 3500);
  return () => { parou = true; clearTimeout(espera); };
}
