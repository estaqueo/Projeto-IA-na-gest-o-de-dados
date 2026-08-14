# Fluxo geral

1. O usuário escreve no navegador.
2. `processarComando()` tenta reconhecer uma função conhecida pelo texto e pelos nomes reais das colunas.
3. Se reconhecer, o frontend valida os argumentos e executa somente essa função.
4. Se não reconhecer, envia mensagem, histórico, colunas e amostra ao backend.
5. O backend consulta OpenAI ou Ollama e valida a resposta.
6. O frontend mostra a conversa ou executa apenas operações permitidas.
7. A tabela e o chat são atualizados.

[[Visão geral]] · [[Processo no Ollama]] · [[Processo na OpenAI]]
