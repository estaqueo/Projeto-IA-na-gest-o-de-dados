/*
 * Atalho de compatibilidade para iniciar o backend unificado.
 *
 * A escolha entre Ollama (Local) e OpenAI (Nuvem) acontece no seletor
 * da interface. Este arquivo preserva o comando `npm run start:ollama`
 * sem manter uma segunda implementação da API.
 */
const { iniciarServidor } = require("./server-unificado");

console.log("Iniciando o backend unificado. Selecione Local na interface para usar o Ollama.");
iniciarServidor();
