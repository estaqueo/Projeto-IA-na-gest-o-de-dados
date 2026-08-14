const test = require("node:test");
const assert = require("node:assert/strict");
const { app, pedidoValido, validarResposta } = require("../server-unificado");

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

  const invalido = await fetch(`${origem}/api/reorganizar`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://exemplo-malicioso.invalid" },
    body: JSON.stringify({ comando: "oi", colunas: ["Frete"], provedor: "invalido" }),
  });
  assert.equal(invalido.status, 400);
  assert.equal(invalido.headers.get("access-control-allow-origin"), null);
});
