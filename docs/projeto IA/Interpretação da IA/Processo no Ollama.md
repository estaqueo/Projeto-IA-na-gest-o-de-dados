# Processo no Ollama

O modelo local é consultado em duas etapas:

1. `classificarPedidoOllama()` decide se o pedido é uma conversa ou uma ação.
2. `consultarOllama()` solicita a resposta casual ou a seleção estruturada das funções.

As duas decisões pertencem à IA. Não há uma lista de palavras-chave escolhendo a operação antes do modelo.

[[Fluxo geral]] · [[Contrato JSON]] · [[Desempenho]]
