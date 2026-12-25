// Cupom de desconto do Cardápio digital (Fase 1, 11/11/2026; mockup cs-celso/analises/2026-11-11-cupom-fidelidade-mockup.html).
// Desconto (5/10/15/20%), código e "vale até" (opcional). Vale para o cardápio E para o robô (quem só fala com o robô digita
// o código na conversa). Regra fixa: cada cliente usa uma vez, não soma com promoção, só nos produtos.
// RPC cardapio_configurar { cupom: {ativo, pct, codigo, vale_ate} } (SQL site/pedido/supabase/2026-11-11b-cupom.sql).
// 24/12/2026: bloco fechado com o valor à vista. Desligado, um botão só salva e liga ("Ligar cupom"); ligado, "Salvar cupom"
// aparece quando algo muda. Antes eram dois passos (salvar e depois a chave) e um botão apagado o tempo todo.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import Bloco from "@/components/vendedor/Bloco";
import { Campo, DICA, ENTRADA, ROTULO } from "@/components/vendedor/campos";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import { copiarTexto } from "@/lib/copiarTexto";
import { CUPOM_PCTS, cupomDoPainel, erroCupom, fraseCupomCliente, limparCodigo } from "@/lib/cupom";
import { formatBRL } from "@/lib/formatters";
import { registrarEvento } from "@/lib/telemetria";

export default function CupomForm({ painel, hojeISO, salvando, onSalvar }) {
  const salvo = cupomDoPainel(painel);
  const [aberto, setAberto] = useState(false);
  const [pct, setPct] = useState(salvo?.pct ?? 10);
  const [codigo, setCodigo] = useState(salvo?.codigo ?? "");
  const [ate, setAte] = useState(salvo?.vale_ate ?? "");
  const [tentou, setTentou] = useState(false);
  const [acao, setAcao] = useState(null); // qual botão mostra "Salvando…"
  // volta ao salvo quando o painel muda (gravou, outra aba, troca de unidade)
  const chave = salvo ? `${salvo.pct}|${salvo.codigo}|${salvo.vale_ate || ""}` : "";
  useEffect(() => {
    if (!salvo) return;
    setPct(salvo.pct); setCodigo(salvo.codigo); setAte(salvo.vale_ate || ""); setTentou(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, painel?.evo]);
  if (!salvo) return null; // banco sem a coluna (rollback): o bloco some

  const campos = { pct, codigo: limparCodigo(codigo), vale_ate: ate || null };
  const mudou = campos.pct !== salvo.pct || campos.codigo !== salvo.codigo || (campos.vale_ate || null) !== (salvo.vale_ate || null);
  const erro = erroCupom({ ...campos, ativo: true }, hojeISO);
  const bloqueado = !salvo.ativo && !salvo.chaveLigada;
  const venceu = salvo.ativo && salvo.vencido;

  const gravar = (ativo, dados, como) => { setAcao(como); onSalvar({ ativo, ...dados }, como); };
  const salvar = () => { setTentou(true); if (!erro) gravar(true, campos, salvo.ativo ? "salvo" : "ligado"); };
  // desligar grava o que está SALVO: o que foi digitado e não salvo não entra junto
  const desligar = () => gravar(false, { pct: salvo.pct, codigo: salvo.codigo, vale_ate: salvo.vale_ate }, "desligado");
  // 24/11/2026: 8 franqueadas tocavam na frase do cupom (parecia botão). O toque copia o CÓDIGO, só com o cupom salvo e
  // valendo. A frase inteira não: colada igual para vários clientes vira disparo e bane o número.
  const copiavel = salvo.ativo && !salvo.vencido && !mudou && !!salvo.codigo;
  const copiarCodigo = async () => {
    if (await copiarTexto(salvo.codigo)) {
      toast.success(`Código ${salvo.codigo} copiado. Escreva a mensagem do seu jeito para cada cliente.`);
      registrarEvento("cardapio_cupom_copiado");
    } else toast.error("Não deu para copiar. Toque e segure no código para copiar.");
  };

  const uso = salvo.usos30d > 0
    ? `${salvo.usos30d === 1 ? "Usado 1 vez" : `Usado ${salvo.usos30d} vezes`} em 30 dias, ${formatBRL(salvo.desconto30d)} de desconto`
    : null;
  const itens = venceu ? [{ msg: "O cupom venceu e não está valendo. Mude a data ou desligue." }] : [];
  const frase = fraseCupomCliente(campos);

  return (
    <Bloco id="cupom" prefixo="bloco" icone="percent" titulo="Cupom de desconto" itens={itens} aberto={aberto} onAlternar={() => setAberto((v) => !v)}
      resumo={bloqueado ? "Pausado pela Maxi" : !salvo.ativo ? "Desligado" : [fraseCupomCliente(salvo).replace(/^Cupom /, "").replace(/ nos produtos/, "").replace(/\.$/, ""), uso]}>
      {bloqueado ? (
        <p className="text-sm leading-relaxed text-ink-2">A Maxi pausou o cupom da sua unidade. Fale com a Maxi para voltar.</p>
      ) : (
        <>
          <div>
            <p className={ROTULO}>Desconto</p>
            <div className="mt-1.5 grid grid-cols-4 gap-2 sm:max-w-md" role="radiogroup" aria-label="Desconto do cupom">
              {CUPOM_PCTS.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={pct === p} onClick={() => setPct(p)}
                  className={`${CHIP} min-h-11 justify-center px-0 ${pct === p ? CHIP_ATIVO : CHIP_INATIVO}`}>{p}%</button>
              ))}
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
            <Campo rotulo="Código do cupom" dica="Letras e números, sem espaço.">
              <input id="cupom-codigo" className={`${ENTRADA} font-semibold uppercase tracking-wide`} maxLength={20} autoCapitalize="characters" autoComplete="off"
                value={codigo} onChange={(e) => setCodigo(limparCodigo(e.target.value))} />
            </Campo>
            <Campo rotulo="Vale até" dica="Sem data, vale até você desligar.">
              <input id="cupom-ate" className={ENTRADA} type="date" min={hojeISO} value={ate} onChange={(e) => setAte(e.target.value)} />
            </Campo>
          </div>

          <div>
            <p className={ROTULO}>O cliente lê</p>
            {copiavel ? (
              <button type="button" onClick={copiarCodigo} className="mt-1.5 flex min-h-11 w-full touch-manipulation items-center justify-between gap-3 rounded-xl bg-brand-soft px-3 py-2.5 text-left text-sm font-semibold leading-relaxed text-brand-dark active:bg-brand/15 md:hover:bg-brand/15">
                <span className="min-w-0">{frase}</span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-bold"><MaterialIcon icon="content_copy" size={16} aria-hidden="true" /> Copiar código</span>
              </button>
            ) : (
              <p className="mt-1.5 rounded-xl bg-brand-soft px-3 py-2.5 text-sm font-semibold leading-relaxed text-brand-dark">{frase}</p>
            )}
            <p className={`${DICA} mt-2`}>Cada cliente usa uma vez, no cardápio ou no robô. Não soma com promoção: vale o maior desconto. O frete fica fora.</p>
          </div>

          {tentou && erro && <p className="text-sm font-semibold text-err" role="alert">{erro}</p>}

          <div className="flex flex-col gap-2 sm:flex-row">
            {(!salvo.ativo || mudou || venceu) && (
              <button type="button" className={`${BTN_PRIMARIO} min-h-11 sm:px-6`} onClick={salvar} disabled={!!salvando}>
                {salvando && acao !== "desligado" ? "Salvando…" : salvo.ativo ? "Salvar cupom" : "Ligar cupom"}
              </button>
            )}
            {salvo.ativo && (
              <button type="button" className={`${BTN_SECUNDARIO} min-h-11 sm:px-6`} onClick={desligar} disabled={!!salvando}>
                {salvando && acao === "desligado" ? "Salvando…" : "Desligar cupom"}
              </button>
            )}
          </div>
        </>
      )}
    </Bloco>
  );
}
