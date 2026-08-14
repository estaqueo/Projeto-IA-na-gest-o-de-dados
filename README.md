# SITE IA — IA aplicada à gestão de dados

O SITE IA é uma aplicação web que utiliza inteligência artificial para facilitar a organização e análise de planilhas através de linguagem natural. Esta ferramenta permite que os usuários importem arquivos nos formatos CSV ou Excel, proporcionando uma interação mais intuitiva com os dados. Os usuários podem conversar sobre as informações contidas nas planilhas e solicitar operações como ordenar, filtrar, renomear, remover e somar colunas, além de criar gráficos. Para realizar essas tarefas, o SITE IA utiliza a tecnologia de inteligência artificial da OpenAI ou do Ollama como seu provedor de IA, tornando o processo de manipulação de dados mais acessível e eficiente.

## Sobre o projeto

Resolver um possível problema que é a perda de tempo dos gestores na montagem de relatórios gerenciais.

## Objetivos

O projeto tem como objetivo desenvolver e avaliar uma interface conversacional capaz de auxiliar usuários na organização e análise de dados armazenados em planilhas.

## Funcionalidades

- Upload de CSV e Excel
- Pré-visualização da planilha
- Conversa em linguagem natural
- Tolerância a pequenos erros de digitação e pedidos ambíguos
- Ordenação, filtragem, renomeação e remoção
- Soma de colunas numéricas
- Gráficos de barras, linhas e pizza
- Gráfico de pizza com 2 a 12 colunas numéricas
- Encadeamento de operações
- Confirmação de ações destrutivas
- Alternância entre OpenAI e Ollama
- Download da planilha modificada

## Como funciona

O usuário carrega uma planilha no navegador e envia uma solicitação em linguagem natural. O navegador encaminha o comando e uma amostra dos dados ao backend, que consulta a IA selecionada — OpenAI ou Ollama. A IA interpreta o pedido e retorna operações estruturadas. Após a validação do backend, o navegador executa as alterações na planilha e permite baixar o resultado em CSV.

## Arquitetura

A interface é formada por index.html e chat.html, enquanto style.css controla o visual. O script.js lê, exibe e altera a planilha no navegador. O server-unificado.js recebe as solicitações, consulta a OpenAI ou o Ollama e valida as operações retornadas. Os arquivos server-example.js e server-ollama.js são versões anteriores usadas para testar cada IA separadamente.

## Tecnologias utilizadas

HTML5: estrutura das páginas.
CSS3: aparência e responsividade.
JavaScript: interação, leitura e alteração das planilhas.
SheetJS: processamento de arquivos CSV e Excel no navegador.
Node.js: execução do backend.
Express: criação das rotas da API.
OpenAI API: interpretação remota dos comandos.
Ollama: execução local de modelos de linguagem.
dotenv: carregamento seguro das variáveis do arquivo .env.
Git e GitHub: versionamento e armazenamento do projeto.

## Requisitos

Node.js 18 ou superior: necessário para executar o backend.
npm: utilizado para instalar as dependências e iniciar o projeto.
Ollama: necessário para utilizar a inteligência artificial local.
Modelo llama3.2:3b: modelo local padrão utilizado pelo projeto.
Chave da OpenAI API: opcional, necessária somente para utilizar a IA remota.
Navegador moderno: como Chrome, Edge, Firefox ou Brave. A interface deve ser aberta pelo próprio backend, sem Live Server ou Live Preview.

## Instalação

Clone o repositório e acesse a pasta do projeto:
    git clone https://github.com/estaqueo/Projeto-IA-na-gest-o-de-dados.git
    cd Projeto-IA-na-gest-o-de-dados
Depois, instale as dependências:
    npm.cmd install
Para utilizar o Ollama, instale o modelo local:
    ollama pull llama3.2:3b

## Configuração

crie o arquivo .env copiando o .env.example e configure nele a chave da OpenAI, os modelos utilizados e a porta do servidor. A chave é opcional e o arquivo .env nunca deve ser enviado ao GitHub.

## Executando o projeto

Execute `npm.cmd start` para iniciar o backend na porta 3100. Depois, abra `http://localhost:3100/` no navegador. Não use o Live Server ou Live Preview para este projeto, pois outra instância pode ocupar a porta da API e carregar uma versão diferente do backend.

## Exemplos de comandos

"Qual é o maior valor da planilha?”
“Resuma os dados apresentados.”
“Ordene a coluna Preço do maior para o menor.”
“Filtre as linhas onde a Categoria seja Bebidas.”
“Renomeie a coluna Valor para Preço.”
“Remova a coluna Observações.”
“Filtre por Camisas e depois ordene pelo Lucro.”
“Crie um gráfico de pizza de Receita Bruta, Custo Total e Lucro Líquido.”

Perguntas como “Qual é o maior valor?” ou “Resuma os dados” analisam somente a amostra de até 20 linhas enviada ao modelo, não necessariamente a planilha inteira. A precisão também depende do modelo llama3.2:3b e dos nomes corretos das colunas.

## Estrutura de pastas

index.html: página inicial do projeto.
chat.html: interface do chat e da planilha.
style.css: aparência e organização visual do site.
script.js: leitura, visualização, alteração e download da planilha.
server-unificado.js: backend principal que conecta OpenAI e Ollama.
server-example.js: atalho compatível que inicia o backend unificado para uso da OpenAI.
server-ollama.js: atalho compatível que inicia o backend unificado para uso do Ollama.
package.json: dependências e comandos do projeto.
.env: configurações privadas e chave da OpenAI.
.env.example: modelo seguro para criar o .env.
docs/: documentação acadêmica, checklist e mapa mental.
node_modules/: bibliotecas instaladas pelo npm.

## API do backend

Rotas `/api/saude` e `/api/reorganizar`.

## Segurança

A chave da OpenAI fica armazenada no arquivo .env e é utilizada somente pelo backend, sem ser exposta no navegador ou enviada ao GitHub. O servidor aceita apenas conexões locais e a interface usa a mesma origem da API. Conteúdo importado é escapado antes de aparecer no chat, e a exportação CSV protege células que poderiam ser interpretadas como fórmulas. Operações estruturais, como renomear ou remover colunas, exigem confirmação.

## Estado atual e limitações

Atualmente, já funcionam o carregamento e a pré-visualização de planilhas, a conversa com OpenAI ou Ollama, a alternância entre as IAs, as operações de ordenar, filtrar, renomear, remover e somar colunas, a geração de gráficos de barras, linhas e pizza e o download em CSV. O upload aceita até 15 MB, 50.000 linhas e 200 colunas.

Já existem testes automatizados básicos do backend e das validações. Ainda estão em desenvolvimento testes completos da interface, suporte a múltiplas abas, exportação em Excel, novas operações, tratamento avançado de planilhas irregulares e avaliação científica com usuários.

## Metodologia e avaliação científica

O protótipo poderá ser avaliado por meio de testes com usuários e diferentes planilhas, medindo a precisão na interpretação dos comandos, o tempo para concluir tarefas, a quantidade de erros ou correções e a facilidade de uso. Os resultados também poderão comparar o desempenho da OpenAI com o Ollama.

## Próximas etapas

Ampliar os testes automatizados para cobrir upload, todas as ações e download pelo navegador.
Adicionar novas operações para planilhas.
Melhorar o tratamento de arquivos irregulares.
Suportar múltiplas abas.
Permitir exportação em Excel.
Aprimorar a precisão dos comandos.
Realizar testes com usuários.
Comparar o desempenho da OpenAI e do Ollama.
Registrar e analisar os resultados acadêmicos.
Preparar o sistema para implantação online.

## Autor
Autor:
    Miguel Oliveira
    Bruno Ribeiro
    Vitor pinheiro
