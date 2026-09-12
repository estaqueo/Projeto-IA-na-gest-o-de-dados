# SITE IA — Python + Code Interpreter

Versão ilustrativa do SITE IA usando o **Code Interpreter** da OpenAI (Responses API): em vez de um conjunto fixo de operações (ordenar, filtrar, somar...), a IA escreve e executa pandas/matplotlib/openpyxl dentro de um container sandbox da própria OpenAI, sobre a(s) planilha(s) enviada(s).

Só usa OpenAI (sem Ollama) — decisão consciente para simplificar este protótipo.

## O que dá pra fazer

- **Editar uma planilha em linguagem natural** — ordenar, filtrar, somar, criar gráficos, remover/renomear/criar colunas.
- **Comparar duas ou mais planilhas** — basta subir mais de um arquivo; o chat entra em modo de comparação/conciliação (útil para conferência de lançamentos, pagamentos, notas, etc.).
- **Confirmação antes de mexer na estrutura** — remover, renomear ou criar coluna sempre pede confirmação explícita antes de aplicar; ordenar/filtrar/gráfico aplicam na hora.
- **Restaurar o original** — a qualquer momento, um botão devolve a planilha ao estado em que foi enviada, descartando tudo que a IA alterou.

## Como rodar

```bash
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Edite o `.env` e coloque sua `OPENAI_API_KEY`. Depois:

```bash
python app.py
```

Isso abre a página inicial (`landing.html`) no navegador e sobe o app em `http://127.0.0.1:7860` — o botão "Abrir o chat" da página inicial já aponta pra lá.

Use o `dados_exemplo.csv` incluído para testar rapidamente (planilha fictícia, mesmo espírito do dataset citado no artigo acadêmico).

## Arquitetura

- **`landing.html` / `landing.css`** — página inicial estática (a "vitrine" do projeto), sem lógica nenhuma; só um link pro app.
- **`interface.py`** — a tela do app (upload, painéis retráteis de arquivos/gráficos, chat), construída com [Gradio](https://gradio.app). Só monta componentes e liga eventos; não sabe nada sobre como a IA é chamada.
- **`style.css`** — aparência da interface Gradio (cores, tipografia, painéis) — nenhuma lógica mora aqui.
- **`backend.py`** — a lógica de verdade (chamar a OpenAI, ler planilha, baixar arquivos gerados). Nenhuma linha depende do Gradio — é testável sozinho.
- **`app.py`** — só o launcher: importa `interface.py` + `backend.py`, carrega o `.env` e sobe o servidor.
- **`iniciar_servidor.py`** — ponto de entrada antigo, usado só pra empacotar a **versão Streamlit** em `.exe`. Ficou desatualizado depois da migração pra Gradio (ver seção "Gerando o `.exe`" abaixo) — não é necessário pra rodar normalmente.

## Como funciona

1. O(s) arquivo(s) são enviados para a API de Files da OpenAI (`client.files.create`).
2. Uma planilha só → cada pedido vira uma chamada a `client.responses.create` com a ferramenta `code_interpreter`, reaproveitando o mesmo `container_id` entre mensagens (evita reenviar o arquivo a cada turno). Se a IA alterar a estrutura das colunas, a mudança fica pendente até você confirmar — a comparação é feita de verdade (conjunto de colunas antes/depois), não por a IA "avisar" em texto.
3. Duas ou mais planilhas → o chat muda de instrução de sistema (`INSTRUCOES_COMPARACAO`) e a IA cruza os arquivos pelo que você pedir em português, gerando um Excel de comparação quando fizer sentido.
4. A resposta pode trazer texto explicando o que foi feito e anotações apontando para arquivos gerados no container (gráficos `.png`, CSVs, `.xlsx`); o app baixa esses arquivos e mostra na tela.

## Gerando o `.exe`

> [!warning] Desatualizado
> Esta seção (e o `iniciar_servidor.py`) foi escrita pra versão **Streamlit** do app e ainda não foi adaptada pra versão Gradio atual — o comando abaixo não funciona mais como está (`streamlit.web.cli` nem existe no ambiente hoje). Fica registrado como referência de como empacotar, mas precisa de rework antes de gerar um `.exe` de verdade a partir do `app.py` com Gradio.

```bash
pip install pyinstaller
pyinstaller --onefile --name SiteIA ^
  --add-data "app.py;." --add-data "backend.py;." ^
  --collect-all streamlit --collect-all openai --collect-all pandas ^
  --hidden-import streamlit.web.cli ^
  iniciar_servidor.py
```

## Limitações conhecidas (é um protótipo)

- O container expira após ~20 min sem uso; se isso acontecer no meio de uma sessão longa, será necessário reenviar a planilha.
- Sem validação de coluna/operação antes de executar — diferente do SITE IA original, aqui a IA escreve o código livremente dentro do sandbox (a única barreira determinística no código é a confirmação antes de mudar colunas).
- Um único provedor de IA (OpenAI); depende de chave com créditos.
- **Dados sensíveis podem ser recusados pela própria OpenAI.** Planilhas com CPF/CNPJ, contas bancárias ou outros dados que pareçam PII/financeiro real podem disparar o filtro de moderação automática da API (`invalid_prompt`), mesmo com dados fictícios — o classificador reage ao *formato* do dado, não sabe se é de teste. Se isso acontecer, uma solução é remover ou mascarar essas colunas do pedido (a IA nem precisa delas se a chave de comparação for outra, como nome do fornecedor).
- Empacotamento em `.exe` está desatualizado (ver aviso acima).
- Sem testes automatizados.

Ver a análise completa de trade-offs desta arquitetura no histórico do chat que originou este projeto.
