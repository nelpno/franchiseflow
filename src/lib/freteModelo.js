/**
 * Cartão "Entrega" do Meu Vendedor (plano de frete 12/09/2026, Fase 5b). Funções puras, sem React.
 *
 * O cartão edita um MODELO no formato do delivery_pricing, que é o que o motor do robô lê:
 *   { versao: 1, raio_km, zonas: [{ nomes, valor, nao_atende }],
 *     grupos: [{ dias, tipos: [{ nome, inicio, fim, corte, promessa: "janela"|"minutos"|"saidas", minutos, saidas, taxa }] }] }
 *   saidas = ["11:00","15:00","18:00"] (26/11/2026, Uberaba): o entregador sai em rotas; no modo simples vai para o item do
 *   delivery_schedule (o Customer Context do robô lê de lá). zonas[].dias = bairro atendido só nesses dias (vazio = todo dia).
 *   taxa = { modo: "fixa", valor }  (valor 0 = grátis)  |  { modo: "faixas", faixas: [{ ate, valor }] }
 *
 * Três situações (modoDoFrete):
 *   "estruturado" — a unidade já está no frete calculado (delivery_pricing preenchido). O modelo É o
 *                   delivery_pricing; os campos antigos saem dele só para o horário do robô (Customer
 *                   Context), a venda manual e o texto das janelas.
 *   "simples"     — frete por faixa de km ou valor único (51 unidades em 12/09). O modelo nasce dos campos
 *                   antigos e volta para eles ao salvar: o robô continua lendo o texto das faixas, como antes.
 *                   Um tipo por grupo de dias e sem bairro com taxa própria (o texto antigo não expressa isso).
 *   "modalidade"  — frete em texto livre ("por modalidade"). Fica no editor antigo até o suporte passar para
 *                   o formato novo com a franqueada: texto livre não vira regra sem alguém confirmar.
 */
import { rotuloDias } from "./configSave.js";
import { parseSaidas, formatSaidas } from "./saidasEntrega.js";

const ORDEM = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"];
const NOME_DIA = { seg: "segunda", ter: "terça", qua: "quarta", qui: "quinta", sex: "sexta", sab: "sábado", dom: "domingo" };

export const preenchido = (v) => v !== null && v !== undefined && String(v).trim() !== "";
export function numero(v) {
  if (!preenchido(v)) return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
// Prazo "em até X min": de 15 a 180 (a mesma faixa do cardapio_prazo_unidade no banco; fora dela o cardápio não promete hora).
export const PRAZO_MIN = 15;
export const PRAZO_MAX = 180;

export function minutosDe(hhmm) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export const ordenarDias = (dias) => ORDEM.filter((d) => (dias || []).includes(d));

const ehObjetoModalidade = (feeRules) => !!feeRules && !Array.isArray(feeRules) && typeof feeRules === "object";
export const ehGratis = (taxa) => taxa?.modo === "fixa" && numero(taxa.valor) === 0;

/** "estruturado" | "simples" | "modalidade" — ver o cabeçalho. */
export function modoDoFrete(form) {
  const p = form?.delivery_pricing;
  if (p && typeof p === "object" && Array.isArray(p.grupos)) return "estruturado";
  const grupos = Array.isArray(form?.delivery_schedule) ? form.delivery_schedule : [];
  if (grupos.some((g) => g?.charges_fee !== false && ehObjetoModalidade(g?.fee_rules))) return "modalidade";
  return "simples";
}

// ---------------------------------------------------------------- campos antigos -> modelo (modo simples)

function taxaDoLegado(grupo, raio) {
  if (grupo?.charges_fee === false) return { modo: "fixa", valor: 0 };
  const linhas = Array.isArray(grupo?.fee_rules) ? grupo.fee_rules : [];
  // uma faixa só, que cobre o raio inteiro, é valor único ("Até 10km: R$ 8,00"); sem raio, a de 60 km
  // (é a que a própria tela grava para o valor único quando o raio ainda está vazio)
  const km0 = numero(linhas[0]?.max_km);
  if (linhas.length === 1 && km0 !== null && km0 >= (raio || 60)) {
    return { modo: "fixa", valor: preenchido(linhas[0].fee) ? numero(linhas[0].fee) : "" };
  }
  const faixas = linhas.map((l) => ({
    ate: preenchido(l?.max_km) ? numero(l.max_km) : "",
    valor: preenchido(l?.fee) ? numero(l.fee) : "",
  }));
  return { modo: "faixas", faixas: faixas.length ? faixas : [{ ate: "", valor: "" }] };
}

/** Monta o modelo a partir de delivery_schedule, raio e prazo (unidade no frete por texto). */
export function legadoParaModelo(form) {
  const raio = numero(form?.max_delivery_radius_km);
  const prazo = numero(form?.avg_prep_time_minutes);
  const grupos = Array.isArray(form?.delivery_schedule) ? form.delivery_schedule : [];
  return {
    versao: 1,
    raio_km: raio,
    zonas: [],
    grupos: grupos.map((g) => {
      const saidas = Array.isArray(g?.saidas) ? parseSaidas(g.saidas.join(",")).saidas : [];
      return {
        dias: ordenarDias(g?.days),
        tipos: [{
          nome: "Entrega",
          inicio: g?.delivery_start || "",
          fim: g?.delivery_end || "",
          corte: g?.order_cutoff || "",
          ...(saidas.length ? { promessa: "saidas", saidas } : { promessa: prazo > 0 ? "minutos" : "janela", ...(prazo > 0 ? { minutos: prazo } : {}) }),
          taxa: taxaDoLegado(g, raio),
        }],
      };
    }),
  };
}

// ---------------------------------------------------------------- modelo -> campos antigos

/** Saídas válidas do tipo (só com promessa "saidas"), "HH:MM" ordenadas. */
export function saidasDoTipo(t) {
  return t?.promessa === "saidas" && Array.isArray(t.saidas) ? parseSaidas(t.saidas.join(",")).saidas : [];
}

const valorTexto = (v) => (numero(v) === null ? "" : numero(v).toFixed(2));
const kmTexto = (v) => (numero(v) === null ? "" : String(numero(v)));
const porHora = (a, b) => minutosDe(a) - minutosDe(b);
const menorHora = (hs) => hs.filter(preenchido).sort(porHora)[0] || "";
const maiorHora = (hs) => hs.filter(preenchido).sort(porHora).at(-1) || "";

export function horaCurta(hhmm) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  return `${Number(m[1])}h${m[2] !== "00" ? m[2] : ""}`;
}
export function dinheiro(v) {
  const n = numero(v);
  if (n === null) return "";
  return Number.isInteger(n) ? `R$ ${n}` : `R$ ${n.toFixed(2).replace(".", ",")}`;
}
const kmBR = (v) => String(numero(v)).replace(".", ",");

function faixasValidas(taxa) {
  return (taxa?.faixas || [])
    .filter((f) => numero(f.ate) !== null && numero(f.valor) !== null)
    .sort((a, b) => numero(a.ate) - numero(b.ate));
}

function linhasSimples(taxa, raio) {
  if (taxa?.modo === "faixas") return (taxa.faixas || []).map((f) => ({ max_km: kmTexto(f.ate), fee: valorTexto(f.valor) }));
  // valor único: uma faixa até o raio (é assim que o robô lê "Até 10km: R$ 8,00")
  return [{ max_km: kmTexto(raio || 60), fee: valorTexto(taxa?.valor) }];
}

// Frete calculado: a lista antiga só serve à venda manual e ao histórico; o robô recebe o frete pronto.
function rotulosDoGrupo(grupo, zonas) {
  const rules = [];
  for (const t of grupo.tipos || []) {
    const nome = String(t.nome || "Entrega").trim();
    const janela = `${horaCurta(t.inicio)} às ${horaCurta(t.fim)}`;
    if (t.taxa?.modo === "faixas") {
      for (const f of faixasValidas(t.taxa)) rules.push({ label: `${nome} ${janela} - até ${kmBR(f.ate)} km`, fee: valorTexto(f.valor) });
    } else if (t.taxa?.modo === "fixa" && numero(t.taxa.valor) !== null) {
      rules.push({ label: ehGratis(t.taxa) ? `${nome} ${janela} (sem taxa)` : `${nome} ${janela}`, fee: valorTexto(t.taxa.valor) });
    }
  }
  for (const z of zonas || []) {
    if (z.nao_atende || z.especial || numero(z.valor) === null) continue;
    // mesma regra do motor: bairro atendido só em alguns dias (dias) e valor próprio num dia (por_dia)
    if (z.dias?.length && !(grupo.dias || []).some((d) => z.dias.includes(d))) continue;
    const doDia = (grupo.dias || []).map((d) => z.por_dia?.[d]).find((v) => numero(v) !== null);
    const dia = z.dias?.length && z.dias.length < 7 ? ` ${diasPorExtenso(z.dias).toLowerCase()}` : "";
    const quando = preenchido(z.inicio) && preenchido(z.fim) ? `só${dia ? dia + "," : ""} das ${horaCurta(z.inicio)} às ${horaCurta(z.fim)}`
      : dia ? `só${dia}` : "taxa fixa em qualquer janela";
    for (const n of z.nomes || []) rules.push({ label: `Bairro ${n} (${quando})`, fee: valorTexto(doDia ?? z.valor) });
  }
  return { mode: "modality", rules };
}

/**
 * Campos antigos que saem do modelo. No modo simples eles SÃO o frete (o robô lê o texto das faixas);
 * no estruturado servem ao horário do robô, à venda manual e ao texto das janelas.
 */
export function modeloParaLegado(modelo, { estruturado = false } = {}) {
  const raio = numero(modelo?.raio_km);
  const delivery_schedule = (modelo?.grupos || []).map((g) => {
    const tipos = g.tipos || [];
    // grupo grátis na cidade ainda cobra quando há bairro/cidade vizinha com taxa (Itápolis grátis, Ibitinga R$ 15)
    const cobra = !tipos.every((t) => ehGratis(t.taxa)) ||
      (estruturado && (modelo?.zonas || []).some((z) => !z.nao_atende && !z.especial && numero(z.valor) > 0));
    const semCorte = tipos.every((t) => !preenchido(t.corte));
    const saidas = saidasDoTipo(tipos.find((t) => saidasDoTipo(t).length));
    return {
      days: ordenarDias(g.dias),
      delivery_start: menorHora(tipos.map((t) => t.inicio)),
      delivery_end: maiorHora(tipos.map((t) => t.fim)),
      order_cutoff: semCorte ? "" : maiorHora(tipos.map((t) => t.corte || t.fim)),
      charges_fee: cobra,
      fee_rules: !cobra ? [] : estruturado ? rotulosDoGrupo(g, modelo.zonas) : linhasSimples(tipos[0]?.taxa, raio),
      ...(saidas.length ? { saidas } : {}),
    };
  });

  const out = {
    delivery_schedule,
    max_delivery_radius_km: raio,
    opening_hours: delivery_schedule.map((r) => `${r.days.join(",")}: ${r.delivery_start}-${r.delivery_end}`).join(" | "),
    working_days: [...new Set(delivery_schedule.flatMap((r) => r.days))].join(","),
  };
  if (delivery_schedule.length > 0) {
    out.charges_delivery_fee = delivery_schedule.some((r) => r.charges_fee !== false);
    if (estruturado) {
      const vistos = new Set();
      const rules = [];
      for (const r of delivery_schedule) {
        for (const rule of r.fee_rules?.rules || []) {
          const k = `${rule.label}|${rule.fee}`;
          if (!vistos.has(k)) { vistos.add(k); rules.push(rule); }
        }
      }
      out.delivery_fee_rules = { mode: "modality", rules };
    } else {
      out.delivery_fee_rules = delivery_schedule[0].fee_rules ?? [{ max_km: "", fee: "" }];
    }
  }
  if (!estruturado) {
    const comPrazo = (modelo?.grupos || []).flatMap((g) => g.tipos || []).find((t) => t.promessa === "minutos");
    out.avg_prep_time_minutes = comPrazo ? numero(comPrazo.minutos) : null;
  }
  return out;
}

// ---------------------------------------------------------------- limpeza para gravar o delivery_pricing

function limparTaxa(taxa) {
  if (taxa?.modo === "fixa") return { ...taxa, valor: numero(taxa.valor) };
  if (taxa?.modo === "faixas") {
    return { ...taxa, faixas: faixasValidas(taxa).map((f) => ({ ...f, ate: numero(f.ate), valor: numero(f.valor) })) };
  }
  return taxa ? { ...taxa } : { modo: "fixa", valor: null };
}

function limparTipo(t) {
  const out = { ...t, nome: String(t.nome || "").trim() || "Entrega", inicio: t.inicio || "", fim: t.fim || "" };
  if (preenchido(t.corte)) out.corte = t.corte;
  else delete out.corte;
  if (t.promessa === "minutos") {
    out.promessa = "minutos";
    out.minutos = numero(t.minutos);
    delete out.saidas;
  } else if (t.promessa === "saidas") {
    out.promessa = "saidas";
    out.saidas = saidasDoTipo(t);
    delete out.minutos;
  } else {
    out.promessa = "janela";
    delete out.minutos;
    delete out.saidas;
  }
  out.taxa = limparTaxa(t.taxa);
  return out;
}

function limparZona(z) {
  const out = { ...z, nomes: [...new Set((z.nomes || []).map((n) => String(n).trim()).filter(Boolean))] };
  if (z.nao_atende) out.nao_atende = true;
  else delete out.nao_atende;
  const dias = ordenarDias(z.dias);
  if (dias.length) out.dias = dias;
  else delete out.dias;
  // horário próprio do bairro (26/11/2026): só vai ao banco com os dois lados (o motor ignora meio horário)
  if (!z.nao_atende && preenchido(z.inicio) && preenchido(z.fim)) { out.inicio = z.inicio; out.fim = z.fim; }
  else { delete out.inicio; delete out.fim; }
  if (preenchido(z.valor)) out.valor = numero(z.valor);
  else if (!z.nao_atende) out.valor = null;
  else delete out.valor;
  // valor próprio num dia (por_dia, editável desde 20/12/2026): só dia com valor; bairro sem entrega não tem
  const porDia = {};
  for (const d of ORDEM) if (numero(z.por_dia?.[d]) !== null) porDia[d] = numero(z.por_dia[d]);
  if (!z.nao_atende && Object.keys(porDia).length) out.por_dia = porDia;
  else delete out.por_dia;
  return out;
}

/**
 * O que vai ao banco a partir do modelo que a tela edita (tira linha em branco, "10,50" vira 10.5,
 * corte vazio some). Chaves que a tela não conhece (regra especial do suporte) passam intactas.
 * Idempotente: limpar o que veio do banco devolve o mesmo valor.
 */
export function limparPricing(p) {
  if (!p || typeof p !== "object" || !Array.isArray(p.grupos)) return p ?? null;
  return {
    ...p,
    versao: p.versao || 1,
    raio_km: numero(p.raio_km),
    grupos: p.grupos.map((g) => ({ ...g, dias: ordenarDias(g.dias), tipos: (g.tipos || []).map(limparTipo) })),
    zonas: (p.zonas || []).map(limparZona).filter((z) => z.nomes.length > 0),
  };
}

// ---------------------------------------------------------------- o que impede salvar

function rotuloTipo(grupo, tipo) {
  const dias = rotuloDias(grupo.dias);
  return (grupo.tipos || []).length > 1 ? `${dias} (${String(tipo.nome || "tipo sem nome").trim()})` : dias;
}

/**
 * Problemas do cartão, cada um com a chave do campo a marcar em vermelho.
 * @returns {{chave: string, msg: string}[]}
 */
export function problemasDoModelo(modelo, { estruturado = false } = {}) {
  const out = [];
  (modelo?.grupos || []).forEach((g, gi) => {
    if (!(g.dias || []).length) return;
    const nomes = new Set();
    (g.tipos || []).forEach((t, ti) => {
      const k = `g${gi}.t${ti}`;
      const rot = rotuloTipo(g, t);
      if (estruturado && (g.tipos || []).length > 1) {
        const nome = String(t.nome || "").trim().toLowerCase();
        if (!nome) out.push({ chave: `${k}.nome`, msg: `${rotuloDias(g.dias)}: dê um nome a cada tipo de entrega (ex.: Programada, Imediata).` });
        else if (nomes.has(nome)) out.push({ chave: `${k}.nome`, msg: `${rotuloDias(g.dias)}: dois tipos com o nome "${t.nome}".` });
        nomes.add(nome);
      }
      const ini = minutosDe(t.inicio), fim = minutosDe(t.fim), corte = minutosDe(t.corte);
      // quem apaga o horário quer, em geral, dizer que não entrega nesse dia (Imirim 16/09): o jeito é remover o grupo
      const fechar = (modelo.grupos || []).length > 1 && (g.tipos || []).length === 1
        ? ' Se não entrega nesse dia, toque em "Remover estes dias".' : "";
      if (ini === null || fim === null) out.push({ chave: `${k}.janela`, msg: `${rot}: preencha o horário de entrega (das __ às __).${fechar}` });
      else if (ini >= fim) out.push({ chave: `${k}.janela`, msg: `${rot}: a entrega termina (${t.fim}) antes de começar (${t.inicio}).` });
      if (corte !== null && fim !== null && corte > fim) {
        out.push({ chave: `${k}.corte`, msg: `${rot}: o limite de pedidos (${t.corte}) passa do fim da entrega (${t.fim}).` });
      }
      const taxa = t.taxa || {};
      if (taxa.modo === "fixa" && numero(taxa.valor) === null) out.push({ chave: `${k}.taxa`, msg: `${rot}: falta o valor da taxa.` });
      if (taxa.modo === "faixas") {
        const faixas = taxa.faixas || [];
        faixas.forEach((f, fi) => {
          const temKm = preenchido(f.ate), temValor = preenchido(f.valor);
          if (temKm !== temValor) {
            out.push({ chave: `${k}.faixa${fi}`, msg: `${rot}, faixa ${fi + 1}: falta ${temKm ? "o valor" : "o km"}.` });
          }
        });
        if (!faixasValidas(taxa).length && !faixas.some((f) => preenchido(f.ate) !== preenchido(f.valor))) {
          out.push({ chave: `${k}.taxa`, msg: `${rot}: preencha ao menos uma faixa de km com o valor.` });
        }
      }
      if (t.promessa === "saidas") {
        const sd = saidasDoTipo(t);
        if (!sd.length) out.push({ chave: `${k}.saidas`, msg: `${rot}: escreva os horários de saída do entregador (ex.: 11:00, 15:00, 18:00).` });
        const fora = ini !== null && fim !== null ? sd.filter((x) => minutosDe(x) < ini || minutosDe(x) > fim) : [];
        if (fora.length) out.push({ chave: `${k}.saidas`, msg: `${rot}: a saída das ${formatSaidas(fora)} fica fora do horário de entrega (${horaCurta(t.inicio)} às ${horaCurta(t.fim)}).` });
      }
      if (t.promessa === "minutos" && !(numero(t.minutos) > 0)) {
        out.push({ chave: `${k}.minutos`, msg: `${rot}: diga em até quantos minutos a entrega chega.` });
      } else if (t.promessa === "minutos" && !(numero(t.minutos) >= PRAZO_MIN && numero(t.minutos) <= PRAZO_MAX)) {
        // mesma faixa do banco (cardapio_prazo_unidade, SQL 10n): fora dela o cardápio não oferece "o quanto antes"
        out.push({ chave: `${k}.minutos`, msg: `${rot}: o prazo vai de ${PRAZO_MIN} a ${PRAZO_MAX} minutos.` });
      }
    });
  });
  if (estruturado) {
    const vistos = new Map();
    (modelo?.zonas || []).forEach((z, zi) => {
      const nomes = (z.nomes || []).map((n) => String(n).trim()).filter(Boolean);
      if (!nomes.length) out.push({ chave: `z${zi}.nomes`, msg: `Bairros com preço próprio, linha ${zi + 1}: falta o nome do bairro.` });
      if (!z.nao_atende && !z.especial && numero(z.valor) === null) out.push({ chave: `z${zi}.valor`, msg: `Bairros com preço próprio${nomes.length ? `, ${nomes[0]}` : `, linha ${zi + 1}`}: falta o valor.` });
      const diasEntrega = new Set((modelo?.grupos || []).flatMap((g) => g.dias || []));
      if (diasEntrega.size && !z.nao_atende && (z.dias || []).length && !z.dias.some((d) => diasEntrega.has(d))) {
        out.push({ chave: `z${zi}.dias`, msg: `${nomes[0] || "Bairro"}: só ${rotuloDias(z.dias)}, mas nesse dia não há entrega. Marque um dia de entrega.` });
      }
      // valor num dia: o motor cota por GRUPO de dias e usa o 1º dia do grupo que tiver valor próprio
      // (cotaValorZona); dia que divide o grupo com outros dias levaria o valor para o grupo inteiro
      if (!z.nao_atende && !z.especial) {
        for (const d of ORDEM.filter((x) => Object.prototype.hasOwnProperty.call(z.por_dia || {}, x))) {
          const nomeB = nomes[0] || "Bairro";
          const chave = `z${zi}.por_dia.${d}`;
          const grupoDoDia = (modelo?.grupos || []).find((g) => (g.dias || []).includes(d));
          if (numero(z.por_dia[d]) === null) out.push({ chave, msg: `${nomeB}: falta o valor de ${NOME_DIA[d]}.` });
          else if (!grupoDoDia) out.push({ chave, msg: `${nomeB} tem preço para ${NOME_DIA[d]}, que não tem entrega. Apague a linha do bairro e cadastre de novo.` });
          else if ((z.dias || []).length && !z.dias.includes(d)) out.push({ chave, msg: `${nomeB} tem preço para ${NOME_DIA[d]}, mas esse dia não está em "Entrega aqui só em". Marque o dia ali.` });
          else {
            const doGrupo = (grupoDoDia.dias || []).filter((x) => !(z.dias || []).length || z.dias.includes(x));
            // valor efetivo de cada dia (sem valor próprio = o valor do bairro): igual no grupo inteiro = o motor acerta
            const iguais = doGrupo.every((x) => (numero(z.por_dia?.[x]) ?? numero(z.valor)) === numero(z.por_dia[d]));
            if (!iguais) out.push({ chave, msg: `${nomeB}: ${NOME_DIA[d]} está no mesmo grupo de dias que ${rotuloDias(doGrupo.filter((x) => x !== d))}. Para outro preço só nesse dia, toque em "Um dia com horário ou preço diferente" e escolha ${NOME_DIA[d]}.` });
          }
        }
      }
      if (!z.nao_atende && !z.especial && (preenchido(z.inicio) || preenchido(z.fim))) {
        const zi0 = minutosDe(z.inicio), zf = minutosDe(z.fim);
        if (zi0 === null || zf === null) out.push({ chave: `z${zi}.horario`, msg: `${nomes[0] || "Bairro"}: preencha o horário inteiro (das __ às __) ou deixe os dois em branco.` });
        else if (zi0 >= zf) out.push({ chave: `z${zi}.horario`, msg: `${nomes[0] || "Bairro"}: o horário termina (${z.fim}) antes de começar (${z.inicio}).` });
        else {
          // precisa cruzar a janela de entrega de ao menos um dia em que o bairro é atendido
          const cruza = (modelo?.grupos || []).some((g) => (g.dias || []).some((d) => !(z.dias || []).length || z.dias.includes(d))
            && (g.tipos || []).some((t) => {
              if (minutosDe(t.inicio) === null || minutosDe(t.fim) === null || !(minutosDe(t.inicio) < zf && minutosDe(t.fim) > zi0)) return false;
              // saídas fixas: precisa de ao menos uma rota dentro do horário do bairro (senão o motor tira o tipo)
              const sd = saidasDoTipo(t);
              return !sd.length || sd.some((s) => minutosDe(s) >= Math.max(zi0, minutosDe(t.inicio)) && minutosDe(s) <= Math.min(zf, minutosDe(t.fim)));
            }));
          if (!cruza) out.push({ chave: `z${zi}.horario`, msg: `${nomes[0] || "Bairro"}: das ${horaCurta(z.inicio)} às ${horaCurta(z.fim)} fica fora do horário de entrega desses dias.` });
        }
      }
      for (const n of nomes) {
        const key = n.toLowerCase();
        if (vistos.has(key) && vistos.get(key) !== zi) out.push({ chave: `z${zi}.nomes`, msg: `O bairro ${n} está em duas linhas de "Bairros com preço próprio".` });
        vistos.set(key, zi);
      }
    });
  }
  return out;
}

// ---------------------------------------------------------------- frases para a franqueada

export function diasPorExtenso(dias) {
  const d = ordenarDias(dias);
  if (d.length === 7) return "Todos os dias";
  if (d.length === 1) return `${d[0] === "sab" || d[0] === "dom" ? "No" : "Na"} ${NOME_DIA[d[0]]}`;
  const idx = d.map((x) => ORDEM.indexOf(x));
  const seguidos = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (d.length >= 3 && seguidos) return `De ${NOME_DIA[d[0]]} a ${NOME_DIA[d[d.length - 1]]}`;
  const nomes = d.map((x) => NOME_DIA[x]);
  const lista = `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
  return lista.charAt(0).toUpperCase() + lista.slice(1);
}

export function textoTaxa(taxa) {
  if (ehGratis(taxa)) return "sem taxa";
  if (taxa?.modo === "fixa") return numero(taxa.valor) === null ? "taxa a definir" : `por ${dinheiro(taxa.valor)}`;
  if (taxa?.modo === "faixas") {
    const f = faixasValidas(taxa);
    if (!f.length) return "taxa a definir";
    const partes = f.map((x) => `${dinheiro(x.valor)} até ${kmBR(x.ate)} km`);
    return `por ${partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0]}`;
  }
  return "com taxa que a unidade confirma";
}

/** Valor que o bairro cobra nesses dias (por_dia sobrepõe o padrão; mesma conta do motor, cotaValorZona). */
export function valorNosDias(zona, dias) {
  const pd = zona?.por_dia || {};
  const proprio = (dias || []).map((d) => pd[d]).find((v) => v !== undefined);
  return proprio === undefined ? zona?.valor : proprio;
}

/** Bairros com preço que são atendidos nesses dias: [{ zi, nomes, valor, proprio }]. */
export function bairrosNosDias(zonas, dias) {
  return (zonas || []).map((z, zi) => ({ z, zi })).filter(({ z }) => !z.nao_atende && !z.especial && (z.nomes || []).length
    && (!(z.dias || []).length || (dias || []).some((d) => z.dias.includes(d))))
    .map(({ z, zi }) => ({ zi, nomes: z.nomes, valor: valorNosDias(z, dias), proprio: (dias || []).some((d) => Object.prototype.hasOwnProperty.call(z.por_dia || {}, d)) }));
}

/** Muda o preço do bairro em TODOS os dias do grupo; igual ao preço da lista = deixa de ter valor próprio. */
export function comValorNosDias(zona, dias, valor) {
  const pd = { ...(zona.por_dia || {}) };
  const igual = preenchido(valor) && numero(valor) === numero(zona.valor);
  for (const d of dias || []) {
    if (igual || ((zona.dias || []).length && !zona.dias.includes(d))) delete pd[d];
    else pd[d] = valor;
  }
  const out = { ...zona, por_dia: pd };
  if (!Object.keys(pd).length) delete out.por_dia;
  return out;
}

/** O dia trocou de grupo: o bairro passa a cobrar nele o que cobra nos dias em que ele entrou (o motor cota por grupo). */
export function moverDiaNosBairros(zonas, dia, diasDestino) {
  const outros = (diasDestino || []).filter((d) => d !== dia);
  return (zonas || []).map((z) => {
    if (!z.por_dia && !outros.length) return z;
    const semDia = { ...(z.por_dia || {}) };
    delete semDia[dia];
    const doGrupo = outros.map((d) => semDia[d]).find((v) => v !== undefined);
    if (doGrupo !== undefined && (!(z.dias || []).length || z.dias.includes(dia))) semDia[dia] = doGrupo;
    const out = { ...z, por_dia: semDia };
    if (!Object.keys(semDia).length) delete out.por_dia;
    return out;
  });
}

/** Mesma tabela de preço (compara o que vai ao banco, não o que está digitado). */
export function mesmaTaxa(a, b) {
  return !!a && !!b && JSON.stringify(limparTaxa(a)) === JSON.stringify(limparTaxa(b));
}

/** "Santos R$ 10 · São Vicente R$ 12": junta quem tem o mesmo preço, do menor para o maior. */
export function resumoBairros(lista, maximo = 6) {
  const porValor = new Map();
  let mostrados = 0, total = 0;
  const preco = (b) => numero(b.valor) ?? Infinity;
  for (const b of [...lista].sort((x, y) => preco(x) - preco(y))) {
    for (const n of b.nomes) {
      total += 1;
      if (mostrados >= maximo) continue;
      mostrados += 1;
      const k = numero(b.valor) === null ? "sem valor" : numero(b.valor) === 0 ? "grátis" : dinheiro(b.valor);
      porValor.set(k, [...(porValor.get(k) || []), n]);
    }
  }
  const partes = [...porValor].map(([v, nomes]) => `${nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0]} ${v}`);
  return partes.join(" · ") + (total > mostrados ? ` · e mais ${total - mostrados}` : "");
}

/**
 * "O vendedor vai dizer": a regra do grupo de dias em uma frase. Com bairros na lista, diz o preço de cada um NESSES
 * dias e só depois o dos outros (Santos, 23/12/2026: "bairros da lista, pelo valor de cada um" não mostrava que
 * Santos seguia R$ 10 na quinta).
 */
export function fraseDoGrupo(grupo, { zonas = [] } = {}) {
  const tipos = (grupo?.tipos || []).filter((t) => preenchido(t.inicio) && preenchido(t.fim));
  if (!(grupo?.dias || []).length || !tipos.length) return "";
  const lista = bairrosNosDias(zonas, grupo.dias);
  const temBairros = lista.length > 0;
  const rotas = (t) => (saidasDoTipo(t).length ? `, em rotas que saem às ${formatSaidas(saidasDoTipo(t))} (o pedido chega ao longo da rota)` : "");
  const prazo = (t) => (t.promessa === "minutos" && numero(t.minutos) > 0 ? `, que chega em até ${numero(t.minutos)} min` : rotas(t));
  const janela = (t) => `das ${horaCurta(t.inicio)} às ${horaCurta(t.fim)}`;
  const taxa = (t) => (temBairros ? `outros bairros ${textoTaxa(t.taxa)}` : textoTaxa(t.taxa));
  let corpo, outros = "";
  if (tipos.length === 1) {
    const t = tipos[0];
    corpo = `entregamos ${janela(t)}${t.promessa === "minutos" && numero(t.minutos) > 0 ? `, em até ${numero(t.minutos)} min depois de confirmado` : rotas(t)}`;
    if (temBairros) outros = ` ${taxa(t).charAt(0).toUpperCase()}${taxa(t).slice(1)}.`;
    else corpo += `, ${taxa(t)}`;
  } else {
    const partes = tipos.map((t) => `a ${String(t.nome || "entrega").trim().toLowerCase()}, ${janela(t)}${prazo(t)}, ${taxa(t)}`);
    corpo = `tem ${partes.slice(0, -1).join("; ")} e ${partes.at(-1)}`;
  }
  const cortes = [...new Set(tipos.map((t) => t.corte).filter(preenchido))];
  const corte = cortes.length === 1 ? ` Pedidos até as ${horaCurta(cortes[0])}.` : "";
  const bairros = temBairros ? ` ${resumoBairros(lista).replaceAll(" · ", ", ")}.` : "";
  return `${diasPorExtenso(grupo.dias)}, ${corpo}.${bairros}${outros}${corte}`;
}

// ---------------------------------------------------------------- ajudas da tela

export function diasLivres(modelo) {
  const usados = new Set((modelo?.grupos || []).flatMap((g) => g.dias || []));
  return ORDEM.filter((d) => !usados.has(d));
}

/** Tipo novo (segunda opção no mesmo dia, só no frete calculado). */
export function novoTipo(base) {
  return { nome: "", inicio: base?.inicio || "10:00", fim: base?.fim || "18:00", corte: "", promessa: "janela", taxa: { modo: "fixa", valor: "" } };
}

/** Grupo novo com os dias livres que sobraram, copiando a taxa do primeiro grupo. */
export function novoGrupo(modelo) {
  const livres = diasLivres(modelo);
  if (!livres.length) return null;
  const t0 = modelo?.grupos?.[0]?.tipos?.[0];
  return {
    dias: [livres[0]],
    tipos: [{
      // com saídas fixas copia a janela do 1º grupo: com 09–14 as saídas copiadas (15h, 18h) já nasciam "fora da janela" (Uberaba, 26/11)
      nome: "Entrega", ...(t0?.promessa === "saidas" && t0.inicio && t0.fim ? { inicio: t0.inicio, fim: t0.fim, corte: t0.corte || "" } : { inicio: "09:00", fim: "14:00", corte: "" }),
      promessa: t0?.promessa === "minutos" || t0?.promessa === "saidas" ? t0.promessa : "janela",
      ...(t0?.promessa === "minutos" ? { minutos: t0.minutos } : {}),
      ...(t0?.promessa === "saidas" ? { saidas: [...(t0.saidas || [])] } : {}),
      taxa: t0?.taxa ? JSON.parse(JSON.stringify(t0.taxa)) : { modo: "faixas", faixas: [{ ate: "", valor: "" }] },
    }],
  };
}

/**
 * Separa um dia num grupo próprio. Dia que já tinha entrega leva o horário e o preço de onde estava; dia livre nasce
 * como em novoGrupo. Antes era preciso desmarcar o dia num grupo para o botão aparecer.
 */
export function separarDia(modelo, dia) {
  const origem = (modelo?.grupos || []).find((g) => (g.dias || []).includes(dia));
  if (!origem) {
    const g = novoGrupo(modelo);
    return g ? { ...modelo, grupos: [...modelo.grupos, { ...g, dias: [dia] }] } : modelo;
  }
  if (origem.dias.length < 2) return modelo;
  const grupos = modelo.grupos.map((g) => (g === origem ? { ...g, dias: g.dias.filter((d) => d !== dia) } : g));
  return { ...modelo, grupos: [...grupos, { ...JSON.parse(JSON.stringify(origem)), dias: [dia] }] };
}

/** Modelo inicial de quem ainda não tem horário de entrega salvo. */
export function modeloInicial(raio) {
  return {
    versao: 1, raio_km: numero(raio), zonas: [],
    grupos: [{ dias: ["seg", "ter", "qua", "qui", "sex", "sab"], tipos: [{ nome: "Entrega", inicio: "09:00", fim: "18:00", corte: "", promessa: "janela", taxa: { modo: "faixas", faixas: [{ ate: "", valor: "" }] } }] }],
  };
}
