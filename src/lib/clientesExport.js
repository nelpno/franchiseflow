// Planilha de Meus Clientes (24/12/2026). Antes era um CSV separado por vírgula, que o Excel em português
// abre inteiro numa coluna só, com valor e data como texto. Agora sai pelo <ExportButtons>, como as outras.
import { formatExportDate, formatExportMoney, dataHoraBR } from "./salesExport.js";
import { sanitizeCSVCell } from "./csvSanitize.js";
import { formatPhone } from "./whatsappUtils.js";
import { marcaDoCliente } from "./customerActions.js";

const formatText = (v) => (v == null ? "" : String(v));
const formatInt = (v) => (typeof v === "number" && Number.isFinite(v) ? String(v) : "");

/** Só o dia (sem a hora): a coluna é de data e o filtro do Excel agrupa por dia. */
const dia = (iso) => {
  const d = dataHoraBR(iso);
  return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null;
};

export const CLIENTES_EXPORT_COLUMNS = [
  { key: "nome", header: "Cliente", type: "text", format: formatText },
  { key: "telefone", header: "Telefone", type: "text", format: formatText, semQuebra: true },
  { key: "tipo", header: "Tipo", type: "text", format: formatText, semQuebra: true },
  { key: "compras", header: "Compras", type: "int", format: formatInt },
  { key: "total", header: "Total comprado (R$)", type: "brl", format: formatExportMoney },
  { key: "ultima_compra", header: "Última compra", type: "date", format: formatExportDate },
  { key: "bairro", header: "Bairro", type: "text", format: formatText },
  { key: "endereco", header: "Endereço", type: "text", format: formatText, pdf: false },
  { key: "ultimo_contato", header: "Último contato", type: "date", format: formatExportDate, pdf: false },
  { key: "cliente_desde", header: "Cadastrado em", type: "date", format: formatExportDate, pdf: false },
  { key: "origem", header: "Quem cadastrou", type: "text", format: formatText, pdf: false },
  { key: "nao_chamar", header: "Não chamar", type: "text", format: formatText, pdf: false },
  { key: "observacoes", header: "Observações", type: "text", format: formatText, pdf: false },
];

export function buildClientesExportRows(contatos) {
  return (contatos || []).map((c) => ({
    nome: sanitizeCSVCell(c.nome || c.customer_name || ""),
    telefone: sanitizeCSVCell(c.telefone ? formatPhone(c.telefone) : ""),
    tipo: marcaDoCliente(c.purchase_count).label,
    compras: Number(c.purchase_count) || 0,
    total: Math.round((Number(c.total_spent) || 0) * 100) / 100,
    ultima_compra: dia(c.last_purchase_at),
    bairro: sanitizeCSVCell(c.bairro || ""),
    endereco: sanitizeCSVCell(c.endereco || ""),
    ultimo_contato: dia(c.last_contact_at),
    cliente_desde: dia(c.created_at),
    origem: c.source === "bot" ? "Robô" : "Unidade",
    nao_chamar: c.do_not_contact_at ? "Sim" : "",
    observacoes: sanitizeCSVCell(c.notas || ""),
  }));
}
