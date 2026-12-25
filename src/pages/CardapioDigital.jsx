// "Cardápio digital" (10/11/2026, ESPEC do cardápio  4; piloto Imirim). Área da franqueada, fora do Meu robô.
// Ordem no celular = o que mais se faz aqui (24/12/2026, uso de 30 dias): link (270 cópias) · o que atrapalha a venda ·
// promoções (244 salvas) · resultado · entrega de hoje (5 pausas) e cupom fechados · produtos fechado · atalho do Meu robô.
// No computador (xl) são duas colunas: à esquerda link, avisos e promoções; à direita resultado, entrega, cupom e atalho. Junção com o Meu robô (10/11/2026, docs/2026-11-10-juncao-meu-robo-cardapio.md): aqui é "vender pelo
// link hoje" (ligar, divulgar, pausar a entrega hoje, promoção inteira, produtos, resultado); como a unidade funciona
// (horários, prazo, frete, pagamento) só no Meu robô, com atalho para o cartão exato. Pausa e promoção aparecem antes de ligar. Menu: chave cardapio_digital (desde 10/11/2026 ligada para a REDE; desligada por unidade = freio de
// emergência, o menu some e a página volta para a Início). Admin vê sempre, escolhe a unidade e vê a adesão da rede.
// Ligar = checklist do banco em dia (cardapio_checklist, SQL 2026-11-10f); o link nasce do nome da unidade.
// Dados: RPCs cardapio_painel / cardapio_resultado / cardapio_configurar / cardapio_produtos_visiveis
// (site/pedido/supabase/2026-11-10-cardapio-painel.sql). Nada aqui cita o pacote mensal.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import AvisoLinha from "@/components/shared/AvisoLinha";
import PageHeader from "@/components/shared/PageHeader";
import ErrorState from "@/components/shared/ErrorState";
import FranchisePicker from "@/components/shared/FranchisePicker";
import { LINK_ACAO, LISTA } from "@/components/shared/adminUi";
import InicioFeriado from "@/components/dashboard/inicio/InicioFeriado";
import LinkCard, { PrimeiroUsoCard } from "@/components/cardapio/LinkCard";
import PendenciasCard from "@/components/cardapio/PendenciasCard";
import EntregaHojeCard, { EntregaPausada, pausaDeAgora } from "@/components/cardapio/EntregaHojeCard";
import ResultadoCards, { PERIODOS } from "@/components/cardapio/ResultadoCards";
import PromocoesLista from "@/components/cardapio/PromocoesLista";
import PromocaoForm from "@/components/cardapio/PromocaoForm";
import CupomForm from "@/components/cardapio/CupomForm";
import ProdutosLista from "@/components/cardapio/ProdutosLista";
import AdesaoRede from "@/components/cardapio/AdesaoRede";
import FreteConsumoCard from "@/components/cardapio/FreteConsumoCard";
import { useAuth } from "@/lib/AuthContext";
import { useFeatureFlagState } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { getAvailableFranchises, resolveActiveFranchise } from "@/lib/franchiseUtils";
import { listarFranquias } from "@/lib/franchisesCache";
import { FranchiseConfiguration, getCardapioPainel, getCardapioResultado, cardapioConfigurar, cardapioProdutosVisiveis } from "@/entities/all";
import { comPendentes, especiaisDaSemana, itensDoChecklist, linkMeuRobo, mensagemErroCardapio, pendencias } from "@/lib/cardapioDigital";
import { MAX_PROMOS, regrasAtivas } from "@/lib/promocaoRegras";
import { hojeBRT } from "@/lib/horarioEspecial";
import { registrarEvento } from "@/lib/telemetria";

const TITULO = "Cardápio digital";
const SUBTITULO = "O pedido chega pronto no seu WhatsApp.";
const INVOLUCRO = "mx-auto max-w-6xl space-y-3 px-4 pb-6 pt-4 sm:px-6 md:space-y-4 md:pt-6 lg:px-8";
const PILHA = "min-w-0 space-y-3 md:space-y-4";
const GRADE = `${PILHA} xl:grid xl:grid-cols-2 xl:items-start xl:gap-4 xl:space-y-0`;

/** O que vem no ?promo= abre o formulário? Um índice da lista, um tipo novo (cabendo mais uma) ou o texto livre (sem outra ativa). */
function promoValida(promo, regras) {
  if (/^\d$/.test(promo || "")) return !!regras[Number(promo)];
  if (promo === "livre") return regras.length === 0;
  return ["nova", "kit", "percentual", "brinde"].includes(promo) && regras.length < MAX_PROMOS;
}

function Esqueleto() {
  return (
    <div className={GRADE} aria-busy="true">
      {[["h-60", "h-44", "h-56"], ["h-80", "h-20", "h-20", "h-20"]].map((coluna, i) => (
        <div key={i} className={PILHA}>{coluna.map((h, k) => <Skeleton key={k} className={`${h} rounded-2xl motion-reduce:animate-none`} />)}</div>
      ))}
    </div>
  );
}

export default function CardapioDigital() {
  const { user, selectedFranchise, setSelectedFranchise } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "manager";
  const isFranqueado = user?.role === "franchisee";
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const dias = PERIODOS.some((p) => String(p.dias) === searchParams.get("periodo")) ? Number(searchParams.get("periodo")) : 7;
  const queryClient = useQueryClient();
  const [franquias, setFranquias] = useState(null);
  const [salvando, setSalvando] = useState(null); // "ativo" | "bio" | "promocao" | "cupom" | "pausa" | "whatsapp"
  const [salvandoIds, setSalvandoIds] = useState(() => new Set());
  // "Mostrar" em voo ({id: visivel}): todo dado que chega do servidor (refetch de foco, resposta de outra gravação) passa
  // por comPendentes, então nunca desfaz um toque que ainda não voltou (code review 10/11/2026)
  const pendentesRef = useRef(new Map());

  useEffect(() => {
    let vivo = true;
    listarFranquias().then((l) => vivo && setFranquias(l || []), () => vivo && setFranquias([]));
    return () => { vivo = false; };
  }, []);

  const unidade = useMemo(() => (franquias ? resolveActiveFranchise(franquias, user, selectedFranchise) : null), [franquias, user, selectedFranchise]);
  const evo = unidade?.evolution_instance_id || null;
  const { value: chaveLigada, resolved: chaveResolvida } = useFeatureFlagState(FEATURE_KEYS.CARDAPIO_DIGITAL, evo || undefined);
  const pode = !!evo && (isAdmin || chaveLigada);

  const painelQ = useQuery({
    queryKey: ["cardapio-painel", evo],
    queryFn: ({ signal }) => getCardapioPainel(evo, { signal }).then((p) => comPendentes(p, pendentesRef.current)),
    enabled: pode,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: "always",
  });
  const painel = painelQ.data;
  const primeiroUso = !!painel && !painel.ativo && !painel.ja_usou;
  const resultadoQ = useQuery({
    queryKey: ["cardapio-resultado", evo, dias],
    queryFn: ({ signal }) => getCardapioResultado(evo, dias, { signal }),
    enabled: pode && !!painel && !primeiroUso,
    staleTime: 5 * 60 * 1000,
  });

  const hoje = hojeBRT();
  const itensPendentes = useMemo(() => pendencias(painel, { hojeISO: hoje }), [painel, hoje]);

  // ---------- promoção em tela inteira (?promo=): o voltar do celular fecha só o formulário ----------
  const promo = searchParams.get("promo");
  const promoAberta = !!painel && promoValida(promo, regrasAtivas(painel.promocao_regras));
  const rolagem = useRef(null); // onde a lista estava quando o formulário abriu (quem rola é o body)
  const rascunho = useRef(null); // { evo, promo, dados }: o que ela tinha preenchido quando saiu sem salvar
  const evoAgora = useRef(evo);
  evoAgora.current = evo;
  const semPromo = useCallback(() => {
    const q = new URLSearchParams(window.location.search);
    q.delete("promo");
    setSearchParams(q, { replace: true });
  }, [setSearchParams]);
  const abrirPromo = (valor, dados = null) => {
    rascunho.current = dados ? { evo, promo: valor, dados } : null;
    rolagem.current = document.body.scrollTop;
    const q = new URLSearchParams(searchParams);
    q.set("promo", valor);
    q.delete("bloco");
    setSearchParams(q, { state: { daTela: true } });
    registrarEvento("cardapio_promo_aberta", { detalhe: /^\d$/.test(valor) ? "editar" : valor, semClarity: true });
  };
  // aberto por aqui = volta um passo (o histórico não acumula); aberto por link = só tira o ?promo=
  const saindo = useRef(false);
  const fecharPromo = () => {
    if (saindo.current) return;
    saindo.current = true;
    if (location.state?.daTela) navigate(-1); else semPromo();
  };
  const largouSemSalvar = (daUnidade, valor, dados) => {
    if (evoAgora.current !== daUnidade) return;
    toast.info("A promoção não foi salva.", { duration: 8000, action: { label: "Continuar", onClick: () => { if (evoAgora.current === daUnidade) abrirPromo(valor, dados); } } });
  };
  const unidadeDaPromo = useRef(null);
  useLayoutEffect(() => {
    if (!promo) {
      saindo.current = false;
      if (unidadeDaPromo.current) {
        unidadeDaPromo.current = null;
        if (rolagem.current !== null) document.body.scrollTop = rolagem.current;
        else document.getElementById("bloco-promocao")?.scrollIntoView({ block: "start" });
        rolagem.current = null;
      }
      return;
    }
    if (!painel) return;
    // link velho, lista cheia ou troca de unidade com o formulário aberto: fecha em vez de editar a promoção errada
    if (!promoAberta || (unidadeDaPromo.current && unidadeDaPromo.current !== evo)) {
      if (!saindo.current) { rolagem.current = 0; semPromo(); }
      return;
    }
    if (!unidadeDaPromo.current) document.body.scrollTop = 0;
    unidadeDaPromo.current = evo;
  }, [promo, promoAberta, painel, evo, semPromo]);
  // feriado sem resposta (item do checklist do banco): a mesma pergunta de um toque da Início
  const feriadoAberto = isFranqueado && !!painel?.ativo && (painel.checklist || []).some((c) => c.id === "feriado" && !c.ok);
  const feriadoQ = useQuery({
    queryKey: ["cardapio-feriado", evo],
    queryFn: ({ signal }) => FranchiseConfiguration.filter({ franchise_evolution_instance_id: evo }, null, 1, { signal }).then((l) => l?.[0] || null),
    enabled: feriadoAberto,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (painel?.evo) registrarEvento("cardapio_tela_aberta");
  }, [painel?.evo]);
  // ?bloco=promocao (atalho "Mudar em Cardápio digital › Promoção" do Meu robô) ou ?bloco=produtos ("Mostrar no
  // cardápio" do Gerar cardápio, 13/11/2026): rola até o bloco quando ele existir
  // (uma vez só: o painel muda a cada gravação e refetch, e a página não pode pular de volta para a promoção)
  const blocoPedido = searchParams.get("bloco");
  const rolouRef = useRef(false);
  const temPainel = !!painel;
  useEffect(() => {
    if (!["promocao", "produtos"].includes(blocoPedido) || !temPainel || rolouRef.current) return undefined;
    const t = setTimeout(() => {
      const alvo = document.getElementById(`bloco-${blocoPedido}`);
      if (!alvo) return;
      rolouRef.current = true;
      alvo.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 300);
    return () => clearTimeout(t);
  }, [blocoPedido, temPainel]);
  // telemetria da adesão: viu o checklist (desligado), com o que faltava; uma vez por unidade aberta
  const checklistVisto = useRef(null);
  useEffect(() => {
    if (!painel?.evo || painel.ativo || checklistVisto.current === painel.evo) return;
    checklistVisto.current = painel.evo;
    const falta = itensDoChecklist(painel).filter((i) => i.estado === "trava").map((i) => i.id);
    registrarEvento("cardapio_checklist_visto", { detalhe: falta.length ? falta.join(",") : "pronto", semClarity: true });
  }, [painel]);

  // ---------- quem pode ver ----------
  if (user && !isAdmin && !isFranqueado) return <Navigate to="/Dashboard" replace />;
  if (isFranqueado && evo && chaveResolvida && !chaveLigada) return <Navigate to="/Dashboard" replace />;

  const cabecalho = (
    <PageHeader titulo={TITULO} subtitulo={SUBTITULO}
      situacao={isAdmin && unidade && searchParams.get("visao") !== "rede" ? `Unidade: ${String(unidade.name || unidade.city || "").replace(/^Maxi Massas\s+/i, "")}` : undefined} />
  );

  if (!franquias || (evo && !chaveResolvida && !isAdmin)) {
    return <div className={INVOLUCRO}>{cabecalho}<Esqueleto /></div>;
  }
  const verRede = isAdmin && (searchParams.get("visao") === "rede" || !unidade);
  const abrirUnidade = (f) => {
    setSelectedFranchise?.(f);
    const q = new URLSearchParams(searchParams);
    q.delete("visao");
    setSearchParams(q, { replace: true });
  };
  if (verRede) {
    return (
      <div className={INVOLUCRO}>
        {cabecalho}
        <AdesaoRede franquias={franquias} onAbrir={abrirUnidade} />
        <FreteConsumoCard modo="rede" franchiseId={(franquias || [])[0]?.evolution_instance_id} />
      </div>
    );
  }
  if (!unidade) {
    return (
      <div className={INVOLUCRO}>
        {cabecalho}
        <FranchisePicker franchises={getAvailableFranchises(franquias, user)} title="Cardápio de qual unidade?" />
      </div>
    );
  }

  // ---------- ações ----------
  const chavePainel = ["cardapio-painel", evo];
  const gravarPainel = (novo) => queryClient.setQueryData(chavePainel, comPendentes(novo, pendentesRef.current));
  const configurar = async (qual, campos, ok) => {
    setSalvando(qual);
    try {
      const novo = await cardapioConfigurar(evo, campos);
      gravarPainel(novo);
      ok?.(novo);
      return true;
    } catch (e) {
      const msg = mensagemErroCardapio(e, "Não deu para salvar. Tente de novo.");
      toast.error(msg);
      if (qual === "ativo" && campos.ativo === true) registrarEvento("cardapio_ligar_recusado", { detalhe: `servidor: ${msg}`, semClarity: true });
      return false;
    } finally {
      setSalvando(null);
    }
  };
  // 10i: sem WhatsApp público, com o robô conectado: usa o número do robô (a franqueada confirmou no checklist)
  const usarRobo = () => configurar("whatsapp", { whatsapp_do_robo: true }, () => {
    toast.success("Pronto. Os pedidos do cardápio vão chegar no WhatsApp do robô.");
    registrarEvento("cardapio_whatsapp_do_robo", { semClarity: true });
  });
  // junção 10/11: promoção "do meu jeito" = frase do cliente (promocao_cliente) + texto do robô (promotions_combo, SQL 10n);
  // encerra a estruturada no mesmo toque (o banco grava a regra antes do texto)
  const salvarPromoLivre = ({ cliente, robo }) => configurar("promocao", { promocao_regras: [], promocao_cliente: cliente, promocao_robo: robo }, () => {
    toast.success("Promoção salva. O cardápio e o robô já mostram.");
    registrarEvento("cardapio_promo_livre_salva", { semClarity: true });
  });
  // tocou em ligar com item vermelho (não foi ao servidor): conta o que faltava
  const recusado = (ids) => registrarEvento("cardapio_ligar_recusado", { detalhe: ids.join(",") || "?", semClarity: true });
  const ligar = (v) => configurar("ativo", { ativo: v }, () => {
    if (v) toast.success("Cardápio ligado.");
    // 4 desligados em 30 dias, 3 religados logo depois: o aviso traz a volta
    else toast.success("Cardápio em pausa. O robô para de mandar o link.", { duration: 10000, action: { label: "Ligar de novo", onClick: () => ligar(true) } });
    registrarEvento(v ? "cardapio_ligado" : "cardapio_desligado");
  });
  const marcarBio = () => configurar("bio", { link_bio: true }, () => {
    toast.success("Anotado. Obrigado!");
    registrarEvento("cardapio_bio_marcada");
  });
  // kit / leve N: a frase escrita à mão sai (senão ela ficaria no cardápio no lugar do texto da regra)
  // 12/11: até 3 promoções ativas; o cartão manda a LISTA inteira já com a promoção nova/editada no lugar (o banco valida só a que mudou)
  const salvarPromocao = (regras) => configurar("promocao", { promocao_regras: regras, promocao_cliente: null }, () => {
    toast.success("Promoção salva. O robô já oferece.");
    registrarEvento("cardapio_promocao_salva", { detalhe: `${regras.length} ativa(s)`, semClarity: true });
  });
  // encerrar UMA: manda as que sobram; só zera o texto livre do robô quando não sobra nenhuma (o banco recusa texto livre com kit ativo)
  const encerrarPromocao = (restantes) => configurar("promocao",
    restantes.length ? { promocao_regras: restantes, promocao_cliente: null } : { promocao_regras: [], promocao_cliente: null, promocao_robo: null }, () => {
    toast.success("Promoção encerrada.");
    registrarEvento("cardapio_promocao_encerrada", { detalhe: `${restantes.length} sobrou(aram)`, semClarity: true });
  });
  // v8: entrega de hoje (pausa volta sozinha; vale para o cardápio e o robô)
  const pausarEntrega = (quando) => configurar("pausa", { entrega_pausa: quando }, () => {
    toast.success(quando === null ? "Entrega de volta no cardápio." : quando === "hoje" ? "Entrega pausada hoje. Volta sozinha amanhã." : `Entrega pausada até as ${quando}.`);
    registrarEvento(quando === null ? "cardapio_entrega_voltou" : "cardapio_entrega_pausada");
  });
  // 11/11: cupom de desconto (cartão abaixo da Promoção; vale para o cardápio e para o robô). Desligado por padrão em toda unidade.
  const salvarCupom = (cupom, como) => configurar("cupom", { cupom }, () => {
    toast.success(como === "ligado" ? "Cupom ligado. O cardápio e o robô já aceitam o código."
      : como === "desligado" ? "Cupom desligado." : "Cupom salvo.");
    registrarEvento(como === "ligado" ? "cardapio_cupom_ligado" : como === "desligado" ? "cardapio_cupom_desligado" : "cardapio_cupom_salvo", { semClarity: true });
  });
  const mostrar = async (ids, visivel) => {
    // só os itens DESTE toque voltam se falhar (os outros toques em voo ficam como estão)
    const antes = new Map((painel?.produtos || []).filter((p) => ids.includes(p.id)).map((p) => [p.id, p.visivel !== false]));
    await queryClient.cancelQueries({ queryKey: chavePainel }); // refetch em voo não sobrescreve o toque
    ids.forEach((i) => pendentesRef.current.set(i, visivel));
    setSalvandoIds((s) => new Set([...s, ...ids]));
    queryClient.setQueryData(chavePainel, (p) => comPendentes(p, pendentesRef.current));
    try {
      await cardapioProdutosVisiveis(evo, ids, visivel);
      ids.forEach((i) => { if (pendentesRef.current.get(i) === visivel) pendentesRef.current.delete(i); });
      toast.success(visivel ? "Volta a aparecer no cardápio." : ids.length > 1 ? `${ids.length} produtos escondidos do cardápio.` : "Escondido do cardápio.");
      registrarEvento(visivel ? "cardapio_produto_mostrar" : "cardapio_produto_esconder");
    } catch (e) {
      ids.forEach((i) => { if (pendentesRef.current.get(i) === visivel) pendentesRef.current.delete(i); });
      queryClient.setQueryData(chavePainel, (p) => p && comPendentes(
        { ...p, produtos: p.produtos.map((x) => (antes.has(x.id) && !pendentesRef.current.has(x.id) ? { ...x, visivel: antes.get(x.id) } : x)) },
        pendentesRef.current));
      toast.error(mensagemErroCardapio(e, "Não deu para salvar. Tente de novo."));
    } finally {
      setSalvandoIds((s) => { const n = new Set(s); ids.forEach((i) => n.delete(i)); return n; });
    }
  };
  const mudarDias = (d) => {
    const q = new URLSearchParams(searchParams);
    if (d === 7) q.delete("periodo"); else q.set("periodo", String(d));
    setSearchParams(q, { replace: true });
  };

  const pausa = pausaDeAgora(painel, hoje);
  const especiais = especiaisDaSemana(painel?.horario_especial, hoje);
  const entregaPausada = pausa.pausada && <EntregaPausada texto={pausa.texto} salvando={salvando === "pausa"} onPausar={pausarEntrega} />;
  if (promoAberta) {
    return (
      <div className={`${INVOLUCRO} !pb-28`}>
        <PageHeader voltar={{ onClick: fecharPromo, label: "Cardápio digital" }} titulo={/^\d$/.test(promo) || (promo === "livre" && (painel.promocao_texto || painel.promocao_cliente)) ? "Editar promoção" : "Nova promoção"}
          subtitulo="Vale no cardápio e no robô." situacao={isAdmin ? `Unidade: ${String(unidade.name || unidade.city || "").replace(/^Maxi Massas\s+/i, "")}` : undefined} />
        <PromocaoForm key={`${evo}-${promo}`} painel={painel} hojeISO={hoje} aberto={promo} salvando={salvando === "promocao"} onSalvar={salvarPromocao} onSalvarLivre={salvarPromoLivre}
          inicial={rascunho.current?.evo === evo && rascunho.current?.promo === promo ? rascunho.current.dados : null} onLargou={(dados) => largouSemSalvar(evo, promo, dados)} onFechar={fecharPromo} />
      </div>
    );
  }
  const promocoes = painel && (
    <PromocoesLista painel={painel} hojeISO={hoje} salvando={salvando === "promocao"} onAbrir={(valor) => abrirPromo(valor)} onEncerrar={encerrarPromocao} />
  );
  const entregaECupom = painel && (
    <>
      {!pausa.pausada && <EntregaHojeCard painel={painel} salvando={salvando === "pausa"} onPausar={pausarEntrega} />}
      <CupomForm painel={painel} hojeISO={hoje} salvando={salvando === "cupom"} onSalvar={salvarCupom} />
    </>
  );
  // horário, entrega, frete e pagamento moram no Meu robô: uma linha leva até lá (com o dia especial desta semana à vista)
  const atalhoMeuRobo = (
    <div className={LISTA}>
      <AvisoLinha tom="neutro" icone="schedule" titulo="Horários, frete e pagamento"
        detalhe={especiais.length ? especiais.join(" · ") : "Ficam no Meu robô e valem aqui também."} to={linkMeuRobo()} />
    </div>
  );

  return (
    <div className={INVOLUCRO}>
      {cabecalho}

      {painelQ.isLoading ? (
        <Esqueleto />
      ) : painelQ.isError || !painel ? (
        <ErrorState cartao texto="Confira a internet e tente de novo." onTentarNovamente={() => painelQ.refetch()} />
      ) : primeiroUso ? (
        <>
          {entregaPausada}
          <PrimeiroUsoCard painel={painel} ligando={salvando === "ativo"} onLigar={ligar} onRecusado={recusado}
            onUsarRobo={usarRobo} salvandoRobo={salvando === "whatsapp"} />
          {/* junção 10/11: pausa e promoção valem também para o robô, então aparecem antes de ligar */}
          <div className={GRADE}>
            {promocoes}
            <div className={PILHA}>
              {entregaECupom}
              {atalhoMeuRobo}
            </div>
          </div>
        </>
      ) : (
        <>
          {entregaPausada}
          {feriadoAberto && (
            <InicioFeriado evoId={evo} config={feriadoQ.data} className="" onMudou={() => { feriadoQ.refetch(); painelQ.refetch(); }} />
          )}
          <div className={GRADE}>
            <div className={PILHA}>
              <LinkCard painel={painel} emDia={!itensPendentes.length && !feriadoAberto && !pausa.pausada} ligando={salvando === "ativo"} onLigar={ligar} onRecusado={recusado}
                onUsarRobo={usarRobo} salvandoRobo={salvando === "whatsapp"} faltaBio={itensPendentes.some((i) => i.id === "bio")} onBio={marcarBio} marcandoBio={salvando === "bio"} />
              <PendenciasCard itens={itensPendentes.filter((i) => i.id !== "bio")} nomeUnidade={painel.nome}
                onPromocao={(indice) => abrirPromo(indice === null ? "livre" : String(indice))} />
              {promocoes}
            </div>
            <div className={PILHA}>
              <ResultadoCards dias={dias} onDias={mudarDias} resultado={resultadoQ.data} carregando={resultadoQ.isLoading}
                erro={resultadoQ.isError} onTentar={() => resultadoQ.refetch()} />
              {entregaECupom}
              {atalhoMeuRobo}
            </div>
          </div>
          <ProdutosLista produtos={painel.produtos} salvandoIds={salvandoIds} onMostrar={mostrar} />
          {/* só a equipe olha a cota do Google; a franqueada via o número sem nada para fazer com ele */}
          {isAdmin && <FreteConsumoCard franchiseId={evo} />}
        </>
      )}

      {isAdmin && <Link to="/CardapioDigital?visao=rede" className={LINK_ACAO}>Ver a adesão da rede</Link>}
    </div>
  );
}
