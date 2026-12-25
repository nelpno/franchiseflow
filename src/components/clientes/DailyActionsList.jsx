// "Quem chamar hoje" — lista diária de clientes para o franqueado chamar no WhatsApp.
// variant="compact": cartão da tela Início (3 primeiros). variant="full": Meus Clientes › Quem chamar hoje.
// A lista vem pronta da RPC get_daily_customer_actions; cada toque grava em contact_actions.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Contact, getDailyCustomerActions, registrarAcaoCliente } from "@/entities/all";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import {
  INTERVALO_CHAMADA_MS,
  montarMensagem,
  nomeExibicao,
  separarPorMotivo,
  variantesDoDia,
} from "@/lib/customerActions";
import { createPageUrl } from "@/utils";
import AvisoLinha from "@/components/shared/AvisoLinha";
import { CARTAO, H3_CARTAO, LINK_ACAO, LISTA } from "@/components/shared/adminUi";
import { ActionCard, CompactRow, DayProgress, HandledRow, MonthSummary } from "./ActionCards";

const RECARGA_MIN_MS = 60000;

// Gravações em fila por cliente, no nível do módulo: o "Desfazer" do toast e a
// troca Início → Meus Clientes não podem inverter a ordem (chamar → desfazer → chamar).
const filas = new Map(); // contact_id -> promessa da última gravação

function enfileirar(contactId, tarefa) {
  const anterior = filas.get(contactId) || Promise.resolve();
  const atual = anterior.catch(() => {}).then(tarefa);
  const fim = atual.catch(() => {}).finally(() => {
    if (filas.get(contactId) === fim) filas.delete(contactId);
  });
  filas.set(contactId, fim);
  return atual;
}

async function esperarFilas() {
  while (filas.size) await Promise.allSettled([...filas.values()]);
}

// Hora do último "Chamar" da unidade, para o intervalo sobreviver a recarregar a página.
// Armazenamento é opcional: sem ele o intervalo vale só enquanto a tela está aberta.
const chaveUltimoChamado = (franchiseId) => `qch_ultimo_chamado:${franchiseId || ""}`;

function lerUltimoChamado(franchiseId) {
  try {
    const n = Number(localStorage.getItem(chaveUltimoChamado(franchiseId)));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function gravarUltimoChamado(franchiseId, quando) {
  try {
    localStorage.setItem(chaveUltimoChamado(franchiseId), String(quando));
  } catch {
    // armazenamento é opcional
  }
}

// A key zera tudo (carga, fila, toasts) quando a unidade ativa muda.
export default function DailyActionsList(props) {
  return <DailyActionsContent key={props.franchiseId || "sem-unidade"} {...props} />;
}

function DailyActionsContent({ franchiseId, cidade = "", variant = "full", onVerSemTelefone, onContactChanged }) {
  const compact = variant === "compact";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [skipItem, setSkipItem] = useState(null);
  const [animar, setAnimar] = useState(true);
  const [verOutros, setVerOutros] = useState(false);
  // Intervalo entre chamados: o "Chamar" seguinte só libera INTERVALO_CHAMADA_MS depois do último.
  const [ultimoChamado, setUltimoChamado] = useState(() => lerUltimoChamado(franchiseId));
  const [agora, setAgora] = useState(() => Date.now());
  const liberaEm = ultimoChamado ? ultimoChamado + INTERVALO_CHAMADA_MS : 0;

  const mounted = useRef(false);
  const loaded = useRef(false);
  const lastLoad = useRef(0);
  const requestId = useRef(0);
  const ordem = useRef(new Map()); // contact_id -> posição original (a lista não se reembaralha)
  const versoes = useRef(new Map()); // contact_id -> última mudança pedida
  const confirmados = useRef(new Map()); // contact_id -> último estado salvo no banco
  const onContactChangedRef = useRef(onContactChanged);
  onContactChangedRef.current = onContactChanged;

  const load = useCallback(async () => {
    if (!franchiseId) {
      setData(null);
      setLoading(false);
      return;
    }
    const id = ++requestId.current;
    lastLoad.current = Date.now();
    setError(null);
    if (!loaded.current) setLoading(true);
    try {
      await esperarFilas(); // o banco precisa refletir o último toque
      if (!mounted.current || id !== requestId.current) return;
      const result = await getDailyCustomerActions(franchiseId);
      if (!mounted.current || id !== requestId.current) return;
      if (result === null) throw new Error("Lista indisponível para esta unidade");
      const itens = result.itens || [];
      ordem.current = new Map(itens.map((item, i) => [item.contact_id, i]));
      confirmados.current = new Map(itens.map((item) => [item.contact_id, item]));
      if (loaded.current) setAnimar(false);
      loaded.current = true;
      setData(result);
    } catch (err) {
      if (mounted.current && id === requestId.current) {
        setError(safeErrorMessage(err, "Não deu para carregar a lista."));
      }
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false);
    }
  }, [franchiseId]);

  useEffect(() => {
    mounted.current = true;
    load();
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current >= RECARGA_MIN_MS) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false;
      // eslint-disable-next-line react-hooks/exhaustive-deps -- contador de cargas, não é nó do DOM
      requestId.current++;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // Relógio só enquanto o intervalo corre (1 tique por segundo para a contagem).
  useEffect(() => {
    if (liberaEm <= Date.now()) return undefined;
    setAgora(Date.now());
    const t = setInterval(() => {
      const n = Date.now();
      setAgora(n);
      if (n >= liberaEm) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [liberaEm]);

  // Troca (ou tira) um item mantendo a ordem original.
  const trocarItem = useCallback((contactId, novo) => {
    if (!mounted.current) return;
    setData((prev) => {
      if (!prev) return prev;
      const outros = prev.itens.filter((i) => i.contact_id !== contactId);
      const itens = novo ? [...outros, novo] : outros;
      itens.sort((a, b) => (ordem.current.get(a.contact_id) ?? 0) - (ordem.current.get(b.contact_id) ?? 0));
      return { ...prev, itens };
    });
  }, []);

  // Muda a tela na hora e grava em seguida. Gravações do mesmo cliente entram em
  // fila: "Desfazer" pode ser tocado antes da primeira terminar.
  // modo: "acao" (sent/skipped/null) | "nao_chamar" | "voltar_a_chamar"
  // Grava mesmo se a tela já foi fechada (ex.: "Desfazer" do toast depois de navegar).
  const gravar = useCallback((item, status, modo = "acao") => {
    if (!item) return;
    const id = item.contact_id;
    const versao = (versoes.current.get(id) || 0) + 1;
    versoes.current.set(id, versao);
    const novo = modo === "nao_chamar" ? null : { ...item, status_hoje: status };

    if (mounted.current) {
      setAnimar(false);
      requestId.current++; // descarta carga em andamento (ela veria o estado antigo)
      trocarItem(id, novo);
    }

    const patchContato =
      modo === "acao" ? null : { do_not_contact_at: modo === "nao_chamar" ? new Date().toISOString() : null };

    enfileirar(id, () =>
      patchContato ? Contact.update(id, patchContato) : registrarAcaoCliente(id, item.tipo, status)
    )
      .then(() => {
        confirmados.current.set(id, novo);
        if (patchContato) onContactChangedRef.current?.(id, patchContato);
      })
      .catch((err) => {
        if (versoes.current.get(id) === versao) trocarItem(id, confirmados.current.get(id));
        toast.error(safeErrorMessage(err, "Não deu para salvar. Tente de novo."));
      })
      .finally(() => {
        if (mounted.current) load();
      });
  }, [load, trocarItem]);

  const chamar = useCallback((item) => {
    const quando = Date.now();
    setUltimoChamado(quando);
    setAgora(quando);
    gravarUltimoChamado(franchiseId, quando);
    gravar(item, "sent");
    toast.success(`${nomeExibicao(item)} marcado como chamado`, {
      action: { label: "Desfazer", onClick: () => gravar(item, null) },
    });
  }, [gravar, franchiseId]);

  const pularHoje = (item) => {
    setSkipItem(null);
    gravar(item, "skipped");
    toast.success("Pulado por hoje", {
      action: { label: "Desfazer", onClick: () => gravar(item, null) },
    });
  };

  const naoChamarMais = (item) => {
    setSkipItem(null);
    gravar(item, null, "nao_chamar");
    toast.success(`${nomeExibicao(item)} não aparece mais nas listas`, {
      action: { label: "Desfazer", onClick: () => gravar({ ...item, status_hoje: null }, null, "voltar_a_chamar") },
    });
  };

  const desfazer = (item) => gravar(item, null);

  const itens = data?.itens || [];
  const { primeiros, outros } = separarPorMotivo(itens);
  const aVista = verOutros ? itens : primeiros;
  const pendentes = aVista.filter((i) => !i.status_hoje);
  const outrosPendentes = verOutros ? 0 : outros.filter((i) => !i.status_hoje).length;
  const variantes = variantesDoDia(itens);
  const mensagem = (item) => montarMensagem(item, { cidade, variante: variantes.get(String(item.contact_id)) ?? null });
  const espera = liberaEm > agora ? liberaEm - agora : 0;

  if (loading) {
    return <Skeleton className={`${compact ? "h-44" : "h-72"} rounded-xl motion-reduce:animate-none`} />;
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-surface-line bg-white p-4">
        <MaterialIcon icon="cloud_off" size={22} className="text-ink-3" />
        <p className="min-w-0 flex-1 text-sm text-ink-2">Não deu para carregar a lista de hoje.</p>
        <button type="button" onClick={load} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-brand">
          Tentar de novo
        </button>
      </div>
    );
  }

  // Início: sem ninguém, o cartão nem aparece
  if (compact && itens.length === 0) return null;

  // Fixa (sem "Entendi"): é o aviso que protege o número da unidade.
  const dica = pendentes.length > 0 && (
    <div className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">
      <MaterialIcon icon="lightbulb" size={18} className="mt-0.5 shrink-0" />
      {compact ? (
        <p className="min-w-0 flex-1">
          <strong>Um por vez:</strong> o próximo libera em 3 minutos, para proteger o número da unidade.
        </p>
      ) : (
        <p className="min-w-0 flex-1">
          <strong>Um por vez:</strong> o próximo libera em 3 minutos, para o WhatsApp não bloquear o número. Mande pelo
          WhatsApp da unidade: o robô pausa naquela conversa.
        </p>
      )}
    </div>
  );


  if (compact) {
    return (
      <section className={`${CARTAO} min-w-0 space-y-3`}>
        <div className="min-w-0 space-y-1.5">
          <h2 className={H3_CARTAO}>Quem chamar hoje</h2>
          {primeiros.length > 0 && <DayProgress items={primeiros} />}
        </div>

        {dica}

        {primeiros.length === 0 ? null : pendentes.length > 0 ? (
          <div className="space-y-3">
            {pendentes.slice(0, 3).map((item) => (
              <CompactRow key={item.contact_id} item={item} message={mensagem(item)} onCall={chamar} espera={espera} />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-xl bg-ok-soft px-3 py-2.5">
            <MaterialIcon icon="check_circle" size={22} filled className="text-ok" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ok-ink">Tudo em dia por hoje</p>
              <MonthSummary summary={data?.resumo_mes} className="text-sm" />
            </div>
          </div>
        )}

        <Link
          to={`${createPageUrl("MyContacts")}?aba=hoje`}
          className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-surface-line text-sm font-semibold text-brand transition-colors hover:bg-surface"
        >
          {pendentes.length > 3 ? `Ver os outros ${pendentes.length - 3}` : primeiros.length === 0 ? `Ver ${itens.length === 1 ? "1 cliente" : `${itens.length} clientes`}` : "Ver lista completa"}
          <MaterialIcon icon="chevron_right" size={18} />
        </Link>
      </section>
    );
  }

  const tratados = itens.filter((i) => i.status_hoje);
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="sr-only">Quem chamar hoje</h2>
      <div className="-my-1 flex min-h-10 items-center justify-between gap-3">
        {aVista.length > 0 ? <DayProgress items={aVista} /> : <span />}
        <Link to={`${createPageUrl("Tutoriais")}?abrir=clientes`} className={LINK_ACAO}>
          Como funciona?
        </Link>
      </div>

      {dica}

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ok-soft">
            <MaterialIcon icon="check_circle" size={32} className="text-ok" />
          </div>
          <h3 className="font-plus-jakarta text-lg font-semibold text-ink">Ninguém para chamar hoje</h3>
          <p className="max-w-sm text-sm text-ink-2">Quando algum cliente precisar de um oi, ele aparece aqui.</p>
        </div>
      ) : (
        <>
          {/* Uma lista só, na ordem de quem tem mais chance de comprar (a do banco): o motivo vai no alto do cartão. */}
          {pendentes.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {pendentes.map((item, i) => (
                <ActionCard
                  key={item.contact_id}
                  explicar={i === 0}
                  item={item}
                  message={mensagem(item)}
                  onCall={chamar}
                  espera={espera}
                  onSkip={setSkipItem}
                  animationDelay={animar ? (ordem.current.get(item.contact_id) || 0) * 40 : null}
                />
              ))}
            </div>
          ) : aVista.length === 0 ? (
            <p className="px-1 text-sm text-ink-2">Hoje ninguém voltou a falar com você nem está na hora de comprar de novo.</p>
          ) : (
            <p className="flex items-center gap-3 rounded-2xl bg-ok-soft px-4 py-3 text-sm font-semibold text-ok-ink">
              <MaterialIcon icon="check_circle" size={22} filled className="text-ok" aria-hidden="true" />
              Tudo em dia por hoje. Amanhã tem lista nova.
            </p>
          )}
          {outrosPendentes > 0 && (
            <button
              type="button"
              onClick={() => setVerOutros(true)}
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-surface-line bg-white text-sm font-semibold text-brand-dark active:bg-surface md:hover:bg-surface"
            >
              Ver mais {outrosPendentes === 1 ? "1 cliente" : `${outrosPendentes} clientes`}
            </button>
          )}
          {tratados.length > 0 && (
            <ul className={`${LISTA} divide-y divide-surface-line`}>
              {tratados.map((item) => <HandledRow key={item.contact_id} item={item} onUndo={desfazer} />)}
            </ul>
          )}
        </>
      )}

      <MonthSummary summary={data?.resumo_mes} className="px-1" />
      {data?.sem_telefone_90d > 0 && (
        <div className={LISTA}>
          <AvisoLinha
            tom="neutro"
            icone="phone_disabled"
            titulo={data.sem_telefone_90d === 1 ? "1 cliente sem telefone" : `${data.sem_telefone_90d} clientes sem telefone`}
            detalhe={`${data.sem_telefone_90d === 1 ? "Comprou" : "Compraram"} nos últimos 90 dias e ${data.sem_telefone_90d === 1 ? "não entra" : "não entram"} nesta lista.`}
            acao={onVerSemTelefone ? "Completar" : undefined}
            onClick={onVerSemTelefone}
          />
        </div>
      )}

      <Sheet open={!!skipItem} onOpenChange={(open) => !open && setSkipItem(null)}>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:left-1/2 sm:right-auto sm:bottom-8 sm:max-w-lg sm:-translate-x-1/2 sm:rounded-2xl"
        >
          <SheetHeader>
            <SheetTitle className="font-plus-jakarta">Pular {skipItem ? nomeExibicao(skipItem) : "cliente"}</SheetTitle>
            <SheetDescription>Até quando deixar de chamar?</SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={() => pularHoje(skipItem)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-surface-line p-3 text-left transition-colors hover:bg-surface"
            >
              <MaterialIcon icon="event_repeat" size={22} className="text-ink-2" />
              <span>
                <span className="block font-semibold text-ink">Só hoje</span>
                <span className="block text-sm text-ink-2">Se ainda fizer sentido, volta outro dia.</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => naoChamarMais(skipItem)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-surface-line p-3 text-left transition-colors hover:bg-surface"
            >
              <MaterialIcon icon="block" size={22} className="text-brand" />
              <span>
                <span className="block font-semibold text-ink">Não chamar mais</span>
                <span className="block text-sm text-ink-2">
                  Para quem pediu para não receber mensagem. Dá para desfazer no cadastro do cliente, em Todos os clientes.
                </span>
              </span>
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
