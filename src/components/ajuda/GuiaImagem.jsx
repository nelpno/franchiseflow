import { useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { focoDoDestaque, posicaoDoCorte } from "@/lib/guiasAjuda";

// A foto do passo (tela de celular, alta) aparece recortada em volta do que está marcado, e o toque abre inteira.
// 30 dias de uso: a foto era o que mais recebia toque sem resposta.

const CAIXA = 0.75; // altura / largura do recorte
const medidas = new Map(); // src -> { razao, foco }: não refaz a leitura ao voltar ao guia

function medir(img) {
  const { naturalWidth: w, naturalHeight: h } = img;
  const razao = h / w;
  if (razao <= CAIXA) return { razao, foco: null };
  try {
    const tela = document.createElement("canvas");
    tela.width = w;
    tela.height = h;
    const ctx = tela.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return { razao, foco: focoDoDestaque(ctx.getImageData(0, 0, w, h).data, w, h) };
  } catch {
    return { razao, foco: null }; // sem canvas, mostra o alto da foto
  }
}

export default function GuiaImagem({ src, alt, onAmpliar }) {
  const [medida, setMedida] = useState(() => medidas.get(src) || null);
  const carregou = (e) => {
    if (medidas.has(src)) return setMedida(medidas.get(src));
    const m = medir(e.currentTarget);
    medidas.set(src, m);
    setMedida(m);
  };
  const razao = medida?.razao ?? CAIXA;
  const corte = `${(posicaoDoCorte(medida?.foco, razao, CAIXA) * 100).toFixed(1)}%`;

  return (
    <button
      type="button"
      onClick={onAmpliar}
      aria-label={`Ampliar a foto. ${alt}`}
      className="group relative mt-3 block w-full max-w-sm cursor-zoom-in overflow-hidden rounded-xl border border-surface-line bg-surface-2 touch-manipulation md:mt-0 md:w-72 md:shrink-0"
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        onLoad={carregou}
        style={{ aspectRatio: 1 / Math.min(razao, CAIXA), objectPosition: `50% ${corte}` }}
        className="block w-full object-cover"
      />
      <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-ink/80 px-2.5 py-1 text-xs font-semibold text-white group-hover:bg-ink">
        <MaterialIcon icon="search" size={14} aria-hidden="true" />
        Ampliar
      </span>
    </button>
  );
}
