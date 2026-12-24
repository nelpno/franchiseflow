import { useMemo, useRef, useState } from "react";
import MaterialIcon from "@/components/ui/MaterialIcon";
import HelpTip from "@/components/shared/HelpTip";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import { ACRESCENTAR, AvisoCampo, DiasDaSemana, ENTRADA, INVALIDO, Seletor } from "@/components/vendedor/campos";
import { WEEKDAYS } from "@/lib/franchiseUtils";
import { rotuloDias } from "@/lib/configSave";
import { diasPorExtenso, separarDia, novoTipo, fraseDoGrupo, bairrosNosDias, comValorNosDias, moverDiaNosBairros, mesmaTaxa, resumoBairros, textoTaxa, ehGratis, numero, preenchido, limparPricing, dinheiro, horaCurta, PRAZO_MIN, PRAZO_MAX } from "@/lib/freteModelo";
import { agoraSaoPaulo, somaDias, rotuloCurto } from "@/lib/simulacoesRobo";
import { cotarFrete } from "@/lib/cotaFrete.gen";
import { parseSaidas } from "@/lib/saidasEntrega";

// Bloco "Entrega" do Meu robô (plano de frete 12/09/2026, Fase 5b). Edita o modelo de lib/freteModelo.js;
// quem converte para o banco é a página. `estruturado` = unidade no frete calculado (tipos e bairros liberados).

const erroRing = ` ${INVALIDO}`;
const rotulo = "mb-1.5 flex min-h-5 items-center gap-0.5 text-sm font-semibold text-ink-2";
const dica = "mt-1.5 text-xs leading-relaxed text-ink-3";
const corpo = "text-sm leading-relaxed text-ink-2";
const linkAcao = "-my-2 inline-flex min-h-10 items-center text-left text-sm font-semibold text-brand-dark hover:underline";
const botaoX = "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-3 transition-colors hover:text-err";

const HORAS = Array.from({ length: 38 }, (_, i) => {
  const m = 5 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 === 0 ? "00" : "30"}`;
});
const opcoesHora = (valor) => (valor && !HORAS.includes(valor) ? [...HORAS, valor].sort() : HORAS);
const pill = (ativo) => `${CHIP} touch-manipulation transition-colors ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`;

function SelectHora({ value, onChange, invalido, ariaLabel }) {
  return (
    <Seletor aria-label={ariaLabel} className="w-[6.25rem] shrink-0 tabular-nums" invalido={invalido} value={value || ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">--:--</option>
      {opcoesHora(value).map((h) => <option key={h} value={h}>{h}</option>)}
    </Seletor>
  );
}

function Dinheiro({ value, onChange, invalido, placeholder = "0,00", ariaLabel }) {
  return (
    <label className={`flex h-11 w-28 shrink-0 cursor-text items-center gap-1.5 rounded-xl border border-surface-line bg-white px-3 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20${invalido ? erroRing : ""}`}>
      <span className="text-sm text-ink-3">R$</span>
      <input aria-label={ariaLabel} aria-invalid={invalido || undefined} type="number" inputMode="decimal" step="0.5" min="0" value={value ?? ""}
        onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full min-w-0 bg-transparent text-sm tabular-nums text-ink outline-none placeholder:text-ink-3" />
    </label>
  );
}

const TEXTO_CONFIRMA = "a unidade confirma a taxa";

function Taxa({ taxa, onChange, marcas, prefixo, estruturado, temBairros }) {
  const modo = ehGratis(taxa) ? "gratis" : taxa?.modo === "faixas" ? "faixas" : taxa?.modo === "fixa" ? "fixa" : "outro";
  // "outro" = regra especial: o robô diz que a unidade confirma a taxa e avisa a franqueada. Desde 24/09 ela mesma
  // escolhe ("A unidade confirma", só no frete calculado: o motor lê; no modo simples o robô lê as faixas). Antes só
  // o suporte gravava, e quem cobra só por bairro inventava um valor para conseguir salvar (Ubatuba).
  // Texto escrito pelo suporte (Nova Odessa, R$/km com valor do pedido) aparece e volta se ela trocar e desistir.
  const textoSuporte = modo === "outro" && taxa?.texto && taxa.texto !== TEXTO_CONFIRMA && taxa.texto !== "bairro fora da lista da unidade" ? taxa.texto : "";
  const faixas = taxa?.faixas?.length ? taxa.faixas : [{ ate: "", valor: "" }];
  const semNenhuma = marcas.has(`${prefixo}.taxa`);
  const setFaixa = (i, k, v) => onChange({ modo: "faixas", faixas: faixas.map((f, j) => (j === i ? { ...f, [k]: v } : f)) });
  // O que estava em cada opção antes da troca: voltar para ela devolve as faixas ou o valor. Antes voltava em
  // branco, e só olhar "Grátis" apagava a tabela inteira (Tatuapé, 7 faixas, 12/09). Vale enquanto a tela está
  // aberta; o que vai para o banco continua sendo só a opção escolhida na hora de salvar.
  const antes = useRef({});
  const trocar = (novo, emBranco) => {
    if (modo === novo) return;
    antes.current[modo] = taxa;
    onChange(antes.current[novo] || emBranco);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pill(modo === "fixa")} onClick={() => trocar("fixa", { modo: "fixa", valor: "" })}>Valor único</button>
        <button type="button" className={pill(modo === "faixas")} onClick={() => trocar("faixas", { modo: "faixas", faixas: [{ ate: "", valor: "" }] })}>Por distância</button>
        <button type="button" className={pill(modo === "gratis")} onClick={() => trocar("gratis", { modo: "fixa", valor: 0 })}>Grátis</button>
        {(estruturado || modo === "outro") && (
          <button type="button" className={pill(modo === "outro")}
            onClick={() => trocar("outro", { modo: "especial", texto: temBairros ? "bairro fora da lista da unidade" : TEXTO_CONFIRMA })}>
            A unidade confirma
          </button>
        )}
      </div>
      {modo === "outro" && (
        <p className={corpo}>
          {textoSuporte ? `Regra combinada com o suporte: ${textoSuporte}. ` : ""}O robô diz ao cliente que você confirma a taxa e te avisa no WhatsApp.
        </p>
      )}
      {modo === "fixa" && (
        <Dinheiro value={taxa.valor} onChange={(v) => onChange({ ...taxa, modo: "fixa", valor: v })} invalido={semNenhuma} ariaLabel="Valor da taxa" />
      )}
      {modo === "gratis" && <p className="text-sm text-ok-ink">O robô diz que a entrega é sem taxa.</p>}
      {modo === "faixas" && (
        <div className="space-y-2">
          {faixas.map((f, i) => {
            const marcada = marcas.has(`${prefixo}.faixa${i}`) || (semNenhuma && i === 0);
            return (
              <div key={i} className="flex items-center gap-2">
                <span className={corpo}>Até</span>
                <input type="number" inputMode="decimal" min="0" step="0.5" aria-label={`Faixa ${i + 1}: até quantos km`} aria-invalid={(marcada && !preenchido(f.ate)) || undefined}
                  className={`${ENTRADA} !w-16 !px-2 text-center tabular-nums${marcada && !preenchido(f.ate) ? erroRing : ""}`}
                  value={f.ate ?? ""} onChange={(e) => setFaixa(i, "ate", e.target.value)} placeholder="5" />
                <span className={corpo}>km</span>
                <Dinheiro value={f.valor} onChange={(v) => setFaixa(i, "valor", v)} invalido={marcada && !preenchido(f.valor)}
                  placeholder="8,00" ariaLabel={`Faixa ${i + 1}: valor`} />
                {faixas.length > 1 && (
                  <button type="button" aria-label="Apagar faixa" onClick={() => onChange({ modo: "faixas", faixas: faixas.filter((_, j) => j !== i) })} className={botaoX}>
                    <MaterialIcon icon="close" size={20} />
                  </button>
                )}
              </div>
            );
          })}
          <button type="button" onClick={() => onChange({ modo: "faixas", faixas: [...faixas, { ate: "", valor: "" }] })} className={ACRESCENTAR}>
            <MaterialIcon icon="add" size={18} aria-hidden="true" />Adicionar faixa de km
          </button>
        </div>
      )}
    </div>
  );
}

// Saídas fixas (26/11/2026, Uberaba): o texto fica como ela digitou; o que vale é o que o parseSaidas entende.
function CampoSaidas({ saidas, onChange, invalido }) {
  const [texto, setTexto] = useState(() => (saidas || []).join(", "));
  const { invalidos } = parseSaidas(texto);
  return (
    <span className="flex flex-col gap-1">
      <input aria-label="Horários de saída do entregador" aria-invalid={!!invalido || invalidos.length > 0 || undefined} inputMode="text" placeholder="11:00, 15:00, 18:00"
        className={`${ENTRADA} sm:max-w-xs tabular-nums${invalido || invalidos.length ? erroRing : ""}`} value={texto}
        onChange={(e) => { setTexto(e.target.value); onChange({ promessa: "saidas", saidas: parseSaidas(e.target.value).saidas }); }}
        onBlur={() => { const p = parseSaidas(texto); if (!p.invalidos.length) setTexto(p.saidas.join(", ")); }} />
      {invalidos.length > 0 && <span className="text-xs text-err">Não entendi {invalidos.map((x) => `"${x}"`).join(", ")}. Escreva assim: 11:00, 15:00</span>}
    </span>
  );
}

// saidasNoGrupo: no modo simples o "como chega" vale para todos os dias, mas as saídas são de cada grupo de dias
// (Uberaba 26/11: na quarta não tem a rota das 18h); o campo das saídas vai para dentro do grupo.
function ComoChega({ promessa, minutos, saidas, onChange, invalido, invalidoSaidas, saidasNoGrupo = false }) {
  const emMin = promessa === "minutos", emSaidas = promessa === "saidas", naJanela = !emMin && !emSaidas;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* os minutos e as saídas ficam guardados: voltar para a opção devolve o que estava (só a opção escolhida grava) */}
        <button type="button" className={pill(naJanela)} onClick={() => !naJanela && onChange({ promessa: "janela" })}>Dentro do horário</button>
        <button type="button" className={pill(emMin)} onClick={() => !emMin && onChange({ promessa: "minutos", minutos: numero(minutos) || 60 })}>Em até X min</button>
        <button type="button" className={pill(emSaidas)} onClick={() => !emSaidas && onChange({ promessa: "saidas", saidas: saidas || [] })}>Saídas fixas</button>
        {emMin && (
          <span className="flex items-center gap-1.5">
            <input type="number" min={PRAZO_MIN} max={PRAZO_MAX} step="5" inputMode="numeric" aria-label={`Em até quantos minutos (de ${PRAZO_MIN} a ${PRAZO_MAX})`} aria-invalid={invalido || undefined}
              className={`${ENTRADA} !w-20 text-center tabular-nums${invalido ? erroRing : ""}`}
              value={minutos ?? ""} onChange={(e) => onChange({ promessa: "minutos", minutos: e.target.value })} />
            <span className={corpo}>min</span>
          </span>
        )}
      </div>
      {emSaidas && !saidasNoGrupo && <CampoSaidas saidas={saidas} onChange={onChange} invalido={invalidoSaidas} />}
      <p className={dica}>
        {emMin ? `O robô promete a entrega em até esse tempo (de ${PRAZO_MIN} a ${PRAZO_MAX} min), contado do pedido confirmado; o cardápio oferece "o quanto antes" com o mesmo prazo.`
          : emSaidas && saidasNoGrupo ? "Escreva as saídas do entregador em cada grupo de dias, acima: um dia com menos rotas vira um grupo separado. O robô diz em qual saída vai o pedido, sem prometer hora de chegada."
          : emSaidas ? "Hora em que o entregador SAI com os pedidos. O robô diz em qual saída vai o pedido (ex.: pedido às 14h vai na das 15h) e que chega ao longo da rota, sem prometer hora de chegada."
          : "O robô diz só o horário de entrega do dia, sem prometer hora exata."}
      </p>
    </div>
  );
}

// 21/12/2026 (Vila Formosa): na "Dentro da janela" o robô já diz só o período, mas o cardápio oferecia faixas de 2 h, e o
// cliente escolhia uma hora que a unidade sem motoboy próprio não cumpre. Coluna entrega_periodo_unico, padrão desligado.
// Só aparece quando TODA entrega é por janela: com "Em até X min" ou "Saídas fixas" o cardápio já segue aquela opção.
export const soPorJanela = (modelo) => {
  const tipos = (modelo?.grupos || []).flatMap((g) => g.tipos || []);
  return tipos.length > 0 && tipos.every((t) => t.promessa !== "minutos" && t.promessa !== "saidas");
};

function EscolhaNoCardapio({ modelo, unico, onChange }) {
  const t0 = modelo.grupos[0].tipos[0];
  const temHora = preenchido(t0.inicio) && preenchido(t0.fim);
  const [h0, m0] = String(t0.inicio || "").split(":");
  const mais2 = `${String(Number(h0) + 2).padStart(2, "0")}:${m0}`;
  const exemplo = !temHora ? "" : unico ? `${horaCurta(t0.inicio)} às ${horaCurta(t0.fim)}` : `${horaCurta(t0.inicio)} às ${horaCurta(mais2 < t0.fim ? mais2 : t0.fim)}`;
  return (
    <div>
      <span className={rotulo}>No cardápio, o que o cliente escolhe?</span>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!unico} className={pill(!unico)} onClick={() => unico && onChange(false)}>Dia e horário (de 2 em 2 h)</button>
        <button type="button" aria-pressed={!!unico} className={pill(!!unico)} onClick={() => !unico && onChange(true)}>Só o dia</button>
      </div>
      <p className={dica}>
        {unico
          ? `Bom para quem junta os pedidos ou usa app de entrega. O cliente vê ${exemplo ? `"${exemplo}"` : "o período inteiro"} e o aviso de que horário certo se combina com você no WhatsApp.`
          : `Bom para quem consegue cumprir a hora. O cliente escolhe uma faixa${exemplo ? `, como "${exemplo}"` : ""}, e espera receber dentro dela.`}
      </p>
    </div>
  );
}

const mudarNo = (dias) => (dias.length === 1 ? `Mudar ${diasPorExtenso(dias).toLowerCase()}` : "Mudar nestes dias");

// Preço dos bairros NESTES dias (23/12/2026, Santos): ela mudou a taxa da quinta para R$ 12 e Santos seguiu R$ 10, porque a
// tela só dizia "taxa para bairro fora da lista". Aqui aparece quanto cada bairro cobra no dia, e muda no mesmo lugar
// (grava por_dia em todos os dias do grupo, que é como o motor cota). `mudou` = ela acabou de mexer na taxa ou separar o dia.
function BairrosNestesDias({ lista, dias, umGrupoSo, mudou, onValor, onRespondeu, marcas }) {
  const [aberto, setAberto] = useState(false);
  if (!lista.length) return null;
  if (umGrupoSo) return <p className={corpo}>{resumoBairros(lista, 40)} <span className="text-ink-3">(muda na lista, lá em cima)</span></p>;
  const invalido = (zi) => dias.some((d) => marcas.has(`z${zi}.por_dia.${d}`));
  const editar = aberto || lista.some((b) => invalido(b.zi));
  const quando = diasPorExtenso(dias).toLowerCase();
  if (editar) {
    return (
      <div className="space-y-2">
        {lista.map((b) => (
          <div key={b.zi} className="flex items-center gap-2">
            <span className={`min-w-0 flex-1 ${corpo}`}>{b.nomes.join(", ")}</span>
            <Dinheiro value={b.valor} onChange={(v) => onValor(b.zi, v)} invalido={invalido(b.zi)} ariaLabel={`${b.nomes[0]}: valor ${quando}`} />
          </div>
        ))}
        <button type="button" className={linkAcao} onClick={() => { setAberto(false); onRespondeu(); }}>Pronto</button>
      </div>
    );
  }
  if (mudou) {
    return (
      <AvisoCampo>
        <p><b>{primeiraMaiuscula(quando)} os bairros continuam assim:</b> {resumoBairros(lista, 40)}. Quer mudar também?</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => setAberto(true)} className={BTN_PRIMARIO}>Mudar</button>
          <button type="button" onClick={onRespondeu} className={BTN_SECUNDARIO}>Deixar assim</button>
        </div>
      </AvisoCampo>
    );
  }
  return (
    <p className={corpo}>
      {resumoBairros(lista, 40)}{" "}
      <button type="button" className={linkAcao} onClick={() => setAberto(true)}>{mudarNo(dias)}</button>
    </p>
  );
}

// taxaIgual: { dias, taxa } do primeiro grupo com a mesma tabela. A tela mostra uma linha em vez de repetir as faixas (26 das 48
// unidades com dias separados tinham a mesma tabela digitada em cada grupo, 23/12/2026); quem muda a de lá muda esta junto.
function Tipo({ tipo, prefixo, estruturado, bairros, perguntando, podeRemover, onChange, onRemove, marcas, erroMsg, dias, comoAqui, taxaIgual, onSeparar, podeIgualar, onIgualar, valeTambem }) {
  const temBairros = !!bairros;
  // logo depois de mexer na taxa a pergunta vem embaixo dela (em cima empurrava o campo que ela está digitando)
  const embaixo = temBairros && perguntando;
  const set = (patch) => onChange({ ...tipo, ...patch });
  return (
    <div className={`space-y-4 ${podeRemover ? "rounded-xl border border-surface-line p-3" : ""}`}>
      {estruturado && (podeRemover || !["", "entrega"].includes(String(tipo.nome ?? "").trim().toLowerCase()) || marcas.has(`${prefixo}.nome`)) && (
        <div className="flex items-center gap-2">
          <input aria-label="Nome do tipo de entrega" aria-invalid={marcas.has(`${prefixo}.nome`) || undefined} className={`${ENTRADA} flex-1 font-semibold${marcas.has(`${prefixo}.nome`) ? erroRing : ""}`}
            value={tipo.nome ?? ""} onChange={(e) => set({ nome: e.target.value })} placeholder="Tipo (ex.: Programada)" />
          {podeRemover && (
            <button type="button" onClick={onRemove} className={`${linkAcao} shrink-0`}>Tirar</button>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className={rotulo}>Horário de entrega</span>
          <div className="flex items-center gap-2">
            <SelectHora value={tipo.inicio} onChange={(v) => set({ inicio: v })} invalido={marcas.has(`${prefixo}.janela`)} ariaLabel="Início da entrega" />
            <span className={corpo}>às</span>
            <SelectHora value={tipo.fim} onChange={(v) => set({ fim: v })} invalido={marcas.has(`${prefixo}.janela`)} ariaLabel="Fim da entrega" />
          </div>
        </div>
        <div>
          <span className={rotulo}>Pedidos até <HelpTip tip="horarioCorte" /></span>
          <Seletor aria-label="Limite de pedidos" className="max-w-[13.5rem]" invalido={marcas.has(`${prefixo}.corte`)}
            value={tipo.corte || ""} onChange={(e) => set({ corte: e.target.value })}>
            <option value="">o fim do horário</option>
            {opcoesHora(tipo.corte).map((h) => <option key={h} value={h}>{h}</option>)}
          </Seletor>
          <p className={dica}>
            {tipo.corte ? `Pedido depois das ${tipo.corte} fica para o próximo dia de entrega.` : "Pedido que chega dentro do horário sai no mesmo dia."}
          </p>
        </div>
      </div>
      <div>
        <span className={rotulo}>{!temBairros ? "Taxa" : embaixo ? "Outros bairros" : "Bairros da sua lista"} {(!temBairros || embaixo) && <HelpTip tip="taxaEntrega" />}</span>
        {!embaixo && bairros}
        {temBairros && !embaixo && <span className={`${rotulo} mt-3`}>Outros bairros <HelpTip tip="taxaEntrega" /></span>}
        {taxaIgual ? (
          <p className={corpo}>
            Mesma taxa de {taxaIgual.dias}.{" "}
            <button type="button" className={linkAcao} onClick={onSeparar}>{mudarNo(dias)}</button>
          </p>
        ) : (
          <>
            <Taxa taxa={tipo.taxa} onChange={(taxa) => set({ taxa })} marcas={marcas} prefixo={prefixo} estruturado={estruturado} temBairros={temBairros} />
            {podeIgualar && <button type="button" className={`${linkAcao} !my-0`} onClick={onIgualar}>Usar a mesma taxa de {podeIgualar}</button>}
            {valeTambem && <p className={dica}>Vale também para {valeTambem}.</p>}
          </>
        )}
        {embaixo && <div className="mt-3">{bairros}</div>}
      </div>
      {comoAqui && (
        <div>
          <span className={rotulo}>Como chega ao cliente</span>
          <ComoChega promessa={tipo.promessa} minutos={tipo.minutos} saidas={tipo.saidas} onChange={set} invalido={marcas.has(`${prefixo}.minutos`)} invalidoSaidas={marcas.has(`${prefixo}.saidas`)} />
        </div>
      )}
      {erroMsg && <p className="text-sm font-semibold text-err">{erroMsg}</p>}
    </div>
  );
}

function Grupo({ grupo, gi, modelo, estruturado, onChange, onRemove, podeRemover, marcas, problemas, onDia, onZonas, mudou, onMudou, ligado, onSeparar, onIgualar, comoAqui }) {
  const usadosFora = new Set(modelo.grupos.filter((_, j) => j !== gi).flatMap((g) => g.dias || []));
  const setTipo = (ti, t) => {
    // só pergunta dos bairros quando mudou o PREÇO dos outros (mexer no horário não toca nisso)
    if (!mesmaTaxa(t.taxa, grupo.tipos[ti].taxa)) onMudou(true);
    onChange({ ...grupo, tipos: grupo.tipos.map((x, j) => (j === ti ? t : x)) });
  };
  const zonas = estruturado ? modelo.zonas || [] : [];
  const lista = bairrosNosDias(zonas, grupo.dias);
  const frase = fraseDoGrupo(grupo, { zonas });
  const bairros = lista.length > 0 && (
    <BairrosNestesDias lista={lista} dias={grupo.dias} umGrupoSo={modelo.grupos.length < 2} mudou={mudou} marcas={marcas} onRespondeu={() => onMudou(false)}
      onValor={(zi, v) => onZonas(zonas.map((z, j) => (j === zi ? comValorNosDias(z, grupo.dias, v) : z)))} />
  );
  return (
    <div className={`space-y-4 ${gi > 0 ? "border-t border-surface-line pt-5" : ""}`}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <p className="font-plus-jakarta text-base font-bold text-ink">{rotuloDias(grupo.dias)}</p>
        {podeRemover && <button type="button" onClick={onRemove} className={linkAcao}>Tirar</button>}
      </div>
      <DiasDaSemana dias={grupo.dias} ocupados={[...usadosFora]} onAlternar={onDia} rotulo="Dias de entrega" />
      {grupo.tipos.map((t, ti) => (
        <Tipo key={ti} tipo={t} prefixo={`g${gi}.t${ti}`} estruturado={estruturado} bairros={ti === 0 ? bairros : null} perguntando={mudou && modelo.grupos.length > 1} dias={grupo.dias} comoAqui={comoAqui} podeRemover={grupo.tipos.length > 1}
          {...(grupo.tipos.length === 1 ? { ...ligado, onSeparar, onIgualar } : {})}
          onChange={(nt) => setTipo(ti, nt)} onRemove={() => onChange({ ...grupo, tipos: grupo.tipos.filter((_, j) => j !== ti) })}
          marcas={marcas} erroMsg={problemas.find((p) => p.chave.startsWith(`g${gi}.t${ti}.`))?.msg} />
      ))}
      {!comoAqui && grupo.tipos[0]?.promessa === "saidas" && (
        <div>
          <span className={rotulo}>Saídas do entregador nestes dias</span>
          <CampoSaidas saidas={grupo.tipos[0].saidas} invalido={grupo.tipos.some((_, ti) => marcas.has(`g${gi}.t${ti}.saidas`))}
            onChange={(p) => onChange({ ...grupo, tipos: grupo.tipos.map((t) => ({ ...t, ...p })) })} />
        </div>
      )}
      {estruturado && (
        <button type="button" onClick={() => onChange({ ...grupo, tipos: [...grupo.tipos, novoTipo(grupo.tipos[0])] })} className={ACRESCENTAR}>
          <MaterialIcon icon="add" size={18} aria-hidden="true" />Outro tipo de entrega nesses dias
        </button>
      )}
      {frase && (
        <div className="rounded-xl bg-surface-2 px-3 py-2.5">
          <p className="flex items-center text-xs font-semibold text-ink-3">O vendedor vai dizer <HelpTip tip="vendedorVaiDizer" /></p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink">"{frase}"</p>
        </div>
      )}
    </div>
  );
}

function NomesBairro({ nomes, onChange, invalido }) {
  const [texto, setTexto] = useState("");
  const incluir = (lista) => {
    const novos = [...nomes];
    for (const n of lista.map((s) => s.trim()).filter(Boolean)) {
      if (!novos.some((x) => x.toLowerCase() === n.toLowerCase())) novos.push(n);
    }
    if (novos.length !== nomes.length) onChange(novos);
  };
  return (
    <div className={`flex min-h-11 min-w-0 flex-wrap items-center gap-1.5 rounded-xl border border-surface-line bg-white px-1.5 py-1.5 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20${invalido ? erroRing : ""}`}>
      {nomes.map((n) => (
        <span key={n} className="flex min-h-8 items-center rounded-full bg-surface-2 pl-3 text-sm font-medium text-ink">
          <span className="min-w-0 [overflow-wrap:anywhere]">{n}</span>
          <button type="button" aria-label={`Tirar ${n}`} onClick={() => onChange(nomes.filter((x) => x !== n))} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-3 hover:text-err">
            <MaterialIcon icon="close" size={16} />
          </button>
        </span>
      ))}
      <input aria-label="Nome do bairro ou condomínio" aria-invalid={invalido || undefined} value={texto} placeholder={nomes.length ? "+ outro" : "Bairro ou condomínio"}
        className="h-8 min-w-[5rem] flex-1 bg-transparent px-1.5 text-sm text-ink outline-none placeholder:text-ink-3"
        onChange={(e) => {
          const partes = e.target.value.split(",");
          if (partes.length > 1) { incluir(partes.slice(0, -1)); setTexto(partes.at(-1)); } else setTexto(e.target.value);
        }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); incluir([texto]); setTexto(""); } }}
        onBlur={() => { incluir([texto]); setTexto(""); }} />
    </div>
  );
}

// o que o suporte cadastrou e a tela ainda não edita (regra especial, fora da cidade): aparece escrito. Os dias do bairro
// viraram editáveis em 26/11/2026 (Indaiatuba: "região fora do raio só num dia da semana") e o valor num dia em
// 20/12/2026 (Santos: para cobrar R$ 12 no domingo ela marcou o bairro "só domingo" e cortou a entrega da semana).
const DIA_EXTENSO = { seg: "segunda", ter: "terça", qua: "quarta", qui: "quinta", sex: "sexta", sab: "sábado", dom: "domingo" };
function detalheDaZona(z) {
  const partes = [];
  if (z.fora_da_cidade) partes.push("vale para endereço fora da cidade");
  // regra especial não abre o editor do valor no dia: o que o suporte gravou segue escrito
  if (z.especial) for (const [d, v] of Object.entries(z.por_dia || {})) partes.push(`${DIA_EXTENSO[d] || d}: ${dinheiro(v)}`);
  if (z.especial) partes.push(`o robô diz que a unidade confirma a taxa (${z.especial})`);
  return partes.length ? `${partes.join(" · ")}. Para mudar isso, fale com o suporte.` : "";
}

// "Não entregamos" sem mais nada (nem dia, nem regra do suporte): cabe todo mundo num campo só. Santos tinha 7 linhas dessas.
const soNaoAtende = (z) => !!z.nao_atende && !z.especial && !z.fora_da_cidade && !(z.dias || []).length;

// tirar um dia do bairro leva junto o preço daquele dia (senão a tela travaria o salvar por um valor que ninguém vê)
const comDias = (z, dias) => {
  const out = { ...z, dias };
  if (z.por_dia && dias.length) out.por_dia = Object.fromEntries(Object.entries(z.por_dia).filter(([d]) => dias.includes(d)));
  return out;
};

function LinhaBairro({ z, i, onChange, onRemove, marcas }) {
  const erroDia = marcas.has(`z${i}.dias`) || marcas.has(`z${i}.horario`);
  const [aberto, setAberto] = useState(false);
  const temRegra = (z.dias || []).length > 0 || preenchido(z.inicio) || preenchido(z.fim);
  const abre = aberto || erroDia;
  const regra = [(z.dias || []).length ? `Só ${diasPorExtenso(z.dias).toLowerCase()}` : "", z.inicio && z.fim ? `das ${horaCurta(z.inicio)} às ${horaCurta(z.fim)}` : ""].filter(Boolean).join(", ");
  const outros = Object.entries(z.por_dia || {}).filter(([, v]) => numero(v) !== null);
  return (
    <div className="space-y-2 border-b border-surface-line pb-3 last:border-0">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <NomesBairro nomes={z.nomes || []} onChange={(nomes) => onChange({ ...z, nomes })} invalido={marcas.has(`z${i}.nomes`)} />
        </div>
        {z.nao_atende ? <span className={`flex min-h-11 items-center ${corpo}`}>Não entregamos</span> : z.especial ? <span className={`flex min-h-11 items-center ${corpo}`}>Regra especial</span> : (
          <Dinheiro value={z.valor} onChange={(v) => onChange({ ...z, valor: v })} invalido={marcas.has(`z${i}.valor`)} ariaLabel="Taxa do bairro" />
        )}
        <button type="button" aria-label="Apagar linha" onClick={onRemove} className={`${botaoX} mt-0.5`}>
          <MaterialIcon icon="close" size={20} />
        </button>
      </div>
      {!z.nao_atende && !z.especial && !abre && (
        <p className={corpo}>
          {regra && <>{primeiraMaiuscula(regra)}. </>}
          {outros.length > 0 && <>{outros.map(([d, v]) => `${primeiraMaiuscula(DIA_EXTENSO[d] || d)} ${numero(v) === 0 ? "grátis" : dinheiro(v)}`).join(" · ")} (muda no dia, abaixo). </>}
          <button type="button" className={linkAcao} onClick={() => setAberto(true)}>{temRegra ? "Mudar dias" : "Só entrega em alguns dias?"}</button>
        </p>
      )}
      {!z.nao_atende && !z.especial && abre && (
        <div className="space-y-2 rounded-xl bg-surface-2 p-3">
          <p className={rotulo}>Entrega aqui só em</p>
          <DiasDaSemana dias={z.dias || []} invalido={marcas.has(`z${i}.dias`)} rotulo="Dias em que entrega no bairro"
            onAlternar={(d) => onChange(comDias(z, (z.dias || []).includes(d) ? (z.dias || []).filter((x) => x !== d) : [...(z.dias || []), d]))} />
          <div className="flex flex-wrap items-center gap-2">
            <span className={corpo}>Das</span>
            <SelectHora value={z.inicio} onChange={(v) => onChange({ ...z, inicio: v })} invalido={marcas.has(`z${i}.horario`)} ariaLabel="Início da entrega no bairro" />
            <span className={corpo}>às</span>
            <SelectHora value={z.fim} onChange={(v) => onChange({ ...z, fim: v })} invalido={marcas.has(`z${i}.horario`)} ariaLabel="Fim da entrega no bairro" />
            <button type="button" className={`${linkAcao} !my-0 ml-auto`} onClick={() => setAberto(false)}>Pronto</button>
          </div>
          <p className={dica}>Sem marcar nada, entrega em todos os seus dias e horários. Isto não muda o preço.</p>
        </div>
      )}
      {detalheDaZona(z) && <p className={corpo}>{detalheDaZona(z)}</p>}
    </div>
  );
}

function Bairros({ zonas, onChange, marcas, problemas }) {
  const erros = problemas.filter((p) => p.chave.startsWith("z"));
  const sem = zonas.map((z, i) => i).filter((i) => soNaoAtende(zonas[i]));
  const nomesSem = sem.flatMap((i) => zonas[i].nomes || []);
  // junta as linhas "não entregamos" numa só ao editar; quem não mexe não muda nada no cadastro
  const setSem = (nomes) => {
    const resto = zonas.filter((_, i) => !sem.includes(i));
    onChange(nomes.length ? [...resto, { nomes, nao_atende: true }] : resto);
  };
  return (
    <div className="space-y-4 border-b border-surface-line pb-5">
      <div>
        <p className="flex min-h-6 items-center gap-0.5 font-plus-jakarta text-base font-bold text-ink">Bairros com preço próprio <HelpTip tip="bairrosTaxaPropria" /></p>
        <p className={`${dica} !mt-0.5`}>Bairro ou condomínio que tem o seu próprio valor (R$ 0 é grátis), mesmo além do raio.</p>
      </div>
      {zonas.map((z, i) => (soNaoAtende(z) ? null : (
        <LinhaBairro key={i} z={z} i={i} marcas={marcas} onChange={(nz) => onChange(zonas.map((x, j) => (j === i ? nz : x)))} onRemove={() => onChange(zonas.filter((_, j) => j !== i))} />
      )))}
      <button type="button" onClick={() => onChange([...zonas, { nomes: [], valor: "" }])} className={ACRESCENTAR}>
        <MaterialIcon icon="add" size={18} aria-hidden="true" />Adicionar bairro
      </button>
      <div>
        <span className={rotulo}>Não entregamos em</span>
        <NomesBairro nomes={nomesSem} onChange={setSem} invalido={sem.some((i) => marcas.has(`z${i}.nomes`))} />
      </div>
      {erros.length > 0 && <p className="text-sm font-semibold text-err">{erros[0].msg}</p>}
    </div>
  );
}

const primeiraMaiuscula = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

// O teste abre no primeiro dia que tem entrega a partir de agora (mostra preço logo, e não "já fechou").
function primeiroDiaComEntrega(pricing, dias, agora) {
  for (const d of dias) {
    try {
      const r = cotarFrete(pricing, { bairro_cliente: "", km: 3 }, agora, { dataEntrega: d });
      if (r?.estado === "ok" && r.data_pedida?.opcoes?.length) return d;
    } catch { /* cadastro pela metade: fica no dia de hoje */ }
  }
  return agora.data;
}

function Resultado({ r, km, raio, mostrarRota }) {
  if (!r) return null;
  const caixa = "space-y-1.5 rounded-xl bg-surface-2 px-3 py-3";
  if (r.estado === "ok") {
    const dp = r.data_pedida;
    if (!dp) return null;
    return (
      <div className={caixa}>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-semibold text-ink-3">{primeiraMaiuscula(dp.dia)}</span>
          {r.bairro_com_taxa && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn-ink">Bairro com preço próprio</span>}
        </div>
        {dp.opcoes.length ? dp.opcoes.map((o) => (
          <div key={o.tipo} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-plus-jakarta text-2xl font-extrabold tabular-nums text-ink">{o.taxa === 0 ? "Grátis" : dinheiro(o.taxa)}</span>
            <span className="text-sm text-ink-2">{o.tipo} · das {o.janela} · {String(o.prazo || "").replace("dentro da janela", "dentro do horário")}</span>
          </div>
        )) : (
          <p className="text-sm text-ink-2">{primeiraMaiuscula(dp.observacao)}.{r.proximo_dia_com_entrega ? ` Próximo dia com entrega: ${r.proximo_dia_com_entrega}.` : ""}</p>
        )}
        {mostrarRota && r.hoje?.rota && <p className="text-sm font-semibold text-ink-2">Pedido feito nessa hora vai na {(r.hoje.rota.match(/rota das [^ (]+/) || [""])[0]} e chega ao longo da rota.</p>}
        {r.aviso && <p className="text-sm text-warn-ink">{r.aviso}</p>}
      </div>
    );
  }
  const texto = {
    fora_da_area: r.bairro ? `Não entrega no ${r.bairro}. O robô oferece a retirada, se houver.` : `Fora da área: ${String(km).replace(".", ",")} km, e o raio é ${raio} km. O robô recusa e oferece a retirada, se houver. Se o endereço for de outra cidade e houver unidade Maxi mais perto dele, o robô também passa o contato dela.`,
    sem_preco: "Não há valor para essa distância: o robô diz que a unidade confirma a taxa e avisa você.",
    regra_especial: "Regra especial: o robô diz que a unidade confirma a taxa e avisa você.",
    confirmar_bairro: "O robô confirma o bairro com o cliente antes de dizer o valor.",
    precisa_km: "Informe a distância.",
  }[r.estado] || "A unidade confirma a taxa.";
  return <div className={`${caixa} ${corpo}`}>{texto}</div>;
}

/** O preço que o robô cobra, antes de salvar. Vai num bloco próprio da aba (24/12/2026): no fim do bloco Entrega ninguém achava. */
export function TesteRapido({ modelo, estruturado }) {
  const agora = useMemo(agoraSaoPaulo, []);
  const dias = useMemo(() => Array.from({ length: 8 }, (_, i) => somaDias(agora.data, i)), [agora.data]);
  const [bairro, setBairro] = useState("");
  const [km, setKm] = useState("");
  const [pedeData, setPedeData] = useState(agora.data);
  const horaInicial = useMemo(() => {
    const [h, m] = agora.hora.split(":").map(Number);
    return `${String(h).padStart(2, "0")}:${m < 30 ? "00" : "30"}`;
  }, [agora.hora]);
  const [pedeHora, setPedeHora] = useState(horaInicial);
  const [entregaData, setEntregaData] = useState(() => primeiroDiaComEntrega(limparPricing(modelo), dias, { data: agora.data, hora: horaInicial }));
  const pricing = useMemo(() => limparPricing(modelo), [modelo]);
  const kmNum = numero(km) ?? 3;
  const entrega = entregaData < pedeData ? pedeData : entregaData;
  const cotar = (dataEntrega) => {
    try {
      return cotarFrete(pricing, { bairro_cliente: bairro, km: kmNum }, { data: pedeData, hora: pedeHora }, { dataEntrega });
    } catch {
      return null;
    }
  };
  const r = cotar(entrega);
  const outrosDias = dias.filter((d) => d >= pedeData).slice(0, 5).map((d) => ({ d, r: cotar(d) }));
  if (!pricing?.grupos?.length) return <p className={corpo}>Preencha os dias e a taxa da entrega para testar.</p>;

  return (
    <div className="space-y-4">
      <p className={corpo}>
        {estruturado ? "O que o robô cobra, pelo mesmo cálculo dele. Dá para testar antes de salvar." : "O que o robô deve cobrar com a sua tabela. Dá para testar antes de salvar."}
      </p>
      <div className={`grid grid-cols-2 ${estruturado ? "sm:grid-cols-3" : ""} gap-3`}>
        {estruturado && (
          <label className="col-span-2 sm:col-span-1">
            <span className={rotulo}>Bairro do cliente</span>
            <input className={ENTRADA} value={bairro} onChange={(e) => setBairro(e.target.value)} placeholder="Ex.: Centro" />
          </label>
        )}
        <label>
          <span className={rotulo}>Distância (km)</span>
          <input className={`${ENTRADA} tabular-nums`} type="number" min="0" step="0.5" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="3" />
        </label>
        <label className="col-span-2 order-last">
          <span className={rotulo}>Cliente pede</span>
          <div className="flex gap-2">
            <Seletor className="flex-1" value={pedeData} onChange={(e) => setPedeData(e.target.value)}>
              {dias.map((d) => <option key={d} value={d}>{rotuloCurto(d)}</option>)}
            </Seletor>
            <SelectHora value={pedeHora} onChange={(v) => v && setPedeHora(v)} ariaLabel="Hora do pedido" />
          </div>
        </label>
        <label>
          <span className={rotulo}>Para entregar</span>
          <Seletor value={entrega} onChange={(e) => setEntregaData(e.target.value)}>
            {dias.filter((d) => d >= pedeData).map((d) => <option key={d} value={d}>{rotuloCurto(d)}</option>)}
          </Seletor>
        </label>
      </div>
      <Resultado r={r} km={kmNum} raio={pricing.raio_km} mostrarRota={entrega === pedeData} />
      {r?.estado === "ok" && (
        <div>
          <p className={rotulo}>Se o cliente pedir para outro dia</p>
          <div className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line bg-white">
            {outrosDias.map(({ d, r: rd }) => {
              const ops = rd?.data_pedida?.opcoes || [];
              return (
                <button key={d} type="button" aria-pressed={d === entrega} onClick={() => setEntregaData(d)}
                  className={`grid min-h-11 w-full touch-manipulation grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${d === entrega ? "bg-brand-soft/60" : "active:bg-surface md:hover:bg-surface"}`}>
                  <span className={`font-semibold tabular-nums ${d === entrega ? "text-brand-dark" : "text-ink"}`}>{rotuloCurto(d)}</span>
                  <span className="text-ink-2">
                    {rd?.estado !== "ok" ? "—" : ops.length
                      ? ops.map((o) => `${o.taxa === 0 ? "grátis" : dinheiro(o.taxa)} ${o.tipo.toLowerCase()} ${o.janela.replace(" às ", "–")}`).join(" · ")
                      : primeiraMaiuscula(rd.data_pedida?.observacao || "")}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={dica}>Vale sempre a tabela do dia da entrega, não a do dia em que o cliente pede.</p>
        </div>
      )}
    </div>
  );
}

// Quem leva os pedidos (franchise_configurations.delivery_method). O robô lê: com "app" diz que vai por Uber/99;
// com app ou motoboy de fora e nada recebido na porta, explica que o entregador não recebe (Suzano, 03/12/2026).
const QUEM_ENTREGA = [
  ["own_fleet", "Eu ou minha equipe"],
  ["app", "App (Uber, 99)"],
  ["third_party", "Motoboy de fora"],
  ["both", "Mais de um jeito"],
];

export function QuemEntrega({ value, onChange }) {
  return (
    <div>
      <span className={rotulo}>Quem leva os pedidos?</span>
      <div className="flex flex-wrap gap-2">
        {QUEM_ENTREGA.map(([v, txt]) => (
          <button key={v} type="button" aria-pressed={value === v} className={pill(value === v)} onClick={() => onChange(v)}>{txt}</button>
        ))}
      </div>
      <p className={dica}>O robô usa isso quando o cliente pergunta como o pedido chega ou se dá para pagar na entrega.</p>
    </div>
  );
}

const chaveG = (g) => g?.dias?.[0];
const umTipo = (g) => (g?.tipos || []).length === 1;
// { [1º dia do grupo]: 1º dia do grupo anterior com a mesma tabela }
function vinculosDaTaxa(modelo) {
  const out = {};
  modelo.grupos.forEach((g, gi) => {
    if (!umTipo(g) || textoTaxa(g.tipos[0].taxa) === "taxa a definir") return;
    const dono = modelo.grupos.slice(0, gi).find((x) => umTipo(x) && mesmaTaxa(x.tipos[0].taxa, g.tipos[0].taxa));
    if (dono) out[chaveG(g)] = chaveG(dono);
  });
  return out;
}

export default function EntregaCard({ modelo, onChange, estruturado, minOrder, onMinOrderChange, quemEntrega, onQuemEntregaChange, periodoUnico, onPeriodoUnicoChange, problemas = [], semHorarioSalvo, onUsarSugestao }) {
  const marcas = useMemo(() => new Set(problemas.map((p) => p.chave)), [problemas]);
  const [separando, setSeparando] = useState(false);
  // quem usa "a mesma taxa" de quem (pelo 1º dia do grupo). Guardado, e não recalculado a cada tecla: digitando 12, o "1" do
  // caminho igualaria um grupo de R$ 1 e ele passaria a acompanhar.
  const [vinculos, setVinculos] = useState(() => vinculosDaTaxa(modelo));
  const [mudou, setMudou] = useState(null); // grupo (pelo 1º dia) em que a taxa acabou de mudar
  const [respondidos, setRespondidos] = useState([]); // já respondeu nesses dias: não pergunta de novo a cada tecla
  const zonas = modelo.zonas || [];
  const donos = modelo.grupos.map((g) => {
    const j = modelo.grupos.findIndex((x) => chaveG(x) === vinculos[chaveG(g)]);
    return j >= 0 && umTipo(g) && umTipo(modelo.grupos[j]) && mesmaTaxa(modelo.grupos[j].tipos[0].taxa, g.tipos[0].taxa) ? j : -1;
  });
  // mudou quais dias existem ou quem está em cada grupo: refaz os vínculos pelo que está na tela
  const trocarDias = (novo) => { onChange(novo); setVinculos(vinculosDaTaxa(novo)); };
  const setGrupo = (gi, g) => onChange({ ...modelo, grupos: modelo.grupos.map((x, j) => {
    if (j === gi) return g;
    // quem usa "a mesma taxa" acompanha
    if (donos[j] === gi && umTipo(g)) return { ...x, tipos: [{ ...x.tipos[0], taxa: JSON.parse(JSON.stringify(g.tipos[0].taxa)) }] };
    return x;
  }) });
  const removerGrupo = (gi) => trocarDias({ ...modelo, ...(estruturado ? { zonas: modelo.grupos[gi].dias.reduce((zs, d) => moverDiaNosBairros(zs, d, []), zonas) } : {}), grupos: modelo.grupos.filter((_, j) => j !== gi) });
  const alternarDia = (gi, d) => {
    const g = modelo.grupos[gi];
    const sai = g.dias.includes(d);
    const dias = sai ? g.dias.filter((x) => x !== d) : [...g.dias, d];
    if (!dias.length) return removerGrupo(gi);
    trocarDias({ ...modelo, ...(estruturado ? { zonas: moverDiaNosBairros(zonas, d, sai ? [] : dias) } : {}), grupos: modelo.grupos.map((x, j) => (j === gi ? { ...g, dias } : x)) });
  };
  const separar = (d) => { trocarDias(separarDia(modelo, d)); setSeparando(false); };
  const podeSeparar = (d) => { const g = modelo.grupos.find((x) => (x.dias || []).includes(d)); return !g || g.dias.length > 1; };
  const t0 = modelo.grupos[0]?.tipos?.[0];
  // "Como chega" é um quadro só quando é igual em todos os dias (era repetido em cada grupo no frete calculado)
  const [comoPorDia, setComoPorDia] = useState(false);
  const comoIgual = modelo.grupos.every((g) => umTipo(g) && (g.tipos[0].promessa || "janela") === (t0?.promessa || "janela")
    && (t0?.promessa !== "minutos" || numero(g.tipos[0].minutos) === numero(t0.minutos)));
  const comoUnico = !estruturado || (comoIgual && !comoPorDia);
  const comoChegaTodos = (p) =>
    onChange({ ...modelo, grupos: modelo.grupos.map((g) => ({ ...g, tipos: g.tipos.map((t) => ({ ...t, ...p })) })) });

  return (
    <div className="space-y-5">
      {/* Bairros primeiro: para quem cobra por bairro é a regra principal, e no fim do cartão ninguém achava (Ubatuba, 24/09) */}
      {estruturado && <Bairros zonas={modelo.zonas || []} onChange={(zonas) => onChange({ ...modelo, zonas })} marcas={marcas} problemas={problemas} />}
      {semHorarioSalvo && (
        <AvisoCampo>
          <p>Ainda não há horário de entrega salvo. O de baixo é só uma sugestão: ajuste ou use como está.</p>
          <button type="button" onClick={onUsarSugestao} className={`${BTN_PRIMARIO} mt-2`}>Usar este horário</button>
        </AvisoCampo>
      )}
      {modelo.grupos.map((g, gi) => (
        <Grupo key={gi} grupo={g} gi={gi} modelo={modelo} estruturado={estruturado} podeRemover={modelo.grupos.length > 1}
          onChange={(ng) => setGrupo(gi, ng)} onRemove={() => removerGrupo(gi)} marcas={marcas} problemas={problemas}
          comoAqui={!comoUnico} onDia={(d) => alternarDia(gi, d)} onZonas={(z) => onChange({ ...modelo, zonas: z })}
          mudou={mudou === chaveG(g)} onMudou={(v) => { if (!v) { setMudou(null); setRespondidos((r) => [...r, chaveG(g)]); } else if (!respondidos.includes(chaveG(g))) setMudou(chaveG(g)); }}
          ligado={{
            taxaIgual: donos[gi] >= 0 ? { dias: rotuloDias(modelo.grupos[donos[gi]].dias) } : null,
            podeIgualar: gi > 0 && donos[gi] < 0 && umTipo(modelo.grupos[0]) ? rotuloDias(modelo.grupos[0].dias) : "",
            valeTambem: modelo.grupos.filter((_, j) => donos[j] === gi).map((x) => rotuloDias(x.dias)).join(" e "),
          }}
          onSeparar={() => setVinculos((v) => ({ ...v, [chaveG(g)]: undefined }))}
          onIgualar={() => { setVinculos((v) => ({ ...v, [chaveG(g)]: chaveG(modelo.grupos[0]) }));
            onChange({ ...modelo, grupos: modelo.grupos.map((x, j) => (j === gi ? { ...x, tipos: [{ ...x.tipos[0], taxa: JSON.parse(JSON.stringify(modelo.grupos[0].tipos[0].taxa)) }] } : x)) }); }} />
      ))}
      {separando ? (
        <div className="space-y-2 rounded-xl bg-surface-2 p-3">
          <div className="flex min-h-6 items-center justify-between">
            <span className="text-sm font-semibold text-ink-2">Qual dia é diferente?</span>
            <button type="button" className={linkAcao} onClick={() => setSeparando(false)}>Cancelar</button>
          </div>
          <DiasDaSemana dias={[]} ocupados={WEEKDAYS.filter((day) => !podeSeparar(day.value)).map((day) => day.value)} onAlternar={separar} rotulo="Dia diferente" />
        </div>
      ) : WEEKDAYS.some((day) => podeSeparar(day.value)) && (
        <button type="button" onClick={() => setSeparando(true)} className={ACRESCENTAR}>
          <MaterialIcon icon="add" size={18} aria-hidden="true" />Um dia com horário ou preço diferente
        </button>
      )}
      {comoUnico && t0 && (
        <div className="border-t border-surface-line pt-5">
          <span className={rotulo}>Como chega ao cliente, em todos os dias</span>
          <ComoChega promessa={t0.promessa} minutos={t0.minutos} saidas={t0.saidas} onChange={comoChegaTodos} invalido={[...marcas].some((k) => k.endsWith(".minutos"))}
            invalidoSaidas={[...marcas].some((k) => k.endsWith(".saidas"))} saidasNoGrupo />
          {estruturado && modelo.grupos.length > 1 && <button type="button" className={`${linkAcao} !my-0`} onClick={() => setComoPorDia(true)}>É diferente em algum dia?</button>}
        </div>
      )}
      {onPeriodoUnicoChange && soPorJanela(modelo) && <EscolhaNoCardapio modelo={modelo} unico={!!periodoUnico} onChange={onPeriodoUnicoChange} />}
      {!estruturado && (
        <AvisoCampo tom="neutro" icone="lightbulb">
          Frete grátis ou valor diferente num bairro, ou mais de um tipo de entrega no mesmo dia? Peça ao suporte para ligar o frete calculado.
          <HelpTip tip="freteBairroSemCalculado" />
        </AvisoCampo>
      )}
      {onQuemEntregaChange && <QuemEntrega value={quemEntrega} onChange={onQuemEntregaChange} />}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className={rotulo}>Raio máximo de entrega (km)</span>
          <input className={`${ENTRADA} tabular-nums${marcas.has("raio") ? erroRing : ""}`} aria-invalid={marcas.has("raio") || undefined} type="number" min="1" max="60" inputMode="decimal"
            value={modelo.raio_km ?? ""} onChange={(e) => onChange({ ...modelo, raio_km: e.target.value === "" ? null : Number(e.target.value) })} placeholder="7" />
          <span className={`block ${dica}`}>{estruturado ? "O robô recusa endereço além do raio. Os bairros da lista valem mesmo além dele." : "O robô recusa endereço além do raio."}</span>
        </label>
        <label className="block min-w-0">
          <span className={rotulo}>Pedido mínimo (R$) <HelpTip tip="pedidoMinimo" /></span>
          <input className={`${ENTRADA} tabular-nums`} type="number" min="0" inputMode="decimal"
            value={minOrder ?? ""} onChange={(e) => onMinOrderChange(e.target.value ? Number(e.target.value) : null)} placeholder="Sem mínimo" />
          <span className={`block ${dica}`}>Vale para entrega e retirada, no robô e no cardápio. Em branco, sem mínimo.</span>
        </label>
      </div>
    </div>
  );
}
