"""Interface do SITE IA (Gradio) — estrutura da tela.

Só monta componentes e liga eventos; nenhuma chamada à OpenAI, leitura de
planilha ou regra de negócio mora aqui — isso continua inteiramente em
backend.py, sem alterações (mesmo espírito de separação que já existia
entre app.py e backend.py na versão Streamlit).

Estado por sessão (gr.State): cada aba do navegador tem seu próprio
container_id, file_ids, tabela atual/original e histórico — não há estado
global compartilhado entre usuários, só o cliente OpenAI (mesma chave para
todos, como já era).
"""

import io
import os

import gradio as gr
import pandas as pd
from PIL import Image

import backend

# Caminho do CSS — no Gradio 6, css_paths é parâmetro de launch(), não de Blocks().
CAMINHO_CSS = os.path.join(os.path.dirname(__file__), "style.css")


def _escrever_temp(nome_arquivo: str, conteudo: bytes) -> str:
    """Grava bytes num arquivo temporário para o gr.File poder oferecer o download."""
    import tempfile

    sufixo = os.path.splitext(nome_arquivo)[1] or ""
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=sufixo)
    tmp.write(conteudo)
    tmp.close()
    return tmp.name


# O menu de filtro por coluna do gr.Dataframe é gerado pelo próprio Gradio e
# não vem com tradução pt-BR pronta — esse script troca os textos fixos na
# hora que aparecem, sem tocar em dado nenhum da planilha (só substitui nós de
# texto cujo conteúdo bate exatamente com uma das strings do menu).
SCRIPT_TRADUCAO_FILTRO = """
<script>
(function () {
  const traducoes = {
    "Filter as": "Filtrar como",
    "Contains": "Contém",
    "Does not contain": "Não contém",
    "Starts with": "Começa com",
    "Ends with": "Termina com",
    "Is empty": "Está vazio",
    "Is not empty": "Não está vazio",
    "Is not": "Não é",
    "Is": "É",
  };
  const placeholders = { "Type a value": "Digite um valor" };

  function traduzirNo(no) {
    if (no.nodeType === Node.TEXT_NODE) {
      const texto = no.textContent.trim();
      if (traducoes[texto]) no.textContent = no.textContent.replace(texto, traducoes[texto]);
    } else if (no.nodeType === Node.ELEMENT_NODE) {
      if (no.placeholder && placeholders[no.placeholder]) no.placeholder = placeholders[no.placeholder];
      no.childNodes.forEach(traduzirNo);
    }
  }

  const observador = new MutationObserver((mutacoes) => {
    mutacoes.forEach((m) => m.addedNodes.forEach(traduzirNo));
  });
  observador.observe(document.body, { childList: true, subtree: true });
})();
</script>
"""


def construir_interface(modelo: str, chave_api: str) -> gr.Blocks:
    cliente = backend.criar_cliente(chave_api)

    with gr.Blocks(title="SITE IA — Code Interpreter") as demo:
        # ---------- estado por sessão ----------
        st_container_id = gr.State(None)
        st_file_ids = gr.State([])
        st_tabela_atual = gr.State(None)
        st_tabela_original = gr.State(None)
        st_tabelas_preview = gr.State(None)  # dict nome -> DataFrame, só no modo comparação
        st_confirmacao = gr.State(None)  # {"nova_tabela": DataFrame} ou None
        st_graficos = gr.State([])  # lista de PIL.Image acumulada na sessão
        st_esquerdo_aberto = gr.State(False)
        st_direito_aberto = gr.State(False)

        with gr.Row(elem_id="topo"):
            gr.HTML('<div class="badge-topo">SITE IA 0.1</div>')

        with gr.Row(elem_id="linha-principal", equal_height=False):
            # ---------- painel esquerdo: arquivos e prévia ----------
            with gr.Column(scale=0, min_width=280, visible=False, elem_id="painel-esquerdo") as painel_esquerdo:
                gr.Markdown("Arquivos", elem_classes=["titulo-painel"])
                drop_arquivo = gr.Dropdown(label=None, show_label=False, choices=[], interactive=True)
                df_preview = gr.Dataframe(label=None, show_label=False, interactive=False, wrap=True)
                btn_restaurar = gr.Button("Restaurar original", elem_classes=["botao-secundario"])

            # ---------- área central: intro, upload, chat ----------
            with gr.Column(scale=1, elem_id="area-central"):
                with gr.Row(elem_id="linha-toggles"):
                    btn_toggle_esquerdo = gr.Button("[ arquivos ]", elem_classes=["botao-link"])
                    btn_toggle_direito = gr.Button("[ gráficos ]", elem_classes=["botao-link"])

                gr.Markdown(
                    elem_id="texto-intro",
                )

                upload = gr.File(
                    label="Upload",
                    file_count="multiple",
                    file_types=[".csv", ".xlsx", ".xls"],
                    elem_id="upload-area",
                )

                chatbot = gr.Chatbot(elem_id="chat-log", show_label=False, height=380)

                with gr.Row(visible=False, elem_id="linha-confirmacao") as linha_confirmacao:
                    btn_confirmar = gr.Button("Aplicar na planilha", elem_classes=["botao-confirmar"])
                    btn_cancelar = gr.Button("Descartar", elem_classes=["botao-cancelar"])

                with gr.Row(elem_id="linha-entrada"):
                    caixa_texto = gr.Textbox(
                        placeholder="Vamos começar?",
                        show_label=False,
                        scale=8,
                        elem_id="caixa-mensagem",
                    )
                    btn_enviar = gr.Button("→", scale=1, elem_id="botao-enviar")

                arquivo_gerado = gr.File(label="Arquivo gerado", visible=False, elem_id="arquivo-gerado")

            # ---------- painel direito: gráficos ----------
            with gr.Column(scale=0, min_width=280, visible=False, elem_id="painel-direito") as painel_direito:
                gr.Markdown("Gráficos", elem_classes=["titulo-painel"])
                galeria = gr.Gallery(label=None, show_label=False, columns=1, object_fit="contain")

        # ================= eventos =================

        def alternar(aberto):
            return gr.update(visible=not aberto), not aberto

        btn_toggle_esquerdo.click(
            alternar, inputs=st_esquerdo_aberto, outputs=[painel_esquerdo, st_esquerdo_aberto]
        )
        btn_toggle_direito.click(
            alternar, inputs=st_direito_aberto, outputs=[painel_direito, st_direito_aberto]
        )

        def ao_enviar_arquivos(caminhos):
            saida_vazia = (
                [], None, None, None, None, None, [], [],
                gr.update(choices=[], value=None), pd.DataFrame(),
                gr.update(visible=False), gr.update(visible=False),
                gr.update(value="", interactive=True), [], False, gr.update(visible=False),
            )
            if not caminhos:
                return saida_vazia

            if cliente is None:
                historico = [{
                    "role": "assistant",
                    "content": "Defina OPENAI_API_KEY no arquivo .env antes de usar o chat.",
                }]
                return (
                    [], None, None, None, None, None, [], historico,
                    gr.update(choices=[], value=None), pd.DataFrame(),
                    gr.update(visible=False), gr.update(visible=False),
                    gr.update(value="", interactive=True), [], False, gr.update(visible=False),
                )

            nomes = [os.path.basename(c) for c in caminhos]
            conteudos = []
            for caminho in caminhos:
                with open(caminho, "rb") as arquivo:
                    conteudos.append(arquivo.read())

            file_ids = [
                backend.enviar_arquivo(cliente, nome, conteudo)
                for nome, conteudo in zip(nomes, conteudos)
            ]

            if len(caminhos) == 1:
                tabela_original = backend.carregar_dataframe(nomes[0], conteudos[0])
                tabela_atual = tabela_original.copy()
                tabelas_preview = None
                drop_atualizado = gr.update(choices=[nomes[0]], value=nomes[0])
                preview_atual = tabela_atual
                mensagem = f"Arquivo {nomes[0]} pronto. Faça um pedido no chat abaixo."
            else:
                tabela_original = None
                tabela_atual = None
                tabelas_preview = {
                    nome: backend.carregar_dataframe(nome, conteudo)
                    for nome, conteudo in zip(nomes, conteudos)
                }
                drop_atualizado = gr.update(choices=nomes, value=nomes[0])
                preview_atual = tabelas_preview[nomes[0]]
                mensagem = f"{len(nomes)} planilhas prontas ({', '.join(nomes)}). Peça uma comparação no chat abaixo."

            historico = [{"role": "assistant", "content": mensagem}]

            return (
                file_ids, None, tabela_atual, tabela_original, tabelas_preview, None, [], historico,
                drop_atualizado, preview_atual,
                gr.update(visible=True), gr.update(visible=False),
                gr.update(value="", interactive=True), [], True, gr.update(visible=False),
            )

        upload.change(
            ao_enviar_arquivos,
            inputs=[upload],
            outputs=[
                st_file_ids, st_container_id, st_tabela_atual, st_tabela_original, st_tabelas_preview,
                st_confirmacao, st_graficos, chatbot, drop_arquivo, df_preview,
                painel_esquerdo, linha_confirmacao, caixa_texto, galeria, st_esquerdo_aberto, arquivo_gerado,
            ],
        )

        def ao_trocar_preview(nome, tabela_atual, tabelas_preview):
            if tabelas_preview:
                return tabelas_preview.get(nome)
            return tabela_atual

        drop_arquivo.change(
            ao_trocar_preview,
            inputs=[drop_arquivo, st_tabela_atual, st_tabelas_preview],
            outputs=[df_preview],
        )

        def enviar_pedido(pedido, historico, container_id, file_ids, tabela_atual, confirmacao, graficos):
            sem_mudanca = (
                historico, container_id, tabela_atual, confirmacao, graficos,
                gr.update(), gr.update(), gr.update(), gr.update(), gr.update(),
            )
            if confirmacao or not pedido:
                return sem_mudanca

            historico = list(historico) + [{"role": "user", "content": pedido}]

            if not file_ids:
                historico = historico + [
                    {"role": "assistant", "content": "Envie uma planilha antes de pedir alguma coisa."}
                ]
                return (
                    historico, container_id, tabela_atual, confirmacao, graficos,
                    gr.update(), gr.update(), gr.update(), gr.update(value=""), gr.update(),
                )

            modo_comparacao = len(file_ids) > 1
            configuracao = backend.configuracao_do_container(container_id, file_ids)
            if modo_comparacao:
                resposta = backend.consultar_comparacao(cliente, modelo, pedido, configuracao)
            else:
                resposta = backend.consultar_ia(cliente, modelo, pedido, configuracao)

            novo_container_id, texto, anotacoes = backend.extrair_resultado(resposta)
            if novo_container_id:
                container_id = novo_container_id

            imagens, arquivos = backend.baixar_anexos(cliente, anotacoes, container_id)
            for conteudo_imagem in imagens:
                graficos = graficos + [Image.open(io.BytesIO(conteudo_imagem))]

            pedindo_confirmacao = False
            if not modo_comparacao:
                encontrada = backend.encontrar_tabela_atualizada(arquivos)
                if encontrada:
                    nome_arquivo, conteudo = encontrada
                    nova_tabela = backend.carregar_dataframe(nome_arquivo, conteudo)
                    if backend.eh_alteracao_estrutural(tabela_atual, nova_tabela):
                        confirmacao = {"nova_tabela": nova_tabela}
                        pedindo_confirmacao = True
                    else:
                        tabela_atual = nova_tabela

            texto_final = texto or ("Comparação processada." if modo_comparacao else "Pedido processado.")
            if pedindo_confirmacao:
                texto_final += "\n\n⚠️ Essa resposta muda a estrutura das colunas. Confirme abaixo antes de aplicar."
            historico = historico + [{"role": "assistant", "content": texto_final}]

            arquivos_download = [a for a in arquivos if a[0].lower() != backend.NOME_TABELA_ATUAL]
            if arquivos_download:
                nome, conteudo = arquivos_download[-1]
                caminho = _escrever_temp(nome, conteudo)
                atualizacao_arquivo = gr.update(value=caminho, visible=True, label=f"Baixar {nome}")
            else:
                atualizacao_arquivo = gr.update()

            return (
                historico, container_id, tabela_atual, confirmacao, graficos,
                tabela_atual if not modo_comparacao else gr.update(),
                gr.update(value=graficos),
                atualizacao_arquivo,
                gr.update(value="", interactive=not pedindo_confirmacao),
                gr.update(visible=pedindo_confirmacao),
            )

        entradas_chat = [caixa_texto, chatbot, st_container_id, st_file_ids, st_tabela_atual, st_confirmacao, st_graficos]
        saidas_chat = [chatbot, st_container_id, st_tabela_atual, st_confirmacao, st_graficos, df_preview, galeria, arquivo_gerado, caixa_texto, linha_confirmacao]

        btn_enviar.click(enviar_pedido, inputs=entradas_chat, outputs=saidas_chat)
        caixa_texto.submit(enviar_pedido, inputs=entradas_chat, outputs=saidas_chat)

        def confirmar_estrutural(confirmacao, historico):
            nova_tabela = confirmacao["nova_tabela"]
            historico = list(historico) + [{"role": "assistant", "content": "Alteração aplicada à planilha."}]
            return nova_tabela, None, historico, nova_tabela, gr.update(value="", interactive=True), gr.update(visible=False)

        btn_confirmar.click(
            confirmar_estrutural,
            inputs=[st_confirmacao, chatbot],
            outputs=[st_tabela_atual, st_confirmacao, chatbot, df_preview, caixa_texto, linha_confirmacao],
        )

        def cancelar_estrutural(tabela_atual, historico):
            csv_bytes = backend.dataframe_para_csv_bytes(tabela_atual)
            novo_id = backend.enviar_arquivo(cliente, "planilha_atual.csv", csv_bytes)
            historico = list(historico) + [
                {"role": "assistant", "content": "Alteração descartada. A planilha não foi modificada."}
            ]
            return [novo_id], None, None, historico, gr.update(value="", interactive=True), gr.update(visible=False)

        btn_cancelar.click(
            cancelar_estrutural,
            inputs=[st_tabela_atual, chatbot],
            outputs=[st_file_ids, st_container_id, st_confirmacao, chatbot, caixa_texto, linha_confirmacao],
        )

        def restaurar_original(tabela_original, historico):
            historico = list(historico) + [
                {"role": "assistant", "content": "Restaurei a planilha para a versão original enviada."}
            ]
            return tabela_original, None, None, historico, tabela_original

        btn_restaurar.click(
            restaurar_original,
            inputs=[st_tabela_original, chatbot],
            outputs=[st_tabela_atual, st_container_id, st_confirmacao, chatbot, df_preview],
        )

    return demo
