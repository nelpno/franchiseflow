import { useState, useRef } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";
import { supabase } from "@/api/supabaseClient";
import { toast } from "sonner";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import GerarCardapioDialog from "@/components/vendedor/GerarCardapioDialog";

/**
 * Upload de imagem do catálogo para Supabase Storage.
 * Salva no bucket "catalog-images" (público), sempre em <unidade>/catalogo.jpg: o robô monta esse caminho sozinho
 * (n8n-bot.md), então a imagem nova já vale assim que sobe. Por isso `onChange` grava na hora e não há "Tirar"
 * (esvaziar o campo não fazia o robô parar de mandar; 24/12/2026).
 * Aceita JPG, PNG, WebP — converte para JPG antes do upload (compatibilidade n8n).
 * Max 10MB antes da conversão.
 */

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const MAX_DIMENSION = 1600; // WhatsApp não precisa mais que isso

function convertToJpeg(file, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;

      // Redimensionar se maior que MAX_DIMENSION
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      // Fundo branco (PNG com transparência ficaria preto)
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Falha na conversão da imagem"));
          resolve(new File([blob], "catalogo.jpg", { type: "image/jpeg" }));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível carregar a imagem"));
    };
    img.src = objectUrl;
  });
}

export default function CatalogUpload({ value, onChange, franchiseId }) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStep, setUploadStep] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [gerarAberto, setGerarAberto] = useState(false);
  const inputRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return false;

    // Validate — aceita JPG, PNG, WebP (converte para JPG antes do upload)
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Use imagens JPG, PNG ou WebP.");
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Imagem muito grande: o limite é 10 MB.");
      return false;
    }

    setIsUploading(true);
    try {
      // Só converter se não for JPG ou se for muito grande (> 1MB precisa resize)
      let uploadFile = file;
      const needsConversion = file.type !== "image/jpeg" || file.size > 1024 * 1024;
      if (needsConversion) {
        setUploadStep("Preparando a imagem…");
        uploadFile = await convertToJpeg(file);
      }

      const fileName = `${franchiseId || "default"}/catalogo.jpg`;

      const doUpload = () => {
        const uploadPromise = supabase.storage
          .from("catalog-images")
          .upload(fileName, uploadFile, { upsert: true, contentType: "image/jpeg" });
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), 45000)
        );
        return Promise.race([uploadPromise, timeoutPromise]);
      };

      // Primeira tentativa
      setUploadStep("Enviando…");
      let result = await doUpload();

      // Retry automático em caso de timeout ou erro de rede
      if (result?.error || result instanceof Error) {
        setUploadStep("Tentando de novo…");
        result = await doUpload();
      }

      if (result?.error) throw result.error;

      // Get public URL
      const { data } = supabase.storage
        .from("catalog-images")
        .getPublicUrl(fileName);

      // Add cache buster to force refresh
      const publicUrl = `${data.publicUrl}?t=${Date.now()}`;
      await onChange(publicUrl);
      toast.success("Pronto: o robô já manda esta imagem.");
      return true;
    } catch (error) {
      console.error("Erro no upload:", error);
      if (error.message === "timeout") {
        toast.error("Demorou demais para enviar. Confira a internet e tente de novo.");
      } else if (error.statusCode === 404 || error.message?.includes("not found")) {
        toast.error("Não deu para guardar a imagem. Fale com o suporte.");
      } else if (error.statusCode === 403 || error.message?.includes("policy")) {
        toast.error("Sem permissão para enviar a imagem. Fale com o suporte.");
      } else {
        toast.error(safeErrorMessage(error, "Não deu para enviar a imagem. Tente de novo."));
      }
      return false;
    } finally {
      setIsUploading(false);
      setUploadStep("");
      // Reset input so same file can be re-selected
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    handleFile(file);
  };

  // Arrastar uma imagem para qualquer ponto do bloco também vale (computador).
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`space-y-4 rounded-xl ${dragOver ? "outline-dashed outline-2 outline-offset-4 outline-brand" : ""}`}
    >
      <p className="text-sm leading-relaxed text-ink-2">
        É a imagem que o robô manda quando o cliente pede o cardápio.{" "}
        {value ? "Mudou preço ou produto no Estoque? Gere de novo." : "O app monta a arte com os produtos e os preços do seu Estoque."}
      </p>
      {value && (
        <a href={value} target="_blank" rel="noopener noreferrer" title="Abrir em tamanho cheio"
          className="block overflow-hidden rounded-xl border border-surface-line bg-surface-2">
          {/* 19/11/2026: tocar na imagem abre em tamanho cheio (era toque sem resposta) */}
          <img src={value} alt="Cardápio que o robô manda" className="mx-auto max-h-80 w-auto max-w-full cursor-zoom-in object-contain" />
        </a>
      )}
      {/* Gerar cardápio (12/11/2026): monta a imagem com os produtos e preços do Estoque; o Canva saiu em 29/11/2026 (link pedia acesso; arte própria = Enviar) */}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setGerarAberto(true)} disabled={isUploading} className={`${BTN_PRIMARIO} min-h-11`}>
          <MaterialIcon icon="auto_awesome" size={18} aria-hidden="true" />
          Gerar cardápio
        </button>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={isUploading} className={`${BTN_SECUNDARIO} min-h-11`}>
          <MaterialIcon icon="upload" size={18} aria-hidden="true" />
          {isUploading ? uploadStep || "Enviando…" : value ? "Enviar outra" : "Enviar a minha"}
        </button>
      </div>
      <GerarCardapioDialog open={gerarAberto} onOpenChange={setGerarAberto} franchiseId={franchiseId} onUsar={handleFile} />
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleFile(e.target.files[0])} />
    </div>
  );
}
