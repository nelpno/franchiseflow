import React from "react";
import { Button } from "@/components/ui/button";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MaisAcoesMenu from "./MaisAcoesMenu";
import { useExportar } from "./useExportar";

/**
 * ExportButtons — exports data to Excel (.xlsx) or PDF.
 *
 * Props:
 *   data      – array of objects
 *   columns   – [{ key, header, type?, format?, excel?, pdf?, semQuebra? }] (`excel: false` só no PDF, `pdf: false` só no Excel)
 *   filename  – base filename (no extension)
 *   title     – PDF header title
 *   evento    – (opcional) prefixo do evento no Clarity: "<evento>_excel" / "<evento>_pdf"
 *   nomeAba   – (opcional) nome da aba do Excel ("Vendas", "Despesas"...); sem ele, "Dados"
 *   abas      – (opcional) só o Excel: [{ nome, data, columns, titulo?, filtro? }] no lugar de data/columns
 *               (o Resultado sai com Resumo, Vendas e Despesas; o PDF continua sendo o de data/columns)
 *   compacto  – (opcional) celular: um botão só com o ícone de baixar, que abre Excel e PDF
 */
const BOTAO = "h-10 gap-1.5 rounded-xl border-surface-line bg-white px-3.5 text-sm font-medium text-ink-2 shadow-none md:h-10";

export default function ExportButtons({ data, columns, filename, title, evento, nomeAba = "Dados", abas = null, prepararDados = null, compacto = false }) {
  const { excel: handleExcel, pdf: handlePdf, ocupado } = useExportar({ data, columns, filename, title, evento, nomeAba, abas, prepararDados });

  if (!data || data.length === 0) return null;

  if (compacto) {
    return (
      <MaisAcoesMenu
        rotulo="Baixar a lista"
        icone="download"
        ocupado={ocupado}
        actions={[
          { label: "Excel", icon: "download", onClick: handleExcel },
          { label: "PDF", icon: "picture_as_pdf", onClick: handlePdf },
        ]}
      />
    );
  }

  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={handleExcel}
        disabled={ocupado}
        className={BOTAO}
      >
        <MaterialIcon icon="download" size={16} />
        Excel
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={handlePdf}
        disabled={ocupado}
        className={BOTAO}
      >
        <MaterialIcon icon="picture_as_pdf" size={16} />
        PDF
      </Button>
    </div>
  );
}
