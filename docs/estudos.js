/* Dados de estudo do ENEM 2027 Timão.
   Guarda tentativas, caderno de erros, revisão espaçada de flashcards, rascunhos
   de redação e resultados de simulados no localStorage. Sem servidor. */
(() => {
  "use strict";

  const CHAVE = "enem2027:estudos:v1";
  const PASSOS_FLASH = [1, 3, 7, 15, 30];
  const PASSOS_ERRO = [2, 7, 30];
  const MAX_TENTATIVAS = 4000;

  function iso(data) {
    const d = data || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function hoje() {
    return iso(new Date());
  }

  function addDias(texto, dias) {
    const [ano, mes, dia] = String(texto).split("-").map(Number);
    const d = new Date(ano, mes - 1, dia + Number(dias || 0));
    return iso(d);
  }

  function numero(valor) {
    const n = Number(valor);
    return Number.isFinite(n) ? n : 0;
  }

  function padrao() {
    return { versao: 1, tentativas: [], erros: {}, flashcards: {}, redacoes: [], simulados: [] };
  }

  function normalizar(bruto) {
    const base = padrao();
    if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return base;
    return {
      versao: 1,
      tentativas: Array.isArray(bruto.tentativas) ? bruto.tentativas.filter((t) => t && Number.isFinite(Number(t.questaoId))) : [],
      erros: bruto.erros && typeof bruto.erros === "object" && !Array.isArray(bruto.erros) ? bruto.erros : {},
      flashcards: bruto.flashcards && typeof bruto.flashcards === "object" && !Array.isArray(bruto.flashcards) ? bruto.flashcards : {},
      redacoes: Array.isArray(bruto.redacoes) ? bruto.redacoes.filter((r) => r && r.id) : [],
      simulados: Array.isArray(bruto.simulados) ? bruto.simulados.filter((s) => s && s.id) : []
    };
  }

  function ler() {
    let bruto = null;
    try {
      bruto = JSON.parse(localStorage.getItem(CHAVE) || "null");
    } catch (_) {
      bruto = null;
    }
    return normalizar(bruto);
  }

  function mesclar(a, b) {
    const atual = normalizar(a);
    const novo = normalizar(b);

    const tentativas = new Map();
    for (const t of [...atual.tentativas, ...novo.tentativas]) {
      tentativas.set(`${t.questaoId}|${t.criadoEm}|${t.origem || ""}`, t);
    }
    const listaTentativas = [...tentativas.values()]
      .sort((x, y) => String(x.criadoEm).localeCompare(String(y.criadoEm)))
      .slice(-MAX_TENTATIVAS);

    const escolherRecente = (primeiro, segundo) => {
      if (!primeiro) return segundo;
      if (!segundo) return primeiro;
      return String(segundo.atualizado || "").localeCompare(String(primeiro.atualizado || "")) > 0 ? segundo : primeiro;
    };

    const erros = { ...atual.erros };
    for (const [chave, erro] of Object.entries(novo.erros)) {
      erros[chave] = escolherRecente(erros[chave], erro);
    }
    const flashcards = { ...atual.flashcards };
    for (const [chave, cartao] of Object.entries(novo.flashcards)) {
      flashcards[chave] = escolherRecente(flashcards[chave], cartao);
    }

    const redacoes = new Map(atual.redacoes.map((r) => [r.id, r]));
    for (const r of novo.redacoes) {
      const existente = redacoes.get(r.id);
      redacoes.set(r.id, escolherRecente(existente, r));
    }
    const simulados = new Map(atual.simulados.map((s) => [s.id, s]));
    for (const s of novo.simulados) simulados.set(s.id, s);

    return {
      versao: 1,
      tentativas: listaTentativas,
      erros,
      flashcards,
      redacoes: [...redacoes.values()].slice(0, 50),
      simulados: [...simulados.values()].sort((x, y) => String(y.data).localeCompare(String(x.data))).slice(0, 30)
    };
  }

  function salvar(dados) {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(dados));
      return true;
    } catch (_) {
      return false;
    }
  }

  function registrarTentativa(tentativa) {
    const dados = ler();
    dados.tentativas.push({
      questaoId: Number(tentativa.questaoId),
      codigo: tentativa.codigo || "",
      letra: tentativa.letra || "",
      correta: Boolean(tentativa.correta),
      materia: tentativa.materia || "",
      topico: tentativa.topico || "",
      origem: tentativa.origem || "treino",
      tempoSeg: Math.max(0, Math.round(numero(tentativa.tempoSeg))),
      criadoEm: new Date().toISOString()
    });
    if (dados.tentativas.length > MAX_TENTATIVAS) {
      dados.tentativas = dados.tentativas.slice(-MAX_TENTATIVAS);
    }
    salvar(dados);
  }

  function ultimasTentativas() {
    const mapa = new Map();
    for (const tentativa of ler().tentativas) {
      const anterior = mapa.get(tentativa.questaoId);
      if (!anterior || tentativa.criadoEm >= anterior.criadoEm) mapa.set(tentativa.questaoId, tentativa);
    }
    return mapa;
  }

  function resumoQuestoes() {
    const mapa = ultimasTentativas();
    let acertos = 0;
    for (const tentativa of mapa.values()) if (tentativa.correta) acertos += 1;
    return { respondidas: mapa.size, acertos };
  }

  function registrarErro(questaoId, codigo, letra) {
    const dados = ler();
    const chave = String(questaoId);
    const atual = dados.erros[chave] || {};
    dados.erros[chave] = {
      questaoId: Number(questaoId),
      codigo: codigo || atual.codigo || "",
      ultimaLetra: letra || "",
      erros: Math.max(0, numero(atual.erros)) + 1,
      etapa: 0,
      resolvido: false,
      proxima: addDias(hoje(), PASSOS_ERRO[0]),
      atualizado: new Date().toISOString()
    };
    salvar(dados);
    return dados.erros[chave];
  }

  function revisarErro(questaoId, acertou, letra) {
    const dados = ler();
    const chave = String(questaoId);
    const atual = dados.erros[chave];
    if (!atual) return null;
    if (!acertou) return registrarErro(questaoId, atual.codigo, letra);

    const etapa = Math.min(PASSOS_ERRO.length, Math.max(0, numero(atual.etapa)) + 1);
    const resolvido = etapa > PASSOS_ERRO.length - 1;
    dados.erros[chave] = {
      ...atual,
      ultimaLetra: letra || "",
      etapa,
      resolvido,
      proxima: resolvido ? null : addDias(hoje(), PASSOS_ERRO[etapa]),
      atualizado: new Date().toISOString()
    };
    salvar(dados);
    return dados.erros[chave];
  }

  function listarErros() {
    return Object.values(ler().erros)
      .filter((erro) => erro && Number.isFinite(Number(erro.questaoId)))
      .sort((a, b) => {
        if (a.resolvido !== b.resolvido) return a.resolvido ? 1 : -1;
        return String(a.proxima || "9999").localeCompare(String(b.proxima || "9999"));
      });
  }

  function resumoErros() {
    const erros = listarErros();
    const pendentes = erros.filter((erro) => !erro.resolvido);
    const vencidos = pendentes.filter((erro) => erro.proxima && erro.proxima <= hoje());
    return { total: erros.length, pendentes: pendentes.length, vencidos: vencidos.length };
  }

  function registrarFlash(codigo, nota) {
    if (!codigo) return null;
    const dados = ler();
    const atual = dados.flashcards[codigo] || {};
    let etapa = Math.max(0, Math.min(PASSOS_FLASH.length - 1, numero(atual.etapa)));
    let proxima = hoje();
    let acertos = Math.max(0, numero(atual.acertos));
    let erros = Math.max(0, numero(atual.erros));

    if (nota === "errei") {
      etapa = 0;
      proxima = addDias(hoje(), PASSOS_FLASH[0]);
      erros += 1;
    } else if (nota === "dificil") {
      proxima = addDias(hoje(), PASSOS_FLASH[etapa]);
    } else {
      etapa = Math.min(PASSOS_FLASH.length - 1, etapa + 1);
      proxima = addDias(hoje(), PASSOS_FLASH[etapa]);
      acertos += 1;
    }

    dados.flashcards[codigo] = {
      etapa,
      proxima,
      acertos,
      erros,
      atualizado: new Date().toISOString()
    };
    salvar(dados);
    return dados.flashcards[codigo];
  }

  function flashPendentes(cartoes) {
    const dados = ler();
    const lista = (cartoes || []).filter((cartao) => cartao && cartao.codigo);
    return lista.filter((cartao) => {
      const estado = dados.flashcards[cartao.codigo];
      return !estado || !estado.proxima || estado.proxima <= hoje();
    });
  }

  function resumoFlash(cartoes) {
    const dados = ler();
    const lista = (cartoes || []).filter((cartao) => cartao && cartao.codigo);
    const pendentes = flashPendentes(lista);
    const estudados = lista.filter((cartao) => dados.flashcards[cartao.codigo]).length;
    return { total: lista.length, pendentes: pendentes.length, estudados };
  }

  function salvarRedacao(rascunho) {
    const dados = ler();
    const id = rascunho.id || `red-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const agora = new Date().toISOString();
    const registro = {
      id,
      titulo: String(rascunho.titulo || "Redação sem título").slice(0, 120),
      tema: String(rascunho.tema || "").slice(0, 300),
      texto: String(rascunho.texto || ""),
      checklist: Array.isArray(rascunho.checklist) ? rascunho.checklist.map(Number).filter((n) => n >= 1 && n <= 5) : [],
      criadoEm: rascunho.criadoEm || agora,
      atualizadoEm: agora
    };
    const indice = dados.redacoes.findIndex((r) => r.id === id);
    if (indice >= 0) dados.redacoes[indice] = registro;
    else dados.redacoes.unshift(registro);
    if (dados.redacoes.length > 50) dados.redacoes = dados.redacoes.slice(0, 50);
    salvar(dados);
    return registro;
  }

  function listarRedacoes() {
    return ler().redacoes.slice().sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)));
  }

  function excluirRedacao(id) {
    const dados = ler();
    dados.redacoes = dados.redacoes.filter((r) => r.id !== id);
    salvar(dados);
  }

  function salvarSimulado(resultado) {
    const dados = ler();
    const registro = {
      id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      data: new Date().toISOString(),
      total: Math.max(0, numero(resultado.total)),
      acertos: Math.max(0, numero(resultado.acertos)),
      tempoSeg: Math.max(0, Math.round(numero(resultado.tempoSeg))),
      porMateria: resultado.porMateria || {},
      questoes: Array.isArray(resultado.questoes) ? resultado.questoes : []
    };
    dados.simulados.unshift(registro);
    if (dados.simulados.length > 30) dados.simulados = dados.simulados.slice(0, 30);
    salvar(dados);
    return registro;
  }

  function listarSimulados() {
    return ler().simulados.slice();
  }

  function dataDe(texto) {
    const d = new Date(texto);
    return Number.isNaN(d.getTime()) ? "" : iso(d);
  }

  function questoesHoje() {
    return ler().tentativas.filter((t) => dataDe(t.criadoEm) === hoje()).length;
  }

  function sequencia() {
    const dados = ler();
    const dias = new Set();
    for (const t of dados.tentativas) {
      const dia = dataDe(t.criadoEm);
      if (dia) dias.add(dia);
    }
    for (const s of dados.simulados) {
      const dia = dataDe(s.data);
      if (dia) dias.add(dia);
    }
    let cursor = hoje();
    if (!dias.has(cursor)) cursor = addDias(cursor, -1);
    let total = 0;
    while (dias.has(cursor) && total < 3650) {
      total += 1;
      cursor = addDias(cursor, -1);
    }
    return total;
  }

  function desempenho(materias) {
    const mapa = ultimasTentativas();
    const areaPorMateria = new Map((materias || []).map((m) => [m.nome, m.area]));
    const porArea = {};
    let acertos = 0;
    for (const tentativa of mapa.values()) {
      const area = areaPorMateria.get(tentativa.materia) || tentativa.materia || "Outras";
      if (!porArea[area]) porArea[area] = { total: 0, acertos: 0 };
      porArea[area].total += 1;
      if (tentativa.correta) {
        porArea[area].acertos += 1;
        acertos += 1;
      }
    }
    const areas = Object.entries(porArea)
      .map(([area, dados]) => ({
        area,
        total: dados.total,
        acertos: dados.acertos,
        percentual: dados.total ? Math.round((dados.acertos / dados.total) * 100) : 0
      }))
      .sort((a, b) => b.total - a.total);
    return {
      respondidas: mapa.size,
      acertos,
      percentual: mapa.size ? Math.round((acertos / mapa.size) * 100) : 0,
      areas,
      sequencia: sequencia(),
      questoesHoje: questoesHoje()
    };
  }

  window.Estudos = {
    CHAVE,
    hoje,
    addDias,
    ler,
    normalizar,
    mesclar,
    salvar,
    registrarTentativa,
    ultimasTentativas,
    resumoQuestoes,
    registrarErro,
    revisarErro,
    listarErros,
    resumoErros,
    registrarFlash,
    flashPendentes,
    resumoFlash,
    salvarRedacao,
    listarRedacoes,
    excluirRedacao,
    salvarSimulado,
    listarSimulados,
    questoesHoje,
    sequencia,
    desempenho
  };
})();
