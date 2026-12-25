// Marketing da franqueada (24/12/2026): as artes do mês, a verba do anúncio e o resumo do mês.
// A biblioteca real são pastas do Google Drive, uma por mês (12 em dez/2026). Antes: arte em destaque + verba +
// resumo + busca, 5 filtros de tipo, 2 seletores e os 12 cartões de novo lá embaixo. Agora: a pasta do mês com o
// botão, as que valem o ano todo, e "outros meses" dobrado. Regras em lib/materiaisMarketing.js.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { differenceInDays, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MarketingPaymentSection from "@/components/marketing/MarketingPaymentSection";
import ResumoMesCard from "@/components/marketing/ResumoMesCard";
import PageHeader from "@/components/shared/PageHeader";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import { BTN_PRIMARIO, BTN_SECUNDARIO, H3_CARTAO, LINK_ACAO, LISTA } from "@/components/shared/adminUi";
import { linkWhatsAppMaxi } from "@/lib/contatoMaxi";
import { copiarTexto } from "@/lib/copiarTexto";
import { getYouTubeThumbnail, linkDoMaterial, mesAtualBR, rotuloDoMaterial, separarMateriais } from "@/lib/materiaisMarketing";
import { rolarAte } from "@/lib/rolarAte";
import { safeHref } from "@/lib/safeHref";
import { registrarEvento } from "@/lib/telemetria";

const COR_DO_TIPO = {
  link: "bg-ok-soft text-ok-ink",
  pdf: "bg-warn-soft text-warn-ink",
  video: "bg-brand-soft text-brand-dark",
  image: "bg-brand-gold-soft text-brand-gold-ink",
};

const mesPorExtenso = (chave) => format(parseISO(`${chave}-15`), "MMMM", { locale: ptBR });
const ehNovo = (file) => !!file.created_at && differenceInDays(new Date(), new Date(file.created_at)) <= 7;
const imagemDe = (file, tipo) => (tipo === "image" ? file.file_path : tipo === "video" ? getYouTubeThumbnail(file.file_path) : null);
const abriu = (file) => () => registrarEvento("material_aberto", { detalhe: String(file.title || "").slice(0, 80) });
const link = (file) => ({ href: safeHref(linkDoMaterial(file.file_path)), target: "_blank", rel: "noopener noreferrer", onClick: abriu(file) });

function Miniatura({ file, grande = false }) {
  const r = rotuloDoMaterial(file);
  const img = imagemDe(file, r.tipo);
  const caixa = grande ? "h-12 w-12" : "h-10 w-10";
  if (img) return <img src={img} alt="" loading="lazy" className={`${caixa} shrink-0 rounded-xl border border-surface-line object-cover`} />;
  return (
    <span className={`flex ${caixa} shrink-0 items-center justify-center rounded-xl ${COR_DO_TIPO[r.tipo]}`}>
      <MaterialIcon icon={r.icone} size={grande ? 26 : 22} aria-hidden="true" />
    </span>
  );
}

const Novo = () => <span className="ml-1.5 inline-block rounded-full bg-brand-gold-soft px-2 py-0.5 align-middle text-xs font-bold text-brand-gold-ink">Novo</span>;

// A caixa inteira copia a legenda.
function Legenda({ file }) {
  if (!file.description) return null;
  const copiar = async () => {
    if (!(await copiarTexto(file.description))) return toast.error("Não consegui copiar aqui.");
    registrarEvento("legenda_copiada", { detalhe: String(file.title || "").slice(0, 80) });
    return toast.success("Legenda copiada. Cole na postagem.");
  };
  return (
    <button
      type="button"
      onClick={copiar}
      aria-label={`Copiar legenda de ${file.title}`}
      className="block w-full touch-manipulation rounded-xl bg-surface px-3.5 py-2.5 text-left transition-colors active:bg-surface-2 md:hover:bg-surface-2"
    >
      <span className="line-clamp-2 text-sm leading-snug text-ink-2">{file.description}</span>
      <span className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-brand-dark">
        <MaterialIcon icon="content_copy" size={18} aria-hidden="true" />
        Copiar legenda
      </span>
    </button>
  );
}

// A do mês: imagem grande quando é imagem ou vídeo, botão largo e compartilhar.
function MaterialDoMes({ file, aviso }) {
  const r = rotuloDoMaterial(file);
  const img = imagemDe(file, r.tipo);
  const compartilhar = `https://wa.me/?text=${encodeURIComponent(`${file.title}\n${linkDoMaterial(file.file_path)}`)}`;
  return (
    <div className="space-y-3 p-4 sm:p-5">
      {aviso && <p className="rounded-xl bg-brand-gold-soft px-3.5 py-2.5 text-sm text-brand-gold-ink">{aviso}</p>}
      {img && (
        <a {...link(file)} className="block overflow-hidden rounded-xl bg-surface-2">
          <img src={img} alt={file.title} className="mx-auto max-h-72 w-full object-contain" />
        </a>
      )}
      {/* O nome e o ícone da pasta também abrem: era onde tocavam sem resposta (dez/2026). */}
      <a {...link(file)} className="-m-2 flex touch-manipulation items-center gap-3 rounded-xl p-2 transition-colors active:bg-surface md:hover:bg-surface">
        {!img && <Miniatura file={file} grande />}
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-snug text-ink">{file.title}{ehNovo(file) && <Novo />}</span>
          <span className="mt-0.5 block text-sm text-ink-2">
            {r.onde}{file.created_at ? `, desde ${format(new Date(file.created_at), "dd/MM")}` : ""}
          </span>
        </span>
      </a>
      <div className="grid grid-cols-2 gap-2">
        <a {...link(file)} className={`${BTN_PRIMARIO} h-12`}>{r.abrir}</a>
        <a href={compartilhar} target="_blank" rel="noopener noreferrer" onClick={() => registrarEvento("material_compartilhado")} className={`${BTN_SECUNDARIO} h-12`}>
          Compartilhar
        </a>
      </div>
      <Legenda file={file} />
    </div>
  );
}

// Uma linha por material: a linha inteira abre.
function MaterialLinha({ file }) {
  return (
    <div>
      <a {...link(file)} className="flex min-h-16 w-full touch-manipulation items-center gap-3 px-4 py-3 transition-colors active:bg-surface sm:px-5 md:hover:bg-surface">
        <Miniatura file={file} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-ink">{file.title}{ehNovo(file) && <Novo />}</span>
          <span className="mt-0.5 block text-sm text-ink-2">{rotuloDoMaterial(file).onde}</span>
        </span>
        <MaterialIcon icon="open_in_new" size={20} className="shrink-0 text-brand-dark" aria-hidden="true" />
      </a>
      {file.description && <div className="px-4 pb-4 sm:px-5"><Legenda file={file} /></div>}
    </div>
  );
}

function Artes({ files, carregando, erro, onTentarDeNovo, evoId }) {
  const [abertos, setAbertos] = useState(false);
  const { doMes, fixos, anteriores, atrasado } = separarMateriais(files, { evoId });
  const vazio = !doMes.length && !fixos.length;
  const ajuda = linkWhatsAppMaxi("Olá! Ainda não recebi material de marketing para a minha unidade. Pode me ajudar?");

  if (carregando) {
    return (
      <section className={`${LISTA} space-y-3 p-4 sm:p-5`} aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-16 w-full" />
      </section>
    );
  }
  if (erro) return <ErrorState cartao texto="Confira a internet e tente de novo." onTentarNovamente={onTentarDeNovo} />;
  if (vazio) {
    return (
      <EmptyState
        cartao
        icone="folder_open"
        titulo="Nenhuma arte por aqui ainda"
        texto="Quando a Maxi publicar as artes do mês, elas aparecem neste quadro."
        acao={ajuda && { rotulo: "Falar com a Maxi", href: safeHref(ajuda) }}
      />
    );
  }

  const [principal, ...outrasDoMes] = doMes;
  return (
    <section aria-labelledby="mkt-artes-titulo" className={LISTA}>
      <div className="flex items-center justify-between gap-3 px-4 pt-3 sm:px-5">
        <h2 id="mkt-artes-titulo" className={H3_CARTAO}>Artes para postar</h2>
        <Link to="/Tutoriais?abrir=agendar-postagens" className={LINK_ACAO}>Como agendar</Link>
      </div>
      <div className="divide-y divide-surface-line">
        {principal && (
          <MaterialDoMes
            file={principal}
            aviso={atrasado ? `As artes de ${mesPorExtenso(mesAtualBR())} ainda não chegaram. Estas são as últimas.` : null}
          />
        )}
        {[...outrasDoMes, ...fixos].map((f) => <MaterialLinha key={f.id} file={f} />)}
        {anteriores.length > 0 && (
          <button
            type="button"
            onClick={() => setAbertos((v) => !v)}
            aria-expanded={abertos}
            className="flex min-h-14 w-full touch-manipulation items-center justify-between gap-3 px-4 text-left text-sm font-semibold text-brand-dark transition-colors active:bg-surface sm:px-5 md:hover:bg-surface"
          >
            {abertos ? "Esconder os outros meses" : `Artes dos outros meses (${anteriores.length})`}
            <MaterialIcon icon={abertos ? "expand_less" : "expand_more"} size={22} aria-hidden="true" />
          </button>
        )}
        {abertos && anteriores.map((f) => <MaterialLinha key={f.id} file={f} />)}
      </div>
    </section>
  );
}

const ALVOS = { verba: "mkt-verba", resumo: "mkt-resumo" };

export default function MarketingFranqueada({ files, carregando, erro, onTentarDeNovo, evoId, ir }) {
  // Atalho ?ir=verba|resumo (Início, Pagamentos): rola quando o que fica em cima já tem a altura final.
  const [verbaPronta, setVerbaPronta] = useState(false);
  const aoAprontar = useCallback(() => setVerbaPronta(true), []);
  const foi = useRef(false);
  useEffect(() => {
    if (!ALVOS[ir] || foi.current || carregando || !verbaPronta) return undefined;
    const t = setTimeout(() => { foi.current = rolarAte(ALVOS[ir]); }, 120);
    return () => clearTimeout(t);
  }, [ir, carregando, verbaPronta]);

  return (
    <div className="mx-auto max-w-6xl space-y-3 px-4 pb-6 pt-4 sm:px-6 md:space-y-4 md:pt-6 lg:px-8">
      <PageHeader titulo="Marketing" subtitulo="Artes do mês, verba e resultado do anúncio." />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Artes files={files} carregando={carregando} erro={erro} onTentarDeNovo={onTentarDeNovo} evoId={evoId} />
        <div className="flex min-w-0 flex-col gap-4">
          <MarketingPaymentSection onPronto={aoAprontar} />
          <ResumoMesCard />
        </div>
      </div>
    </div>
  );
}
