// Meu robô › Pagamento (24/12/2026): formas por entrega e retirada, quando o cliente paga, Pix, link e taxas.
import Bloco from "@/components/vendedor/Bloco";
import { Campo, Chave, DICA, ENTRADA, Escolha, Percentual, ROTULO, Seletor } from "@/components/vendedor/campos";
import PaymentMatrix from "@/components/vendedor/PaymentMatrix";
import ValeBandeiras from "@/components/vendedor/ValeBandeiras";
import HelpTip from "@/components/shared/HelpTip";
import { PAYMENT_METHODS, PIX_KEY_TYPES } from "@/lib/franchiseUtils";
import { BANDEIRAS_CREDITO } from "@/lib/saleCalc";
import { mexeuEmVale, valesMarcados } from "@/lib/vales";
import { resumoLink, resumoPix, resumoQuandoPaga, resumoTaxas, resumoVale } from "@/lib/resumoMeuRobo";

// Na retirada, quando o cliente paga (pickup_pay_on_pickup, 10/11/2026, decisão do Nelson pelo caso do Imirim)
const NA_RETIRADA_PAGA = [
  { valor: "antes", titulo: "Antes de buscar", texto: "No Pix, manda o comprovante antes. Dinheiro e cartão, na hora." },
  { valor: "na_hora", titulo: "Na hora da retirada", texto: "O robô fecha o pedido sem comprovante, inclusive no Pix." },
];

const taxa = (texto) => (texto === "" ? null : parseFloat(texto));

function Taxas({ form, mudar, metodos }) {
  const mudarBandeira = (chave, texto) => {
    const prox = { ...(form.card_brand_fees || {}), [chave]: taxa(texto) };
    mudar("card_brand_fees", Object.values(prox).some((v) => Number(v) > 0) ? prox : null);
  };
  return (
    <>
      <Chave
        titulo="Repassar a taxa do cartão ao cliente" texto="A taxa é somada ao total, no robô e no caixa. Dá para mudar em cada venda."
        checked={form.charges_card_fee_to_customer} onChange={(v) => mudar("charges_card_fee_to_customer", v)}
      />
      {metodos.length > 0 && (
        <div className="space-y-3 border-t border-surface-line pt-5">
          <div>
            <p className={ROTULO}>Quanto a operadora cobra</p>
            <p className={DICA}>Só das formas que você marcou. Entra na conta do caixa.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
            {metodos.map((m) => (
              <Percentual key={m.value} rotulo={m.label} valor={form.payment_fees?.[m.value]}
                onChange={(v) => mudar("payment_fees", { ...(form.payment_fees || {}), [m.value]: taxa(v) })} />
            ))}
          </div>
        </div>
      )}
      {metodos.some((m) => m.value === "credit") && (
        <div className="space-y-3 border-t border-surface-line pt-5">
          <div>
            <p className={ROTULO}>Crédito por bandeira (opcional) <HelpTip tip="taxaPorBandeira" /></p>
            <p className={DICA}>Se a sua maquininha cobra diferente em cada uma.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
            {BANDEIRAS_CREDITO.map((b) => (
              <Percentual key={b.chave} rotulo={b.label} valor={form.card_brand_fees?.[b.chave]} placeholder="Igual" onChange={(v) => mudarBandeira(b.chave, v)} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export default function AbaPagamento({ form, mudar, aplicar, bloco }) {
  const temEntrega = form.has_delivery !== false;
  const temRetirada = !!form.has_pickup;
  // Formas marcadas em alguma modalidade ligada: Pix, link e taxa só aparecem quando fazem sentido.
  const marcadas = PAYMENT_METHODS.filter((m) =>
    (temEntrega && (form.payment_delivery || []).includes(m.value)) || (temRetirada && (form.payment_pickup || []).includes(m.value)));
  const usa = (valor) => marcadas.some((m) => m.value === valor);
  const comTaxa = marcadas.filter((m) => m.value !== "cash");
  const vales = valesMarcados(form, { hasDelivery: temEntrega, hasPickup: temRetirada });
  // Pix marcado na retirada (a tela exige lista própria da retirada: não herda a da entrega)
  const pixNaRetirada = temRetirada && (form.payment_pickup || []).includes("pix");
  // Mexer no vale-alimentação conta como "revisou os vales" (vale_bandeiras null vira [], src/lib/vales.js)
  const mudarForma = (campo, valor) => aplicar(
    mexeuEmVale(form[campo], valor) && !Array.isArray(form.vale_bandeiras) ? { [campo]: valor, vale_bandeiras: [] } : { [campo]: valor });

  return (
    <div className="space-y-3 md:space-y-4">
      <Bloco {...bloco("formas")} fixo icone="payments" titulo="Formas de pagamento">
        <PaymentMatrix
          methods={PAYMENT_METHODS}
          entrega={temEntrega ? form.payment_delivery || [] : null} retirada={temRetirada ? form.payment_pickup || [] : null}
          onChangeEntrega={(v) => mudarForma("payment_delivery", v)} onChangeRetirada={(v) => mudarForma("payment_pickup", v)}
        />
      </Bloco>

      {(vales.vr || vales.va) && (
        <Bloco {...bloco("vale")} icone="restaurant" titulo="Bandeiras de vale" resumo={resumoVale(form)}>
          <ValeBandeiras value={form.vale_bandeiras} onChange={(v) => mudar("vale_bandeiras", v)} vr={vales.vr} va={vales.va} />
        </Bloco>
      )}

      <Bloco {...bloco("quando-paga")} icone="schedule" titulo="Quando o cliente paga" resumo={resumoQuandoPaga(form, { temPix: usa("pix") })}>
        <div className="divide-y divide-surface-line [&>*:first-child]:pt-0 [&>*:last-child]:pb-0 [&>*]:py-5">
          {(usa("pix") || form.pix_on_delivery) && (
            <div>
              <Chave titulo="Pix pode ser pago na entrega" ajuda="pixNaEntrega" checked={form.pix_on_delivery} onChange={(v) => mudar("pix_on_delivery", v)}
                texto="O robô fecha o pedido sem pedir o comprovante antes." />
            </div>
          )}
          {temRetirada && (
            <div>
              <Escolha rotulo="Na retirada, o cliente paga" ajuda="pagarNaRetirada" opcoes={NA_RETIRADA_PAGA}
                valor={form.pickup_pay_on_pickup ? "na_hora" : "antes"} onChange={(v) => mudar("pickup_pay_on_pickup", v === "na_hora")} />
            </div>
          )}
          {pixNaRetirada && (
            <div>
              <Chave titulo="Código Pix no cardápio, na retirada" ajuda="pixNoCardapio" checked={form.pix_no_cardapio} onChange={(v) => mudar("pix_no_cardapio", v)}
                texto="O cliente copia o código com o valor pronto e manda o comprovante." />
            </div>
          )}
          <div>
            <Chave titulo="Pedido para outro dia sem pagar antes" ajuda="reservaOutroDia"
              checked={form.accepts_reservation_without_payment} onChange={(v) => mudar("accepts_reservation_without_payment", v)}
              texto="O robô fecha e o cliente paga no dia. Entra em Vendas como “a receber”." />
          </div>
        </div>
      </Bloco>

      {(usa("pix") || form.pix_key_data) && (
        <Bloco {...bloco("pix")} icone="pix" titulo="Chave Pix" resumo={resumoPix(form)}>
          <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
            <Campo rotulo="Tipo da chave">
              <Seletor value={form.pix_key_type || ""} onChange={(e) => mudar("pix_key_type", e.target.value)}>
                <option value="">Escolha</option>
                {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Seletor>
            </Campo>
            <Campo rotulo="Chave Pix" obrigatorio={usa("pix")}>
              <input type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="A chave da unidade"
                value={form.pix_key_data || ""} onChange={(e) => mudar("pix_key_data", e.target.value)} className={ENTRADA} />
            </Campo>
            <Campo rotulo="Nome do titular">
              <input type="text" placeholder="Como aparece no banco" value={form.pix_holder_name || ""} onChange={(e) => mudar("pix_holder_name", e.target.value)} className={ENTRADA} />
            </Campo>
            <Campo rotulo="Banco">
              <input type="text" placeholder="Ex.: Itaú" value={form.pix_bank || ""} onChange={(e) => mudar("pix_bank", e.target.value)} className={ENTRADA} />
            </Campo>
          </div>
          <p className={DICA}>O robô manda a chave exatamente como está aqui, com o titular e o banco, para o cliente conferir quem recebe.</p>
        </Bloco>
      )}

      {(usa("payment_link") || form.payment_link) && (
        <Bloco {...bloco("link")} icone="link" titulo="Link de pagamento" resumo={resumoLink(form)}>
          <Campo rotulo="Link fixo (opcional)" dica="Sem link fixo, o robô diz que a unidade manda o link na hora. É o normal.">
            <input type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://"
              value={form.payment_link || ""} onChange={(e) => mudar("payment_link", e.target.value)} className={ENTRADA} />
          </Campo>
        </Bloco>
      )}

      {(comTaxa.length > 0 || form.charges_card_fee_to_customer) && (
        <Bloco {...bloco("taxas")} icone="percent" titulo="Taxa da maquininha" resumo={resumoTaxas(form, comTaxa)}>
          <Taxas form={form} mudar={mudar} metodos={comTaxa} />
        </Bloco>
      )}
    </div>
  );
}
