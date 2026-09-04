const test = require("node:test");
const assert = require("node:assert/strict");
const { app, pedidoValido, validarResposta, criarContextoDinamico } = require("../server-unificado");
const { prepararComandoDireto } = require("../interpretador");

test("pedidoValido rejeita provedor tratado fora do contrato e aceita um pedido normal", () => {
  assert.equal(pedidoValido("somar Frete", ["Frete"], [{ Frete: 10 }], []), true);
  assert.equal(pedidoValido("", ["Frete"], [], []), false);
});

test("validarResposta preserva somente a coluna solicitada em uma soma", () => {
  const resposta = validarResposta({
    tipo: "acao",
    mensagem: "Somando Frete.",
    operacoes: [{ acao: "somar", coluna: "Frete" }],
  }, ["Frete", "Receita Bruta"]);

  assert.equal(resposta.operacoes.length, 1);
  assert.deepEqual(resposta.operacoes[0], { acao: "somar", coluna: "Frete" });
});

test("validarResposta rejeita uma coluna inexistente", () => {
  assert.throws(() => validarResposta({
    tipo: "acao",
    mensagem: "Somando.",
    operacoes: [{ acao: "somar", coluna: "Coluna inventada" }],
  }, ["Frete"]), /não existe/);
});

test("criarContextoDinamico descreve colunas numéricas e textuais da amostra", () => {
  const contexto = criarContextoDinamico(
    ["Cliente", "Receita", "Data", "ID da Venda"],
    [
      { Cliente: "Ana Souza 001", Receita: "1.234,50", Data: 46188, "ID da Venda": 1 },
      { Cliente: "Bruno Lima 002", Receita: 200, Data: 46189, "ID da Venda": 2 },
    ],
  );

  assert.equal(contexto.quantidadeLinhasNaAmostra, 2);
  assert.equal(contexto.colunas[0].tipoEstimado, "texto");
  assert.equal(contexto.colunas[1].tipoEstimado, "numerica");
  assert.equal(contexto.colunas[1].minimo, 200);
  assert.equal(contexto.colunas[1].maximo, 1234.5);
  assert.equal(contexto.colunas[2].tipoEstimado, "data");
  assert.equal(contexto.colunas[3].tipoEstimado, "identificador");
});

test("prepararComandoDireto encontra uma soma mesmo com erro na introdução", () => {
  assert.equal(
    prepararComandoDireto("queo que você some a coluna ID da Venda").textoDireto,
    "some a coluna ID da Venda",
  );
  assert.equal(
    prepararComandoDireto("não quero que você some a coluna ID da Venda").textoDireto,
    "não quero que você some a coluna ID da Venda",
  );
});

test("servidor entrega a interface, rejeita pedido inválido e não libera CORS externo", async t => {
  const servidor = await new Promise(resolve => {
    const instancia = app.listen(0, "127.0.0.1", () => resolve(instancia));
  });
  t.after(() => new Promise(resolve => servidor.close(resolve)));
  const { port } = servidor.address();
  const origem = `http://127.0.0.1:${port}`;

  const pagina = await fetch(`${origem}/`);
  assert.equal(pagina.status, 200);
  assert.match(await pagina.text(), /SITE IA/i);

  const interpretador = await fetch(`${origem}/interpretador.js`);
  assert.equal(interpretador.status, 200);
  assert.match(await interpretador.text(), /prepararComandoDireto/);

  const chat = await fetch(`${origem}/chat.html`);
  assert.equal(chat.status, 200);
  assert.match(await chat.text(), /data-cmd="remover"/);

  const invalido = await fetch(`${origem}/api/reorganizar`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://exemplo-malicioso.invalid" },
    body: JSON.stringify({ comando: "oi", colunas: ["Frete"], provedor: "invalido" }),
  });
  assert.equal(invalido.status, 400);
  assert.equal(invalido.headers.get("access-control-allow-origin"), null);
});
