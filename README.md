# SITE IA — Python + Code Interpreter

Versão ilustrativa do SITE IA usando o **Code Interpreter** da OpenAI (Responses API): em vez de um conjunto fixo de operações (ordenar, filtrar, somar...), a IA escreve e executa pandas/matplotlib/openpyxl dentro de um container sandbox da própria OpenAI, sobre a(s) planilha(s) enviada(s).

Só usa OpenAI (sem Ollama) — decisão consciente para simplificar este protótipo.

## O que dá pra fazer

- **Editar uma planilha em linguagem natural** — ordenar, filtrar, somar, criar gráficos, remover/renomear/criar colunas.
- **Comparar duas ou mais planilhas** — basta subir mais de um arquivo; o chat entra em modo de comparação/conciliação (útil para conferência de lançamentos, pagamentos, notas, etc.).
- **Confirmação antes de mexer na estrutura** — remover, renomear ou criar coluna sempre pede confirmação explícita antes de aplicar; ordenar/filtrar/gráfico aplicam na hora.
- **Restaurar o original** — a qualquer momento, um botão devolve a planilha ao estado em que foi enviada, descartando tudo que a IA alterou.
- **Empacotável como `.exe`** — dá pra gerar um executável standalone (ver seção própria) pra rodar sem precisar instalar Python.

## Como rodar

```bash
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Edite o `.env` e coloque sua `OPENAI_API_KEY`. Depois:

```bash
streamlit run app.py
```

Use o `dados_exemplo.csv` incluído para testar rapidamente (planilha fictícia, mesmo espírito do dataset citado no artigo acadêmico).

## Arquitetura

- **`app.py`** — a tela (upload, chat, tabela). Só desenha e guarda estado de sessão; não sabe nada sobre como a IA é chamada.
- **`backend.py`** — a lógica de verdade (chamar a OpenAI, ler planilha, baixar arquivos gerados). Nenhuma linha depende do Streamlit — é testável sozinho.
- **`iniciar_servidor.py`** — ponto de entrada usado só para empacotar em `.exe` (ver abaixo); não é necessário para rodar normalmente.

## Como funciona

1. O(s) arquivo(s) são enviados para a API de Files da OpenAI (`client.files.create`).
2. Uma planilha só → cada pedido vira uma chamada a `client.responses.create` com a ferramenta `code_interpreter`, reaproveitando o mesmo `container_id` entre mensagens (evita reenviar o arquivo a cada turno). Se a IA alterar a estrutura das colunas, a mudança fica pendente até você confirmar — a comparação é feita de verdade (conjunto de colunas antes/depois), não por a IA "avisar" em texto.
3. Duas ou mais planilhas → o chat muda de instrução de sistema (`INSTRUCOES_COMPARACAO`) e a IA cruza os arquivos pelo que você pedir em português, gerando um Excel de comparação quando fizer sentido.
4. A resposta pode trazer texto explicando o que foi feito e anotações apontando para arquivos gerados no container (gráficos `.png`, CSVs, `.xlsx`); o app baixa esses arquivos e mostra na tela.

## Gerando o `.exe`

```bash
pip install pyinstaller
pyinstaller --onefile --name SiteIA ^
  --add-data "app.py;." --add-data "backend.py;." ^
  --collect-all streamlit --collect-all openai --collect-all pandas ^
  --hidden-import streamlit.web.cli ^
  iniciar_servidor.py
```

O executável fica em `dist/SiteIA.exe`. Coloque um `.env` **na mesma pasta do `.exe`** antes de abrir.

> [!warning] Pegadinha conhecida
> O Streamlit decide se está em "modo desenvolvimento" checando se `__file__` contém a palavra `site-packages`. Dentro do `.exe`, o código fica extraído numa pasta temporária que nunca tem esse nome — por isso, sem a correção, a página dá 404 em tudo (só a API/health responde). O `iniciar_servidor.py` já corrige isso definindo `STREAMLIT_GLOBAL_DEVELOPMENT_MODE=false` antes de subir o servidor.

## Limitações conhecidas (é um protótipo)

- O container expira após ~20 min sem uso; se isso acontecer no meio de uma sessão longa, será necessário reenviar a planilha.
- Sem validação de coluna/operação antes de executar — diferente do SITE IA original, aqui a IA escreve o código livremente dentro do sandbox (a única barreira determinística no código é a confirmação antes de mudar colunas).
- Um único provedor de IA (OpenAI); depende de chave com créditos.
- **Dados sensíveis podem ser recusados pela própria OpenAI.** Planilhas com CPF/CNPJ, contas bancárias ou outros dados que pareçam PII/financeiro real podem disparar o filtro de moderação automática da API (`invalid_prompt`), mesmo com dados fictícios — o classificador reage ao *formato* do dado, não sabe se é de teste. Se isso acontecer, uma solução é remover ou mascarar essas colunas do pedido (a IA nem precisa delas se a chave de comparação for outra, como nome do fornecedor).
- Sem testes automatizados.

Ver a análise completa de trade-offs desta arquitetura no histórico do chat que originou este projeto.
