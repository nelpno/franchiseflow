// Rotas do app: "/<nome>" abre a tela de mesmo nome (os arquivos ficam em src/lib/telas.js, baixados sob demanda).
// Quem pode abrir cada uma é decidido em src/App.jsx; o que aparece no menu, em src/lib/menuApp.js.
import Layout from './Layout.jsx';
import { tela } from '@/lib/telas';

const ROTAS = [
  'CanaisVenda',
  'CardapioDigital',
  'CustomerSuccess',
  'Dashboard',
  'Financeiro',
  'FranchiseSettings',
  'Franchises',
  'Gestao',
  'Marketing',
  'MinhaLoja',
  'MyContacts',
  'Onboarding',
  'Pagamentos',
  'PurchaseOrders',
  'Tutoriais',
  'Unidade',
  'Unidades',
  'Vendas',
];

export const pagesConfig = {
  mainPage: 'Dashboard',
  Pages: Object.fromEntries(ROTAS.map((nome) => [nome, tela(nome)])),
  Layout,
};
