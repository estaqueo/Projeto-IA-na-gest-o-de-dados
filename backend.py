"""Lógica do SITE IA — chamadas à OpenAI e leitura de planilha.

Nada aqui sabe desenhar tela: todas as funções recebem dados e devolvem dados.
Quem desenha (st.*) é o app.py. Essa separação é o equivalente, em Python, ao
script.js do projeto original: o "cérebro" fica isolado da "aparência"."""

import io
import mimetypes

import pandas as pd
from openai import OpenAI

MODELO_PADRAO = "gpt-5.4-nano"
NOME_TABELA_ATUAL = "dados_atuais.csv"
NOME_ARQUIVO_CONCILIACAO = "conciliacao.xlsx"

INSTRUCOES_SISTEMA = (
    "Você é o assistente do SITE IA (versão Python). O usuário enviou uma planilha e vai pedir, "
    "em português, para você organizar, filtrar, resumir ou visualizar os dados. "
    "Use pandas para manipular a planilha e matplotlib para gráficos, sempre com o arquivo fornecido "
    "no container. Depois de cada operação, explique em 1 ou 2 frases em português o que foi feito. "
    "Não invente colunas ou dados que não estejam no arquivo. "
    f"Sempre que ORDENAR, FILTRAR, RENOMEAR, REMOVER COLUNA ou de qualquer forma ALTERAR os dados, "
    f"salve o resultado atualizado em um arquivo CSV chamado exatamente '{NOME_TABELA_ATUAL}' "
    f"(sobrescrevendo esse nome sempre, não crie nomes diferentes) e inclua esse arquivo na resposta, "
    f"mesmo que também gere um gráfico. Se o pedido for só uma pergunta, resumo, comparação ou gráfico "
    f"que não precise alterar a planilha em si, NÃO salve '{NOME_TABELA_ATUAL}' — gráficos e análises "
    f"não devem mexer no arquivo de dados. "
    "Atenção: algumas planilhas têm um título e/ou linhas em branco antes do cabeçalho real. "
    "Antes de qualquer operação, confira as primeiras linhas do arquivo e, se necessário, ajuste "
    "a leitura (por exemplo usando skiprows) para encontrar a linha correta de cabeçalho."
)


INSTRUCOES_COMPARACAO = (
    "Você é um analista de conciliação de dados. O usuário carregou VÁRIAS planilhas no container "
    "e quer compará-las ou conciliá-las, conforme o pedido a seguir, escrito em português natural. "
    "Se o pedido não deixar claro qual coluna é a chave em comum entre as planilhas ou quais colunas "
    "de valor comparar, escolha a interpretação mais provável olhando os nomes e o conteúdo real das "
    "colunas de cada arquivo; peça esclarecimento em texto apenas se houver ambiguidade genuína. "
    "Use pandas e openpyxl (nunca JavaScript nem nada fora dessas bibliotecas) para cruzar as "
    "planilhas pela coluna-chave e identificar: registros que existem em apenas uma planilha; "
    "registros presentes em mais de uma com valores diferentes nas colunas de valor; e registros "
    "presentes com valores iguais. Analise cada lançamento individualmente, nunca apenas totais "
    "agregados — considere valores positivos e negativos e explique como cada divergência afeta o "
    "saldo final entre as planilhas. Identifique também duplicidades dentro da MESMA planilha: "
    "registros com a mesma chave e o mesmo valor repetidos indicam possível erro de lançamento; "
    "diferencie duplicidade exata (mesma chave e mesmo valor) de chave repetida com valores "
    "diferentes, informando quantas vezes cada uma aparece e o impacto no saldo. "
    "Se o pedido for uma pergunta pontual (ex.: 'quantos registros só existem na segunda planilha?'), "
    "responda diretamente em texto, sem precisar gerar arquivo nenhum. "
    f"Quando o pedido pedir uma conciliação completa, gere um único arquivo Excel chamado exatamente "
    f"'{NOME_ARQUIVO_CONCILIACAO}' com quatro abas: 'Resumo' (quantidade exclusiva de cada planilha, "
    "divergências de valor, valor total das divergências, duplicidades encontradas e o impacto no "
    "saldo final); uma aba para os registros exclusivos de cada planilha; e 'Comparação Geral' com "
    "todos os lançamentos, uma coluna de status ('Só na X', 'Divergente', 'Conciliado', 'Duplicidade') "
    "e uma coluna de observações explicando o motivo. Formate para uso profissional: colunas "
    "monetárias no padrão brasileiro (R$ 1.234,56), cabeçalhos com cor de destaque, linhas coloridas "
    "por status (por exemplo vermelho leve para divergências e itens ausentes, amarelo para "
    "duplicidades, verde leve para conciliados) e largura de coluna ajustada para leitura confortável. "
    "Não invente colunas, registros ou valores que não estejam nos arquivos originais."
)


def criar_cliente(chave_api: str):
    return OpenAI(api_key=chave_api) if chave_api else None


def carregar_dataframe(nome_arquivo: str, conteudo: bytes) -> pd.DataFrame:
    """Localiza a linha de cabeçalho de verdade em vez de assumir que é sempre
    a primeira — algumas planilhas têm título e/ou linhas em branco antes dela
    (mesma lógica do script.js do projeto original)."""
    leitor = pd.read_csv if nome_arquivo.lower().endswith(".csv") else pd.read_excel

    pre_visualizacao = leitor(io.BytesIO(conteudo), header=None, dtype=str, nrows=25)
    indice_cabecalho, maior_quantidade = 0, 0
    for i in range(len(pre_visualizacao)):
        preenchidas = pre_visualizacao.iloc[i].notna().sum()
        if preenchidas > maior_quantidade:
            maior_quantidade, indice_cabecalho = preenchidas, i

    tabela = leitor(io.BytesIO(conteudo), header=indice_cabecalho)
    tabela = tabela.dropna(how="all").reset_index(drop=True)
    tabela = tabela.loc[:, ~tabela.columns.astype(str).str.match(r"^Unnamed")]
    return tabela


def enviar_arquivo(cliente, nome_arquivo: str, conteudo: bytes) -> str:
    enviado = cliente.files.create(file=(nome_arquivo, conteudo), purpose="assistants")
    return enviado.id


def consultar_ia(cliente, modelo: str, pedido: str, configuracao_container):
    return cliente.responses.create(
        model=modelo,
        instructions=INSTRUCOES_SISTEMA,
        input=pedido,
        tools=[{"type": "code_interpreter", "container": configuracao_container}],
    )


def consultar_comparacao(cliente, modelo: str, pedido: str, configuracao_container):
    return cliente.responses.create(
        model=modelo,
        instructions=INSTRUCOES_COMPARACAO,
        input=pedido,
        tools=[{"type": "code_interpreter", "container": configuracao_container}],
    )


def extrair_resultado(resposta_openai):
    """Percorre a resposta como dict puro (model_dump) — mais estável do que
    depender dos nomes exatos dos atributos do SDK, que ainda muda bastante
    nessa ferramenta (lançada recentemente na Responses API)."""
    dados = resposta_openai.model_dump()
    container_id = None
    texto_final = ""
    arquivos_gerados = []

    for item in dados.get("output", []):
        if item.get("type") == "code_interpreter_call":
            container_id = item.get("container_id") or item.get("container")
        if item.get("type") == "message":
            for parte in item.get("content", []):
                if parte.get("type") == "output_text":
                    texto_final += parte.get("text", "")
                    for anotacao in parte.get("annotations", []):
                        if anotacao.get("type") == "container_file_citation":
                            arquivos_gerados.append(anotacao)

    return container_id, texto_final, arquivos_gerados


def baixar_arquivo_do_container(cliente, container_id: str, file_id: str) -> bytes:
    return cliente.containers.files.content.retrieve(file_id, container_id=container_id).content


def configuracao_do_container(container_id: str | None, file_ids: list[str]):
    """Decide o que mandar em tools[0]['container']: reaproveita o container
    ativo se já existir um, ou pede pra criar um novo a partir dos arquivos
    (um ou vários — o container aceita mais de um file_id de uma vez)."""
    return container_id or {"type": "auto", "file_ids": file_ids}


def baixar_anexos(cliente, anotacoes, container_id_atual: str | None):
    """Baixa cada arquivo gerado pela IA: imagens numa lista, qualquer outro
    tipo (CSV, XLSX, etc.) na outra. Não decide o que fazer com o resultado —
    quem chama é que sabe se precisa atualizar alguma tela com isso."""
    imagens, arquivos = [], []
    for anotacao in anotacoes:
        nome = anotacao.get("filename", "arquivo")
        cid = anotacao.get("container_id") or container_id_atual
        fid = anotacao.get("file_id")
        if not (cid and fid):
            continue
        conteudo = baixar_arquivo_do_container(cliente, cid, fid)
        tipo, _ = mimetypes.guess_type(nome)
        if tipo and tipo.startswith("image/"):
            imagens.append(conteudo)
        else:
            arquivos.append((nome, conteudo))
    return imagens, arquivos


def encontrar_tabela_atualizada(arquivos):
    """Entre os arquivos baixados, acha o que representa a planilha inteira
    atualizada (NOME_TABELA_ATUAL) — ignora outros arquivos incidentais que a
    IA possa ter gerado (ex.: um resumo à parte), esses não mexem na tabela."""
    for nome_arquivo, conteudo_arquivo in arquivos:
        if nome_arquivo.lower() == NOME_TABELA_ATUAL:
            return nome_arquivo, conteudo_arquivo
    return None


def encontrar_arquivo(arquivos, nome_procurado: str):
    """Busca genérica por nome exato numa lista de (nome, conteudo) — usada
    quando o arquivo esperado não é a tabela principal (ex.: o Excel de
    conciliação, que tem outro nome fixo)."""
    for nome_arquivo, conteudo_arquivo in arquivos:
        if nome_arquivo.lower() == nome_procurado.lower():
            return nome_arquivo, conteudo_arquivo
    return None


def eh_alteracao_estrutural(tabela_antes: pd.DataFrame, tabela_depois: pd.DataFrame) -> bool:
    """Compara o CONJUNTO de colunas de verdade, em vez de confiar na IA
    dizer se a mudança é 'estrutural'. Ordenar/filtrar/somar mantêm as
    mesmas colunas; remover, renomear ou criar coluna muda esse conjunto."""
    return set(tabela_antes.columns) != set(tabela_depois.columns)


def dataframe_para_csv_bytes(tabela: pd.DataFrame) -> bytes:
    return tabela.to_csv(index=False).encode("utf-8-sig")
