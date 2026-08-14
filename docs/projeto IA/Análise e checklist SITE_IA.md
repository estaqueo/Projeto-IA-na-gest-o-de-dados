---
tags:
  - projeto
  - SITE_IA
  - inteligência-artificial
  - checklist
status: em-desenvolvimento
atualizado: 2026-08-02
---

# SITE_IA — explicação e checklist

## O que é o projeto

O **SITE IA** é um protótipo web para facilitar a organização de dados em planilhas por meio de comandos em linguagem natural. O usuário envia um arquivo CSV ou Excel e escreve uma solicitação, como “ordene por preço”, “filtre a categoria bebidas” ou “renomeie esta coluna”.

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

Os dois provedores passam pelo mesmo `server-unificado.js`, na porta `3000`. Ao mover o interruptor, o SITE IA:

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

- [x] Criar a página inicial e a interface de chat do SITE IA.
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
- [x] Permitir conversa livre sem obrigar a IA a alterar a planilha.
- [x] Manter até 12 mensagens de histórico para dar contexto à conversa.
- [x] Limitar o histórico e a amostra enviados aos provedores.
- [x] Padronizar respostas como `mensagem` ou `acao` para as duas IAs.
- [x] Permitir até cinco operações em uma única solicitação.
- [x] Executar filtros e ordenações de forma encadeada.
- [x] Exigir confirmação antes de renomear ou remover uma coluna.
- [x] Bloquear o campo e o botão de envio enquanto a IA processa.
- [x] Usar esquema estruturado e temperatura zero no Ollama.
- [x] Exigir resposta de ação do Ollama quando houver um verbo explícito de alteração.
- [x] Criar scripts `npm start`, `npm run start:ollama` e `npm run check`.
- [x] Guardar a chave da API em `.env` e ignorar esse arquivo no Git.
- [x] Tratar no backend erros de autenticação, limite e falta de créditos da OpenAI.
- [x] Inicializar o repositório Git e configurar o repositório remoto.
- [x] Reestruturar o README em UTF-8 com apresentação, objetivo, arquitetura, requisitos, instalação, configuração e uso.
- [x] Documentar no README as funcionalidades, limitações, segurança, avaliação científica e próximas etapas.
- [x] Registrar que a OpenAI recebe comando, histórico, colunas e até 20 linhas de amostra.

## 📘 README e documentação

O `README.md` foi revisado para funcionar como documentação técnica e acadêmica inicial do SITE IA. Ele não substitui o artigo ou relatório científico, mas permite que professores, avaliadores, desenvolvedores e usuários compreendam o propósito do protótipo e consigam executá-lo.

O documento agora reúne:

- descrição curta, objetivo e estado acadêmico do projeto;
- funcionalidades implementadas e limitações atuais;
- fluxo entre usuário, navegador, backend, IA e planilha;
- diagrama da arquitetura e explicação dos arquivos principais;
- tecnologias, requisitos, instalação e configuração segura do `.env`;
- comandos de execução e fluxo de utilização;
- exemplos de perguntas e alterações compatíveis com OpenAI e Ollama;
- endpoints do backend e operações estruturadas permitidas;
- proteção da chave, confirmação de ações e aviso sobre envio de amostras à OpenAI;
- proposta de avaliação acadêmica e roadmap.

> [!important] Escopo acadêmico
> O README apresenta o software e sua reprodutibilidade. Fundamentação teórica, metodologia experimental, resultados, discussão e referências deverão permanecer no artigo ou relatório acadêmico.

## 💬 Conversa livre com a planilha

O SITE IA agora diferencia **conversa** de **alteração**. O usuário pode perguntar o que os dados mostram, pedir explicações ou continuar um assunto sem obrigar a IA a modificar a tabela. A resposta comum aos dois provedores é:

```json
{
  "tipo": "mensagem",
  "mensagem": "Resposta em português para o usuário.",
  "operacoes": []
}
```

Quando há uma solicitação de mudança, `tipo` passa a ser `acao` e a resposta inclui as ferramentas propostas. A mensagem da IA é sempre mostrada antes de qualquer alteração.

## 🧠 Histórico e contexto

- O navegador mantém as últimas **12 mensagens** entre usuário e assistente.
- Cada mensagem é limitada a 2.000 caracteres.
- O histórico é enviado ao provedor junto com o novo pedido, os nomes das colunas e até 20 linhas de amostra.
- Um novo arquivo limpa o histórico para não misturar duas planilhas.
- A planilha inteira não é enviada à IA, reduzindo custo, processamento e exposição de dados.
- Comandos explícitos são reconhecidos primeiro pelo interpretador determinístico do frontend.
- Somente mensagens não reconhecidas diretamente são enviadas à IA selecionada com o histórico e a amostra.
- A explicação detalhada dessa arquitetura está em [[Interpretação de comandos pela IA]].

## 🛠️ Ferramentas da planilha

A IA pode propor até **cinco operações em sequência**:

1. `ordenar` — coluna e ordem crescente ou decrescente;
2. `filtrar` — coluna e valor procurado;
3. `renomear` — coluna atual e novo nome;
4. `remover` — coluna que será excluída;
5. `somar` — calcula a soma de todos os valores numéricos da coluna atual;
6. `criar_grafico` — cria gráficos de barras, linha ou pizza com as colunas escolhidas;
7. `resetar` — restaura os dados originais carregados;
8. `baixar` — prepara o download da planilha atual em CSV.

O backend não aceita JavaScript gerado pela IA. Ele aceita somente essas ferramentas estruturadas. O frontend executa cada ferramenta usando funções determinísticas já existentes. Filtros agora atuam sobre o resultado atual, permitindo pedidos compostos como “filtre as camisas e depois ordene pelo lucro”.

## 🛡️ Validação e confirmação

- O backend valida o formato completo da resposta.
- São aceitas no máximo cinco operações.
- Toda coluna precisa existir na planilha.
- A validação acompanha renomeações e remoções entre operações consecutivas.
- Ordenação exige `asc` ou `desc`; filtro exige valor; renomeação rejeita nome vazio ou duplicado; gráficos aceitam somente barras ou linha e validam as duas colunas.
- O frontend faz uma segunda verificação antes de aplicar cada operação.
- `renomear` e `remover` mostram os passos propostos e exigem **Confirmar** ou **Cancelar**.
- Ordenar, filtrar, somar e criar gráficos são executados imediatamente depois da validação.
- Enquanto a IA processa, o campo e o botão de envio ficam bloqueados, evitando pedidos duplicados.

## 🔁 Fluxo conversacional completo

1. O usuário envia uma pergunta ou solicitação.
2. O frontend tenta reconhecer uma das funções conhecidas e localizar seus argumentos.
3. Se reconhecer, executa somente a função solicitada; renomear e remover exigem confirmação.
4. Se não reconhecer, envia comando, provedor, histórico, colunas e amostra ao backend unificado.
5. OpenAI ou Ollama devolve o protocolo JSON com `tipo: "mensagem"` ou `tipo: "acao"`.
6. O backend valida e rejeita operações ou colunas inválidas.
7. O frontend mostra a resposta ou executa as operações aprovadas.
8. A tabela e o chat são atualizados.

## ⚖️ Compatibilidade entre OpenAI e Ollama

As duas IAs usam o mesmo endpoint e devolvem o mesmo contrato. A OpenAI recebe um *JSON Schema* estrito pela API. O Ollama também recebe um esquema estruturado e usa temperatura zero para reduzir variações.

No Ollama, as mensagens que chegam ao backend ainda podem usar duas chamadas ao modelo: classificação e resposta estruturada. Porém, comandos explícitos da planilha já são resolvidos de forma determinística no frontend e não dependem dessa classificação.

Essa arquitetura híbrida recupera a estabilidade dos comandos antigos e mantém a IA para conversas e pedidos livres. O modelo não envia JavaScript livre e não altera a planilha diretamente.

## 🧪 Como testar o assistente

Inicie o backend com `npm.cmd start`, carregue uma planilha e teste:

- Conversa: “O que você observa nestes dados?”
- Continuação: “Qual dessas colunas parece mais importante?”
- Ação simples: “Ordene por Lucro decrescente.”
- Ação composta: “Filtre as camisas e ordene pelo lucro decrescente.”
- Soma: “Some a coluna Lucro Líquido.”
- Gráfico: “Crie um gráfico de barras de Lucro Líquido por Produto.”
- Ação com confirmação: “Renomeie Lucro para Resultado.”
- Cancelamento: peça para remover uma coluna e clique em **Cancelar**.
- Troca de provedor: inicie uma solicitação e altere o interruptor entre OpenAI e Ollama.

## 🟡 Parcialmente concluído

- [ ] **Uso da OpenAI:** a integração existe, mas depende de uma chave válida e saldo de API; o erro `429 insufficient_quota` impede requisições sem créditos.
- [ ] **Uso do Ollama:** funciona localmente como intérprete de ações, possui validação de colunas e inicialização automática, mas ainda precisa de testes com diferentes modelos e comandos ambíguos.
- [ ] **Documentação:** o README já contém instalação, arquitetura, uso, segurança e limitações; ainda faltam capturas de tela, resultados experimentais e a documentação acadêmica final.
- [ ] **Versionamento:** o Git está configurado, mas as alterações locais em `README.md` e `.gitignore` ainda precisam ser commitadas e enviadas ao GitHub.
- [ ] **Privacidade:** o README já informa o envio de contexto à OpenAI; ainda falta apresentar esse aviso de maneira visível na interface antes do uso do provedor remoto.

## ⚠️ Correções prioritárias

- [x] Fazer o frontend reconhecer `acao: "erro"` e mostrar o motivo devolvido pela IA.
- [x] Cancelar uma solicitação em andamento durante a troca de provedor.
- [x] Validar se a coluna realmente existe antes de ordenar, filtrar, renomear, remover, somar ou criar gráfico.
- [x] Impedir nomes de coluna vazios ou duplicados na renomeação.
- [x] Tratar campos ausentes nas respostas do modelo para evitar erros com `trim()` ou conversões.
- [x] Revisar o comportamento de “resetar” depois da remoção de uma coluna.
- [x] Desabilitar o envio e impedir comandos duplicados enquanto a mesma solicitação estiver sendo processada.
- [ ] Revisar a geração do CSV para escapar também os cabeçalhos e validar vírgulas, aspas e quebras de linha em todos os campos.
- [x] Aplicar no backend Ollama validação de ações, colunas e mensagens de indisponibilidade.
- [x] Corrigir a codificação dos textos antigos do Obsidian que apareciam como `NÃ£o`, `gestÃ£o` e semelhantes.

## ⬜ Funcionalidades que ainda faltam

- [ ] Permitir escolher e processar várias abas da planilha.
- [ ] Exportar XLSX preservando tipos, abas e, quando possível, formatação.
- [x] Somar todos os valores numéricos de uma coluna.
- [ ] Adicionar operações como agrupar, calcular média, mínimo, máximo e contagem.
- [ ] Criar indicadores gerenciais e KPIs a partir dos dados.
- [x] Gerar gráficos básicos de barras e linhas no chat.
- [ ] Gerar painéis e relatórios explicativos.
- [ ] Adicionar opção clara de desfazer/refazer alterações.
- [x] Criar tratamento visual para arquivo inválido, planilha vazia e limite de 15 MB, 50.000 linhas e 200 colunas.
- [ ] Ampliar os testes automatizados básicos para cada ação e para o fluxo completo do upload ao download.
- [x] Restringir o backend à origem local, limitar o corpo das requisições e validar o tamanho das planilhas.
- [ ] Adicionar autenticação caso o sistema seja publicado.
- [ ] Publicar uma versão demonstrativa e definir uma política de privacidade.

## 🔬 Etapas para sustentar a inovação científica

- [ ] Definir claramente o problema de pesquisa e a hipótese testada.
- [ ] Delimitar o público-alvo e os tipos de planilha avaliados.
- [ ] Fazer revisão bibliográfica sobre gestão de dados, IA generativa e apoio à decisão.
- [ ] Comparar o SITE IA com ferramentas e trabalhos semelhantes.
- [ ] Definir métricas: tempo de execução, taxa de acerto, quantidade de erros e facilidade de uso.
- [ ] Comparar tarefas manuais com as mesmas tarefas realizadas no SITE IA.
- [ ] Realizar testes com usuários e registrar resultados de forma ética.
- [ ] Relacionar os indicadores produzidos a decisões gerenciais; não afirmar maximização de lucros sem evidência experimental.
- [ ] Descrever arquitetura, limitações, riscos de respostas incorretas e proteção dos dados.
- [ ] Analisar os resultados e registrar se a hipótese foi confirmada ou rejeitada.
- [ ] Revisar o artigo, referências e formatação acadêmica final.

## Ordem recomendada de execução

1. Testar sistematicamente o interruptor, a conversa e todas as ações com OpenAI e Ollama.
2. Criar testes automatizados e concluir a revisão da exportação CSV.
3. Implementar agregações, KPIs, gráficos e relatórios.
4. Criar testes automatizados e uma planilha-padrão de avaliação.
5. Adicionar capturas de tela, aviso de privacidade na interface e resultados dos testes à documentação.
6. Executar o experimento científico e escrever os resultados no artigo.

## Estado resumido

**Protótipo funcional para reorganização básica de uma planilha:** sim.  
**Alternância entre OpenAI e Ollama:** implementada, com diagnóstico e cancelamento de requisições.  
**Assistente conversacional com histórico e ferramentas:** implementado para as quatro operações atuais.  
**Sistema gerencial com relatórios e apoio comprovado à decisão:** ainda não.  
**README técnico e acadêmico inicial:** concluído; ainda pode receber imagens e resultados futuros.

**Projeto pronto para apresentação científica final:** ainda não; precisa de avaliação experimental, resultados e documentação acadêmica final.
