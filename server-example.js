/*
 * Atalho de compatibilidade para iniciar o backend unificado.
 *
 * A escolha entre OpenAI (Nuvem) e Ollama (Local) acontece no seletor
 * da interface. Este arquivo preserva o comando `npm run start:openai`
 * sem manter uma segunda implementação da API.
 */
const { iniciarServidor } = require("./server-unificado");

console.log("Iniciando o backend unificado. Selecione Nuvem na interface para usar a OpenAI.");
iniciarServidor();
