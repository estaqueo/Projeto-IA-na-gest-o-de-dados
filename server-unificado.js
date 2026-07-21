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

const esquemaOperacao = {
  type: "object", additionalProperties: false,
  properties: {
    acao: { type: "string", enum: ["ordenar", "filtrar", "renomear", "remover"] },
    coluna: { anyOf: [{ type: "string" }, { type: "null" }] },
    ordem: { anyOf: [{ type: "string", enum: ["asc", "desc"] }, { type: "null" }] },
    valor: { anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }, { type: "null" }] },
    novoNome: { anyOf: [{ type: "string" }, { type: "null" }] },
    motivo: { anyOf: [{ type: "string" }, { type: "null" }] },
  },
  required: ["acao", "coluna", "ordem", "valor", "novoNome", "motivo"],
};

const esquemaResposta = {
  type: "object",
  additionalProperties: false,
  properties: {
    tipo: { type: "string", enum: ["mensagem", "acao"] },
    mensagem: { type: "string" },
    operacoes: { type: "array", maxItems: 5, items: esquemaOperacao },
  },
  required: ["tipo", "mensagem", "operacoes"],
};

const esquemaRespostaComAcao = {
  ...esquemaResposta,
  properties: {
    ...esquemaResposta.properties,
    tipo: { type: "string", enum: ["acao"] },
    operacoes: { type: "array", minItems: 1, maxItems: 5, items: esquemaOperacao },
  },
};

function pedidoValido(comando, colunas, amostra, historico) {
  return typeof comando === "string" && comando.trim() && comando.length <= 1000
    && Array.isArray(colunas) && colunas.length > 0 && colunas.length <= 200
    && colunas.every(c => typeof c === "string" && c.length <= 200)
    && (amostra === undefined || Array.isArray(amostra))
    && (historico === undefined || (Array.isArray(historico) && historico.length <= 12
      && historico.every(item => item && ["usuario", "assistente"].includes(item.papel)
        && typeof item.conteudo === "string" && item.conteudo.length <= 2000)));
}

function validarResposta(resposta, colunas) {
  if (!resposta || !["mensagem", "acao"].includes(resposta.tipo)
    || typeof resposta.mensagem !== "string" || !Array.isArray(resposta.operacoes)) {
    throw new Error("A IA devolveu uma resposta fora do formato esperado.");
  }
  if (resposta.operacoes.length > 5) throw new Error("A IA solicitou operações demais de uma só vez.");

  const colunasDisponiveis = [...colunas];
  const operacoes = resposta.operacoes.map(operacao => {
    if (!operacao || !["ordenar", "filtrar", "renomear", "remover"].includes(operacao.acao))
      throw new Error("A IA devolveu uma operação desconhecida.");
    const alvo = String(operacao.coluna || "").trim().toLocaleLowerCase("pt-BR");
    const coluna = colunasDisponiveis.find(c => c.trim().toLocaleLowerCase("pt-BR") === alvo);
    if (!coluna) throw new Error(`A coluna "${operacao.coluna || ""}" não existe.`);

    if (operacao.acao === "ordenar" && !["asc", "desc"].includes(operacao.ordem))
      throw new Error("A ordenação não informou uma ordem válida.");
    if (operacao.acao === "filtrar" && (operacao.valor === null || operacao.valor === undefined))
      throw new Error("O filtro não informou um valor.");
    if (operacao.acao === "renomear") {
      const novoNome = String(operacao.novoNome || "").trim();
      if (!novoNome || colunasDisponiveis.some(c => c !== coluna && c.toLocaleLowerCase("pt-BR") === novoNome.toLocaleLowerCase("pt-BR")))
        throw new Error("A renomeação informou um nome vazio ou duplicado.");
      colunasDisponiveis[colunasDisponiveis.indexOf(coluna)] = novoNome;
      return { ...operacao, coluna, novoNome };
    }
    if (operacao.acao === "remover") colunasDisponiveis.splice(colunasDisponiveis.indexOf(coluna), 1);
    return { ...operacao, coluna };
  });

  if (resposta.tipo === "mensagem" && operacoes.length) throw new Error("Resposta textual não pode conter operações.");
  if (resposta.tipo === "acao" && !operacoes.length) throw new Error("Resposta de ação não contém operações.");
  return { tipo: resposta.tipo, mensagem: resposta.mensagem.trim(), operacoes };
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

async function consultarOllama(comando, colunas, amostra, historico, signal) {
  await garantirOllama();
  const pedidoTemAcao = /\b(orden\w*|filtr\w*|renome\w*|remov\w*)\b/i.test(comando);
  const prompt = `Você é o assistente Fólio. Converse em português sobre a planilha e use operações somente quando o usuário pedir uma alteração.\n` +
    `Responda SOMENTE JSON neste formato: {"tipo":"mensagem"|"acao","mensagem":"resposta ao usuário","operacoes":[]}.\n` +
    `Cada operação pode ser ordenar (coluna, ordem asc|desc), filtrar (coluna, valor), renomear (coluna, novoNome) ou remover (coluna). ` +
    `Campos não usados devem ser null. Use no máximo 5 operações. Para conversar ou analisar, use tipo mensagem e operacoes vazias. ` +
    `Nunca invente colunas ou valores que não estejam no contexto. Pedidos com verbos como ordenar, filtrar, renomear ou remover DEVEM usar tipo "acao". ` +
    `Se o pedido tiver duas alterações, devolva duas operações na ordem solicitada.\n` +
    `Exemplo de conversa: {"tipo":"mensagem","mensagem":"A maior venda é...","operacoes":[]}.\n` +
    `Exemplo de ação: {"tipo":"acao","mensagem":"Vou filtrar e ordenar.","operacoes":[` +
    `{"acao":"filtrar","coluna":"Produto","ordem":null,"valor":"Camisa","novoNome":null,"motivo":null},` +
    `{"acao":"ordenar","coluna":"Lucro","ordem":"desc","valor":null,"novoNome":null,"motivo":null}]}.\n` +
    `Colunas: ${JSON.stringify(colunas)}. Histórico: ${JSON.stringify(historico.slice(-12))}. ` +
    `Pedido atual: ${JSON.stringify(comando)}. Amostra: ${JSON.stringify(amostra.slice(0, 20))}`;
  const resposta = await fetch(`${URL_OLLAMA}/api/generate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({
      model: MODELO_OLLAMA,
      prompt,
      stream: false,
      format: pedidoTemAcao ? esquemaRespostaComAcao : esquemaResposta,
      options: { temperature: 0 },
    }),
  });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
  const dados = await resposta.json();
  return JSON.parse(String(dados.response || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
}

async function consultarOpenAI(comando, colunas, amostra, historico, signal) {
  if (!openai) throw Object.assign(new Error("OPENAI_API_KEY não configurada."), { status: 503 });
  const resposta = await openai.responses.create({
    model: MODELO_OPENAI,
    instructions: `Você é o assistente Fólio. Converse em português sobre a planilha. Quando o usuário apenas conversar, perguntar ou pedir uma análise, use tipo mensagem e nenhuma operação. Quando ele pedir alterações, use tipo acao e proponha até 5 operações entre ordenar, filtrar, renomear e remover. Use somente colunas fornecidas, não invente dados e explique brevemente o que fará em mensagem.`,
    input: JSON.stringify({ comando: comando.trim(), historico: historico.slice(-12), colunas, amostra: amostra.slice(0, 20) }),
    text: { format: { type: "json_schema", name: "resposta_folio", strict: true, schema: esquemaResposta } },
    max_output_tokens: 1400,
  }, { timeout: 30000, signal });
  if (!resposta.output_text) throw new Error("A OpenAI não retornou uma ação.");
  return JSON.parse(resposta.output_text);
}

app.post("/api/reorganizar", async (req, res) => {
  const { comando, colunas, amostra = [], historico = [], provedor = "ollama" } = req.body || {};
  if (!pedidoValido(comando, colunas, amostra, historico) || !["openai", "ollama"].includes(provedor))
    return res.status(400).json({ tipo: "mensagem", mensagem: "Pedido inválido.", operacoes: [] });
  const controller = new AbortController();
  req.on("aborted", () => controller.abort());
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    const resposta = provedor === "openai"
      ? await consultarOpenAI(comando, colunas, amostra, historico, controller.signal)
      : await consultarOllama(comando, colunas, amostra, historico, controller.signal);
    if (!res.headersSent) return res.json(validarResposta(resposta, colunas));
  } catch (erro) {
    if (controller.signal.aborted) return;
    const codigo = erro.code || erro.error?.code || "";
    const status = erro.status === 401 ? 401 : erro.status === 429 ? 429 : erro.status === 503 ? 503 : 502;
    const motivo = status === 401 ? "Chave da OpenAI inválida ou revogada."
      : status === 429 && codigo === "insufficient_quota" ? "A conta da API OpenAI está sem créditos."
      : status === 429 ? "Muitas requisições à OpenAI. Aguarde e tente novamente."
      : provedor === "ollama" ? `O Ollama não concluiu o pedido: ${erro.message || "falha desconhecida"}`
      : erro.message || "Falha ao consultar a OpenAI.";
    return res.status(status).json({ tipo: "mensagem", mensagem: motivo, operacoes: [] });
  }
});

app.listen(PORTA, () => console.log(`Backend unificado do Fólio em http://localhost:${PORTA}`));
