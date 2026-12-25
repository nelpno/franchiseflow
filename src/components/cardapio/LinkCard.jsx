// Cartão do link da página "Cardápio digital": ligar, divulgar e saber para onde o pedido vai (ESPEC do cardápio  4.2 e  4.8).
// 24/12/2026: copiar o link é o que mais se faz aqui (270 vezes em 30 dias), então é o único botão cheio; ver o cardápio
// (191) e o QR (25) vão lado a lado. O link também copia ao toque.
// 10f (rede aberta): ligar só com o checklist do banco em dia (ChecklistCard); o link nasce sozinho do nome da unidade.
import { useRef, useState } from "react";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, H3_CARTAO, TOM_CHEGADA } from "@/components/shared/adminUi";
import { frasePedidoDestino, itensDoChecklist, linkMeuRobo, linkSemProtocolo, linksDoCardapio, podeLigarCardapio } from "@/lib/cardapioDigital";
import { copiarTexto as copiar } from "@/lib/copiarTexto";
import { registrarEvento } from "@/lib/telemetria";
import ChecklistCard from "./ChecklistCard";
import { BotaoChave } from "./Interruptor";

/** O link com o ponto de quebra depois da barra: "pedido.maximassas.com.br/" + "sao-jose-do-rio-preto/". */
function LinkEmDuasLinhas({ texto }) {
  const i = String(texto || "").indexOf("/") + 1;
  if (!i) return texto;
  return <>{texto.slice(0, i)}<wbr />{texto.slice(i)}</>;
}

// 10l: para onde vai o pedido. No celular da dona o robô não vê: vira aviso com o caminho para conectar.
function PedidoDestino({ painel, emDia }) {
  const f = frasePedidoDestino(painel);
  if (!f) return null;
  const frase = <>{f.texto}, <span className="whitespace-nowrap">{f.tel}</span></>;
  if (f.tom === "warn") {
    return (
      <div className="overflow-hidden rounded-xl border border-surface-line" data-pedido-destino>
        <AvisoLinha tom="atencao" icone="smartphone" titulo={frase} detalhe={f.detalhe} acao="Conectar" to={linkMeuRobo()} />
      </div>
    );
  }
  return (
    <p className="flex items-start gap-2 text-sm leading-relaxed text-ink-2" data-pedido-destino>
      <MaterialIcon icon="check_circle" size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
      <span className="min-w-0">{emDia && <strong className="font-semibold text-ink">Tudo em dia. </strong>}{frase}.</span>
    </p>
  );
}

// Tocou em ligar com item vermelho: não vai ao servidor; leva ao 1º item que falta e conta o motivo (telemetria na página)
function useRecusa(itens, onRecusado) {
  const refTrava = useRef(null);
  const recusar = () => {
    const travas = itens.filter((i) => i.estado === "trava");
    onRecusado?.(travas.map((i) => i.id));
    toast.error(travas.length === 1 ? `Para ligar, falta: ${travas[0].titulo}.` : `Para ligar, faltam ${travas.length} itens.`);
    refTrava.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    refTrava.current?.focus?.({ preventScroll: true });
  };
  return { refTrava, recusar };
}

export function PrimeiroUsoCard({ painel, ligando, onLigar, onRecusado, onUsarRobo, salvandoRobo }) {
  const itens = itensDoChecklist(painel);
  const pode = podeLigarCardapio(painel);
  const faltam = itens.filter((i) => i.estado === "trava").length;
  const link = linkSemProtocolo(painel?.url || painel?.url_sugerida);
  const { refTrava, recusar } = useRecusa(itens, onRecusado);
  return (
    <section className={`${TOM_CHEGADA} space-y-4`} aria-labelledby="cardapio-chegada">
      <div>
        <h2 id="cardapio-chegada" className={H3_CARTAO}>
          {pode ? "Seu cardápio está pronto para ligar" : faltam === 1 ? "Falta 1 item para ligar" : `Faltam ${faltam} itens para ligar`}
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          {pode ? "Mais de 50 unidades já recebem pedido por ele." : "Toque em cada um, arrume e volte aqui. A lista se atualiza sozinha."}
        </p>
      </div>
      <ChecklistCard itens={itens} nomeUnidade={painel?.nome} refItem={refTrava} onUsarRobo={onUsarRobo} salvandoRobo={salvandoRobo} />
      {link && (
        <p className="text-sm leading-relaxed text-ink-2">
          {painel?.url ? "Seu link: " : "Seu link vai ser "}
          <span className="font-semibold text-ink [overflow-wrap:anywhere]"><LinkEmDuasLinhas texto={link} /></span>
        </p>
      )}
      <button type="button" className={`${BTN_PRIMARIO} min-h-12 w-full sm:w-auto sm:px-8 ${pode ? "" : "opacity-50"}`}
        aria-disabled={!pode || undefined} disabled={ligando} onClick={() => (pode ? onLigar(true) : recusar())}>
        <MaterialIcon icon="storefront" size={18} aria-hidden="true" />
        {ligando ? "Ligando…" : "Ligar o cardápio"}
      </button>
    </section>
  );
}

export default function LinkCard({ painel, emDia, ligando, onLigar, onRecusado, onUsarRobo, salvandoRobo, faltaBio, onBio, marcandoBio }) {
  const [qr, setQr] = useState(null); // dataURL do QR aberto no diálogo
  const [gerandoQr, setGerandoQr] = useState(false);
  const links = linksDoCardapio(painel?.url);
  const ativo = !!painel?.ativo;
  const nomeArquivo = `cardapio-${painel?.slug || "unidade"}-qr.png`;
  // em pausa: religar também pede o checklist em dia (o servidor recusa igual)
  const itens = itensDoChecklist(painel);
  const travas = itens.filter((i) => i.estado === "trava");
  const pode = podeLigarCardapio(painel);
  const { refTrava, recusar } = useRecusa(itens, onRecusado);
  const mudar = (v) => (v && !ativo && !pode ? recusar() : onLigar(v));

  const copiarLink = async () => {
    if (!links) return;
    if (await copiar(links.divulgar)) {
      toast.success("Link copiado. Cole na bio do Instagram e no perfil do Google.");
      registrarEvento("cardapio_link_copiado");
    } else {
      toast.error("Não deu para copiar. Toque e segure no link para copiar.");
    }
  };

  const baixar = (dataUrl) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const baixarQr = async () => {
    if (!links || gerandoQr) return;
    setGerandoQr(true);
    try {
      const QRCode = (await import("qrcode")).default;
      const dataUrl = await QRCode.toDataURL(links.qr, { errorCorrectionLevel: "M", width: 1024, margin: 2 });
      baixar(dataUrl);
      setQr(dataUrl);
      registrarEvento("cardapio_qr_baixado");
    } catch {
      toast.error("Não deu para gerar o QR. Tente de novo.");
    } finally {
      setGerandoQr(false);
    }
  };

  return (
    <section className={`${CARTAO} flex flex-col gap-4`} aria-labelledby="cardapio-link">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ativo ? "bg-ok-soft text-ok-ink" : "bg-warn-soft text-warn-ink"}`}>
          <MaterialIcon icon="storefront" size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <h2 id="cardapio-link" className={`${H3_CARTAO} leading-snug`}>{ativo ? "Cardápio no ar" : "Cardápio em pausa"}</h2>
            <label className="-my-1.5 -mr-1 inline-flex min-h-11 shrink-0 cursor-pointer items-center pl-1 pr-1">
              <BotaoChave checked={ativo} disabled={ligando} onCheckedChange={mudar}
                ariaLabel={ativo ? "Cardápio ligado. Tocar desliga" : "Cardápio desligado. Tocar liga"} />
            </label>
          </div>
          {links && (
            <button type="button" onClick={copiarLink} aria-label={`Copiar o link ${links.semProtocolo}`}
              className="-my-1 block max-w-full py-1 text-left text-sm font-medium leading-snug text-ink-2 [overflow-wrap:anywhere] active:text-brand-dark md:hover:underline">
              <LinkEmDuasLinhas texto={links.semProtocolo} />
            </button>
          )}
        </div>
      </div>

      {painel?.chave_ligada === false && (
        <p className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm leading-relaxed text-warn-ink">
          A Maxi pausou o cardápio desta unidade: a página fica em pausa e o robô não manda o link, mesmo ligado aqui.
        </p>
      )}
      {!ativo && (
        <p className="text-sm leading-relaxed text-ink-2">
          Quem abre o link vê que está em pausa e pode chamar você no WhatsApp. O robô não manda o link.
        </p>
      )}
      {!ativo && travas.length > 0 && (
        <ChecklistCard itens={travas} nomeUnidade={painel?.nome} refItem={refTrava} onUsarRobo={onUsarRobo} salvandoRobo={salvandoRobo} />
      )}

      {/* 25/12/2026: estava em "Antes de divulgar", no meio da tela (25 unidades sem o link na bio; quem pôs recebe pedido de
          cliente novo por lá). Fica junto do botão que copia o link já marcado como bio, e some quando ela põe. */}
      {ativo && links && faltaBio && (
        <div className="flex items-center gap-3 rounded-xl bg-brand-soft py-2 pl-3 pr-2" data-falta-bio>
          <p className="min-w-0 flex-1 text-sm leading-snug text-ink">Cole o link na bio do Instagram: quase todo pedido de lá é de cliente novo.</p>
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11 shrink-0 !px-3`} onClick={onBio} disabled={marcandoBio}>
            {marcandoBio ? "Salvando…" : "Já coloquei"}
          </button>
        </div>
      )}

      {links ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ativo ? (
            <button type="button" className={`${BTN_PRIMARIO} col-span-2 min-h-11 sm:col-span-1`} onClick={copiarLink}>
              <MaterialIcon icon="content_copy" size={18} aria-hidden="true" />
              Copiar link
            </button>
          ) : (
            <button type="button" className={`${BTN_PRIMARIO} col-span-2 min-h-11 sm:col-span-1 ${pode ? "" : "opacity-50"}`} aria-disabled={!pode || undefined}
              disabled={ligando} onClick={() => mudar(true)}>
              {ligando ? "Ligando…" : "Ligar o cardápio"}
            </button>
          )}
          <a className={`${BTN_SECUNDARIO} min-h-11 whitespace-nowrap !px-2`} href={links.teste} target="_blank" rel="noopener noreferrer"
            onClick={() => registrarEvento("cardapio_ver_cliente")}>
            <MaterialIcon icon="visibility" size={18} aria-hidden="true" />
            Ver cardápio
          </a>
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11 whitespace-nowrap !px-2`} onClick={baixarQr} disabled={gerandoQr}>
            <MaterialIcon icon="qr_code_2" size={18} aria-hidden="true" />
            {gerandoQr ? "Gerando…" : "Baixar QR"}
          </button>
        </div>
      ) : (
        <p className="text-sm text-ink-2">O link aparece aqui quando você ligar o cardápio.</p>
      )}

      {links && (
        <a href={links.preparo} target="_blank" rel="noopener noreferrer" onClick={() => registrarEvento("cardapio_preparo_aberto")}
          className="-mx-4 flex min-h-14 items-center gap-3 border-y border-surface-line px-4 py-2 transition-colors active:bg-surface sm:-mx-5 sm:px-5 md:hover:bg-surface">
          <MaterialIcon icon="menu_book" size={22} className="w-10 shrink-0 text-center text-ink-2" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold leading-snug text-ink">Modo de preparo</span>
            <span className="block text-sm leading-snug text-ink-2">Com o seu WhatsApp, para mandar ou imprimir</span>
          </span>
          <MaterialIcon icon="open_in_new" size={18} className="shrink-0 text-ink-3" aria-hidden="true" />
        </a>
      )}
      <PedidoDestino painel={painel} emDia={ativo && emDia} />

      <Dialog open={!!qr} onOpenChange={(v) => { if (!v) setQr(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle>QR do cardápio</DialogTitle>
            <DialogDescription>Já baixou neste aparelho. Imprima com pelo menos 3 cm.</DialogDescription>
          </DialogHeader>
          {qr && (
            <button type="button" onClick={() => baixar(qr)} className="mx-auto rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40" aria-label="Baixar o QR de novo">
              <img src={qr} alt="QR que abre o cardápio da unidade" width={208} height={208} className="h-52 w-52" />
            </button>
          )}
          <button type="button" className={`${BTN_SECUNDARIO} min-h-11 w-full`} onClick={() => qr && baixar(qr)}>
            <MaterialIcon icon="download" size={18} aria-hidden="true" />
            Baixar de novo
          </button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
