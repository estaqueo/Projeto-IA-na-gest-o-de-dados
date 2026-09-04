(function disponibilizarInterpretador(raiz, fabrica) {
  const api = fabrica();
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.SITEIAInterpretador = api;
})(typeof globalThis !== "undefined" ? globalThis : window, () => {
  const padraoAcao = /\b(?:resetar|restaurar|baixar|download|analisar|analise|resumir|resuma|somar|some|ordenar|ordene|filtrar|filtre|renomear|renomeie|remover|remova|excluir|exclua|criar|crie|gerar|gere)\b/gi;

  function prepararComandoDireto(valor) {
    const texto = String(valor || "").trim();
    const ocorrencias = [...texto.matchAll(padraoAcao)];

    // Mais de uma ação deve continuar sendo interpretada pela IA, que consegue
    // devolver uma sequência estruturada de operações.
    if (ocorrencias.length !== 1) return { textoDireto: texto, encontrouAcaoUnica: false };

    const ocorrencia = ocorrencias[0];
    const prefixo = texto.slice(0, ocorrencia.index).trim();
    const prefixoNormalizado = prefixo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const introducaoDePedido = /\b(?:quero|queo|gostaria|poderia|preciso|desejo|pode|favor|ajud)\w*\b/.test(prefixoNormalizado);
    const negacao = /\b(?:nao|nunca|evite)\b/.test(prefixoNormalizado);
    const pedidoDeExplicacao = /\b(?:como|explique|explicar|ensine|ensinar|significa)\b/.test(prefixoNormalizado);

    if (prefixo && (!introducaoDePedido || negacao || pedidoDeExplicacao || prefixo.length > 100)) {
      return { textoDireto: texto, encontrouAcaoUnica: false };
    }

    return { textoDireto: texto.slice(ocorrencia.index).trim(), encontrouAcaoUnica: true };
  }

  return { prepararComandoDireto };
});
