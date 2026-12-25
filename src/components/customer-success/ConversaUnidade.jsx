// A conversa com a unidade num bloco só: o que falar, a mensagem pronta e o registro (24/12/2026).
// Mural e Ficha usam ESTE componente com o mesmo cartão. Antes eram Pauta → Ficha → folha Registrar:
// 165 idas e voltas por mês, e o "Pedir / Por quê" do cartão só aparecia na Ficha.
//   <ConversaUnidade card={card} unidade={{ evo, nome, dono, telefone }} origem="mural"
//     semCartao={{ texto, passos, mensagem }}   // sem cartão aberto (Ficha): vem do diagnóstico
//     rotuloSalvar="Salvar e ir para a próxima" onSalvo={({ outcome, resultado }) => …} />
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CHIP, CHIP_ATIVO, CHIP_INATIVO, H3_CARTAO } from "@/components/shared/adminUi";
import { getWhatsAppLink } from "@/lib/whatsappUtils";
import { safeHref } from "@/lib/safeHref";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";
import { concluirCsCartao, estacionarCsCartao, registrarCsConversa } from "@/entities/csMural";
import { invalidarCs } from "@/hooks/useCsMural";
import { roteiroPara } from "@/lib/fichaUnidade";
import { primeiroNome } from "@/lib/adminFormat";
import {
  CANAL_LABEL,
  RESULTADO_CURTO,
  RESULTADOS_POR_USO,
  TEXTO_DO_RESULTADO,
  VOLTAR_EM_OPCOES,
  assuntosAbertos,
  calcularNextAt,
  dataDDMM,
  deveLigar,
  cartoesVivos,
  ehCartaoManual,
  mensagemDeAgora,
  saiSozinho,
  raiaDoCartao,
  textoEnviei,
  validarRegistro,
  voltarEmPadrao,
} from "@/lib/csMural";

const MAX_TEXTO = 300;
const MOTIVO_ROTEIRO = { sem_comprar: "stopped_buying" };
const CAMPO = "w-full rounded-xl border border-surface-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none";

// O que foi digitado e não salvo fica guardado enquanto a aba está aberta: clicar em outra unidade
// para conferir algo não pode apagar o registro pela metade.
const rascunhos = new Map();

function Escolha({ ativo, onClick, children }) {
  return (
    <button type="button" role="radio" aria-checked={ativo} onClick={onClick} className={`${CHIP} ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`}>
      {children}
    </button>
  );
}

function Linha({ rotulo, children }) {
  return (
    <p className="text-sm text-ink-2">
      <span className="font-semibold text-ink">{rotulo}</span> {children}
    </p>
  );
}

function Assunto({ assunto }) {
  const passos = assunto.passos?.length ? assunto.passos : assunto.motivo ? roteiroPara(MOTIVO_ROTEIRO[assunto.motivo] || assunto.motivo) : [];
  return (
    <li className="space-y-1 py-3 first:pt-0 last:pb-0">
      {assunto.titulo && <p className="text-sm font-bold text-ink">{assunto.titulo}</p>}
      {assunto.pedir && <Linha rotulo="Pedir:">{assunto.pedir}</Linha>}
      {assunto.porque && <Linha rotulo="Por quê:">{assunto.porque}</Linha>}
      {assunto.texto && <p className="whitespace-pre-line text-sm text-ink-2">{assunto.texto}</p>}
      {passos.length > 0 && (
        <ul className="space-y-0.5 text-sm text-ink-2">
          {passos.map((p) => (
            <li key={p} className="flex gap-1.5">
              <span aria-hidden="true" className="text-ink-3">•</span>
              <span className="min-w-0">{p}</span>
            </li>
          ))}
        </ul>
      )}
      {assunto.ler && <Linha rotulo="Ler antes no WhatsApp da unidade:">{assunto.ler}</Linha>}
    </li>
  );
}

function CampoQueCresce({ valor, onChange, max = 260, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
  }, [valor, max]);
  return <textarea ref={ref} rows={2} value={valor} onChange={(e) => onChange(e.target.value)} className={`${CAMPO} resize-none`} {...props} />;
}

export default function ConversaUnidade({ card = null, unidade, semCartao = null, leitura = null, lendo = false, origem = "mural", rotuloSalvar = "Salvar", onSalvo }) {
  const queryClient = useQueryClient();
  const chave = unidade?.evo || card?.id || "";
  const aberto = !!card && raiaDoCartao(card) !== "resolvidos";
  const assuntos = aberto ? assuntosAbertos(card) : [];
  // cartão cujo motivo passou não deixa a Ficha sem assunto: vale o que os números mostram hoje (25/12/2026)
  const pelosNumeros = !!semCartao && (!aberto || (saiSozinho(card) && card.lane !== "com_nelson"));
  // a leitura da IA entra no lugar do texto fixo do 1º assunto (hooks/useLeituraUnidade.js)
  const fixos = assuntos.length && !pelosNumeros ? assuntos : semCartao ? [{ id: "diagnostico", texto: semCartao.texto, passos: semCartao.passos }] : [];
  // cartão que a equipe escreveu fica como foi escrito: a IA só empresta a mensagem
  const daEquipe = !pelosNumeros && aberto && cartoesVivos(card).some(ehCartaoManual);
  const mostrados = leitura && !daEquipe ? [{ id: "leitura", titulo: fixos[0]?.titulo, texto: `${leitura.situacao} ${leitura.por_que}`.trim() }, ...fixos.slice(1)] : fixos;
  const mensagemPronta = (leitura ? leitura.mensagem : pelosNumeros ? semCartao.mensagem : aberto ? mensagemDeAgora(card) : "") || "";

  const salvo = rascunhos.get(chave) || {};
  const deOnde = leitura ? `${origem} ia` : origem; // mede se a mensagem da IA é mais usada que a fixa
  const [mensagem, setMensagem] = useState(salvo.mensagem ?? null); // null = a pronta, sem edição
  const [resultado, setResultado] = useState(salvo.resultado ?? null);
  const [texto, setTexto] = useState(salvo.texto ?? "");
  const [textoAuto, setTextoAuto] = useState(salvo.textoAuto ?? false);
  const [volta, setVolta] = useState(salvo.volta ?? null); // null = a padrão do resultado
  const [dataVolta, setDataVolta] = useState(salvo.dataVolta ?? "");
  const [canal, setCanal] = useState(salvo.canal ?? (deveLigar(card) ? "ligacao" : "mensagem"));
  const [link, setLink] = useState(salvo.link ?? "");
  const [deixarAbertos, setDeixarAbertos] = useState(salvo.deixarAbertos ?? []);
  const [paraNelson, setParaNelson] = useState(salvo.paraNelson ?? false);
  const [salvando, setSalvando] = useState(false);
  const registroRef = useRef(null);

  useEffect(() => {
    if (mensagem === null && !resultado && !texto) rascunhos.delete(chave);
    else rascunhos.set(chave, { mensagem, resultado, texto, textoAuto, volta, dataVolta, canal, link, deixarAbertos, paraNelson });
  }, [chave, mensagem, resultado, texto, textoAuto, volta, dataVolta, canal, link, deixarAbertos, paraNelson]);

  const mensagemFinal = mensagem ?? mensagemPronta;
  const voltaFinal = volta || voltarEmPadrao(resultado);
  const fechando = resultado === "resolvido";
  const variosAssuntos = assuntos.length > 1;
  const nome = primeiroNome(unidade?.dono);

  const escolher = (r, por = canal) => {
    setResultado(r);
    // "Enviei": o texto já vem escrito; some se a pessoa trocar de resultado sem ter mexido nele
    if (r === "nao_respondeu" && (!texto.trim() || textoAuto)) { setTexto(textoEnviei(assuntos, por)); setTextoAuto(true); }
    else if (r !== "nao_respondeu" && textoAuto) { setTexto(""); setTextoAuto(false); }
  };

  const trocarCanal = (c) => {
    setCanal(c);
    if (resultado === "nao_respondeu" && textoAuto) setTexto(textoEnviei(assuntos, c));
  };

  // O texto que vem escrito é do registro ("Mensagem enviada sobre…"), nunca a pergunta ao Nelson.
  const alternarNelson = () => {
    const vai = !paraNelson;
    setParaNelson(vai);
    if (vai && textoAuto) { setTexto(""); setTextoAuto(false); }
    else if (!vai && resultado === "nao_respondeu" && !texto.trim()) { setTexto(textoEnviei(assuntos, canal)); setTextoAuto(true); }
  };

  const depoisDeEnviar = () => {
    if (canal === "ligacao") trocarCanal("mensagem"); // o aviso pede ligação, mas a pessoa mandou mensagem
    if (!resultado) escolher("nao_respondeu", "mensagem");
    registroRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const copiar = async () => {
    registrarEvento("pauta_copiar", { detalhe: deOnde });
    try {
      await navigator.clipboard.writeText(mensagemFinal);
      toast.success(`Mensagem copiada. Cole no WhatsApp${nome ? ` de ${nome}` : " da unidade"} e salve o registro.`);
      depoisDeEnviar();
    } catch {
      toast.error("Não deu para copiar. Selecione o texto e copie.");
    }
  };

  // Segue para a próxima na hora; o Mural e o histórico se atualizam por trás (~1,6 s).
  const terminar = (dados) => {
    rascunhos.delete(chave);
    onSalvo?.(dados);
    invalidarCs(queryClient, unidade?.evo).catch(() => {});
  };

  const mandarParaNelson = async () => {
    if (texto.trim().length < 3) { toast.error("Escreva o que o Nelson precisa decidir."); return; }
    setSalvando(true);
    try {
      await concluirCsCartao(cartoesVivos(card)[0].id, "vai_para_nelson", texto.trim());
      registrarEvento("pauta_registrado", { detalhe: "vai_para_nelson" });
      toast.success("Foi para o Nelson. O cartão volta quando ele responder.");
      terminar({ outcome: "vai_para_nelson" });
    } catch (e) {
      toast.error(safeErrorMessage(e, "Não foi possível mandar para o Nelson."));
    } finally {
      setSalvando(false);
    }
  };

  const salvar = async () => {
    const erro = validarRegistro({ channel: canal, outcome: resultado, commitment: texto, nextAtChave: voltaFinal, nextAtData: dataVolta });
    if (erro) { toast.error(erro); return; }
    const fechar = fechando ? assuntos.filter((a) => !deixarAbertos.includes(a.id)) : [];
    if (fechando && assuntos.length && fechar.length === 0) { toast.error("Marque pelo menos um assunto resolvido."); return; }
    setSalvando(true);
    try {
      const nextAt = fechando ? null : calcularNextAt(voltaFinal, dataVolta);
      const combinado = texto.trim() || null;
      const alvo = fechando && fechar.length ? fechar[0].id : aberto ? cartoesVivos(card)[0].id : null;
      const r = await registrarCsConversa(unidade?.evo || null, alvo, canal, resultado, combinado, nextAt, null, canal === "reuniao" ? link.trim() || null : null);
      // Os outros assuntos da unidade seguem o mesmo destino; o registro em si é um só.
      const outros = fechando
        ? fechar.slice(1).map((a) => concluirCsCartao(a.id, "resolvido", combinado))
        : resultado === "causa_conhecida"
          ? assuntos.slice(1).map((a) => estacionarCsCartao(a.id, nextAt, combinado))
          : [];
      const falhou = (await Promise.allSettled(outros)).filter((x) => x.status === "rejected").length;
      registrarEvento("pauta_registrado", { detalhe: resultado });
      if (falhou) toast.error(`A conversa foi salva, mas ${falhou === 1 ? "um assunto ficou aberto" : `${falhou} assuntos ficaram abertos`}. Feche de novo por aqui.`);
      else if (r?.lane === "com_nelson") toast.success("Registrado. Foi a 4ª vez sem resposta: o cartão foi para o Nelson.");
      else if (fechando) toast.success(variosAssuntos && fechar.length < assuntos.length ? "Assunto resolvido. O resto continua aberto." : "Resolvido.");
      else toast.success(`Registrado. Volta em ${dataDDMM(nextAt)}.`);
      terminar({ outcome: resultado, resultado: r, nextAt });
    } catch (e) {
      toast.error(safeErrorMessage(e, "Não foi possível registrar a conversa."));
    } finally {
      setSalvando(false);
    }
  };

  const campo = paraNelson
    ? { rotulo: "O que o Nelson precisa decidir", exemplo: "Ex.: quer devolver a massa vencida, aceitamos?" }
    : TEXTO_DO_RESULTADO[resultado];

  return (
    <div className="divide-y divide-surface-line">
      {lendo ? (
        <section aria-label="O que falar" aria-busy="true" className="space-y-2 pb-4">
          <h3 className={H3_CARTAO}>O que falar</h3>
          <Skeleton className="h-14 rounded-xl motion-reduce:animate-none" />
          <Skeleton className="h-24 rounded-xl motion-reduce:animate-none" />
        </section>
      ) : mostrados.length > 0 && (
        <section aria-label="O que falar" className="pb-4">
          <h3 className={`${H3_CARTAO} mb-2`}>O que falar</h3>
          <ul className="divide-y divide-surface-line">
            {mostrados.map((a) => <Assunto key={a.id} assunto={a} />)}
          </ul>
        </section>
      )}

      {mensagemPronta && !lendo && (
        <section aria-label="Mensagem pronta" className="space-y-2 py-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className={H3_CARTAO}>Mensagem pronta</h3>
            {mensagem !== null && mensagem !== mensagemPronta && (
              <button type="button" onClick={() => setMensagem(null)} className="min-h-10 text-sm font-semibold text-ink-3 hover:underline">
                Voltar ao texto pronto
              </button>
            )}
          </div>
          <CampoQueCresce valor={mensagemFinal} onChange={setMensagem} aria-label="Mensagem para a unidade" />
          {leitura && <p className="text-sm text-ink-3">Escrita pela IA com os números de hoje. Confira antes de mandar.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copiar} className={BTN_SECUNDARIO}>
              <MaterialIcon icon="content_copy" size={18} aria-hidden="true" /> Copiar
            </button>
            {unidade?.telefone && (
              <a
                href={safeHref(getWhatsAppLink(unidade.telefone, mensagemFinal))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => { registrarEvento("pauta_whatsapp", { detalhe: deOnde }); depoisDeEnviar(); }}
                className={BTN_SECUNDARIO}
              >
                <MaterialIcon icon="chat" size={18} aria-hidden="true" /> Abrir no WhatsApp
              </a>
            )}
          </div>
        </section>
      )}

      <section aria-label="Registrar a conversa" ref={registroRef} className="space-y-3 pt-4">
        <h3 className={H3_CARTAO}>{paraNelson ? "Mandar para o Nelson" : "Como foi?"}</h3>
        {!paraNelson && (
          <div role="radiogroup" aria-label="Resultado da conversa" className="flex flex-wrap gap-2">
            {RESULTADOS_POR_USO.map((r) => (
              <Escolha key={r} ativo={resultado === r} onClick={() => escolher(r)}>{r === "nao_respondeu" && canal === "ligacao" ? "Liguei, não atendeu" : RESULTADO_CURTO[r]}</Escolha>
            ))}
          </div>
        )}

        {(resultado || paraNelson) && (
          <>
            <div>
              <label className="mb-1 block text-sm font-semibold text-ink-2" htmlFor={`texto-${chave}`}>{campo.rotulo}</label>
              <CampoQueCresce
                id={`texto-${chave}`}
                valor={texto}
                onChange={(v) => { setTexto(v); setTextoAuto(false); }}
                maxLength={MAX_TEXTO}
                placeholder={campo.exemplo}
              />
            </div>

            {fechando && !paraNelson && variosAssuntos && (
              <fieldset className="space-y-1">
                <legend className="mb-1 text-sm font-semibold text-ink-2">O que ficou resolvido</legend>
                {assuntos.map((a) => (
                  <label key={a.id} className="flex min-h-10 items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-brand"
                      checked={!deixarAbertos.includes(a.id)}
                      onChange={(e) => setDeixarAbertos((l) => (e.target.checked ? l.filter((x) => x !== a.id) : [...l, a.id]))}
                    />
                    {a.titulo}
                  </label>
                ))}
              </fieldset>
            )}

            {!fechando && !paraNelson && (
              <div role="radiogroup" aria-label="Quando volta" className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink-2">Volta em</span>
                {VOLTAR_EM_OPCOES.map((o) => (
                  <Escolha key={o.key} ativo={voltaFinal === o.key} onClick={() => setVolta(o.key)}>{o.label}</Escolha>
                ))}
                {voltaFinal === "data" && (
                  <input type="date" aria-label="Data de voltar" value={dataVolta} onChange={(e) => setDataVolta(e.target.value)} className={`${CAMPO} w-auto`} />
                )}
              </div>
            )}

            {!paraNelson && (
              <div role="radiogroup" aria-label="Como falou" className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink-2">Falei por</span>
                {["mensagem", "ligacao", "reuniao"].map((c) => (
                  <Escolha key={c} ativo={canal === c} onClick={() => trocarCanal(c)}>{c === "reuniao" ? "Reunião" : CANAL_LABEL[c]}</Escolha>
                ))}
                {canal === "reuniao" && (
                  <input type="url" aria-label="Link da gravação no Drive" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link da gravação no Drive (opcional)" className={CAMPO} />
                )}
              </div>
            )}
          </>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {paraNelson ? (
            <button type="button" onClick={mandarParaNelson} disabled={salvando} className={BTN_PRIMARIO}>{salvando ? "Mandando…" : "Mandar para o Nelson"}</button>
          ) : (
            <button type="button" onClick={salvar} disabled={salvando || !resultado} className={BTN_PRIMARIO}>{salvando ? "Salvando…" : rotuloSalvar}</button>
          )}
          {aberto && raiaDoCartao(card) !== "com_nelson" && (
            <button type="button" onClick={alternarNelson} className="min-h-10 text-sm font-semibold text-ink-3 hover:underline">
              {paraNelson ? "Cancelar" : "Mandar para o Nelson"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
