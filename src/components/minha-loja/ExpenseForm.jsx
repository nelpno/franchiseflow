// Formulário do gasto (Resultado). Refeito em 24/12/2026 com o uso real de 90 dias: 68% dos gastos à mão são
// lançados em sequência e mais da metade repete um nome que a unidade já usou. Por isso: atalhos com o que ela
// costuma lançar, categoria escolhida pelo nome e "Salvar e lançar outro" sem fechar a janela.
// Regras em @/lib/gastosRapidos.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Expense, AuditLog } from "@/entities/all";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MaterialIcon from "@/components/ui/MaterialIcon";
import { BTN_PRIMARIO, BTN_SECUNDARIO, CHIP, CHIP_ATIVO, CHIP_INATIVO } from "@/components/shared/adminUi";
import { EXPENSE_CATEGORIES, getCategoryMeta, ehEstoqueInicial } from "@/lib/expenseCategories";
import { avisoEntraSozinho, gastosFrequentes, sugerirCategoria, valorParaCampo } from "@/lib/gastosRapidos";
import { lerValorBR } from "@/lib/donoMovimentos";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";
import { CAMPO, JaLancados, PAR_DE_CAMPOS, RODAPE_FORM, ROTULO_CAMPO, selecionaTudo, temMouse } from "@/components/minha-loja/lancamentoUi";

const DE_ONDE_VEIO = {
  purchase_order: "quando o pedido à fábrica chegou",
  marketing_payment: "quando a Maxi confirmou a verba do anúncio",
  asaas_subscription: "quando a mensalidade foi paga",
  external_purchase: "pela compra de fora da fábrica",
};

const hojeISO = () => format(new Date(), "yyyy-MM-dd");

/**
 * Props: `expense` (editar) · `gastos` (os já carregados na tela, para os atalhos) ·
 * `onSave({ continuar })` · `onExcluir(expense)` · `onCompra()` (produto para revender: abre a compra de fora).
 */
export default function ExpenseForm({ expense, franchiseId, currentUser, gastos = [], onSave, onExcluir, onCompra }) {
  const editando = !!expense;
  const [descricao, setDescricao] = useState(expense?.description || "");
  const [valor, setValor] = useState(valorParaCampo(expense?.amount));
  const [data, setData] = useState(expense?.expense_date || hojeISO());
  const [categoria, setCategoria] = useState(expense?.category || "outros");
  const [categoriaNaMao, setCategoriaNaMao] = useState(editando); // escolhida por ela: o nome não troca mais
  const [fornecedor, setFornecedor] = useState(expense?.supplier || "");
  const [porAtalho, setPorAtalho] = useState(false);
  const [feitos, setFeitos] = useState([]); // lançados nesta janela ("Salvar e lançar outro")
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);
  const formRef = useRef(null);
  const descricaoRef = useRef(null);
  const valorRef = useRef(null);

  const atalhos = useMemo(() => (editando ? [] : gastosFrequentes(gastos)), [editando, gastos]);
  const automatico = expense?.source && expense.source !== "manual";
  const travaCategoria = ehEstoqueInicial(expense);
  const meta = getCategoryMeta(categoria);
  const entraSozinho = editando ? null : avisoEntraSozinho(descricao);

  useEffect(() => { if (!editando && temMouse()) descricaoRef.current?.focus(); }, [editando]);

  const escrever = (texto) => {
    setDescricao(texto);
    setPorAtalho(false);
    if (!categoriaNaMao) setCategoria(sugerirCategoria(texto, gastos) || "outros");
  };

  const usarAtalho = (a) => {
    setDescricao(a.descricao);
    setCategoria(a.categoria);
    setCategoriaNaMao(false);
    setFornecedor(a.fornecedor);
    setPorAtalho(true);
    valorRef.current?.focus(); // o nome já está pronto: falta o valor
  };

  const recomecar = (feito) => {
    setFeitos((f) => [...f, feito]);
    setDescricao("");
    setValor("");
    setFornecedor("");
    setCategoria("outros");
    setCategoriaNaMao(false);
    setPorAtalho(false);
    // A data fica: quem lança vários costuma lançar os do mesmo dia.
    formRef.current?.closest('[role="dialog"]')?.scrollTo?.({ top: 0 });
    if (temMouse()) descricaoRef.current?.focus();
    else document.activeElement?.blur?.(); // no celular o teclado sairia por cima dos atalhos
  };

  const salvar = async (continuar) => {
    if (salvandoRef.current) return;
    const nome = descricao.trim();
    if (!nome) {
      toast.error("Escreva o que foi o gasto.");
      descricaoRef.current?.focus();
      return;
    }
    const quanto = lerValorBR(valor);
    if (!(quanto > 0) || quanto >= 10000000) {
      toast.error(Number.isNaN(quanto) && valor ? "Escreva o valor assim: 1.500,00" : quanto > 0 ? "Valor alto demais. Confira os zeros." : "Informe o valor do gasto.");
      valorRef.current?.focus();
      return;
    }
    if (!data) {
      toast.error("Informe a data.");
      return;
    }

    salvandoRef.current = true;
    setSalvando(true);
    try {
      const linha = {
        franchise_id: franchiseId,
        description: nome,
        amount: quanto,
        expense_date: data,
        category: categoria,
        supplier: fornecedor.trim() || null,
        created_by: currentUser?.id || null,
      };
      // Novo = lançado à mão. Na edição a origem fica como estava (pedido à fábrica, verba, mensalidade).
      if (!editando) linha.source = "manual";

      let id = expense?.id;
      if (editando) await Expense.update(id, linha);
      else id = (await Expense.create(linha)).id;

      try {
        await AuditLog.create({
          user_id: currentUser?.id || null,
          user_name: currentUser?.full_name || currentUser?.email || "Desconhecido",
          franchise_id: franchiseId,
          action: editando ? "update" : "create",
          entity_type: "expense",
          entity_id: id,
          details: { description: nome, amount: quanto, expense_date: data, category: categoria, supplier: linha.supplier },
        });
      } catch (auditErr) {
        console.warn("Audit log failed:", auditErr);
      }
      if (!editando) {
        try { registrarEvento("gasto_registrado", { detalhe: `${porAtalho ? "atalho" : "digitado"}${continuar ? " e outro" : ""}` }); } catch { /* telemetria não derruba */ }
      }

      if (continuar) recomecar({ nome, quanto });
      else toast.success(editando ? "Gasto atualizado!" : feitos.length ? `${feitos.length + 1} gastos registrados!` : "Gasto registrado!");
      onSave({ continuar });
    } catch (error) {
      console.error("Erro ao salvar gasto:", error);
      toast.error(safeErrorMessage(error, "Não foi possível salvar o gasto. Tente de novo."));
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); salvar(false); }} className="space-y-4">
      {automatico && (
        <p className="flex items-start gap-2 rounded-xl bg-brand-gold-soft p-3 text-sm text-brand-gold-ink">
          <MaterialIcon icon="info" size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Este gasto entrou sozinho{DE_ONDE_VEIO[expense.source] ? `, ${DE_ONDE_VEIO[expense.source]}` : ""}.{" "}
            {travaCategoria
              ? "É o estoque inicial, pago com o investimento de abertura: fica fora do Sobrou e a categoria não muda."
              : expense.source === "external_purchase"
                ? "Mudar aqui não mexe no estoque."
                : "Você pode corrigir o valor e o nome."}
          </span>
        </p>
      )}

      <JaLancados feitos={feitos} plural="gastos" />

      {!editando && onCompra && feitos.length === 0 && (
        <button type="button" onClick={onCompra} className="!-mt-1.5 flex min-h-10 touch-manipulation items-center gap-1 text-left text-sm text-ink-2">
          <span>Produto para revender? <strong className="font-semibold text-brand-dark">Lance a compra</strong></span>
          <MaterialIcon icon="chevron_right" size={18} className="shrink-0 text-brand-dark" aria-hidden="true" />
        </button>
      )}

      {atalhos.length > 0 && (
        <div role="group" aria-label="Gastos que você costuma lançar" className="!mt-2.5">
          <p className="mb-1.5 text-xs text-ink-3">Você costuma lançar</p>
          <div className="flex flex-wrap gap-1.5">
            {atalhos.map((a) => {
              const ativo = porAtalho && a.descricao === descricao;
              return (
                <button key={a.descricao} type="button" onClick={() => usarAtalho(a)} aria-pressed={ativo}
                  className={`${CHIP} touch-manipulation ${ativo ? CHIP_ATIVO : CHIP_INATIVO}`}>
                  {a.descricao}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label className={ROTULO_CAMPO}>
          O que foi?
          <Input ref={descricaoRef} value={descricao} onChange={(e) => escrever(e.target.value)} maxLength={200}
            placeholder="Ex.: conta de luz" autoComplete="off" enterKeyHint="next" className={CAMPO} />
        </label>
        {entraSozinho && <p role="status" className="text-xs text-brand-gold-ink">{entraSozinho} Veja em Gastos do mês antes de lançar.</p>}
      </div>

      <div className={PAR_DE_CAMPOS}>
        <label className={ROTULO_CAMPO}>
          Valor (R$)
          <Input ref={valorRef} value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))}
            onFocus={selecionaTudo} inputMode="decimal" placeholder="0,00" autoComplete="off" className={`${CAMPO} tabular-nums`} />
        </label>
        <label className={ROTULO_CAMPO}>
          Data
          <Input type="date" value={data} onChange={(e) => setData(e.target.value)} className={`${CAMPO} pr-2`} />
        </label>
      </div>

      <div className={ROTULO_CAMPO}>
        <span id="gasto-categoria">Categoria</span>
        {/* Estoque inicial (pedido de abertura) não troca de categoria: voltaria ao Sobrou (27/11/2026). */}
        <Select value={categoria} onValueChange={(v) => { setCategoria(v); setCategoriaNaMao(true); }} disabled={travaCategoria}>
          <SelectTrigger aria-labelledby="gasto-categoria" className={CAMPO}>
            <SelectValue>
              <span className="flex items-center gap-2">
                <MaterialIcon icon={meta.icon} size={18} className="text-ink-3" aria-hidden="true" />
                {meta.label}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {EXPENSE_CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value} className="min-h-10">
                <span className="flex items-center gap-2">
                  <MaterialIcon icon={c.icon} size={18} className="text-ink-3" aria-hidden="true" />
                  {c.label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {meta.help && categoria !== "outros" && <span className="text-xs font-normal text-ink-3">{meta.help}</span>}
      </div>

      <label className={ROTULO_CAMPO}>
        Fornecedor
        <Input value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} maxLength={120}
          placeholder="Opcional" autoComplete="off" className={CAMPO} />
      </label>

      <div className={RODAPE_FORM}>
        {editando
          ? onExcluir && <button type="button" onClick={() => onExcluir(expense)} disabled={salvando} className={`${BTN_SECUNDARIO} h-12 flex-1 !text-err`}>Excluir</button>
          : <button type="button" onClick={() => salvar(true)} disabled={salvando} className={`${BTN_SECUNDARIO} h-12 flex-auto whitespace-nowrap !px-3`}>Salvar e lançar outro</button>}
        <button type="submit" disabled={salvando} className={`${BTN_PRIMARIO} h-12 flex-1`}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </form>
  );
}
