// node src/lib/menuApp.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { menuPara, itemAtivo, tituloDaRota, entradaDe, rotuloDoPapel, ehEquipe } from "./menuApp.js";

const nomes = (itens) => itens.map((i) => i.titulo);
const todos = (m) => m.grupos.flatMap((g) => g.itens);
const grupo = (m, titulo) => nomes(m.grupos.find((g) => g.titulo === titulo)?.itens ?? []);

let n = 0;
const teste = (nome, fn) => { fn(); n++; console.log("ok", nome); };

teste("dono: um grupo só, na ordem do uso, e barra", () => {
  const m = menuPara({ role: "admin" });
  assert.deepEqual(nomes(m.grupos[0].itens), ["Hoje", "Pedidos", "Unidades", "Mural do CS", "Canais de venda", "Financeiro", "Marketing"]);
  assert.equal(m.grupos.length, 1); // Cadastro e Robôs abrem pela ficha da unidade
  assert.deepEqual(nomes(m.barra), ["Hoje", "Pedidos", "Unidades", "Mural do CS"]);
  assert.deepEqual(nomes(m.rodape), ["Ajuda"]);
  assert.equal(m.barra[1].contador, "pedidos_para_confirmar");
});

teste("manager e customer_success começam no Mural", () => {
  const g = menuPara({ role: "manager" });
  assert.deepEqual(nomes(g.grupos[0].itens), ["Mural do CS", "Unidades", "Canais de venda", "Hoje", "Financeiro", "Pedidos", "Marketing"]);
  assert.deepEqual(nomes(g.barra), ["Mural do CS", "Unidades", "Hoje", "Pedidos"]);
  const cs = menuPara({ role: "customer_success" });
  assert.deepEqual(nomes(todos(cs)), ["Mural do CS", "Unidades", "Canais de venda", "Hoje"]);
  assert.deepEqual(nomes(cs.barra), ["Mural do CS", "Unidades", "Hoje"]);
});

teste("equipe não vê telas de franqueada no menu", () => {
  for (const role of ["admin", "manager", "customer_success"]) {
    const lista = nomes(todos(menuPara({ role, trilhaAtiva: true, cardapioDigital: true })));
    for (const fora of ["Vendas", "Gestão", "Meus Clientes", "Cardápio digital", "Primeiros passos", "Meu robô"]) {
      assert.ok(!lista.includes(fora), `${role} não deveria ver ${fora}`);
    }
  }
});

teste("franqueada: três grupos, cardápio pela chave, trilha no topo", () => {
  const m = menuPara({ role: "franchisee", cardapioDigital: true });
  assert.deepEqual(m.grupos.map((g) => g.titulo), ["Dia a dia", "Vender mais", "Minha conta"]);
  assert.deepEqual(grupo(m, "Dia a dia"), ["Início", "Vendas", "Meus Clientes", "Estoque", "Gestão"]);
  assert.deepEqual(grupo(m, "Vender mais"), ["Cardápio digital", "Meu robô", "Marketing"]);
  assert.deepEqual(grupo(m, "Minha conta"), ["Pagamentos", "Ajuda"]);
  assert.deepEqual(nomes(m.barra), ["Início", "Vendas", "Nova venda", "Estoque"]);
  assert.deepEqual(grupo(menuPara({ role: "franchisee" }), "Vender mais"), ["Meu robô", "Marketing"]);
  const comTrilha = menuPara({ role: "franchisee", trilhaAtiva: true });
  assert.equal(comTrilha.grupos[0].titulo, null);
  assert.deepEqual(nomes(comTrilha.grupos[0].itens), ["Primeiros passos"]);
});

teste("Mais do celular não repete a barra e não deixa grupo vazio", () => {
  for (const role of ["admin", "manager", "customer_success", "franchisee"]) {
    const m = menuPara({ role, celular: true, cardapioDigital: true });
    const naBarra = new Set(m.barra.map((i) => i.id));
    assert.ok(todos(m).every((i) => !naBarra.has(i.id)), role);
    assert.ok(m.grupos.every((g) => g.itens.length > 0), role);
  }
  assert.deepEqual(nomes(todos(menuPara({ role: "customer_success", celular: true }))), ["Canais de venda"]);
  assert.deepEqual(grupo(menuPara({ role: "franchisee", celular: true }), "Dia a dia"), ["Meus Clientes", "Gestão"]);
});

teste("ativo: Estoque só nas abas dele, Gestão nas outras", () => {
  const itens = todos(menuPara({ role: "franchisee" }));
  const acesos = (pathname, search = "") => nomes(itens.filter((i) => itemAtivo(i, { pathname, search })));
  assert.deepEqual(acesos("/Gestao", "?tab=estoque"), ["Estoque"]);
  assert.deepEqual(acesos("/Gestao", "?tab=reposicao"), ["Estoque"]);
  assert.deepEqual(acesos("/Gestao", "?tab=resultado"), ["Gestão"]);
  assert.deepEqual(acesos("/Gestao"), ["Gestão"]);
  assert.deepEqual(acesos("/"), ["Início"]);
  assert.deepEqual(acesos("/dashboard"), ["Início"]);
  assert.deepEqual(acesos("/Vendas", "?action=nova-venda"), ["Vendas"]);
  assert.deepEqual(acesos("/FranchiseSettings"), ["Meu robô"]);
});

teste("ativo: um item por tela em todo menu", () => {
  for (const role of ["admin", "manager", "customer_success", "franchisee"]) {
    const m = menuPara({ role, trilhaAtiva: true, cardapioDigital: true });
    const itens = [...todos(m), ...m.rodape];
    for (const item of itens) {
      const [pathname, q] = item.url.split("?");
      const acesos = itens.filter((i) => itemAtivo(i, { pathname, search: q ? `?${q}` : "" }));
      assert.deepEqual(nomes(acesos), [item.titulo], `${role} ${item.url}`);
    }
  }
});

teste("ficha, robô e trilha acendem Unidades e têm título próprio", () => {
  const itens = todos(menuPara({ role: "admin" }));
  assert.deepEqual(nomes(itens.filter((i) => itemAtivo(i, { pathname: "/Unidade", search: "?evo=x" }))), ["Unidades"]);
  for (const pathname of ["/FranchiseSettings", "/Onboarding"]) assert.deepEqual(nomes(itens.filter((i) => itemAtivo(i, { pathname }))), ["Unidades"]);
  assert.equal(tituloDaRota({ pathname: "/FranchiseSettings" }, "admin"), "Robô da unidade");
  assert.equal(tituloDaRota({ pathname: "/FranchiseSettings" }, "franchisee"), "Meu robô");
  assert.equal(tituloDaRota({ pathname: "/Onboarding" }, "admin"), "Primeiros passos");
  assert.equal(tituloDaRota({ pathname: "/Unidade" }, "admin"), "Ficha da unidade");
  assert.equal(tituloDaRota({ pathname: "/" }, "admin"), "Hoje");
  assert.equal(tituloDaRota({ pathname: "/" }, "franchisee"), "Início");
  assert.equal(tituloDaRota({ pathname: "/Vendas" }, "admin"), "Vendas");
});

teste("toda rota registrada tem nome em português", () => {
  const paginas = fs.readFileSync(new URL("../pages.config.js", import.meta.url), "utf8")
    .split("const ROTAS = [").at(-1).split("]")[0];
  const rotas = [...paginas.matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.ok(rotas.length > 10);
  for (const rota of rotas) {
    for (const role of ["admin", "franchisee"]) {
      const titulo = tituloDaRota({ pathname: `/${rota}` }, role);
      assert.ok(titulo !== "Maxi Massas", `sem título: /${rota}`);
    }
  }
});

teste("entrada: só quem acompanha as unidades cai no Mural", () => {
  assert.equal(entradaDe("manager", { search: "", hash: "" }), "/CustomerSuccess");
  assert.equal(entradaDe("customer_success", {}), "/CustomerSuccess");
  assert.equal(entradaDe("manager", { search: "?cartao=1" }), null);
  assert.equal(entradaDe("manager", { hash: "#access_token=x" }), null);
  assert.equal(entradaDe("admin", {}), null);
  assert.equal(entradaDe("franchisee", {}), null);
  assert.equal(entradaDe(undefined), null);
});

teste("rodapé por papel", () => {
  assert.equal(rotuloDoPapel("admin"), "Administração");
  assert.equal(rotuloDoPapel("manager"), "Acompanhamento das unidades");
  assert.equal(rotuloDoPapel("customer_success"), "Acompanhamento das unidades");
  assert.equal(rotuloDoPapel("franchisee"), null);
  assert.equal(ehEquipe("franchisee"), false);
});

console.log(`${n} testes ok`);
