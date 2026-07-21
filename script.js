/* ============================================================
   FÓLIO — script.js
   Este arquivo cobre as duas páginas do site:
     1) A pequena animação da tabela na página inicial.
     2) Toda a lógica do chat: upload, leitura de planilha,
        prévia da tabela e os comandos de reorganização.

   Comentado em português, pensado para quem está estudando
   HTML/CSS/JS e vai plugar uma IA de verdade depois.
   ============================================================ */

/* ------------------------------------------------------------
   1) ANIMAÇÃO DA PÁGINA INICIAL
   Mostra uma tabela "antes" e depois reordena as linhas com uma
   transição simples (técnica FLIP), só para ilustrar a ideia.
   ------------------------------------------------------------ */
(function landingDemo() {
  const tbody = document.getElementById("demo-tbody");
  if (!tbody) return; // não estamos na index.html

  const linhas = [
    { produto: "Café 500g",   categoria: "Mercearia", estoque: 42 },
    { produto: "Detergente",  categoria: "Limpeza",   estoque: 18 },
    { produto: "Suco 1L",     categoria: "Bebidas",   estoque: 65 },
    { produto: "Sabonete",    categoria: "Higiene",   estoque: 30 },
    { produto: "Água 500ml",  categoria: "Bebidas",   estoque: 90 },
  ];

  function desenhar(lista) {
    tbody.innerHTML = lista.map(l => `
      <tr>
        <td>${l.produto}</td>
        <td>${l.categoria}</td>
        <td>${l.estoque}</td>
      </tr>
    `).join("");
  }

  desenhar(linhas);

  const status = document.getElementById("demo-status");

  setTimeout(() => {
    // técnica FLIP: guarda a posição antiga de cada linha,
    // reordena os dados, redesenha, e anima da posição antiga pra nova.
    const antes = [...tbody.children].map(tr => tr.getBoundingClientRect());

    const ordenado = [...linhas].sort((a, b) => a.categoria.localeCompare(b.categoria));
    desenhar(ordenado);

    const depois = [...tbody.children];
    depois.forEach((tr, i) => {
      const dy = antes[i].top - tr.getBoundingClientRect().top;
      tr.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => {
        tr.style.transform = "translateY(0)";
      });
    });

    if (status) status.textContent = "ordenado por categoria";
  }, 1400);
})();

/* ------------------------------------------------------------
   2) PÁGINA DO CHAT
   ------------------------------------------------------------ */
(function chatApp() {
  const dropzone   = document.getElementById("dropzone");
  const fileInput  = document.getElementById("file-input");
  if (!dropzone) return; // não estamos na chat.html

  const fileInfo    = document.getElementById("file-info");
  const fileName    = document.getElementById("file-name");
  const fileMeta    = document.getElementById("file-meta");
  const tableScroll = document.getElementById("table-scroll");
  const emptyNote   = document.getElementById("empty-note");
  const downloadBtn = document.getElementById("download-btn");
  const chatLog     = document.getElementById("chat-log");
  const chatForm    = document.getElementById("chat-form");
  const chatInput   = document.getElementById("chat-input");
  const chatSubmit  = chatForm.querySelector('button[type="submit"]');
  const hintChips   = document.getElementById("hint-chips");
  const aiSwitch    = document.getElementById("ai-switch");
  const aiStatus    = document.getElementById("ai-status");
  const openaiLabel = document.getElementById("openai-label");
  const ollamaLabel = document.getElementById("ollama-label");

  // Estado do "banco de dados" carregado na página.
  let colunas = [];          // nomes das colunas, na ordem atual
  let colunasOriginais = []; // nomes das colunas como vieram do arquivo
  let dadosOriginais = [];   // array de objetos, como veio do arquivo
  let dadosAtuais = [];      // versão que o usuário está reorganizando
  let provedorIA = localStorage.getItem("folio-provedor-ia") || "ollama";
  let controladorIA = null;
  let mudandoIA = false;
  let processandoIA = false;
  let historicoConversa = [];

  const MAX_LINHAS_PREVIEW = 200; // evita travar o navegador com planilhas enormes

  /* ================= CONFIGURAÇÃO DA IA =================
     Deixe USAR_IA em false para usar só os comandos locais (regex).
     Quando tiver o backend do server-example.js rodando, troque
     para true e ajuste o ENDPOINT_IA se necessário. */
  const USAR_IA = true;
  const ENDPOINT_IA = "http://localhost:3000/api/reorganizar";
  /* ========================================================= */

  aiSwitch.checked = provedorIA === "ollama";
  atualizarVisualProvedor();

  aiSwitch.addEventListener("change", async () => {
    const anterior = provedorIA;
    const novo = aiSwitch.checked ? "ollama" : "openai";
    controladorIA?.abort();
    mudandoIA = true;
    atualizarControlesChat();
    aiSwitch.disabled = true;
    aiStatus.textContent = "Mudando de IA…";
    aiStatus.className = "ai-status changing";
    adicionarMensagem("bot", `Mudando de IA para <strong>${novo === "ollama" ? "Ollama" : "OpenAI"}</strong>…`);
    try {
      const resposta = await fetch(`http://localhost:3000/api/saude?provedor=${novo}`);
      const corpo = await resposta.json().catch(() => ({}));
      if (!resposta.ok || !corpo.ok) throw new Error(corpo.motivo || "Provedor indisponível.");
      provedorIA = novo;
      localStorage.setItem("folio-provedor-ia", provedorIA);
      atualizarVisualProvedor();
      adicionarMensagem("bot", `<strong>${novo === "ollama" ? "Ollama" : "OpenAI"}</strong> está pronto para receber comandos.`);
    } catch (erro) {
      provedorIA = anterior;
      aiSwitch.checked = anterior === "ollama";
      atualizarVisualProvedor(erro.message);
      adicionarMensagem("bot", `Não consegui mudar de IA: ${escapeHTML(erro.message)}`);
    } finally {
      mudandoIA = false;
      aiSwitch.disabled = false;
      atualizarControlesChat();
    }
  });

  function atualizarVisualProvedor(erro = "") {
    openaiLabel.classList.toggle("active", provedorIA === "openai");
    ollamaLabel.classList.toggle("active", provedorIA === "ollama");
    aiStatus.textContent = erro ? "Indisponível" : (provedorIA === "ollama" ? "Ollama" : "OpenAI");
    aiStatus.className = erro ? "ai-status error" : "ai-status";
  }

  function atualizarControlesChat() {
    const bloqueado = mudandoIA || processandoIA || !colunas.length;
    chatInput.disabled = bloqueado;
    chatSubmit.disabled = bloqueado;
  }

  function registrarHistorico(papel, conteudo) {
    historicoConversa.push({ papel, conteudo: String(conteudo).slice(0, 2000) });
    historicoConversa = historicoConversa.slice(-12);
  }

  /* ---------- upload: clique e arrastar-e-soltar ---------- */

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") fileInput.click();
  });

  ["dragenter", "dragover"].forEach(evento =>
    dropzone.addEventListener (evento, e => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    })
  );
  ["dragleave", "drop"].forEach(evento =>
    dropzone.addEventListener(evento, e => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
    })
  );
  dropzone.addEventListener("drop", e => {
    const arquivo = e.dataTransfer.files[0];
    if (arquivo) carregarArquivo(arquivo);
  });
  fileInput.addEventListener("change", e => {
    const arquivo = e.target.files[0];
    if (arquivo) carregarArquivo(arquivo);
  });

  /* ---------- leitura do arquivo (CSV ou Excel) via SheetJS ---------- */

  function carregarArquivo(arquivo) {
    const leitor = new FileReader();
    leitor.onload = evento => {
      try {
        const dados = new Uint8Array(evento.target.result);
        const workbook = XLSX.read(dados, { type: "array" });
        const primeiraAba = workbook.Sheets[workbook.SheetNames[0]];

        // header:1 -> array de arrays, assim preservamos a ordem das colunas
        const linhasBrutas = XLSX.utils.sheet_to_json(primeiraAba, { header: 1, defval: "" });
        if (linhasBrutas.length === 0) throw new Error("Planilha vazia.");

        // Algumas planilhas têm título e linhas vazias antes do cabeçalho.
        // Usamos a primeira linha com o maior número de células preenchidas.
        const limiteBusca = Math.min(linhasBrutas.length, 25);
        let indiceCabecalho = 0;
        let maiorQuantidade = 0;
        for (let i = 0; i < limiteBusca; i += 1) {
          const preenchidas = linhasBrutas[i].filter(c => String(c).trim() !== "").length;
          if (preenchidas > maiorQuantidade) {
            maiorQuantidade = preenchidas;
            indiceCabecalho = i;
          }
        }
        if (maiorQuantidade === 0) throw new Error("Não encontrei o cabeçalho da planilha.");

        const indicesColunas = [];
        const nomesUsados = new Set();
        colunas = [];
        linhasBrutas[indiceCabecalho].forEach((celula, indice) => {
          const nomeBase = String(celula).trim();
          if (!nomeBase) return;
          let nome = nomeBase;
          let sufixo = 2;
          while (nomesUsados.has(nome.toLowerCase())) {
            nome = `${nomeBase} (${sufixo})`;
            sufixo += 1;
          }
          nomesUsados.add(nome.toLowerCase());
          colunas.push(nome);
          indicesColunas.push(indice);
        });
        colunasOriginais = [...colunas];
        const registros = linhasBrutas.slice(indiceCabecalho + 1).filter(linha =>
          indicesColunas.some(indice => String(linha[indice] ?? "").trim() !== "")
        ).map(linha => {
          const obj = {};
          colunas.forEach((col, i) => (obj[col] = linha[indicesColunas[i]] ?? ""));
          return obj;
        });

        dadosOriginais = registros.map(linha => ({ ...linha }));
        dadosAtuais = registros.map(linha => ({ ...linha }));
        historicoConversa = [];

        fileName.textContent = arquivo.name;
        fileMeta.textContent = `${registros.length} linhas · ${colunas.length} colunas`;
        fileInfo.classList.add("visible");

        renderizarTabela(dadosAtuais);
        habilitarChat();

        adicionarMensagem("bot", `Arquivo <strong>${arquivo.name}</strong> carregado: ${registros.length}
          linhas e ${colunas.length} colunas (${colunas.join(", ")}). O que você quer fazer com ele?`);
      } catch (erro) {
        adicionarMensagem("bot", `Não consegui ler esse arquivo. Confirme se é um CSV ou Excel válido. (${erro.message})`);
      }
    };
    leitor.readAsArrayBuffer(arquivo);
  }

  /* ---------- prévia da tabela ---------- */

  function renderizarTabela(lista) {
    if (!lista.length) {
      tableScroll.innerHTML = `<p class="empty-note">Nenhuma linha para mostrar.</p>`;
      downloadBtn.style.display = "none";
      return;
    }

    const visiveis = lista.slice(0, MAX_LINHAS_PREVIEW);

    const thead = `<thead><tr>${colunas.map(c => `<th>${escapeHTML(c)}</th>`).join("")}</tr></thead>`;
    const tbody = `<tbody>${visiveis.map(linha => `
      <tr>${colunas.map(c => `<td>${escapeHTML(linha[c])}</td>`).join("")}</tr>
    `).join("")}</tbody>`;

    let aviso = "";
    if (lista.length > MAX_LINHAS_PREVIEW) {
      aviso = `<p class="empty-note">Mostrando as primeiras ${MAX_LINHAS_PREVIEW} de ${lista.length} linhas.</p>`;
    }

    tableScroll.innerHTML = `<table class="preview-table">${thead}${tbody}</table>${aviso}`;
    downloadBtn.style.display = "inline-flex";
  }

  function escapeHTML(valor) {
    return String(valor)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  /* ---------- habilita o campo de chat depois do upload ---------- */

  function habilitarChat() {
    chatInput.disabled = false;
    chatInput.placeholder = "Ex.: ordene por preço, decrescente";
    hintChips.style.display = "flex";
  }

  /* ---------- mensagens do chat ---------- */

  function adicionarMensagem(tipo, textoHTML) {
    const div = document.createElement("div");
    div.className = `msg ${tipo}`;
    const rotulo = tipo === "bot" ? "Fólio" : "Você";
    div.innerHTML = `<span class="tag">${rotulo}</span>${textoHTML}`;
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
    return div;
  }

  chatForm.addEventListener("submit", async e => {
    e.preventDefault();
    const texto = chatInput.value.trim();
    if (!texto) return;
    adicionarMensagem("user", escapeHTML(texto));
    chatInput.value = "";
    await processarComando(texto);
  });

  hintChips.addEventListener("click", e => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const exemplos = {
      ordenar:  "ordenar por ",
      filtrar:  "filtrar onde ",
      renomear: "renomear coluna ",
      analisar:  "o que você observa nestes dados?",
      resetar:  "resetar",
    };
    chatInput.value = exemplos[chip.dataset.cmd] || "";
    chatInput.focus();
  });

  downloadBtn.addEventListener("click", baixarCSV);

  /* ----------------------------------------------------------
     INTERPRETADOR DE COMANDOS (versão simples, sem IA externa)

     Isso é o que faz o "chat" funcionar hoje: reconhece algumas
     frases fixas em português e transforma "dadosAtuais".

     >>> É AQUI QUE VOCÊ PLUGA UMA IA DE VERDADE <<<
     Troque a função processarComando() por uma chamada à sua API
     (por exemplo, a API da Anthropic) enviando o comando do
     usuário + uma amostra dos dados, e peça para o modelo
     devolver instruções estruturadas (em JSON) sobre como
     reorganizar a tabela. Veja o comentário no fim do arquivo
     com um exemplo de como seria essa chamada.
     ---------------------------------------------------------- */

  async function processarComando(comandoOriginal) {
    if (mudandoIA) {
      adicionarMensagem("bot", "Aguarde a troca de IA terminar.");
      return;
    }
    if (!colunas.length) {
      adicionarMensagem("bot", "Envie um arquivo primeiro, aí eu consigo reorganizar os dados.");
      return;
    }

    const comando = comandoOriginal.toLowerCase();

    // comandos que não precisam de IA nem de regex, tratamos direto
    if (/^resetar|restaurar/.test(comando)) {
      colunas = [...colunasOriginais];
      dadosAtuais = dadosOriginais.map(linha => ({ ...linha }));
      renderizarTabela(dadosAtuais);
      adicionarMensagem("bot", "Pronto, voltei aos dados originais.");
      registrarHistorico("usuario", comandoOriginal);
      registrarHistorico("assistente", "Restaurei os dados originais da planilha.");
      return;
    }
    if (/^baixar|download/.test(comando)) {
      baixarCSV();
      registrarHistorico("usuario", comandoOriginal);
      registrarHistorico("assistente", "Preparei o download da planilha atual em CSV.");
      return;
    }

    // >>> É AQUI QUE A IA ENTRA <<<
    if (USAR_IA) {
      processandoIA = true;
      atualizarControlesChat();
      const mensagemPensando = adicionarMensagem("bot", "Pensando…");
      try {
        const resposta = await chamarIA(comandoOriginal);
        mensagemPensando.remove();
        registrarHistorico("usuario", comandoOriginal);
        registrarHistorico("assistente", resposta.mensagem || "");
        adicionarMensagem("bot", escapeHTML(resposta.mensagem || "Pedido processado."));

        if (resposta.tipo === "acao" && resposta.operacoes.length) {
          const precisaConfirmar = resposta.operacoes.some(op => ["renomear", "remover"].includes(op.acao));
          const confirmado = !precisaConfirmar || await solicitarConfirmacao(resposta.operacoes);
          if (confirmado) {
            resposta.operacoes.forEach(aplicarAcao);
          } else {
            adicionarMensagem("bot", "Operações canceladas. A planilha não foi alterada.");
            registrarHistorico("assistente", "O usuário cancelou as operações propostas.");
          }
        }
      } catch (erro) {
        mensagemPensando.remove();
        if (erro.name === "AbortError") {
          adicionarMensagem("bot", "A solicitação anterior foi cancelada durante a troca de IA.");
          return;
        }
        adicionarMensagem("bot", `Não consegui falar com a IA agora (${erro.message}). Tente um comando direto, como "ordenar por ${colunas[0]}".`);
      } finally {
        processandoIA = false;
        atualizarControlesChat();
      }
      return;
    }

    // ---------- modo local: interpretador por regex (sem IA) ----------

    let m = comando.match(/orden(ar|e)\s+por\s+([a-zà-ú0-9_ ]+?)(\s+(crescente|decrescente|desc|asc))?$/);
    if (m) {
      const coluna = encontrarColuna(m[2]);
      if (!coluna) return colunaNaoEncontrada(m[2]);
      aplicarAcao({ acao: "ordenar", coluna, ordem: /decrescente|desc/.test(m[4] || "") ? "desc" : "asc" });
      return;
    }

    m = comando.match(/filtr(ar|e)\s+onde\s+([a-zà-ú0-9_ ]+?)\s+(é|e|contém|contem|=)\s+(.+)$/);
    if (m) {
      const coluna = encontrarColuna(m[2]);
      if (!coluna) return colunaNaoEncontrada(m[2]);
      aplicarAcao({ acao: "filtrar", coluna, valor: m[4].trim() });
      return;
    }

    m = comando.match(/renomear\s+coluna\s+([a-zà-ú0-9_ ]+?)\s+para\s+(.+)$/);
    if (m) {
      const coluna = encontrarColuna(m[1]);
      if (!coluna) return colunaNaoEncontrada(m[1]);
      aplicarAcao({ acao: "renomear", coluna, novoNome: m[2].trim() });
      return;
    }

    m = comando.match(/remover\s+coluna\s+(.+)$/);
    if (m) {
      const coluna = encontrarColuna(m[1]);
      if (!coluna) return colunaNaoEncontrada(m[1]);
      aplicarAcao({ acao: "remover", coluna });
      return;
    }

    // comando não reconhecido
    adicionarMensagem("bot", `Ainda não entendi esse pedido. Tente algo como:
      <br>· "ordenar por ${colunas[0]}"
      <br>· "filtrar onde ${colunas[0]} contém ..."
      <br>· "renomear coluna ${colunas[0]} para ..."`);
  }

  /* ----------------------------------------------------------
     APLICADOR DE AÇÕES
     Recebe um objeto de ação — venha ele do regex local ou da
     IA — e executa a transformação nos dados. Ter esse ponto
     único é o que permite trocar "de onde vem a ação" sem
     mexer em como ela é aplicada.

     Formatos aceitos:
       { acao: "ordenar",  coluna, ordem: "asc" | "desc" }
       { acao: "filtrar",  coluna, valor }
       { acao: "renomear", coluna, novoNome }
       { acao: "remover",  coluna }
     ---------------------------------------------------------- */
  function descreverOperacao(operacao) {
    if (operacao.acao === "ordenar") return `Ordenar “${operacao.coluna}” em ordem ${operacao.ordem === "desc" ? "decrescente" : "crescente"}`;
    if (operacao.acao === "filtrar") return `Filtrar “${operacao.coluna}” por “${operacao.valor}”`;
    if (operacao.acao === "renomear") return `Renomear “${operacao.coluna}” para “${operacao.novoNome}”`;
    if (operacao.acao === "remover") return `Remover a coluna “${operacao.coluna}”`;
    return "Operação desconhecida";
  }

  function solicitarConfirmacao(operacoes) {
    return new Promise(resolve => {
      const itens = operacoes.map(op => `<li>${escapeHTML(descreverOperacao(op))}</li>`).join("");
      const mensagem = adicionarMensagem("bot", `Confirme as alterações antes de continuar:<ul>${itens}</ul>`);
      const acoes = document.createElement("div");
      acoes.className = "confirmation-actions";
      const confirmar = document.createElement("button");
      confirmar.type = "button";
      confirmar.className = "confirm-action";
      confirmar.textContent = "Confirmar";
      const cancelar = document.createElement("button");
      cancelar.type = "button";
      cancelar.className = "cancel-action";
      cancelar.textContent = "Cancelar";
      acoes.append(confirmar, cancelar);
      mensagem.appendChild(acoes);

      const finalizar = valor => {
        confirmar.disabled = true;
        cancelar.disabled = true;
        acoes.classList.add("answered");
        resolve(valor);
      };
      confirmar.addEventListener("click", () => finalizar(true), { once: true });
      cancelar.addEventListener("click", () => finalizar(false), { once: true });
    });
  }

  function aplicarAcao(acao) {
    if (!acao || !acao.acao) {
      adicionarMensagem("bot", "Não recebi uma ação válida para aplicar.");
      return;
    }

    if (acao.acao === "erro") {
      adicionarMensagem("bot", escapeHTML(acao.motivo || "O pedido não pôde ser executado."));
      return;
    }

    const coluna = encontrarColuna(acao.coluna);
    if (!coluna) {
      colunaNaoEncontrada(acao.coluna || "");
      return;
    }

    switch (acao.acao) {
      case "ordenar": {
        const decrescente = acao.ordem === "desc";
        dadosAtuais = [...dadosAtuais].sort((a, b) => {
          const na = parseFloat(a[coluna]), nb = parseFloat(b[coluna]);
          const cmp = (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a[coluna]).localeCompare(String(b[coluna]));
          return decrescente ? -cmp : cmp;
        });
        renderizarTabela(dadosAtuais);
        adicionarMensagem("bot", `Ordenado por <strong>${coluna}</strong>${decrescente ? " (decrescente)" : ""}.`);
        break;
      }
      case "filtrar": {
        if (acao.valor === undefined || acao.valor === null) {
          adicionarMensagem("bot", "A IA não informou o valor usado no filtro.");
          return;
        }
        const valor = String(acao.valor).toLowerCase();
        dadosAtuais = dadosAtuais.filter(l => String(l[coluna]).toLowerCase().includes(valor));
        renderizarTabela(dadosAtuais);
        adicionarMensagem("bot", `Filtrado: <strong>${coluna}</strong> contém "${acao.valor}" — ${dadosAtuais.length} linha(s).`);
        break;
      }
      case "renomear": {
        const novoNome = String(acao.novoNome || "").trim();
        if (!novoNome || colunas.some(c => c !== coluna && c.toLowerCase() === novoNome.toLowerCase())) {
          adicionarMensagem("bot", "Informe um nome de coluna novo, não vazio e não duplicado.");
          return;
        }
        colunas = colunas.map(c => (c === coluna ? novoNome : c));
        const renomeia = linha => {
          const novo = {};
          Object.keys(linha).forEach(k => (novo[k === coluna ? novoNome : k] = linha[k]));
          return novo;
        };
        dadosAtuais = dadosAtuais.map(renomeia);
        renderizarTabela(dadosAtuais);
        adicionarMensagem("bot", `Coluna renomeada de <strong>${coluna}</strong> para <strong>${novoNome}</strong>.`);
        break;
      }
      case "remover": {
        colunas = colunas.filter(c => c !== coluna);
        dadosAtuais = dadosAtuais.map(({ [coluna]: _fora, ...resto }) => resto);
        renderizarTabela(dadosAtuais);
        adicionarMensagem("bot", `Coluna <strong>${coluna}</strong> removida.`);
        break;
      }
      default:
        adicionarMensagem("bot", `Não sei executar a ação "${acao.acao}" ainda.`);
    }
  }

  function removerUltimaMensagem() {
    const ultima = chatLog.lastElementChild;
    if (ultima) ultima.remove();
  }

  /* ----------------------------------------------------------
     CHAMADA AO BACKEND (que fala com a IA)
     O navegador nunca conversa direto com a API da Anthropic —
     ele fala com o SEU backend (veja server-example.js), que
     guarda a chave em segredo e devolve só a ação em JSON.
     ---------------------------------------------------------- */
  async function chamarIA(comandoDoUsuario) {
    controladorIA?.abort();
    controladorIA = new AbortController();
    const resposta = await fetch(ENDPOINT_IA, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        comando: comandoDoUsuario,
        provedor: provedorIA,
        colunas: colunas,
        historico: historicoConversa,
        amostra: dadosAtuais.slice(0, 20), // manda só uma amostra, não a planilha inteira
      }),
      signal: controladorIA.signal,
    });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(corpo.mensagem || corpo.motivo || `servidor respondeu ${resposta.status}`);
    if (!["mensagem", "acao"].includes(corpo.tipo) || !Array.isArray(corpo.operacoes))
      throw new Error("O servidor devolveu uma resposta inválida.");
    return corpo;
  }

  function encontrarColuna(nomeAproximado) {
    const alvo = String(nomeAproximado || "").trim().toLowerCase();
    if (!alvo) return undefined;
    return colunas.find(c => c.toLowerCase() === alvo)
        || colunas.find(c => c.toLowerCase().includes(alvo));
  }

  function colunaNaoEncontrada(nome) {
    adicionarMensagem("bot", `Não encontrei nenhuma coluna parecida com "${nome}". Colunas disponíveis: ${colunas.join(", ")}.`);
  }

  /* ---------- baixar o resultado atual como CSV ---------- */

  function baixarCSV() {
    if (!dadosAtuais.length) return;
    const linhas = [colunas.join(",")];
    dadosAtuais.forEach(linha => {
      linhas.push(colunas.map(c => `"${String(linha[c] ?? "").replaceAll('"', '""')}"`).join(","));
    });
    const blob = new Blob([linhas.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "folio-reorganizado.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
})();

/* ============================================================
   Resumo de onde mexer para ligar a IA de verdade:
     1) Suba o backend do server-example.js (guarda a API key).
     2) Aqui em cima, troque USAR_IA para true.
     3) Pronto — processarComando() passa a chamar chamarIA(),
        que envia o comando + amostra dos dados para o backend
        e aplica a ação que ele devolver via aplicarAcao().
   ============================================================ */
