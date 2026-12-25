// Que tela a pessoa vai ver nesta abertura, antes de o perfil chegar: o main.jsx já baixa o pedaço dela.
// Errou? Só baixou um pedaço à toa: quem decide a tela é o App.jsx.
export function telaDaLargada(caminho, armazem) {
  let dentro = false;
  let papel = null;
  try {
    for (let i = 0; i < armazem.length; i += 1) if (/^sb-.+-auth-token$/.test(armazem.key(i))) dentro = true;
    papel = armazem.getItem('ff:papel');
  } catch { /* armazenamento bloqueado */ }
  const rota = caminho.split('/')[1] || '';
  if (rota === 'set-password') return ['SetPassword'];
  if (!dentro || /^login$/.test(rota)) return ['Login'];
  if (!rota && (papel === 'customer_success' || papel === 'manager')) return ['CustomerSuccess'];
  if (rota && rota !== 'Dashboard') return [rota];
  if (!papel) return ['Dashboard'];
  return ['Dashboard', papel === 'franchisee' ? 'FranchiseeDashboard' : 'AdminHoje'];
}
