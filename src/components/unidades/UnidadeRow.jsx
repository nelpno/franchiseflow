// Uma linha da tela Unidades: grade de colunas no computador, cartão de 2 linhas no celular e no tablet.
// Tocar em qualquer ponto abre a ficha; o nome é o link de verdade (teclado, abrir em outra aba).
import { Link, useLocation, useNavigate } from "react-router-dom";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { safeHref } from "@/lib/safeHref";
import { getWhatsAppLink } from "@/lib/whatsappUtils";
import { linkFicha, nomeCurto, sinaisUnidade } from "@/lib/networkOverview";
import { GRID_COLS, faturamentoInfo, idadeLabel, numeroDaOrdem, pedidoLabel, roboLabel, rotuloColunaFaturamento, rotuloColunaFaturamentoCurto, semVendaLabel, verbaInfo } from "./unidadeDisplay";

const VERBA_TOM = { nao_pagou: "font-semibold text-err", nao_pagou_nova: "text-ink-3", sem_campanha: "text-warn-ink", paga: "text-ok-ink" };

// Chip do 1º sinal: mesmos 2 tons de sinaisUnidade (err/warn); neutro fica cinza.
const CHIP_TOM_SINAL = {
  err: "border-err/40 bg-err-soft text-err",
  warn: "border-warn/40 bg-warn-soft text-warn-ink",
  neutro: "border-surface-line bg-surface-2 text-ink-2",
};

// O título de sinaisUnidade() é uma frase; no cartão o chip só diz O QUÊ (o número já está na linha de baixo).
const CHIP_CURTO = {
  sem_venda: "Sem venda", robo_parado: "Robô parado", caiu: "Vendendo menos", sem_verba: "Sem verba",
  mensalidade: "Mensalidade vencida", nova: "Nova", convite: "Convite sem resposta",
};

function SinalChip({ sinal }) {
  if (!sinal) return null;
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CHIP_TOM_SINAL[sinal.tom] || CHIP_TOM_SINAL.neutro}`}>
      {CHIP_CURTO[sinal.chave] || sinal.titulo}
    </span>
  );
}

// `filtro` (opcional): em sem_venda/robo_parado a coluna do mês vira "vendia em 90 dias" (é ela que ordena a fila).
// `podeCadastrar`: admin e gerente abrem a aba Cadastro; o CS não.
// `ordem`: a escolhida em "Ordenar"; no celular o cartão mostra o número que está ordenando.
export default function UnidadeRow({ row, filtro, ordem = null, podeCadastrar = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const nome = nomeCurto(row.franchise_name);
  const idade = idadeLabel(row);
  const fat = faturamentoInfo(row, filtro);
  const semVenda = semVendaLabel(row);
  const robo = roboLabel(row);
  const pedido = pedidoLabel(row);
  const verba = verbaInfo(row);
  const daOrdem = numeroDaOrdem(row, ordem);
  // Com a lista filtrada, o chip mostra O MOTIVO DO FILTRO, não o 1º sinal da régua: a lista "Sem verba"
  // aparecia cheia de "Sem venda" (29/09).
  const sinais = sinaisUnidade(row);
  const sinal = filtro === "convite" ? { chave: "convite", tom: "warn" } : (filtro && sinais.find((x) => x.filtro === filtro)) || sinais[0] || null;
  const { to: ficha, state } = linkFicha(row.franchise_id, { from: location.pathname + location.search, label: "Unidades" });
  // quem chega pelo convite vai reenviar o convite: cai direto na aba Cadastro
  const para = filtro === "convite" && podeCadastrar ? `${ficha}&aba=cadastro` : ficha;

  const abrir = (e) => {
    if (e.target.closest("a, button") || window.getSelection()?.toString()) return;
    navigate(para, { state });
  };
  const linkNome = <Link to={para} state={state} className="font-semibold leading-snug text-ink hover:underline">{nome}</Link>;
  const quem = `${row.owner_name || "Sem responsável"}${idade ? ` · ${idade}` : ""}`;
  const whats = row.phone ? (
    <a href={safeHref(getWhatsAppLink(row.phone))} target="_blank" rel="noopener noreferrer" title="Chamar no WhatsApp" aria-label={`Chamar ${nome} no WhatsApp`}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-brand-dark hover:bg-surface-2">
      <MaterialIcon icon="chat" size={20} aria-hidden="true" />
    </a>
  ) : podeCadastrar ? (
    <Link to={`${ficha}&aba=cadastro&editar=telefone`} state={state} title="Pôr o telefone" aria-label={`Pôr o telefone de ${nome}`}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-warn-ink hover:bg-surface-2">
      <MaterialIcon icon="person_add" size={20} aria-hidden="true" />
    </Link>
  ) : <span className="h-11 w-11 shrink-0" aria-hidden="true" />;

  return (
    <div onClick={abrir} className="cursor-pointer transition-colors hover:bg-surface">
      <div className="flex items-center gap-1 py-2 pl-4 pr-1.5 clg:hidden">
        <div className="min-w-0 flex-1 py-1">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0">{linkNome}</p>
            <SinalChip sinal={sinal} />
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2 text-sm">
            <p className="min-w-0 truncate text-ink-3">{quem}</p>
            {daOrdem ? (
              <span className="shrink-0 text-right tabular-nums">
                <span className="mr-1 text-xs text-ink-3">{daOrdem.rotulo}</span>
                <span className={`font-semibold ${daOrdem.tom}`}>{daOrdem.valor}</span>
              </span>
            ) : (
              <span className="shrink-0 text-right tabular-nums" title={rotuloColunaFaturamento(filtro)}>
                <span className="mr-1 text-xs text-ink-3">{rotuloColunaFaturamentoCurto(filtro)}</span>
                <span className="font-semibold text-ink">{fat.valor}</span>
                {fat.deltaLabel && <span className={`ml-1.5 font-semibold ${fat.tone}`}>{fat.deltaLabel}</span>}
              </span>
            )}
          </div>
        </div>
        {whats}
      </div>

      <div className={`hidden items-center gap-3 px-5 py-2.5 text-sm clg:grid ${GRID_COLS}`}>
        <div className="min-w-0">
          <p className="text-base">{linkNome}</p>
          <p className="truncate text-ink-3">{quem}</p>
        </div>
        <p className="min-w-0">
          <span className="font-semibold text-ink">{fat.valor}</span>
          {fat.deltaLabel && <span className={`ml-1.5 font-semibold ${fat.tone}`}>{fat.deltaLabel}</span>}
        </p>
        <p className={`min-w-0 ${semVenda.destaque ? "font-semibold text-err" : "text-ink-2"}`}>{semVenda.texto}</p>
        <p className={`min-w-0 ${robo.destaque ? "font-semibold text-err" : "text-ink-2"}`}>{robo.texto}</p>
        <p className="min-w-0 text-ink-2">
          <span className="whitespace-nowrap">{pedido.texto}</span>
          {pedido.extra && <span className="ml-1.5 text-xs font-semibold text-brand-dark">{pedido.extra}</span>}
        </p>
        <div className="min-w-0">
          <span className={`whitespace-nowrap ${VERBA_TOM[verba.status]}`} title={verba.tooltip || undefined}>{verba.texto}</span>
          {verba.secundario && <span className="block text-xs text-ink-3">{verba.secundario}</span>}
        </div>
        <div className="flex items-center justify-end">
          {whats}
          <MaterialIcon icon="chevron_right" size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
