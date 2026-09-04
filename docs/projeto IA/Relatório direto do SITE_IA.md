# Relatório direto do SITE_IA

## Visão geral

O SITE_IA é um protótipo web voltado à organização e análise de planilhas por meio de linguagem natural. O usuário pode carregar um arquivo, conversar sobre os dados e solicitar alterações sem precisar manipular diretamente fórmulas ou menus de uma ferramenta tradicional de planilhas.

## Objetivo

Facilitar a interação com dados tabulares, permitindo que comandos escritos em português sejam convertidos em operações estruturadas, validadas e aplicadas sobre a planilha no navegador.

## Arquitetura

```text
Usuário
  ↓
Interface HTML e CSS
  ↓
script.js + interpretador.js
  ↓
server-unificado.js
  ↓
OpenAI (Nuvem) ou Ollama (Local)
  ↓
Resposta estruturada e validada
  ↓
Operação aplicada à planilha no navegador
```

A IA não altera diretamente o arquivo. Ela interpreta o pedido e devolve uma resposta estruturada. O backend verifica se a operação e as colunas são válidas; somente depois disso o navegador executa a ação.

## Funcionalidades implementadas

- Importação de arquivos CSV, XLS e XLSX.
- Pré-visualização da planilha.
- Ordenação de dados.
- Filtragem de linhas.
- Soma de uma coluna.
- Renomeação de colunas.
- Remoção de colunas com confirmação.
- Análise estatística dos dados.
- Criação de gráficos de barras, linha e pizza.
- Exportação do resultado em CSV.
- Restauração dos dados originais.
- Alternância entre OpenAI e Ollama.
- Interpretação de comandos escritos livremente.
- Tolerância a introduções e pequenos erros de escrita.
- Classificação das colunas como numéricas, textuais, datas ou identificadores.

## Arquivos principais

- `index.html`: página inicial do projeto.
- `chat.html`: interface do chat, upload e visualização da planilha.
- `style.css`: estilos e organização visual.
- `script.js`: leitura do arquivo, interface e execução das operações.
- `interpretador.js`: identificação de ações explícitas nos comandos.
- `server-unificado.js`: integração com OpenAI e Ollama e validação das respostas.
- `server-example.js`: atalho para iniciar o backend unificado e selecionar a IA Nuvem.
- `server-ollama.js`: atalho para iniciar o backend unificado e selecionar a IA Local.
- `tests/server-unificado.test.js`: testes automatizados do backend e do interpretador.
- `.env`: configurações privadas, não enviado ao GitHub.
- `.env.example`: exemplo seguro das configurações necessárias.

## Fluxo de uma solicitação

1. O usuário carrega uma planilha.
2. O navegador identifica as colunas e cria uma representação dos dados.
3. O usuário escreve um pedido em linguagem natural.
4. O interpretador local tenta reconhecer ações explícitas e seguras.
5. Pedidos mais complexos são enviados ao backend.
6. O backend constrói um contexto dinâmico com colunas, tipos e amostra dos dados.
7. A OpenAI ou o Ollama interpreta o pedido.
8. O backend valida a resposta da IA.
9. O navegador executa a operação autorizada.
10. A tabela ou o gráfico atualizado é apresentado ao usuário.

## Segurança e validação

- A chave da OpenAI permanece somente no arquivo `.env`.
- O `.env` está protegido pelo `.gitignore`.
- O backend aceita conexões apenas do computador local.
- As ações retornadas pelas IAs são comparadas com uma lista permitida.
- Nomes de colunas são validados antes da execução.
- Renomeações e remoções exigem confirmação.
- Conteúdo vindo da planilha é tratado antes de ser exibido como HTML.
- A exportação CSV possui proteção contra fórmulas potencialmente perigosas.
- Existem limites de tamanho, linhas e colunas para os arquivos importados.

## Qualidade atual

- Seis testes automatizados aprovados.
- Nenhum erro de sintaxe detectado.
- Nenhuma vulnerabilidade conhecida nas dependências instaladas.
- Backend principal unificado para as duas IAs.
- Graphify utilizado para manter o mapa técnico do projeto atualizado.

## Limitações e problemas restantes

1. A ordenação ainda utiliza `parseFloat()` e pode interpretar incorretamente números no formato brasileiro, como `1.234,56`.
2. A identificação automática do cabeçalho pode confundir uma linha de dados com o cabeçalho verdadeiro.
3. A IA recebe uma amostra de até 20 linhas; portanto, uma análise produzida pelo modelo não representa necessariamente toda a planilha.
4. Somente a primeira aba do arquivo Excel é importada.
5. A exportação em CSV não preserva fórmulas, estilos ou múltiplas abas.
6. A biblioteca SheetJS é carregada por CDN e depende de acesso à internet.
7. Ainda não existem testes automatizados completos da interface no navegador.
8. Pedidos muito ambíguos ou compostos ainda dependem da capacidade do modelo selecionado.

## Como executar

No diretório do projeto, executar:

```powershell
npm.cmd start
```

Depois, abrir:

```text
http://localhost:3100/chat.html
```

Para utilizar o Ollama localmente, ele também deve estar em execução:

```powershell
ollama serve
```

## Avaliação acadêmica

O projeto é adequado como protótipo acadêmico e de portfólio porque demonstra integração entre interface web, backend, inteligência artificial local e em nuvem, validação de comandos e processamento de planilhas.

Para fortalecer sua avaliação científica, ainda são recomendados:

- Definição de uma metodologia de testes.
- Criação de um conjunto padronizado de comandos.
- Medição da taxa de acerto de cada operação.
- Comparação entre OpenAI e diferentes modelos do Ollama.
- Avaliação do tempo de resposta.
- Testes com usuários.
- Registro e análise de comandos incorretos ou ambíguos.
- Discussão sobre privacidade, custo e execução local.

## Estado geral

O SITE_IA encontra-se funcional como protótipo, com arquitetura organizada, backend unificado, validações de segurança e testes básicos. Ainda não deve ser tratado como um produto pronto para produção, principalmente devido às limitações na importação, precisão de comandos complexos e cobertura de testes da interface.

## Próximas etapas recomendadas

- Corrigir a ordenação de números em formato brasileiro.
- Melhorar a identificação do cabeçalho.
- Criar testes automatizados para todas as operações da interface.
- Adicionar suporte a múltiplas abas.
- Permitir exportação em XLSX.
- Criar uma avaliação comparativa entre os modelos de IA.
- Documentar resultados, erros e métricas obtidas durante os testes.
