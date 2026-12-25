// Um cliente em "Todos os clientes" (24/12/2026). Antes era um cartão de ~280 px com 5 botões: 3 clientes por tela,
// e a unidade tem ~1.100. Agora é uma linha (nome, última compra, WhatsApp); o resto abre ao toque.
import { useEffect, useState } from "react";
import { Sale, SaleItem } from "@/entities/all";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import LinhaCopiar from "@/components/shared/LinhaCopiar";
import { BTN_PRIMARIO, BTN_SECUNDARIO, LINK_ACAO, ROTULO } from "@/components/shared/adminUi";
import { diasEntre, marcaDoCliente, textoTempo } from "@/lib/customerActions";
import { getSaleNetValue } from "@/lib/financialCalcs";
import { formatDateOnly } from "@/lib/dateOnly";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { formatPhone, getWhatsAppLink } from "@/lib/whatsappUtils";
import { registrarEvento } from "@/lib/telemetria";
import { BolinhaRecencia } from "./CustomerBadges";

// No computador os números viram colunas; no celular ficam numa linha embaixo do nome.
export const GRADE_CLIENTES = "lg:grid lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,1fr)_12.5rem] lg:gap-4";

const nomeDe = (c) => c.nome || c.customer_name || "Sem nome";
const telefoneDe = (c) => c.telefone || c.contact_phone || "";
const agir = (detalhe) => registrarEvento("cliente_acao", { detalhe });

function Selo({ icone, children, tom = "bg-surface-2 text-ink-2" }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tom}`}>
      {icone && <MaterialIcon icon={icone} size={14} aria-hidden="true" />}
      {children}
    </span>
  );
}

// O que a pessoa costuma levar é o que se oferece de novo: aparece aqui, sem ir até Vendas.
function UltimasCompras({ contato, onVerCompras }) {
  const [vendas, setVendas] = useState(null); // null = carregando, false = falhou
  useEffect(() => {
    let vivo = true;
    (async () => {
      const linhas = await Sale.filter({ contact_id: contato.id }, "-sale_date", 3, {
        columns: "id, sale_date, value, delivery_fee, discount_amount",
      });
      const itens = linhas.length
        ? await SaleItem.filter({ sale_id: linhas.map((v) => v.id) }, null, null, { columns: "sale_id, quantity, product_name" })
        : [];
      const produtosDe = (id) => itens.filter((i) => i.sale_id === id).map((i) => `${i.quantity}× ${nomeProduto(i.product_name)}`);
      if (vivo) setVendas(linhas.map((v) => ({ ...v, produtos: produtosDe(v.id) })));
    })().catch(() => { if (vivo) setVendas(false); });
    return () => { vivo = false; };
  }, [contato.id]);

  return (
    <div>
      <p className={ROTULO}>Últimas compras</p>
      {vendas === null ? (
        <Skeleton className="mt-2 h-16 rounded-xl motion-reduce:animate-none" />
      ) : vendas === false ? (
        <p className="py-2 text-sm text-ink-2">Não deu para carregar agora.</p>
      ) : (
        <ul className="mt-1 divide-y divide-surface-line">
          {vendas.map((v) => (
            <li key={v.id} className="py-2 text-sm">
              <p className="flex items-baseline justify-between gap-3 font-medium text-ink">
                <span>{formatDateOnly(v.sale_date)}</span>
                <span className="font-mono-numbers">{formatBRL(getSaleNetValue(v))}</span>
              </p>
              {v.produtos.length > 0 && <p className="text-ink-2">{v.produtos.join(", ")}</p>}
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => { agir("ver_compras"); onVerCompras(contato); }} className={LINK_ACAO}>
        {contato.purchase_count > 3 ? `Ver as ${contato.purchase_count} compras` : "Abrir em Vendas"}
      </button>
    </div>
  );
}

export default function ClienteLinha({ contato, aberta, onAlternar, onEditar, onVender, onVerCompras, onCredito, saldo = 0 }) {
  const nome = nomeDe(contato);
  const tel = telefoneDe(contato);
  const compras = Number(contato.purchase_count) || 0;
  const total = Number(contato.total_spent) || 0;
  const diasCompra = diasEntre(contato.last_purchase_at);
  const chegou = textoTempo(diasEntre(contato.created_at));
  const fiel = marcaDoCliente(compras).key === "fiel";
  const endereco = [contato.endereco, contato.bairro]
    .map((x) => (x || "").trim())
    .filter((x, i, l) => x && (i === 0 || !l[0].toLowerCase().includes(x.toLowerCase())))
    .join(", ");

  return (
    <li>
      {/* A linha inteira abre (o botão do nome cobre a linha); WhatsApp e Nova venda ficam por cima. */}
      <div className={`relative flex items-center gap-3 px-4 py-3 transition-colors active:bg-surface md:hover:bg-surface lg:px-5 ${GRADE_CLIENTES} ${aberta ? "bg-surface" : ""}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              aria-expanded={aberta}
              onClick={() => onAlternar(contato)}
              className="max-w-full break-words text-left font-medium leading-snug text-ink after:absolute after:inset-0 after:content-['']"
            >
              {nome}
            </button>
            {fiel && <Selo icone="star" tom="bg-brand-gold-soft text-brand-gold-ink">Fiel</Selo>}
            {saldo > 0 && <Selo icone="savings" tom="bg-ok-soft text-ok-ink">Crédito {formatBRL(saldo)}</Selo>}
            {!tel && <Selo tom="bg-warn-soft text-warn-ink">Sem telefone</Selo>}
            {contato.do_not_contact_at && <Selo icone="block">Não chamar</Selo>}
          </div>
          <p className="hidden font-mono-numbers text-sm text-ink-2 lg:block">{formatPhone(tel)}</p>
          <p className="mt-0.5 text-sm leading-snug text-ink-2 lg:hidden">
            {compras > 0 ? (
              <>
                {diasCompra != null && <><BolinhaRecencia dias={diasCompra} /> {textoTempo(diasCompra)} · </>}
                {compras} {compras === 1 ? "compra" : "compras"}
                {total > 0 && <> · <span className="whitespace-nowrap font-mono-numbers">{formatBRL(total)}</span></>}
              </>
            ) : (
              <>Nunca comprou{chegou && ` · chegou ${chegou}`}</>
            )}
          </p>
        </div>

        <p className="hidden text-sm text-ink-2 lg:block">
          {compras > 0 && diasCompra != null
            ? <><BolinhaRecencia dias={diasCompra} /> {textoTempo(diasCompra)}</>
            : <>Nunca comprou{chegou && <span className="block text-sm text-ink-3">chegou {chegou}</span>}</>}
        </p>
        <p className="hidden text-right font-mono-numbers text-sm text-ink lg:block">{compras || "–"}</p>
        <p className="hidden text-right font-mono-numbers text-sm font-semibold text-ink lg:block">{total > 0 ? formatBRL(total) : "–"}</p>

        <div className="flex shrink-0 items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => { agir("nova_venda"); onVender(contato); }}
            className={`${BTN_SECUNDARIO} relative z-10 hidden whitespace-nowrap px-3 lg:inline-flex`}
          >
            Nova venda
          </button>
          {tel ? (
            <a
              href={getWhatsAppLink(tel)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => agir("whatsapp")}
              aria-label={`Abrir WhatsApp de ${nome}`}
              title="Abrir WhatsApp"
              className="relative z-10 flex h-11 w-11 items-center justify-center rounded-xl bg-ok-soft text-ok-ink transition-colors active:bg-ok/20 md:hover:bg-ok/20"
            >
              <MaterialIcon icon="chat" size={20} aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => { agir("por_telefone"); onEditar(contato); }}
              aria-label={`Colocar o telefone de ${nome}`}
              title="Colocar o telefone"
              className="relative z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-dashed border-ink-4 text-ink-2 transition-colors active:bg-surface-line md:hover:bg-surface-line"
            >
              <MaterialIcon icon="phone" size={20} aria-hidden="true" />
            </button>
          )}
          <MaterialIcon icon={aberta ? "expand_less" : "expand_more"} size={20} className="shrink-0 text-ink-3" aria-hidden="true" />
        </div>
      </div>

      {aberta && (
        <div className="space-y-4 border-t border-surface-line bg-surface px-4 pb-4 pt-3 lg:px-5">
          {/* Os botões vêm primeiro: embaixo das compras ficavam fora da tela do celular. */}
          <div className={`grid gap-2 sm:flex ${onCredito ? "grid-cols-[1.3fr_1fr_1fr]" : "grid-cols-2"}`}>
            <button type="button" onClick={() => { agir("nova_venda"); onVender(contato); }} className={`${BTN_PRIMARIO} min-h-11 px-2 sm:px-4 lg:hidden`}>
              Nova venda
            </button>
            <button type="button" onClick={() => { agir("editar"); onEditar(contato); }} className={`${BTN_SECUNDARIO} min-h-11 px-2 sm:px-4`}>
              Editar
            </button>
            {onCredito && (
              <button type="button" onClick={() => { agir("credito"); onCredito(contato); }} data-credito-selo className={`${BTN_SECUNDARIO} min-h-11 px-2 sm:px-4`}>
                Crédito
              </button>
            )}
          </div>
          <div className="space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-x-10 md:space-y-0">
            <div>
              <p className={ROTULO}>Contato</p>
              {tel
                ? <LinhaCopiar campo="Telefone" texto={formatPhone(tel)} evento="cliente_copiou" className="font-mono-numbers text-ink" />
                : <p className="py-2 text-sm text-ink-2">Sem telefone: não entra em Quem chamar hoje.</p>}
              {endereco && <LinhaCopiar campo="Endereço" texto={endereco} evento="cliente_copiou" className="text-ink-2" />}
              {contato.notas?.trim() && (
                <LinhaCopiar campo="Observação" texto={contato.notas.trim()} evento="cliente_copiou" className="mt-1 bg-warn-soft/50 px-3 py-2 text-warn-ink" />
              )}
              {contato.created_at && (
                <p className="pt-1 text-sm text-ink-3">
                  {contato.source === "bot" ? "Chegou pelo robô" : "Cadastrado pela unidade"} {chegou}
                </p>
              )}
            </div>
            {compras > 0 && <UltimasCompras contato={contato} onVerCompras={onVerCompras} />}
          </div>
        </div>
      )}
    </li>
  );
}
