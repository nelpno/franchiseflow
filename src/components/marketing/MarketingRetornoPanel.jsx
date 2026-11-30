import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addMonths, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getMarketingAttribution, getBiTrafegoAdmin } from "@/entities/all";
import { MARKETING_TAX_PCT, marketingLiquid } from "@/lib/franchiseUtils";
import { formatBRL, formatBRLInteger } from "@/lib/formatters";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import {
  MIN_COMPRADORES,
  ROTULO_LEITURA,
  gerarAcoes,
  prepararUnidades,
  linhasPorGrupo,
  unidadesComAtencao,
  refDaRede,
  tiraMarca,
} from "@/lib/biTrafegoAcoes";
import BiAcoesAgora from "@/components/marketing/BiAcoesAgora";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MaterialIcon from "@/components/ui/MaterialIcon";

/**
 * BI de tráfego pago do admin: o que fazer agora (ações por unidade) e, abaixo, a leitura de apoio
 * por unidade, por massa e por vídeo × imagem.
 *
 * Duas formas de contar a venda de anúncio, SEMPRE rotuladas (se a tela mostrar só uma, alguém acha
 * que a outra errou):
 *  - "Retorno do mês" (app, get_marketing_attribution): toda venda do contato que veio de anúncio,
 *    inclusive recompra de quem já era cliente. Rede em nov/2026: 4,9×.
 *  - "Primeiros 7 dias" (gestor de tráfego, get_bi_trafego_admin): só quem comprou em até 7 dias depois
 *    do clique, por isso só vai até D-8. Rede 1 a 22/11: 2,3×.
 * A tabela de unidade mostra as duas lado a lado, com o cabeçalho dizendo qual é qual.
 *
 * Regras de leitura: sem cor com menos de 30 compradores; rastreio fraco vira selo no lugar do
 * número; custo por conversa só como número de apoio, nunca com cor.
 */

const ORDENACOES = [
  { valor: "atencao", rotulo: "Precisa de atenção", icone: "warning" },
  { valor: "retorno", rotulo: "Maior retorno", icone: "trending_up" },
  { valor: "pior", rotulo: "Pior retorno", icone: "trending_down" },
  { valor: "custo", rotulo: "Menor R$ por comprador", icone: "sell" },
  { valor: "receita", rotulo: "Mais receita de anúncio", icone: "payments" },
  { valor: "verba", rotulo: "Maior verba", icone: "payments" },
];

const LINHAS_INICIAIS = 15;

const VISOES = [
  { valor: "unidade", rotulo: "Por unidade" },
  { valor: "massa", rotulo: "Por massa" },
  { valor: "tipo", rotulo: "Vídeo × imagem" },
];

function corDoRetorno(roas) {
  if (roas == null) return { texto: "text-ink-3", fundo: "bg-surface-2" };
  if (roas < 1) return { texto: "text-brand", fundo: "bg-brand/10" };
  if (roas < 3) return { texto: "text-brand-gold-ink", fundo: "bg-brand-gold/15" };
  return { texto: "text-ok-ink", fundo: "bg-ok/10" };
}

const COR_LEITURA = {
  poucos: "bg-surface-2 text-ink-3",
  bom: "bg-ok/10 text-ok-ink",
  media: "bg-surface-2 text-ink-2",
  caro: "bg-brand-gold/15 text-brand-gold-ink",
};

const vezes = (n) => `${n.toFixed(1).replace(".", ",")}×`;
const dataBR = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

function opcoesDeMes() {
  const agora = new Date();
  return [0, -1, -2, -3].map((i) => {
    const d = addMonths(agora, i);
    const l = format(d, "MMMM yyyy", { locale: ptBR });
    return { value: format(d, "yyyy-MM"), label: l.charAt(0).toUpperCase() + l.slice(1) };
  });
}

// Mês que já tem pelo menos um dia de clique com 7 dias fechados (hoje menos 8 dias).
function mesInicial() {
  const d = new Date();
  d.setDate(d.getDate() - 8);
  return format(d, "yyyy-MM");
}

export default function MarketingRetornoPanel({ month: mesDeFora }) {
  const mountedRef = useRef(true);
  const [month, setMonth] = useState(mesDeFora || mesInicial());
  const [linhas, setLinhas] = useState([]);
  const [bi, setBi] = useState(null);
  const [biErro, setBiErro] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    setBiErro(false);
    try {
      // a leitura dos 7 dias é nova e pesada: se falhar, o retorno do mês continua aparecendo
      const [dados, leitura] = await Promise.all([
        getMarketingAttribution(month),
        getBiTrafegoAdmin(month).catch(() => {
          if (mountedRef.current) setBiErro(true);
          return null;
        }),
      ]);
      if (mountedRef.current) {
        setLinhas(dados);
        setBi(leitura);
      }
    } catch (e) {
      if (mountedRef.current) {
        setErro(safeErrorMessage(e, "Não foi possível carregar o retorno da verba."));
      }
    } finally {
      if (mountedRef.current) setCarregando(false);
    }
  }, [month]);

  useEffect(() => {
    mountedRef.current = true;
    carregar();
    return () => {
      mountedRef.current = false;
    };
  }, [carregar]);

  const seletor = (
    <Select value={month} onValueChange={setMonth}>
      <SelectTrigger className="min-h-[40px] w-full sm:w-48" aria-label="Mês">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoesDeMes().map((m) => (
          <SelectItem key={m.value} value={m.value}>
            {m.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  let corpo;
  if (carregando) {
    corpo = (
      <div className="space-y-3">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  } else if (erro) {
    corpo = (
      <Card className="border-0 shadow-sm">
        <CardContent className="p-6 flex flex-col items-center gap-3 text-center">
          <MaterialIcon icon="cloud_off" size={32} className="text-ink-3" />
          <p className="text-sm text-ink-2">{erro}</p>
          <Button variant="outline" size="sm" className="min-h-[40px]" onClick={carregar}>
            <MaterialIcon icon="refresh" size={16} className="mr-1" />
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  } else {
    corpo = <RetornoDaVerba linhas={linhas} month={month} bi={bi} biErro={biErro} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-ink font-plus-jakarta">Inteligência do tráfego pago</h2>
          <p className="text-sm text-ink-2">O que está dando certo, o que está gastando à toa e o que fazer em cada unidade.</p>
        </div>
        {seletor}
      </div>
      {corpo}
    </div>
  );
}

/**
 * Parte pura: recebe as linhas da RPC e desenha. Separada do container de proposito —
 * e o que permite o smoke test renderizar a tabela com os dados REAIS do banco em Node,
 * sem browser e sem login. `bi` (leitura dos 7 dias) e opcional: sem ele a tela e a de antes.
 */
export function RetornoDaVerba({ linhas, month, bi = null, biErro = false }) {
  const [ordem, setOrdem] = useState(bi ? "atencao" : "retorno");
  const [visao, setVisao] = useState("unidade");
  const [verTodas, setVerTodas] = useState(false);

  const comCalculo = useMemo(
    () =>
      linhas.map((l) => {
        const bruto = parseFloat(l.verba_bruta) || 0;
        const liquido = marketingLiquid(bruto);
        const receitaAnuncio = parseFloat(l.receita_anuncio) || 0;
        return {
          ...l,
          bruto,
          liquido,
          receitaAnuncio,
          receitaTotal: parseFloat(l.receita_total) || 0,
          receitaNovos: parseFloat(l.receita_novos_anuncio) || 0,
          roas: liquido > 0 ? receitaAnuncio / liquido : null,
        };
      }),
    [linhas]
  );

  // leitura dos 7 dias + ações (motor puro)
  const unidadesBi = useMemo(() => (bi ? prepararUnidades(bi, linhas) : []), [bi, linhas]);
  const porId = useMemo(() => new Map(unidadesBi.map((u) => [u.franchise_id, u])), [unidadesBi]);
  const { acoes, totalCandidatas } = useMemo(
    () => (bi ? gerarAcoes(bi, linhas) : { acoes: [], totalCandidatas: 0 }),
    [bi, linhas]
  );
  const atencao = useMemo(() => unidadesComAtencao(unidadesBi, acoes), [unidadesBi, acoes]);
  const massas = useMemo(() => (bi ? linhasPorGrupo(bi.massas, bi) : []), [bi]);
  const tipos = useMemo(() => (bi ? linhasPorGrupo(bi.tipos, bi) : []), [bi]);
  const refRede = bi ? refDaRede(bi) : null;

  const ordenadas = useMemo(() => {
    const arr = [...comCalculo];
    const bi7 = (l) => porId.get(l.franchise_id);
    // quem nao pagou verba no mes nao tem retorno: vai para o fim, em qualquer ordenacao
    const semVerbaPorUltimo = (a, b, cmp) => {
      if (a.roas == null && b.roas == null) return b.receitaAnuncio - a.receitaAnuncio;
      if (a.roas == null) return 1;
      if (b.roas == null) return -1;
      return cmp(a, b);
    };
    if (ordem === "retorno") arr.sort((a, b) => semVerbaPorUltimo(a, b, (x, y) => y.roas - x.roas));
    else if (ordem === "pior") arr.sort((a, b) => semVerbaPorUltimo(a, b, (x, y) => x.roas - y.roas));
    else if (ordem === "receita") arr.sort((a, b) => b.receitaAnuncio - a.receitaAnuncio);
    else if (ordem === "custo") {
      // só entra no topo quem tem amostra: custo de 2 compradores é sorte, não ranking
      const chave = (l) => {
        const u = bi7(l);
        return u && u.rastreio === "ok" && u.compradores >= MIN_COMPRADORES ? u.rpc : Infinity;
      };
      arr.sort((a, b) => chave(a) - chave(b) || b.receitaAnuncio - a.receitaAnuncio);
    } else if (ordem === "atencao") {
      const peso = (l) => (atencao.get(l.franchise_id)?.grave ? 0 : atencao.has(l.franchise_id) ? 1 : 2);
      arr.sort((a, b) => peso(a) - peso(b) || (bi7(b)?.gasto || 0) - (bi7(a)?.gasto || 0));
    } else arr.sort((a, b) => b.bruto - a.bruto);
    return arr;
  }, [comCalculo, ordem, porId, atencao, bi]);

  const total = useMemo(() => {
    const t = comCalculo.reduce(
      (acc, l) => ({
        liquido: acc.liquido + l.liquido,
        receitaAnuncio: acc.receitaAnuncio + l.receitaAnuncio,
        receitaTotal: acc.receitaTotal + l.receitaTotal,
        receitaNovos: acc.receitaNovos + l.receitaNovos,
        clientesNovos: acc.clientesNovos + (l.clientes_novos_anuncio || 0),
      }),
      { liquido: 0, receitaAnuncio: 0, receitaTotal: 0, receitaNovos: 0, clientesNovos: 0 }
    );
    return {
      ...t,
      roas: t.liquido > 0 ? t.receitaAnuncio / t.liquido : null,
      roasNovos: t.liquido > 0 ? t.receitaNovos / t.liquido : null,
      pctReceita: t.receitaTotal > 0 ? (100 * t.receitaAnuncio) / t.receitaTotal : 0,
    };
  }, [comCalculo]);

  // Mes corrente: o numero esta parcial. Omitir isso faz todo dia 2 a rede parecer em queda.
  const mesCorrente = month === new Date().toISOString().slice(0, 7);
  const diaDeHoje = new Date().getDate();
  const nomesDe = (id) => porId.get(id)?.nome || tiraMarca(id);

  if (comCalculo.length === 0) {
    return (
      <Card className="border-0 shadow-sm">
        <CardContent className="p-6 text-center">
          <MaterialIcon icon="query_stats" size={32} className="text-ink-4 mb-2" />
          <p className="text-sm text-ink-2">Nenhuma venda nem verba registrada neste mês.</p>
        </CardContent>
      </Card>
    );
  }

  const ate = bi?.periodo?.ate;
  const periodoTexto = bi && !bi.periodo.vazio ? `de ${dataBR(bi.periodo.ini)} a ${dataBR(ate)}` : "";
  const biOk = bi && !bi.periodo.vazio;

  return (
    <div className="space-y-5">
      {biOk && (
        <BiAcoesAgora acoes={acoes} totalCandidatas={totalCandidatas} nomesDe={nomesDe} periodoTexto={periodoTexto} />
      )}
      {bi?.periodo?.vazio && (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 text-sm text-ink-2">
            Este mês ainda não tem nenhum clique com 7 dias fechados: o comprador só aparece 7 dias depois do clique.
            Veja o mês anterior ou volte em alguns dias.
          </CardContent>
        </Card>
      )}
      {biErro && (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 text-sm text-ink-2">
            Não foi possível carregar a leitura dos 7 dias (conversas, compradores e ações). O retorno do mês abaixo
            continua valendo.
          </CardContent>
        </Card>
      )}

      {/* Faixa da rede: dois jeitos de contar, cada um com o nome */}
      <div className="space-y-2">
        <div>
          <h3 className="text-base font-bold text-ink font-plus-jakarta">Retorno do mês, pelo app</h3>
          <p className="text-sm text-ink-2">
            Toda venda de quem chegou por anúncio, inclusive quem já era cliente e voltou a comprar
            {mesCorrente ? ` — mês em andamento, até o dia ${diaDeHoje}` : ""}
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-ink-3 mb-1">Receita de anúncio</p>
              <p className="text-lg font-bold text-ink">{formatBRLInteger(total.receitaAnuncio)}</p>
              <p className="text-xs text-ink-3 mt-1">
                {total.pctReceita.toFixed(1).replace(".", ",")}% de tudo que a rede vendeu
              </p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-ink-3 mb-1">Verba líquida</p>
              <p className="text-lg font-bold text-ink">{formatBRLInteger(total.liquido)}</p>
              <p className="text-xs text-ink-3 mt-1">já sem os {MARKETING_TAX_PCT}% do Meta</p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-ink-3 mb-1">Cada R$ 1 virou</p>
              <p className={`text-lg font-bold ${corDoRetorno(total.roas).texto}`}>
                {total.roas == null ? "—" : `R$ ${total.roas.toFixed(2).replace(".", ",")}`}
              </p>
              <p className="text-xs text-ink-3 mt-1">
                {total.roas == null
                  ? "sem verba no mês"
                  : `só clientes novos: R$ ${(total.roasNovos || 0).toFixed(2).replace(".", ",")}`}
              </p>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-ink-3 mb-1">Clientes novos</p>
              <p className="text-lg font-bold text-ink">{total.clientesNovos.toLocaleString("pt-BR")}</p>
              <p className="text-xs text-ink-3 mt-1">chegaram por anúncio neste mês</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {biOk && (
        <div className="space-y-2">
          <div>
            <h3 className="text-base font-bold text-ink font-plus-jakarta">Primeiros 7 dias depois do clique, pelo gestor de tráfego</h3>
            <p className="text-sm text-ink-2">
              Só quem comprou em até 7 dias depois de clicar no anúncio. Por isso a leitura vai de {dataBR(bi.periodo.ini)} a{" "}
              {dataBR(ate)}: clique mais novo ainda não teve os 7 dias.
              {bi.periodo.parcial ? " Mês em andamento." : ""}
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Card className="border-0 shadow-sm">
              <CardContent className="p-4">
                <p className="text-xs text-ink-3 mb-1">Meta gastou</p>
                <p className="text-lg font-bold text-ink">{formatBRLInteger(bi.rede.gasto)}</p>
                <p className="text-xs text-ink-3 mt-1">no período</p>
              </CardContent>
            </Card>
            <Card className="border-0 shadow-sm">
              <CardContent className="p-4">
                <p className="text-xs text-ink-3 mb-1">Conversas</p>
                <p className="text-lg font-bold text-ink">{Number(bi.rede.conversas).toLocaleString("pt-BR")}</p>
                <p className="text-xs text-ink-3 mt-1">pessoas que chamaram pelo anúncio</p>
              </CardContent>
            </Card>
            <Card className="border-0 shadow-sm">
              <CardContent className="p-4">
                <p className="text-xs text-ink-3 mb-1">Compradores</p>
                <p className="text-lg font-bold text-ink">{Number(bi.rede.compradores).toLocaleString("pt-BR")}</p>
                <p className="text-xs text-ink-3 mt-1">compraram em até 7 dias</p>
              </CardContent>
            </Card>
            <Card className="border-0 shadow-sm">
              <CardContent className="p-4">
                <p className="text-xs text-ink-3 mb-1">R$ por comprador</p>
                <p className="text-lg font-bold text-ink">{refRede ? formatBRL(refRede) : "—"}</p>
                <p className="text-xs text-ink-3 mt-1">quanto o anúncio gasta para cada um</p>
              </CardContent>
            </Card>
            <Card className="border-0 shadow-sm col-span-2 md:col-span-1">
              <CardContent className="p-4">
                <p className="text-xs text-ink-3 mb-1">Cada R$ 1 voltou</p>
                <p className="text-lg font-bold text-ink">
                  {bi.rede.gasto > 0 ? `R$ ${(bi.rede.rec7 / bi.rede.gasto).toFixed(2).replace(".", ",")}` : "—"}
                </p>
                <p className="text-xs text-ink-3 mt-1">em vendas nos 7 dias seguintes</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Apoio: tabelas */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-ink font-plus-jakarta">
            {biOk ? "Para conferir os números" : "Retorno da verba"}
          </h3>
          {biOk && (
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Como olhar">
              {VISOES.map((v) => (
                <Button
                  key={v.valor}
                  role="tab"
                  aria-selected={visao === v.valor}
                  variant={visao === v.valor ? "default" : "outline"}
                  size="sm"
                  className="min-h-[40px]"
                  onClick={() => setVisao(v.valor)}
                >
                  {v.rotulo}
                </Button>
              ))}
            </div>
          )}
        </div>

        {(!biOk || visao === "unidade") && (
          <>
            <div className="flex flex-wrap gap-1">
              {ORDENACOES.filter((o) => biOk || !["atencao", "custo"].includes(o.valor)).map((o) => (
                <Button
                  key={o.valor}
                  variant={ordem === o.valor ? "default" : "outline"}
                  size="sm"
                  className="min-h-[40px]"
                  onClick={() => setOrdem(o.valor)}
                >
                  <MaterialIcon icon={o.icone} size={14} className="mr-1" />
                  {o.rotulo}
                </Button>
              ))}
            </div>
            <TabelaUnidades
              linhas={verTodas ? ordenadas : ordenadas.slice(0, LINHAS_INICIAIS)}
              porId={porId}
              atencao={atencao}
              biOk={biOk}
            />
            {ordenadas.length > LINHAS_INICIAIS && (
              <Button variant="outline" size="sm" className="min-h-[40px]" onClick={() => setVerTodas((v) => !v)}>
                {verTodas ? "Mostrar só as primeiras" : `Ver as outras ${ordenadas.length - LINHAS_INICIAIS} unidades`}
              </Button>
            )}
          </>
        )}
        {biOk && visao === "massa" && (
          <TabelaGrupo
            titulo="Massa do anúncio"
            itens={massas}
            nome={(m) => (m.massa === "Outro" ? "Outro / sem massa no nome" : m.massa)}
            nota={
              <>
                A massa é a do anúncio que trouxe o contato (lida do nome do anúncio), não necessariamente a que ele
                comprou. Anúncio com nome fora do padrão cai em &quot;Outro&quot;. Serve para ver o produto, não para pausar
                anúncio sozinho.
              </>
            }
          />
        )}
        {biOk && visao === "tipo" && (
          <TabelaGrupo
            titulo="Tipo de anúncio"
            itens={tipos}
            nome={(t) => (t.tipo === "imagem" ? "Imagem" : "Vídeo")}
            nota={
              <>
                Imagem é uma parte pequena do gasto (teste de 17/11, com veredito só em 09/12): mostrado, mas não dá para
                concluir nada com tão poucos compradores. Vídeo é o que sustenta a rede.
              </>
            }
          />
        )}
      </div>

      <div className="space-y-1 text-xs text-ink-3 leading-relaxed">
        <p>
          <b className="text-ink-2">Os dois números não são o mesmo.</b> &quot;Retorno do mês&quot; (app) conta toda venda de quem
          chegou por anúncio, inclusive recompra de quem já era cliente; por isso dá mais alto. &quot;Voltou em 7 dias&quot;
          conta só quem comprou em até 7 dias depois do clique. Nenhum dos dois está errado: respondem perguntas diferentes.
        </p>
        <p>
          Cor do "Retorno": só com 30 vendas de anúncio ou mais e rastreio bom; com menos, é sorte de amostra pequena. <b className="text-ink-2">R$ por comprador</b> = o que o Meta gastou ÷ pessoas que clicaram e compraram na unidade em até 7
          dias. Custo por conversa fica fora das cores: conversa barata não quer dizer venda barata.
          {bi?.rede?.gasto_sem_unidade > 0 &&
            ` ${formatBRLInteger(bi.rede.gasto_sem_unidade)} do gasto do Meta não se liga a nenhuma unidade e fica só no total da rede.`}
          {" "}Verba líquida (a que a franqueada pagou, sem os {MARKETING_TAX_PCT}%) e gasto no Meta diferem um pouco: a tabela usa cada um onde faz sentido.
        </p>
        <p>
          Não dá para dizer de qual campanha veio a venda do app: o nome da campanha não chega no contato.
        </p>
      </div>
    </div>
  );
}

function Selo({ children, classe }) {
  return (
    <span className={`inline-block rounded-md px-2 py-1 text-right text-[11px] font-bold leading-tight md:whitespace-nowrap md:text-xs ${classe}`}>{children}</span>
  );
}

function TabelaUnidades({ linhas, porId, atencao, biOk }) {
  const th = "px-2 md:px-2.5 py-2 font-semibold whitespace-nowrap";
  return (
    <Card className="border-0 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs md:text-sm">
          <thead className="bg-surface-2 text-ink-2">
            {biOk && (
              <tr className="hidden md:table-row">
                <th className="sticky left-0 z-[2] bg-surface-2 px-3 py-1" />
                <th colSpan={3} className="px-3 py-1 text-center text-xs font-semibold border-l border-surface-line">
                  Retorno do mês (pelo app)
                </th>
                <th colSpan={4} className="px-3 py-1 text-center text-xs font-semibold border-l border-surface-line">
                  Primeiros 7 dias depois do clique (gestor de tráfego)
                </th>
              </tr>
            )}
            <tr>
              <th className={`${th} sticky left-0 z-[2] bg-surface-2 text-left`}>Unidade</th>
              <th className={`${th} text-right border-l border-surface-line hidden md:table-cell`}>Verba líquida</th>
              <th className={`${th} text-right`}>Retorno</th>
              <th className={`${th} text-right hidden md:table-cell`}>Clientes novos</th>
              {biOk && (
                <>
                  <th className={`${th} text-right border-l border-surface-line hidden md:table-cell`}>Meta gastou</th>
                  <th className={`${th} text-right hidden md:table-cell`}>Conversas</th>
                  <th className={`${th} text-right`}><span className="md:hidden">Compr.</span><span className="hidden md:inline">Compradores</span></th>
                  <th className={`${th} text-right`}>R$ por compr.<span className="hidden md:inline">ador</span></th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const u = porId.get(l.franchise_id);
              // cor do retorno só com amostra (30 vendas de anúncio) e rastreio bom; senão fica cinza
              const comAmostra = !biOk || (l.vendas_anuncio >= MIN_COMPRADORES && (!u || u.rastreio === "ok"));
              const cor = comAmostra ? corDoRetorno(l.roas) : corDoRetorno(null);
              const aviso = atencao.get(l.franchise_id);
              const fundo = aviso?.grave ? "bg-amber-50" : "bg-white";
              return (
                <tr key={l.franchise_id} className="border-t border-surface-line">
                  <td className={`sticky left-0 z-[1] px-3 py-2 text-ink ${fundo}`}>
                    <div className="min-w-[5.5rem] md:min-w-[8.5rem]">
                      <span className="font-medium">{tiraMarca(l.franchise_name)}</span>
                      {aviso && (
                        <span
                          className={`mt-0.5 flex items-center gap-1 text-xs font-semibold ${aviso.grave ? "text-brand-gold-ink" : "text-ink-3"}`}
                        >
                          <MaterialIcon icon={aviso.grave ? "warning" : "lightbulb"} size={13} />
                          <span className="md:hidden">{aviso.grave ? "Atenção" : "Ação"}</span>
                          <span className="hidden md:inline">{aviso.rotulo}</span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 md:px-2.5 py-2 text-right text-ink-2 whitespace-nowrap border-l border-surface-line hidden md:table-cell">
                    {l.bruto > 0 ? formatBRL(l.liquido) : "—"}
                  </td>
                  <td className="px-2 md:px-2.5 py-2 text-right whitespace-nowrap">
                    <span className={`inline-block px-2 py-1 rounded-md font-bold ${cor.fundo} ${cor.texto}`}>
                      {l.roas == null ? "sem verba" : vezes(l.roas)}
                    </span>
                  </td>
                  <td className="px-2 md:px-2.5 py-2 text-right text-ink-2 hidden md:table-cell">{l.clientes_novos_anuncio}</td>
                  {biOk && <Celulas7dias u={u} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Celulas7dias({ u }) {
  const base = "px-2 md:px-2.5 py-2 text-right whitespace-nowrap";
  if (!u || (u.gasto === 0 && u.rastreio === "ok")) {
    return (
      <>
        <td className={`${base} text-ink-3 border-l border-surface-line hidden md:table-cell`}>—</td>
        <td className={`${base} text-ink-3 hidden md:table-cell`}>—</td>
        <td className={`${base} text-ink-3`}>—</td>
        <td className={`${base} text-ink-3`}>—</td>
      </>
    );
  }
  const semNumero = u.rastreio !== "ok";
  return (
    <>
      <td className={`${base} text-ink-2 border-l border-surface-line hidden md:table-cell`}>
        {u.gasto > 0 ? formatBRL(u.gasto) : <span className="text-ink-3">sem unidade no Meta</span>}
      </td>
      <td className={`${base} text-ink-2 hidden md:table-cell`}>{u.gasto > 0 ? u.conversas : "—"}</td>
      <td className={`${base} text-ink-2`}>{u.rastreio === "sem" ? "—" : u.compradores}</td>
      <td className="px-2 md:px-2.5 py-2 text-right text-ink font-medium md:whitespace-nowrap">
        {semNumero ? (
          <Selo classe="bg-brand-gold/15 text-brand-gold-ink">
            {u.rastreio === "sem" ? "Sem rastreio" : "Rastreio incompleto"}
          </Selo>
        ) : (
          <div className="flex flex-col items-end gap-1">
            <span>{u.rpc != null ? formatBRL(u.rpc) : "—"}</span>
            <Selo classe={COR_LEITURA[u.leitura]}>{ROTULO_LEITURA[u.leitura]}</Selo>
          </div>
        )}
      </td>
    </>
  );
}

function TabelaGrupo({ titulo, itens, nome, nota }) {
  const th = "px-2 md:px-2.5 py-2 font-semibold whitespace-nowrap text-right";
  return (
    <>
      <Card className="border-0 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs md:text-sm">
            <thead className="bg-surface-2 text-ink-2">
              <tr>
                <th className="px-2 md:px-2.5 py-2 text-left font-semibold">{titulo}</th>
                <th className={`${th} hidden md:table-cell`}>Meta gastou</th>
                <th className={th}>Compradores</th>
                <th className={th}>R$ por comprador</th>
                <th className={`${th} hidden md:table-cell`}>Voltou em 7 dias</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((m) => (
                <tr key={m.massa || m.tipo} className="border-t border-surface-line">
                  <td className="px-2 md:px-2.5 py-2 text-ink font-medium">
                    {nome(m)}
                    <span className="block text-[11px] font-normal text-ink-3 md:hidden">gastou {formatBRLInteger(m.gasto)}</span>
                  </td>
                  <td className="px-2 md:px-2.5 py-2 text-right text-ink-2 whitespace-nowrap hidden md:table-cell">{formatBRLInteger(m.gasto)}</td>
                  <td className="px-2 md:px-2.5 py-2 text-right text-ink-2">{m.compradores}</td>
                  <td className="px-2 md:px-2.5 py-2 text-right text-ink font-medium md:whitespace-nowrap">
                    <div className="flex flex-col items-end gap-1">
                      <span>{m.rpc != null ? formatBRL(m.rpc) : "—"}</span>
                      <Selo classe={COR_LEITURA[m.leitura]}>{ROTULO_LEITURA[m.leitura]}</Selo>
                    </div>
                  </td>
                  <td className="px-2 md:px-2.5 py-2 text-right text-ink-2 whitespace-nowrap hidden md:table-cell">
                    {m.volta7 != null && m.compradores > 0 ? vezes(m.volta7) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-ink-3 leading-relaxed">
        <b className="text-ink-2">&quot;Poucos dados&quot;</b> = menos de {MIN_COMPRADORES} compradores: sem cor de bom ou ruim, porque
        com tão poucos o número é sorte. {nota}
      </p>
    </>
  );
}
