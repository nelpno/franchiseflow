import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import MaterialIcon from "@/components/ui/MaterialIcon";
import MaisAcoesMenu from "./MaisAcoesMenu";
import { toast } from "sonner";
import { buildExportWorkbook, COLUNA_NUMERICA, montarTabelaPdf, textoPdf } from "@/lib/exportSheet";

import { registrarEvento as gravarEvento } from "@/lib/telemetria";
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

function registrarEvento(evento, formato) {
  if (!evento) return;
  try { gravarEvento(`${evento}_${formato}`); } catch { /* telemetria não pode derrubar o download */ }
}

export default function ExportButtons({ data, columns, filename, title, evento, nomeAba = "Dados", abas = null, prepararDados = null, compacto = false }) {
  // prepararDados (opcional): async () => ({ data?, abas? }) na hora do clique, para o que a tela não
  // carrega (ex.: os produtos de cada venda em Vendas). Falhou = sai com o que a tela já tem.
  const dadosDoClique = async () => {
    if (!prepararDados) return { data, abas };
    try {
      const extra = await prepararDados();
      return { data: extra?.data || data, abas: extra?.abas || abas };
    } catch (err) {
      console.warn("prepararDados falhou, exportando sem o extra:", err);
      toast.warning("Não deu para buscar tudo agora: o arquivo saiu sem os produtos de cada venda. Tente de novo.");
      return { data, abas };
    }
  };
  // Trava contra clique repetido (S17 P3): um arquivo por vez; a ref segura o 2º toque antes
  // de o estado re-renderizar, o botão fica desligado e o finally sempre solta. Vale para
  // todas as telas que usam este componente.
  const ocupadoRef = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const umPorVez = (fn) => async () => {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setOcupado(true);
    try {
      await fn();
    } finally {
      ocupadoRef.current = false;
      setOcupado(false);
    }
  };

  const handleExcel = umPorVez(async () => {
    try {
      const XLSX = await import("xlsx");
      const { saveAs } = await import("file-saver");

      // Número e data vão como número e data (coluna com `type`), não como texto.
      const d = await dadosDoClique();
      const wb = buildExportWorkbook(XLSX, d.abas?.length ? d.abas : [{ nome: nomeAba, data: d.data, columns }]);

      const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      saveAs(new Blob([buf], { type: "application/octet-stream" }), `${filename}.xlsx`);
      toast.success("Excel exportado com sucesso!");
      registrarEvento(evento, "excel");
    } catch (err) {
      console.error("Erro ao exportar Excel:", err);
      toast.error("Erro ao exportar Excel.");
    }
  });

  const handlePdf = umPorVez(async () => {
    try {
      const jspdfModule = await import("jspdf");
      const jsPDF = jspdfModule.default || jspdfModule.jsPDF;
      const autoTableModule = await import("jspdf-autotable");
      const autoTable = autoTableModule.default || autoTableModule.autoTable;

      const doc = new jsPDF({ orientation: "landscape" });

      // Header
      doc.setFontSize(18);
      doc.setTextColor(185, 28, 28); // #b91c1c
      doc.text("Maxi Massas", 14, 18);

      doc.setFontSize(12);
      doc.setTextColor(83, 67, 67); // #4a3d3d
      doc.text(textoPdf(title || filename), 14, 26);

      doc.setFontSize(9);
      doc.setTextColor(150, 150, 150);
      doc.text(`Gerado em ${new Date().toLocaleDateString("pt-BR")}`, 14, 32);

      // Tabela (montarTabelaPdf): texto pelo textoPdf (emoji no nome do cliente quebrava a célula inteira),
      // linhas de total (`__resumo`) no rodapé, em negrito, só na última página, e só as colunas do PDF
      // (`pdf: false` fica no Excel: a de vendas tem 8 das 21 do Excel). 16/12/2026.
      const { cols, head, body, foot, columnStyles, larga } = montarTabelaPdf((await dadosDoClique()).data, columns);

      autoTable(doc, {
        startY: 38,
        head,
        body,
        foot,
        showFoot: "lastPage",
        styles: { fontSize: larga ? 8 : 9, cellPadding: larga ? 1.6 : 2 },
        headStyles: {
          fillColor: [185, 28, 28],
          textColor: 255,
          fontStyle: "bold",
        },
        footStyles: { fillColor: [243, 238, 238], textColor: [40, 40, 40], fontStyle: "bold" },
        alternateRowStyles: { fillColor: [251, 249, 250] },
        margin: { left: 14, right: 14 },
        rowPageBreak: "avoid",
        columnStyles,
        // número à direita (soma de olho, como no Excel), com o título da coluna em cima dele
        didParseCell: (cell) => {
          if (cell.cell.colSpan > 1) return;
          if (COLUNA_NUMERICA.has(cols[cell.column.index]?.type)) cell.cell.styles.halign = "right";
        },
      });

      doc.save(`${filename}.pdf`);
      toast.success("PDF exportado com sucesso!");
      registrarEvento(evento, "pdf");
    } catch (err) {
      console.error("Erro ao exportar PDF:", err);
      toast.error("Erro ao exportar PDF.");
    }
  });

  if (!data || data.length === 0) return null;

  if (compacto) {
    return (
      <MaisAcoesMenu
        rotulo="Baixar a lista"
        icone={ocupado ? "progress_activity" : "download"}
        className={ocupado ? "[&_span]:animate-spin" : ""}
        actions={[
          { label: "Excel", icon: "download", onClick: handleExcel, disabled: ocupado },
          { label: "PDF", icon: "picture_as_pdf", onClick: handlePdf, disabled: ocupado },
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
