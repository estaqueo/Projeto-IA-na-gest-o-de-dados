# IAs integradas ao SITE IA

| OpenAI (Nuvem) | Ollama (Local) |
| --- | --- |
| Requer internet e uma chave de API válida | Pode executar o modelo localmente |
| Pode gerar cobrança por uso da API | Não possui cobrança por requisição local |
| A qualidade depende do modelo remoto selecionado | A qualidade depende do modelo e do computador |
| Recebe contexto somente quando o interpretador local não resolve o pedido | Recebe o mesmo contexto no computador local |

## Interpretação híbrida das mensagens

O frontend reconhece primeiro os comandos conhecidos: ordenar, filtrar, renomear, remover, somar, criar gráficos, analisar, resetar e baixar. Essa etapa determinística evita que a IA escolha uma função diferente da solicitada.

As mensagens que não correspondem diretamente a essas funções são enviadas à IA selecionada. Dessa forma, OpenAI e Ollama continuam responsáveis pelas conversas casuais e pelos pedidos livres, enquanto as operações explícitas mantêm o comportamento estável anterior.

A planilha completa não é enviada aos modelos; quando uma consulta à IA é necessária, o sistema utiliza os nomes das colunas, o histórico recente e até 20 linhas de amostra.

Veja o processo completo em [[Interpretação de comandos pela IA]].
