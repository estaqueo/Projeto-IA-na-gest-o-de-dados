# Visão geral da interpretação híbrida

Os comandos conhecidos da planilha são reconhecidos primeiro pelo interpretador determinístico do frontend. Assim, pedidos como ordenar, filtrar, somar e criar gráficos executam sempre a função solicitada, sem depender da escolha probabilística do modelo.

Quando a mensagem não corresponde a uma função conhecida, ela é enviada ao provedor selecionado (OpenAI ou Ollama), que responde à conversa ou interpreta o pedido livre. A IA não executa JavaScript nem altera os dados diretamente.

[[Interpretação de comandos pela IA|Nota completa]] · [[Fluxo geral]] · [[Segurança e validação]]
