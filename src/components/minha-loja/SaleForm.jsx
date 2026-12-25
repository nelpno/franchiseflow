import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Sale, SaleItem, Contact, AuditLog, FranchiseConfiguration, ClienteCreditoSaldo, ProdutoCodigoBarras } from "@/entities/all";
import { ehCodigoBarras, acharPorCodigo, somarBipado } from "@/lib/codigoBarras";
import { supabase } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { casaBusca } from "@/lib/busca";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { PAYMENT_METHODS } from "@/lib/franchiseUtils";
import { parseDeliveryFeeOptions } from "@/lib/deliveryFeeRules";
import { normalizePhone, formatPhone, isValidPhone } from "@/lib/whatsappUtils";
import { formatBRL as formatCurrency } from "@/lib/formatters";
import { safeErrorMessage, ehErroDeRegra } from "@/lib/safeErrorMessage";
import { toast } from "sonner";
import { format } from "date-fns";
import { calcSale, taxasPorBandeira } from "@/lib/saleCalc";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { FEATURE_KEYS } from "@/lib/featureFlags";
import { nasceRecebida } from "@/lib/recebimento";
import { fireCapiOnConfirm } from "@/lib/capiManual";
import { acharVendaDoRobo, janelaDeBusca } from "@/lib/vendaRepetida";
import { buscarClientes, soTrocaNomeDoCliente, aproveitaSoONome } from "@/lib/clienteDaVenda";
import { dataDoRascunho, assinaturaEdicao } from "@/lib/rascunhoVenda";
import { MOTIVOS_DESCONTO, limparCodigo } from "@/lib/cupom";
import { creditoDisponivelNaVenda, origemDoDesconto } from "@/lib/creditoCliente";
import { kitsDaVenda, observacaoComKit } from "@/lib/kitNaVenda";
import { registrarEvento } from "@/lib/telemetria";
import KitNaVendaDialog from "./KitNaVendaDialog";
import { temMouse } from "./lancamentoUi";

// ---------------------------------------------------------------------------
// Draft helpers (localStorage)
// ---------------------------------------------------------------------------
const DRAFT_KEY_PREFIX = "sale_draft_";

function getDraftKey(franchiseId) {
  return `${DRAFT_KEY_PREFIX}${franchiseId}`;
}

function saveDraft(franchiseId, data) {
  try {
    localStorage.setItem(getDraftKey(franchiseId), JSON.stringify({ ...data, _ts: Date.now() }));
  } catch {
    // quota exceeded or private browsing — silently ignore
  }
}

function loadDraft(franchiseId) {
  try {
    const raw = localStorage.getItem(getDraftKey(franchiseId));
    if (!raw) return null;
    const draft = JSON.parse(raw);
    // Discard drafts older than 24 hours
    if (draft._ts && Date.now() - draft._ts > 86400000) {
      localStorage.removeItem(getDraftKey(franchiseId));
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

// Id da venda nova gerado no aparelho, antes da 1a tentativa: as novas tentativas mandam o
// MESMO id e a RPC nao grava em dobro quando so a resposta se perdeu (27/09/2026).
function novoIdVenda() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function clearDraft(franchiseId) {
  try {
    localStorage.removeItem(getDraftKey(franchiseId));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Retry helper with exponential backoff
// ---------------------------------------------------------------------------
async function withRetry(fn, { maxRetries = 2, baseDelay = 2000 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      // Erro de REGRA (data fora da janela, RLS, duplicidade) nao muda com o tempo:
      // retentar so gasta o tempo da franqueada e multiplica o request por 3.
      if (ehErroDeRegra(err)) throw err;
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt); // 2s, 4s
        toast.error(`Falha ao salvar. Tentando novamente em ${delay / 1000}s...`);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}

// Esc com a lista aberta fecha só a lista. No window, antes do Radix, que fecharia a janela da venda inteira.
function useEscFechaLista(aberta, fechar) {
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;
  useEffect(() => {
    if (!aberta) return undefined;
    const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); fecharRef.current(); } };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [aberta]);
}

function ProductSearch({ products, selectedId, onSelect, placeholder = "Buscar produto...", inputId, onCodigo }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  // Depois de bipar, a lista fica escondida enquanto só chegam números (o próximo bip),
  // senão ela cobre o carrinho. Toque no campo ou letra digitada mostra de novo.
  const [aposBip, setAposBip] = useState(false);
  const ref = useRef(null);
  const inputRef = useRef(null);
  const listaRef = useRef(null);
  const [ativo, setAtivo] = useState(0); // linha marcada pelas setas (Enter escolhe)

  const selectedProduct = products.find((p) => p.id === selectedId);

  const filtered = useMemo(() => {
    let list = products;
    if (query) {
      list = products.filter((p) => casaBusca([p.product_name, p.category], query));
    }
    // Sort: products with stock first, then without
    return [...list].sort((a, b) => {
      const aHas = (a.quantity || 0) > 0 ? 0 : 1;
      const bHas = (b.quantity || 0) > 0 ? 0 : 1;
      return aHas - bHas;
    });
  }, [products, query]);

  useEffect(() => { listaRef.current?.children[ativo]?.scrollIntoView({ block: "nearest" }); }, [ativo]);

  useEscFechaLista(open && (filtered.length > 0 || !!query), () => setOpen(false));

  const escolher = (id) => {
    onSelect(id);
    setQuery("");
    setAtivo(0);
    setOpen(false);
    // Próximo passo: a quantidade da mesma linha
    const qtd = ref.current?.closest("[data-sale-item]")?.querySelector("[data-qty-input]");
    if (qtd) setTimeout(() => qtd.focus(), 0);
  };

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <div
        className="flex h-11 cursor-text items-center rounded-md border border-input bg-white shadow-sm md:h-10 toque:min-h-11"
        onClick={() => { setOpen(true); setAposBip(false); }}
      >
        <Input
          ref={inputRef}
          id={inputId}
          value={open ? query : selectedProduct?.product_name || ""}
          role="combobox"
          aria-label="Produto"
          aria-expanded={open}
          autoComplete="off"
          data-busca-produto
          onChange={(e) => {
            setQuery(e.target.value);
            setAtivo(0);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onKeyDown={(e) => {
            // Leitor de código de barras digita como teclado e manda Enter (pedido de Embu, 16/12/2026).
            // Sem o preventDefault o Enter enviaria o formulário da venda.
            if (e.key === "Enter" && onCodigo && ehCodigoBarras(query)) {
              e.preventDefault();
              onCodigo(query.trim());
              setQuery("");
              setAposBip(true);
              return;
            }
            if ((e.key === "ArrowDown" || e.key === "ArrowUp") && filtered.length > 0) {
              e.preventDefault();
              setOpen(true);
              setAtivo((n) => (n + (e.key === "ArrowDown" ? 1 : filtered.length - 1)) % filtered.length);
              return;
            }
            // Enter escolhe a linha marcada; com a busca vazia não faz nada (antes, registrava a venda).
            if (e.key === "Enter") {
              e.preventDefault();
              if (open && (query || ativo > 0) && filtered[ativo]) escolher(filtered[ativo].id);
              return;
            }
            // Tab também escolhe, menos quando ela só está passando pelo campo sem digitar nada.
            if (e.key === "Tab" && !e.shiftKey && open && (query || ativo > 0) && filtered[ativo]) {
              e.preventDefault();
              escolher(filtered[ativo].id);
            } else if (e.key === "Tab") setOpen(false);
          }}
          placeholder={(open && selectedProduct?.product_name) || placeholder}
          className="h-full border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:h-full toque:min-h-0"
        />
        <MaterialIcon icon="search" size={18} className="text-ink-3 mr-2 shrink-0" />
      </div>
      {open && filtered.length > 0 && !(aposBip && /^[0-9]*$/.test(query)) && (
        <div ref={listaRef} data-lista-aberta className="absolute z-50 mt-1 max-h-64 w-full min-w-full overflow-y-auto rounded-xl border border-ink-shadow/10 bg-white shadow-lg md:w-max md:max-w-[32rem]">
          {filtered.map((p, n) => (
            <button
              key={p.id}
              type="button"
              onClick={() => escolher(p.id)}
              className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-surface md:min-h-10 ${n === ativo && (query || ativo > 0) ? "bg-surface-2" : ""} ${
                p.id === selectedId ? "bg-brand/5 text-brand" : (p.quantity || 0) <= 0 ? "text-ink-3" : "text-ink"
              }`}
            >
              <span>
                {p.product_name}
                {/* 27/11/2026 (Suzano): a quantidade em estoque entre parênteses */}
                {(p.quantity || 0) <= 0 ? (
                  <span className="text-brand text-sm ml-1.5 font-medium">(sem estoque)</span>
                ) : (
                  <span className="text-ink-3 text-sm ml-1.5 font-mono-numbers" data-estoque-busca>({p.quantity})</span>
                )}
              </span>
              {p.sale_price > 0 && (
                <span className="shrink-0 whitespace-nowrap text-sm text-ink-3 font-mono-numbers">
                  R$ {(p.sale_price || 0).toFixed(2).replace('.', ',')}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {open && filtered.length === 0 && query && (
        <div className="absolute z-50 mt-1 w-full min-w-fit bg-white border border-ink-shadow/10 rounded-xl shadow-lg p-3 text-sm text-ink-3">
          Nenhum produto encontrado
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ContactAutocomplete: procura na lista de clientes que a tela já tem (lib/clienteDaVenda.js, buscarClientes);
// o banco só entra quando ninguém casou (lista ainda carregando ou cadastro feito agora em outro aparelho).
// ---------------------------------------------------------------------------
const ultimaCompra = (c) =>
  Number(c.purchase_count) > 0 && c.last_purchase_at
    ? `última compra ${String(c.last_purchase_at).slice(8, 10)}/${String(c.last_purchase_at).slice(5, 7)}`
    : "";

function ContactAutocomplete({
  value,
  onChange,
  onSelect,
  onCreateNew,
  franchiseId,
  contatos = [],
  placeholder = "Buscar por nome ou telefone...",
  className = "",
  id,
}) {
  const [showDropdown, setShowDropdown] = useState(false);
  const [doBanco, setDoBanco] = useState([]);
  const [hasQuery, setHasQuery] = useState(false);
  const [searching, setSearching] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);
  const abortRef = useRef(null);
  const daTela = useMemo(() => (hasQuery ? buscarClientes(contatos, value) : []), [hasQuery, contatos, value]);
  const searchResults = daTela.length ? daTela : doBanco;

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const doSearch = useCallback(async (term) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setSearching(true);
      const digits = term.replace(/\D/g, "");
      const searchTerm = digits.length >= 3 ? digits : term.trim();
      const searchCols = digits.length >= 3 ? ["telefone"] : ["nome"];

      const results = await Contact.search(searchTerm, {
        columns: "id, nome, telefone, status, franchise_id, endereco, bairro",
        searchColumns: searchCols,
        criteria: franchiseId ? { franchise_id: franchiseId } : undefined,
        limit: 8,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setDoBanco(results);
        setAtivo(0);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error("Erro na busca de contatos:", err);
        setDoBanco([]);
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }, [franchiseId]);

  const handleChange = (e) => {
    const inputVal = e.target.value;
    onChange(inputVal);

    clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    setSearching(false);
    setDoBanco([]);
    setAtivo(0);
    if (inputVal.trim().length < 1) {
      setShowDropdown(false);
      setHasQuery(false);
      return;
    }

    setHasQuery(true);
    setShowDropdown(true);
    if (buscarClientes(contatos, inputVal, 1).length) return;
    setSearching(true);
    debounceRef.current = setTimeout(() => doSearch(inputVal), 300);
  };

  const handleSelect = (contact) => {
    setShowDropdown(false);
    setDoBanco([]);
    setHasQuery(false);
    clearTimeout(debounceRef.current);
    onSelect(contact);
  };

  useEscFechaLista(showDropdown && hasQuery, () => setShowDropdown(false));

  const criarNovo = () => {
    setShowDropdown(false);
    setHasQuery(false);
    onCreateNew();
  };
  // Setas andam, Enter escolhe (sem ninguém na lista, vira cliente novo), Esc só fecha a lista.
  const teclas = (e) => {
    const aberta = showDropdown && hasQuery;
    if (e.key === "Tab") { setShowDropdown(false); return; }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && aberta && searchResults.length) {
      e.preventDefault();
      setAtivo((n) => (n + (e.key === "ArrowDown" ? 1 : searchResults.length - 1)) % searchResults.length);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (!aberta || searching) return;
      if (searchResults[ativo]) handleSelect(searchResults[ativo]);
      else if (onCreateNew && value.trim().length > 1) criarNovo();
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <Input
        id={id}
        placeholder={placeholder}
        value={value}
        onChange={handleChange}
        onKeyDown={teclas}
        onFocus={() => {
          if (searchResults.length > 0 || hasQuery) setShowDropdown(true);
        }}
        className={className}
        autoComplete="off"
      />
      {showDropdown && (searchResults.length > 0 || hasQuery) && (
        <div data-lista-aberta className="absolute z-50 w-full mt-1 bg-white rounded-xl shadow-lg border border-ink-shadow/10 max-h-60 overflow-y-auto">
          {searching && searchResults.length === 0 && (
            <div className="px-4 py-3 text-sm text-ink-3 flex items-center gap-2">
              <MaterialIcon icon="progress_activity" size={16} className="animate-spin" />
              Buscando...
            </div>
          )}
          {searchResults.map((contact, n) => (
            <button
              key={contact.id}
              type="button"
              onClick={() => handleSelect(contact)}
              className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors first:rounded-t-xl hover:bg-surface ${n === ativo ? "bg-surface" : ""}`}
            >
              <div className="flex-1 min-w-0">
                <span className="font-medium text-ink truncate block">
                  {contact.nome || "Sem nome"}
                </span>
                <span className="text-sm text-ink-2">
                  {[formatPhone(contact.telefone), ultimaCompra(contact)].filter(Boolean).join(" · ") || "Sem telefone"}
                </span>
              </div>
            </button>
          ))}
          {!searching && hasQuery && searchResults.length === 0 && (
            <div className="px-4 py-3 text-sm text-ink-3">
              Ninguém com esse nome ou telefone ainda.
            </div>
          )}
          {hasQuery && onCreateNew && (
            <button
              type="button"
              onClick={criarNovo}
              className="w-full text-left px-4 py-3 hover:bg-warn-soft transition-colors last:rounded-b-xl flex items-center gap-2 border-t border-ink-shadow/5 text-brand"
            >
              <MaterialIcon icon="person_add" size={18} />
              <span className="text-sm font-semibold">Cliente novo</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// As quatro formas de 96% das vendas à mão (dez/2026); vale, link e aproximação abrem em "Vale, link ou 2 formas".
const FORMAS_DE_SEMPRE = ["pix", "credit", "debit", "cash"].map((v) => PAYMENT_METHODS.find((f) => f.value === v));
const NOME_CURTO = { nfc: "Aproxi\u00admação", payment_link: "Link", meal_voucher: "Vale-refeição", food_voucher: "Vale-alimen\u00adtação" };
const rotuloCurto = (f) => NOME_CURTO[f.value] || f.label;

const ROTULO_ITEM = "mb-1 text-sm font-normal leading-4 text-ink-3";

// ---------------------------------------------------------------------------
// SaleForm
// ---------------------------------------------------------------------------
export default function SaleForm({
  sale,
  franchiseId,
  contacts,
  inventoryItems,
  currentUser,
  onSave,
  onCancel,
  initialContactId = null,
  initialPhone = null,
  // "Virou venda" (encomendas, 17/11/2026): venda NOVA pré-preenchida pela encomenda
  // ({ itens:[{inventory_item_id,nome,qtd}], observacoes, nome, telefone, dataVenda }; lib/encomendas.js).
  // O cliente vem por initialContactId/initialPhone. Com ele o rascunho antigo NÃO é restaurado.
  prefill = null,
  onDirtyChange,
  onEnviandoChange,
}) {
  const isEditing = !!sale;
  // "Virou venda" (prefill) NUNCA mexe no rascunho de venda da franqueada: nem restaura nem grava.
  const salvaRascunho = (dados) => { if (!prefill) saveDraft(franchiseId, dados); };
  // S6.2: venda nova nasce recebida; "Ainda vou receber" segura como a receber.
  const [aindaVouReceber, setAindaVouReceber] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Na edição começa "carregando": a assinatura de base do aviso de descartar (S12.4) só é
  // tirada depois que a venda e os itens chegaram.
  const [loadingItems, setLoadingItems] = useState(isEditing);
  // Lembrete de venda a R$ 0 — nao bloqueia, so obriga a olhar. Em 90 dias, 39 vendas
  // manuais fecharam a R$ 0 e 73 tinham pelo menos uma linha a R$ 0 (126 linhas), todas
  // salvas com "Venda registrada!" e nenhum aviso. Auditoria 08/09/2026.
  const [avisoValorZero, setAvisoValorZero] = useState(null);
  // S12.3: aviso "o robô já lançou esta venda" (só aviso; ver lib/vendaRepetida.js).
  const [avisoRepetida, setAvisoRepetida] = useState(null);

  // Contact
  const [contactSearch, setContactSearch] = useState("");
  const [contactId, setContactId] = useState(null);
  const [newContactName, setNewContactName] = useState("");
  const [isNewContact, setIsNewContact] = useState(false);
  const [showInlineCreate, setShowInlineCreate] = useState(false);
  const [inlineContactName, setInlineContactName] = useState("");
  const [inlineContactPhone, setInlineContactPhone] = useState("");
  const [isCreatingContact, setIsCreatingContact] = useState(false);
  // Telefone obrigatorio na venda nova: sem ele a venda nao se liga ao clique no anuncio
  // e o Meta nao aprende com ela. Em 30 dias, 45 de ~60 unidades lancaram venda manual sem
  // telefone (Itaquera 93%, Vila Maria 67%). contactPhone = telefone do contato escolhido
  // (undefined = ainda nao sabemos); missingPhone = digitado quando o contato nao tem. 28/09/2026.
  const [contactPhone, setContactPhone] = useState(undefined);
  const [missingPhone, setMissingPhone] = useState("");
  const [clienteNovo, setClienteNovo] = useState(false);
  const [pedirTelefone, setPedirTelefone] = useState(false);
  const [semTelefoneOk, setSemTelefoneOk] = useState(false);

  // Payment
  const [paymentMethod, setPaymentMethod] = useState("pix");
  const [cardFeePercent, setCardFeePercent] = useState(0);
  const [paymentFees, setPaymentFees] = useState(null); // JSONB from franchise_configurations
  // Crédito por bandeira (card_brand_fees; vazio = a unidade não usa). bandeira/bandeira2 = a tocada, só destaca o botão.
  const [bandeirasCredito, setBandeirasCredito] = useState([]);
  const [bandeira, setBandeira] = useState(null);
  const [bandeira2, setBandeira2] = useState(null);
  // A configuração da unidade respondeu (ou falhou): só depois disso a taxa (%) da edição
  // está hidratada e dá para tirar a "foto" de base do aviso de descartar (S12.4, P3).
  const [configCarregada, setConfigCarregada] = useState(false);
  const [feePassedToCustomer, setFeePassedToCustomer] = useState(false); // override por venda
  const [franchiseChargesFee, setFranchiseChargesFee] = useState(false); // default config da franquia
  // Pagamento dividido em 2 formas (09/12/2026, Suzano e Mogi; Cajamar escrevia na observação).
  // valorPrimeira = quanto foi na 1ª forma (paymentMethod); o resto vai em metodo2.
  const [dividir, setDividir] = useState(false);
  const [metodo2, setMetodo2] = useState("credit");
  const [valorPrimeira, setValorPrimeira] = useState(0);
  const [cardFeePercent2, setCardFeePercent2] = useState(0);

  // Delivery
  const [deliveryMethod, setDeliveryMethod] = useState("retirada");
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [deliveryFeeOptions, setDeliveryFeeOptions] = useState([]);
  // Endereco da entrega. Sem ele o cupom do motoboy sai em branco e ele liga para a
  // franqueada: 4.362 das 6.539 entregas dos ultimos 90 dias (66,7%) nao tinham endereco
  // em lugar nenhum, porque este formulario nunca pediu um. Auditoria 07/09/2026.
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerNeighborhood, setCustomerNeighborhood] = useState("");

  // Discount
  const [discountType, setDiscountType] = useState("fixed"); // "fixed" | "percent"
  const [discountInput, setDiscountInput] = useState(0);
  // Motivo do desconto (11/11/2026, cupom Fase 1): "" | promocao | cupom | manual; com cupom, o código. Venda à mão com cupom conta como uso (1 por telefone).
  const [descontoMotivo, setDescontoMotivo] = useState("");
  const [descontoCodigo, setDescontoCodigo] = useState("");
  // Crédito do cliente (23/11/2026): "Usar" liga; o valor é o que couber (calcSale). saldoCredito = saldo da view,
  // que na edição já descontou o crédito DESTA venda (por isso creditoDisponivelNaVenda soma de volta).
  const creditoLigado = useFeatureFlag(FEATURE_KEYS.CREDITO_CLIENTE, franchiseId);
  const [usarCredito, setUsarCredito] = useState(false);
  const [saldoCredito, setSaldoCredito] = useState(0);

  // Kit da promoção (24/11/2026): os kits de promocao_regras entram na venda à mão (lib/kitNaVenda.js)
  const [promocaoRegras, setPromocaoRegras] = useState([]);
  const [kitAberto, setKitAberto] = useState(false);

  // Sale date
  const [saleDate, setSaleDate] = useState(() => format(new Date(), "yyyy-MM-dd"));

  // Observations
  const [observacoes, setObservacoes] = useState("");

  // Sale items rows
  const [items, setItems] = useState([
    { inventory_item_id: "", product_name: "", quantity: 1, unit_price: 0, cost_price: 0 },
  ]);

  // Track whether draft was already restored (avoid re-triggering)
  const draftRestoredRef = useRef(false);
  // Debounce timer ref for auto-save
  const draftTimerRef = useRef(null);
  // Id da venda nova (ver novoIdVenda). Vive no rascunho: reabrir depois de uma falha
  // reaproveita o id, e a venda que ja tinha entrado nao e gravada de novo.
  const clientSaleIdRef = useRef(null);
  // P1 (S8-P3, 28/09/2026): desde que o estoque libera a "Nova venda" antes do histórico
  // (S8.1), `contacts` pode chegar (ou ser recarregado) DEPOIS que a franqueada já escolheu
  // outro cliente na busca — sem essa trava, o efeito de pré-seleção via URL (initialContactId/
  // initialPhone) reaplicava a cada nova referência de `contacts` e trocava o cliente escolhido
  // de volta. usuarioMexeuContatoRef vira true no primeiro toque dela na busca/seleção/criação
  // de contato; resolveuInicialRef garante que a pré-seleção da URL só é aplicada 1 vez.
  const usuarioMexeuContatoRef = useRef(false);
  const resolveuInicialRef = useRef(false);

  // Preenche UMA vez por venda: a lista de contatos recarrega sozinha a cada 5 min e apagava o que ela estava digitando.
  // Contato que chega depois completa só o nome e o endereço que faltavam.
  const vendaPreenchidaRef = useRef(null);
  const contatoDaVendaPostoRef = useRef(null);
  useEffect(() => {
    if (!sale) return;
    const contatoDaVenda = sale.contact_id ? contacts.find((ct) => ct.id === sale.contact_id) || null : null;
    if (vendaPreenchidaRef.current === sale.id) {
      if (contatoDaVenda && contatoDaVendaPostoRef.current !== sale.id && !usuarioMexeuContatoRef.current) {
        contatoDaVendaPostoRef.current = sale.id;
        setContactSearch(contatoDaVenda.nome || formatPhone(contatoDaVenda.telefone));
        if (!sale.customer_address) setCustomerAddress((v) => v || contatoDaVenda.endereco || "");
        if (!sale.customer_neighborhood) setCustomerNeighborhood((v) => v || contatoDaVenda.bairro || "");
      }
      return;
    }
    vendaPreenchidaRef.current = sale.id;
    if (contatoDaVenda) contatoDaVendaPostoRef.current = sale.id;

    setPaymentMethod(sale.payment_method || "pix");
    setCardFeePercent(sale.card_fee_percent ?? 0);
    if (sale.payment_method_2 && Number(sale.payment_value_2) > 0) {
      const base = (Number(sale.value) || 0) - (Number(sale.discount_amount) || 0) + (Number(sale.delivery_fee) || 0);
      setDividir(true);
      setMetodo2(sale.payment_method_2);
      setCardFeePercent2(sale.card_fee_percent_2 ?? 0);
      setValorPrimeira(Math.round((base - Number(sale.payment_value_2)) * 100) / 100);
    } else {
      setDividir(false);
    }
    // Edit: preserva false explícito do sale via ?? ; só cai pro franchise default se sale=null/undefined
    setFeePassedToCustomer(sale.fee_passed_to_customer ?? franchiseChargesFee ?? false);
    setDeliveryMethod(sale.delivery_method || "retirada");
    setDeliveryFee(sale.delivery_fee ?? 0);
    setDiscountType(sale.discount_type || "fixed");
    setDiscountInput(sale.discount_input ?? 0);
    // "credito" não é opção do select (o crédito tem a linha "Usar" própria)
    setDescontoMotivo(sale.desconto_origem && sale.desconto_origem !== "credito" ? sale.desconto_origem : "");
    setDescontoCodigo(sale.desconto_codigo || "");
    setUsarCredito(Number(sale.credito_usado) > 0);
    if (sale.sale_date) setSaleDate(sale.sale_date);
    setObservacoes(sale.observacoes || "");
    setContactId(sale.contact_id || null);

    // Set contact search display
    if (contatoDaVenda) setContactSearch(contatoDaVenda.nome || formatPhone(contatoDaVenda.telefone));

    // O snapshot da venda manda; o contato so entra se a venda nao tiver nada gravado.
    setCustomerAddress(sale.customer_address || contatoDaVenda?.endereco || "");
    setCustomerNeighborhood(sale.customer_neighborhood || contatoDaVenda?.bairro || "");

    // Load existing sale items
    setLoadingItems(true);
    SaleItem.filter({ sale_id: sale.id })
      .then((existingItems) => {
        if (existingItems.length > 0) {
          setItems(
            existingItems.map((si) => ({
              inventory_item_id: si.inventory_item_id || "",
              product_name: si.product_name || "",
              quantity: si.quantity || 1,
              unit_price: si.unit_price || 0,
              cost_price: si.cost_price || 0,
            }))
          );
        }
      })
      .catch((err) => console.error("Erro ao carregar itens:", err))
      .finally(() => setLoadingItems(false));
  }, [sale, contacts]);

  // 16/11/2026 (auditoria do cardápio): ao editar uma venda do robô cujo contato não está na lista carregada, o campo
  // Cliente vinha VAZIO; a franqueada digitava o nome e o salvar criava um contato NOVO sem telefone (6 vendas desde
  // 08/11, ex. Imirim 15/11 11:30): o cliente perdia o histórico, a fidelidade e a venda saía do funil do cardápio.
  // Agora busca o contato da venda pelo id; sem contato, mostra o telefone gravado na venda (o salvar acha/cria por ele).
  const contatoVendaBuscadoRef = useRef(null); // busca 1 vez por venda (a lista de contatos recarrega e não pode refazer a consulta)
  useEffect(() => {
    if (!sale || usuarioMexeuContatoRef.current) return;
    if (sale.contact_id && contacts.some((ct) => ct.id === sale.contact_id)) return;
    const chave = `${sale.id}|${sale.contact_id || ""}`;
    if (contatoVendaBuscadoRef.current === chave) return;
    contatoVendaBuscadoRef.current = chave;
    let cancelado = false;
    (async () => {
      let c = null;
      if (sale.contact_id) {
        try {
          [c] = await Contact.filter({ id: sale.contact_id }, null, 1, { columns: "id, nome, telefone, endereco, bairro" });
        } catch {
          c = null;
        }
      }
      if (cancelado) {
        contatoVendaBuscadoRef.current = null; // desmontou antes de responder: a próxima montagem busca de novo
        return;
      }
      if (usuarioMexeuContatoRef.current) return;
      if (c) {
        setContactSearch(c.nome || formatPhone(c.telefone));
        setContactPhone(c.telefone || null);
      } else if (!sale.contact_id && isValidPhone(sale.contact_phone || "")) {
        setContactSearch(formatPhone(sale.contact_phone));
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [sale, contacts]);

  const aplicarDataDoRascunho = (saleDateDoRascunho, salvoEm) => {
    const hoje = format(new Date(), "yyyy-MM-dd");
    const { data, trocou } = dataDoRascunho({ saleDate: saleDateDoRascunho, salvoEm }, hoje);
    setSaleDate(data);
    if (trocou) toast.info("A data da venda voltou para hoje. Confira antes de registrar.");
  };

  // ---- Draft: restore on mount (new sale only) ----
  useEffect(() => {
    if (isEditing || draftRestoredRef.current || !franchiseId) return;
    draftRestoredRef.current = true;
    if (prefill) return; // venda vinda de uma encomenda: o rascunho antigo não pisa nos itens dela

    const draft = loadDraft(franchiseId);
    if (!draft) return;

    // Restore fields
    if (draft.items?.length) setItems(draft.items);
    if (draft.contactId) {
      usuarioMexeuContatoRef.current = true; // rascunho já tinha cliente — a URL não deve pisar em cima
      setContactId(draft.contactId);
      const c = contacts.find((ct) => ct.id === draft.contactId);
      if (c) {
        setContactSearch(c.nome || formatPhone(c.telefone));
        setContactPhone(c.telefone || null);
      }
    }
    if (draft.contactSearch) setContactSearch(draft.contactSearch);
    if (!draft.contactId) {
      if (draft.newContactName) { setNewContactName(draft.newContactName); setIsNewContact(true); }
      if (draft.clienteNovo) setClienteNovo(true);
    }
    if (draft.missingPhone) setMissingPhone(draft.missingPhone);
    if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
    if (draft.cardFeePercent != null) setCardFeePercent(draft.cardFeePercent);
    if (draft.dividir) {
      setDividir(true);
      if (draft.metodo2) setMetodo2(draft.metodo2);
      setValorPrimeira(Number(draft.valorPrimeira) || 0);
      if (draft.cardFeePercent2 != null) setCardFeePercent2(draft.cardFeePercent2);
    }
    if (draft.feePassedToCustomer != null) setFeePassedToCustomer(draft.feePassedToCustomer);
    if (draft.deliveryMethod) setDeliveryMethod(draft.deliveryMethod);
    if (draft.deliveryFee != null) setDeliveryFee(draft.deliveryFee);
    if (draft.customerAddress) setCustomerAddress(draft.customerAddress);
    if (draft.customerNeighborhood) setCustomerNeighborhood(draft.customerNeighborhood);
    if (draft.discountType) setDiscountType(draft.discountType);
    if (draft.discountInput != null) setDiscountInput(draft.discountInput);
    if (draft.descontoMotivo) setDescontoMotivo(draft.descontoMotivo);
    if (draft.descontoCodigo) setDescontoCodigo(draft.descontoCodigo);
    if (draft.contactId && draft.usarCredito) setUsarCredito(true); // o valor sai do saldo de agora; o banco confere
    // S12.4: rascunho de outro dia volta com a data de HOJE (chave ligada). Se a chave ainda
    // não chegou, restaura como sempre e guarda o que restaurou: o efeito abaixo corrige quando
    // ela ligar, desde que a franqueada não tenha mexido na data (P3).
    const salvoEm = draft._ts ? format(new Date(draft._ts), "yyyy-MM-dd") : null;
    aplicarDataDoRascunho(draft.saleDate, salvoEm);
    if (draft.observacoes) setObservacoes(draft.observacoes);
    if (draft.aindaVouReceber != null) setAindaVouReceber(!!draft.aindaVouReceber);
    if (draft.clientSaleId) clientSaleIdRef.current = draft.clientSaleId;

    toast.info("Rascunho recuperado", {
      action: {
        label: "Descartar",
        onClick: () => {
          clearDraft(franchiseId);
          clientSaleIdRef.current = null;
          setItems([{ inventory_item_id: "", product_name: "", quantity: 1, unit_price: 0, cost_price: 0 }]);
          setContactId(null);
          setContactSearch("");
          setContactPhone(undefined);
          setMissingPhone("");
          setNewContactName("");
          setIsNewContact(false);
          setClienteNovo(false);
          setPedirTelefone(false);
          setSemTelefoneOk(false);
          setPaymentMethod("pix");
          setCardFeePercent(0);
          setDividir(false);
          setValorPrimeira(0);
          setFeePassedToCustomer(franchiseChargesFee);
          setDeliveryMethod("retirada");
          setDeliveryFee(0);
          setCustomerAddress("");
          setCustomerNeighborhood("");
          setDiscountType("fixed");
          setDiscountInput(0);
          setDescontoMotivo("");
          setDescontoCodigo("");
          setUsarCredito(false);
          setObservacoes("");
          setAindaVouReceber(false);
          toast.success("Rascunho descartado");
        },
      },
      duration: 6000,
    });
  }, [isEditing, franchiseId, contacts]);

  // ---- "Virou venda": preenche itens (com preço e custo do estoque da unidade), observação e cliente ----
  const prefillAplicadoRef = useRef(false);
  useEffect(() => {
    if (isEditing || !prefill || prefillAplicadoRef.current) return;
    // Só aplica com o estoque carregado: com a lista ainda vazia nenhum item casava e a janela
    // ficava sem produtos (o efeito roda de novo quando o estoque chega).
    if (!inventoryItems || inventoryItems.length === 0) return;
    prefillAplicadoRef.current = true;
    const linhas = [];
    const faltando = [];
    for (const it of prefill.itens || []) {
      const inv =
        (it.inventory_item_id && inventoryItems.find((p) => p.id === it.inventory_item_id)) ||
        inventoryItems.find((p) => p.product_name === it.nome);
      if (!inv) { faltando.push(it.nome || "produto"); continue; }
      linhas.push({
        inventory_item_id: inv.id,
        product_name: inv.product_name,
        quantity: it.qtd,
        unit_price: inv.sale_price || 0,
        cost_price: inv.cost_price || 0,
      });
    }
    if (linhas.length > 0) setItems(linhas);
    if (prefill.observacoes) setObservacoes(prefill.observacoes);
    if (prefill.dataVenda) setSaleDate(prefill.dataVenda); // encomenda já entregue: dia da entrega
    if (!prefill.contactId) {
      // Sem cliente cadastrado: telefone (acha ou cria o contato ao registrar) ou só o nome.
      if (prefill.telefone) {
        setContactSearch(prefill.telefone);
        if (prefill.nome) setNewContactName(prefill.nome);
      } else if (prefill.nome) {
        setContactSearch(prefill.nome);
      }
    }
    if (faltando.length > 0) {
      toast.warning(`Não achei no estoque: ${faltando.join(", ")}. Adicione à mão se for vender.`, { duration: 8000 });
    }
  }, [isEditing, prefill, inventoryItems]);

  // ---- Pre-select contact from URL params (e.g., MyContacts "+ Venda") ----
  // P1 (S8-P3, 28/09/2026): resolve DIRETO no banco (não espera nem depende da lista `contacts`
  // de fundo, que pode demorar ou trocar de referência com o polling) e aplica só 1 vez — nunca
  // reaplica se a franqueada já mexeu na seleção de contato nesse meio-tempo. Prova (harness):
  // abrir a venda pra A, escolher B enquanto os contatos ainda carregam (latência alta) -> fica B.
  useEffect(() => {
    if (isEditing) return;
    if (!initialContactId && !initialPhone) return;
    if (!franchiseId) return; // sem unidade definida nao resolve: o contato tem de ser DESTA unidade
    if (resolveuInicialRef.current) return;
    let cancelado = false;

    (async () => {
      let match = null;
      try {
        if (initialContactId) {
          const [c] = await Contact.filter({ id: initialContactId, franchise_id: franchiseId }, null, 1, {
            columns: "id, nome, telefone, endereco, bairro",
          });
          match = c || null;
        }
        if (!match && initialPhone) {
          const normalized = normalizePhone(initialPhone);
          const [c] = await Contact.search(normalized, {
            columns: "id, nome, telefone, endereco, bairro",
            searchColumns: ["telefone"],
            criteria: franchiseId ? { franchise_id: franchiseId } : undefined,
            limit: 1,
          }).catch(() => []);
          if (c && normalizePhone(c.telefone) === normalized) match = c;
        }
      } catch {
        match = null;
      }
      if (cancelado) return;
      // Resolveu (achou ou não) e a franqueada não mexeu enquanto isso: não tenta de novo.
      resolveuInicialRef.current = true;
      if (match && !usuarioMexeuContatoRef.current) {
        setContactId(match.id);
        setContactSearch(match.nome || formatPhone(match.telefone));
        setContactPhone(match.telefone || null);
        if (match.endereco) setCustomerAddress((atual) => atual.trim() || match.endereco);
        if (match.bairro) setCustomerNeighborhood((atual) => atual.trim() || match.bairro);
      }
    })();

    return () => { cancelado = true; };
  }, [isEditing, initialContactId, initialPhone, franchiseId]);

  // ---- Load payment_fees + charges_card_fee_to_customer from franchise config ----
  useEffect(() => {
    setPromocaoRegras([]); // trocou de unidade: kit da anterior não fica
    if (!franchiseId) return;
    FranchiseConfiguration.filter({ franchise_evolution_instance_id: franchiseId })
      .then((configs) => {
        const cfg = configs?.[0];
        const fees = cfg?.payment_fees;
        if (fees && typeof fees === "object") setPaymentFees(fees);
        setBandeirasCredito(taxasPorBandeira(cfg?.card_brand_fees));
        // A regra de frete ja esta cadastrada em 61 das 67 unidades — mas ate 07/09/2026
        // so o robo a lia. Na venda manual o campo nascia vazio e 622 entregas em 90
        // dias sairam com frete R$ 0 (que e receita perdida no DRE).
        setDeliveryFeeOptions(parseDeliveryFeeOptions(cfg?.delivery_fee_rules));
        setPromocaoRegras(Array.isArray(cfg?.promocao_regras) ? cfg.promocao_regras : []);
        const charges = cfg?.charges_card_fee_to_customer ?? false;
        setFranchiseChargesFee(charges);
        // Sale NOVA: default vem da config. Sale EDIT: useEffect de hydrate já cuidou disso.
        if (!isEditing) {
          setFeePassedToCustomer(charges);
        }
      })
      .catch(() => {}) // silent — fallback to manual input
      .finally(() => setConfigCarregada(true));
  }, [franchiseId, isEditing]);

  // Auto-set fee when payment method changes (if config has fees)
  useEffect(() => {
    setBandeira(null);
    if (!paymentFees) return;
    const fee = paymentFees[paymentMethod];
    if (fee != null) setCardFeePercent(parseFloat(fee) || 0);
  }, [paymentMethod, paymentFees]);
  useEffect(() => {
    setBandeira2(null);
    if (!paymentFees || !dividir) return;
    const fee = paymentFees[metodo2];
    setCardFeePercent2(fee != null ? parseFloat(fee) || 0 : 0); // forma sem taxa na tabela não herda a da anterior
  }, [metodo2, dividir, paymentFees]);

  // ---- Draft: auto-save with 1s debounce (new sale only) ----
  const draftData = useMemo(
    () => ({ items, contactId, contactSearch, paymentMethod, cardFeePercent, feePassedToCustomer, dividir, metodo2, valorPrimeira, cardFeePercent2, deliveryMethod, deliveryFee, customerAddress, customerNeighborhood, discountType, discountInput, descontoMotivo, descontoCodigo, usarCredito, saleDate, observacoes, aindaVouReceber, newContactName, missingPhone, clienteNovo }),
    [items, contactId, contactSearch, paymentMethod, cardFeePercent, feePassedToCustomer, dividir, metodo2, valorPrimeira, cardFeePercent2, deliveryMethod, deliveryFee, customerAddress, customerNeighborhood, discountType, discountInput, descontoMotivo, descontoCodigo, usarCredito, saleDate, observacoes, aindaVouReceber, newContactName, missingPhone, clienteNovo]
  );

  useEffect(() => {
    if (isEditing || !franchiseId || prefill) return; // prefill: sem autosave (não sobrescreve o rascunho dela)

    // Skip saving if form is completely empty (default state)
    const hasContent =
      items.some((it) => it.inventory_item_id) ||
      contactId ||
      (contactSearch && contactSearch.trim().length > 0);
    if (!hasContent) return;

    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      salvaRascunho({ ...draftData, clientSaleId: clientSaleIdRef.current });
    }, 1000);

    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [draftData, isEditing, franchiseId]);

  // "Ainda vou receber" vai para o rascunho NA HORA (sem esperar o debounce de 1 s): fechar
  // logo depois de marcar e recuperar o rascunho não pode voltar como "recebida" (P3 S6).
  const handleAindaVouReceber = (val) => {
    setAindaVouReceber(val);
    if (isEditing || !franchiseId) return;
    const hasContent =
      items.some((it) => it.inventory_item_id) ||
      contactId ||
      (contactSearch && contactSearch.trim().length > 0);
    if (!hasContent) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    salvaRascunho({ ...draftData, aindaVouReceber: val, clientSaleId: clientSaleIdRef.current });
  };

  // ---- S12.4: edição com mudança sem salvar (o TabLancar pergunta antes de fechar) ----
  const assinaturaAtual = useMemo(
    () =>
      isEditing
        ? assinaturaEdicao({ items, contactId, paymentMethod, cardFeePercent, feePassedToCustomer, dividir, metodo2, valorPrimeira, cardFeePercent2, deliveryMethod, deliveryFee, customerAddress, customerNeighborhood, discountType, discountInput, descontoMotivo, descontoCodigo, usarCredito, saleDate, observacoes })
        : null,
    [isEditing, items, contactId, paymentMethod, cardFeePercent, feePassedToCustomer, dividir, metodo2, valorPrimeira, cardFeePercent2, deliveryMethod, deliveryFee, customerAddress, customerNeighborhood, discountType, discountInput, descontoMotivo, descontoCodigo, usarCredito, saleDate, observacoes]
  );
  // A base só é tirada um render DEPOIS de venda, itens e configuração chegarem: a taxa (%)
  // é recalculada pela tabela da unidade no mesmo lote em que a configuração chega, e a
  // foto tirada antes disso acusaria "mudou" sem a franqueada ter tocado em nada.
  const [baseProntaParaFoto, setBaseProntaParaFoto] = useState(false);
  useEffect(() => {
    if (isEditing && !loadingItems && configCarregada) setBaseProntaParaFoto(true);
  }, [isEditing, loadingItems, configCarregada]);
  const baselineEdicaoRef = useRef(null);
  useEffect(() => {
    if (!isEditing || !baseProntaParaFoto || loadingItems) return;
    if (baselineEdicaoRef.current === null) {
      baselineEdicaoRef.current = assinaturaAtual;
      return;
    }
    onDirtyChange?.(assinaturaAtual !== baselineEdicaoRef.current);
  }, [isEditing, baseProntaParaFoto, loadingItems, assinaturaAtual, onDirtyChange]);

  // A conta da venda vive em lib/saleCalc.js (testada: node src/lib/saleCalc.test.mjs).
  // Ela estava aqui dentro, em quatro useMemo sem teste nenhum, e a regra de "quais metodos
  // tem taxa" estava copiada em QUATRO pontos deste arquivo — o calculo, dois campos do
  // payload e a linha do resumo. `cobraTaxa` agora e a mesma decisao nos quatro.
  // Saldo do cliente escolhido (só com a chave ligada; sem ela a edição ainda mantém o crédito que a venda já usava).
  useEffect(() => {
    setSaldoCredito(0);
    if (!creditoLigado || !contactId) return;
    let cancelado = false;
    ClienteCreditoSaldo.filter({ contact_id: contactId }, null, 1, { columns: "contact_id, saldo" })
      .then(([linha]) => { if (!cancelado) setSaldoCredito(Number(linha?.saldo) || 0); })
      .catch(() => {});
    return () => { cancelado = true; };
  }, [creditoLigado, contactId]);
  const creditoDisponivel = creditoDisponivelNaVenda({
    saldo: saldoCredito,
    creditoDaVenda: Number(sale?.credito_usado) || 0,
    mesmoCliente: !!contactId && contactId === sale?.contact_id,
  });

  const {
    subtotal, effectiveDeliveryFee, discountAmount, descontoManual, creditoUsado, cardFeeAmount, netValue, cobraTaxa,
    dividido, parte1, parte2, divisaoErro, cardFee1, cardFee2, cobraTaxa2,
  } =
    useMemo(
      () =>
        calcSale({
          items,
          discountInput,
          discountType,
          deliveryMethod,
          deliveryFee,
          paymentMethod,
          cardFeePercent,
          hasPaymentFeesConfig: Boolean(paymentFees),
          feePassedToCustomer,
          creditoDisponivel: usarCredito ? creditoDisponivel : 0,
          divisao: dividir ? { metodo: metodo2, valorPrimeira, cardFeePercent: cardFeePercent2 } : null,
        }),
      [
        items, discountInput, discountType, deliveryMethod, deliveryFee,
        paymentMethod, cardFeePercent, paymentFees, feePassedToCustomer, usarCredito, creditoDisponivel,
        dividir, metodo2, valorPrimeira, cardFeePercent2,
      ]
    );

  // Item handlers
  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { inventory_item_id: "", product_name: "", quantity: 1, unit_price: 0, cost_price: 0 },
    ]);
  };

  // Kit da promoção: os produtos entram como linhas normais (a bolsa baixa o estoque pelo trigger de sale_items)
  // e a diferença até o preço do kit SOMA no Desconto em R$, com motivo "Promoção" (desconto_origem = promocao).
  const kitsAtivos = useMemo(() => kitsDaVenda(promocaoRegras, format(new Date(), "yyyy-MM-dd")), [promocaoRegras]);
  // O desconto do kit SOMA no Desconto em R$; não mistura com desconto em % nem com outro motivo (cupom etc.)
  const abrirKit = () => {
    if (descontoManual > 0 && discountType === "percent") {
      toast.error("Esta venda tem desconto em %. Para pôr o kit, deixe o desconto em R$ (ou zere).");
      return;
    }
    if (descontoManual > 0 && descontoMotivo && descontoMotivo !== "promocao") {
      const rotulo = MOTIVOS_DESCONTO.find((m) => m.id === descontoMotivo)?.rotulo || descontoMotivo;
      toast.error(`Esta venda já tem desconto de ${rotulo.toLowerCase()}. Zere esse desconto antes de pôr o kit.`);
      return;
    }
    setKitAberto(true);
  };
  const aplicarKit = ({ nome, novosItens, desconto, linhaObs }) => {
    if (novosItens) setItems(novosItens);
    if (desconto > 0) {
      const atual = discountType === "fixed" ? Number(discountInput) || 0 : 0;
      setDiscountType("fixed");
      setDiscountInput(Math.round((atual + desconto) * 100) / 100);
      setDescontoMotivo("promocao");
    }
    setObservacoes((o) => observacaoComKit(o, linhaObs));
    setKitAberto(false);
    toast.success(desconto > 0 ? `${nome} na venda, com ${formatCurrency(desconto)} de desconto` : `${nome} na venda`);
    try { registrarEvento(novosItens ? "venda_kit" : "venda_kit_so_desconto"); } catch { /* telemetria */ }
  };

  // Código de barras: o mapa EAN -> nome é da rede (produto_codigo_barras, só produtos da fábrica).
  const [nomePorCodigo, setNomePorCodigo] = useState(null);
  const carregandoCodigosRef = useRef(null);
  const carregarCodigos = async () => {
    if (nomePorCodigo) return nomePorCodigo;
    if (!carregandoCodigosRef.current) {
      carregandoCodigosRef.current = ProdutoCodigoBarras.list("ean", 500, { columns: "ean, product_name" })
        .then((linhas) => {
          const mapa = Object.fromEntries((linhas || []).map((l) => [l.ean, l.product_name]));
          setNomePorCodigo(mapa);
          return mapa;
        })
        .catch((err) => { carregandoCodigosRef.current = null; throw err; });
    }
    return carregandoCodigosRef.current;
  };
  const handleCodigoBarras = async (codigo) => {
    let mapa;
    try {
      mapa = await carregarCodigos();
    } catch {
      toast.error("Não deu para ler o código agora. Busque o produto pelo nome.");
      return;
    }
    const r = acharPorCodigo(codigo, mapa, inventoryItems);
    if (r.produto) {
      setItems((prev) => somarBipado(prev, r.produto));
      toast.success(`+1 ${r.produto.product_name}`);
      try { registrarEvento("venda_bipada"); } catch { /* telemetria */ }
    } else if (r.erro === "fora_da_unidade") {
      toast.error(`${r.nome} não está no seu estoque. Mostre o produto em Estoque e tente de novo.`);
      try { registrarEvento("venda_bipada_fora"); } catch { /* telemetria */ }
    } else {
      toast.error(`Código ${codigo} não cadastrado. Busque o produto pelo nome.`);
      try { registrarEvento("venda_bipada_sem_codigo", { detalhe: codigo }); } catch { /* telemetria */ }
    }
  };

  // Enter na quantidade ou no preço: no computador abre a próxima linha de produto; no celular só fecha o teclado.
  const qtdAntesRef = useRef(1);
  const proximoProduto = (e, index) => {
    e.preventDefault();
    if (!temMouse()) { e.currentTarget.blur(); return; }
    if (index === items.length - 1) { if (!items[index].inventory_item_id) return; handleAddItem(); }
    setTimeout(() => document.querySelectorAll("[data-sale-item]")[index + 1]?.querySelector("[data-busca-produto]")?.focus(), 30);
  };

  const handleRemoveItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index, field, value) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const updated = { ...item, [field]: value };

        if (field === "inventory_item_id") {
          const inv = inventoryItems.find((p) => p.id === value);
          if (inv) {
            updated.product_name = inv.product_name;
            updated.unit_price = inv.sale_price || 0;
            updated.cost_price = inv.cost_price || 0;
          }
        }
        return updated;
      })
    );
  };

  // Contact select
  const handleContactSelect = (contact) => {
    usuarioMexeuContatoRef.current = true;
    // Venda do robô e contato da lista sem telefone: fica o WhatsApp do pedido e entra só o nome (lib/clienteDaVenda.js).
    if (isEditing && aproveitaSoONome({ sale, contato: contact })) {
      setContactId(null);
      setContactSearch(contact.nome);
      setIsNewContact(false);
      return;
    }
    if (contact.id !== contactId) setUsarCredito(false);
    setContactId(contact.id);
    setContactSearch(contact.nome || formatPhone(contact.telefone));
    setContactPhone(contact.telefone || null);
    setMissingPhone("");
    setPedirTelefone(false);
    setSemTelefoneOk(false);
    setIsNewContact(false);
    setClienteNovo(false);
    setNewContactName("");
    if (temMouse()) setTimeout(() => document.querySelector("[data-sale-item] [data-busca-produto]")?.focus(), 0);
    // Pre-enche o endereco pelo contato, mas NUNCA por cima do que ja foi digitado:
    // trocar de cliente com o endereco em branco puxa o dele; com endereco escrito, respeita.
    if (contact.endereco) setCustomerAddress((atual) => atual.trim() || contact.endereco);
    if (contact.bairro) setCustomerNeighborhood((atual) => atual.trim() || contact.bairro);
  };

  // Detect new contact when typing a phone number with no match
  const handleContactSearchChange = (val) => {
    usuarioMexeuContatoRef.current = true;
    setContactSearch(val);
    if (contactId) {
      setUsarCredito(false);
      setContactId(null); // user is typing again, clear selection
      setContactPhone(undefined);
      setMissingPhone("");
      setPedirTelefone(false);
      setSemTelefoneOk(false);
    }
    // isNewContact detection now simplified — "Novo contato" button is always in dropdown
    setIsNewContact(false);
    if (clienteNovo && val.trim().length < 2) setClienteNovo(false);
  };

  // Cliente novo: só falta o nome ou o telefone; o cadastro nasce no "Registrar venda" (antes eram dois campos
  // de novo e o botão "Criar e selecionar"; 34% das vendas à mão são de cliente cadastrado no mesmo dia).
  const handleOpenInlineCreate = () => {
    if (!isEditing) {
      usuarioMexeuContatoRef.current = true;
      const ehTelefone = contactSearch.replace(/\D/g, "").length >= 8;
      setIsNewContact(ehTelefone);
      setClienteNovo(!ehTelefone);
      return;
    }
    setShowInlineCreate(true);
    // Pre-fill phone if user typed digits
    const digits = contactSearch.replace(/\D/g, "");
    if (digits.length >= 8) {
      setInlineContactPhone(contactSearch);
      setInlineContactName("");
    } else {
      setInlineContactName(contactSearch);
      setInlineContactPhone("");
    }
  };

  // O nome que ela escreveu, no campo do nome ou na busca (na busca, número não é nome).
  const nomeDigitado = () =>
    newContactName.trim() || (contactSearch.replace(/\D/g, "").length >= 8 ? "" : contactSearch.trim()) || null;
  // O telefone já é de um contato sem nome (quase sempre o que veio do robô): o nome digitado completa o cadastro dele.
  const porNomeSeFaltar = async (contato) => {
    const nome = nomeDigitado();
    if (!nome || contato.nome) return;
    try {
      await Contact.update(contato.id, { nome });
    } catch (err) {
      console.warn("Erro ao pôr o nome no contato:", err); // a venda segue no contato certo
    }
  };

  // Editando: o nome digitado corrige o cliente da venda em vez de criar outro sem telefone (lib/clienteDaVenda.js).
  const soTrocaNome = isEditing && soTrocaNomeDoCliente({ sale, contactId, texto: contactSearch });

  // Create contact inline and select it
  const handleInlineContactCreate = async () => {
    usuarioMexeuContatoRef.current = true;
    if (!inlineContactName.trim() && !inlineContactPhone.trim()) {
      toast.error("Preencha pelo menos nome ou telefone.");
      return;
    }
    setIsCreatingContact(true);
    try {
      const phone = inlineContactPhone.trim()
        ? normalizePhone(inlineContactPhone.trim())
        : null;
      const newContact = await Contact.create({
        franchise_id: franchiseId,
        telefone: phone,
        nome: inlineContactName.trim() || null,
        status: "cliente",
        source: "manual",
      });
      setContactId(newContact.id);
      setContactSearch(inlineContactName.trim() || formatPhone(phone));
      setContactPhone(phone);
      setMissingPhone("");
      setPedirTelefone(false);
      setSemTelefoneOk(false);
      setIsNewContact(false);
      setNewContactName("");
      setShowInlineCreate(false);
      setInlineContactName("");
      setInlineContactPhone("");
      toast.success("Contato criado!");
    } catch (err) {
      console.error("Erro ao criar contato:", err);
      if (err?.code === "23505" || err?.message?.includes("unique") || err?.message?.includes("duplicate")) {
        toast.error("Esse telefone já está cadastrado nesta franquia.");
      } else if (err?.code === "42501" || err?.message?.includes("policy")) {
        toast.error("Sem permissão para criar contato. Verifique sua franquia.");
      } else {
        toast.error(safeErrorMessage(err, "Não foi possível criar o contato"));
      }
    } finally {
      setIsCreatingContact(false);
    }
  };

  // Resolve or create contact
  const resolveContactId = async () => {
    if (contactId) return contactId;
    if (soTrocaNome) {
      // Não gravou o nome? A venda segue com o mesmo cliente: o que não pode se perder é o WhatsApp dele.
      try {
        await Contact.update(sale.contact_id, { nome: contactSearch.trim() });
      } catch (err) {
        console.warn("Erro ao trocar o nome do contato:", err);
      }
      return sale.contact_id;
    }
    // If user typed something but didn't pick, try to match or skip
    if (!contactSearch || contactSearch.trim().length < 2) return null;

    // Server-side lookup by phone (canônico: só dígitos, sem DDI 55 — casa com o armazenado)
    const digits = contactSearch.replace(/\D/g, "");
    const normalized = normalizePhone(contactSearch);
    if (digits.length >= 8 && normalized) {
      try {
        const matches = await Contact.search(normalized, {
          columns: "id, telefone, nome",
          searchColumns: ["telefone"],
          criteria: franchiseId ? { franchise_id: franchiseId } : undefined,
          limit: 1,
        });
        if (matches.length > 0) {
          await porNomeSeFaltar(matches[0]);
          return matches[0].id;
        }
      } catch { /* proceed to create */ }
    }

    // Create new contact from phone + name
    try {
      const isPhone = digits.length >= 8;
      const newContact = await Contact.create({
        franchise_id: franchiseId,
        telefone: isPhone ? normalized : null,
        nome: newContactName.trim() || (isPhone ? null : contactSearch) || null,
        status: "cliente",
        source: "manual",
        // O endereço já digitado nasce junto com o contato: a próxima venda dele
        // preenche sozinha e o cupom sai completo sem ninguém digitar de novo.
        endereco: customerAddress.trim() || null,
        bairro: customerNeighborhood.trim() || null,
      });
      return newContact.id;
    } catch (err) {
      console.warn("Erro ao criar contato:", err);
      return null;
    }
  };

  // Submit with retry
  // Trava de envio (P3 S12, vale SEM a chave: é dinheiro). Dois cliques em "Registrar" no
  // mesmo quadro passavam antes de o botão desligar; se a 1ª execução terminasse e zerasse o
  // clientSaleIdRef, a 2ª gravava OUTRA venda. A ref fecha antes do 1º await e abre no fim,
  // no erro e quando para num aviso (que chama o envio de novo pelo botão do aviso).
  const enviandoRef = useRef(false);
  const handleSubmit = async (e, opcoes) => {
    e?.preventDefault?.();
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    onEnviandoChange?.(true); // o pai não deixa fechar enquanto envia (P3, 2ª passada)
    try {
      await enviarVenda(opcoes);
    } finally {
      enviandoRef.current = false;
      onEnviandoChange?.(false);
    }
  };

  const enviarVenda = async ({ ignorarValorZero = false, semTelefone = false, ignorarRepetida = false } = {}) => {

    if (items.length === 0 || items.every((it) => !it.inventory_item_id)) {
      toast.error("Adicione pelo menos um produto.");
      return;
    }

    // Dividido em 2 formas com valor que não fecha: não grava (a seção abre no celular para ela ver o campo).
    if (dividido && divisaoErro) {
      setExpandedSections((prev) => ({ ...prev, payment: true }));
      toast.error(`Pagamento dividido: ${divisaoErro.charAt(0).toLowerCase()}${divisaoErro.slice(1)}`);
      return;
    }

    // Preco zerado nao e erro de sistema, e erro de digitacao — e passava calado.
    if (!ignorarValorZero) {
      const preenchidos = items.filter((it) => it.inventory_item_id);
      const semPreco = preenchidos.filter((it) => !(Number(it.unit_price) > 0));
      if (subtotal <= 0) {
        setAvisoValorZero({
          titulo: "Esta venda está zerada",
          texto: "O total ficou em R$ 0,00. Confira os preços antes de registrar.",
        });
        return;
      }
      if (semPreco.length > 0) {
        const nomes = semPreco.map((it) => it.product_name).filter(Boolean).join(", ");
        setAvisoValorZero({
          titulo: semPreco.length === 1 ? "Um produto está sem preço" : `${semPreco.length} produtos estão sem preço`,
          texto: nomes
            ? `${nomes} está com valor R$ 0,00 e não entra no faturamento.`
            : "Há produto com valor R$ 0,00 — ele não entra no faturamento.",
        });
        return;
      }
    }

    // S12.3 (chave ligada): o robô já lançou esta venda? SÓ AVISA. Roda ANTES de qualquer
    // gravação (contato/telefone): "É a mesma, não lançar" não pode deixar o cadastro mexido
    // (P3). Só leitura: vendas do robô da unidade na janela de ±1 dia, filtradas NO SERVIDOR
    // pelo contato e pelo telefone (duas consultas, sem teto que corte o cliente), comparadas
    // por valor em lib/vendaRepetida.js. Falha ou demora = segue sem aviso.
    if (!isEditing && !ignorarRepetida) {
      // Telefone no formato canônico do banco (só dígitos, sem DDI 55): "5511987654321"
      // digitado casa com a venda do robô gravada como "11987654321" (P3, 2ª passada).
      const telefoneCandidato = normalizePhone(
        (contactId && isValidPhone(contactPhone) ? contactPhone : null) ||
          (isValidPhone(missingPhone) ? missingPhone : null) ||
          (!contactId && isValidPhone(contactSearch) ? contactSearch : null) ||
          ""
      );
      const contatoCandidato = contactId || null;
      if (contatoCandidato || telefoneCandidato) {
        setIsSubmitting(true);
        let repetida = null;
        try {
          const { de, ate } = janelaDeBusca(saleDate);
          const opcoes = {
            columns: "id, sale_number, source, contact_id, contact_phone, customer_name, sale_date, value, discount_amount, delivery_fee",
            gte: { sale_date: de },
            lte: { sale_date: ate },
          };
          const base = { franchise_id: franchiseId, source: "bot" };
          const consultas = [];
          if (contatoCandidato) consultas.push(Sale.filter({ ...base, contact_id: contatoCandidato }, "-created_at", 20, opcoes));
          if (telefoneCandidato) consultas.push(Sale.filter({ ...base, contact_phone: telefoneCandidato }, "-created_at", 20, opcoes));
          const resultados = await Promise.race([
            Promise.all(consultas),
            new Promise((_, reject) => setTimeout(() => reject(new Error("tempo")), 5000)),
          ]);
          repetida = acharVendaDoRobo(
            { contactId: contatoCandidato, telefone: telefoneCandidato, saleDate, value: subtotal, net: netValue },
            resultados.flat()
          );
        } catch {
          repetida = null;
        }
        setIsSubmitting(false);
        if (repetida) {
          setAvisoRepetida(repetida);
          return;
        }
      }
    }

    // Telefone na venda NOVA (editar venda antiga continua livre). Nao e trava: sem
    // telefone o painel PEDE o numero e so segue com "Cliente nao quis informar" — trava
    // dura levaria a numero falso (11999999999) ou a venda nao lancada (decisao Nelson 28/09).
    // Quando o numero digitado ja e de outro contato da franquia (quase sempre o que veio do
    // WhatsApp/anuncio), a venda vai para ele: e esse contato que liga a compra ao clique.
    let contatoDoTelefone = null;
    if (!isEditing) {
      let tel = null;
      if (contactId) {
        tel = contactPhone;
        if (tel === undefined) {
          try {
            const [c] = await Contact.filter({ id: contactId }, null, 1, { columns: "id, telefone" });
            tel = c?.telefone || null;
          } catch {
            tel = null;
          }
          setContactPhone(tel);
        }
      } else if (isValidPhone(contactSearch)) {
        tel = contactSearch;
      }

      if (!isValidPhone(tel)) {
        if (isValidPhone(missingPhone)) {
          const normalized = normalizePhone(missingPhone);
          const acharPorTelefone = async () => {
            const [outro] = await Contact.search(normalized, {
              columns: "id, telefone, nome",
              searchColumns: ["telefone"],
              criteria: franchiseId ? { franchise_id: franchiseId } : undefined,
              limit: 1,
            }).catch(() => []);
            if (outro) await porNomeSeFaltar(outro);
            return outro?.id || null;
          };
          try {
            if (contactId) {
              await Contact.update(contactId, { telefone: normalized });
              setContactPhone(normalized);
            } else {
              contatoDoTelefone = await acharPorTelefone();
              if (!contatoDoTelefone) {
                const novo = await Contact.create({
                  franchise_id: franchiseId,
                  telefone: normalized,
                  nome: nomeDigitado(),
                  status: "cliente",
                  source: "manual",
                  endereco: customerAddress.trim() || null,
                  bairro: customerNeighborhood.trim() || null,
                });
                contatoDoTelefone = novo.id;
              }
            }
          } catch (err) {
            contatoDoTelefone = await acharPorTelefone();
            if (!contatoDoTelefone) {
              toast.error(safeErrorMessage(err, "Não foi possível salvar o telefone do cliente."));
              return;
            }
          }
        } else if (!(semTelefone || semTelefoneOk)) {
          setPedirTelefone(true);
          toast.warning("Sem o telefone, o anúncio não aprende com essa venda. Digite o número do cliente.");
          return;
        }
      }
    }

    setIsSubmitting(true);

    // Resolve contact before retry loop (avoid creating duplicates)
    let resolvedContactId;
    try {
      resolvedContactId = contatoDoTelefone || (await resolveContactId());
    } catch (err) {
      console.error("Erro ao resolver contato:", err);
      toast.error("Erro ao processar contato. Tente novamente.");
      setIsSubmitting(false);
      return;
    }

    if (!isEditing && !clientSaleIdRef.current) clientSaleIdRef.current = novoIdVenda();
    // O id da venda vai para o rascunho ANTES da RPC (P3, 2ª passada): se a tela morrer no meio
    // (aba fechada, celular sem bateria), reabrir reaproveita o id e a RPC não grava de novo.
    if (!isEditing) {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      salvaRascunho({ ...draftData, clientSaleId: clientSaleIdRef.current });
    }

    // S6.2: decidido uma vez por envio; vai no p_sale_data e a RPC grava junto com a venda
    // (só no INSERT: a nova tentativa que cai no client_id já gravado não mexe no recebimento).
    const vaiNascerRecebida = nasceRecebida({ isEditing, aindaVouReceber });

    const submitSale = async () => {
      const saleData = {
        ...(vaiNascerRecebida ? { payment_confirmed: true } : {}),
        ...(isEditing ? {} : { client_id: clientSaleIdRef.current }),
        franchise_id: franchiseId,
        value: subtotal,
        contact_id: resolvedContactId || null,
        source: isEditing ? (sale.source || "manual") : "manual",
        payment_method: paymentMethod,
        // Uma forma só: igual a antes. Dividido: % da 1ª parte só se ela pagou taxa; o valor é a soma das duas.
        card_fee_percent: dividido ? (cobraTaxa && cardFee1 > 0 ? cardFeePercent : null) : cobraTaxa ? cardFeePercent : null,
        card_fee_amount: dividido ? (cardFeeAmount > 0 ? cardFeeAmount : null) : cobraTaxa ? cardFeeAmount : null,
        // Pagamento dividido (09/12/2026): a chave vai SEMPRE (null = uma forma só); sem ela a RPC mantém o gravado.
        payment_method_2: dividido ? metodo2 : null,
        payment_value_2: dividido ? parte2 : null,
        card_fee_percent_2: dividido && cobraTaxa2 && cardFee2 > 0 ? cardFeePercent2 : null,
        fee_passed_to_customer: cardFeeAmount > 0 ? feePassedToCustomer : null,
        delivery_method: deliveryMethod,
        delivery_fee: deliveryMethod === "delivery" ? deliveryFee : 0,
        // Só mandamos as chaves em entrega. A RPC preserva o que já está gravado quando a
        // chave NÃO vem, então marcar uma venda como retirada não apaga o endereço antigo.
        ...(deliveryMethod === "delivery"
          ? {
              customer_address: customerAddress.trim() || null,
              customer_neighborhood: customerNeighborhood.trim() || null,
            }
          : {}),
        discount_amount: discountAmount || 0,
        discount_type: discountInput > 0 ? discountType : null,
        discount_input: discountInput > 0 ? discountInput : null,
        // Crédito do cliente fica DENTRO do discount_amount; credito_usado diz quanto (o banco trava acima do saldo).
        credito_usado: creditoUsado || 0,
        desconto_origem: origemDoDesconto({ descontoManual, creditoUsado, motivoManual: descontoMotivo }),
        desconto_codigo: descontoManual > 0 && descontoMotivo === "cupom" ? limparCodigo(descontoCodigo) || null : null,
        net_value: netValue,
        sale_date: saleDate,
        observacoes: observacoes || null,
      };

      const itemsData = items
        .filter((it) => it.inventory_item_id)
        .map((it) => ({
          inventory_item_id: it.inventory_item_id,
          product_name: it.product_name,
          quantity: Number(it.quantity) || 1,
          unit_price: it.unit_price,
          cost_price: it.cost_price,
        }));

      // Atomic RPC: sale + items in single transaction (safe to retry)
      // 60s timeout matches previous Sale.create timeout (triggers affect 28 inventory items)
      const rpcPromise = supabase.rpc('save_sale_with_items', {
        p_sale_id: isEditing ? sale.id : null,
        p_sale_data: saleData,
        p_items: itemsData,
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Tempo limite excedido')), 60000)
      );
      const { data: saleId, error } = await Promise.race([rpcPromise, timeoutPromise]);
      if (error) throw error;

      // Audit log (non-critical — no retry needed)
      try {
        await AuditLog.create({
          user_id: currentUser?.id || null,
          user_name: currentUser?.full_name || currentUser?.email || "Desconhecido",
          franchise_id: franchiseId,
          action: isEditing ? "update" : "create",
          entity_type: "sale",
          entity_id: saleId,
          details: {
            value: subtotal,
            net_value: netValue,
            payment_method: paymentMethod,
            ...(dividido ? { payment_method_2: metodo2, payment_value_2: parte2 } : {}),
            items_count: itemsData.length,
          },
        });
      } catch (auditErr) {
        console.warn("Audit log failed:", auditErr);
      }

      return saleId;
    };

    try {
      // O RPC save_sale_with_items DEVOLVE o id — ele so estava sendo jogado fora aqui.
      // Sem ele, imprimir o cupom logo apos salvar obrigava a cacar a venda na lista,
      // enquanto o tutorial "Registrando uma Venda" promete que o comprovante aparece
      // na tela. Auditoria 07/09/2026.
      const savedSaleId = await withRetry(submitSale);

      // O contato guarda o ULTIMO endereco conhecido: sem isso a franqueada digitaria o
      // mesmo endereco a cada pedido do mesmo cliente e o campo continuaria vazio na maioria
      // das vendas. Nao bloqueia a venda — se falhar, a venda ja esta salva com o endereco.
      if (resolvedContactId && deliveryMethod === "delivery" && customerAddress.trim()) {
        const conhecido = contacts.find((c) => c.id === resolvedContactId);
        const mudouRua = (conhecido?.endereco || "") !== customerAddress.trim();
        const mudouBairro = (conhecido?.bairro || "") !== customerNeighborhood.trim();
        if (mudouRua || mudouBairro) {
          try {
            await Contact.update(resolvedContactId, {
              endereco: customerAddress.trim(),
              bairro: customerNeighborhood.trim() || null,
            });
          } catch (err) {
            console.warn("Nao foi possivel guardar o endereco no contato:", err);
          }
        }
      }

      // Evento do anúncio da venda que nasceu recebida (o workflow pula se capi_sent=true).
      if (savedSaleId && vaiNascerRecebida) fireCapiOnConfirm(savedSaleId);

      // Success — clear draft and notify (prefill nunca tocou no rascunho: o dela fica)
      if (!prefill) clearDraft(franchiseId);
      clientSaleIdRef.current = null;
      // id POR VENDA: a lista (TabLancar) troca este aviso pelo mesmo com o botão Comprovante, sem mostrar 2×
      // (id fixo herdava o botão da venda anterior: o sonner mescla as propriedades — P3 7c)
      toast.success(isEditing ? "Venda atualizada!" : "Venda registrada!", { id: `venda-salva-${savedSaleId || "x"}` });

      // O cliente pode se perder no caminho: resolveContactId devolve null em silencio
      // quando a busca nao casa e a criacao falha (RLS, telefone duplicado). A venda
      // salvava com "Venda registrada!" e sem cliente nenhum — 183 das vendas manuais
      // dos ultimos 90 dias estao assim. Agora a franqueada fica sabendo.
      if (!resolvedContactId && contactSearch.trim().length >= 2) {
        toast.warning(`Venda salva, mas "${contactSearch.trim()}" não foi vinculado como cliente.`, {
          description: "Abra a venda e escolha o cliente na lista para registrar a recompra.",
          duration: 8000,
        });
      }

      onSave(savedSaleId);
    } catch (error) {
      console.error("Erro ao salvar venda após retentativas:", error);
      // Ensure draft is saved so user doesn't lose data
      if (!isEditing) {
        salvaRascunho({ ...draftData, clientSaleId: clientSaleIdRef.current });
      }
      // Erro de REGRA tem motivo e a pessoa precisa dele: "nao foi possivel salvar"
      // com botao "Tentar novamente" manda ela repetir o que nunca vai passar.
      if (ehErroDeRegra(error)) {
        toast.error(safeErrorMessage(error, "Não foi possível salvar esta venda."), {
          description: "Corrija e registre de novo — o que você preencheu continua aqui.",
          duration: 10000,
        });
      } else {
        toast.error("Não foi possível salvar. Seu rascunho foi mantido.", {
          action: {
            label: "Tentar novamente",
            onClick: () => handleSubmit({ preventDefault: () => {} }),
          },
          duration: 8000,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Available products not yet selected
  const availableProducts = (currentItemId) => {
    const usedIds = items
      .map((it) => it.inventory_item_id)
      .filter((id) => id && id !== currentItemId);
    return inventoryItems.filter((p) => !usedIds.includes(p.id));
  };

  // Mobile collapsible sections
  const [expandedSections, setExpandedSections] = useState({});
  const [verFormas, setVerFormas] = useState(false);
  const toggleSection = useCallback((key) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const MobileSection = useCallback(({ id, label, icon, summary, children }) => (
    <div className="px-3 md:space-y-2 md:px-0">
      <button
        type="button"
        onClick={() => toggleSection(id)}
        aria-expanded={!!expandedSections[id]}
        className="flex min-h-12 w-full items-center justify-between gap-3 text-left md:hidden"
      >
        <Label className="text-sm font-medium text-ink flex items-center gap-2.5 pointer-events-none">
          <MaterialIcon icon={icon} size={18} className="text-ink-3" />
          {label}
        </Label>
        <div className="flex min-w-0 items-center gap-1.5">
          {!expandedSections[id] && summary && (
            <span className="min-w-0 truncate text-sm text-ink-2">{summary}</span>
          )}
          <MaterialIcon icon={expandedSections[id] ? "expand_less" : "expand_more"} size={18} className="text-ink-3" />
        </div>
      </button>
      <Label className="hidden md:block text-sm font-medium text-ink">{label}</Label>
      <div className={`${expandedSections[id] ? "pb-3 md:pb-0" : "hidden md:block"}`}>
        {children}
      </div>
    </div>
  ), [expandedSections, toggleSection]);

  if (loadingItems) {
    return (
      <div className="flex items-center justify-center py-8">
        <MaterialIcon icon="progress_activity" size={24} className="animate-spin text-brand" />
        <span className="ml-2 text-sm text-ink-2">Carregando...</span>
      </div>
    );
  }

  // Mobile section summaries
  // Seção fechada no celular: o crédito disponível aparece no resumo, senão ninguém lembra dele (23/11/2026).
  const discountSummary = discountAmount > 0
    ? `−${formatCurrency(discountAmount)}`
    : creditoLigado && creditoDisponivel > 0 ? `Crédito ${formatCurrency(creditoDisponivel)}` : "Nenhum";
  const rotuloMetodo = (m) => PAYMENT_METHODS.find((p) => p.value === m)?.label || "—";
  // Pagamento dividido: base = o que o cliente paga sem a taxa (subtotal − desconto + frete).
  const basePagamento = Math.round((subtotal - discountAmount + effectiveDeliveryFee) * 100) / 100;
  const escolherMetodo = (valor) => {
    if (dividir && valor === metodo2) {
      // trocou as duas de lugar: cada forma continua com o valor que tinha
      setMetodo2(paymentMethod);
      if (dividido && !divisaoErro) setValorPrimeira(parte2);
    }
    setPaymentMethod(valor);
  };
  const abrirDivisao = () => {
    setMetodo2(paymentMethod === "pix" ? "credit" : "pix");
    setValorPrimeira(0);
    setDividir(true);
  };
  const desfazerDivisao = () => {
    setDividir(false);
    setValorPrimeira(0);
  };
  const textoTaxaResumo = dividido
    ? [
        cardFee1 > 0 && `${rotuloMetodo(paymentMethod)} ${String(cardFeePercent).replace(".", ",")}%`,
        cardFee2 > 0 && `${rotuloMetodo(metodo2)} ${String(cardFeePercent2).replace(".", ",")}%`,
      ].filter(Boolean).join(" + ")
    : null;
  const todasAsFormas = verFormas || dividir || !FORMAS_DE_SEMPRE.some((f) => f.value === paymentMethod);
  const temConta = descontoManual > 0 || creditoUsado > 0 || cardFeeAmount > 0
    || (deliveryMethod === "delivery" && effectiveDeliveryFee > 0) || dividido;

  return (
    <form onSubmit={handleSubmit} className="space-y-5 md:space-y-6"
      onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); handleSubmit(e); } }}>
      {/* Contact */}
      <div className="space-y-2">
        <Label htmlFor="contact" className="text-sm font-medium text-ink">
          Cliente
        </Label>
        <ContactAutocomplete
          id="contact"
          value={contactSearch}
          onChange={handleContactSearchChange}
          onSelect={handleContactSelect}
          onCreateNew={handleOpenInlineCreate}
          franchiseId={franchiseId}
          contatos={contacts}
          className="bg-white"
        />
        {!isEditing && !contactId && !contactSearch && !pedirTelefone && (
          <p className="text-sm text-ink-3">
            Quem já conversou no WhatsApp aparece na hora.
          </p>
        )}
        {soTrocaNome && !showInlineCreate && (
          <p className="text-sm text-ink-2" data-so-troca-nome>
            Muda só o nome. O WhatsApp{isValidPhone(sale.contact_phone || "") ? ` ${formatPhone(sale.contact_phone)}` : " do cliente"} continua na venda.{" "}
            <button type="button" className="underline underline-offset-2" onClick={handleOpenInlineCreate}>
              É outro cliente
            </button>
          </p>
        )}
        {!isEditing &&
          !semTelefoneOk &&
          (pedirTelefone || clienteNovo || (contactId && contactPhone !== undefined && !isValidPhone(contactPhone))) &&
          !(contactId ? isValidPhone(contactPhone) : isValidPhone(contactSearch)) && (
          <div className="flex items-start gap-2 p-3 bg-warn-soft rounded-xl border border-brand-gold/30">
            <MaterialIcon icon="call" size={18} className="text-brand-gold shrink-0 mt-0.5" />
            <div className="flex-1 space-y-2">
              <p className="text-sm text-warn-ink">
                {contactId ? "Este cliente está sem telefone. " : clienteNovo ? "Cliente novo: qual o WhatsApp dele? " : ""}
                {clienteNovo && !pedirTelefone ? "O cadastro é feito junto com a venda." : "Sem o telefone, o anúncio não aprende com essa venda. Digite o número do cliente:"}
              </p>
              <Input
                value={missingPhone}
                onChange={(e) => setMissingPhone(e.target.value)}
                placeholder="Telefone com DDD"
                aria-label="Telefone do cliente"
                inputMode="tel"
                autoFocus={clienteNovo}
                className="bg-white"
              />
              {pedirTelefone && <button
                type="button"
                className="min-h-10 text-sm text-ink-3 underline underline-offset-2"
                disabled={isSubmitting}
                onClick={() => {
                  setSemTelefoneOk(true);
                  handleSubmit({ preventDefault: () => {} }, { semTelefone: true });
                }}
              >
                Cliente não quis informar
              </button>}
            </div>
          </div>
        )}
        {isNewContact && !showInlineCreate && (
          <div className="flex items-center gap-2 p-3 bg-warn-soft rounded-xl border border-brand-gold/30">
            <MaterialIcon icon="person_add" size={18} className="text-brand-gold shrink-0" />
            <div className="flex-1">
              <p className="text-sm text-warn-ink mb-1">Cliente novo: qual o nome dele?</p>
              <Input
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                placeholder="Nome do cliente"
                aria-label="Nome do cliente"
                autoFocus
                className="bg-white"
              />
            </div>
          </div>
        )}
        {showInlineCreate && (
          <div className="p-4 bg-surface rounded-xl border border-brand/20 space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <MaterialIcon icon="person_add" size={18} className="text-brand" />
              <span className="text-sm font-medium text-ink">Novo contato</span>
            </div>
            <div className="space-y-2">
              <Input
                value={inlineContactName}
                onChange={(e) => setInlineContactName(e.target.value)}
                placeholder="Nome do cliente"
                className="bg-white"
                autoFocus
              />
              <Input
                value={inlineContactPhone}
                onChange={(e) => setInlineContactPhone(e.target.value)}
                placeholder="Telefone com DDD"
                inputMode="tel"
                className="bg-white"
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowInlineCreate(false);
                  setInlineContactName("");
                  setInlineContactPhone("");
                }}
                disabled={isCreatingContact}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleInlineContactCreate}
                disabled={isCreatingContact}
                className="bg-brand hover:bg-brand-dark text-white"
              >
                {isCreatingContact ? (
                  <>
                    <MaterialIcon icon="progress_activity" size={14} className="animate-spin mr-1" />
                    Criando...
                  </>
                ) : (
                  "Criar e selecionar"
                )}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Products */}
      <div className="space-y-3">
        <Label className="text-sm font-medium text-ink">Produtos</Label>

        {items.map((item, index) => {
          const selectedInv = item.inventory_item_id
            ? inventoryItems.find((p) => p.id === item.inventory_item_id)
            : null;
          const isZeroStock = selectedInv && (selectedInv.quantity || 0) <= 0;

          return (
          <div
            key={index}
            data-sale-item
            className="flex flex-col gap-2 p-3 bg-surface rounded-xl border border-ink-shadow/5"
          >
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-end gap-2 md:flex md:flex-row">
            {/* Product search */}
            <div className="flex-1 min-w-0 sm:min-w-[160px] col-span-3">
              <span className={`${ROTULO_ITEM} hidden md:block`} aria-hidden="true">Produto</span>
              <ProductSearch
                products={availableProducts(item.inventory_item_id)}
                selectedId={item.inventory_item_id}
                onSelect={(v) => handleItemChange(index, "inventory_item_id", v)}
                onCodigo={handleCodigoBarras}
                placeholder="Buscar produto"
              />
            </div>

            {/* Quantity */}
            <div className="w-full md:w-24">
              <Label htmlFor={`qtd-${index}`} className={`${ROTULO_ITEM} block`}>Qtd.</Label>
              <Input
                id={`qtd-${index}`}
                data-qty-input
                type="number"
                min={1}
                inputMode="numeric"
                value={item.quantity === "" ? "" : item.quantity}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    handleItemChange(index, "quantity", "");
                  } else {
                    const parsed = parseInt(raw);
                    if (!isNaN(parsed) && parsed >= 0) {
                      handleItemChange(index, "quantity", parsed);
                    }
                  }
                }}
                // Seleciona ao entrar: digitar 2 vira 2, e não 12. Enter vai ao próximo produto; se o leitor bipou com
                // o cursor aqui, o código vai para a venda e a quantidade volta ao que era.
                onFocus={(e) => { qtdAntesRef.current = item.quantity || 1; e.target.select(); }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.ctrlKey || e.metaKey) return;
                  if (ehCodigoBarras(e.currentTarget.value)) {
                    e.preventDefault();
                    const codigo = e.currentTarget.value;
                    handleItemChange(index, "quantity", qtdAntesRef.current);
                    handleCodigoBarras(codigo);
                    return;
                  }
                  proximoProduto(e, index);
                }}
                onBlur={(e) => {
                  if (e.target.value === "" || parseInt(e.target.value) < 1) {
                    handleItemChange(index, "quantity", 1);
                  }
                }}
                className="bg-white text-center"
                placeholder="Qtd"
              />
            </div>

            {/* Unit price */}
            <div className="w-full md:w-28">
              <Label htmlFor={`preco-${index}`} className={`${ROTULO_ITEM} block`}>Preço</Label>
              <Input
                id={`preco-${index}`}
                type="number"
                inputMode="decimal"
                min={0}
                step={0.01}
                value={item.unit_price || ""}
                onChange={(e) =>
                  handleItemChange(index, "unit_price", parseFloat(e.target.value) || 0)
                }
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) proximoProduto(e, index); }}
                className="bg-white text-right font-mono-numbers"
                placeholder="R$ 0,00"
              />
            </div>

            {/* Line total — calculado automaticamente, NÃO é input */}
            <div className="md:w-32">
              <span className={`${ROTULO_ITEM} block text-right`}>Subtotal</span>
              <div className="flex items-center justify-end h-11 md:h-10 toque:h-11">
              <span
                className="text-sm font-medium text-ink-2 font-mono-numbers md:text-right md:w-full px-2 py-1.5 bg-surface-2 rounded-md cursor-default select-none"
                title="Subtotal (quantidade × preço unitário)"
              >
                {formatCurrency((Number(item.quantity) || 0) * item.unit_price)}
              </span>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveItem(index)}
                  className="ml-1 w-11 h-11 flex items-center justify-center rounded-lg hover:bg-brand/10 text-ink-2 hover:text-brand transition-colors"
                  aria-label="Tirar produto"
                >
                  <MaterialIcon icon="close" size={18} />
                </button>
              )}
              </div>
            </div>
            </div>

            {isZeroStock && (
              <div className="flex items-center gap-1.5 px-2 py-1.5 bg-warn-soft rounded-lg border border-brand-gold/30">
                <MaterialIcon icon="warning" size={14} className="text-brand-gold shrink-0" />
                <span className="text-sm text-warn-ink">Sem estoque no app. Dá para vender; depois conte no Estoque.</span>
              </div>
            )}
          </div>
          );
        })}

        <div className="flex gap-2 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-2 md:[&>button]:px-3 md:[&>button]:flex-none">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddItem}
          className="gap-1.5 rounded-xl border-brand/30 bg-white text-sm font-semibold text-brand shadow-none hover:bg-brand/5 hover:text-brand"
        >
          <MaterialIcon icon="add" size={16} />
          Adicionar produto
        </Button>
        {kitsAtivos.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={abrirKit}
            className="gap-1.5 rounded-xl border-brand/30 bg-white text-sm font-semibold text-brand shadow-none hover:bg-brand/5 hover:text-brand"
            data-kit-botao
          >
            <MaterialIcon icon="shopping_basket" size={16} />
            Kit da promoção
          </Button>
        )}
        </div>
        <p className="hidden text-sm text-ink-3 md:block toque:!hidden">
          No teclado: Enter na quantidade abre o próximo produto, Ctrl + Enter registra a venda.
        </p>
        <KitNaVendaDialog
          open={kitAberto}
          onOpenChange={setKitAberto}
          kits={kitsAtivos}
          inventoryItems={inventoryItems}
          items={items}
          deEncomenda={!!prefill}
          onAplicar={aplicarKit}
        />
      </div>

      {/* Pagamento e entrega ficam à vista (25% das vendas à mão não são Pix e 46% são entrega: eram dois toques,
          abrir e escolher). O que se usa pouco vira uma lista de linhas de 48 px no celular e duas colunas no computador. */}
      {/* Payment method */}
      <div className="space-y-2" role="group" aria-label="Pagamento">
        <p className="text-sm font-medium text-ink">Pagamento</p>
        <div className="grid grid-cols-4 gap-2">
          {(todasAsFormas ? PAYMENT_METHODS : FORMAS_DE_SEMPRE).map((pm) => (
            <button
              key={pm.value}
              type="button"
              onClick={() => escolherMetodo(pm.value)}
              aria-pressed={paymentMethod === pm.value}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-0.5 py-1.5 text-center text-sm leading-tight transition-colors [overflow-wrap:anywhere] md:min-h-12 md:flex-row md:gap-1.5 md:px-2 ${
                paymentMethod === pm.value
                  ? "border-brand bg-brand/10 text-brand font-bold shadow-sm"
                  : "border-ink-shadow/10 bg-white text-ink-2 hover:bg-surface hover:border-ink-shadow/20"
              }`}
            >
              <MaterialIcon icon={pm.icon} size={18} aria-hidden="true" className="shrink-0" />
              {/* "Aproximação/NFC" vazava do botão a 390 px: quebra na barra */}
              {rotuloCurto(pm)}
            </button>
          ))}
        </div>

        {/* Pagamento dividido (09/12/2026): "metade no Pix, o resto no cartão". */}
        {!dividir ? (
          <button
            type="button"
            onClick={todasAsFormas ? abrirDivisao : () => setVerFormas(true)}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-dark underline-offset-2 hover:underline md:min-h-10"
          >
            {todasAsFormas ? "+ Pagou em 2 formas" : "Vale, link ou 2 formas"}
          </button>
        ) : (
          <div className="mt-2 p-3 rounded-xl border border-brand/20 bg-brand/5 flex flex-col gap-3" data-pagamento-dividido>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-ink">Pago em 2 formas</p>
              <button
                type="button"
                onClick={desfazerDivisao}
                className="min-h-[40px] text-sm font-semibold text-ink-2 hover:text-ink"
              >
                Voltar a 1 forma
              </button>
            </div>
            <div>
              <label className="block text-sm text-ink-2" htmlFor="venda-valor-primeira">
                Quanto foi no {rotuloMetodo(paymentMethod)}?
              </label>
              <div className="mt-1 flex items-center gap-2">
                <Input
                  id="venda-valor-primeira"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.01}
                  value={valorPrimeira || ""}
                  onChange={(e) => setValorPrimeira(Math.max(parseFloat(e.target.value) || 0, 0))}
                  className="flex-1 bg-white text-right font-mono-numbers"
                  placeholder="0,00"
                />
                <button
                  type="button"
                  onClick={() => setValorPrimeira(Math.round((basePagamento / 2) * 100) / 100)}
                  disabled={basePagamento <= 0}
                  className="h-10 shrink-0 rounded-xl border border-ink-shadow/10 bg-white px-3 text-sm font-semibold text-ink-2 hover:bg-surface disabled:opacity-50"
                >
                  Metade
                </button>
              </div>
              {divisaoErro && valorPrimeira > 0 && (
                <p className="mt-1 text-sm text-err">Tem que ser menos que o total ({formatCurrency(basePagamento)}).</p>
              )}
            </div>
            <div>
              <p className="text-sm text-ink-2">
                {parte2 > 0 ? <>O resto, <b className="font-mono-numbers text-ink">{formatCurrency(parte2)}</b>, foi em:</> : "O resto foi em:"}
              </p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.filter((pm) => pm.value !== paymentMethod).map((pm) => (
                  <button
                    key={pm.value}
                    type="button"
                    onClick={() => setMetodo2(pm.value)}
                    aria-pressed={metodo2 === pm.value}
                    className={`flex items-center justify-start gap-1.5 px-3 py-2 rounded-xl border-2 transition-colors text-sm text-left min-h-[44px] ${
                      metodo2 === pm.value
                        ? "border-brand bg-white text-brand font-bold shadow-sm"
                        : "border-ink-shadow/10 bg-white text-ink-2 hover:bg-surface hover:border-ink-shadow/20"
                    }`}
                  >
                    <MaterialIcon icon={pm.icon} size={16} className="shrink-0" />
                    <span className="min-w-0">{rotuloCurto(pm)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {(cobraTaxa || (dividido && cobraTaxa2)) && (
          <div className="mt-2 p-3 bg-surface rounded-xl border border-ink-shadow/5 flex flex-col gap-3">
            {cobraTaxa && (
            <label className="flex items-center gap-3 cursor-text">
              <span className="text-sm font-medium text-ink-2 whitespace-nowrap">
                {dividido ? `Taxa ${rotuloMetodo(paymentMethod)} (%)` : "Taxa (%)"}
              </span>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.01}
                value={cardFeePercent}
                onChange={(e) => { setBandeira(null); setCardFeePercent(parseFloat(e.target.value) || 0); }}
                className="w-24 bg-white text-right font-mono-numbers"
              />
              <span className="text-sm text-ink-2 font-mono-numbers">
                = {formatCurrency(dividido ? cardFee1 : cardFeeAmount)}
              </span>
            </label>
            )}
            {cobraTaxa && paymentMethod === "credit" && bandeirasCredito.length > 0 && (
              <BotoesBandeira bandeiras={bandeirasCredito} ativa={bandeira}
                onEscolher={(b) => { setBandeira(b.chave); setCardFeePercent(b.pct); }} />
            )}
            {dividido && cobraTaxa2 && (
              <label className="flex items-center gap-3 cursor-text">
                <span className="text-sm font-medium text-ink-2 whitespace-nowrap">Taxa {rotuloMetodo(metodo2)} (%)</span>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  step={0.01}
                  value={cardFeePercent2}
                  onChange={(e) => { setBandeira2(null); setCardFeePercent2(parseFloat(e.target.value) || 0); }}
                  className="w-24 bg-white text-right font-mono-numbers"
                />
                <span className="text-sm text-ink-2 font-mono-numbers">= {formatCurrency(cardFee2)}</span>
              </label>
            )}
            {dividido && cobraTaxa2 && metodo2 === "credit" && bandeirasCredito.length > 0 && (
              <BotoesBandeira bandeiras={bandeirasCredito} ativa={bandeira2}
                onEscolher={(b) => { setBandeira2(b.chave); setCardFeePercent2(b.pct); }} />
            )}
            <div className="flex items-start justify-between gap-3 pt-2 border-t border-ink-shadow/5">
              <div className="flex flex-col">
                <Label className="text-sm text-ink-2 cursor-pointer" htmlFor="fee-passed-toggle">
                  Cliente paga a taxa
                </Label>
                <span className="text-sm text-ink-3 mt-0.5">
                  Quando ativo, soma a taxa no total cobrado do cliente
                </span>
              </div>
              <Switch
                id="fee-passed-toggle"
                checked={feePassedToCustomer}
                onCheckedChange={(val) => setFeePassedToCustomer(val)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Delivery method */}
      <div className="space-y-2" role="group" aria-label="Entrega ou retirada">
        <p className="text-sm font-medium text-ink">Entrega ou retirada</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={deliveryMethod === "retirada"}
            onClick={() => setDeliveryMethod("retirada")}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm transition-colors ${
              deliveryMethod === "retirada"
                ? "border-brand bg-brand/10 text-brand font-bold"
                : "border-ink-shadow/10 bg-white text-ink-2 hover:bg-surface"
            }`}
          >
            <MaterialIcon icon="store" size={18} />
            Retirada
          </button>
          <button
            type="button"
            aria-pressed={deliveryMethod === "delivery"}
            onClick={() => {
              setDeliveryMethod("delivery");
              // Preenche sozinho SO quando nao ha escolha a fazer. Com 2+ faixas nao
              // adivinha: a venda manual nao sabe a distancia ate o cliente, e chutar
              // uma faixa e inventar numero de dinheiro. Ver lib/deliveryFeeRules.js.
              if (deliveryFeeOptions.length === 1 && !deliveryFee) {
                setDeliveryFee(deliveryFeeOptions[0].fee);
              }
            }}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm transition-colors ${
              deliveryMethod === "delivery"
                ? "border-brand bg-brand/10 text-brand font-bold"
                : "border-ink-shadow/10 bg-white text-ink-2 hover:bg-surface"
            }`}
          >
            <MaterialIcon icon="delivery_dining" size={18} />
            Entrega
          </button>
        </div>

        {deliveryMethod === "delivery" && (
          <div className="mt-2 p-3 bg-surface rounded-xl border border-ink-shadow/5 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="customer-address" className="text-sm text-ink-2">
                Endereço da entrega
              </Label>
              <Input
                id="customer-address"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="Rua, número e complemento"
                className="bg-white"
                autoComplete="off"
              />
              <Input
                aria-label="Bairro da entrega"
                value={customerNeighborhood}
                onChange={(e) => setCustomerNeighborhood(e.target.value)}
                placeholder="Bairro"
                className="bg-white"
                autoComplete="off"
              />
              {!customerAddress.trim() && (
                <p className="text-sm text-ink-3 flex items-start gap-1.5">
                  <MaterialIcon icon="info" size={14} className="shrink-0 mt-0.5" />
                  Sem isso o cupom sai sem endereço e o entregador liga para você.
                </p>
              )}
            </div>

            {/* Linha inteira é <label>: o toque fora do campo estreito focava nada (23/11/2026: 26 toques mortos de 11 pessoas em 3 dias) */}
            <label className="flex items-center gap-3 cursor-text">
              <span className="text-sm font-medium text-ink-2 whitespace-nowrap">Frete (R$)</span>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step={0.01}
                value={deliveryFee || ""}
                onChange={(e) => setDeliveryFee(parseFloat(e.target.value) || 0)}
                className="w-28 bg-white text-right font-mono-numbers"
                placeholder="0,00"
              />
            </label>

            {deliveryFeeOptions.length > 1 && (
              <div>
                <p className="text-sm text-ink-3 mb-1.5">Sua tabela de frete:</p>
                <div className="flex flex-wrap gap-1.5">
                  {deliveryFeeOptions.map((opt) => {
                    const ativo = Number(deliveryFee) === opt.fee;
                    return (
                      <button
                        key={`${opt.label}-${opt.fee}`}
                        type="button"
                        onClick={() => setDeliveryFee(opt.fee)}
                        className={`px-3 min-h-[40px] rounded-lg border text-sm transition-colors ${
                          ativo
                            ? "border-brand bg-brand/5 text-brand font-semibold"
                            : "border-ink-shadow/10 bg-white text-ink-2 active:bg-surface-2"
                        }`}
                      >
                        {opt.label} · {opt.fee === 0 ? "grátis" : formatCurrency(opt.fee)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line bg-white md:grid md:grid-cols-2 md:gap-x-4 md:gap-y-5 md:divide-y-0 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent">
      {/* "Ainda vou receber" fora da seção Pagamento: no celular ela nasce fechada e a
          escolha ficava escondida (S12.1). */}
      {!isEditing && (
        // O cartão inteiro liga e desliga (23/12/2026: 5 pessoas tocavam no texto em 14 dias e nada acontecia)
        <label htmlFor="ainda-vou-receber-toggle" className="flex cursor-pointer items-center justify-between gap-3 p-3 md:col-span-2 md:rounded-xl md:border md:border-surface-line md:bg-white">
          <span className="flex min-w-0 items-start gap-2.5">
            <MaterialIcon icon="hourglass_empty" size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-3 md:hidden" />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-medium text-ink">Ainda vou receber</span>
              <span className="mt-0.5 text-sm text-ink-3">
                {aindaVouReceber
                  ? "Fica em \"A receber\". Toque em Recebi quando o dinheiro entrar."
                  : "Sem marcar, a venda já entra como recebida."}
              </span>
            </span>
          </span>
          <Switch
            id="ainda-vou-receber-toggle"
            checked={aindaVouReceber}
            onCheckedChange={handleAindaVouReceber}
          />
        </label>
      )}

      {/* Discount */}
      <MobileSection id="discount" label="Desconto" icon="sell" summary={discountSummary}>
        <div className="flex items-center gap-2">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-surface rounded-lg border border-ink-shadow/10">
            <button
              type="button"
              onClick={() => { setDiscountType("fixed"); setDiscountInput(0); }}
              className={`min-h-10 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                discountType === "fixed"
                  ? "bg-white text-brand shadow-sm"
                  : "text-ink-3 hover:text-ink-2"
              }`}
            >
              R$
            </button>
            <button
              type="button"
              onClick={() => { setDiscountType("percent"); setDiscountInput(0); }}
              className={`min-h-10 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                discountType === "percent"
                  ? "bg-white text-brand shadow-sm"
                  : "text-ink-3 hover:text-ink-2"
              }`}
            >
              %
            </button>
          </div>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            max={discountType === "percent" ? 100 : undefined}
            step={discountType === "percent" ? 1 : 0.01}
            value={discountInput || ""}
            onChange={(e) => {
              let val = parseFloat(e.target.value) || 0;
              if (discountType === "percent") val = Math.min(val, 100);
              setDiscountInput(val);
            }}
            className="flex-1 bg-white text-right font-mono-numbers md:h-11"
            placeholder={discountType === "percent" ? "0" : "0,00"}
          />
        </div>
        {descontoManual > 0 && (
          <p className="text-sm text-ink-3">
            −{formatCurrency(descontoManual)} no subtotal
          </p>
        )}
        {(creditoDisponivel > 0 || creditoUsado > 0) && (creditoLigado || usarCredito) && (
          <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-ok-soft px-3 py-2" data-credito-cliente>
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-ok-ink">
                Crédito do cliente: {formatCurrency(creditoDisponivel)}
              </p>
              {usarCredito && (
                <p className="text-sm text-ink-2">
                  {creditoUsado > 0
                    ? <>−{formatCurrency(creditoUsado)} nesta venda{creditoDisponivel - creditoUsado > 0.004 ? ` · sobram ${formatCurrency(creditoDisponivel - creditoUsado)}` : ""}</>
                    : "Adicione os produtos para usar o crédito."}
                </p>
              )}
            </div>
            <Button type="button" size="sm" variant={usarCredito ? "outline" : "default"} className="shrink-0"
              onClick={() => setUsarCredito((v) => !v)}>
              {usarCredito ? "Não usar" : "Usar"}
            </Button>
          </div>
        )}
        {descontoManual > 0 && (
          <div className="mt-2 space-y-2">
            <label className="block text-sm font-semibold text-ink" htmlFor="venda-motivo-desconto">Motivo do desconto</label>
            <select id="venda-motivo-desconto" value={descontoMotivo} onChange={(e) => setDescontoMotivo(e.target.value)}
              className="h-11 w-full rounded-xl border border-surface-line bg-white px-3 text-sm text-ink">
              {MOTIVOS_DESCONTO.map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
            </select>
            {descontoMotivo === "cupom" && (
              <div>
                <label className="block text-sm font-semibold text-ink" htmlFor="venda-codigo-cupom">Código do cupom</label>
                <Input id="venda-codigo-cupom" value={descontoCodigo} maxLength={20} autoCapitalize="characters" autoComplete="off"
                  onChange={(e) => setDescontoCodigo(limparCodigo(e.target.value))} className="bg-white font-mono uppercase" placeholder="Ex.: MAXIMASSAS10" />
                <p className="mt-1 text-sm text-ink-3">Conta como o uso do cupom por este cliente (cada cliente usa uma vez).</p>
              </div>
            )}
          </div>
        )}
      </MobileSection>

      {/* Sale date */}
      <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3 py-1 md:block md:min-h-0 md:space-y-2 md:p-0 md:pt-2">
        <span className="flex items-center gap-2.5 whitespace-nowrap text-sm font-medium text-ink">
          <MaterialIcon icon="calendar_today" size={18} className="text-ink-3 md:hidden" />
          Data da venda
        </span>
        <Input
          type="date"
          value={saleDate}
          onChange={(e) => setSaleDate(e.target.value)}
          className="w-auto border-0 bg-white px-0 text-right text-sm shadow-none md:h-11 md:w-full md:border md:px-3 md:text-left"
        />
      </label>

      {/* Observações: 14% das vendas à mão. No celular é mais uma linha da lista. */}
      <div className="md:col-span-2">
      <MobileSection id="obs" label="Observações" icon="notes" summary={observacoes.trim() || "Nenhuma"}>
        <textarea
          aria-label="Observações"
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          placeholder="Ex.: entregar sábado até as 12h, deixar na portaria"
          rows={2}
          className="w-full resize-none rounded-xl border border-surface-line bg-white px-3 py-2.5 text-base focus:border-brand/30 focus:outline-none focus:ring-2 focus:ring-brand/20 md:text-sm"
        />
      </MobileSection>
      </div>
      </div>

      {/* Summary: só quando há conta a mostrar. Sem desconto, frete nem taxa, repetia o total do rodapé. */}
      {temConta && (
      <div className="space-y-2 rounded-xl border border-surface-line bg-white p-4">
        <div className="flex justify-between text-sm">
          <span className="text-ink-2">Subtotal</span>
          <span className="font-medium text-ink font-mono-numbers">
            {formatCurrency(subtotal)}
          </span>
        </div>

        {descontoManual > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-ink-2">
              Desconto{discountType === "percent" ? ` (${discountInput}%)` : ""}
            </span>
            <span className="font-medium text-err font-mono-numbers">
              − {formatCurrency(descontoManual)}
            </span>
          </div>
        )}
        {creditoUsado > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-ink-2">Crédito do cliente</span>
            <span className="font-medium text-err font-mono-numbers">
              − {formatCurrency(creditoUsado)}
            </span>
          </div>
        )}

        {cardFeeAmount > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-ink-2">
              {dividido
                ? `Taxa (${textoTaxaResumo})`
                : `Taxa ${paymentMethod === "payment_link" ? "link" : paymentMethod === "pix" ? "PIX" : paymentMethod === "cash" ? "dinheiro" : "cartão"} (${cardFeePercent}%)`}
              {feePassedToCustomer && <span className="text-sm text-ink-3 ml-1">(cliente paga)</span>}
            </span>
            <span className={`font-medium font-mono-numbers ${feePassedToCustomer ? "text-ok-ink" : "text-brand"}`}>
              {feePassedToCustomer ? "+" : "-"} {formatCurrency(cardFeeAmount)}
            </span>
          </div>
        )}

        {deliveryMethod === "delivery" && effectiveDeliveryFee > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-ink-2">Frete (receita)</span>
            <span className="font-medium text-ok-ink font-mono-numbers">
              + {formatCurrency(effectiveDeliveryFee)}
            </span>
          </div>
        )}

        <div className="border-t border-ink-shadow/10 pt-2 flex justify-between">
          <span className="font-medium text-ink">Total da venda</span>
          <span className="font-bold text-lg text-ink font-mono-numbers">
            {formatCurrency(netValue)}
          </span>
        </div>
        {dividido && !divisaoErro && (
          <p className="text-sm text-ink-2 text-right font-mono-numbers">
            {rotuloMetodo(paymentMethod)} {formatCurrency(parte1)} + {rotuloMetodo(metodo2)} {formatCurrency(parte2)}
          </p>
        )}
      </div>
      )}

      {/* Actions — chave ligada: rodapé fixo com o total sempre à vista (S12.4). O -bottom-6/
          -mx-6 cobrem o respiro (p-6) do DialogContent, que é quem rola. */}
      <div className="sticky -bottom-6 z-10 -mx-6 -mb-6 px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-ink-shadow/10 flex items-center gap-3">
        <div className="flex flex-col shrink-0 min-w-0">
          <span className="text-sm text-ink-3">Total</span>
          <span className="whitespace-nowrap font-bold text-xl text-ink font-mono-numbers leading-tight" aria-live="polite">
            {formatCurrency(netValue)}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className="hidden sm:inline-flex h-12 px-4 shrink-0"
          disabled={isSubmitting}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="flex-1 min-w-0 h-12 text-base bg-brand hover:bg-brand-dark text-white"
        >
          {isSubmitting ? (
            <>
              <MaterialIcon icon="progress_activity" size={16} className="animate-spin mr-2" />
              Salvando...
            </>
          ) : isEditing ? (
            "Salvar mudanças"
          ) : (
            "Registrar venda"
          )}
        </Button>
      </div>

      {/* S12.3: aviso de venda que o robô já lançou. Não bloqueia: recompra no mesmo dia existe. */}
      <AlertDialog open={!!avisoRepetida} onOpenChange={(aberto) => !aberto && setAvisoRepetida(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>O robô já lançou esta venda?</AlertDialogTitle>
            <AlertDialogDescription>
              O robô já registrou uma venda
              {avisoRepetida?.customer_name ? ` de ${avisoRepetida.customer_name}` : " deste cliente"} de{" "}
              <strong>{formatCurrency(
                (parseFloat(avisoRepetida?.value) || 0) - (parseFloat(avisoRepetida?.discount_amount) || 0) + (parseFloat(avisoRepetida?.delivery_fee) || 0)
              )}</strong>
              {avisoRepetida?.sale_date ? ` em ${avisoRepetida.sale_date.slice(8, 10)}/${avisoRepetida.sale_date.slice(5, 7)}` : ""}
              {avisoRepetida?.sale_number ? ` (nº ${avisoRepetida.sale_number})` : ""}.
              {" "}Se for a mesma, não precisa lançar de novo. E não apague a do robô: é ela que conta a venda para o anúncio.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setAvisoRepetida(null);
                if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
                if (!prefill) clearDraft(franchiseId);
                clientSaleIdRef.current = null;
                onCancel?.();
              }}
            >
              É a mesma, não lançar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAvisoRepetida(null);
                handleSubmit({ preventDefault: () => {} }, { ignorarValorZero: true, semTelefone: semTelefoneOk, ignorarRepetida: true });
              }}
            >
              É outra venda, registrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Lembrete de valor zerado. Nao bloqueia: existe venda de cortesia, e travar o
          registro custaria mais do que o engano que evita. Mas passar calado tambem nao. */}
      <AlertDialog open={!!avisoValorZero} onOpenChange={(aberto) => !aberto && setAvisoValorZero(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{avisoValorZero?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>{avisoValorZero?.texto}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Corrigir</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAvisoValorZero(null);
                handleSubmit({ preventDefault: () => {} }, { ignorarValorZero: true });
              }}
            >
              Registrar mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

/** Bandeira do crédito: um toque põe a taxa daquela bandeira no campo Taxa (%) logo acima. */
function BotoesBandeira({ bandeiras, ativa, onEscolher }) {
  return (
    <div className="flex flex-wrap items-center gap-2 -mt-1">
      <span className="text-sm text-ink-3">Bandeira:</span>
      {bandeiras.map((b) => (
        <button
          key={b.chave}
          type="button"
          onClick={() => onEscolher(b)}
          className={`px-3 py-1.5 rounded-lg border-2 text-sm min-h-10 transition-colors ${
            ativa === b.chave
              ? "border-brand bg-white text-brand font-bold"
              : "border-ink-shadow/10 bg-white text-ink-2 hover:border-ink-shadow/20"
          }`}
        >
          {b.label} {String(b.pct).replace(".", ",")}%
        </button>
      ))}
    </div>
  );
}
