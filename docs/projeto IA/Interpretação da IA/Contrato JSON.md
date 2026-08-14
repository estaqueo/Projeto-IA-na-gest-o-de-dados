# Contrato JSON

Uma conversa retorna `tipo: "mensagem"`, o texto produzido pela IA e uma lista vazia de operações.

Uma alteração retorna `tipo: "acao"`, uma explicação e uma lista com até cinco operações estruturadas.

O mesmo formato é exigido da OpenAI e do Ollama. Respostas inválidas são rejeitadas pelo backend.

[[Processo no Ollama]] · [[Processo na OpenAI]] · [[Funções disponíveis]]
