// Meu robô › Vendedor (24/12/2026): nome da atendente, cardápio que o robô manda, números sem resposta e promoção.
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import Bloco from "@/components/vendedor/Bloco";
import { AREA, AvisoCampo, Campo, ENTRADA } from "@/components/vendedor/campos";
import CatalogUpload from "@/components/vendedor/CatalogUpload";
import NumerosBloqueados from "@/components/vendedor/NumerosBloqueados";
import HelpTip from "@/components/shared/HelpTip";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { H3_CARTAO, LINK_ACAO } from "@/components/shared/adminUi";
import { resumoAtendente, resumoCardapio } from "@/lib/resumoMeuRobo";

const LIMITE_PROMOCAO = 1500;
const SEM_PROMOCAO = ["não temos promo", "nao temos promo", "no momento não", "no momento nao", "sendo elaborado", "não há", "nao ha", "em breve", "aguardando"];

/** O que não vale no texto da promoção (só com a chave do cardápio desligada na unidade: fora isso a promoção mora lá). */
function avisoDaPromocao(texto, freteCalculado) {
  const t = String(texto || "").toLowerCase();
  // 06/11/2026 (Éden): frete grátis por condomínio escrito aqui. O lugar é a lista de bairros da aba Entrega.
  if (/\b(frete|entrega|taxa)\b/.test(t) && /(condom|bairro|regi[aã]o|residencial|\bresd?\b|\bcond\b)/.test(t)) {
    return freteCalculado
      ? "Frete por bairro ou condomínio não vale aqui: o robô cobra o frete do cadastro. Cadastre na aba Entrega, em Bairros com preço próprio (R$ 0 é grátis), e apague daqui."
      : "Frete por bairro ou condomínio não vale aqui: o robô pode cobrar errado. Fale com o suporte para ligar o frete calculado e cadastrar o lugar com a taxa certa.";
  }
  if (SEM_PROMOCAO.some((p) => t.includes(p))) return "Isto não é uma promoção: apague o texto e deixe vazio.";
  return null;
}

function PromocaoNoCardapio({ texto }) {
  return (
    // 19/11/2026: a caixa inteira é o link (o texto recebia toque de quem queria editar)
    <Link id="mr-promocao" to="/CardapioDigital?bloco=promocao" data-promo-mr
      className="flex min-h-16 scroll-mt-24 items-start gap-3 rounded-2xl border border-surface-line bg-white px-4 py-3 transition-colors active:bg-surface sm:px-5 md:hover:bg-surface">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-2">
        <MaterialIcon icon="sell" size={22} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 self-center">
        <span className={`block leading-snug ${H3_CARTAO}`}>Promoção que o robô oferece</span>
        <span className="mt-0.5 block whitespace-pre-line text-sm leading-snug text-ink-2 [overflow-wrap:anywhere]">{texto || "Nenhuma promoção agora."}</span>
        <span className={`mt-1.5 ${LINK_ACAO}`}>Mudar no Cardápio digital</span>
      </span>
      <MaterialIcon icon="chevron_right" size={24} className="mt-2 shrink-0 text-ink-3" aria-hidden="true" />
    </Link>
  );
}

/** promocao = { noCardapio, gerada, atual } · gerada = o banco escreve o texto a partir da Promoção do cardápio. */
export default function AbaVendedor({ form, mudar, bloco, franchiseId, onImagem, promocao, freteCalculado, ehEquipe }) {
  const [bloqueados, setBloqueados] = useState(null);
  const contar = useCallback((n) => setBloqueados(n), []);
  const texto = promocao.gerada ? promocao.atual || "" : form.promotions_combo || "";
  const alerta = !promocao.gerada && avisoDaPromocao(form.promotions_combo, freteCalculado);

  return (
    <div className="grid grid-cols-1 items-start gap-3 md:gap-4 xl:grid-cols-2">
      <div className="space-y-3 md:space-y-4">
        <Bloco {...bloco("atendente")} icone="support_agent" titulo="Nome da atendente" resumo={resumoAtendente(form)}>
          <Campo rotulo="Nome da atendente" obrigatorio dica="É com esse nome que o robô se apresenta. Use nome de pessoa, sem “bot” nem “IA”.">
            <input type="text" placeholder="Ex.: Ana" value={form.agent_name || ""} onChange={(e) => mudar("agent_name", e.target.value)} className={ENTRADA} />
          </Campo>
        </Bloco>
        <Bloco {...bloco("cardapio")} icone="menu_book" titulo="Cardápio que o robô manda" resumo={resumoCardapio(form)}>
          <CatalogUpload value={form.catalog_image_url} onChange={onImagem} franchiseId={franchiseId || "default"} />
        </Bloco>
      </div>

      <div className="space-y-3 md:space-y-4">
        <Bloco
          {...bloco("numeros")} icone="block" titulo="Números que o robô não responde"
          resumo={bloqueados === null ? "" : bloqueados === 0 ? "Nenhum: o robô responde todo mundo" : bloqueados === 1 ? "1 número bloqueado" : `${bloqueados} números bloqueados`}
        >
          <p className="text-sm leading-relaxed text-ink-2">
            Fornecedor, maquininha, banco, família. Vale na hora. <HelpTip tip="numerosBloqueados" />
          </p>
          <NumerosBloqueados franchiseId={franchiseId} onQuantos={contar} />
        </Bloco>

        {/* A promoção inteira mora no Cardápio digital (10/11/2026). Chave do cardápio desligada na unidade (emergência): volta a ser editável aqui. */}
        {promocao.noCardapio ? <PromocaoNoCardapio texto={promocao.atual} /> : (
          <Bloco {...bloco("promocao")} icone="sell" titulo="Promoção que o robô oferece" resumo={texto || "Nenhuma promoção agora"}>
            {promocao.gerada && (
              <AvisoCampo tom="neutro" icone="info">
                Este texto vem da Promoção do cardápio. Para escrever à mão, encerre a promoção lá.{" "}
                <Link to="/CardapioDigital?bloco=promocao" className="font-semibold text-brand-dark underline underline-offset-2">Abrir o Cardápio digital</Link>
              </AvisoCampo>
            )}
            <Campo
              rotulo="Texto da promoção" ajuda="promocoes"
              dica={`O robô oferece uma vez por conversa. Sem promoção, deixe vazio.${texto.length > LIMITE_PROMOCAO - 200 ? ` ${texto.length} de ${LIMITE_PROMOCAO} letras.` : ""}`}
            >
              <textarea rows={5} maxLength={LIMITE_PROMOCAO} readOnly={promocao.gerada} value={texto}
                placeholder={"Combo 1: 1 nhoque muçarela + 1 canelone de brócolis por R$ 74,90"}
                onChange={(e) => { if (!promocao.gerada) mudar("promotions_combo", e.target.value); }}
                className={`${AREA} min-h-32 ${promocao.gerada ? "!bg-surface-2 text-ink-2" : ""}`} />
            </Campo>
            {alerta && <AvisoCampo icone="warning">{alerta}</AvisoCampo>}
          </Bloco>
        )}

        {ehEquipe && (
          <Bloco {...bloco("pagina")} icone="campaign" titulo="Página do Facebook (só equipe)" resumo={form.facebook_page_id || "Sem o ID da Página"}>
            <Campo rotulo="ID da Página" dica="Para contar as conversões do anúncio. Fica na Página do Facebook, em Sobre.">
              <input type="text" inputMode="numeric" placeholder="Ex.: 123456789012345" value={form.facebook_page_id || ""} onChange={(e) => mudar("facebook_page_id", e.target.value)} className={ENTRADA} />
            </Campo>
          </Bloco>
        )}
      </div>
    </div>
  );
}
