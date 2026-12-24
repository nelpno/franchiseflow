// Meu robô › Sua unidade (24/12/2026): endereço, nome com Instagram e quem recebe os avisos do robô.
import Bloco from "@/components/vendedor/Bloco";
import { AREA, Campo, DICA, ENTRADA } from "@/components/vendedor/campos";
import { formatarCep } from "@/lib/cep";
import { resumoAvisos, resumoEndereco, resumoNome } from "@/lib/resumoMeuRobo";

const LIMITE_REFERENCIA = 400;

/** (11) 98765-4321 enquanto a pessoa digita; o 55 já gravado some da tela. */
function mascaraTelefone(valor) {
  const n = String(valor ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
  if (n.length <= 2) return n && `(${n}`;
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  const corte = n.length > 10 ? 7 : 6;
  return `(${n.slice(0, 2)}) ${n.slice(2, corte)}-${n.slice(corte)}`;
}

/** O que vai para o formulário: DDD + número. Colar "+55 11 98765-4321" tira o 55 (antes ficava um número errado). */
function soDigitos(texto) {
  const n = String(texto ?? "").replace(/\D/g, "");
  return (n.length >= 13 && n.startsWith("55") ? n.slice(2) : n).slice(0, 11);
}

function Telefone({ valor, onChange, ...props }) {
  return (
    <input
      type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="(11) 98765-4321"
      value={mascaraTelefone(valor)} onChange={(e) => onChange(soDigitos(e.target.value))} className={`${ENTRADA} tabular-nums`} {...props}
    />
  );
}

export default function AbaUnidade({ form, mudar, bloco, cepStatus, onCep }) {
  const referencia = form.address_reference || "";
  return (
    <div className="grid grid-cols-1 items-start gap-3 md:gap-4 xl:grid-cols-2">
      <Bloco {...bloco("endereco")} icone="location_on" titulo="Endereço da unidade" resumo={resumoEndereco(form)} className="xl:row-span-2">
        <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-3">
          <Campo rotulo="CEP" className="order-1">
            <input type="text" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000"
              value={formatarCep(form.cep)} onChange={(e) => onCep(e.target.value)} className={`${ENTRADA} tabular-nums`} />
          </Campo>
          <p className={`order-2 -mt-2 sm:order-3 sm:col-span-3 ${DICA}`} role="status">
            {cepStatus || "Digite o CEP: rua, bairro e cidade vêm sozinhos."}
          </p>
          <Campo rotulo="Rua e número" obrigatorio className="order-3 sm:order-2 sm:col-span-2">
            <input type="text" autoComplete="street-address" placeholder="Ex.: Rua das Flores, 123"
              value={form.street_address || ""} onChange={(e) => mudar("street_address", e.target.value)} className={ENTRADA} />
          </Campo>
        </div>
        <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
          <Campo rotulo="Bairro" obrigatorio>
            <input type="text" placeholder="Ex.: Centro" value={form.neighborhood || ""} onChange={(e) => mudar("neighborhood", e.target.value)} className={ENTRADA} />
          </Campo>
          <Campo rotulo="Cidade" obrigatorio>
            <input type="text" placeholder="Ex.: Araraquara" value={form.city || ""} onChange={(e) => mudar("city", e.target.value)} className={ENTRADA} />
          </Campo>
        </div>
        <Campo
          rotulo="Ponto de referência"
          dica={`Ajuda o cliente a achar você. Aqui não vão horário, promoção nem o endereço de novo.${referencia.length > LIMITE_REFERENCIA - 80 ? ` ${referencia.length} de ${LIMITE_REFERENCIA} letras.` : ""}`}
        >
          <textarea rows={2} maxLength={LIMITE_REFERENCIA} placeholder="Ex.: casa azul, ao lado do mercado" value={referencia}
            onChange={(e) => mudar("address_reference", e.target.value)} className={`${AREA} !min-h-16`} />
        </Campo>
      </Bloco>

      <Bloco {...bloco("nome")} icone="storefront" titulo="Nome e Instagram" resumo={resumoNome(form)}>
        <Campo rotulo="Nome da unidade" obrigatorio dica="É como o robô chama a unidade nas mensagens.">
          <input type="text" placeholder="Ex.: Maxi Massas Centro" value={form.franchise_name || ""} onChange={(e) => mudar("franchise_name", e.target.value)} className={ENTRADA} />
        </Campo>
        <Campo rotulo="Instagram da unidade" ajuda="instagramLoja">
          {/* o endereço fixo faz parte do campo: tocar nele também abre o teclado */}
          <span className="flex h-11 min-w-0 cursor-text items-center rounded-xl border border-surface-line bg-white pl-3 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
            <span className="shrink-0 text-sm text-ink-3">instagram.com/</span>
            <input
              type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={80} placeholder="maxi.suacidade"
              value={form.social_media_links?.instagram || ""}
              onChange={(e) => mudar("social_media_links", { ...(form.social_media_links || {}), instagram: e.target.value })}
              className="h-full w-full min-w-0 rounded-r-xl bg-transparent pr-3 text-sm text-ink outline-none placeholder:text-ink-3"
            />
          </span>
        </Campo>
      </Bloco>

      <Bloco {...bloco("avisos")} icone="notifications" titulo="Quem recebe os avisos" resumo={resumoAvisos(form)}>
        <Campo rotulo="Seu WhatsApp" obrigatorio dica="Recebe cada pedido fechado e os pedidos de ajuda do robô. Não é o número que atende os clientes.">
          <Telefone valor={form.personal_phone_for_summary} onChange={(v) => mudar("personal_phone_for_summary", v)} />
        </Campo>
        <Campo rotulo="2º WhatsApp" dica="Se mais alguém da unidade precisa receber. Pode ficar vazio.">
          <Telefone valor={form.personal_phone_extra} onChange={(v) => mudar("personal_phone_extra", v)} autoComplete="off" />
        </Campo>
      </Bloco>
    </div>
  );
}
