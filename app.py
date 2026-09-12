"""Ponto de entrada do SITE IA (versão Gradio).

Só sobe a interface (interface.py) sobre a lógica já existente em
backend.py — nenhuma chamada à OpenAI, leitura de planilha ou regra de
negócio mora aqui, exatamente como na versão anterior com Streamlit."""

import os
import webbrowser
from pathlib import Path

from dotenv import load_dotenv

import backend
from interface import CAMINHO_CSS, SCRIPT_TRADUCAO_FILTRO, construir_interface


# Caminho explícito (em vez de load_dotenv() sem argumento) pra achar o .env
# mesmo que o comando seja rodado de outra pasta.
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

MODELO = os.environ.get("OPENAI_MODEL", backend.MODELO_PADRAO)
CHAVE_API = os.environ.get("OPENAI_API_KEY", "").strip()

if __name__ == "__main__":
    if not CHAVE_API:
        print("[AVISO] OPENAI_API_KEY não encontrada — confira o arquivo .env na pasta do projeto.")

    # Abre a landing page (o "site") direto no navegador ao rodar o programa —
    # o botão "Abrir o chat" nela já aponta pro app Gradio que sobe logo abaixo.
    caminho_landing = Path(__file__).parent / "landing.html"
    webbrowser.open(caminho_landing.resolve().as_uri())

    demo = construir_interface(MODELO, CHAVE_API)
    demo.launch(css_paths=[CAMINHO_CSS], head=SCRIPT_TRADUCAO_FILTRO)
