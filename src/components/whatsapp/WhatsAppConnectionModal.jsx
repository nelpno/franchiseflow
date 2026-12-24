// Janela do QR Code do robô (refeita em 24/12/2026): o código grande, três passos e a conferência automática. A
// pessoa está com o celular na mão, então a janela percebe sozinha quando conectou e avisa quando o código venceu.
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO } from "@/components/shared/adminUi";

const PASSOS = [
  "Abra o WhatsApp da unidade no celular.",
  "Toque em Menu ou Configurações, depois em Aparelhos conectados.",
  "Toque em Conectar um aparelho e aponte a câmera para o código.",
];

function Situacao({ icone, tom, titulo, children }) {
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
      <span className={`flex h-16 w-16 items-center justify-center rounded-2xl ${tom}`}>
        <MaterialIcon icon={icone} size={36} aria-hidden="true" />
      </span>
      <p className="font-plus-jakarta text-lg font-bold text-ink">{titulo}</p>
      <p className="max-w-xs text-sm leading-relaxed text-ink-2">{children}</p>
    </div>
  );
}

export default function WhatsAppConnectionModal({ isOpen, onClose, qrCode, status, onCheckStatus, isCheckingStatus, onGerar, gerando }) {
  const [imagemFalhou, setImagemFalhou] = useState(false);
  const imagem = typeof qrCode === "string" && qrCode.trim() && !["null", "undefined"].includes(qrCode)
    ? (qrCode.startsWith("data:") ? qrCode : `data:image/png;base64,${qrCode}`)
    : null;
  const conectado = status === "connected";
  const semCodigo = !conectado && (status === "venceu" || !imagem || imagemFalhou);

  return (
    <Dialog open={isOpen} onOpenChange={(aberto) => { if (!aberto) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-plus-jakarta text-lg font-bold leading-snug text-ink">Conectar o WhatsApp</DialogTitle>
        </DialogHeader>

        {conectado && (
          <>
            <Situacao icone="check_circle" tom="bg-ok-soft text-ok-ink" titulo="WhatsApp conectado">
              O robô já responde os clientes. Para ver funcionando, peça para outra pessoa mandar um “oi” para a unidade.
            </Situacao>
            <button type="button" onClick={onClose} className={`${BTN_PRIMARIO} min-h-11 w-full`}>Pronto</button>
          </>
        )}

        {semCodigo && (
          <>
            <Situacao icone="qr_code_2" tom="bg-warn-soft text-warn-ink" titulo={status === "venceu" ? "O código venceu" : "O código não apareceu"}>
              Ele vale uns 2 minutos. Deixe o celular aberto em Aparelhos conectados e gere outro.
            </Situacao>
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <button type="button" onClick={onGerar} disabled={gerando} className={`${BTN_PRIMARIO} min-h-11 flex-1`}>{gerando ? "Gerando…" : "Gerar outro"}</button>
              <button type="button" onClick={onClose} className={`${BTN_SECUNDARIO} min-h-11 flex-1`}>Fechar</button>
            </div>
          </>
        )}

        {!conectado && !semCodigo && (
          <>
            <div className="mx-auto rounded-2xl border border-surface-line bg-white p-3">
              <img src={imagem} alt="QR Code para conectar o WhatsApp" onError={() => setImagemFalhou(true)} className="h-60 w-60 max-w-full [image-rendering:pixelated]" />
            </div>
            <ol className="space-y-2.5">
              {PASSOS.map((p, i) => (
                <li key={p} className="flex items-start gap-3 text-sm leading-relaxed text-ink">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold tabular-nums text-ink-2">{i + 1}</span>
                  {p}
                </li>
              ))}
            </ol>
            <p className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm text-ink-2" role="status">
              <MaterialIcon icon="sync" size={18} className="shrink-0 animate-spin text-ink-3 [animation-duration:2.5s] motion-reduce:animate-none" aria-hidden="true" />
              Esta janela percebe sozinha quando conectar.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <button type="button" onClick={onCheckStatus} disabled={isCheckingStatus} className={`${BTN_PRIMARIO} min-h-11 flex-1`}>{isCheckingStatus ? "Conferindo…" : "Já li o código"}</button>
              <button type="button" onClick={onClose} className={`${BTN_SECUNDARIO} min-h-11 flex-1`}>Fechar</button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
