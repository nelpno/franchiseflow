// Compra de fora da fábrica para revender: sobe o estoque, acerta o custo médio e entra nos gastos (RPC
// record_external_purchase). Refeita em 24/12/2026 com o uso real de 200 dias (124 compras, 10 unidades): 96%
// eram "Produto", então o passo do tipo saiu (embalagem e insumo vão em Registrar gasto); quase metade foi
// lançada em sequência (13 em 6 minutos num caso), então há "Salvar e lançar outro"; e o gasto leva o nome do
// produto (antes ficavam 13 linhas iguais, "Compra produto externa").
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/api/supabaseClient";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BTN_PRIMARIO, BTN_SECUNDARIO, LINK_ACAO } from "@/components/shared/adminUi";
import { CAMPO, JANELA_FORM, JaLancados, PAR_DE_CAMPOS, RODAPE_FORM, ROTULO_CAMPO, focoAoAbrir, selecionaTudo } from "@/components/minha-loja/lancamentoUi";
import { lerValorBR } from "@/lib/donoMovimentos";
import { formatBRL, nomeProduto } from "@/lib/formatters";
import { safeErrorMessage } from "@/lib/safeErrorMessage";
import { registrarEvento } from "@/lib/telemetria";

const hojeISO = () => format(new Date(), "yyyy-MM-dd");
const soNumero = (v) => v.replace(/[^\d.,]/g, "");
const porNome = (a, b) => (a.product_name || "").localeCompare(b.product_name || "");
const numero = (n) => Number(n || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export default function LancarCompraSheet({ open, onOpenChange, franchiseId, inventoryItems = [], recentSuppliers = [], linkEstoque = true, onSaved }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()} onOpenAutoFocus={focoAoAbrir} className={JANELA_FORM}>
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-plus-jakarta">Compra para revender</DialogTitle>
          <DialogDescription className="!mt-2 text-sm text-ink-2">Entra no estoque e nos gastos.</DialogDescription>
        </DialogHeader>
        {/* Montado só com a janela aberta: cada abertura começa limpa. */}
        <FormCompra franchiseId={franchiseId} inventoryItems={inventoryItems} recentSuppliers={recentSuppliers}
          linkEstoque={linkEstoque} onSaved={onSaved} fechar={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FormCompra({ franchiseId, inventoryItems, recentSuppliers, linkEstoque, onSaved, fechar }) {
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [custo, setCusto] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [data, setData] = useState(hojeISO);
  const [feitos, setFeitos] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);
  const formRef = useRef(null);
  const quantidadeRef = useRef(null);
  const custoRef = useRef(null);
  const montadoRef = useRef(true);
  useEffect(() => { montadoRef.current = true; return () => { montadoRef.current = false; }; }, []);

  // Os produtos dela vêm primeiro: compra de fora quase nunca é de produto da fábrica.
  const [seus, daFabrica] = useMemo(() => {
    const ativos = inventoryItems.filter((i) => i.active !== false).sort(porNome);
    return [ativos.filter((i) => i.created_by_franchisee), ativos.filter((i) => !i.created_by_franchisee)];
  }, [inventoryItems]);
  const produto = useMemo(() => inventoryItems.find((i) => i.id === produtoId), [inventoryItems, produtoId]);

  const q = lerValorBR(quantidade);
  const c = lerValorBR(custo);
  const total = q > 0 && c > 0 ? Math.round(q * c * 100) / 100 : 0;
  // A mesma conta do banco: custo médio ponderado pelo que já está no estoque.
  const tinha = Number(produto?.quantity) || 0;
  const custava = Number(produto?.cost_price) || 0;
  const medio = produto && total > 0 && tinha > 0 && custava > 0 ? (tinha * custava + q * c) / (tinha + q) : null;

  const salvar = async (continuar) => {
    if (salvandoRef.current) return;
    if (!produto) { toast.error("Escolha o produto."); return; }
    if (!(q > 0)) { toast.error("Informe a quantidade."); quantidadeRef.current?.focus(); return; }
    if (!(c > 0)) { toast.error(custo ? "Escreva o custo assim: 14,90" : "Informe o custo de cada um."); custoRef.current?.focus(); return; }
    if (!data) { toast.error("Informe a data."); return; }

    salvandoRef.current = true;
    setSalvando(true);
    const nome = nomeProduto(produto.product_name);
    try {
      const { error } = await supabase.rpc("record_external_purchase", {
        p_franchise_id: franchiseId,
        p_type: "produto",
        p_unit_cost: c,
        p_qty: q,
        p_supplier: fornecedor.trim() || null,
        p_expense_date: data,
        p_inventory_item_id: produtoId,
        p_description: `${numero(q)}x ${produto.product_name}`,
      });
      if (error) throw error;
      try { registrarEvento("gasto_registrado", { detalhe: `compra de fora${continuar ? " e outro" : ""}` }); } catch { /* telemetria não derruba */ }
      onSaved?.();
      if (!continuar) {
        toast.success(`${nome}: mais ${numero(q)} no estoque e ${formatBRL(total)} nos gastos.`);
        fechar();
      } else if (montadoRef.current) {
        setFeitos((f) => [...f, { nome: `${numero(q)}x ${nome}`, quanto: total }]);
        setProdutoId("");
        setQuantidade("");
        setCusto("");
        // Fornecedor e data ficam: a nota costuma ter vários produtos.
        formRef.current?.closest('[role="dialog"]')?.scrollTo?.({ top: 0 });
        document.activeElement?.blur?.();
      }
    } catch (err) {
      console.error("Erro ao lançar compra:", err);
      toast.error(safeErrorMessage(err, "Não foi possível lançar a compra. Tente de novo."));
    } finally {
      salvandoRef.current = false;
      if (montadoRef.current) setSalvando(false);
    }
  };

  const opcao = (i) => (
    <SelectItem key={i.id} value={i.id} className="min-h-10">
      {nomeProduto(i.product_name)} <span className="text-sm text-ink-3">({numero(i.quantity)})</span>
    </SelectItem>
  );

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); salvar(false); }} className="space-y-4">
      <JaLancados feitos={feitos} plural="produtos" />

      <div className={ROTULO_CAMPO}>
        <span id="compra-produto">Produto</span>
        <Select value={produtoId} onValueChange={setProdutoId}>
          <SelectTrigger aria-labelledby="compra-produto" className={`${CAMPO} text-left`}>
            <SelectValue placeholder="Escolha o produto" />
          </SelectTrigger>
          <SelectContent>
            {seus.length > 0 && (
              <SelectGroup>
                <SelectLabel className="pl-2 text-xs text-ink-3">Seus produtos</SelectLabel>
                {seus.map(opcao)}
              </SelectGroup>
            )}
            {daFabrica.length > 0 && (
              <SelectGroup>
                <SelectLabel className="pl-2 text-xs text-ink-3">Da fábrica</SelectLabel>
                {daFabrica.map(opcao)}
              </SelectGroup>
            )}
          </SelectContent>
        </Select>
        {linkEstoque && !produto && (
          <span className="text-sm font-normal text-ink-3">
            Não está na lista? <Link to="/Gestao?tab=estoque" className={`${LINK_ACAO} !min-h-0 !text-sm`}>Cadastre no Estoque</Link>
          </span>
        )}
      </div>

      <div className={PAR_DE_CAMPOS}>
        <label className={ROTULO_CAMPO}>
          Quantidade
          <Input ref={quantidadeRef} value={quantidade} onChange={(e) => setQuantidade(soNumero(e.target.value))}
            onFocus={selecionaTudo} inputMode="decimal" placeholder="0" autoComplete="off" className={`${CAMPO} tabular-nums`} />
        </label>
        <label className={ROTULO_CAMPO}>
          Custo de cada (R$)
          <Input ref={custoRef} value={custo} onChange={(e) => setCusto(soNumero(e.target.value))}
            onFocus={selecionaTudo} inputMode="decimal" placeholder="0,00" autoComplete="off" className={`${CAMPO} tabular-nums`} />
        </label>
      </div>

      {total > 0 && (
        <div className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm text-ink-2">
          <p className="flex items-baseline justify-between gap-3">
            Total da compra <strong className="font-plus-jakarta tabular-nums text-ink">{formatBRL(total)}</strong>
          </p>
          {medio !== null && (
            <p className="mt-1 flex items-baseline justify-between gap-3 text-sm text-ink-3">
              Custo médio, com os {numero(tinha)} que você já tem <span className="tabular-nums">{formatBRL(medio)}</span>
            </p>
          )}
        </div>
      )}

      <div className={PAR_DE_CAMPOS}>
        <label className={ROTULO_CAMPO}>
          Fornecedor
          <Input value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} maxLength={120}
            placeholder="Opcional" autoComplete="off" list="compra-fornecedores" className={CAMPO} />
        </label>
        {recentSuppliers.length > 0 && (
          <datalist id="compra-fornecedores">
            {recentSuppliers.map((s) => <option key={s} value={s} />)}
          </datalist>
        )}
        <label className={ROTULO_CAMPO}>
          Data
          <Input type="date" value={data} max={hojeISO()} onChange={(e) => setData(e.target.value)} className={`${CAMPO} pr-2`} />
        </label>
      </div>

      <div className={RODAPE_FORM}>
        <button type="button" onClick={() => salvar(true)} disabled={salvando} className={`${BTN_SECUNDARIO} h-12 flex-auto whitespace-nowrap !px-3`}>
          Salvar e lançar outro
        </button>
        <button type="submit" disabled={salvando} className={`${BTN_PRIMARIO} h-12 flex-1`}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </form>
  );
}
