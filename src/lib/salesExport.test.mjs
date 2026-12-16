// node src/lib/salesExport.test.mjs — planilha de vendas (S6.3): número como número, data
// como data, hora de Brasília e nº/cliente/telefone vindos da própria venda.
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { buildSalesExportRows, produtosPorVenda, textoProdutos, SALES_EXPORT_COLUMNS, SALES_EXPORT_QUERY_COLUMNS } from "./salesExport.js";
import { buildExportWorksheet, buildExportWorkbook, colunasDoPdf, nomeArquivo, pdfSemQuebra, textoPdf } from "./exportSheet.js";
import { SALE_PNL_COLUMNS } from "../entities/columns.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const sales = [
  {
    id: "a",
    sale_date: "2026-09-05",
    // 23:30 em Brasília = 02:30 UTC do dia seguinte
    created_at: "2026-09-06T02:30:00Z",
    sale_number: 42,
    contact_id: null,
    customer_name: "Cliente Ficticio",
    contact_phone: "11999990000",
    payment_method: "pix",
    value: "100.50",
    discount_amount: "10",
    delivery_fee: "8.4",
    payment_confirmed: false,
    delivery_method: "delivery",
    observacoes: "=HYPERLINK(1)",
  },
  {
    id: "b",
    sale_date: "2026-09-01",
    created_at: "2026-09-01T12:05:00Z",
    sale_number: null,
    contact_id: "c1",
    customer_name: "Nome Antigo",
    value: 50,
    discount_amount: 0,
    delivery_fee: 0,
    payment_confirmed: true,
    delivery_method: "pickup",
  },
];
const contacts = { c1: { id: "c1", nome: "Contato Vivo", telefone: "11888887777" } };

const rows = buildSalesExportRows(sales, contacts, { includeTotalsRow: true });

test("linha guarda número e data crus", () => {
  const r = rows[0];
  assert.equal(r.value, 100.5);
  assert.equal(r.net_value, 98.9);
  assert.ok(r.sale_date instanceof Date);
  assert.equal(r.sale_date.getFullYear(), 2026);
  assert.equal(r.sale_date.getMonth(), 8);
  assert.equal(r.sale_date.getDate(), 5, "DATE puro não pode voltar um dia pelo fuso");
  assert.equal(r.sale_number, 42);
});

test("hora do lançamento em Brasília, não no fuso do aparelho", () => {
  const col = SALES_EXPORT_COLUMNS.find((c) => c.key === "hora");
  assert.equal(col.header, "Hora do lançamento");
  assert.equal(col.format(rows[0].hora), "23:30");
  assert.equal(col.format(rows[1].hora), "09:05");
});

test("nº, cliente e telefone da venda quando não há contato carregado", () => {
  assert.equal(rows[0].customer, "Cliente Ficticio");
  assert.equal(rows[0].phone, "11999990000");
  assert.equal(rows[1].customer, "Contato Vivo", "contato vivo ganha do snapshot");
  assert.equal(rows[1].sale_number, null);
});

test("status e fórmula anti-injeção", () => {
  assert.equal(rows[0].status, "A receber");
  assert.equal(rows[1].status, "Recebido");
  assert.ok(!String(rows[0].observacoes).startsWith("="));
});

test("total da venda, já recebido e falta receber (16/12/2026: o \"Valor Recebido\" somava o a receber)", () => {
  const col = SALES_EXPORT_COLUMNS.find((c) => c.key === "net_value");
  assert.equal(col.header, "Total da venda (R$)");
  const [t, ja, falta] = rows.slice(-3);
  assert.equal(t.customer, "TOTAL");
  assert.equal(t.net_value, 148.9);
  assert.equal(t.sale_date, null);
  assert.equal(ja.customer, "Já recebido");
  assert.equal(ja.net_value, 50); // a venda b, recebida
  assert.equal(falta.customer, "Falta receber");
  assert.equal(falta.net_value, 98.9); // a venda a, a receber
  assert.ok([t, ja, falta].every((r) => r.__resumo === true), "resumo fica fora do filtro");
  assert.ok(rows.slice(0, -3).every((r) => !r.__resumo));
});

test("a consulta traz as colunas que o export usa", () => {
  // o Resultado pede `id, sale_date, ${SALE_PNL_COLUMNS}, contact_id, source, net_value, ${SALES_EXPORT_QUERY_COLUMNS}`
  const pedidas = new Set(`id, sale_date, ${SALE_PNL_COLUMNS}, contact_id, source, net_value, ${SALES_EXPORT_QUERY_COLUMNS}`.split(",").map((c) => c.trim()));
  const usadas = "sale_number customer_name contact_phone created_at payment_confirmed confirmed_at payment_method payment_method_2 payment_value_2 delivery_method observacoes source value discount_amount delivery_fee card_fee_amount fee_passed_to_customer discount_type discount_input desconto_origem desconto_codigo credito_usado";
  for (const c of usadas.split(" ")) assert.ok(pedidas.has(c), `a consulta do Resultado não traz ${c}`);
  const lista = SALES_EXPORT_QUERY_COLUMNS.split(",").map((c) => c.trim());
  assert.equal(new Set(lista).size, lista.length, "coluna repetida no select");
  for (const c of lista) assert.ok(!`${SALE_PNL_COLUMNS}, id, sale_date, contact_id, source, net_value`.split(",").map((x) => x.trim()).includes(c), `${c} já vem no select do Resultado`);
});

test("o arquivo .xlsx tem célula de número, data e hora (lido de volta)", () => {
  const ws = buildExportWorksheet(XLSX, rows, SALES_EXPORT_COLUMNS);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Dados");
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const back = XLSX.read(buf, { type: "array", cellDates: true, cellNF: true });
  const sh = back.Sheets.Dados;
  const doExcel = SALES_EXPORT_COLUMNS.filter((c) => c.excel !== false);
  const col = (key) => doExcel.findIndex((c) => c.key === key);
  const at = (r, key) => sh[XLSX.utils.encode_cell({ r, c: col(key) })];

  assert.equal(at(0, "hora").v, "Hora do lançamento");
  const money = at(1, "net_value");
  assert.equal(money.t, "n");
  assert.equal(money.v, 98.9);
  assert.equal(money.z, "#,##0.00");
  const date = at(1, "sale_date");
  assert.equal(date.t, "d");
  assert.equal(date.v.getUTCDate() === 5 || date.v.getDate() === 5, true);
  assert.equal(at(1, "sale_number").t, "n");
  assert.notEqual(at(1, "hora").t, "s", "hora é célula de hora, não texto");
  assert.equal(at(1, "phone").t, "s", "telefone segue texto (zero à esquerda)");
  // linha em branco e o resumo embaixo, fora do filtro (o filtro pega cabeçalho + 2 vendas)
  assert.equal(at(3, "net_value"), undefined);
  assert.equal(at(4, "customer").v, "TOTAL");
  assert.equal(at(4, "sale_date"), undefined);
  assert.equal(at(4, "net_value").v, 148.9);
  assert.equal(at(6, "customer").v, "Falta receber");
  assert.equal(at(6, "net_value").v, 98.9);
  // 22 colunas no Excel (A a V): o filtro pega o cabeçalho e as 2 vendas
  assert.equal(sh["!autofilter"]?.ref, "A1:V3");
  // o TOTAL soma com SUBTOTAL (acompanha o filtro); "Já recebido" e "Falta receber" ficam fixos
  const L = XLSX.utils.encode_col(col("net_value"));
  assert.equal(at(4, "net_value").f, `SUBTOTAL(109,${L}2:${L}3)`);
  assert.equal(at(4, "value").f, `SUBTOTAL(109,${XLSX.utils.encode_col(col("value"))}2:${XLSX.utils.encode_col(col("value"))}3)`);
  assert.equal(at(4, "sale_number"), undefined, "Nº do pedido não soma");
  assert.equal(at(5, "net_value").f, undefined);
  assert.equal(at(6, "net_value").f, undefined);
});

test("a data gravada no arquivo é o dia da venda, sem voltar pelo fuso de 1899", () => {
  // 16/12/2026: o xlsx convertia o Date pelo fuso de 1899 (São Paulo -3:06:28) e o 05/09 ia como
  // 04/09 23:59:32. O número de série tem de ser inteiro: 05/09/2026 = 46270, 01/09/2026 = 46266.
  const ws = buildExportWorksheet(XLSX, rows, SALES_EXPORT_COLUMNS);
  const c = SALES_EXPORT_COLUMNS.filter((x) => x.excel !== false).findIndex((x) => x.key === "sale_date");
  assert.equal(ws[XLSX.utils.encode_cell({ r: 1, c })].v, 46270);
  assert.equal(ws[XLSX.utils.encode_cell({ r: 2, c })].v, 46266);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Dados");
  const cru = XLSX.read(XLSX.write(wb, { bookType: "xlsx", type: "array" }), { type: "array" }).Sheets.Dados;
  assert.equal(cru[XLSX.utils.encode_cell({ r: 1, c })].v, 46270, "o arquivo guarda o dia inteiro");
  assert.equal(cru[XLSX.utils.encode_cell({ r: 1, c })].w, "05/09/2026");
});

test("PDF: emoji sai do texto; acento, Nº e travessão ficam (16/12/2026)", () => {
  assert.equal(textoPdf("Maria 🍝😊 Silva"), "Maria Silva");
  assert.equal(textoPdf("Conceição — Nº 5 ºª “ok” …"), "Conceição — Nº 5 ºª “ok” …");
  assert.equal(textoPdf("❤️❤️"), "-", "nome só de emoji não some da linha");
  assert.equal(textoPdf(""), "");
  assert.equal(textoPdf(null), "");
  assert.equal(textoPdf("Joa\u0303o"), "João", "acento separado vira a letra acentuada");
  assert.equal(textoPdf("linha 1 \n linha 2"), "linha 1\nlinha 2");
});

test("Excel: forma e valor de cada pagamento, taxa e quem pagou, origem do desconto, quem lançou e quando recebeu (16/12/2026)", () => {
  const vendas = [
    // em 2 formas, com taxa do cartão paga pela unidade, desconto de cupom + crédito do cliente, recebida
    {
      id: "d1", sale_date: "2026-12-10", created_at: "2026-12-10T15:00:00Z", sale_number: 7, customer_name: "Ana",
      payment_method: "pix", payment_method_2: "credit", payment_value_2: 76.6,
      value: 180, discount_amount: 25, delivery_fee: 6.6, card_fee_amount: 3.83, fee_passed_to_customer: false,
      desconto_origem: "cupom", desconto_codigo: "MAXI10", credito_usado: 20,
      payment_confirmed: true, confirmed_at: "2026-12-11T01:15:00Z", source: "manual",
    },
    // do robô, uma forma só, taxa paga pelo cliente, a receber (confirmed_at velho não vale)
    {
      id: "d2", sale_date: "2026-12-12", created_at: "2026-12-12T13:00:00Z", sale_number: 8, customer_name: "Bia",
      payment_method: "credit", value: 100, discount_amount: 10, delivery_fee: 0,
      discount_type: "percent", discount_input: 10, desconto_origem: "promocao",
      card_fee_amount: 4.5, fee_passed_to_customer: true, payment_confirmed: false, confirmed_at: "2026-12-12T14:00:00Z", source: "bot",
    },
    // à mão, dinheiro, sem taxa nem desconto
    { id: "d3", sale_date: "2026-12-13", created_at: "2026-12-13T12:00:00Z", sale_number: 9, customer_name: "Caio", payment_method: "cash", value: 50, discount_amount: 0, delivery_fee: 0, payment_confirmed: true, confirmed_at: "2026-12-13T12:00:00Z" },
  ];
  const [a, b, c, total] = buildSalesExportRows(vendas, {}, { includeTotalsRow: true });
  // 180 - 25 + 6,6 = 161,60: PIX 85,00 + Crédito 76,60
  assert.equal(a.net_value, 161.6);
  assert.equal(a.forma_1, "PIX");
  assert.equal(a.valor_1, 85);
  assert.equal(a.forma_2, "Crédito");
  assert.equal(a.valor_2, 76.6);
  assert.equal(a.payment_method, "PIX R$ 85,00 + Crédito R$ 76,60", "o PDF segue com o texto");
  assert.equal(a.card_fee, 3.83);
  assert.equal(a.taxa_paga_por, "Unidade");
  assert.equal(a.desconto_origem, "Cupom MAXI10 R$ 5,00 + Crédito do cliente R$ 20,00");
  assert.equal(a.quem_lancou, "À mão");
  // 01:15 UTC do dia 11 = 22:15 do dia 10 em Brasília
  assert.equal(a.recebido_em.getDate(), 10);
  assert.equal(a.recebido_em.getHours(), 22);
  assert.equal(a.recebido_em.getMinutes(), 15);
  // uma forma só: o total inteiro nela
  assert.equal(b.forma_1, "Crédito");
  assert.equal(b.valor_1, 90);
  assert.equal(b.forma_2, "");
  assert.equal(b.valor_2, null);
  assert.equal(b.taxa_paga_por, "Cliente");
  assert.equal(b.desconto_origem, "Promoção (10%)");
  assert.equal(b.quem_lancou, "Robô");
  assert.equal(b.recebido_em, null, "a receber não tem data de recebido");
  assert.equal(c.card_fee, null);
  assert.equal(c.taxa_paga_por, "");
  assert.equal(c.desconto_origem, "");
  assert.equal(c.forma_1, "Dinheiro");
  assert.equal(c.valor_1, 50);
  // TOTAL soma a taxa das duas (a do cliente também: é a coluna); as formas não somam
  assert.equal(total.card_fee, 8.33);
  assert.equal(total.valor_1, null);
  assert.equal(total.__soma, true);

  // no arquivo: data e hora do recebido como data, valor como número
  const ws = buildExportWorksheet(XLSX, buildSalesExportRows(vendas, {}, { includeTotalsRow: true }), SALES_EXPORT_COLUMNS);
  const doExcel = SALES_EXPORT_COLUMNS.filter((x) => x.excel !== false);
  const at = (r, k) => ws[XLSX.utils.encode_cell({ r, c: doExcel.findIndex((x) => x.key === k) })];
  assert.equal(at(1, "recebido_em").z, "dd/mm/yyyy hh:mm");
  assert.ok(Math.abs(at(1, "recebido_em").v - (46366 + 22.25 / 24)) < 1e-9, `22:15 de 10/12/2026, veio ${at(1, "recebido_em").v}`);
  assert.equal(at(1, "valor_2").v, 76.6);
  assert.equal(at(2, "valor_2"), undefined);
  assert.equal(at(5, "card_fee").f, `SUBTOTAL(109,${XLSX.utils.encode_col(doExcel.findIndex((x) => x.key === "card_fee"))}2:${XLSX.utils.encode_col(doExcel.findIndex((x) => x.key === "card_fee"))}4)`);
});

test("PDF de vendas: só as 9 colunas que cabem na folha; Excel sem o texto do pagamento (16/12/2026)", () => {
  assert.deepEqual(colunasDoPdf(SALES_EXPORT_COLUMNS).map((c) => c.header), [
    "Data", "Nº do pedido", "Cliente", "Produtos", "Pagamento", "Desconto (R$)", "Frete (R$)", "Total da venda (R$)", "Status",
  ]);
  const doExcel = SALES_EXPORT_COLUMNS.filter((c) => c.excel !== false).map((c) => c.key);
  assert.ok(!doExcel.includes("payment_method"));
  assert.equal(doExcel.length, 22);
  // não quebra no meio: data, número e Status; quebra: Cliente e Pagamento
  const pdf = colunasDoPdf(SALES_EXPORT_COLUMNS);
  assert.deepEqual(pdf.filter(pdfSemQuebra).map((c) => c.key), ["sale_date", "sale_number", "discount_amount", "delivery_fee", "net_value", "status"]);
});

test("nome do arquivo: sem acento, com a unidade, partes vazias puladas", () => {
  assert.equal(nomeArquivo("vendas", "Itápolis Centro", "2026-12"), "vendas_itapolis-centro_2026-12");
  assert.equal(nomeArquivo("vendas", "", "Dez/2026", null, "2026-12-16"), "vendas_dez-2026_2026-12-16");
  assert.equal(nomeArquivo("despesas", "São José do Rio Preto (Centro)", "2026-12-01 a 2026-12-15"), "despesas_sao-jose-do-rio-preto-centro_2026-12-01-a-2026-12-15");
});

test("arquivo com várias abas, na ordem e com nome válido", () => {
  const wb = buildExportWorkbook(XLSX, [
    { nome: "Resumo", data: [{ a: "x" }], columns: [{ key: "a", header: "A", type: "text" }], filtro: false, titulo: "Resultado" },
    { nome: "Vendas", data: rows, columns: SALES_EXPORT_COLUMNS },
    { nome: "Vendas", data: [], columns: SALES_EXPORT_COLUMNS },
    { nome: "Despesas: dez/2026 [x]", data: [], columns: [{ key: "a", header: "A" }] },
  ]);
  assert.deepEqual(wb.SheetNames, ["Resumo", "Vendas", "Vendas (2)", "Despesas dez 2026 x"]);
  const resumo = wb.Sheets.Resumo;
  assert.equal(resumo.A1.v, "Resultado");
  assert.equal(resumo.A3.v, "A", "cabeçalho depois do título e de uma linha em branco");
  assert.equal(resumo.A4.v, "x");
  assert.equal(resumo["!autofilter"], undefined);
  assert.equal(wb.Sheets.Vendas["!autofilter"].ref, "A1:V3");
  assert.equal(wb.Sheets["Vendas (2)"].A1.v, "Data", "aba sem venda fica só com o cabeçalho");
  // abre de volta (o arquivo é válido)
  const back = XLSX.read(XLSX.write(wb, { bookType: "xlsx", type: "array" }), { type: "array" });
  assert.equal(back.SheetNames.length, 4);
});

test("coluna sem type continua como texto do format (compatível)", () => {
  const ws = buildExportWorksheet(XLSX, [{ a: 1.5 }], [{ key: "a", header: "A", format: (v) => `x${v}` }]);
  assert.equal(ws.A2.v, "x1.5");
});

test("produtos da venda: soma o mesmo produto, mantém a ordem e vai na linha certa (Suzano 16/12/2026)", () => {
  const itens = [
    { sale_id: "v1", product_name: "Lasanha 4 Queijos", quantity: 1 },
    { sale_id: "v1", product_name: "Molho Branco", quantity: 2 },
    { sale_id: "v1", product_name: "Lasanha 4 Queijos", quantity: 1 },
    { sale_id: "v2", product_name: "Nhoque", quantity: 1.5 },
    { sale_id: null, product_name: "Solto", quantity: 9 },
  ];
  assert.equal(textoProdutos(itens.filter((i) => i.sale_id === "v1")), "2x Lasanha 4 Queijos, 2x Molho Branco");
  const mapa = produtosPorVenda(itens);
  assert.deepEqual(mapa, { v1: "2x Lasanha 4 Queijos, 2x Molho Branco", v2: "1,5x Nhoque" });
  const rows = buildSalesExportRows([{ id: "v1", sale_date: "2026-12-10", value: 10 }, { id: "v3", sale_date: "2026-12-10", value: 5 }], {}, { includeTotalsRow: true, produtosPorVenda: mapa });
  assert.equal(rows[0].produtos, "2x Lasanha 4 Queijos, 2x Molho Branco");
  assert.equal(rows[1].produtos, "", "venda sem item = vazio");
  assert.equal(buildSalesExportRows([{ id: "v1", sale_date: "2026-12-10", value: 10 }])[0].produtos, "", "sem mapa = vazio");
});

console.log(`\n${passed} testes ok`);
