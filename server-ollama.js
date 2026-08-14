const express = require('express');
const cors = require('cors');
const app = express();
const ollamaUrl = 'http://127.0.0.1:11434/api/generate';
const modelo = 'llama3.2:3b';

app.use(cors());
app.use(express.json());

app.get('/api/saude', async (_req, res) => {
  try {
    const resposta = await fetch('http://127.0.0.1:11434/api/tags');
    if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
    res.json({ ok: true, provedor: 'ollama', modelo });
  } catch (_erro) {
    res.status(503).json({ ok: false, motivo: 'O Ollama não está acessível. Abra o aplicativo Ollama ou execute "ollama serve".' });
  }
});

app.post('/api/reorganizar', async (req, res) => {
  const { comando, colunas, amostra } = req.body;
  if (typeof comando !== 'string' || !comando.trim() || !Array.isArray(colunas) || !colunas.length) {
    return res.status(400).json({ acao: 'erro', motivo: 'Faltou um comando ou a lista de colunas.' });
  }

  const prompt = `Você traduz pedidos em português sobre uma planilha em UMA ação JSON.
                  Colunas disponíveis: ${colunas.join(', ')}.
                  Responda SOMENTE com JSON, sem texto extra, em um destes formatos:
                  {"acao":"ordenar","coluna":"...","ordem":"asc"|"desc"}
                  {"acao":"filtrar","coluna":"...","valor":"..."}
                  {"acao":"renomear","coluna":"...","novoNome":"..."}
                  {"acao":"remover","coluna":"..."}
                  Se o pedido não fizer sentido com as colunas disponíveis, responda:
                  {"acao":"erro","motivo":"explicação curta"}
                  Pedido: "${comando}"
                  Amostra dos dados: ${JSON.stringify((amostra || []).slice(0, 20))}`;

  try {
    const respostaOllama = await fetch(ollamaUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: modelo,
        prompt: prompt,
        stream: false,
        format: 'json'
      })
    });

    if (!respostaOllama.ok) {
      throw new Error(`Ollama respondeu ${respostaOllama.status}. Ele está rodando? Tente "ollama serve".`);
    }

    const dados = await respostaOllama.json();
    const texto = String(dados.response || '').replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
    const acao = JSON.parse(texto);

    const acoesPermitidas = ['ordenar', 'filtrar', 'renomear', 'remover', 'erro'];
    if (!acoesPermitidas.includes(acao.acao)) {
      return res.status(422).json({ acao: 'erro', motivo: 'O Ollama devolveu uma ação desconhecida.' });
    }

    if (acao.acao !== 'erro') {
      const normalizar = valor => String(valor || '').trim().toLocaleLowerCase('pt-BR');
      const colunaReal = colunas.find(coluna => normalizar(coluna) === normalizar(acao.coluna));
      if (!colunaReal) {
        return res.status(422).json({
          acao: 'erro',
          motivo: `A coluna "${acao.coluna || ''}" não existe. Colunas disponíveis: ${colunas.join(', ')}.`
        });
      }
      acao.coluna = colunaReal;
    }

    res.json(acao);
  } catch (erro) {
    console.error(erro);
    const motivo = erro.cause?.code === 'ECONNREFUSED' || erro.message === 'fetch failed'
      ? 'Não foi possível conectar ao Ollama. Abra o aplicativo Ollama ou execute "ollama serve".'
      : `Resposta inválida do Ollama: ${erro.message}`;
    res.status(503).json({ acao: 'erro', motivo });
  }
});

const porta = 3000;
app.listen(porta, () => console.log(`Backend local (Ollama) do SITE IA rodando em http://localhost:${porta}`));
