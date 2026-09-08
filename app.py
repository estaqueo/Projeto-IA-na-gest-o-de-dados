"""Tela do SITE IA — upload, chat e tabela.

Só desenha (st.*) e guarda estado da sessão; a lógica de verdade
(chamar a IA, ler a planilha, baixar arquivos) mora no backend.py.

Uma planilha enviada -> modo de edição (ordenar/filtrar/renomear/etc, com
confirmação antes de mudar a estrutura). Duas ou mais planilhas enviadas ->
modo de comparação (a IA cruza os arquivos e gera um relatório)."""

import os

import streamlit as st
from dotenv import load_dotenv

import backend

load_dotenv()

MODELO = os.environ.get("OPENAI_MODEL", backend.MODELO_PADRAO)
CHAVE_API = os.environ.get("OPENAI_API_KEY", "")

st.set_page_config(page_title="SITE IA — Code Interpreter", page_icon="📊")
st.title("SITE IA — protótipo com Code Interpreter")

if not CHAVE_API:
    st.warning("Defina OPENAI_API_KEY no arquivo .env (copie de .env.example) antes de usar o chat.")

cliente = backend.criar_cliente(CHAVE_API)

if "mensagens" not in st.session_state:
    st.session_state.mensagens = []
if "container_id" not in st.session_state:
    st.session_state.container_id = None
if "file_ids" not in st.session_state:
    st.session_state.file_ids = []
if "assinatura_arquivos" not in st.session_state:
    st.session_state.assinatura_arquivos = []  # [(nome, tamanho), ...] p/ detectar mudança no upload
if "tabela_atual" not in st.session_state:
    st.session_state.tabela_atual = None
if "tabela_original" not in st.session_state:
    st.session_state.tabela_original = None  # cópia intocada do upload, nunca sobrescrita
if "tabelas_preview" not in st.session_state:
    st.session_state.tabelas_preview = None  # [(nome, DataFrame), ...] quando há 2+ arquivos
if "confirmacao_pendente" not in st.session_state:
    st.session_state.confirmacao_pendente = None  # {"nova_tabela": DataFrame} ou None


def modo_comparacao():
    return len(st.session_state.file_ids) > 1


def configuracao_do_container():
    return backend.configuracao_do_container(st.session_state.container_id, st.session_state.file_ids)


def mostrar_anexos(imagens, arquivos, prefixo_key):
    for imagem in imagens:
        st.image(imagem)
    for indice, (nome_arquivo, conteudo_arquivo) in enumerate(arquivos):
        st.download_button(
            f"Baixar {nome_arquivo}", conteudo_arquivo, file_name=nome_arquivo,
            key=f"{prefixo_key}_{indice}",
        )


def processar_resposta_edicao(texto, anotacoes, container_id, prefixo_key):
    """Modo de uma planilha: baixa o que a IA gerou; se ela tiver mudado o
    CONJUNTO de colunas (remover/renomear/criar coluna), guarda a mudança
    como pendente em vez de aplicar direto — só ordenar/filtrar/somar/gráfico
    aplicam na hora."""
    imagens, arquivos = backend.baixar_anexos(cliente, anotacoes, container_id)
    encontrada = backend.encontrar_tabela_atualizada(arquivos)

    pedindo_confirmacao = False
    if encontrada:
        nome_arquivo, conteudo_arquivo = encontrada
        nova_tabela = backend.carregar_dataframe(nome_arquivo, conteudo_arquivo)
        if backend.eh_alteracao_estrutural(st.session_state.tabela_atual, nova_tabela):
            st.session_state.confirmacao_pendente = {"nova_tabela": nova_tabela}
            pedindo_confirmacao = True
        else:
            st.session_state.tabela_atual = nova_tabela

    st.markdown(texto or "Pedido processado.")
    mostrar_anexos(imagens, arquivos, prefixo_key)
    if pedindo_confirmacao:
        st.warning(
            "Essa resposta muda a estrutura das colunas (remover, renomear ou criar coluna). "
            "Confirme abaixo antes de aplicar na planilha."
        )

    texto_final = texto or "Pedido processado."
    if pedindo_confirmacao:
        texto_final += " *(alteração aguardando confirmação)*"
    return {"papel": "assistant", "texto": texto_final, "imagens": imagens, "csvs": arquivos}


def processar_resposta_comparacao(texto, anotacoes, container_id, prefixo_key):
    """Modo de várias planilhas: não existe 'tabela atual' nem confirmação
    estrutural — só mostra a explicação e os arquivos gerados (ex.: o Excel
    de conciliação)."""
    imagens, arquivos = backend.baixar_anexos(cliente, anotacoes, container_id)
    st.markdown(texto or "Comparação processada.")
    mostrar_anexos(imagens, arquivos, prefixo_key)
    return {"papel": "assistant", "texto": texto or "Comparação processada.", "imagens": imagens, "csvs": arquivos}


arquivos_enviados = st.file_uploader(
    "Envie uma planilha para editar, ou duas ou mais para comparar",
    type=["csv", "xlsx", "xls"],
    accept_multiple_files=True,
)

assinatura_atual = [(a.name, a.size) for a in arquivos_enviados] if arquivos_enviados else []

if arquivos_enviados and assinatura_atual != st.session_state.assinatura_arquivos:
    if cliente is None:
        st.stop()
    with st.spinner("Enviando planilha(s) para a OpenAI…"):
        st.session_state.file_ids = [
            backend.enviar_arquivo(cliente, a.name, a.getvalue()) for a in arquivos_enviados
        ]
        st.session_state.container_id = None  # força um container novo para este conjunto de arquivos
        st.session_state.mensagens = []
        st.session_state.assinatura_arquivos = assinatura_atual
        st.session_state.confirmacao_pendente = None

        if len(arquivos_enviados) == 1:
            arquivo = arquivos_enviados[0]
            st.session_state.tabela_original = backend.carregar_dataframe(arquivo.name, arquivo.getvalue())
            st.session_state.tabela_atual = st.session_state.tabela_original.copy()
            st.session_state.tabelas_preview = None
        else:
            st.session_state.tabela_original = None
            st.session_state.tabela_atual = None
            st.session_state.tabelas_preview = [
                (a.name, backend.carregar_dataframe(a.name, a.getvalue())) for a in arquivos_enviados
            ]

    if len(arquivos_enviados) == 1:
        st.success(f"Arquivo {arquivos_enviados[0].name} pronto. Faça um pedido no chat abaixo.")
    else:
        nomes = ", ".join(a.name for a in arquivos_enviados)
        st.success(f"{len(arquivos_enviados)} planilhas prontas ({nomes}). Peça uma comparação no chat abaixo.")

if st.session_state.tabelas_preview:
    colunas_preview = st.columns(len(st.session_state.tabelas_preview))
    for coluna, (nome, tabela) in zip(colunas_preview, st.session_state.tabelas_preview):
        with coluna:
            st.caption(f"**{nome}** — {tabela.shape[0]} linhas, {tabela.shape[1]} colunas")
            st.dataframe(tabela.head(5), use_container_width=True)

for indice_mensagem, mensagem in enumerate(st.session_state.mensagens):
    with st.chat_message(mensagem["papel"]):
        st.markdown(mensagem["texto"])
        for imagem in mensagem.get("imagens", []):
            st.image(imagem)
        for indice_csv, (nome_csv, conteudo_csv) in enumerate(mensagem.get("csvs", [])):
            st.download_button(
                f"Baixar {nome_csv}", conteudo_csv, file_name=nome_csv,
                key=f"csv_historico_{indice_mensagem}_{indice_csv}",
            )

placeholder_chat = (
    "Ex.: compare pela coluna Empenho e aponte as divergências"
    if modo_comparacao()
    else "Ex.: ordene por Lucro Líquido decrescente e mostre um gráfico de barras"
)
pedido = st.chat_input(placeholder_chat, disabled=bool(st.session_state.confirmacao_pendente))

if pedido and not st.session_state.confirmacao_pendente:
    if not st.session_state.file_ids:
        st.error("Envie uma planilha antes de pedir alguma coisa.")
        st.stop()

    st.session_state.mensagens.append({"papel": "user", "texto": pedido})
    with st.chat_message("user"):
        st.markdown(pedido)

    with st.chat_message("assistant"):
        with st.spinner("Pensando…"):
            if modo_comparacao():
                resposta = backend.consultar_comparacao(cliente, MODELO, pedido, configuracao_do_container())
            else:
                resposta = backend.consultar_ia(cliente, MODELO, pedido, configuracao_do_container())
            container_id, texto, anotacoes = backend.extrair_resultado(resposta)
            if container_id:
                st.session_state.container_id = container_id

            prefixo_key = f"arquivo_{len(st.session_state.mensagens)}"
            if modo_comparacao():
                nova_mensagem = processar_resposta_comparacao(texto, anotacoes, container_id, prefixo_key)
            else:
                nova_mensagem = processar_resposta_edicao(texto, anotacoes, container_id, prefixo_key)

    st.session_state.mensagens.append(nova_mensagem)

if st.session_state.confirmacao_pendente:
    with st.chat_message("assistant"):
        st.markdown("⚠️ A resposta anterior muda a estrutura das colunas. Aplicar essa alteração na planilha atual?")
        col_confirmar, col_cancelar = st.columns(2)
        confirmar_clicado = col_confirmar.button(
            "Aplicar na planilha", use_container_width=True, key="confirmar_estrutural"
        )
        cancelar_clicado = col_cancelar.button(
            "Descartar", use_container_width=True, key="cancelar_estrutural"
        )

    if confirmar_clicado:
        st.session_state.tabela_atual = st.session_state.confirmacao_pendente["nova_tabela"]
        st.session_state.confirmacao_pendente = None
        st.session_state.mensagens.append(
            {"papel": "assistant", "texto": "Alteração aplicada à planilha.", "imagens": [], "csvs": []}
        )
        st.rerun()
    elif cancelar_clicado:
        with st.spinner("Descartando alteração…"):
            # a IA já tinha escrito o arquivo alterado dentro do container; recriar o
            # container a partir da tabela atual (não modificada) garante que a próxima
            # pergunta continue do estado que o usuário viu na tela, não do rejeitado.
            csv_atual = backend.dataframe_para_csv_bytes(st.session_state.tabela_atual)
            st.session_state.file_ids = [backend.enviar_arquivo(cliente, "planilha_atual.csv", csv_atual)]
            st.session_state.container_id = None
        st.session_state.confirmacao_pendente = None
        st.session_state.mensagens.append({
            "papel": "assistant",
            "texto": "Alteração descartada. A planilha não foi modificada.",
            "imagens": [], "csvs": [],
        })
        st.rerun()

if st.session_state.tabela_atual is not None:
    st.divider()
    col_titulo, col_botao = st.columns([3, 1])
    with col_titulo:
        st.subheader("Planilha atual")
    with col_botao:
        if st.button("Restaurar original", use_container_width=True):
            st.session_state.tabela_atual = st.session_state.tabela_original.copy()
            st.session_state.container_id = None  # a IA recomeça do arquivo original, não do que ela alterou
            st.session_state.confirmacao_pendente = None
            st.session_state.mensagens.append({
                "papel": "assistant",
                "texto": "Restaurei a planilha para a versão original enviada.",
                "imagens": [], "csvs": [],
            })
            st.rerun()
    linhas, colunas = st.session_state.tabela_atual.shape
    st.caption(f"{linhas} linhas · {colunas} colunas")
    st.dataframe(st.session_state.tabela_atual, use_container_width=True)
