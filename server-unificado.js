require("dotenv").config();
const express = require("express");
const cors = require("cors");
const OpenAI = require("openai");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const app = express();
const PORTA = Number(process.env.PORT || 3000);
const MODELO_OPENAI = process.env.OPENAI_MODEL || "gpt-5.4-nano";
const MODELO_OLLAMA = process.env.OLLAMA_MODEL || "llama3.2:3b";
const URL_OLLAMA = "http://127.0.0.1:11434";
const EXECUTAVEL_OLLAMA = process.env.OLLAMA_PATH || path.join(
  process.env.LOCALAPPDATA || "",
  "Programs", "Ollama", "ollama.exe"
);
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

app.use(cors({ origin: true }));
app.use(express.json({ limit: "256kb" }));

const esquemaAcao = {
  type: "object", additionalProperties: false,
  properties: {
    acao: { type: "string", enum: ["ordenar", "filtrar", "renomear", "remover", "erro"] },
    coluna: { anyOf: [{ type: "string" }, { type: "null" }] },
    ordem: { anyOf: [{ type: "string", enum: ["asc", "desc"] }, { type: "null" }] },
    valor: { anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }, { type: "null" }] },
    novoNome: { anyOf: [{ type: "string" }, { type: "null" }] },
    motivo: { anyOf: [{ type: "string" }, { type: "null" }] },
  },
  required: ["acao", "coluna", "ordem", "valor", "novoNome", "motivo"],
};

function pedidoValido(comando, colunas, amostra) {
  return typeof comando === "string" && comando.trim() && comando.length <= 1000
    && Array.isArray(colunas) && colunas.length > 0 && colunas.length <= 200
    && colunas.every(c => typeof c === "string" && c.length <= 200)
    && (amostra === undefined || Array.isArray(amostra));
}

function validarAcao(acao, colunas) {
  if (!acao || !["ordenar", "filtrar", "renomear", "remover", "erro"].includes(acao.acao))
    return { acao: "erro", motivo: "A IA devolveu uma ação desconhecida." };
  if (acao.acao === "erro") return acao;
  const alvo = String(acao.coluna || "").trim().toLocaleLowerCase("pt-BR");
  const coluna = colunas.find(c => c.trim().toLocaleLowerCase("pt-BR") === alvo);
  return coluna ? { ...acao, coluna } : { acao: "erro", motivo: `A coluna "${acao.coluna || ""}" não existe. Colunas disponíveis: ${colunas.join(", ")}.` };
}

async function ollamaDisponivel() {
  const resposta = await fetch(`${URL_OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1500) });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
  return true;
}

let inicializacaoOllama = null;
async function garantirOllama() {
  try {
    return await ollamaDisponivel();
  } catch (_erro) {
    // Continua abaixo e tenta iniciar o serviço local.
  }

  if (!inicializacaoOllama) {
    inicializacaoOllama = new Promise((resolve, reject) => {
      if (!fs.existsSync(EXECUTAVEL_OLLAMA)) {
        reject(new Error(`Executável do Ollama não encontrado em ${EXECUTAVEL_OLLAMA}`));
        return;
      }
      const processo = spawn(EXECUTAVEL_OLLAMA, ["serve"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      processo.once("error", reject);
      processo.once("spawn", () => {
        processo.unref();
        resolve();
      });
    }).finally(() => {
      inicializacaoOllama = null;
    });
  }

  await inicializacaoOllama;
  for (let tentativa = 0; tentativa < 10; tentativa += 1) {
    await new Promise(resolve => setTimeout(resolve, 500));
    try {
      return await ollamaDisponivel();
    } catch (_erro) {
      // Aguarda o serviço terminar de iniciar.
    }
  }
  throw new Error("O Ollama foi iniciado, mas não respondeu na porta 11434.");
}

app.get("/api/saude", async (req, res) => {
  const provedor = req.query.provedor === "openai" ? "openai" : "ollama";
  if (provedor === "openai") return openai
    ? res.json({ ok: true, provedor, modelo: MODELO_OPENAI })
    : res.status(503).json({ ok: false, provedor, motivo: "OPENAI_API_KEY não configurada no arquivo .env." });
  try {
    await garantirOllama();
    return res.json({ ok: true, provedor, modelo: MODELO_OLLAMA });
  } catch (erro) {
    return res.status(503).json({ ok: false, provedor, motivo: erro.message || "O Ollama não está acessível." });
  }
});

async function consultarOllama(comando, colunas, amostra, signal) {
  await garantirOllama();
  const prompt = `Converta o pedido em português em UMA ação JSON. Colunas: ${colunas.join(", ")}. ` +
    `Use ordenar (coluna, ordem), filtrar (coluna, valor), renomear (coluna, novoNome), remover (coluna) ou erro (motivo). ` +
    `Responda somente JSON. Pedido: ${JSON.stringify(comando)}. Amostra: ${JSON.stringify(amostra.slice(0, 20))}`;
  const resposta = await fetch(`${URL_OLLAMA}/api/generate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ model: MODELO_OLLAMA, prompt, stream: false, format: "json" }),
  });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
  const dados = await resposta.json();
  return JSON.parse(String(dados.response || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
}

async function consultarOpenAI(comando, colunas, amostra, signal) {
  if (!openai) throw Object.assign(new Error("OPENAI_API_KEY não configurada."), { status: 503 });
  const resposta = await openai.responses.create({
    model: MODELO_OPENAI,
    instructions: "Converta o pedido em uma ação estruturada. Use somente uma coluna fornecida. Se não puder executar, use acao erro.",
    input: JSON.stringify({ comando: comando.trim(), colunas, amostra: amostra.slice(0, 20) }),
    text: { format: { type: "json_schema", name: "acao_planilha", strict: true, schema: esquemaAcao } },
    max_output_tokens: 800,
  }, { timeout: 30000, signal });
  if (!resposta.output_text) throw new Error("A OpenAI não retornou uma ação.");
  return JSON.parse(resposta.output_text);
}

app.post("/api/reorganizar", async (req, res) => {
  const { comando, colunas, amostra = [], provedor = "ollama" } = req.body || {};
  if (!pedidoValido(comando, colunas, amostra) || !["openai", "ollama"].includes(provedor))
    return res.status(400).json({ acao: "erro", motivo: "Pedido inválido." });
  const controller = new AbortController();
  req.on("aborted", () => controller.abort());
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    const acao = provedor === "openai"
      ? await consultarOpenAI(comando, colunas, amostra, controller.signal)
      : await consultarOllama(comando, colunas, amostra, controller.signal);
    if (!res.headersSent) return res.json(validarAcao(acao, colunas));
  } catch (erro) {
    if (controller.signal.aborted) return;
    const codigo = erro.code || erro.error?.code || "";
    const status = erro.status === 401 ? 401 : erro.status === 429 ? 429 : erro.status === 503 ? 503 : 502;
    const motivo = status === 401 ? "Chave da OpenAI inválida ou revogada."
      : status === 429 && codigo === "insufficient_quota" ? "A conta da API OpenAI está sem créditos."
      : status === 429 ? "Muitas requisições à OpenAI. Aguarde e tente novamente."
      : provedor === "ollama" ? "Não foi possível consultar o Ollama. Confirme se o aplicativo está aberto."
      : erro.message || "Falha ao consultar a OpenAI.";
    return res.status(status).json({ acao: "erro", motivo });
  }
});

app.listen(PORTA, () => console.log(`Backend unificado do Fólio em http://localhost:${PORTA}`));
