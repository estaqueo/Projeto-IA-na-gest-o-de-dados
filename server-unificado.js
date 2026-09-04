require("dotenv").config();
const express = require("express");
const OpenAI = require("openai");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const app = express();
const portaConfigurada = Number(process.env.PORT || 3100);
const PORTA = Number.isInteger(portaConfigurada) && portaConfigurada > 0 && portaConfigurada < 65536
  ? portaConfigurada
  : 3100;
const VERSAO_BACKEND = "2026-08-14.3";
const MODELO_OPENAI = process.env.OPENAI_MODEL || "gpt-5.4-nano";
const MODELO_OLLAMA = process.env.OLLAMA_MODEL || "llama3.2:3b";
const URL_OLLAMA = "http://127.0.0.1:11434";
const EXECUTAVEL_OLLAMA = process.env.OLLAMA_PATH || path.join(
  process.env.LOCALAPPDATA || "",
  "Programs", "Ollama", "ollama.exe"
);
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

app.use(express.json({ limit: "256kb" }));

// Serve os arquivos públicos pelo mesmo servidor da API para evitar versões
// antigas mantidas pelo Live Preview do VS Code.
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "index.html")));
["index.html", "chat.html", "style.css", "interpretador.js", "script.js"].forEach(arquivo => {
  app.get(`/${arquivo}`, (_req, res) => res.sendFile(path.join(__dirname, arquivo)));
});

const ACOES_PERMITIDAS = ["ordenar", "filtrar", "renomear", "remover", "somar", "criar_grafico", "resetar", "baixar"];

const esquemaOperacao = {
  type: "object", additionalProperties: false,
  properties: {
    acao: { type: "string", enum: ACOES_PERMITIDAS },
    coluna: { anyOf: [{ type: "string" }, { type: "null" }] },
    colunas: { anyOf: [{ type: "array", minItems: 2, maxItems: 12, items: { type: "string" } }, { type: "null" }] },
    colunaCategoria: { anyOf: [{ type: "string" }, { type: "null" }] },
    ordem: { anyOf: [{ type: "string", enum: ["asc", "desc"] }, { type: "null" }] },
    tipoGrafico: { anyOf: [{ type: "string", enum: ["barras", "linha", "pizza"] }, { type: "null" }] },
    valor: { anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }, { type: "null" }] },
    novoNome: { anyOf: [{ type: "string" }, { type: "null" }] },
    motivo: { anyOf: [{ type: "string" }, { type: "null" }] },
  },
  required: ["acao", "coluna", "colunas", "colunaCategoria", "ordem", "tipoGrafico", "valor", "novoNome", "motivo"],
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

const esquemaRespostaMensagem = {
  ...esquemaResposta,
  properties: {
    ...esquemaResposta.properties,
    tipo: { type: "string", enum: ["mensagem"] },
    operacoes: { type: "array", maxItems: 0, items: esquemaOperacao },
  },
};

function esquemaClassificacaoParaColunas(colunas) {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      tipo: { type: "string", enum: ["conversa", "analise", "acao"] },
      acoes: { type: "array", maxItems: 5, items: { type: "string", enum: ACOES_PERMITIDAS } },
      colunas: {
        type: "array",
        maxItems: 5,
        items: { anyOf: [{ type: "string", enum: colunas }, { type: "null" }] },
      },
    },
    required: ["tipo", "acoes", "colunas"],
  };
}

function esquemaRespostaParaAcoes(acoes) {
  return {
    ...esquemaRespostaComAcao,
    properties: {
      ...esquemaRespostaComAcao.properties,
      operacoes: {
        ...esquemaRespostaComAcao.properties.operacoes,
        minItems: acoes.length,
        maxItems: acoes.length,
        items: {
          ...esquemaOperacao,
          properties: {
            ...esquemaOperacao.properties,
            acao: { type: "string", enum: acoes },
          },
        },
      },
    },
  };
}

function mensagemDoPlano(operacoes) {
  const descricoes = operacoes.map(operacao => {
    if (operacao.acao === "somar") return `somar a coluna ${operacao.coluna}`;
    if (operacao.acao === "ordenar") return `ordenar a coluna ${operacao.coluna} em ordem ${operacao.ordem === "desc" ? "decrescente" : "crescente"}`;
    if (operacao.acao === "filtrar") return `filtrar a coluna ${operacao.coluna}`;
    if (operacao.acao === "renomear") return `renomear a coluna ${operacao.coluna}`;
    if (operacao.acao === "remover") return `remover a coluna ${operacao.coluna}`;
    if (operacao.acao === "criar_grafico") return `criar um gráfico usando a coluna ${operacao.coluna}`;
    if (operacao.acao === "resetar") return "restaurar a planilha original";
    if (operacao.acao === "baixar") return "baixar a planilha atual";
    return operacao.acao;
  });
  return `Vou ${descricoes.join(" e depois ")}.`;
}

function pedidoValido(comando, colunas, amostra, historico) {
  return Boolean(typeof comando === "string" && comando.trim() && comando.length <= 1000
    && Array.isArray(colunas) && colunas.length > 0 && colunas.length <= 200
    && colunas.every(c => typeof c === "string" && c.length <= 200)
    && (amostra === undefined || Array.isArray(amostra))
    && (historico === undefined || (Array.isArray(historico) && historico.length <= 12
      && historico.every(item => item && ["usuario", "assistente"].includes(item.papel)
        && typeof item.conteudo === "string" && item.conteudo.length <= 2000))));
}

function numeroDaAmostra(valor) {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : NaN;
  let texto = String(valor ?? "").trim().replace(/^(?:R\$|US\$|\$|€|£)\s*/i, "").replace(/\s/g, "");
  if (/[A-Za-zÀ-ÿ]/.test(texto)) return NaN;
  texto = texto.replace(/[^0-9,.-]/g, "");
  if (!texto) return NaN;
  const ultimaVirgula = texto.lastIndexOf(",");
  const ultimoPonto = texto.lastIndexOf(".");
  if (ultimaVirgula > ultimoPonto) texto = texto.replace(/\./g, "").replace(",", ".");
  else if (ultimoPonto > ultimaVirgula && ultimaVirgula >= 0) texto = texto.replace(/,/g, "");
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : NaN;
}

function criarContextoDinamico(colunas, amostra) {
  const linhas = Array.isArray(amostra) ? amostra.slice(0, 20) : [];
  const descricaoColunas = colunas.map(nome => {
    const valores = linhas.map(linha => linha?.[nome]).filter(valor => String(valor ?? "").trim() !== "");
    const numeros = valores.map(numeroDaAmostra).filter(Number.isFinite);
    const nomeNormalizado = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const pareceData = /\b(?:data|date)\b/.test(nomeNormalizado);
    const pareceIdentificador = /^(?:id|codigo)\b|\bidentificador\b/.test(nomeNormalizado);
    const numerica = !pareceData && !pareceIdentificador && valores.length > 0 && numeros.length >= Math.ceil(valores.length * 0.7);
    const exemplos = [...new Set(valores.map(valor => String(valor).slice(0, 80)))].slice(0, 3);
    const descricao = {
      nome,
      tipoEstimado: pareceData ? "data" : pareceIdentificador ? "identificador" : numerica ? "numerica" : "texto",
      preenchidosNaAmostra: valores.length,
      exemplos,
    };
    if (numerica) {
      descricao.minimo = Math.min(...numeros);
      descricao.maximo = Math.max(...numeros);
    }
    return descricao;
  });

  return {
    quantidadeLinhasNaAmostra: linhas.length,
    colunas: descricaoColunas,
  };
}

function validarResposta(resposta, colunas) {
  if (!resposta || !["mensagem", "acao"].includes(resposta.tipo)
    || typeof resposta.mensagem !== "string" || !Array.isArray(resposta.operacoes)) {
    throw new Error("A IA devolveu uma resposta fora do formato esperado.");
  }
  if (resposta.operacoes.length > 5) throw new Error("A IA solicitou operações demais de uma só vez.");

  const colunasDisponiveis = [...colunas];
  const operacoes = resposta.operacoes.map(operacao => {
    if (!operacao || !["ordenar", "filtrar", "renomear", "remover", "somar", "criar_grafico", "resetar", "baixar"].includes(operacao.acao))
      throw new Error("A IA devolveu uma operação desconhecida.");
    if (["resetar", "baixar"].includes(operacao.acao)) return { ...operacao, coluna: null, colunas: null, colunaCategoria: null };
    const alvo = String(operacao.coluna || "").trim().toLocaleLowerCase("pt-BR");
    const coluna = colunasDisponiveis.find(c => c.trim().toLocaleLowerCase("pt-BR") === alvo);
    if (!coluna) throw new Error(`A coluna "${operacao.coluna || ""}" não existe.`);

    if (operacao.acao === "ordenar" && !["asc", "desc"].includes(operacao.ordem))
      throw new Error("A ordenação não informou uma ordem válida.");
    if (operacao.acao === "filtrar" && (operacao.valor === null || operacao.valor === undefined))
      throw new Error("O filtro não informou um valor.");
    if (operacao.acao === "criar_grafico") {
      if (!["barras", "linha", "pizza"].includes(operacao.tipoGrafico))
        throw new Error("O gráfico não informou um tipo válido.");
      if (operacao.tipoGrafico === "pizza") {
        if (!Array.isArray(operacao.colunas) || operacao.colunas.length < 2)
          throw new Error("O gráfico de pizza precisa de pelo menos duas colunas.");
        const colunasGrafico = operacao.colunas.map(nome => {
          const alvoColuna = String(nome).trim().toLocaleLowerCase("pt-BR");
          const encontrada = colunasDisponiveis.find(c => c.trim().toLocaleLowerCase("pt-BR") === alvoColuna);
          if (!encontrada) throw new Error(`A coluna "${nome}" não existe.`);
          return encontrada;
        });
        return { ...operacao, coluna: colunasGrafico[0], colunas: colunasGrafico, colunaCategoria: null };
      }
      let colunaCategoria = null;
      if (operacao.colunaCategoria) {
        const alvoCategoria = String(operacao.colunaCategoria).trim().toLocaleLowerCase("pt-BR");
        colunaCategoria = colunasDisponiveis.find(c => c.trim().toLocaleLowerCase("pt-BR") === alvoCategoria);
        if (!colunaCategoria) throw new Error(`A coluna de categorias "${operacao.colunaCategoria}" não existe.`);
      }
      return { ...operacao, coluna, colunaCategoria };
    }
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
  const dados = await resposta.json();
  const instalado = (dados.models || []).some(item => {
    const nome = item.name || item.model || "";
    return nome === MODELO_OLLAMA || (!MODELO_OLLAMA.includes(":") && nome === `${MODELO_OLLAMA}:latest`);
  });
  if (!instalado) throw new Error(`O modelo ${MODELO_OLLAMA} não está instalado. Execute "ollama pull ${MODELO_OLLAMA}".`);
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
  if (provedor === "openai") {
    if (!openai) return res.status(503).json({ ok: false, provedor, motivo: "OPENAI_API_KEY não configurada no arquivo .env." });
    try {
      await openai.models.retrieve(MODELO_OPENAI, { timeout: 8000 });
      return res.json({ ok: true, provedor, modelo: MODELO_OPENAI, versao: VERSAO_BACKEND, porta: PORTA });
    } catch (erro) {
      const motivo = erro.status === 401
        ? "Chave da OpenAI inválida ou revogada."
        : erro.status === 429
          ? "A OpenAI recusou a verificação por limite ou falta de créditos."
          : `Não foi possível validar o modelo ${MODELO_OPENAI} na OpenAI.`;
      return res.status(503).json({ ok: false, provedor, motivo });
    }
  }
  try {
    await garantirOllama();
    return res.json({ ok: true, provedor, modelo: MODELO_OLLAMA, versao: VERSAO_BACKEND, porta: PORTA });
  } catch (erro) {
    return res.status(503).json({ ok: false, provedor, motivo: erro.message || "O Ollama não está acessível." });
  }
});

async function classificarPedidoOllama(comando, colunas, contextoDinamico, signal) {
  const resposta = await fetch(`${URL_OLLAMA}/api/generate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({
      model: MODELO_OLLAMA,
      prompt: `Classifique SOMENTE o pedido atual para um assistente de planilhas.\n` +
        `Use "acao" apenas quando existir um pedido claro e executável. Em "acoes", informe exatamente uma função para cada operação explicitamente solicitada. Em "colunas", informe a coluna oficial correspondente na mesma posição.\n` +
        `Funções: ordenar, filtrar, renomear, remover, somar, criar_grafico, resetar e baixar.\n` +
        `Use "analise" quando o usuário pedir observações, resumo, interpretação ou análise dos dados sem alterar a planilha.\n` +
        `Use "conversa" para cumprimento, agradecimento, conversa casual, pergunta geral, pedido de explicação ou pedido ambíguo/incompleto.\n` +
        `Para conversa ou análise, use acoes e colunas vazias. Para resetar ou baixar, use null na posição da coluna. Não adicione outras colunas numéricas só porque elas podem ser calculadas.\n` +
        `Exemplos: "olá" = {"tipo":"conversa","acoes":[],"colunas":[]}; "analise a planilha" = {"tipo":"analise","acoes":[],"colunas":[]}; ` +
        `"some a coluna ID da Venda" = {"tipo":"acao","acoes":["somar"],"colunas":["ID da Venda"]}; ` +
        `"filtre por Produto e ordene por Lucro" = {"tipo":"acao","acoes":["filtrar","ordenar"],"colunas":["Produto","Lucro"]}.\n` +
        `Não invente funções e não troque uma função solicitada por outra. Responda apenas JSON.\n` +
        `CONTEXTO DINÂMICO DA PLANILHA: ${JSON.stringify(contextoDinamico)}. ` +
        `PEDIDO ATUAL: ${JSON.stringify(comando)}.`,
      stream: false,
      format: esquemaClassificacaoParaColunas(colunas),
      options: { temperature: 0, seed: 42 },
    }),
  });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status} durante a classificação.`);
  const dados = await resposta.json();
  const classificacao = JSON.parse(String(dados.response || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
  if (!classificacao || !["conversa", "analise", "acao"].includes(classificacao.tipo)
    || !Array.isArray(classificacao.acoes) || !Array.isArray(classificacao.colunas)
    || classificacao.acoes.length !== classificacao.colunas.length
    || classificacao.acoes.some(acao => !ACOES_PERMITIDAS.includes(acao))
    || classificacao.colunas.some(coluna => coluna !== null && !colunas.includes(coluna))
    || (classificacao.tipo === "acao" && !classificacao.acoes.length)
    || (classificacao.tipo !== "acao" && classificacao.acoes.length)) {
    throw new Error("O Ollama não conseguiu classificar o pedido com segurança.");
  }
  return classificacao;
}

async function consultarOllama(comando, colunas, amostra, historico, signal) {
  await garantirOllama();
  const contextoDinamico = criarContextoDinamico(colunas, amostra);
  const classificacao = await classificarPedidoOllama(comando, colunas, contextoDinamico, signal);
  const tipoPedido = classificacao.tipo;
  const esquemaAcaoSelecionada = tipoPedido === "acao" ? esquemaRespostaParaAcoes(classificacao.acoes) : null;
  const catalogoColunas = colunas.map(nome => ({
    nome,
    busca: nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR"),
  }));
  const promptMensagem = `Você é o assistente do SITE IA. O pedido atual já foi classificado como conversa, pergunta geral ou pedido que precisa de esclarecimento.\n` +
    `Responda SOMENTE JSON com tipo "mensagem", uma resposta em português e operacoes vazias. Nunca ordene, filtre ou altere a planilha neste caminho.\n` +
    `Considere principalmente o PEDIDO ATUAL. O histórico serve apenas como contexto e nenhuma operação antiga deve ser repetida.\n` +
    `Em conversa casual, responda com educação e explique brevemente que você trabalha exclusivamente com planilhas e dados carregados neste site.\n` +
    `Se o pedido for ambíguo, faça uma pergunta curta para esclarecer. Nunca invente colunas ou valores.\n` +
    `PEDIDO ATUAL: ${JSON.stringify(comando)}. Contexto da planilha: ${JSON.stringify(contextoDinamico)}. Amostra: ${JSON.stringify(amostra.slice(0, 20))}. ` +
    `Histórico anterior: ${JSON.stringify(historico.slice(-12))}.`;

  const promptAnalise = `Você é o analista de planilhas do SITE IA. O pedido atual foi classificado pela IA como análise sem alteração.\n` +
    `Responda SOMENTE JSON com tipo "mensagem", operacoes vazias e uma mensagem em português.\n` +
    `Apresente agora entre 2 e 5 observações concretas. Cite nomes de colunas e valores existentes na amostra; não diga apenas que vai analisar.\n` +
    `Não ordene, filtre ou modifique a planilha. Não invente informações e avise que as conclusões consideram somente a amostra recebida.\n` +
    `PEDIDO ATUAL: ${JSON.stringify(comando)}. Contexto da planilha: ${JSON.stringify(contextoDinamico)}. AMOSTRA: ${JSON.stringify(amostra.slice(0, 20))}.`;

  const promptAcao = `Você é o assistente do SITE IA. Outra etapa da IA já selecionou estas funções para o pedido atual: ${JSON.stringify(classificacao.acoes)}.\n` +
    `Use somente essas funções, na ordem adequada. Não substitua uma delas por uma ação vista no histórico.\n` +
    `Responda SOMENTE JSON neste formato: {"tipo":"mensagem"|"acao","mensagem":"resposta ao usuário","operacoes":[]}.\n` +
    `Cada operação pode ser ordenar (coluna, ordem asc|desc), filtrar (coluna, valor), renomear (coluna, novoNome), remover (coluna), somar (coluna), criar_grafico, resetar ou baixar. Para barras ou linha, use coluna, colunaCategoria opcional e tipoGrafico barras|linha. Para pizza, use tipoGrafico pizza e colunas com 2 a 12 colunas numéricas; coluna deve repetir a primeira delas. Em resetar e baixar, todos os campos opcionais devem ser null. ` +
    `Interprete a intenção, não apenas a escrita literal. Tolere erros pequenos de digitação, ausência de acentos, singular/plural, palavras trocadas e ordem informal das palavras. ` +
    `Ao reconhecer uma coluna escrita incorretamente, escolha-a somente se houver uma única correspondência claramente provável no catálogo e devolva sempre o nome oficial exato em "coluna", "colunas" ou "colunaCategoria". ` +
    `Use o histórico para entender referências como "essa coluna", "ela" ou "o mesmo filtro" somente quando a referência for inequívoca. ` +
    `Se duas ou mais interpretações forem possíveis, se faltar a coluna ou o valor necessário, ou se a frase não tiver relação compreensível com a planilha, não execute nenhuma operação: use tipo "mensagem", operacoes vazias e faça uma pergunta curta e específica para esclarecer. ` +
    `Nunca finja que entendeu um pedido sem sentido e nunca transforme uma suposição incerta em ação. ` +
    `Campos não usados devem ser null. Use no máximo 5 operações. ` +
    `Nunca invente colunas ou valores que não estejam no contexto. Pedidos para ordenar, filtrar, renomear, remover, somar, criar gráfico, resetar ou baixar DEVEM usar tipo "acao". ` +
    `Se o pedido tiver duas alterações, devolva duas operações na ordem solicitada.\n` +
    `Exemplo com erro corrigível: se o usuário escrever "ordena pelo prexo unitaro em ordem decrescente" e existir somente "Preço Unitário", responda exatamente no padrão {"tipo":"acao","mensagem":"Vou ordenar por Preço Unitário em ordem decrescente.","operacoes":[{"acao":"ordenar","coluna":"Preço Unitário","colunas":null,"colunaCategoria":null,"ordem":"desc","tipoGrafico":null,"valor":null,"novoNome":null,"motivo":null}]}.\n` +
    `Não explique as regras do prompt ao usuário e não responda frases como "pedidos devem usar tipo acao"; execute a ação quando a intenção e a coluna forem claras.\n` +
    `Exemplo de ação: {"tipo":"acao","mensagem":"Vou filtrar e ordenar.","operacoes":[` +
    `{"acao":"filtrar","coluna":"Produto","colunas":null,"colunaCategoria":null,"ordem":null,"tipoGrafico":null,"valor":"Camisa","novoNome":null,"motivo":null},` +
    `{"acao":"ordenar","coluna":"Lucro","colunas":null,"colunaCategoria":null,"ordem":"desc","tipoGrafico":null,"valor":null,"novoNome":null,"motivo":null}]}.\n` +
    `Contexto dinâmico da planilha: ${JSON.stringify(contextoDinamico)}. Catálogo de colunas: ${JSON.stringify(catalogoColunas)}. Histórico: ${JSON.stringify(historico.slice(-12))}. ` +
    `Pedido atual: ${JSON.stringify(comando)}. Amostra: ${JSON.stringify(amostra.slice(0, 20))}.\n` +
    `INSTRUÇÃO FINAL: decida a resposta considerando principalmente o Pedido atual. Uma resposta casual só é permitida quando a mensagem for exclusivamente conversa, sem pedido sobre a planilha. ` +
    `Se houver pedido para ordenar, filtrar, renomear, remover, somar, criar gráfico, resetar ou baixar, use obrigatoriamente tipo "acao" e escolha a operação adequada; nunca responda com cumprimento nesses casos. ` +
    `Exemplo final: "some a coluna Lucro Líquido" deve produzir {"tipo":"acao","mensagem":"Vou somar a coluna Lucro Líquido.","operacoes":[{"acao":"somar","coluna":"Lucro Líquido","colunas":null,"colunaCategoria":null,"ordem":null,"tipoGrafico":null,"valor":null,"novoNome":null,"motivo":null}]}.`;
  const resposta = await fetch(`${URL_OLLAMA}/api/generate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({
      model: MODELO_OLLAMA,
      prompt: tipoPedido === "acao" ? promptAcao : tipoPedido === "analise" ? promptAnalise : promptMensagem,
      stream: false,
      format: tipoPedido === "acao" ? esquemaAcaoSelecionada : esquemaRespostaMensagem,
      options: { temperature: 0, seed: 42 },
    }),
  });
  if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
  const dados = await resposta.json();
  const resultado = JSON.parse(String(dados.response || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
  if (tipoPedido !== "acao") return resultado;

  resultado.operacoes = resultado.operacoes.map((operacao, indice) => ({
    ...operacao,
    acao: classificacao.acoes[indice],
    coluna: classificacao.colunas[indice] ?? operacao.coluna,
  }));
  resultado.mensagem = mensagemDoPlano(resultado.operacoes);
  return resultado;
}

async function consultarOpenAI(comando, colunas, amostra, historico, signal) {
  if (!openai) throw Object.assign(new Error("OPENAI_API_KEY não configurada."), { status: 503 });
  const contextoDinamico = criarContextoDinamico(colunas, amostra);
  const resposta = await openai.responses.create({
    model: MODELO_OPENAI,
    instructions: `Você é o assistente do SITE IA e deve interpretar toda mensagem do usuário. Converse em português sobre a planilha. Considere o pedido atual, o contexto dinâmico das colunas e o histórico recente. Tolere erros leves de digitação, falta de acentos, preposições inadequadas e ordem informal das palavras, mas peça esclarecimento quando houver mais de uma interpretação segura. Quando o usuário apenas conversar, perguntar ou pedir uma análise, use tipo mensagem e nenhuma operação. Em conversa casual, responda com educação e deixe claro que trabalha exclusivamente com planilhas. Em pedidos de análise, apresente imediatamente de 2 a 5 observações concretas baseadas na amostra, citando colunas e números quando possível. Quando ele pedir uma ação, escolha até 5 operações entre ordenar, filtrar, renomear, remover, somar, criar_grafico, resetar e baixar. Em somar, informe a coluna numérica. Em criar_grafico de barras ou linha, informe coluna, colunaCategoria opcional e tipoGrafico. Para pizza, use tipoGrafico pizza, informe entre 2 e 12 nomes em colunas e repita o primeiro em coluna. Em resetar e baixar, use null nos demais campos. Use somente nomes oficiais presentes no contexto, não invente dados e explique brevemente o que fará em mensagem.`,
    input: JSON.stringify({
      pedidoAtual: comando.trim(),
      contextoDinamico,
      historico: historico.slice(-12),
      amostra: amostra.slice(0, 20),
    }),
    text: { format: { type: "json_schema", name: "resposta_site_ia", strict: true, schema: esquemaResposta } },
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

function iniciarServidor() {
  return app.listen(PORTA, "127.0.0.1", () => console.log(`Backend unificado do SITE IA em http://localhost:${PORTA}`));
}

if (require.main === module) iniciarServidor();

module.exports = { app, iniciarServidor, pedidoValido, validarResposta, criarContextoDinamico, esquemaResposta, ACOES_PERMITIDAS };
