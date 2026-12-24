// O estado do WhatsApp do robô no alto do Meu robô (24/12/2026): uma linha quando está tudo certo, um aviso com o
// botão quando não está. A linha confere de novo ao tocar.
import { format } from "date-fns";
import AvisoLinha from "@/components/shared/AvisoLinha";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, LISTA } from "@/components/shared/adminUi";

export default function ConexaoWhatsApp({ status, conferindo, gerando, conferidoEm, onConferir, onGerar }) {
  if (status === "connected") {
    return (
      <div className={LISTA}>
        <AvisoLinha
          tom="ok" icone="check_circle" titulo="WhatsApp conectado"
          detalhe={conferindo ? "Conferindo agora…" : `O robô está recebendo as mensagens.${conferidoEm ? ` Conferido às ${format(conferidoEm, "HH:mm")}.` : ""}`}
          acao="Conferir" onClick={onConferir}
        />
      </div>
    );
  }
  if (conferindo && !conferidoEm) {
    return (
      <div className={LISTA} role="status">
        <AvisoLinha tom="neutro" icone="sync" titulo="Conferindo o WhatsApp…" detalhe="Leva alguns segundos." />
      </div>
    );
  }
  const faltaLer = status === "pending_qr";
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-brand/20 bg-brand-soft p-4 sm:flex-row sm:items-center sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand">
          <MaterialIcon icon={faltaLer ? "qr_code_2" : "phone_disabled"} size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-ink">{faltaLer ? "Falta ler o QR Code" : "WhatsApp desconectado"}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-2">
            {conferindo ? "Conferindo agora…" : "O robô não responde ninguém até você ler o QR Code."}{" "}
            {!conferindo && (
              <button type="button" onClick={onConferir} className="-my-2 inline-flex min-h-10 items-center font-semibold text-brand-dark underline underline-offset-2">
                Conferir de novo
              </button>
            )}
          </p>
        </div>
      </div>
      <button type="button" onClick={onGerar} disabled={gerando} className={`${BTN_PRIMARIO} min-h-11 shrink-0`}>
        <MaterialIcon icon="qr_code_2" size={20} aria-hidden="true" />
        {gerando ? "Gerando…" : "Gerar QR Code"}
      </button>
    </div>
  );
}
