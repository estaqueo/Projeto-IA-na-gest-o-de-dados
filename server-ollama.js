const express = require('express');
const cors = require('cors');
const app = express();
const ollamaUrl = 'http://localhost:11434/api/generate';
const modelo = 'llama3.2:3b';

app.use(cors());
app.use(express.json());

app.post('/api/reorganizar', async (req, res) => {
  const { comando, colunas, amostra } = req.body;
  if (!comando || !colunas) {
    return res.status(400).json({ erro: 'Faltou "comando" ou "colunas" no pedido.' });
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
    const acao = JSON.parse(dados.response);
    res.json(acao);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ acao: 'erro', motivo: erro.message });
  }
});

const porta = 3000;
app.listen(porta, () => console.log(`Backend local (Ollama) do Fólio rodando em http://localhost:${porta}`));