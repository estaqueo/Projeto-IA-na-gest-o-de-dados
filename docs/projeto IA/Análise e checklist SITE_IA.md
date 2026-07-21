---
tags:
  - projeto
  - SITE_IA
  - inteligência-artificial
  - checklist
status: em-desenvolvimento
atualizado: 2026-07-21
---

# SITE_IA — explicação e checklist

## O que é o projeto

O **SITE_IA (Fólio)** é um protótipo web para facilitar a organização de dados em planilhas por meio de comandos em linguagem natural. O usuário envia um arquivo CSV ou Excel e escreve uma solicitação, como “ordene por preço”, “filtre a categoria bebidas” ou “renomeie esta coluna”.

A IA não modifica a planilha diretamente. Ela interpreta o pedido e devolve uma ação estruturada; depois, o JavaScript do site valida e executa essa ação sobre os dados. Essa separação torna o comportamento mais controlável e adequado a um protótipo acadêmico.

## Como funciona atualmente

1. O navegador importa a primeira aba de um arquivo CSV, XLS ou XLSX.
2. O site mostra uma pré-visualização dos dados.
3. O usuário envia uma instrução em português.
4. O backend escolhido consulta a **OpenAI** ou o **Ollama local**.
5. A IA converte a instrução em JSON com uma ação permitida.
6. O navegador ordena, filtra, renomeia ou remove uma coluna.
7. O resultado pode ser baixado como CSV.

## 🔄 Alternância entre as IAs

O site agora possui um **interruptor de provedor** no cabeçalho:

- **Esquerda — OpenAI:** usa a API remota configurada pela chave protegida no `.env`.
- **Direita — Ollama:** usa o modelo local `llama3.2:3b`.

Os dois provedores passam pelo mesmo `server-unificado.js`, na porta `3000`. Ao mover o interruptor, o Fólio:

1. cancela a solicitação que estiver em andamento;
2. mostra **“Mudando de IA…”**;
3. consulta `/api/saude` para verificar o novo provedor;
4. ativa a nova IA quando ela estiver disponível;
5. volta ao provedor anterior e mostra o motivo se a troca falhar;
6. salva a escolha no navegador para a próxima visita.

Ao selecionar o Ollama, o backend procura o executável em `AppData/Local/Programs/Ollama/ollama.exe`, inicia `ollama serve` de forma oculta quando necessário e aguarda a porta local `11434`. O navegador não encerra processos do Windows; ele cancela apenas a requisição ativa, evitando interferência em outros programas.

> [!info] Relação com os objetivos do mapa
> O protótipo já demonstra uma IA atuando sobre uma base de dados. Para comprovar melhoria da gestão e apoio à maximização de lucros, ainda é necessário transformar dados em indicadores gerenciais e avaliar os resultados com um método científico.

## ✅ Concluído

- [x] Criar a página inicial e a interface de chat do Fólio.
- [x] Permitir selecionar ou arrastar arquivos CSV, XLS e XLSX.
- [x] Ler a primeira aba da planilha no navegador com SheetJS.
- [x] Exibir nome, quantidade de linhas, colunas e pré-visualização.
- [x] Implementar ordenação crescente e decrescente.
- [x] Implementar filtro por valor.
- [x] Implementar renomeação de coluna.
- [x] Implementar remoção de coluna.
- [x] Implementar restauração dos dados carregados.
- [x] Permitir baixar o resultado em CSV.
- [x] Criar backend Node.js/Express para a API da OpenAI.
- [x] Exigir resposta estruturada da OpenAI para as ações suportadas.
- [x] Criar backend alternativo para o Ollama local.
- [x] Configurar o modelo local `llama3.2:3b` e confirmar sua execução.
- [x] Criar backend unificado para selecionar OpenAI ou Ollama pela mesma porta.
- [x] Criar interruptor visual para alternar o provedor de IA.
- [x] Exibir “Mudando de IA…” durante a troca.
- [x] Cancelar a requisição ativa quando o provedor for alterado.
- [x] Verificar a disponibilidade do provedor pelo endpoint `/api/saude`.
- [x] Restaurar o provedor anterior quando a troca falhar.
- [x] Salvar no navegador a última IA selecionada.
- [x] Iniciar automaticamente o serviço do Ollama quando ele estiver instalado e inativo.
- [x] Localizar automaticamente o verdadeiro cabeçalho de planilhas que possuem título ou linhas vazias no início.
- [x] Ignorar cabeçalhos e linhas completamente vazios durante a importação.
- [x] Criar scripts `npm start`, `npm run start:ollama` e `npm run check`.
- [x] Guardar a chave da API em `.env` e ignorar esse arquivo no Git.
- [x] Tratar no backend erros de autenticação, limite e falta de créditos da OpenAI.
- [x] Inicializar o repositório Git e configurar o repositório remoto.

## 🟡 Parcialmente concluído

- [ ] **Conversa livre com a IA:** o chat interpreta solicitações ligadas às quatro ações, mas ainda não é um assistente conversacional completo.
- [ ] **Uso da OpenAI:** a integração existe, mas depende de uma chave válida e saldo de API; o erro `429 insufficient_quota` impede requisições sem créditos.
- [ ] **Uso do Ollama:** funciona localmente como intérprete de ações, possui validação de colunas e inicialização automática, mas ainda precisa de testes com diferentes modelos e comandos ambíguos.
- [ ] **Documentação:** existem README e anotações no Obsidian, porém falta um guia completo de instalação, arquitetura e uso.
- [ ] **Versionamento:** o Git está configurado, mas há alterações locais em `README.md` e `script.js` que precisam ser revisadas e publicadas.
- [ ] **Privacidade:** com o Ollama os dados podem permanecer locais; com a OpenAI, amostras e nomes de colunas são enviados à API e isso deve ser informado ao usuário.

## ⚠️ Correções prioritárias

- [x] Fazer o frontend reconhecer `acao: "erro"` e mostrar o motivo devolvido pela IA.
- [x] Cancelar uma solicitação em andamento durante a troca de provedor.
- [x] Validar se a coluna realmente existe antes de ordenar, filtrar, renomear ou remover.
- [x] Impedir nomes de coluna vazios ou duplicados na renomeação.
- [x] Tratar campos ausentes nas respostas do modelo para evitar erros com `trim()` ou conversões.
- [x] Revisar o comportamento de “resetar” depois da remoção de uma coluna.
- [ ] Desabilitar o envio ou impedir comandos duplicados enquanto a mesma solicitação estiver sendo processada.
- [ ] Revisar a geração do CSV para escapar corretamente vírgulas, aspas e quebras de linha.
- [x] Aplicar no backend Ollama validação de ações, colunas e mensagens de indisponibilidade.
- [ ] Corrigir a codificação dos textos antigos do Obsidian que aparecem como `NÃ£o`, `gestÃ£o` e semelhantes.

## ⬜ Funcionalidades que ainda faltam

- [ ] Permitir escolher e processar várias abas da planilha.
- [ ] Exportar XLSX preservando tipos, abas e, quando possível, formatação.
- [ ] Adicionar operações como agrupar, somar, calcular média, mínimo, máximo e contagem.
- [ ] Criar indicadores gerenciais e KPIs a partir dos dados.
- [ ] Gerar gráficos, painéis e relatórios explicativos.
- [ ] Permitir encadear várias ações em uma única conversa.
- [ ] Adicionar histórico e opção clara de desfazer/refazer.
- [ ] Implementar interpretação por ferramentas (*tool calling*) ou plano de ações, mantendo validação determinística antes de alterar dados.
- [x] Sinalizar qual backend está ativo: OpenAI ou Ollama.
- [x] Mostrar estado de troca, conexão e diagnóstico básico da IA dentro do site.
- [ ] Criar tratamento visual para arquivo inválido, planilha vazia e dados muito grandes.
- [ ] Criar testes unitários para cada ação e testes integrados do upload ao download.
- [ ] Restringir CORS, validar tamanho das requisições e adicionar limite de uso.
- [ ] Adicionar autenticação caso o sistema seja publicado.
- [ ] Publicar uma versão demonstrativa e definir uma política de privacidade.

## 🔬 Etapas para sustentar a inovação científica

- [ ] Definir claramente o problema de pesquisa e a hipótese testada.
- [ ] Delimitar o público-alvo e os tipos de planilha avaliados.
- [ ] Fazer revisão bibliográfica sobre gestão de dados, IA generativa e apoio à decisão.
- [ ] Comparar o Fólio com ferramentas e trabalhos semelhantes.
- [ ] Definir métricas: tempo de execução, taxa de acerto, quantidade de erros e facilidade de uso.
- [ ] Comparar tarefas manuais com as mesmas tarefas realizadas no Fólio.
- [ ] Realizar testes com usuários e registrar resultados de forma ética.
- [ ] Relacionar os indicadores produzidos a decisões gerenciais; não afirmar maximização de lucros sem evidência experimental.
- [ ] Descrever arquitetura, limitações, riscos de respostas incorretas e proteção dos dados.
- [ ] Analisar os resultados e registrar se a hipótese foi confirmada ou rejeitada.
- [ ] Revisar o artigo, referências e formatação acadêmica final.

## Ordem recomendada de execução

1. Testar o interruptor e todas as ações com OpenAI e Ollama.
2. Impedir comandos duplicados e concluir a revisão da exportação CSV.
3. Implementar agregações, KPIs, gráficos e relatórios.
4. Criar testes automatizados e uma planilha-padrão de avaliação.
5. Documentar instalação, privacidade e limitações.
6. Executar o experimento científico e escrever os resultados no artigo.

## Estado resumido

**Protótipo funcional para reorganização básica de uma planilha:** sim.  
**Alternância entre OpenAI e Ollama:** implementada, com diagnóstico e cancelamento de requisições.  
**Assistente conversacional completo:** ainda não.  
**Sistema gerencial com relatórios e apoio comprovado à decisão:** ainda não.  
**Projeto pronto para apresentação científica final:** ainda não; precisa de avaliação experimental, resultados e documentação.
