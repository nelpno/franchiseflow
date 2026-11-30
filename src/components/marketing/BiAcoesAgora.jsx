import React, { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { EM_ANDAMENTO } from "@/lib/biTrafegoAcoes";

/**
 * "O que fazer agora": o centro do BI de tráfego (admin). Cada cartão é uma ação por unidade,
 * com o porquê em números e o ganho esperado, tirada das regras do gestor de tráfego
 * (src/lib/biTrafegoAcoes.js). "Anotar" guarda a PREVISÃO para medir depois se acertou
 * (tabela ads_recomendacao); na prévia o botão só marca na tela, não grava nada.
 */

const TIPOS = {
  robo: { rotulo: "Robô fora", icone: "smart_toy", cor: "bg-brand/10 text-brand" },
  rastreio: { rotulo: "Rastreio", icone: "link_off", cor: "bg-brand-gold/15 text-brand-gold-ink" },
  atendimento: { rotulo: "Depois do clique", icone: "support_agent", cor: "bg-brand-gold/15 text-brand-gold-ink" },
  pausar: { rotulo: "Pausar anúncio", icone: "visibility_off", cor: "bg-brand/10 text-brand" },
  mix: { rotulo: "Replicar o que vende", icone: "add_circle", cor: "bg-ok/10 text-ok-ink" },
  verba: { rotulo: "Verba", icone: "trending_up", cor: "bg-ok/10 text-ok-ink" },
};

const METRICA = { rpcomp: "R$ por comprador", rpc: "R$ por conversa", conv_dia: "conversas por dia" };

function dataDaLeitura(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias + 1);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function textoDaPrevisao(r) {
  const alvo = METRICA[r.metrica] || r.metrica;
  const efeito = r.efeito_esperado
    ? `${r.direcao === "down" ? "cair" : "subir"} cerca de ${Math.round(Math.abs(r.efeito_esperado) * 100)}%`
    : "ficar como está (é conserto de medição)";
  return `${r.hipotese} Previsão: ${alvo} da unidade deve ${efeito}. Leitura em ${r.janela_dias} dias (${dataDaLeitura(r.janela_dias)}).`;
}

function Acao({ acao, anotada, onAnotar }) {
  const t = TIPOS[acao.tipo] || TIPOS.rastreio;
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.cor}`}>
            <MaterialIcon icon={t.icone} size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-3">
              {t.rotulo} · quem resolve: {acao.quem}
            </p>
            <p className="mt-0.5 text-sm font-bold text-ink leading-snug">{acao.titulo}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-ink-2 leading-snug">
              {acao.motivos.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
            <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-ok-ink leading-snug">
              <MaterialIcon icon="savings" size={16} className="mt-0.5 shrink-0" />
              <span>{acao.ganho}</span>
            </p>
            <details className="mt-2 text-xs text-ink-3">
              <summary className="min-h-8 cursor-pointer select-none py-1 font-semibold text-ink-2">
                Previsão que será anotada
              </summary>
              <p className="mt-1 leading-relaxed">{textoDaPrevisao(acao.registro)}</p>
            </details>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          {anotada ? (
            <span className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-ok-ink">
              <MaterialIcon icon="task_alt" size={18} /> Anotada (prévia: nada foi gravado)
            </span>
          ) : (
            <Button variant="outline" size="sm" className="min-h-[40px]" onClick={() => onAnotar(acao)}>
              <MaterialIcon icon="add_circle" size={16} className="mr-1" />
              Anotar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function BiAcoesAgora({ acoes, totalCandidatas, nomesDe, periodoTexto }) {
  const [anotadas, setAnotadas] = useState({});
  const anotar = (a) => {
    setAnotadas((s) => ({ ...s, [a.id]: true }));
    toast.info("Prévia: na versão real a previsão vai para o registro do gestor de tráfego. Nada foi gravado.");
  };
  const natal = EM_ANDAMENTO.find((e) => e.ids.length > 5);
  const outras = EM_ANDAMENTO.filter((e) => e !== natal);

  return (
    <section className="space-y-3" aria-label="O que fazer agora">
      <div>
        <h3 className="flex items-center gap-2 text-base font-bold text-ink font-plus-jakarta">
          <MaterialIcon icon="lightbulb" size={20} className="text-brand-gold-ink" />O que fazer agora
        </h3>
        <p className="text-sm text-ink-2">
          Ações por unidade para parar de gastar à toa e repetir o que está dando certo.
          Contas feitas {periodoTexto}; só com amostra e sem tirar o anúncio que vende.
        </p>
      </div>

      {acoes.length === 0 ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-5 text-center">
            <MaterialIcon icon="check_circle" size={28} className="mb-1 text-ok-ink" />
            <p className="text-sm text-ink-2">Nenhuma ação com número suficiente neste período. Nada a mexer por enquanto.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {acoes.map((a) => (
            <Acao key={a.id} acao={a} anotada={!!anotadas[a.id]} onAnotar={anotar} />
          ))}
        </div>
      )}

      <p className="text-xs text-ink-3 leading-relaxed">
        {totalCandidatas > acoes.length
          ? `Mostrando as ${acoes.length} que mais valem, de ${totalCandidatas} que as regras acharam; as outras estão sinalizadas na tabela abaixo. `
          : ""}
        Ganho esperado é estimativa: depende de a Meta repassar a verba como no histórico.
      </p>

      <details className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-ink-2">
        <summary className="min-h-8 cursor-pointer select-none py-1 font-semibold">
          Deixei de fora de propósito (decisão já em andamento)
        </summary>
        <ul className="mt-1 list-disc space-y-1 pl-4 leading-relaxed">
          {outras.map((e) => (
            <li key={e.motivo}>
              {e.ids.map((id) => nomesDe(id)).join(", ")}: {e.motivo}.
            </li>
          ))}
          {natal && (
            <li>
              {natal.ids.length} unidades com Natal desde 30/11: {natal.motivo}.
            </li>
          )}
          <li>
            Anúncios de teste ([IMG], [PERGUNTAS], laboratório, troca de novembro, Natal) nunca entram em ação: o
            teste de imagem e perguntas só tem veredito em 09/12.
          </li>
          <li>Conchiglione e Rondelli seguem pausados na rede (teste de 10/10): não entram como sugestão.</li>
        </ul>
      </details>
    </section>
  );
}
