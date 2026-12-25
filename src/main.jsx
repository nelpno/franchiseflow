import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/fontes.css'
import '@/index.css'
import '@/lib/instalarApp' // ouve o convite de instalar (Android) desde a largada: ele vem uma vez só, antes de a tela abrir
import { aquecerUnidades } from '@/lib/aquecer'
import { telaDaLargada } from '@/lib/telaDaLargada'
import { baixarTela, estaAdiantando } from '@/lib/telas'
import { recarregarSeVersaoVelha } from '@/lib/versaoVelha'

// Vite avisa antes de o erro chegar à tela quando um chunk pré-carregado sumiu (deploy novo).
window.addEventListener('vite:preloadError', (e) => {
  if (estaAdiantando()) return;
  if (recarregarSeVersaoVelha(e.payload || 'dynamically imported module')) e.preventDefault();
});

// A tela pedida e a lista de unidades saem já, junto com o perfil, em vez de uma depois da outra.
telaDaLargada(window.location.pathname, window.localStorage).forEach(baixarTela);
aquecerUnidades();
// As letras também: chegam enquanto o perfil não veio, antes de haver texto para trocar de fonte na frente da pessoa.
['1em Inter', '1em "Plus Jakarta Sans"', '1em "Material Symbols Outlined"'].forEach((f) => document.fonts?.load(f).catch(() => {}));

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
