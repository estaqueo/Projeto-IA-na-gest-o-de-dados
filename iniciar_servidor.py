"""Ponto de entrada do .exe: inicia o servidor Streamlit do app.py.

Quando empacotado pelo PyInstaller, os arquivos do projeto (app.py, backend.py)
ficam extraídos numa pasta temporária (sys._MEIPASS) em vez de estarem ao lado
deste script — por isso resolvemos o caminho e colocamos essa pasta no
sys.path antes de rodar, pra o "import backend" dentro do app.py funcionar."""

import os
import sys

from streamlit.web import cli as stcli


def pasta_base():
    return getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))


if __name__ == "__main__":
    base = pasta_base()
    sys.path.insert(0, base)

    # Dentro do .exe, o código do Streamlit fica extraído numa pasta temporária
    # (sem "site-packages" no caminho), e o Streamlit usa isso pra "adivinhar"
    # que está em modo desenvolvimento — nesse modo ele NÃO registra a rota que
    # serve a página (só a API fica de pé, dando 404 em tudo o mais). Forçamos
    # aqui pra desligar essa detecção errada.
    os.environ["STREAMLIT_GLOBAL_DEVELOPMENT_MODE"] = "false"

    # Roda a partir da pasta do .exe (ou do próprio script), para o .env
    # ao lado do executável ser encontrado pelo load_dotenv() do app.py.
    pasta_execucao = os.path.dirname(os.path.abspath(sys.executable if getattr(sys, "frozen", False) else __file__))
    os.chdir(pasta_execucao)

    sys.argv = ["streamlit", "run", os.path.join(base, "app.py")]
    sys.exit(stcli.main())
