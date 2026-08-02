# IAs integradas ao Fólio

| OpenAI | Ollama |
| --- | --- |
| Requer internet e uma chave de API válida | Pode executar o modelo localmente |
| Pode gerar cobrança por uso da API | Não possui cobrança por requisição local |
| A qualidade depende do modelo remoto selecionado | A qualidade depende do modelo e do computador |
| Recebe comando, histórico, colunas e amostra dos dados | Processa o mesmo contexto no computador local |
| Não exige processamento local intenso | Pode exigir mais memória e processamento |

As duas opções utilizam o mesmo protocolo estruturado e o mesmo backend unificado. A planilha completa não é enviada aos modelos; o sistema utiliza os nomes das colunas, o histórico recente e até 20 linhas de amostra.
