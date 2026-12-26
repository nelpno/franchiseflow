import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

// Chrome abaixo do 108 e Safari abaixo do 15.4 não conhecem dvh/svh/lvh e jogam a linha fora: a janela
// "Nova venda" ficava sem altura máxima, passava da tela e não rolava (tablet antigo, 26/12/2026).
// Cada medida dessas sai com a mesma em vh logo antes; navegador novo continua usando a dvh.
const alturaParaNavegadorAntigo = () => ({
  postcssPlugin: 'altura-para-navegador-antigo',
  OnceExit(root) {
    const novas = /(\d)[dsl]vh\b/g
    root.walkDecls((d) => {
      if (d.value.search(novas) !== -1) d.cloneBefore({ value: d.value.replace(novas, '$1vh') })
    })
  },
})
alturaParaNavegadorAntigo.postcss = true

export default {
  plugins: [
    tailwindcss(),
    autoprefixer(),
    alturaParaNavegadorAntigo(),
  ],
}
