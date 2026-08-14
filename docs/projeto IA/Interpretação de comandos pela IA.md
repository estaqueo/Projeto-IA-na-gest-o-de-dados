---
tags:
  - SITE_IA
  - arquitetura
  - inteligência-artificial
status: implementado
atualizado: 2026-08-14
---

# Interpretação híbrida de comandos

## Objetivo da restauração

Restaurar a previsibilidade que existia antes de todas as mensagens serem obrigatoriamente interpretadas pela IA. As funções foram mantidas, mas os comandos explícitos voltaram a ser reconhecidos pelo frontend antes de qualquer consulta ao modelo.

## Fluxo geral

1. O usuário escreve uma mensagem no navegador.
2. `processarComando()` chama `tentarExecutarComandoDireto()`.
3. O interpretador compara o pedido com padrões conhecidos e localiza o nome real da coluna sem diferenciar maiúsculas ou acentos.
4. Quando encontra uma função, executa somente essa operação pelo `aplicarAcao()`.
5. Quando não encontra, envia a mensagem, o histórico, as colunas e uma amostra ao backend.
6. OpenAI ou Ollama responde à conversa ou devolve operações estruturadas.
7. O backend e o frontend validam qualquer operação escolhida pela IA.

## Funções preservadas

- `ordenar`
- `filtrar`
- `renomear`
- `remover`
- `somar`
- `criar_grafico` (barras, linha e pizza)
- `analisar`
- `resetar`
- `baixar`

Renomear e remover continuam exigindo confirmação do usuário. A IA não cria funções novas nem executa código arbitrário.

## Papel de cada parte

- **Interpretador local:** reconhece comandos explícitos e escolhe a função de maneira determinística.
- **IA:** responde conversas e trata pedidos que não correspondem diretamente aos comandos conhecidos.
- **Backend:** consulta o provedor e valida respostas estruturadas.
- **Frontend:** valida argumentos, executa funções permitidas e atualiza a interface.

## Motivo técnico

Modelos de linguagem são probabilísticos. Delegar a eles a escolha de todas as funções fez pedidos simples, como “somar a coluna Frete”, ocasionalmente produzirem outra operação. O fluxo híbrido mantém linguagem natural e conversa, mas retira essa incerteza dos comandos explícitos.

## Arquivos relacionados

- `script.js`: reconhecimento direto, envio à IA e execução das ações.
- `server-unificado.js`: consulta aos provedores e validação.
- `chat.html`: interface do usuário.
- [[IAS imbutidas no projeto]]
- [[Análise e checklist SITE_IA]]
