// Os pedaços do app: cada tela é baixada quando a pessoa abre (ou antes, com o aparelho parado), e o pacote de
// entrada fica pequeno. Tela nova = uma linha em ARQUIVOS; se for rota, também em src/pages.config.js.
import { lazy } from 'react';

const ARQUIVOS = {
  CanaisVenda: () => import('@/pages/CanaisVenda'),
  CardapioDigital: () => import('@/pages/CardapioDigital'),
  CustomerSuccess: () => import('@/pages/CustomerSuccess'),
  Dashboard: () => import('@/pages/Dashboard'),
  Financeiro: () => import('@/pages/Financeiro'),
  FranchiseSettings: () => import('@/pages/FranchiseSettings'),
  Franchises: () => import('@/pages/Franchises'),
  Gestao: () => import('@/pages/Gestao'),
  Login: () => import('@/pages/Login'),
  Marketing: () => import('@/pages/Marketing'),
  MinhaLoja: () => import('@/pages/MinhaLoja'),
  MyContacts: () => import('@/pages/MyContacts'),
  Onboarding: () => import('@/pages/Onboarding'),
  Pagamentos: () => import('@/pages/Pagamentos'),
  PurchaseOrders: () => import('@/pages/PurchaseOrders'),
  SetPassword: () => import('@/pages/SetPassword'),
  Tutoriais: () => import('@/pages/Tutoriais'),
  Unidade: () => import('@/pages/Unidade'),
  Unidades: () => import('@/pages/Unidades'),
  Vendas: () => import('@/pages/Vendas'),
  // As duas metades da Início (src/pages/Dashboard.jsx): cada papel baixa só a sua.
  AdminHoje: () => import('@/components/dashboard/AdminHoje'),
  FranchiseeDashboard: () => import('@/components/dashboard/FranchiseeDashboard'),
};

const baixadas = {};
let adiantando = 0;

/** true enquanto um pedaço é baixado por adiantamento. Se ele sumiu do servidor (deploy no meio), o main.jsx NÃO
 * recarrega a página: a pessoa pode estar digitando uma venda. Quando ela abrir a tela, a regra de sempre vale. */
export function estaAdiantando() {
  return adiantando > 0;
}

/** Baixa o pedaço sem abrir a tela. Falha não faz nada: ao abrir, tenta de novo e aí aparece o erro. */
export async function baixarTela(nome) {
  if (!Object.hasOwn(ARQUIVOS, nome) || baixadas[nome]) return;
  adiantando += 1;
  try {
    baixadas[nome] = await ARQUIVOS[nome]();
  } catch {
    /* sem rede ou versão nova no ar */
  } finally {
    adiantando -= 1;
  }
}

/** Componente da tela. A que já foi baixada abre na mesma pintura, sem piscar o esqueleto: o `then` responde na
 * hora, em vez de no próximo ciclo como uma promessa comum. */
export function tela(nome) {
  return lazy(() => {
    const pronta = baixadas[nome];
    if (pronta) return { then: (ok) => ok(pronta) };
    return ARQUIVOS[nome]().then((m) => { baixadas[nome] = m; return m; });
  });
}
