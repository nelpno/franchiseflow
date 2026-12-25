// Aba Cadastro da ficha (24/12/2026): dados, nota fiscal, endereço, acessos e trilha da unidade num lugar só.
// Antes: outra lista das unidades, painel lateral, janela de dados fiscais e janela de permissões.
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorState from "@/components/shared/ErrorState";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CARTAO, H2, LINK_ACAO } from "@/components/shared/adminUi";
import CamposCadastro, { irAoPrimeiroErro } from "@/components/franchises/CamposCadastro";
import DeleteFranchiseDialog from "@/components/franchises/DeleteFranchiseDialog";
import InviteDialog from "@/components/franchises/InviteDialog";
import LigarContaDialog from "@/components/franchises/LigarContaDialog";
import SincronizarDocAsaasDialog from "@/components/franchises/SincronizarDocAsaasDialog";
import UnlinkUserDialog from "@/components/franchises/UnlinkUserDialog";
import { Franchise, FranchiseConfiguration, SystemSubscription } from "@/entities/all";
import { CHAVE_CONVITES, chaveCadastro, useCadastroUnidade, useConvites } from "@/hooks/useCadastroUnidade";
import { ADMIN_OVERVIEW_KEY } from "@/hooks/useAdminNetworkOverview";
import { dataCurta } from "@/lib/adminFormat";
import {
  errosDoCadastro, faltaNoCadastro, formatarCep, formatarCpfCnpj, formDoCadastro, linhaDoEndereco, mudancasDoCadastro, separarMudancas,
} from "@/lib/cadastroUnidade";
import { statusDoConvite } from "@/lib/convitesStatus";
import { precisaSincronizarDocumento } from "@/lib/fiscalSync";
import { invalidarFranquias } from "@/lib/franchisesCache";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { saveFiscalData } from "@/lib/saveFiscalData";
import { formatPhone } from "@/lib/whatsappUtils";

export default function CadastroUnidade({ evo, nome, unit, admin, editar = null, stateFicha }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const cadastro = useCadastroUnidade(evo, { verPessoas: admin });
  const convites = useConvites();
  const convite = convites.data?.find((c) => c.franchise_id === evo) || null;
  const abrirEditando = useRef(editar); // só na chegada pelo link: salvou ou cancelou, a releitura não reabre o formulário
  const [janela, setJanela] = useState(null); // { tipo, ...dados }
  const fechar = () => setJanela(null);

  const atualizar = () => {
    invalidarFranquias();
    for (const queryKey of [chaveCadastro(evo), CHAVE_CONVITES, ["unit-360", evo], ADMIN_OVERVIEW_KEY]) queryClient.invalidateQueries({ queryKey });
  };

  if (cadastro.isLoading) {
    return (
      <div className="grid gap-6 clg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" aria-busy="true">
        <Skeleton className="h-96 rounded-2xl motion-reduce:animate-none" />
        <Skeleton className="h-64 rounded-2xl motion-reduce:animate-none" />
      </div>
    );
  }
  if (cadastro.error) return <ErrorState texto="Não deu para abrir o cadastro desta unidade." onTentarNovamente={() => cadastro.refetch()} cartao />;
  const { franchise, config, pessoas, todos } = cadastro.data;

  return (
    <div className="grid grid-cols-1 items-start gap-6 clg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <Dados
        key={`${franchise.updated_at}-${config?.updated_at}`}
        franchise={franchise} config={config} editar={abrirEditando.current} unit={unit} evo={evo} stateFicha={stateFicha}
        onSalvo={atualizar} onFechar={() => { abrirEditando.current = null; }} onDocumento={(troca) => setJanela({ tipo: "documento", ...troca })}
      />
      <div className="space-y-6">
        <Acessos
          pessoas={pessoas} convite={convite} carregando={convites.isLoading} admin={admin}
          onConvidar={() => setJanela({ tipo: "convite" })} onLigar={() => setJanela({ tipo: "ligar" })} onTirar={(user) => setJanela({ tipo: "tirar", user })}
        />
        <Trilha unit={unit} evo={evo} stateFicha={stateFicha} />
        {admin && (
          <button type="button" onClick={() => setJanela({ tipo: "excluir" })} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-err hover:underline">
            <MaterialIcon icon="delete" size={18} aria-hidden="true" />
            Excluir esta unidade
          </button>
        )}
      </div>

      {janela?.tipo === "convite" && <InviteDialog franchise={franchise} emailInicial={(pessoas?.length ? "" : convite?.email || franchise.billing_email) || ""} onClose={fechar} onRegistrado={atualizar} />}
      {janela?.tipo === "ligar" && <LigarContaDialog franchise={franchise} nome={nome} pessoas={todos} onClose={fechar} onFeito={atualizar} />}
      {janela?.tipo === "tirar" && <UnlinkUserDialog user={janela.user} franchise={franchise} onClose={fechar} onFeito={atualizar} />}
      {janela?.tipo === "documento" && <SincronizarDocAsaasDialog franquia={franchise} docAntigo={janela.docAntigo} docNovo={janela.docNovo} onClose={fechar} />}
      {janela?.tipo === "excluir" && <DeleteFranchiseDialog franchise={franchise} onClose={fechar} onExcluida={() => { atualizar(); navigate("/Unidades", { replace: true }); }} />}
    </div>
  );
}

// A aba só abre para administrador e gerente, e os dois editam: o gerente já corrigia CNPJ e endereço por Mensalidades.
// Conta de acesso e exclusão seguem só do administrador (regra do banco).
function Dados({ franchise, config, editar, unit, evo, stateFicha, onSalvo, onFechar, onDocumento }) {
  const [original] = useState(() => formDoCadastro(franchise, config));
  const [form, setForm] = useState(original);
  const [editando, setEditando] = useState(!!editar);
  const [erros, setErros] = useState({});
  const [salvando, setSalvando] = useState(false);
  const ref = useRef(null);
  const falta = faltaNoCadastro(original);

  const mudar = (fn) => setForm((antes) => {
    const depois = fn(antes);
    setErros((e) => Object.fromEntries(Object.entries(e).filter(([c]) => depois[c] === antes[c])));
    return depois;
  });
  const cancelar = () => { setForm(original); setErros({}); setEditando(false); onFechar(); };

  const salvar = async (e) => {
    e.preventDefault();
    const mud = mudancasDoCadastro(original, form);
    if (Object.keys(mud).length === 0) { cancelar(); return; }
    // só cobra o que a pessoa mexeu: arrumar um telefone não pode travar porque falta o CEP
    const achados = errosDoCadastro(form, { obrigatorios: Object.keys(mud).filter((c) => original[c] && c !== "address_complement" && c !== "billing_phone"), conferir: Object.keys(mud) });
    setErros(achados);
    if (Object.keys(achados).length) { irAoPrimeiroErro(ref.current); return; }
    setSalvando(true);
    try {
      const { fiscal, nomes, telefones } = separarMudancas(mud);
      if (Object.keys(telefones).length && !config) throw new Error("Configuração da unidade não encontrada");
      if (Object.keys(fiscal).length) await saveFiscalData(franchise.id, evo, fiscal);
      if (Object.keys(nomes).length) await Franchise.update(franchise.id, nomes);
      if (Object.keys(telefones).length) await FranchiseConfiguration.update(config.id, telefones);
      toast.success("Cadastro salvo.");
      setEditando(false);
      onFechar();
      // O ASAAS não acompanha o painel (ver lib/fiscalSync.js): documento trocado pede uma escolha.
      if (precisaSincronizarDocumento({ docAntigo: original.cpf_cnpj, docNovo: mud.cpf_cnpj, temClienteAsaas: true })) {
        const [sub] = await SystemSubscription.filter({ franchise_id: evo }, null, 1).catch(() => []);
        if (sub?.asaas_customer_id) onDocumento({ docAntigo: original.cpf_cnpj, docNovo: mud.cpf_cnpj });
      }
      onSalvo();
    } catch (error) {
      console.error("Erro ao salvar o cadastro:", error);
      toast.error(safeErrorMessage(error, "Não deu para salvar. Tente de novo."));
    } finally {
      setSalvando(false);
    }
  };

  if (editando) {
    return (
      <form ref={ref} onSubmit={salvar} noValidate className={`${CARTAO} space-y-6`}>
        <CamposCadastro form={form} onMudar={mudar} erros={erros} equipe focar={editar === "telefone" ? "personal_phone_for_summary" : undefined} />
        <div className="sticky bottom-0 -mx-4 -mb-4 flex justify-end gap-2 rounded-b-2xl border-t border-surface-line bg-white p-3 csm:-mx-5 csm:-mb-5">
          <button type="button" onClick={cancelar} disabled={salvando} className={`${BTN_SECUNDARIO} min-h-11`}>Cancelar</button>
          <button type="submit" disabled={salvando} className={`${BTN_PRIMARIO} min-h-11`}>{salvando ? "Salvando..." : "Salvar"}</button>
        </div>
      </form>
    );
  }

  const o = original;
  const mensalidade = textoDaMensalidade(unit?.subscription, unit?.today);
  return (
    <section className={`${CARTAO} space-y-5`} aria-label="Dados da unidade">
      <div className="flex items-center justify-between gap-3">
        <h2 className={H2}>Dados da unidade</h2>
        <button type="button" onClick={() => setEditando(true)} className={BTN_SECUNDARIO}><MaterialIcon icon="edit" size={18} aria-hidden="true" />Editar</button>
      </div>
      {falta.length > 0 && (
        <p className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn-ink">Falta: {falta.join(", ")}.</p>
      )}
      <Bloco>
        <Linha rotulo="Responsável" valor={o.owner_name} />
        <Linha rotulo="WhatsApp do responsável" valor={o.personal_phone_for_summary && formatPhone(o.personal_phone_for_summary)} copiar />
        <Linha rotulo="WhatsApp que atende os clientes" valor={franchise.whatsapp_publico && formatPhone(franchise.whatsapp_publico)} copiar vazio={unit?.bot?.days_since_last_conversation != null ? "Sem número ligado ao robô hoje" : "O robô ainda não foi ligado"} />
      </Bloco>
      <Bloco titulo="Nota fiscal e cobrança">
        <Linha rotulo={o.cpf_cnpj.length === 14 ? "CNPJ" : "CPF"} valor={o.cpf_cnpj && formatarCpfCnpj(o.cpf_cnpj)} copiar />
        <Linha rotulo="E-mail de cobrança" valor={o.billing_email} copiar />
        <Linha rotulo="Lembrete da mensalidade vai para" valor={o.billing_phone ? formatPhone(o.billing_phone) : "o WhatsApp do responsável"} />
        <Linha rotulo="Mensalidade" valor={mensalidade}>
          <Link to={`/Financeiro?tab=mensalidades&franchise=${encodeURIComponent(evo)}`} state={stateFicha} className={LINK_ACAO}>Abrir →</Link>
        </Linha>
      </Bloco>
      <Bloco titulo="Endereço">
        <Linha
          rotulo="Usado na entrega, na nota e no frete do robô"
          valor={o.street_address && [`${linhaDoEndereco({ ...o, street_address: [o.street_address, o.address_number].filter(Boolean).join(", ") })}`, o.address_complement, o.cep && `CEP ${formatarCep(o.cep)}`].filter(Boolean).join(" · ")}
          copiar
        />
      </Bloco>
      <p className="border-t border-surface-line pt-3 text-xs text-ink-3">Código da unidade: {evo}</p>
    </section>
  );
}

// Mesma régua de lib/subscriptionStatus.js: em aberto com data passada já é vencida.
function textoDaMensalidade(sub, hoje) {
  if (!sub?.payment_status) return "Ainda não foi criada";
  if (sub.payment_status === "CANCELLED" || sub.subscription_status === "CANCELLED") return "Cancelada";
  const dia = sub.due_date ? dataCurta(sub.due_date) : "";
  if (sub.payment_status === "OVERDUE" || (sub.payment_status === "PENDING" && sub.due_date && hoje && sub.due_date < hoje)) return `Vencida${dia ? ` desde ${dia}` : ""}`;
  if (sub.payment_status === "PENDING") return `Em aberto${dia ? `, vence em ${dia}` : ""}`;
  return "Em dia";
}

function Bloco({ titulo, children }) {
  return (
    <div>
      {titulo && <h3 className="mb-1 font-plus-jakarta text-base font-bold text-ink">{titulo}</h3>}
      <dl className="divide-y divide-surface-line">{children}</dl>
    </div>
  );
}

function Linha({ rotulo, valor, copiar = false, vazio = "Falta preencher", children }) {
  const copiarValor = async () => {
    try { await navigator.clipboard.writeText(valor); toast.success("Copiado."); } catch { toast.error("Não deu para copiar."); }
  };
  return (
    <div className="flex items-center gap-2 py-1.5">
      <div className="min-w-0 flex-1 py-1">
        <dt className="text-sm text-ink-3">{rotulo}</dt>
        <dd className={`break-words text-sm font-medium ${valor ? "text-ink" : "text-warn-ink"}`}>{valor || vazio}</dd>
      </div>
      {copiar && valor && (
        <button type="button" onClick={copiarValor} title="Copiar" aria-label={`Copiar ${rotulo}`} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-surface hover:text-ink">
          <MaterialIcon icon="content_copy" size={18} aria-hidden="true" />
        </button>
      )}
      {children}
    </div>
  );
}

const TOM_CONVITE = { alerta: "text-warn-ink", ok: "text-ok-ink", neutro: "text-ink-2" };

function Acessos({ pessoas, convite, carregando, admin, onConvidar, onLigar, onTirar }) {
  const status = statusDoConvite(convite);
  return (
    <section className={`${CARTAO} space-y-3`} aria-label="Quem entra no app">
      <h2 className={H2}>Quem entra no app</h2>
      {pessoas?.length > 0 && (
        <ul className="divide-y divide-surface-line">
          {pessoas.map((u) => (
            <li key={u.id} className="flex items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1 py-1">
                <p className="truncate text-sm font-semibold text-ink">{u.full_name || "Sem nome"}</p>
                <p className="truncate text-sm text-ink-3" title={u.email}>{u.email}</p>
              </div>
              {u.role === "franchisee" && <button type="button" onClick={() => onTirar(u)} className={LINK_ACAO} aria-label={`Tirar o acesso de ${u.full_name || u.email}`}>Tirar</button>}
            </li>
          ))}
        </ul>
      )}
      {/* o gerente não lê a lista de contas: para ele vale o e-mail do convite */}
      {!pessoas && convite?.email && <p className="break-words text-sm font-semibold text-ink">{convite.email}</p>}
      {pessoas?.length === 0 && !status && <p className="text-sm font-medium text-warn-ink">Ninguém entra nesta unidade ainda. Mande o convite.</p>}
      {status && <p className={`text-sm ${TOM_CONVITE[status.tom]}`}>{status.texto}</p>}
      {!pessoas && !convite?.email && !carregando && <p className="text-sm text-ink-2">Sem convite pelo app. Quem já tem conta aparece só para o administrador.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onConvidar} className={BTN_SECUNDARIO}>
          <MaterialIcon icon="mail" size={18} aria-hidden="true" />
          {status?.tom === "alerta" && !convite?.conta_criada_em ? "Mandar o convite de novo" : "Convidar"}
        </button>
        {admin && <button type="button" onClick={onLigar} className={`${LINK_ACAO} px-2`}>Já tem conta</button>}
      </div>
    </section>
  );
}

// Só quem está na trilha ou nunca vendeu: 66 das 77 unidades abriram antes de ela existir e apareciam como "não começou".
function Trilha({ unit, evo, stateFicha }) {
  const ob = unit?.onboarding;
  const naTrilha = ob?.status && ob.status !== "approved";
  if (!unit || (!naTrilha && (ob?.status === "approved" || unit.sales?.days_since_last_sale != null))) return null;
  const pct = Number(ob?.pct) || 0;
  return (
    <section className={`${CARTAO} space-y-3`} aria-label="Primeiros passos">
      <div className="flex items-center justify-between gap-3">
        <h2 className={H2}>Primeiros passos</h2>
        <span className="text-sm font-semibold text-ink-2">{naTrilha ? `${pct}%` : "Não começou"}</span>
      </div>
      {naTrilha && (
        <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
      )}
      <Link to={`/Onboarding?franchise=${encodeURIComponent(evo)}`} state={stateFicha} className={LINK_ACAO}>Ver o que falta →</Link>
    </section>
  );
}
