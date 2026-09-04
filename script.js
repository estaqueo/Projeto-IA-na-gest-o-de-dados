/* ============================================================
   FÓLIO — script.js
   Este arquivo cobre as duas páginas do site:
     1) A pequena animação da tabela na página inicial.
     2) Toda a lógica do chat: upload, leitura de planilha,
        prévia da tabela e os comandos de reorganização.
*/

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
  let confirmacaoPendente = false;
  let historicoConversa = [];

  const MAX_LINHAS_PREVIEW = 200; // evita travar o navegador com planilhas enormes
  const MAX_TAMANHO_ARQUIVO = 15 * 1024 * 1024;
  const MAX_LINHAS_ARQUIVO = 50000;
  const MAX_COLUNAS_ARQUIVO = 200;

  /* ================= CONFIGURAÇÃO DA IA =================
     Deixe USAR_IA em false para usar só os comandos locais (regex).
     Quando tiver o backend do server-example.js rodando, troque
     para true e ajuste o ENDPOINT_IA se necessário. */
  const USAR_IA = true;
  const API_BASE = window.location.protocol === "http:" || window.location.protocol === "https:"
    ? window.location.origin
    : "http://localhost:3100";
  const ENDPOINT_IA = `${API_BASE}/api/reorganizar`;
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
    adicionarMensagem("bot", `Mudando de IA para <strong>${novo === "ollama" ? "Local" : "Nuvem"}</strong>…`);
    try {
      const resposta = await fetch(`${API_BASE}/api/saude?provedor=${novo}`);
      const corpo = await resposta.json().catch(() => ({}));
      if (!resposta.ok || !corpo.ok) throw new Error(corpo.motivo || "Provedor indisponível.");
      provedorIA = novo;
      localStorage.setItem("folio-provedor-ia", provedorIA);
      atualizarVisualProvedor();
      adicionarMensagem("bot", `<strong>${novo === "ollama" ? "Local" : "Nuvem"}</strong> está pronta para receber comandos.`);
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
    aiStatus.textContent = erro ? "Indisponível" : (provedorIA === "ollama" ? "IA Local" : "IA Nuvem");
    aiStatus.className = erro ? "ai-status error" : "ai-status";
  }

  function atualizarControlesChat() {
    const bloqueado = mudandoIA || processandoIA || confirmacaoPendente || !colunas.length;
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
    const extensao = arquivo.name.split(".").pop()?.toLowerCase();
    if (!["csv", "xlsx", "xls"].includes(extensao)) {
      adicionarMensagem("bot", "Formato não aceito. Envie um arquivo CSV, XLSX ou XLS.");
      return;
    }
    if (arquivo.size > MAX_TAMANHO_ARQUIVO) {
      adicionarMensagem("bot", `O arquivo excede o limite de ${MAX_TAMANHO_ARQUIVO / 1024 / 1024} MB.`);
      return;
    }
    const leitor = new FileReader();
    leitor.onload = evento => {
      try {
        const dados = new Uint8Array(evento.target.result);
        const workbook = XLSX.read(dados, { type: "array" });
        const primeiraAba = workbook.Sheets[workbook.SheetNames[0]];

        // header:1 -> array de arrays, assim preservamos a ordem das colunas
        const linhasBrutas = XLSX.utils.sheet_to_json(primeiraAba, { header: 1, defval: "" });
        if (linhasBrutas.length === 0) throw new Error("Planilha vazia.");
        if (linhasBrutas.length > MAX_LINHAS_ARQUIVO) throw new Error(`A planilha excede o limite de ${MAX_LINHAS_ARQUIVO} linhas.`);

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
        if (colunas.length > MAX_COLUNAS_ARQUIVO) throw new Error(`A planilha excede o limite de ${MAX_COLUNAS_ARQUIVO} colunas.`);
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

        adicionarMensagem("bot", `Arquivo <strong>${escapeHTML(arquivo.name)}</strong> carregado: ${registros.length}
          linhas e ${colunas.length} colunas (${colunas.map(escapeHTML).join(", ")}). O que você quer fazer com ele?`);
      } catch (erro) {
        adicionarMensagem("bot", `Não consegui ler esse arquivo. Confirme se é um CSV ou Excel válido. (${escapeHTML(erro.message)})`);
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

  function normalizarTexto(valor) {
    return String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  }

  /* ---------- habilita o campo de chat depois do upload ---------- */

  function habilitarChat() {
    chatInput.placeholder = "Descreva naturalmente o que deseja fazer com a planilha…";
    hintChips.style.display = "flex";
    atualizarControlesChat();
  }

  /* ---------- mensagens do chat ---------- */

  function adicionarMensagem(tipo, textoHTML) {
    const div = document.createElement("div");
    div.className = `msg ${tipo}`;
    const rotulo = tipo === "bot" ? "SITE IA" : "Você";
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
      remover:  "remover coluna ",
      somar:    "somar a coluna ",
      grafico:  "criar gráfico de barras de ",
      pizza:    "criar gráfico de pizza de ",
      analisar:  "analisar os dados da planilha",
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

    // As funções conhecidas usam o interpretador local estável. A IA fica
    // responsável por conversas e pedidos que não correspondem a uma função.
    if (await tentarExecutarComandoDireto(comandoOriginal)) return;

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
        adicionarMensagem("bot", `Não consegui falar com a IA agora (${escapeHTML(erro.message)}). Tente um comando direto, como "ordenar por ${escapeHTML(colunas[0])}".`);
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

    m = comando.match(/som(ar|e)\s+(a\s+)?coluna\s+(.+)$/);
    if (m) {
      const coluna = encontrarColuna(m[3]);
      if (!coluna) return colunaNaoEncontrada(m[3]);
      aplicarAcao({ acao: "somar", coluna });
      return;
    }

    m = comando.match(/criar\s+gr[aá]fico(?:\s+de\s+(barras|linha))?\s+de\s+(.+?)(?:\s+por\s+(.+))?$/);
    if (m) {
      const coluna = encontrarColuna(m[2]);
      const colunaCategoria = m[3] ? encontrarColuna(m[3]) : null;
      if (!coluna) return colunaNaoEncontrada(m[2]);
      if (m[3] && !colunaCategoria) return colunaNaoEncontrada(m[3]);
      aplicarAcao({ acao: "criar_grafico", coluna, colunaCategoria, tipoGrafico: m[1] || "barras" });
      return;
    }

    // comando não reconhecido
    adicionarMensagem("bot", `Ainda não entendi esse pedido. Tente algo como:
      <br>· "ordenar por ${escapeHTML(colunas[0])}"
      <br>· "filtrar onde ${escapeHTML(colunas[0])} contém ..."
      <br>· "renomear coluna ${escapeHTML(colunas[0])} para ..."
      <br>· "somar a coluna ${escapeHTML(colunas[0])}"
      <br>· "criar gráfico de barras de ${escapeHTML(colunas[0])}"`);
  }

  async function tentarExecutarComandoDireto(comandoOriginal) {
    const texto = String(comandoOriginal || "").trim();
    // Retira formas educadas de introduzir o pedido sem alterar o conteúdo
    // importante, como a ação, a coluna ou o valor do filtro.
    const textoDireto = texto.replace(
      /^(?:(?:eu\s+)?(?:quero|gostaria)(?:\s+que)?(?:\s+voc[eê])?|poderia(?:\s+voc[eê])?|por\s+favor)[,\s]+/i,
      "",
    ).trim();
    const simples = textoDireto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    let correspondencia;
    let acao;

    if (/^(resetar|restaurar)(\s+(a\s+)?planilha)?[.!?]*$/.test(simples)) {
      aplicarAcao({ acao: "resetar" });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", "Restaurei os dados originais da planilha.");
      return true;
    }

    if (/^(baixar|download)(\s+(a\s+)?planilha|\s+csv)?[.!?]*$/.test(simples)) {
      aplicarAcao({ acao: "baixar" });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", "Preparei o download da planilha atual em CSV.");
      return true;
    }

    const inicioAnalise = /^(?:analisar|analise|resumir|resuma|o\s*que (?:voce )?observa)\b/.test(simples);
    const mencionaDados = /\b(?:dados|planilha)\b/.test(simples);
    if (inicioAnalise && mencionaDados && !/\bnao\b/.test(simples)) {
      registrarHistorico("usuario", texto);
      analisarDados();
      return true;
    }

    correspondencia = textoDireto.match(/^(?:somar|some)\s+(?:a\s+)?(?:coluna\s+)?(.+?)[.!?]*$/i);
    if (correspondencia) {
      const coluna = encontrarColuna(correspondencia[1]);
      if (!coluna) colunaNaoEncontrada(correspondencia[1]);
      else aplicarAcao({ acao: "somar", coluna });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", coluna ? `Somei a coluna ${coluna}.` : "A coluna solicitada não foi encontrada.");
      return true;
    }

    correspondencia = textoDireto.match(/^(?:ordenar|ordene)\s+(?:a\s+planilha\s+)?(?:por|pela(?:\s+coluna)?)\s+(.+?)[.!?]*$/i);
    if (correspondencia) {
      const decrescente = /(?:\s|,)(?:em\s+ordem\s+)?(?:decrescente|desc)\s*[.!?]*$/i.test(correspondencia[1]);
      const nomeColuna = correspondencia[1].replace(/(?:\s|,)(?:em\s+ordem\s+)?(?:crescente|decrescente|asc|desc)\s*[.!?]*$/i, "").trim();
      const coluna = encontrarColuna(nomeColuna);
      if (!coluna) colunaNaoEncontrada(nomeColuna);
      else aplicarAcao({ acao: "ordenar", coluna, ordem: decrescente ? "desc" : "asc" });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", coluna ? `Ordenei por ${coluna}.` : "A coluna solicitada não foi encontrada.");
      return true;
    }

    correspondencia = textoDireto.match(/^(?:filtrar|filtre)\s+(?:onde\s+|a\s+coluna\s+)?(.+?)\s+(?:é|e|contém|contem|=)\s+(.+?)[.!?]*$/i);
    if (correspondencia) {
      const coluna = encontrarColuna(correspondencia[1]);
      if (!coluna) colunaNaoEncontrada(correspondencia[1]);
      else aplicarAcao({ acao: "filtrar", coluna, valor: correspondencia[2].trim() });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", coluna ? `Filtrei a coluna ${coluna}.` : "A coluna solicitada não foi encontrada.");
      return true;
    }

    correspondencia = textoDireto.match(/^(?:renomear|renomeie)\s+(?:a\s+)?coluna\s+(.+?)\s+para\s+(.+?)[.!?]*$/i);
    if (correspondencia) {
      const coluna = encontrarColuna(correspondencia[1]);
      if (!coluna) colunaNaoEncontrada(correspondencia[1]);
      else {
        acao = { acao: "renomear", coluna, novoNome: correspondencia[2].trim() };
        if (await solicitarConfirmacao([acao])) aplicarAcao(acao);
      }
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", coluna ? `Pedido de renomeação da coluna ${coluna}.` : "A coluna solicitada não foi encontrada.");
      return true;
    }

    correspondencia = textoDireto.match(/^(?:remover|remova|excluir|exclua)\s+(?:a\s+)?coluna\s+(.+?)[.!?]*$/i);
    if (correspondencia) {
      const coluna = encontrarColuna(correspondencia[1]);
      if (!coluna) colunaNaoEncontrada(correspondencia[1]);
      else {
        acao = { acao: "remover", coluna };
        if (await solicitarConfirmacao([acao])) aplicarAcao(acao);
      }
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", coluna ? `Pedido de remoção da coluna ${coluna}.` : "A coluna solicitada não foi encontrada.");
      return true;
    }

    if (/^(?:criar|crie|gerar|gere)\s+(?:um\s+)?gr[aá]fico\s+de\s+pizza\b/i.test(textoDireto)) {
      const colunasPizza = colunas.filter(coluna => simples.includes(
        coluna.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      ));
      if (colunasPizza.length < 2) adicionarMensagem("bot", "Informe pelo menos duas colunas numéricas para o gráfico de pizza.");
      else aplicarAcao({ acao: "criar_grafico", coluna: colunasPizza[0], colunas: colunasPizza, tipoGrafico: "pizza" });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", "Processei o pedido de gráfico de pizza.");
      return true;
    }

    correspondencia = textoDireto.match(/^(?:criar|crie|gerar|gere)\s+(?:um\s+)?gr[aá]fico(?:\s+de\s+(barras|linha))?\s+de\s+(.+?)(?:\s+por\s+(.+?))?[.!?]*$/i);
    if (correspondencia) {
      const coluna = encontrarColuna(correspondencia[2]);
      const colunaCategoria = correspondencia[3] ? encontrarColuna(correspondencia[3]) : null;
      if (!coluna) colunaNaoEncontrada(correspondencia[2]);
      else if (correspondencia[3] && !colunaCategoria) colunaNaoEncontrada(correspondencia[3]);
      else aplicarAcao({ acao: "criar_grafico", coluna, colunaCategoria, tipoGrafico: correspondencia[1] || "barras" });
      registrarHistorico("usuario", texto);
      registrarHistorico("assistente", coluna ? `Criei um gráfico usando ${coluna}.` : "A coluna solicitada não foi encontrada.");
      return true;
    }

    return false;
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
    if (operacao.acao === "somar") return `Somar os valores da coluna “${operacao.coluna}”`;
    if (operacao.acao === "criar_grafico") {
      const nomes = Array.isArray(operacao.colunas) && operacao.colunas.length ? operacao.colunas.join(", ") : operacao.coluna;
      return `Criar gráfico de ${operacao.tipoGrafico || "barras"} com “${nomes}”`;
    }
    if (operacao.acao === "resetar") return "Restaurar os dados originais da planilha";
    if (operacao.acao === "baixar") return "Baixar a planilha atual em CSV";
    return "Operação desconhecida";
  }

  function solicitarConfirmacao(operacoes) {
    confirmacaoPendente = true;
    atualizarControlesChat();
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
        confirmacaoPendente = false;
        atualizarControlesChat();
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

    const nomeAcao = String(acao.acao).trim().toLowerCase().replace(/[ -]+/g, "_");

    if (nomeAcao === "erro") {
      adicionarMensagem("bot", escapeHTML(acao.motivo || "O pedido não pôde ser executado."));
      return;
    }

    if (nomeAcao === "resetar") {
      colunas = [...colunasOriginais];
      dadosAtuais = dadosOriginais.map(linha => ({ ...linha }));
      renderizarTabela(dadosAtuais);
      adicionarMensagem("bot", "Pronto, restaurei os dados originais da planilha.");
      return;
    }

    if (nomeAcao === "baixar") {
      baixarCSV();
      adicionarMensagem("bot", "Preparei o download da planilha atual em CSV.");
      return;
    }

    const coluna = encontrarColuna(acao.coluna);
    if (!coluna) {
      colunaNaoEncontrada(acao.coluna || "");
      return;
    }

    switch (nomeAcao) {
      case "ordenar": {
        const decrescente = acao.ordem === "desc";
        dadosAtuais = [...dadosAtuais].sort((a, b) => {
          const na = parseFloat(a[coluna]), nb = parseFloat(b[coluna]);
          const cmp = (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a[coluna]).localeCompare(String(b[coluna]));
          return decrescente ? -cmp : cmp;
        });
        renderizarTabela(dadosAtuais);
        adicionarMensagem("bot", `Ordenado por <strong>${escapeHTML(coluna)}</strong>${decrescente ? " (decrescente)" : ""}.`);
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
        adicionarMensagem("bot", `Filtrado: <strong>${escapeHTML(coluna)}</strong> contém "${escapeHTML(acao.valor)}" — ${dadosAtuais.length} linha(s).`);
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
        adicionarMensagem("bot", `Coluna renomeada de <strong>${escapeHTML(coluna)}</strong> para <strong>${escapeHTML(novoNome)}</strong>.`);
        break;
      }
      case "remover": {
        colunas = colunas.filter(c => c !== coluna);
        dadosAtuais = dadosAtuais.map(({ [coluna]: _fora, ...resto }) => resto);
        renderizarTabela(dadosAtuais);
        adicionarMensagem("bot", `Coluna <strong>${escapeHTML(coluna)}</strong> removida.`);
        break;
      }
      case "somar": {
        if (/\b(?:data|date)\b/.test(normalizarTexto(coluna))) {
          adicionarMensagem("bot", `A coluna <strong>${escapeHTML(coluna)}</strong> representa datas e não deve ser somada. Posso analisar o período, ordenar as datas ou criar outro cálculo com uma coluna numérica.`);
          return;
        }
        const valores = dadosAtuais.map(linha => numeroDaCelula(linha[coluna])).filter(Number.isFinite);
        if (!valores.length) {
          adicionarMensagem("bot", `A coluna <strong>${escapeHTML(coluna)}</strong> não possui valores numéricos para somar.`);
          return;
        }
        const total = valores.reduce((soma, valor) => soma + valor, 0);
        adicionarMensagem("bot", `Soma de <strong>${escapeHTML(coluna)}</strong>: <strong>${formatarNumero(total)}</strong> (${valores.length} valor(es) numérico(s)).`);
        break;
      }
      case "criar_grafico": {
        if (acao.tipoGrafico === "pizza") {
          const colunasPizza = (Array.isArray(acao.colunas) ? acao.colunas : [acao.coluna])
            .map(encontrarColuna)
            .filter(Boolean);
          if (colunasPizza.length < 2) {
            adicionarMensagem("bot", "O gráfico de pizza precisa de pelo menos duas colunas numéricas válidas.");
            return;
          }
          criarGraficoPizza(colunasPizza);
          break;
        }
        const colunaCategoria = acao.colunaCategoria ? encontrarColuna(acao.colunaCategoria) : null;
        if (acao.colunaCategoria && !colunaCategoria) {
          colunaNaoEncontrada(acao.colunaCategoria);
          return;
        }
        criarGrafico(coluna, colunaCategoria, acao.tipoGrafico || "barras");
        break;
      }
      default:
        adicionarMensagem("bot", `Não sei executar a ação "${escapeHTML(nomeAcao)}" ainda.`);
    }
  }

  function analisarDados() {
    if (!dadosAtuais.length) {
      adicionarMensagem("bot", "Não há linhas disponíveis para analisar.");
      return;
    }

    const observacoes = [`A planilha atual possui <strong>${dadosAtuais.length}</strong> linha(s) e <strong>${colunas.length}</strong> coluna(s).`];
    const colunasNumericas = [];
    const colunasData = [];
    const colunasIdentificador = [];
    colunas.forEach(coluna => {
      const nomeNormalizado = normalizarTexto(coluna);
      if (/\b(?:data|date)\b/.test(nomeNormalizado)) {
        const datas = dadosAtuais.map(linha => dataDaCelula(linha[coluna])).filter(Boolean);
        if (datas.length >= Math.ceil(dadosAtuais.length * 0.5)) colunasData.push({ coluna, datas });
        return;
      }
      if (/^(?:id|codigo)\b|\bidentificador\b/.test(nomeNormalizado)) {
        const valores = dadosAtuais.map(linha => String(linha[coluna] ?? "").trim()).filter(Boolean);
        colunasIdentificador.push({ coluna, valores });
        return;
      }
      const valores = dadosAtuais.map(linha => numeroDaCelula(linha[coluna])).filter(Number.isFinite);
      if (valores.length >= Math.ceil(dadosAtuais.length * 0.5)) colunasNumericas.push({ coluna, valores });
    });

    colunasData.slice(0, 2).forEach(({ coluna, datas }) => {
      const tempos = datas.map(data => data.getTime());
      const inicio = new Date(Math.min(...tempos)).toLocaleDateString("pt-BR", { timeZone: "UTC" });
      const fim = new Date(Math.max(...tempos)).toLocaleDateString("pt-BR", { timeZone: "UTC" });
      observacoes.push(`<strong>${escapeHTML(coluna)}</strong>: período entre ${inicio} e ${fim}.`);
    });

    colunasIdentificador.slice(0, 2).forEach(({ coluna, valores }) => {
      observacoes.push(`<strong>${escapeHTML(coluna)}</strong>: identificador com ${new Set(valores).size} valor(es) distinto(s) em ${valores.length} registro(s).`);
    });

    colunasNumericas.slice(0, 3).forEach(({ coluna, valores }) => {
      const soma = valores.reduce((total, valor) => total + valor, 0);
      observacoes.push(`<strong>${escapeHTML(coluna)}</strong>: média ${formatarNumero(soma / valores.length)}, mínimo ${formatarNumero(Math.min(...valores))} e máximo ${formatarNumero(Math.max(...valores))}.`);
    });

    const naoTextuais = new Set([...colunasNumericas, ...colunasData, ...colunasIdentificador].map(item => item.coluna));
    colunas.filter(coluna => !naoTextuais.has(coluna)).slice(0, 2).forEach(coluna => {
      const frequencias = new Map();
      dadosAtuais.forEach(linha => {
        const valor = String(linha[coluna] ?? "").trim();
        if (valor) frequencias.set(valor, (frequencias.get(valor) || 0) + 1);
      });
      const maisFrequente = [...frequencias.entries()].sort((a, b) => b[1] - a[1])[0];
      if (maisFrequente) observacoes.push(`<strong>${escapeHTML(coluna)}</strong>: ${frequencias.size} valor(es) distinto(s); o mais frequente é “${escapeHTML(maisFrequente[0])}” (${maisFrequente[1]} ocorrência(s)).`);
    });

    adicionarMensagem("bot", `Análise dos dados atualmente exibidos:<ul>${observacoes.map(item => `<li>${item}</li>`).join("")}</ul>`);
    registrarHistorico("assistente", "Apresentei uma análise estatística dos dados atualmente exibidos.");
  }

  function numeroDaCelula(valor) {
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : NaN;
    let texto = String(valor ?? "").trim().replace(/^(?:R\$|US\$|\$|€|£)\s*/i, "").replace(/\s/g, "");
    if (/[A-Za-zÀ-ÿ]/.test(texto)) return NaN;
    texto = texto.replace(/[^0-9,.-]/g, "");
    if (!texto) return NaN;
    const ultimaVirgula = texto.lastIndexOf(",");
    const ultimoPonto = texto.lastIndexOf(".");
    if (ultimaVirgula > ultimoPonto) texto = texto.replace(/\./g, "").replace(",", ".");
    else if (ultimoPonto > ultimaVirgula && ultimaVirgula >= 0) texto = texto.replace(/,/g, "");
    return Number(texto);
  }

  function dataDaCelula(valor) {
    if (valor instanceof Date && Number.isFinite(valor.getTime())) return valor;
    if (typeof valor === "number" && Number.isFinite(valor) && valor > 0 && valor < 2958466) {
      return new Date(Date.UTC(1899, 11, 30) + Math.round(valor * 86400000));
    }
    const texto = String(valor ?? "").trim();
    if (!texto || /^\d+(?:[.,]\d+)?$/.test(texto)) return null;
    const data = new Date(texto);
    return Number.isFinite(data.getTime()) ? data : null;
  }

  function formatarNumero(valor) {
    return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(valor);
  }

  function criarGrafico(colunaValor, colunaCategoria, tipoGrafico) {
    const agrupados = new Map();
    dadosAtuais.forEach((linha, indice) => {
      const valor = numeroDaCelula(linha[colunaValor]);
      if (!Number.isFinite(valor)) return;
      const rotulo = colunaCategoria ? String(linha[colunaCategoria] ?? "Sem categoria") : String(indice + 1);
      agrupados.set(rotulo, (agrupados.get(rotulo) || 0) + valor);
    });
    const pontos = [...agrupados.entries()].slice(0, 20).map(([rotulo, valor]) => ({ rotulo, valor }));
    if (!pontos.length) {
      adicionarMensagem("bot", `Não encontrei valores numéricos em <strong>${escapeHTML(colunaValor)}</strong> para criar o gráfico.`);
      return;
    }

    const titulo = `${colunaValor}${colunaCategoria ? ` por ${colunaCategoria}` : ""}`;
    const mensagem = adicionarMensagem("bot", `Gráfico de <strong>${escapeHTML(titulo)}</strong>${agrupados.size > 20 ? " — exibindo os primeiros 20 grupos" : ""}.`);
    const canvas = document.createElement("canvas");
    canvas.className = "chart-canvas";
    canvas.width = 760;
    canvas.height = 380;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Gráfico de ${titulo}`);
    mensagem.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const margem = { topo: 36, direita: 24, baixo: 92, esquerda: 72 };
    const largura = canvas.width - margem.esquerda - margem.direita;
    const altura = canvas.height - margem.topo - margem.baixo;
    const minimo = Math.min(0, ...pontos.map(p => p.valor));
    const maximo = Math.max(0, ...pontos.map(p => p.valor));
    const intervalo = maximo - minimo || 1;
    const y = valor => margem.topo + (maximo - valor) / intervalo * altura;
    const baseY = y(0);

    ctx.font = "12px sans-serif";
    ctx.strokeStyle = "#aab5a3";
    ctx.fillStyle = "#273327";
    ctx.beginPath();
    ctx.moveTo(margem.esquerda, margem.topo);
    ctx.lineTo(margem.esquerda, margem.topo + altura);
    ctx.lineTo(margem.esquerda + largura, margem.topo + altura);
    ctx.stroke();

    const passo = largura / pontos.length;
    if (tipoGrafico === "linha") {
      ctx.strokeStyle = "#31588a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      pontos.forEach((ponto, indice) => {
        const px = margem.esquerda + passo * (indice + 0.5);
        const py = y(ponto.valor);
        if (indice === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else {
      ctx.fillStyle = "#31588a";
      pontos.forEach((ponto, indice) => {
        const px = margem.esquerda + passo * indice + passo * 0.15;
        const py = y(ponto.valor);
        ctx.fillRect(px, Math.min(py, baseY), passo * 0.7, Math.abs(baseY - py));
      });
    }

    ctx.fillStyle = "#273327";
    pontos.forEach((ponto, indice) => {
      const px = margem.esquerda + passo * (indice + 0.5);
      ctx.save();
      ctx.translate(px, margem.topo + altura + 10);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText(ponto.rotulo.slice(0, 18), 0, 0);
      ctx.restore();
    });
  }

  function criarGraficoPizza(colunasValores) {
    const fatias = colunasValores.slice(0, 12).map(coluna => {
      const total = dadosAtuais
        .map(linha => numeroDaCelula(linha[coluna]))
        .filter(Number.isFinite)
        .reduce((soma, valor) => soma + valor, 0);
      return { rotulo: coluna, valor: total };
    }).filter(fatia => fatia.valor > 0);

    if (fatias.length < 2) {
      adicionarMensagem("bot", "Não encontrei valores positivos em pelo menos duas colunas para criar o gráfico de pizza.");
      return;
    }

    const totalGeral = fatias.reduce((soma, fatia) => soma + fatia.valor, 0);
    const mensagem = adicionarMensagem("bot", `Gráfico de pizza comparando <strong>${fatias.map(fatia => escapeHTML(fatia.rotulo)).join(", ")}</strong>.`);
    const canvas = document.createElement("canvas");
    canvas.className = "chart-canvas";
    canvas.width = 760;
    canvas.height = 420;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Gráfico de pizza de ${fatias.map(fatia => fatia.rotulo).join(", ")}`);
    mensagem.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const cores = ["#31588a", "#6f8f5e", "#c07b43", "#8b5d8f", "#d2ae3f", "#4f918d", "#b85f68", "#65748b", "#8a704d", "#557a46", "#9b6b45", "#566a9a"];
    const centroX = 220;
    const centroY = 210;
    const raio = 150;
    let angulo = -Math.PI / 2;

    fatias.forEach((fatia, indice) => {
      const tamanho = fatia.valor / totalGeral * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(centroX, centroY);
      ctx.arc(centroX, centroY, raio, angulo, angulo + tamanho);
      ctx.closePath();
      ctx.fillStyle = cores[indice % cores.length];
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      angulo += tamanho;
    });

    ctx.font = "14px sans-serif";
    ctx.textBaseline = "middle";
    fatias.forEach((fatia, indice) => {
      const y = 48 + indice * 28;
      ctx.fillStyle = cores[indice % cores.length];
      ctx.fillRect(420, y - 8, 16, 16);
      ctx.fillStyle = "#273327";
      const percentual = fatia.valor / totalGeral * 100;
      ctx.fillText(`${fatia.rotulo}: ${formatarNumero(fatia.valor)} (${percentual.toFixed(1)}%)`, 446, y);
    });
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
    const alvo = normalizarTexto(nomeAproximado);
    if (!alvo) return undefined;
    const exata = colunas.find(c => normalizarTexto(c) === alvo);
    if (exata) return exata;
    const parciais = colunas.filter(c => normalizarTexto(c).includes(alvo));
    return parciais.length === 1 ? parciais[0] : undefined;
  }

  function colunaNaoEncontrada(nome) {
    const alvo = normalizarTexto(nome);
    const parciais = alvo ? colunas.filter(c => normalizarTexto(c).includes(alvo)) : [];
    const detalhe = parciais.length > 1
      ? `O nome é ambíguo e corresponde a: ${parciais.map(escapeHTML).join(", ")}. Informe o nome completo.`
      : `Colunas disponíveis: ${colunas.map(escapeHTML).join(", ")}.`;
    adicionarMensagem("bot", `Não encontrei uma única coluna para “${escapeHTML(nome)}”. ${detalhe}`);
  }

  /* ---------- baixar o resultado atual como CSV ---------- */

  function baixarCSV() {
    if (!dadosAtuais.length) return;
    const prepararCelulaCSV = valor => {
      let texto = String(valor ?? "");
      if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
      return `"${texto.replaceAll('"', '""')}"`;
    };
    const linhas = [colunas.map(prepararCelulaCSV).join(",")];
    dadosAtuais.forEach(linha => {
      linhas.push(colunas.map(c => prepararCelulaCSV(linha[c])).join(","));
    });
    const blob = new Blob(["\uFEFF", linhas.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "site-ia-reorganizado.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
})();
