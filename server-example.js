/* Backend OpenAI do SITE IA. A chave fica somente no servidor. */
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const OpenAI = require("openai");

const app = express();
const PORTA = Number(process.env.PORT || 3000);
const MODELO = process.env.OPENAI_MODEL || "gpt-5.4-nano";

app.use(cors({ origin: true }));
app.use(express.json({ limit: "256kb" }));

if (!process.env.OPENAI_API_KEY) {
  console.error("Defina OPENAI_API_KEY no arquivo .env antes de iniciar.");
  process.exit(1);
}

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const esquemaAcao = {
  type: "object",
  additionalProperties: false,
  properties: {
    acao: { type: "string", enum: ["ordenar", "filtrar", "renomear", "remover", "erro"] },
    coluna: { anyOf: [{ type: "string" }, { type: "null" }] },
    ordem: { anyOf: [{ type: "string", enum: ["asc", "desc"] }, { type: "null" }] },
    valor: {
      anyOf: [
        { type: "string" },
        { type: "number" },
        { type: "boolean" },
        { type: "null" },
      ],
    },
    novoNome: { anyOf: [{ type: "string" }, { type: "null" }] },
    motivo: { anyOf: [{ type: "string" }, { type: "null" }] },
  },
  required: ["acao", "coluna", "ordem", "valor", "novoNome", "motivo"],
};

function pedidoValido(comando, colunas, amostra) {
  return typeof comando === "string"
    && comando.trim().length > 0
    && comando.length <= 1000
    && Array.isArray(colunas)
    && colunas.length > 0
    && colunas.length <= 200
    && colunas.every(coluna => typeof coluna === "string" && coluna.length <= 200)
    && (amostra === undefined || Array.isArray(amostra));
}

app.get("/api/saude", (_req, res) => res.json({ ok: true, modelo: MODELO }));

app.post("/api/reorganizar", async (req, res) => {
  const { comando, colunas, amostra = [] } = req.body || {};
  if (!pedidoValido(comando, colunas, amostra)) {
    return res.status(400).json({ acao: "erro", motivo: "Pedido inválido." });
  }

  try {
    const resposta = await openai.responses.create({
      model: MODELO,
      instructions: `Converta o pedido em português sobre uma planilha em exatamente uma ação estruturada.
                  Use somente uma coluna da lista. Para ordenar, preencha coluna e ordem; para filtrar, coluna e valor;
                  para renomear, coluna e novoNome; para remover, coluna. Se for ambíguo ou impossível, use acao erro
                  e explique em motivo. Campos que não se aplicam devem ser null. Não invente colunas nem dados.`,
      input: JSON.stringify({ comando: comando.trim(), colunas, amostra: amostra.slice(0, 20) }),
      text: {
        format: { type: "json_schema", name: "acao_planilha", strict: true, schema: esquemaAcao },
      },
      max_output_tokens: 800,
    }, { timeout: 30000 });

    if (!resposta.output_text) throw new Error("A OpenAI não retornou uma ação.");
    const acao = JSON.parse(resposta.output_text);
    if (acao.acao !== "erro" && !colunas.includes(acao.coluna)) {
      return res.status(422).json({
        acao: "erro",
        motivo: "A IA indicou uma coluna que não existe na planilha.",
      });
    }
    return res.json(acao);
  } catch (erro) {
    const codigo = erro.code || erro.error?.code || "";
    const status = erro.status === 401 ? 401 : erro.status === 429 ? 429 : 502;
    console.error("Falha na OpenAI:", {
      status,
      codigo: codigo || "desconhecido",
      requestId: erro.request_id || erro.requestId || "indisponível",
    });
    const motivo = status === 401
      ? "Chave da OpenAI inválida ou revogada."
      : status === 429
        ? codigo === "insufficient_quota"
          ? "A conta da API OpenAI está sem créditos ou sem faturamento ativo."
          : "Muitas requisições à OpenAI. Aguarde alguns segundos e tente novamente."
        : "Falha ao consultar a OpenAI.";
    return res.status(status).json({ acao: "erro", motivo, codigo: codigo || undefined });
  }
});

app.listen(PORTA, () => console.log(`Backend OpenAI do SITE IA em http://localhost:${PORTA}`));
