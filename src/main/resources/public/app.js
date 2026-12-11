(() => {
  "use strict";

  const estado = {
    dashboard: null,
    materias: [],
    topicos: [],
    questoes: [],
    repertorios: [],
    temas: [],
    competencias: [],
    config: null,
    materiaAtiva: "",
    detalheTopico: null,
    filtros: { materia: "", dificuldade: "", banca: "", busca: "" },
    respostas: new Map(),
    acertos: 0,
    respondidas: 0,
    filtroSituacao: "",
    flashcards: [],
    flashFila: [],
    flashIndice: 0,
    flashRevelado: false,
    simulado: null,
    timerSimulado: null,
    redacaoAtual: null,
    redacaoTimer: null,
    abaRedacao: "competencias",
    calendario: null,
    cronograma: null,
    mesCalendario: "",
    aulasAbertas: new Set(),
    view: "painel"
  };

  const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
  const $$ = (seletor, raiz = document) => Array.from(raiz.querySelectorAll(seletor));
  const BackupCore = window.BackupCore;
  const Estudos = window.Estudos;

  function normalizarBusca(valor) {
    return String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function escapar(valor) {
    return String(valor ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(caminho, opcoes = {}) {
    if (typeof window.apiOffline === "function") {
      return window.apiOffline(caminho, opcoes);
    }
    const resposta = await fetch(caminho, {
      headers: { "Content-Type": "application/json" },
      ...opcoes
    });
    if (!resposta.ok) {
      let mensagem = "Erro ao falar com o servidor.";
      try {
        const corpo = await resposta.json();
        if (corpo && corpo.erro) mensagem = corpo.erro;
      } catch (_) {
        /* resposta sem JSON */
      }
      throw new Error(mensagem);
    }
    return resposta.json();
  }

  function formatarData(iso) {
    if (!iso) return "";
    const [ano, mes, dia] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("pt-BR", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date(ano, mes - 1, dia));
  }

  function percentual(parte, total) {
    if (!total) return 0;
    return Math.max(0, Math.min(100, Math.round((parte / total) * 100)));
  }

  function rotuloDificuldade(valor) {
    return { facil: "Fácil", medio: "Médio", dificil: "Difícil" }[valor] || valor;
  }

  function classeDificuldade(valor) {
    return valor === "dificil" ? "vermelho" : valor === "facil" ? "verde" : "";
  }

  // ------------------------------------------------------------ markdown

  function inline(texto) {
    return escapar(texto)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`(.+?)`/g, "<code>$1</code>");
  }

  function markdown(texto) {
    if (!texto) return "";
    const linhas = String(texto).replace(/\r\n/g, "\n").split("\n");
    const saida = [];
    const paragrafo = [];
    let lista = null;
    let i = 0;

    const fecharParagrafo = () => {
      if (paragrafo.length) {
        saida.push(`<p>${inline(paragrafo.join(" "))}</p>`);
        paragrafo.length = 0;
      }
    };
    const fecharLista = () => {
      if (lista) {
        saida.push(`</${lista}>`);
        lista = null;
      }
    };
    const fecharBlocos = () => {
      fecharParagrafo();
      fecharLista();
    };

    while (i < linhas.length) {
      const linha = linhas[i].trim();

      if (!linha) {
        fecharBlocos();
        i += 1;
        continue;
      }

      if (linha.startsWith("|")) {
        fecharBlocos();
        const bloco = [];
        while (i < linhas.length && linhas[i].trim().startsWith("|")) {
          bloco.push(linhas[i].trim());
          i += 1;
        }
        const uteis = bloco.filter((l) => !/^\|[\s:|-]+\|$/.test(l));
        const celulas = uteis.map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
        if (celulas.length) {
          const cabecalho = celulas[0];
          const corpo = celulas.slice(1);
          saida.push(
            '<div class="tabela-rolagem"><table><thead><tr>' +
              cabecalho.map((c) => `<th>${inline(c)}</th>`).join("") +
              "</tr></thead><tbody>" +
              corpo
                .map((linhaTabela) => "<tr>" + linhaTabela.map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>")
                .join("") +
              "</tbody></table></div>"
          );
        }
        continue;
      }

      if (linha.startsWith("### ")) {
        fecharBlocos();
        saida.push(`<h3>${inline(linha.slice(4))}</h3>`);
        i += 1;
        continue;
      }
      if (linha.startsWith("## ")) {
        fecharBlocos();
        saida.push(`<h2>${inline(linha.slice(3))}</h2>`);
        i += 1;
        continue;
      }
      if (linha.startsWith("# ")) {
        fecharBlocos();
        saida.push(`<h2>${inline(linha.slice(2))}</h2>`);
        i += 1;
        continue;
      }
      if (linha === "---") {
        fecharBlocos();
        saida.push("<hr>");
        i += 1;
        continue;
      }
      if (linha.startsWith("> ")) {
        fecharBlocos();
        const citacao = [];
        while (i < linhas.length && linhas[i].trim().startsWith("> ")) {
          citacao.push(linhas[i].trim().slice(2));
          i += 1;
        }
        saida.push(`<blockquote>${inline(citacao.join(" "))}</blockquote>`);
        continue;
      }

      const ordenado = linha.match(/^(\d+)\.\s+(.*)$/);
      if (linha.startsWith("- ") || ordenado) {
        fecharParagrafo();
        const tipo = ordenado ? "ol" : "ul";
        if (lista !== tipo) {
          fecharLista();
          lista = tipo;
          saida.push(`<${tipo}>`);
        }
        saida.push(`<li>${inline(ordenado ? ordenado[2] : linha.slice(2))}</li>`);
        i += 1;
        continue;
      }

      fecharLista();
      paragrafo.push(linha);
      i += 1;
    }

    fecharBlocos();
    return saida.join("");
  }

  // ------------------------------------------------------------- eventos

  function ligarEventos() {
    document.addEventListener("click", (evento) => {
      const concluir = evento.target.closest("[data-concluir-aula]");
      if (concluir) {
        evento.preventDefault();
        alternarAula(Number(concluir.dataset.concluirAula));
        return;
      }

      const sessao = evento.target.closest("[data-sessao]");
      if (sessao) {
        evento.preventDefault();
        registrarMinutos(Number(sessao.dataset.sessao));
        return;
      }

      const baixar = evento.target.closest("[data-baixar-backup]");
      if (baixar) {
        evento.preventDefault();
        baixarBackup();
        return;
      }

      const importar = evento.target.closest("[data-importar-backup]");
      if (importar) {
        evento.preventDefault();
        const entrada = $("#arquivo-backup");
        if (entrada) {
          entrada.value = "";
          entrada.click();
        }
        return;
      }

      const adiar = evento.target.closest("[data-backup-depois]");
      if (adiar) {
        evento.preventDefault();
        adiarBackup();
        return;
      }

      const mesclarBackup = evento.target.closest("[data-backup-mesclar]");
      if (mesclarBackup) {
        evento.preventDefault();
        aplicarBackupPendente("mesclar");
        return;
      }

      const substituirBackup = evento.target.closest("[data-backup-substituir]");
      if (substituirBackup) {
        evento.preventDefault();
        aplicarBackupPendente("substituir");
        return;
      }

      const cancelarBackup = evento.target.closest("[data-backup-cancelar]");
      if (cancelarBackup) {
        evento.preventDefault();
        cancelarPreviaBackup();
        return;
      }

      const mes = evento.target.closest("[data-mes]");
      if (mes) {
        evento.preventDefault();
        if (mes.dataset.mes === "hoje") {
          carregarCalendario(estado.dashboard.hoje.slice(0, 7));
        } else {
          const [ano, numeroMes] = estado.mesCalendario.split("-").map(Number);
          carregarCalendario(novoMes(ano, numeroMes, mes.dataset.mes === "proximo" ? 1 : -1));
        }
        return;
      }

      const treinar = evento.target.closest("[data-treinar-materia]");
      if (treinar) {
        evento.preventDefault();
        estado.filtros.materia = treinar.dataset.treinarMateria || "";
        mostrarView("questoes");
        renderQuestoes();
        return;
      }

      const view = evento.target.closest("[data-view]");
      if (view) {
        evento.preventDefault();
        mostrarView(view.dataset.view);
        return;
      }

      const materia = evento.target.closest("[data-materia]");
      if (materia) {
        evento.preventDefault();
        irParaMateria(materia.dataset.materia);
        return;
      }

      const topico = evento.target.closest("[data-topico]");
      if (topico) {
        evento.preventDefault();
        abrirTopico(topico.dataset.topico);
        return;
      }

      const filtroMateria = evento.target.closest("[data-filtro-materia]");
      if (filtroMateria) {
        estado.materiaAtiva = filtroMateria.dataset.filtroMateria;
        estado.detalheTopico = null;
        renderTrilhas();
        return;
      }

      if (evento.target.closest("[data-voltar-trilhas]")) {
        estado.detalheTopico = null;
        renderConteudoTrilhas();
        return;
      }

      const alternativa = evento.target.closest("[data-questao]");
      if (alternativa) {
        responder(
          Number(alternativa.dataset.questao),
          alternativa.dataset.letra
        );
        return;
      }

      const erroLetra = evento.target.closest("[data-erro-questao]");
      if (erroLetra) {
        responderErro(Number(erroLetra.dataset.erroQuestao), erroLetra.dataset.letra);
        return;
      }

      const simuladoQuestao = evento.target.closest("[data-simulado-questao]");
      if (simuladoQuestao) {
        responderSimulado(Number(simuladoQuestao.dataset.simuladoQuestao), simuladoQuestao.dataset.letra);
        return;
      }

      const simuladoIniciar = evento.target.closest("[data-simulado-iniciar]");
      if (simuladoIniciar) {
        const tamanho = Number(($("#simulado-tamanho") || {}).value) || 20;
        const area = ($("#simulado-area") || {}).value || "";
        iniciarSimulado(tamanho, false, area);
        return;
      }

      const desafioRapido = evento.target.closest("[data-desafio-rapido]");
      if (desafioRapido) {
        iniciarSimulado(5, true);
        return;
      }

      const simuladoFinalizar = evento.target.closest("[data-simulado-finalizar]");
      if (simuladoFinalizar) {
        finalizarSimulado();
        return;
      }

      const simuladoSair = evento.target.closest("[data-simulado-sair]");
      if (simuladoSair) {
        sairSimulado();
        return;
      }

      const irErros = evento.target.closest("[data-ir-erros]");
      if (irErros) {
        mostrarView("revisao");
        renderRevisao();
        return;
      }

      const flashRevelar = evento.target.closest("[data-flash-revelar]");
      if (flashRevelar) {
        estado.flashRevelado = true;
        renderRevisao();
        return;
      }

      const flashNota = evento.target.closest("[data-flash-nota]");
      if (flashNota) {
        anotarFlash(flashNota.dataset.flashNota);
        return;
      }

      const salvarRedacao = evento.target.closest("[data-salvar-redacao]");
      if (salvarRedacao) {
        salvarRedacaoAtual(true);
        return;
      }

      const novaRedacao = evento.target.closest("[data-nova-redacao]");
      if (novaRedacao) {
        novaRedacaoAtual();
        return;
      }

      const excluirRedacaoAtual = evento.target.closest("[data-excluir-redacao]");
      if (excluirRedacaoAtual) {
        excluirRascunhoAtual();
        return;
      }

      const abrirRedacao = evento.target.closest("[data-abrir-redacao]");
      if (abrirRedacao) {
        abrirRascunho(abrirRedacao.dataset.abrirRedacao);
        return;
      }

      const apagarRedacao = evento.target.closest("[data-apagar-redacao]");
      if (apagarRedacao) {
        apagarRascunho(apagarRedacao.dataset.apagarRedacao);
        return;
      }

      const abaRedacao = evento.target.closest("[data-redacao-aba]");
      if (abaRedacao) {
        estado.abaRedacao = abaRedacao.dataset.redacaoAba;
        if (estado.abaRedacao === "editor" && !estado.redacaoAtual) novaRedacaoAtual(false);
        renderRedacao();
        return;
      }

      if (evento.target.closest("[data-recarregar]")) {
        window.location.reload();
        return;
      }

      if (evento.target.closest("#abrir-config")) {
        abrirConfig();
        return;
      }

      if (evento.target.closest("[data-fechar-config]")) {
        fecharConfig();
      }
    });

    document.addEventListener("input", (evento) => {
      const busca = evento.target.closest("[data-filtro-busca]");
      if (busca) {
        estado.filtros.busca = busca.value;
        renderListaQuestoes();
      }
    });

    document.addEventListener("change", (evento) => {
      const arquivo = evento.target.closest("#arquivo-backup");
      if (arquivo) {
        importarBackupArquivo(arquivo.files && arquivo.files[0]);
        return;
      }
      const situacao = evento.target.closest("[data-filtro-situacao]");
      if (situacao) {
        estado.filtroSituacao = situacao.value;
        renderListaQuestoes();
        return;
      }
      const filtro = evento.target.closest("[data-filtro]");
      if (filtro) {
        estado.filtros[filtro.dataset.filtro] = filtro.value;
        renderListaQuestoes();
        return;
      }
      const checklist = evento.target.closest("[data-competencia-check]");
      if (checklist && estado.redacaoAtual) {
        const numero = Number(checklist.dataset.competenciaCheck);
        const marcados = new Set(estado.redacaoAtual.checklist || []);
        if (checklist.checked) marcados.add(numero);
        else marcados.delete(numero);
        estado.redacaoAtual.checklist = [...marcados];
        salvarRedacaoAtual(false);
        return;
      }
      const tema = evento.target.closest("#redacao-tema");
      if (tema && estado.redacaoAtual) {
        estado.redacaoAtual.tema = tema.value;
        salvarRedacaoAtual(false);
      }
    });

    document.addEventListener("input", (evento) => {
      if (evento.target.id === "redacao-titulo" && estado.redacaoAtual) {
        estado.redacaoAtual.titulo = evento.target.value;
        salvarRedacaoAtual(false);
        return;
      }
      if (evento.target.id !== "redacao-texto" || !estado.redacaoAtual) return;
      estado.redacaoAtual.texto = evento.target.value;
      atualizarContadoresRedacao();
      clearTimeout(estado.redacaoTimer);
      estado.redacaoTimer = setTimeout(() => salvarRedacaoAtual(false), 900);
    });

    $("#form-config").addEventListener("submit", salvarConfig);
    $("#modal-config").addEventListener("click", (evento) => {
      if (evento.target.id === "modal-config") fecharConfig();
    });
    document.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape" && !$("#modal-config").classList.contains("oculto")) {
        fecharConfig();
      }
    });

    document.addEventListener("toggle", (evento) => {
      const detalhes = evento.target.closest("details.aula");
      if (!detalhes) return;
      const id = Number(detalhes.dataset.aulaId);
      if (detalhes.open) estado.aulasAbertas.add(id);
      else estado.aulasAbertas.delete(id);
    }, true);
  }

  function mostrarView(nome) {
    estado.view = nome;
    $$(".view").forEach((view) => view.classList.toggle("ativa", view.id === `view-${nome}`));
    $$(".aba").forEach((aba) => {
      const ativa = aba.dataset.view === nome;
      aba.classList.toggle("ativa", ativa);
      if (ativa) aba.setAttribute("aria-current", "page");
      else aba.removeAttribute("aria-current");
    });
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (nome === "calendario" && !estado.calendario) {
      const mes = estado.mesCalendario || (estado.dashboard ? estado.dashboard.hoje.slice(0, 7) : "");
      carregarCalendario(mes);
    }
    if (nome === "revisao") renderRevisao();
    if (nome === "painel" && estado.dashboard) renderPainel();
  }

  function irParaMateria(slug) {
    estado.materiaAtiva = slug || "";
    estado.detalheTopico = null;
    mostrarView("trilhas");
    renderTrilhas();
  }

  // -------------------------------------------------------------- painel

  function aplicarUrgencia(urgencia) {
    document.documentElement.style.setProperty("--urgencia", String(urgencia));
    document.body.classList.toggle("nivel-2", urgencia >= 60);
    document.body.classList.toggle("nivel-3", urgencia >= 80);
  }

  function desempenhoHtml(d) {
    const erros = Estudos.resumoErros();
    const flash = Estudos.resumoFlash(estado.flashcards);
    const pendencias = `
      <div class="desempenho-pendencias">
        <button class="desempenho-pendencia" data-ir-erros>
          <strong>${erros.pendentes}</strong><span>erros no caderno</span>
        </button>
        <button class="desempenho-pendencia" data-view="revisao">
          <strong>${flash.pendentes}</strong><span>flashcards para hoje</span>
        </button>
      </div>`;

    if (!d.respondidas) {
      return `
      <section class="secao">
        <div class="secao-topo"><h2>Seu desempenho</h2></div>
        <div class="cartao desempenho-vazio">
          <p>Responda algumas questões para ver seu aproveitamento por área, sua sequência de dias e as revisões pendentes.</p>
          <div class="editor-acoes">
            <button class="botao" data-view="questoes">Começar a treinar</button>
            <button class="botao-fantasma" data-simulado-iniciar>Fazer um simulado</button>
          </div>
        </div>
      </section>`;
    }

    const barras = d.areas
      .map((a) => `
        <div class="desempenho-area">
          <div class="desempenho-area-topo"><strong>${escapar(a.area)}</strong><span>${a.acertos}/${a.total} · ${a.percentual}%</span></div>
          <div class="barra" aria-hidden="true"><i style="width:${a.percentual}%"></i></div>
        </div>`)
      .join("");

    return `
      <section class="secao">
        <div class="secao-topo">
          <h2>Seu desempenho</h2>
          <span>${d.respondidas} questão(ões) respondida(s) no total</span>
        </div>
        <div class="desempenho">
          <div class="desempenho-principal">
            <strong>${d.percentual}%</strong>
            <span>de acerto geral</span>
            <p>${d.sequencia ? `Sequência de ${d.sequencia} dia(s) estudando.` : "Estude hoje para começar uma sequência."}</p>
          </div>
          <div class="desempenho-areas">${barras}</div>
          ${pendencias}
        </div>
      </section>`;
  }

  function renderPainel() {
    const d = estado.dashboard;
    const desempenho = Estudos.desempenho(estado.materias || []);
    const questoesHoje = Math.max(d.meta.questoesHoje || 0, desempenho.questoesHoje);
    const pctMin = percentual(d.meta.minutosHoje, d.meta.minutosMeta);
    const pctQuestoes = percentual(questoesHoje, d.meta.questoesMeta);
    const planoHoje = estado.cronograma && estado.cronograma.dias.length ? estado.cronograma.dias[0] : null;
    const aulasConcluidas = d.resumo ? d.resumo.concluidas : 0;
    const aulasTotal = d.resumo ? d.resumo.total : 0;
    const pctAulas = percentual(aulasConcluidas, aulasTotal);

    const materias = d.materias
      .map(
        (m) => `
        <button class="materia-card" style="--cor:${escapar(m.cor)}" data-materia="${escapar(m.slug)}">
          <div class="materia-cabecalho">
            <span class="materia-letra" aria-hidden="true">${escapar(m.nome.charAt(0))}</span>
            <div>
              <h3>${escapar(m.nome)}</h3>
              <span class="area">${escapar(m.area)}</span>
            </div>
          </div>
          <p class="descricao">${escapar(m.descricao)}</p>
          <div class="materia-rodape">
            <span>${m.topicos} tópicos · ${m.aulas} aulas</span>
            <span>${m.percentual}%</span>
          </div>
          <div class="barra" role="progressbar" aria-valuenow="${m.percentual}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso em ${escapar(m.nome)}">
            <i style="width:${m.percentual}%"></i>
          </div>
        </button>`
      )
      .join("");

    const proximos = (d.proximos || [])
      .map(
        (t) => `
        <button class="proximo-card" data-topico="${escapar(t.slug)}">
          <small>${escapar(t.materiaNome)}</small>
          <strong>${escapar(t.titulo)}</strong>
          <span>${t.aulas} aula(s) · ${t.questoes} questão(ões)</span>
        </button>`
      )
      .join("");

    $("#view-painel").innerHTML = `
      <section class="hero">
        <div class="hero-texto">
          <span class="selo">Fase ${d.fase.numero} · ${escapar(d.fase.nome)}</span>
          <p class="hero-kicker">Contagem regressiva para o ENEM 2027</p>
          <p class="dias"><strong>${d.diasRestantes}</strong><span>dias</span></p>
          <p class="alvo">${escapar(formatarData(d.dataAlvo))} · ${escapar(d.fase.descricao)}</p>
          <div class="acoes">
            <button class="botao" data-view="trilhas">Começar a estudar</button>
            <button class="botao-fantasma" data-view="questoes">Treinar questões</button>
          </div>
        </div>
        <div class="medidor">
          <div class="anel">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle class="trilha" cx="60" cy="60" r="52"></circle>
              <circle class="progresso" cx="60" cy="60" r="52"></circle>
            </svg>
            <div class="medidor-centro">
              <strong>${d.urgencia}%</strong>
              <span>urgência</span>
            </div>
          </div>
          <p class="medidor-legenda">Quanto mais perto de novembro de 2027, mais intenso fica o vermelho na tela.</p>
        </div>
      </section>

      <div class="grade-metricas">
        <div class="metrica">
          <small>Meta de hoje</small>
          <strong>${d.meta.minutosHoje}<span class="alvo-meta"> / ${d.meta.minutosMeta} min</span></strong>
          <div class="barra" aria-hidden="true"><i style="width:${pctMin}%"></i></div>
        </div>
        <div class="metrica">
          <small>Questões hoje</small>
          <strong>${questoesHoje}<span class="alvo-meta"> / ${d.meta.questoesMeta}</span></strong>
          <div class="barra" aria-hidden="true"><i style="width:${pctQuestoes}%"></i></div>
        </div>
        <div class="metrica">
          <small>Progresso do curso</small>
          <strong>${aulasConcluidas}<span class="alvo-meta"> / ${aulasTotal} aulas</span></strong>
          <div class="barra" aria-hidden="true"><i style="width:${pctAulas}%"></i></div>
        </div>
        <div class="metrica">
          <small>Questões disponíveis</small>
          <strong>${d.contadores.questoes}</strong>
          <div class="barra" aria-hidden="true"><i style="width:100%"></i></div>
        </div>
      </div>

      ${desempenhoHtml(desempenho)}

      <section class="secao">
        <div class="secao-topo">
          <h2>Meta de hoje</h2>
          <p>${d.meta.minutosHoje} de ${d.meta.minutosMeta} min registrados</p>
        </div>
        <div class="meta-painel">
          <div class="anel-meta" style="--pct:${pctMin}" role="img"
               aria-label="${pctMin}% da meta diária de estudo">
            <div class="anel-meta-centro">
              <strong>${pctMin}%</strong>
              <small>${d.meta.minutosHoje} / ${d.meta.minutosMeta} min</small>
            </div>
          </div>
          <div class="meta-info">
            <h3>Registre o que já estudou</h3>
            <p>Cada sessão é salva neste dispositivo e atualiza a meta do dia.</p>
            <div class="presets">
              <button class="preset" data-sessao="15">+15 min</button>
              <button class="preset" data-sessao="30">+30 min</button>
              <button class="preset" data-sessao="60">+60 min</button>
            </div>
          </div>
        </div>
        <p style="margin-top:.85rem;color:var(--cinza-2);font-size:.82rem">
          Seu progresso fica salvo neste dispositivo e não sincroniza entre aparelhos.
        </p>
      </section>

      ${htmlLembreteBackup()}

      <section class="secao">
        <div class="secao-topo">
          <h2>Suas matérias</h2>
          <p>${d.contadores.materias} matérias · ${d.contadores.aulas} aulas · ${d.contadores.flashcards} flashcards</p>
        </div>
        <div class="materias-grid">${materias}</div>
      </section>

      <section class="secao">
        <div class="secao-topo">
          <h2>Comece por aqui</h2>
          <button class="link-secao" data-view="trilhas">Ver todas as trilhas →</button>
        </div>
        <div class="proximos">${proximos}</div>
      </section>

      ${planoHoje ? `
      <section class="secao">
        <div class="secao-topo">
          <h2>Plano de hoje</h2>
          <button class="link-secao" data-view="calendario">Ver a semana →</button>
        </div>
        <div class="cartao plano-hoje">
          <div class="plano-cabecalho">
            <span class="badge vermelho">${escapar(rotuloTipo(planoHoje.tipo))}</span>
            <strong>${escapar(planoHoje.titulo)}</strong>
            <span class="plano-minutos">${planoHoje.minutos} min</span>
          </div>
          <ul class="tarefas">${tarefasHtml(planoHoje.tarefas)}</ul>
        </div>
      </section>` : ""}

      <section class="secao">
        <div class="secao-topo">
          <h2>Fase pedagógica</h2>
          <p>Até ${escapar(formatarData(d.fase.ate))}</p>
        </div>
        <div class="cartao">
          <p><strong style="color:var(--branco)">${escapar(d.fase.nome)}.</strong> ${escapar(d.fase.descricao)}</p>
          <p style="margin-top:.5rem;color:var(--cinza-2);font-size:.85rem">
            Meta 600–650+ para Jogos Digitais na UFLA: priorize História, Geografia e Redação,
            garanta os fundamentos de Matemática e revise sempre os erros.
          </p>
        </div>
      </section>
    `;
  }

  // -------------------------------------------------------------- trilhas

  function renderTrilhas() {
    const filtros = estado.materias
      .map(
        (m) => `
        <button class="filtro ${estado.materiaAtiva === m.slug ? "ativo" : ""}"
                data-filtro-materia="${escapar(m.slug)}" style="--cor:${escapar(m.cor)}">
          <span class="ponto" aria-hidden="true"></span>${escapar(m.nome)}
        </button>`
      )
      .join("");

    $("#view-trilhas").innerHTML = `
      <div class="trilhas-layout">
        <aside class="filtro-materias" aria-label="Filtrar por matéria">
          <button class="filtro ${estado.materiaAtiva === "" ? "ativo" : ""}" data-filtro-materia="">
            <span class="ponto" aria-hidden="true" style="--cor:#D90429"></span>Todas
          </button>
          ${filtros}
        </aside>
        <div id="conteudo-trilhas"></div>
      </div>
    `;
    renderConteudoTrilhas();
  }

  function renderConteudoTrilhas() {
    const alvo = $("#conteudo-trilhas");
    if (!alvo) return;

    if (estado.detalheTopico) {
      alvo.innerHTML = montarDetalheTopico(estado.detalheTopico);
      return;
    }

    const topicos = estado.materiaAtiva
      ? estado.topicos.filter((t) => t.materiaSlug === estado.materiaAtiva)
      : estado.topicos;
    const nomeMateria = estado.materiaAtiva
      ? (estado.materias.find((m) => m.slug === estado.materiaAtiva) || {}).nome || ""
      : "Todas as matérias";

    const retaFinal = estado.dashboard && estado.dashboard.fase.numero === 3;
    const cartoes = topicos.length
      ? topicos
          .map((t) => {
            const bloqueado = retaFinal && t.aulasConcluidas === 0;
            return `
          <button class="topico-card ${bloqueado ? "bloqueado" : ""}" data-topico="${escapar(t.slug)}" ${bloqueado ? "disabled" : ""}>
            <div class="badges">
              <span class="badge vermelho">${escapar(t.materiaNome)}</span>
              <span class="badge ${classeDificuldade(t.dificuldade)}">${escapar(rotuloDificuldade(t.dificuldade))}</span>
              <span class="badge">Fase ${t.fase}</span>
              ${bloqueado ? '<span class="badge vermelho">Bloqueado na reta final</span>' : ""}
            </div>
            <h3>${escapar(t.titulo)}</h3>
            <p>${escapar(t.resumo)}</p>
            <div class="materia-rodape">
              <span>${t.aulasConcluidas}/${t.aulas} aulas · ${t.flashcards} flashcards</span>
              <span>${t.questoes} questão(ões)</span>
            </div>
          </button>`;
          })
          .join("")
      : '<p class="filtro-vazio">Nenhum tópico nesta matéria ainda.</p>';

    const avisoReta = retaFinal
      ? '<div class="aviso-fase"><span aria-hidden="true">✦</span><span><strong>Reta final:</strong> conteúdo novo bloqueado. Priorize revisar os temas já estudados, os flashcards e os erros anteriores.</span></div>'
      : "";

    alvo.innerHTML = `
      <div class="cabecalho-lista">
        <h2>${escapar(nomeMateria)}</h2>
        <span>${topicos.length} tópico(s)</span>
      </div>
      ${avisoReta}
      <div class="lista-topicos">${cartoes}</div>
    `;
  }

  function montarDetalheTopico(detalhe) {
    const t = detalhe.topico;
    const aulas = (detalhe.aulas || [])
      .map(
        (aula) => `
        <details class="aula" data-aula-id="${aula.id}" ${estado.aulasAbertas.has(aula.id) ? "open" : ""}>
          <summary>
            <span>${escapar(aula.titulo)}</span>
            <span class="badge">${aula.duracaoMin ? aula.duracaoMin + " min" : "leitura"}</span>
          </summary>
          <div class="aula-corpo">
            ${aula.conteudo ? `<div class="markdown">${markdown(aula.conteudo)}</div>` : "<p>Conteúdo em preparação.</p>"}
            <div class="aula-rodape">
              <button class="botao-concluir ${aula.concluida ? "concluida" : ""}"
                      data-concluir-aula="${aula.id}" data-concluida="${aula.concluida}">
                ${aula.concluida ? "✓ Aula concluída" : "Marcar como concluída"}
              </button>
            </div>
          </div>
        </details>`
      )
      .join("");

    const flashcards = (detalhe.flashcards || [])
      .map(
        (f) => `
        <details class="flashcard">
          <summary>${escapar(f.frente)}</summary>
          <p>${escapar(f.verso)}${f.dica ? `<span class="dica">Dica: ${escapar(f.dica)}</span>` : ""}</p>
        </details>`
      )
      .join("");

    return `
      <button class="voltar" data-voltar-trilhas>← Voltar para os temas</button>
      <article class="topico-detalhe">
        <header>
          <div class="badges">
            <span class="badge vermelho">${escapar(t.materiaNome)}</span>
            <span class="badge ${classeDificuldade(t.dificuldade)}">${escapar(rotuloDificuldade(t.dificuldade))}</span>
            <span class="badge">Fase ${t.fase}</span>
            <span class="badge">${t.questoes} questões</span>
          </div>
          <h2>${escapar(t.titulo)}</h2>
          <p class="resumo">${escapar(t.resumo)}</p>
        </header>

        <div class="bloco-titulo">
          <h3>Aulas</h3>
          <span>${(detalhe.aulas || []).length} aula(s)</span>
        </div>
        ${aulas || '<p class="filtro-vazio">Aulas em preparação.</p>'}

        ${
          flashcards
            ? `<div class="bloco-titulo"><h3>Memorização rápida</h3><span>${detalhe.flashcards.length} cartão(ões)</span></div>
               <div class="flashcards">${flashcards}</div>`
            : ""
        }

        <div class="aviso-fase">
          <span aria-hidden="true">✦</span>
          <span><strong>Próximo passo:</strong> leia a aula, feche o resumo e treine as questões desta matéria.
          A repetição espaçada dos flashcards chega na Fase 3 do projeto.</span>
        </div>
      </article>
    `;
  }

  async function abrirTopico(slug) {
    estado.materiaAtiva = "";
    estado.aulasAbertas.clear();
    mostrarView("trilhas");
    const alvo = $("#conteudo-trilhas");
    if (alvo) alvo.innerHTML = '<div class="carregando">Carregando tema…</div>';
    try {
      const detalhe = await api(`/api/topicos/${encodeURIComponent(slug)}`);
      estado.detalheTopico = detalhe;
      renderConteudoTrilhas();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (erro) {
      if (alvo) alvo.innerHTML = erroHtml(erro.message);
    }
  }

  async function alternarAula(aulaId) {
    const detalhe = estado.detalheTopico;
    if (!detalhe) return;
    const aula = detalhe.aulas.find((item) => item.id === aulaId);
    if (!aula) return;
    const concluir = !aula.concluida;

    try {
      const resultado = await api(`/api/aulas/${aulaId}/concluir`, {
        method: concluir ? "POST" : "DELETE"
      });
      aula.concluida = concluir;
      detalhe.topico.aulasConcluidas = resultado.aulasConcluidasTopico;
      const resumo = estado.topicos.find((t) => t.slug === detalhe.topico.slug);
      if (resumo) resumo.aulasConcluidas = resultado.aulasConcluidasTopico;
      renderConteudoTrilhas();
      await recarregarPainel();
      if (estado.calendario) renderCalendario();
      toast(concluir ? "Aula concluída. Progresso salvo." : "Aula desmarcada.");
    } catch (erro) {
      toast(erro.message);
    }
  }

  async function registrarMinutos(minutos) {
    try {
      await api("/api/sessoes", {
        method: "POST",
        body: JSON.stringify({ minutos, tipo: "estudo" })
      });
      await recarregarPainel();
      toast(`${minutos} min registrados hoje.`);
    } catch (erro) {
      toast(erro.message);
    }
  }

  // ------------------------------------------------------------- questões

  async function carregarQuestoes() {
    estado.questoes = await api("/api/questoes?limite=200");
    hidratarRespostas();
    renderQuestoes();
  }

  function hidratarRespostas() {
    const ultimas = Estudos.ultimasTentativas();
    estado.respostas = new Map();
    estado.acertos = 0;
    for (const questao of estado.questoes) {
      const tentativa = ultimas.get(Number(questao.id));
      if (!tentativa) continue;
      estado.respostas.set(questao.id, tentativa.letra);
      if (tentativa.correta) estado.acertos += 1;
    }
    estado.respondidas = estado.respostas.size;
  }

  function renderQuestoes() {
    if (estado.simulado) {
      if (estado.simulado.finalizado) renderResultadoSimulado();
      else renderSimulado();
      return;
    }
    const erros = Estudos.resumoErros();
    const resumo = Estudos.resumoQuestoes();
    const bancas = [...new Set(estado.questoes.map((q) => q.banca))].sort();
    const areas = [...new Set(estado.materias.map((m) => m.area).filter(Boolean))].sort();
    const opcoesMateria = estado.materias
      .map(
        (m) =>
          `<option value="${escapar(m.slug)}" ${estado.filtros.materia === m.slug ? "selected" : ""}>${escapar(m.nome)}</option>`
      )
      .join("");

    $("#view-questoes").innerHTML = `
      <div class="questoes-topo">
        <div>
          <h2>Banco de questões</h2>
          <p>${estado.questoes.length} questões comentadas de ENEM e outras bancas.
          A resposta fica salva, e cada erro entra automaticamente no caderno de revisão.</p>
          <span class="placar" id="placar">${resumo.acertos} acerto(s) / ${resumo.respondidas} respondida(s)</span>
        </div>
        <div class="editor-acoes simulado-opcoes">
          <label class="campo-filtro compacto">Área
            <select id="simulado-area">
              <option value="">Todas</option>
              ${areas.map((a) => `<option value="${escapar(a)}">${escapar(a)}</option>`).join("")}
            </select>
          </label>
          <label class="campo-filtro compacto">Questões
            <select id="simulado-tamanho">
              <option value="10">10</option>
              <option value="20" selected>20</option>
              <option value="40">40</option>
            </select>
          </label>
          <button class="botao" data-simulado-iniciar>Simulado cronometrado</button>
          <button class="botao-fantasma" data-desafio-rapido>Desafio rápido (5)</button>
          <button class="botao-fantasma" data-ir-erros>Revisar erros (${erros.pendentes})</button>
        </div>
      </div>

      <div class="revisao-resumo">
        <div class="revisao-numero"><strong>${resumo.acertos}/${resumo.respondidas}</strong><span>acertos nas últimas tentativas</span></div>
        <div class="revisao-numero"><strong>${erros.pendentes}</strong><span>erros no caderno</span></div>
        <div class="revisao-numero"><strong>${erros.vencidos}</strong><span>erros para revisar hoje</span></div>
        <div class="revisao-numero"><strong>${Estudos.resumoFlash(estado.flashcards).pendentes}</strong><span>flashcards para hoje</span></div>
      </div>

      <div class="filtros" id="filtros-questoes">
        <label class="campo-filtro">Matéria
          <select data-filtro="materia">
            <option value="">Todas</option>
            ${opcoesMateria}
          </select>
        </label>
        <label class="campo-filtro">Dificuldade
          <select data-filtro="dificuldade">
            <option value="">Todas</option>
            <option value="facil" ${estado.filtros.dificuldade === "facil" ? "selected" : ""}>Fácil</option>
            <option value="medio" ${estado.filtros.dificuldade === "medio" ? "selected" : ""}>Médio</option>
            <option value="dificil" ${estado.filtros.dificuldade === "dificil" ? "selected" : ""}>Difícil</option>
          </select>
        </label>
        <label class="campo-filtro">Banca
          <select data-filtro="banca">
            <option value="">Todas</option>
            ${bancas
              .map(
                (b) => `<option value="${escapar(b)}" ${estado.filtros.banca === b ? "selected" : ""}>${escapar(b)}</option>`
              )
              .join("")}
          </select>
        </label>
        <label class="campo-filtro">Situação
          <select data-filtro-situacao>
            <option value="">Todas</option>
            <option value="nao-respondidas" ${estado.filtroSituacao === "nao-respondidas" ? "selected" : ""}>Não respondidas</option>
            <option value="erradas" ${estado.filtroSituacao === "erradas" ? "selected" : ""}>Só as erradas</option>
            <option value="acertadas" ${estado.filtroSituacao === "acertadas" ? "selected" : ""}>Só as acertadas</option>
          </select>
        </label>
        <label class="campo-filtro">Buscar
          <input type="search" data-filtro-busca value="${escapar(estado.filtros.busca)}" placeholder="palavra do enunciado">
        </label>
      </div>

      <div class="lista-questoes" id="lista-questoes"></div>

      <section class="revisao-secao provas-oficiais">
        <h3>Provas oficiais do INEP</h3>
        <p>As questões acima são autorais, escritas no estilo das bancas. Para treinar com a prova real, baixe o caderno e o gabarito oficiais.</p>
        <div class="provas-links">
          <a class="botao-fantasma" href="https://download.inep.gov.br/enem/provas_e_gabaritos/2025_PV_impresso_D1_CD1.pdf" target="_blank" rel="noopener">Prova 2025 · Dia 1</a>
          <a class="botao-fantasma" href="https://download.inep.gov.br/enem/provas_e_gabaritos/2025_GB_impresso_D1_CD1.pdf" target="_blank" rel="noopener">Gabarito 2025 · Dia 1</a>
          <a class="botao-fantasma" href="https://download.inep.gov.br/enem/provas_e_gabaritos/2023_PV_impresso_D1_CD1.pdf" target="_blank" rel="noopener">Prova 2023 · Dia 1</a>
          <a class="botao-fantasma" href="https://download.inep.gov.br/enem/provas_e_gabaritos/2023_GB_impresso_D1_CD1.pdf" target="_blank" rel="noopener">Gabarito 2023 · Dia 1</a>
          <a class="botao-fantasma" href="https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos" target="_blank" rel="noopener">Todos os anos (INEP)</a>
        </div>
        <p class="observacao-plano">Fonte: INEP. Confira sempre o gabarito oficial antes de corrigir. O site não copia nem vende o material.</p>
      </section>

      <div class="aviso-fase">
        <span aria-hidden="true">✦</span>
        <span><strong>Como funciona:</strong> ao errar, a questão entra no caderno com revisão em 2, 7 e 30 dias.
        O simulado sorteia 20 questões e mostra o tempo por área, sem estimar nota de TRI.</span>
      </div>
    `;
    renderListaQuestoes();
  }

  function renderListaQuestoes() {
    const alvo = $("#lista-questoes");
    if (!alvo) return;

    const materiaSelecionada = estado.filtros.materia
      ? (estado.materias.find((m) => m.slug === estado.filtros.materia) || {}).nome
      : null;
    const errosMap = new Map(Estudos.listarErros().map((erro) => [erro.questaoId, erro]));

    const filtradas = estado.questoes.filter((q) => {
      if (materiaSelecionada && q.materia !== materiaSelecionada) return false;
      if (estado.filtros.dificuldade && q.dificuldade !== estado.filtros.dificuldade) return false;
      if (estado.filtros.banca && q.banca !== estado.filtros.banca) return false;
      const termo = normalizarBusca(estado.filtros.busca);
      if (termo && !normalizarBusca(`${q.enunciado} ${q.topico} ${q.materia}`).includes(termo)) return false;
      const resposta = estado.respostas.get(q.id);
      if (estado.filtroSituacao === "nao-respondidas" && resposta !== undefined) return false;
      if (estado.filtroSituacao === "erradas" && (resposta === undefined || resposta === q.gabarito)) return false;
      if (estado.filtroSituacao === "acertadas" && (resposta === undefined || resposta !== q.gabarito)) return false;
      return true;
    });

    alvo.innerHTML = filtradas.length
      ? filtradas.map((q) => questaoHtml(q, errosMap.get(Number(q.id)))).join("")
      : '<p class="filtro-vazio">Nenhuma questão com esses filtros.</p>';

    atualizarPlacar();
  }

  function questaoHtml(q, erro) {
    const resposta = estado.respostas.get(q.id);
    const respondida = resposta !== undefined;
    const alternativas = (q.alternativas || [])
      .map((a) => {
        let classe = "";
        if (respondida) {
          if (a.letra === q.gabarito) classe = "correta";
          else if (a.letra === resposta) classe = "errada";
        }
        return `
          <button class="alternativa ${classe}" data-questao="${q.id}" data-letra="${a.letra}" ${respondida ? "disabled" : ""}>
            <span class="letra" aria-hidden="true">${a.letra}</span>
            <span>${escapar(a.texto)}</span>
          </button>`;
      })
      .join("");

    const notaErro = respondida && resposta !== q.gabarito && erro && !erro.resolvido
      ? `<div class="erro-meta">No caderno de erros${erro.proxima ? ` · próxima revisão em ${formatarDiaCurto(erro.proxima)}` : ""}</div>`
      : "";

    return `
      <article class="questao" id="q-${q.id}">
        <div class="questao-cabecalho">
          <span class="badge vermelho">${escapar(q.materia)}</span>
          <span class="badge">${escapar(q.banca)}</span>
          <span class="badge ${classeDificuldade(q.dificuldade)}">${escapar(rotuloDificuldade(q.dificuldade))}</span>
          ${q.autoral ? '<span class="badge">autoral</span>' : '<span class="badge">oficial</span>'}
        </div>
        <p class="enunciado">${escapar(q.enunciado)}</p>
        <div class="alternativas">${alternativas}</div>
        ${notaErro}
      </article>
    `;
  }

  function responder(id, letra) {
    const questao = estado.questoes.find((q) => Number(q.id) === Number(id));
    if (!questao || estado.respostas.has(questao.id)) return;

    const correta = letra === questao.gabarito;
    estado.respostas.set(questao.id, letra);
    estado.respondidas += 1;
    if (correta) estado.acertos += 1;

    Estudos.registrarTentativa({
      questaoId: questao.id,
      codigo: questao.codigo,
      letra,
      correta,
      materia: questao.materia,
      topico: questao.topico,
      origem: "treino"
    });
    if (!correta) Estudos.registrarErro(questao.id, questao.codigo, letra);

    const cartao = document.getElementById(`q-${questao.id}`);
    if (!cartao) return;

    $$(".alternativa", cartao).forEach((botao) => {
      botao.disabled = true;
      if (botao.dataset.letra === questao.gabarito) botao.classList.add("correta");
      else if (botao.dataset.letra === letra) botao.classList.add("errada");
    });

    cartao.insertAdjacentHTML(
      "beforeend",
      `<div class="comentario"><strong>${correta ? "Você acertou." : "Você errou."} Gabarito: ${questao.gabarito}.</strong> ${escapar(questao.comentario)}` +
      `${correta ? "" : "<br><em>Este erro entrou no caderno de revisão. A primeira volta é em 2 dias.</em>"}</div>`
    );
    atualizarPlacar();
  }

  function atualizarPlacar() {
    const placar = $("#placar");
    if (placar) {
      const percentualAcerto = estado.respondidas
        ? Math.round((estado.acertos / estado.respondidas) * 100)
        : 0;
      placar.textContent = `${estado.acertos} acerto(s) / ${estado.respondidas} respondida(s) · ${percentualAcerto}%`;
    }
  }

  // -------------------------------------------------------------- simulado

  function embaralhar(lista) {
    const copia = lista.slice();
    for (let i = copia.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  function formatarRelogio(segundos) {
    const total = Math.max(0, Math.round(segundos));
    const horas = Math.floor(total / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    const seg = total % 60;
    if (horas) return `${horas}:${String(minutos).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
    return `${String(minutos).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
  }

  function formatarDuracao(segundos) {
    const total = Math.max(0, Math.round(segundos));
    const horas = Math.floor(total / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    if (horas) return `${horas} h ${minutos} min`;
    return `${minutos} min ${total % 60} s`;
  }

  function pararTimerSimulado() {
    if (estado.timerSimulado) clearInterval(estado.timerSimulado);
    estado.timerSimulado = null;
  }

  function iniciarTimerSimulado() {
    pararTimerSimulado();
    const atualizar = () => {
      const alvo = $("#simulado-tempo");
      if (alvo && estado.simulado && !estado.simulado.finalizado) {
        alvo.textContent = formatarRelogio((Date.now() - estado.simulado.inicio) / 1000);
      }
    };
    atualizar();
    estado.timerSimulado = setInterval(atualizar, 1000);
  }

  function iniciarSimulado(quantidade = 20, desafio = false, area = "") {
    if (estado.simulado && !estado.simulado.finalizado &&
        !window.confirm("Já existe um simulado em andamento. Começar outro e perder o atual?")) {
      return;
    }
    if (!estado.questoes.length) {
      toast("As questões ainda não carregaram.");
      return;
    }
    let pool = estado.questoes;
    if (area) {
      const nomes = new Set(estado.materias.filter((m) => m.area === area).map((m) => m.nome));
      pool = pool.filter((q) => nomes.has(q.materia));
    }
    if (!pool.length) {
      toast(`Nenhuma questão de ${area || "outra área"} no banco.`);
      return;
    }
    const total = Math.min(quantidade, pool.length);
    const questoes = embaralhar(pool).slice(0, total);
    estado.simulado = {
      questoes,
      respostas: new Map(),
      inicio: Date.now(),
      finalizado: null,
      desafio,
      area
    };
    renderQuestoes();
    iniciarTimerSimulado();
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast(`${questoes.length} questões${area ? ` de ${area}` : ""}. O tempo começou a contar.`);
  }

  function renderSimulado() {
    const s = estado.simulado;
    if (!s) return renderQuestoes();
    const cartoes = s.questoes.map((q, indice) => questaoHtmlSimulado(q, indice)).join("");
    $("#view-questoes").innerHTML = `
      <div class="simulado-topo">
        <div>
          <h2>${s.desafio ? "Desafio rápido" : "Simulado cronometrado"}${s.area ? ` · ${escapar(s.area)}` : ""}</h2>
          <p>${s.questoes.length} questões sorteadas. Responda sem consultar o gabarito; a correção aparece no fim.</p>
        </div>
      </div>
      <div class="simulado-barra">
        <strong class="simulado-timer" id="simulado-tempo">00:00</strong>
        <span id="simulado-progresso">${s.respostas.size} de ${s.questoes.length} respondidas</span>
        <div class="editor-acoes">
          <button class="botao" data-simulado-finalizar>Finalizar simulado</button>
          <button class="botao-fantasma" data-simulado-sair>Descartar</button>
        </div>
      </div>
      <div class="lista-questoes">${cartoes}</div>
    `;
    iniciarTimerSimulado();
  }

  function questaoHtmlSimulado(q, indice) {
    const marcada = estado.simulado.respostas.get(q.id);
    const alternativas = (q.alternativas || [])
      .map((a) => `
        <button class="alternativa ${marcada === a.letra ? "selecionada" : ""}"
                data-simulado-questao="${q.id}" data-letra="${a.letra}">
          <span class="letra" aria-hidden="true">${a.letra}</span>
          <span>${escapar(a.texto)}</span>
        </button>`)
      .join("");
    return `
      <article class="questao" id="sq-${q.id}">
        <div class="questao-cabecalho">
          <span class="badge vermelho">Questão ${indice + 1}</span>
          <span class="badge">${escapar(q.materia)}</span>
          <span class="badge ${classeDificuldade(q.dificuldade)}">${escapar(rotuloDificuldade(q.dificuldade))}</span>
        </div>
        <p class="enunciado">${escapar(q.enunciado)}</p>
        <div class="alternativas">${alternativas}</div>
      </article>`;
  }

  function responderSimulado(id, letra) {
    const s = estado.simulado;
    if (!s || s.finalizado) return;
    s.respostas.set(Number(id), letra);
    const cartao = document.getElementById(`sq-${id}`);
    if (cartao) {
      $$(".alternativa", cartao).forEach((botao) => {
        botao.classList.toggle("selecionada", botao.dataset.letra === letra);
      });
    }
    const progresso = $("#simulado-progresso");
    if (progresso) progresso.textContent = `${s.respostas.size} de ${s.questoes.length} respondidas`;
  }

  function finalizarSimulado() {
    const s = estado.simulado;
    if (!s || s.finalizado) return;
    const faltam = s.questoes.length - s.respostas.size;
    if (faltam && !window.confirm(`Ainda faltam ${faltam} questão(ões). Finalizar mesmo assim?`)) return;

    const tempoSeg = Math.max(1, Math.round((Date.now() - s.inicio) / 1000));
    const porMateria = {};
    const areaPorMateria = new Map((estado.materias || []).map((m) => [m.nome, m.area]));
    let acertos = 0;

    s.questoes.forEach((q) => {
      const letra = s.respostas.get(q.id) || "";
      const correta = letra === q.gabarito;
      if (correta) acertos += 1;
      const area = areaPorMateria.get(q.materia) || q.materia || "Outras";
      if (!porMateria[area]) porMateria[area] = { total: 0, acertos: 0 };
      porMateria[area].total += 1;
      if (correta) porMateria[area].acertos += 1;

      Estudos.registrarTentativa({
        questaoId: q.id,
        codigo: q.codigo,
        letra,
        correta,
        materia: q.materia,
        topico: q.topico,
        origem: "simulado",
        tempoSeg: Math.round(tempoSeg / s.questoes.length)
      });
      if (!correta) Estudos.registrarErro(q.id, q.codigo, letra);
    });

    const registrado = Estudos.salvarSimulado({
      total: s.questoes.length,
      acertos,
      tempoSeg,
      porMateria,
      questoes: s.questoes.map((q) => q.id)
    });

    s.finalizado = { total: s.questoes.length, acertos, tempoSeg, porMateria, registrado };
    pararTimerSimulado();
    renderQuestoes();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderResultadoSimulado() {
    const s = estado.simulado;
    const r = s && s.finalizado;
    if (!r) return renderQuestoes();
    const percentual = r.total ? Math.round((r.acertos / r.total) * 100) : 0;
    const areas = Object.entries(r.porMateria).map(([materia, dados]) => {
      const pct = dados.total ? Math.round((dados.acertos / dados.total) * 100) : 0;
      return `
        <div class="resultado-area">
          <header><strong>${escapar(materia)}</strong><span>${dados.acertos}/${dados.total}</span></header>
          <div class="barra-resultado"><i style="width:${pct}%"></i></div>
        </div>`;
    }).join("");

    const erradas = s.questoes.filter((q) => s.respostas.get(q.id) !== q.gabarito);
    const revisao = erradas.map((q) => {
      const marcada = s.respostas.get(q.id) || "—";
      return `
        <article class="erro-card">
          <div class="erro-meta"><span>${escapar(q.materia)}</span><span>Sua resposta: ${escapar(marcada)}</span><span>Gabarito: ${q.gabarito}</span></div>
          <p class="enunciado">${escapar(q.enunciado)}</p>
          <div class="comentario"><strong>Comentário:</strong> ${escapar(q.comentario)}</div>
        </article>`;
    }).join("");

    const historico = Estudos.listarSimulados().slice(0, 6).map((item) =>
      `<div class="rascunho"><span>${new Date(item.data).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span><span>${item.acertos}/${item.total} · ${formatarDuracao(item.tempoSeg)}</span></div>`
    ).join("");

    $("#view-questoes").innerHTML = `
      <div class="resultado-simulado">
        <div class="resultado-total">
          <strong>${r.acertos}/${r.total}</strong>
          <span>${percentual}% de acerto · ${formatarDuracao(r.tempoSeg)} · ${formatarRelogio(r.tempoSeg / Math.max(1, r.total))} por questão</span>
        </div>
        <h3>Acertos por área</h3>
        <div class="resultado-grid">${areas}</div>
        <div class="editor-acoes">
          <button class="botao" data-simulado-iniciar>Novo simulado</button>
          <button class="botao-fantasma" data-ir-erros>Revisar erros</button>
          <button class="botao-fantasma" data-simulado-sair>Voltar ao banco</button>
        </div>
        ${erradas.length ? `<div class="revisao-secao"><h3>Questões para revisar</h3><p>Elas já estão no caderno de erros.</p>${revisao}</div>` : '<div class="revisao-vazio">Nenhum erro neste simulado. Bom trabalho.</div>'}
        ${historico ? `<div class="historico-simulados"><h3>Últimos simulados</h3>${historico}</div>` : ""}
      </div>`;
  }

  function sairSimulado() {
    const s = estado.simulado;
    if (s && !s.finalizado && s.respostas.size &&
        !window.confirm("Descartar este simulado? As respostas não serão salvas.")) return;
    pararTimerSimulado();
    estado.simulado = null;
    renderQuestoes();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --------------------------------------------------------------- revisão

  function renderRevisao() {
    const view = $("#view-revisao");
    if (!view) return;
    if (!estado.questoes.length || !estado.flashcards.length) {
      view.innerHTML = '<div class="carregando">Carregando revisão…</div>';
      return;
    }

    const erros = Estudos.listarErros();
    const pendentes = erros.filter((erro) => !erro.resolvido);
    const vencidos = pendentes.filter((erro) => erro.proxima && erro.proxima <= Estudos.hoje());
    const futuros = pendentes.filter((erro) => !erro.proxima || erro.proxima > Estudos.hoje());
    const questoesPorId = new Map(estado.questoes.map((q) => [Number(q.id), q]));
    const resumoFlash = Estudos.resumoFlash(estado.flashcards);

    const feedback = estado.erroResultado
      ? `<article class="erro-card"><div class="erro-meta"><span>${estado.erroResultado.correta ? "Acertou" : "Errou"}</span><span>${estado.erroResultado.resolvido ? "Erro concluído" : `Próxima revisão: ${formatarDiaCurto(estado.erroResultado.proxima)}`}</span></div><div class="comentario"><strong>Gabarito: ${estado.erroResultado.questao.gabarito}.</strong> ${escapar(estado.erroResultado.questao.comentario)}</div></article>`
      : "";

    const cards = pendentes.slice(0, 12).map((erro) => {
      const questao = questoesPorId.get(Number(erro.questaoId));
      if (!questao) return "";
      const alternativas = (questao.alternativas || []).map((a) =>
        `<button class="alternativa" data-erro-questao="${questao.id}" data-letra="${a.letra}"><span class="letra" aria-hidden="true">${a.letra}</span><span>${escapar(a.texto)}</span></button>`
      ).join("");
      const quando = erro.proxima && erro.proxima <= Estudos.hoje()
        ? "Revisar hoje"
        : `Agendado: ${formatarDiaCurto(erro.proxima)} · revisão antecipada`;
      return `
        <article class="erro-card">
          <div class="erro-meta"><span>${escapar(questao.materia)}</span><span>Erros: ${erro.erros}</span><span>Etapa ${Number(erro.etapa) + 1} de 3</span><span>${quando}</span></div>
          <p class="enunciado">${escapar(questao.enunciado)}</p>
          <div class="erro-opcoes">${alternativas}</div>
        </article>`;
    }).filter(Boolean).join("");

    if (!estado.flashFila.length) {
      const pendentesFlash = Estudos.flashPendentes(estado.flashcards);
      if (pendentesFlash.length) {
        estado.flashFila = pendentesFlash.slice(0, 20);
        estado.flashIndice = 0;
        estado.flashRevelado = false;
      }
    }
    const cartao = estado.flashFila[estado.flashIndice];
    const flashHtml = cartao
      ? `<div class="flash-revisor" id="secao-flash">
          <div class="revisao-numero"><strong>${estado.flashIndice + 1}/${estado.flashFila.length}</strong><span>${escapar(cartao.materia || "")} · ${escapar(cartao.topico || "")}</span></div>
          <p class="flash-frente">${escapar(cartao.frente)}</p>
          ${estado.flashRevelado
            ? `<div class="flash-verso"><strong>Resposta:</strong> ${escapar(cartao.verso)}${cartao.dica ? `<br><em>Dica: ${escapar(cartao.dica)}</em>` : ""}</div>
               <div class="flash-acoes">
                 <button class="nota-btn" data-flash-nota="errei">Errei</button>
                 <button class="nota-btn" data-flash-nota="dificil">Difícil</button>
                 <button class="nota-btn" data-flash-nota="facil">Fácil</button>
               </div>`
            : '<button class="botao" data-flash-revelar>Mostrar resposta</button>'}
        </div>`
      : `<div class="revisao-vazio" id="secao-flash">Nenhum flashcard vencido agora. ${resumoFlash.total} cartões no baralho; ${resumoFlash.estudados} já estudados.</div>`;

    view.innerHTML = `
      <div class="revisao-topo">
        <div>
          <h2>Revisão</h2>
          <p>Erros voltam em 2, 7 e 30 dias. Os flashcards usam 1, 3, 7, 15 e 30 dias. Revise pouco, mas todos os dias.</p>
        </div>
      </div>
      <div class="revisao-resumo">
        <div class="revisao-numero"><strong>${vencidos.length}</strong><span>erros para hoje</span></div>
        <div class="revisao-numero"><strong>${futuros.length}</strong><span>erros agendados</span></div>
        <div class="revisao-numero"><strong>${resumoFlash.pendentes}</strong><span>flashcards para hoje</span></div>
        <div class="revisao-numero"><strong>${erros.filter((e) => e.resolvido).length}</strong><span>erros concluídos</span></div>
      </div>
      ${feedback}
      <section class="revisao-secao">
        <h3>Caderno de erros</h3>
        <p>Reveja a questão e escolha a alternativa. Acertos avançam a etapa; erros voltam para o começo.</p>
        ${cards || '<div class="revisao-vazio">Nenhum erro no caderno. Faça questões para alimentar o caderno.</div>'}
      </section>
      <section class="revisao-secao">
        <h3>Flashcards</h3>
        <p>Responda de memória antes de virar o cartão. A nota define quando ele volta.</p>
        ${flashHtml}
      </section>`;
  }

  function responderErro(id, letra) {
    const questao = estado.questoes.find((q) => Number(q.id) === Number(id));
    if (!questao) return;
    const correta = letra === questao.gabarito;
    const erro = Estudos.revisarErro(questao.id, correta, letra);
    Estudos.registrarTentativa({
      questaoId: questao.id,
      codigo: questao.codigo,
      letra,
      correta,
      materia: questao.materia,
      topico: questao.topico,
      origem: "revisao"
    });
    estado.erroResultado = {
      questao,
      correta,
      proxima: erro && erro.proxima,
      resolvido: erro && erro.resolvido
    };
    toast(correta
      ? (erro && erro.resolvido ? "Erro concluído. Ele saiu do caderno." : `Acertou. Próxima revisão em ${formatarDiaCurto(erro.proxima)}`)
      : "Errou de novo. O cartão volta em 2 dias.");
    renderRevisao();
  }

  function anotarFlash(nota) {
    const cartao = estado.flashFila[estado.flashIndice];
    if (!cartao) return;
    const registro = Estudos.registrarFlash(cartao.codigo, nota);
    estado.flashIndice += 1;
    estado.flashRevelado = false;
    if (estado.flashIndice >= estado.flashFila.length) {
      estado.flashFila = [];
      estado.flashIndice = 0;
      toast("Revisão de flashcards concluída. Os cartões voltam nas datas certas.");
    } else {
      toast(nota === "errei" ? "Cartão volta amanhã." : `Próxima revisão em ${formatarDiaCurto(registro.proxima)}`);
    }
    renderRevisao();
  }

  // -------------------------------------------------------------- redação

  async function carregarRedacao() {
    const [repertorios, temas, competencias] = await Promise.all([
      api("/api/redacao/repertorios"),
      api("/api/redacao/temas"),
      api("/api/redacao/competencias")
    ]);
    estado.repertorios = repertorios;
    estado.temas = temas;
    estado.competencias = competencias;
    renderRedacao();
  }

  function renderRedacao() {
    const conteudo = {
      competencias: competenciasHtml,
      repertorios: repertoriosHtml,
      temas: temasHtml,
      editor: editorHtml
    }[estado.abaRedacao] || competenciasHtml;

    $("#view-redacao").innerHTML = `
      <div class="redacao-topo">
        <h2>Laboratório de redação</h2>
        <p>As 5 competências, repertórios de História e Geografia e temas para treinar.
        A meta é chegar à prova com estrutura decorada e repertório aplicável a qualquer tema.</p>
      </div>

      <div class="redacao-abas" role="tablist" aria-label="Seções de redação">
        <button class="redacao-aba ${estado.abaRedacao === "competencias" ? "ativa" : ""}" data-redacao-aba="competencias">Competências</button>
        <button class="redacao-aba ${estado.abaRedacao === "repertorios" ? "ativa" : ""}" data-redacao-aba="repertorios">Repertórios</button>
        <button class="redacao-aba ${estado.abaRedacao === "temas" ? "ativa" : ""}" data-redacao-aba="temas">Temas</button>
        <button class="redacao-aba ${estado.abaRedacao === "editor" ? "ativa" : ""}" data-redacao-aba="editor">Editor</button>
      </div>

      <div id="conteudo-redacao">${conteudo()}</div>

      <div class="aviso-fase">
        <span aria-hidden="true">✦</span>
        <span><strong>No editor:</strong> escreva, confira as linhas estimadas e marque o checklist das 5 competências.
        Os rascunhos ficam salvos neste navegador.</span>
      </div>
    `;
    if (estado.abaRedacao === "editor") atualizarContadoresRedacao();
  }

  function competenciasHtml() {
    return `
      <div class="competencias-grid">
        ${estado.competencias
          .map(
            (c) => `
          <article class="competencia">
            <span class="competencia-numero" aria-hidden="true">${c.numero}</span>
            <div>
              <h3>${escapar(c.titulo)}</h3>
              <p>${escapar(c.descricao)}</p>
              <p class="criterios"><strong style="color:var(--branco)">Na prática:</strong> ${escapar(c.criterios)}</p>
            </div>
          </article>`
          )
          .join("")}
      </div>
    `;
  }

  function repertoriosHtml() {
    return `
      <div class="repertorios-grid">
        ${estado.repertorios
          .map(
            (r) => `
          <article class="repertorio">
            <div class="badges">
              <span class="badge vermelho">${escapar(r.area)}</span>
              ${r.tags ? `<span class="badge">${escapar(r.tags)}</span>` : ""}
            </div>
            <h3>${escapar(r.titulo)}</h3>
            <span class="autor">${escapar(r.autor || "Autoral")}</span>
            <p class="citacao">${escapar(r.citacao)}</p>
            <p class="aplicacao"><strong>Aplicação:</strong> ${escapar(r.aplicacao)}</p>
          </article>`
          )
          .join("")}
      </div>
    `;
  }

  function temasHtml() {
    return `
      <div class="temas-grid">
        ${estado.temas
          .map(
            (t) => `
          <article class="tema-card">
            <div class="badges">
              <span class="badge vermelho">Tema de treino</span>
              ${t.ano ? `<span class="badge">${t.ano}</span>` : ""}
            </div>
            <h3>${escapar(t.titulo)}</h3>
            <p>${escapar(t.proposta)}</p>
            <div class="motivadores"><strong style="color:var(--branco)">Repertório sugerido:</strong> ${escapar(t.textosMotivadores)}</div>
          </article>`
          )
          .join("")}
      </div>
    `;
  }

  // ------------------------------------------------------ editor de redação

  function rascunhoVazio() {
    return { id: null, titulo: "", tema: "", texto: "", checklist: [], criadoEm: null, atualizadoEm: null };
  }

  function novoTituloSugerido(tema) {
    return tema ? `Redação: ${tema}` : "Redação sem título";
  }

  function novaLinhaEstimada(texto) {
    const paragrafos = String(texto || "").split("\n");
    return paragrafos.reduce((total, linha) => total + Math.max(1, Math.ceil(linha.length / 62)), 0);
  }

  function novaRedacaoAtual(renderizar = true) {
    estado.redacaoAtual = rascunhoVazio();
    if (renderizar) renderRedacao();
  }

  function editorHtml() {
    if (!estado.redacaoAtual) estado.redacaoAtual = rascunhoVazio();
    const r = estado.redacaoAtual;
    const temas = new Set((estado.temas || []).map((t) => t.titulo));
    if (r.tema) temas.add(r.tema);
    const opcoesTema = [...temas].map((titulo) =>
      `<option value="${escapar(titulo)}" ${r.tema === titulo ? "selected" : ""}>${escapar(titulo)}</option>`
    ).join("");
    const checks = (estado.competencias || []).map((c) => `
      <label>
        <input type="checkbox" data-competencia-check="${c.numero}" ${(r.checklist || []).includes(Number(c.numero)) ? "checked" : ""}>
        <span><strong>C${c.numero}.</strong> ${escapar(c.titulo)}</span>
      </label>`).join("");
    const rascunhos = rascunhosHtml();
    const linhas = novaLinhaEstimada(r.texto);
    const palavras = String(r.texto || "").trim() ? String(r.texto).trim().split(/\s+/).length : 0;

    return `
      <div class="editor-redacao">
        <div class="editor-campo">
          <label class="campo">
            <span>Título do rascunho</span>
            <input id="redacao-titulo" type="text" maxlength="120" value="${escapar(r.titulo)}" placeholder="${escapar(novoTituloSugerido(r.tema))}">
          </label>
          <label class="campo" style="display:block;margin-top:.7rem">
            <span>Tema</span>
            <select id="redacao-tema">
              <option value="">Tema livre</option>
              ${opcoesTema}
            </select>
          </label>
          <textarea id="redacao-texto" maxlength="12000" aria-label="Texto da redação" placeholder="Escreva sua redação aqui. Estrutura sugerida: introdução com tese, dois parágrafos de desenvolvimento e conclusão com proposta de intervenção.">${escapar(r.texto)}</textarea>
          <div class="editor-contadores">
            <span id="redacao-linhas" class="${linhas > 30 ? "limite" : ""}">${linhas} linha(s) estimada(s)</span>
            <span id="redacao-caracteres">${String(r.texto || "").length} caracteres</span>
            <span id="redacao-palavras">${palavras} palavra(s)</span>
          </div>
          <div class="editor-acoes">
            <button class="botao" data-salvar-redacao>Salvar rascunho</button>
            <button class="botao-fantasma" data-nova-redacao>Novo</button>
            ${r.id ? '<button class="botao-fantasma" data-excluir-redacao>Excluir este</button>' : ""}
          </div>
          <p class="observacao-plano" id="redacao-status">${r.id ? "Rascunho salvo." : "Ainda não salvo."}</p>
        </div>
        <aside class="editor-lateral">
          <h3>Checklist das 5 competências</h3>
          <p>Marque o que você já revisou. Use antes de entregar.</p>
          <div class="checklist">${checks || '<p class="revisao-vazio">Competências ainda não carregaram.</p>'}</div>
          <p class="observacao-plano">${linhas > 30 ? "Acima de 30 linhas: corte repetição e conectivos longos." : "Meta do ENEM: 25 a 30 linhas."}</p>
        </aside>
      </div>
      <div class="rascunhos" id="lista-rascunhos">
        <h3>Rascunhos salvos</h3>
        ${rascunhos || '<p class="revisao-vazio">Nenhum rascunho salvo ainda.</p>'}
      </div>`;
  }

  function rascunhosHtml() {
    const lista = Estudos.listarRedacoes();
    if (!lista.length) return "";
    return lista.map((item) => {
      const linhas = novaLinhaEstimada(item.texto);
      const data = item.atualizadoEm
        ? new Date(item.atualizadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
        : "sem data";
      return `<div class="rascunho">
        <div><strong>${escapar(item.titulo)}</strong><span>${data} · ${linhas} linha(s) · ${String(item.texto || "").length} caracteres</span></div>
        <div class="editor-acoes">
          <button class="link-secao" data-abrir-redacao="${escapar(item.id)}">Abrir</button>
          <button class="link-secao" data-apagar-redacao="${escapar(item.id)}">Apagar</button>
        </div>
      </div>`;
    }).join("");
  }

  function atualizarContadoresRedacao() {
    const campo = $("#redacao-texto");
    if (!campo) return;
    const texto = campo.value || "";
    const linhas = novaLinhaEstimada(texto);
    const palavras = texto.trim() ? texto.trim().split(/\s+/).length : 0;
    const alvoLinhas = $("#redacao-linhas");
    if (alvoLinhas) {
      alvoLinhas.textContent = `${linhas} linha(s) estimada(s)`;
      alvoLinhas.classList.toggle("limite", linhas > 30);
    }
    const alvoCaracteres = $("#redacao-caracteres");
    if (alvoCaracteres) alvoCaracteres.textContent = `${texto.length} caracteres`;
    const alvoPalavras = $("#redacao-palavras");
    if (alvoPalavras) alvoPalavras.textContent = `${palavras} palavra(s)`;
  }

  function salvarRedacaoAtual(mostrarAviso) {
    const r = estado.redacaoAtual;
    if (!r) return;
    const campo = $("#redacao-texto");
    const titulo = $("#redacao-titulo");
    const tema = $("#redacao-tema");
    if (campo) r.texto = campo.value;
    if (titulo) r.titulo = titulo.value;
    if (tema) r.tema = tema.value;
    if (!String(r.texto || "").trim() && !r.id) {
      if (mostrarAviso) toast("Escreva algo antes de salvar.");
      return;
    }
    if (!String(r.titulo || "").trim()) r.titulo = novoTituloSugerido(r.tema);
    const salvo = Estudos.salvarRedacao(r);
    estado.redacaoAtual = { ...r, ...salvo };
    const status = $("#redacao-status");
    if (status) status.textContent = "Salvo neste navegador.";
    const lista = $("#lista-rascunhos");
    if (lista) {
      const html = rascunhosHtml();
      lista.innerHTML = `<h3>Rascunhos salvos</h3>${html || '<p class="revisao-vazio">Nenhum rascunho salvo ainda.</p>'}`;
    }
    if (mostrarAviso) toast("Rascunho salvo.");
  }

  function abrirRascunho(id) {
    const rascunho = Estudos.listarRedacoes().find((item) => item.id === id);
    if (!rascunho) {
      toast("Rascunho não encontrado.");
      return;
    }
    estado.redacaoAtual = { ...rascunho, checklist: Array.isArray(rascunho.checklist) ? rascunho.checklist : [] };
    estado.abaRedacao = "editor";
    renderRedacao();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function apagarRascunho(id) {
    if (!window.confirm("Apagar este rascunho? Não dá para desfazer.")) return;
    Estudos.excluirRedacao(id);
    if (estado.redacaoAtual && estado.redacaoAtual.id === id) estado.redacaoAtual = rascunhoVazio();
    renderRedacao();
    toast("Rascunho apagado.");
  }

  function excluirRascunhoAtual() {
    if (!estado.redacaoAtual || !estado.redacaoAtual.id) {
      novaRedacaoAtual();
      return;
    }
    apagarRascunho(estado.redacaoAtual.id);
  }

  // ------------------------------------------------------------ calendário

  async function carregarCalendario(mes) {
    const alvo = $("#view-calendario");
    if (alvo) alvo.innerHTML = '<div class="carregando">Carregando calendário…</div>';
    try {
      const [calendario, cronograma] = await Promise.all([
        api(`/api/calendario?mes=${encodeURIComponent(mes)}`),
        estado.cronograma ? Promise.resolve(estado.cronograma) : api("/api/cronograma")
      ]);
      estado.calendario = calendario;
      estado.cronograma = cronograma;
      estado.mesCalendario = calendario.mes;
      renderCalendario();
    } catch (erro) {
      if (alvo) alvo.innerHTML = erroHtml(erro.message);
    }
  }

  function renderCalendario() {
    const cal = estado.calendario;
    if (!cal) return;
    const minimo = estado.dashboard.hoje.slice(0, 7);
    const maximo = estado.dashboard.dataAlvo.slice(0, 7);
    const vazios = Array.from({ length: cal.vazios },
      () => '<div class="dia vazio" aria-hidden="true"></div>').join("");
    const dias = cal.dias.map((dia) => `
      <div class="dia fase-${dia.fase} ${dia.hoje ? "hoje" : ""} ${dia.alvo ? "alvo" : ""}"
           title="${escapar(rotuloDia(dia))}">
        <span class="dia-numero">${dia.dia}</span>
        ${dia.marcos.map((marco) => `<span class="dia-marco">${escapar(marco.titulo)}</span>`).join("")}
      </div>`).join("");

    const marcos = cal.marcos.length
      ? cal.marcos.map((marco) => `
        <article class="marco-card">
          <span class="marco-data">${escapar(formatarDiaCurto(marco.data))}</span>
          <div>
            <h3>${escapar(marco.titulo)}</h3>
            <p>${escapar(marco.descricao)}</p>
          </div>
          <span class="badge">${escapar(rotuloTipo(marco.tipo))}</span>
        </article>`).join("")
      : '<p class="filtro-vazio">Nenhum marco neste mês. Veja agosto a novembro de 2027 para simulado e reta final.</p>';

    const semana = estado.cronograma
      ? `<div class="semana">${estado.cronograma.dias.map(diaPlanoHtml).join("")}</div>
         <p class="observacao-plano">${escapar(estado.cronograma.observacao)}</p>`
      : '<p class="filtro-vazio">Cronograma indisponível no momento.</p>';
    const resumoPlano = !estado.cronograma
      ? ""
      : estado.cronograma.bloqueioNovo
        ? "Conteúdo novo bloqueado"
        : estado.cronograma.fase === 2
          ? "Temas médios/difíceis + simulado no sábado"
          : "Uma aula por dia + questões";

    $("#view-calendario").innerHTML = `
      <div class="calendario-topo">
        <div>
          <h2>Calendário até o ENEM</h2>
          <p>Navegue pelos meses, acompanhe os marcos e veja o plano dos próximos 7 dias.</p>
        </div>
        <div class="mes-nav">
          <button class="icone-botao" data-mes="anterior" aria-label="Mês anterior" ${cal.mes <= minimo ? "disabled" : ""}>←</button>
          <strong>${escapar(cal.titulo)}</strong>
          <button class="icone-botao" data-mes="proximo" aria-label="Próximo mês" ${cal.mes >= maximo ? "disabled" : ""}>→</button>
          <button class="botao-fantasma" data-mes="hoje">Hoje</button>
        </div>
      </div>

      <div class="calendario">
        <div class="calendario-semana" aria-hidden="true">
          <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
        </div>
        <div class="calendario-grade">${vazios}${dias}</div>
      </div>

      <div class="legenda-fases">
        <span class="legenda-item base">Fase 1 · Base</span>
        <span class="legenda-item aprofundamento">Fase 2 · Aprofundamento</span>
        <span class="legenda-item reta">Fase 3 · Reta final</span>
        <span class="legenda-item alvo">Dia do ENEM</span>
      </div>

      <section class="secao">
        <div class="secao-topo">
          <h2>Marcos do mês</h2>
          <p>${cal.marcos.length} marco(s)</p>
        </div>
        <div class="marcos-lista">${marcos}</div>
      </section>

      <section class="secao">
        <div class="secao-topo">
          <h2>Seu plano para os próximos 7 dias</h2>
          <p>${resumoPlano}</p>
        </div>
        ${semana}
      </section>
    `;
  }

  function diaPlanoHtml(dia) {
    const classeTipo = dia.tipo === "estudo" ? "vermelho" : dia.tipo === "revisao" ? "verde" : "";
    return `
      <article class="dia-plano ${dia.hoje ? "hoje" : ""}">
        <div class="dia-plano-topo">
          <span>${escapar(dia.diaSemana)}</span>
          <strong>${escapar(formatarDiaCurto(dia.data))}</strong>
        </div>
        <div class="badges">
          <span class="badge ${classeTipo}">${escapar(rotuloTipo(dia.tipo))}</span>
          <span class="badge">${dia.minutos} min</span>
        </div>
        <h3>${escapar(dia.titulo)}</h3>
        <p class="foco">${escapar(dia.foco)}</p>
        <ul class="tarefas">${tarefasHtml(dia.tarefas)}</ul>
      </article>`;
  }

  function tarefasHtml(tarefas) {
    return (tarefas || []).map((tarefa) => {
      if (tarefa.tipo === "aula") {
        return `<li><button class="tarefa" data-topico="${escapar(tarefa.topicoSlug)}">
          <span class="tarefa-tipo">Aula</span>
          <span>${escapar(tarefa.titulo)}<small>${escapar(tarefa.materia)}${tarefa.duracaoMin ? ` · ${tarefa.duracaoMin} min` : ""}</small></span>
        </button></li>`;
      }
      if (tarefa.tipo === "questoes" || tarefa.tipo === "simulado") {
        return `<li><button class="tarefa" data-treinar-materia="${escapar(tarefa.materiaSlug || "")}">
          <span class="tarefa-tipo">${tarefa.tipo === "simulado" ? "Simulado" : "Questões"}</span>
          <span>${escapar(tarefa.titulo)}<small>${tarefa.questoes || 0} questões</small></span>
        </button></li>`;
      }
      return `<li><span class="tarefa">
        <span class="tarefa-tipo">Revisão</span>
        <span>${escapar(tarefa.titulo)}${tarefa.topico ? `<small>${escapar(tarefa.topico)}</small>` : ""}</span>
      </span></li>`;
    }).join("");
  }

  function rotuloDia(dia) {
    const rotulo = formatarData(dia.data);
    if (!dia.marcos.length) return rotulo;
    return rotulo + " · " + dia.marcos.map((marco) => marco.titulo).join(" · ");
  }

  function rotuloTipo(tipo) {
    const rotulos = {
      estudo: "Estudo",
      revisao: "Revisão",
      simulado: "Simulado",
      prova: "Prova",
      conteudo: "Conteúdo"
    };
    return rotulos[tipo] || tipo;
  }

  function novoMes(ano, mes, delta) {
    const data = new Date(ano, mes - 1 + delta, 1);
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
  }

  function formatarDiaCurto(iso) {
    const [ano, mes, dia] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" })
      .format(new Date(ano, mes - 1, dia));
  }

  // --------------------------------------------------------------- backup

  const CHAVE_ESTADO = "enem2027:estado:v1";
  const CHAVE_BACKUP = "enem2027:backup:v1";
  const FORMATO_BACKUP = BackupCore.FORMATO;
  const VERSAO_BACKUP = BackupCore.VERSAO;

  let backupPendente = null;

  function dataParaIso(data) {
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
  }

  function hojeIsoLocal() {
    return dataParaIso(new Date());
  }

  const dataIsoValida = BackupCore.dataIsoValida;

  function lerEstadoSalvo() {
    try {
      const bruto = JSON.parse(localStorage.getItem(CHAVE_ESTADO) || "null");
      return bruto && typeof bruto === "object" && !Array.isArray(bruto) ? bruto : null;
    } catch (_) {
      return null;
    }
  }

  function lerMetaBackup() {
    try {
      const meta = JSON.parse(localStorage.getItem(CHAVE_BACKUP) || "null");
      return {
        ultimoBackup: meta && typeof meta.ultimoBackup === "string" ? meta.ultimoBackup : null,
        adiadoAte: meta && typeof meta.adiadoAte === "string" ? meta.adiadoAte : null
      };
    } catch (_) {
      return { ultimoBackup: null, adiadoAte: null };
    }
  }

  function salvarMetaBackup(meta) {
    try {
      localStorage.setItem(CHAVE_BACKUP, JSON.stringify({ versao: 1, ...meta }));
    } catch (_) {
      /* armazenamento indisponível */
    }
  }

  function temProgresso() {
    const dados = lerEstadoSalvo();
    if (!dados) return false;
    return (Array.isArray(dados.concluidas) && dados.concluidas.length > 0) ||
      (Array.isArray(dados.sessoes) && dados.sessoes.length > 0);
  }

  function precisaLembreteBackup() {
    if (!window.ENEM_ESTATICO || !temProgresso()) return false;
    const meta = lerMetaBackup();
    if (meta.adiadoAte && meta.adiadoAte >= hojeIsoLocal()) return false;
    if (!meta.ultimoBackup) return true;
    const ultimo = Date.parse(meta.ultimoBackup);
    if (!Number.isFinite(ultimo)) return true;
    return Date.now() - ultimo >= 7 * 24 * 60 * 60 * 1000;
  }

  function formatarDataHoraBackup(valor) {
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return "data desconhecida";
    return data.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatarMinutos(total) {
    const minutos = Math.max(0, Number(total) || 0);
    if (minutos < 60) return `${minutos} min`;
    const horas = Math.floor(minutos / 60);
    const resto = minutos % 60;
    return resto ? `${horas} h ${resto} min` : `${horas} h`;
  }

  const totaisEstado = BackupCore.totaisEstado;
  const mesclarEstados = BackupCore.mesclarEstados;

  function totaisEstudos(dados) {
    const e = Estudos.normalizar(dados);
    return {
      tentativas: e.tentativas.length,
      erros: Object.values(e.erros).filter((erro) => !erro.resolvido).length,
      flashcards: Object.keys(e.flashcards).length,
      redacoes: e.redacoes.length,
      simulados: e.simulados.length
    };
  }

  function mostrarPreviaBackup(resultado, arquivo) {
    const atual = lerEstadoSalvo() || { concluidas: [], sessoes: [], config: resultado.estado.config };
    const totalBackup = totaisEstado(resultado.estado);
    const totalAtual = totaisEstado(atual);
    const mesclado = mesclarEstados(atual, resultado.estado);
    const totalMesclado = totaisEstado(mesclado);
    const nome = arquivo && arquivo.name ? arquivo.name : "backup.json";
    const dataBackup = resultado.exportadoEm ||
      (arquivo && arquivo.lastModified ? new Date(arquivo.lastModified).toISOString() : null);

    backupPendente = { resultado, mesclado, estudos: resultado.estudos || null };

    const arquivoAlvo = $("#backup-previa-arquivo");
    if (arquivoAlvo) {
      arquivoAlvo.textContent = `${nome} · ${dataBackup ? "exportado em " + formatarDataHoraBackup(dataBackup) : "data de exportação não informada"}`;
    }

    const totalEstudos = totaisEstudos(resultado.estudos);
    const totais = $("#backup-totais");
    if (totais) {
      totais.innerHTML = `
        <div><dt>Aulas concluídas</dt><dd>${totalBackup.aulas}</dd></div>
        <div><dt>Sessões</dt><dd>${totalBackup.sessoes}</dd></div>
        <div><dt>Tempo estudado</dt><dd>${formatarMinutos(totalBackup.minutos)}</dd></div>
        <div><dt>Questões respondidas</dt><dd>${totalEstudos.tentativas}</dd></div>
        <div><dt>Erros pendentes</dt><dd>${totalEstudos.erros}</dd></div>
        <div><dt>Flashcards estudados</dt><dd>${totalEstudos.flashcards}</dd></div>
        <div><dt>Redações</dt><dd>${totalEstudos.redacoes}</dd></div>
        <div><dt>Simulados</dt><dd>${totalEstudos.simulados}</dd></div>`;
    }

    const comparacao = $("#backup-comparacao");
    if (comparacao) {
      const atualTexto = totalAtual.aulas || totalAtual.sessoes
        ? `Atual: ${totalAtual.aulas} aula(s), ${totalAtual.sessoes} sessão(ões), ${formatarMinutos(totalAtual.minutos)}.`
        : "Não há progresso atual.";
      comparacao.textContent = `${atualTexto} Depois de mesclar: ${totalMesclado.aulas} aula(s), ${totalMesclado.sessoes} sessão(ões), ${formatarMinutos(totalMesclado.minutos)} (+${totalMesclado.aulas - totalAtual.aulas} aulas, +${totalMesclado.sessoes - totalAtual.sessoes} sessões, +${totalMesclado.minutos - totalAtual.minutos} min). Também entram ${totalEstudos.tentativas} tentativa(s), ${totalEstudos.erros} erro(s), ${totalEstudos.flashcards} flashcard(s), ${totalEstudos.redacoes} redação(ões) e ${totalEstudos.simulados} simulado(s) do arquivo. Ao mesclar, as configurações atuais serão mantidas.`;
    }

    const previa = $("#backup-previa");
    if (previa) previa.classList.remove("oculto");
    mostrarStatusBackup("Backup válido. Confira a prévia antes de escolher o que fazer.", false);
  }

  function aplicarBackupPendente(modo) {
    if (!backupPendente) return;
    if (modo === "substituir" && temProgresso() &&
        !window.confirm("Substituir todo o progresso atual pelo conteúdo do backup? Esta ação não pode ser desfeita sem outro backup.")) {
      mostrarStatusBackup("Importação cancelada. Nada foi alterado.", false);
      return;
    }

    const estadoNovo = modo === "mesclar" ? backupPendente.mesclado : backupPendente.resultado.estado;
    try {
      if (backupPendente.estudos) {
        const estudosNovos = modo === "mesclar"
          ? Estudos.mesclar(Estudos.ler(), backupPendente.estudos)
          : Estudos.normalizar(backupPendente.estudos);
        Estudos.salvar(estudosNovos);
      }
      localStorage.setItem(CHAVE_ESTADO, JSON.stringify(estadoNovo));
      const meta = lerMetaBackup();
      meta.ultimoBackup = new Date().toISOString();
      meta.adiadoAte = null;
      salvarMetaBackup(meta);
      mostrarStatusBackup(
        modo === "mesclar"
          ? "Backup mesclado ao progresso atual. Recarregando..."
          : "Backup restaurado. Recarregando...",
        false
      );
      setTimeout(() => window.location.reload(), 700);
    } catch (erro) {
      mostrarStatusBackup("Não foi possível aplicar o backup: " + erro.message, true);
    }
  }

  function cancelarPreviaBackup() {
    backupPendente = null;
    const previa = $("#backup-previa");
    if (previa) previa.classList.add("oculto");
    const entrada = $("#arquivo-backup");
    if (entrada) entrada.value = "";
    mostrarStatusBackup("Importação cancelada. Nada foi alterado.", false);
  }

  function htmlLembreteBackup() {
    if (!precisaLembreteBackup()) return "";
    const meta = lerMetaBackup();
    const detalhe = meta.ultimoBackup
      ? `Último backup: ${escapar(formatarDataHoraBackup(meta.ultimoBackup))}.`
      : "Você ainda não fez nenhum backup.";
    return `
      <section class="secao">
        <div class="cartao backup-lembrete">
          <div>
            <strong>Proteja seu progresso</strong>
            <p>Ele fica somente neste navegador. ${detalhe} Baixe um arquivo JSON para restaurar aulas, minutos, questões, erros, flashcards, redações e simulados se limpar os dados ou trocar de aparelho.</p>
          </div>
          <div class="backup-lembrete-acoes">
            <button class="botao" data-baixar-backup>Baixar backup</button>
            <button class="link-secao" data-backup-depois>Lembrar depois</button>
          </div>
        </div>
      </section>`;
  }

  function atualizarBackupConfig() {
    const bloco = $("#backup-local");
    if (!bloco) return;
    bloco.classList.toggle("oculto", !window.ENEM_ESTATICO);
    if (!window.ENEM_ESTATICO) return;

    const meta = lerMetaBackup();
    const ultimo = $("#backup-ultimo");
    if (ultimo) {
      ultimo.textContent = meta.ultimoBackup
        ? `Último backup: ${formatarDataHoraBackup(meta.ultimoBackup)}.`
        : "Nenhum backup feito ainda.";
    }
    backupPendente = null;
    const previa = $("#backup-previa");
    if (previa) previa.classList.add("oculto");
    const status = $("#backup-status");
    if (status) {
      status.textContent = "";
      status.classList.add("oculto");
      status.classList.remove("erro");
    }
  }

  function mostrarStatusBackup(mensagem, erro) {
    const alvo = $("#backup-status");
    if (!alvo) return;
    alvo.textContent = mensagem;
    alvo.classList.remove("oculto");
    alvo.classList.toggle("erro", Boolean(erro));
  }

  const validarBackup = BackupCore.validarBackup;

  function baixarBackup() {
    if (!window.ENEM_ESTATICO) return;
    try {
      const salvo = lerEstadoSalvo();
      const config = (salvo && salvo.config) || estado.config || {};
      const dataAlvo = dataIsoValida(config.dataAlvo)
        ? config.dataAlvo
        : (estado.dashboard ? estado.dashboard.dataAlvo : "2027-11-07");
      const minutosMeta = Number.isInteger(Number(config.metaDiariaMinutos))
        ? Number(config.metaDiariaMinutos)
        : (estado.dashboard ? estado.dashboard.meta.minutosMeta : 90);
      const questoesMeta = Number.isInteger(Number(config.metaQuestoesDia))
        ? Number(config.metaQuestoesDia)
        : (estado.dashboard ? estado.dashboard.meta.questoesMeta : 20);

      const backup = {
        formato: FORMATO_BACKUP,
        versao: VERSAO_BACKUP,
        exportadoEm: new Date().toISOString(),
        estado: {
          concluidas: Array.isArray(salvo && salvo.concluidas) ? salvo.concluidas : [],
          sessoes: Array.isArray(salvo && salvo.sessoes) ? salvo.sessoes : [],
          config: {
            dataAlvo,
            metaDiariaMinutos: minutosMeta,
            metaQuestoesDia: questoesMeta
          }
        },
        estudos: Estudos.ler()
      };

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `enem-2027-timao-backup-${hojeIsoLocal()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      const meta = lerMetaBackup();
      meta.ultimoBackup = new Date().toISOString();
      meta.adiadoAte = null;
      salvarMetaBackup(meta);
      atualizarBackupConfig();
      if (estado.dashboard) renderPainel();
      toast("Backup baixado. Guarde o arquivo em um lugar seguro.");
    } catch (erro) {
      mostrarStatusBackup("Não foi possível gerar o backup: " + erro.message, true);
      toast("Não foi possível gerar o backup. Tente novamente.");
    }
  }

  function importarBackupArquivo(arquivo) {
    if (!arquivo || !window.ENEM_ESTATICO) return;
    if (arquivo.size > 6 * 1024 * 1024) {
      mostrarStatusBackup("O arquivo é grande demais. Use um backup gerado por este site.", true);
      return;
    }

    const previa = $("#backup-previa");
    if (previa) previa.classList.add("oculto");
    backupPendente = null;

    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        const bruto = JSON.parse(String(leitor.result || ""));
        const resultado = validarBackup(bruto);
        resultado.estudos = bruto.estudos && typeof bruto.estudos === "object" && !Array.isArray(bruto.estudos)
          ? Estudos.normalizar(bruto.estudos)
          : null;
        mostrarPreviaBackup(resultado, arquivo);
      } catch (erro) {
        mostrarStatusBackup("Backup inválido: " + erro.message, true);
      }
    };
    leitor.onerror = () => mostrarStatusBackup("Não foi possível ler o arquivo.", true);
    leitor.readAsText(arquivo);
  }

  function adiarBackup() {
    const meta = lerMetaBackup();
    const data = new Date();
    data.setDate(data.getDate() + 3);
    meta.adiadoAte = dataParaIso(data);
    salvarMetaBackup(meta);
    if (estado.dashboard) renderPainel();
    toast("Tudo bem. O lembrete de backup volta em 3 dias.");
  }

  // ---------------------------------------------------------- configuração

  function abrirConfig() {
    const config = estado.config;
    if (!config) return;
    $("#config-data").value = config.dataAlvo;
    $("#config-minutos").value = config.metaDiariaMinutos;
    $("#config-questoes").value = config.metaQuestoesDia;
    $("#config-erro").classList.add("oculto");
    atualizarBackupConfig();
    $("#modal-config").classList.remove("oculto");
    $("#config-data").focus();
  }

  function fecharConfig() {
    $("#modal-config").classList.add("oculto");
  }

  async function salvarConfig(evento) {
    evento.preventDefault();
    const erro = $("#config-erro");
    erro.classList.add("oculto");

    const corpo = {
      dataAlvo: $("#config-data").value,
      metaDiariaMinutos: Number($("#config-minutos").value),
      metaQuestoesDia: Number($("#config-questoes").value)
    };

    try {
      const atualizada = await api("/api/configuracoes", {
        method: "PUT",
        body: JSON.stringify(corpo)
      });
      estado.config = atualizada;
      fecharConfig();
      toast("Configurações salvas.");
      await recarregarPainel();
      estado.calendario = null;
      estado.mesCalendario = estado.dashboard.hoje.slice(0, 7);
      if (estado.view === "calendario") {
        await carregarCalendario(estado.mesCalendario);
      }
    } catch (falha) {
      erro.textContent = falha.message;
      erro.classList.remove("oculto");
    }
  }

  async function recarregarPainel() {
    const [dashboard, materias] = await Promise.all([
      api("/api/dashboard"),
      api("/api/materias")
    ]);
    estado.dashboard = dashboard;
    estado.materias = materias;
    try {
      estado.cronograma = await api("/api/cronograma");
    } catch (_) {
      /* o painel continua sem o plano */
    }
    aplicarUrgencia(dashboard.urgencia);
    renderPainel();
  }

  // ------------------------------------------------------------ utilidades

  let timerToast = null;

  function toast(mensagem) {
    const elemento = $("#toast");
    elemento.textContent = mensagem;
    elemento.classList.remove("oculto");
    clearTimeout(timerToast);
    timerToast = setTimeout(() => elemento.classList.add("oculto"), 3200);
  }

  function erroHtml(mensagem) {
    return `
      <div class="filtro-vazio">
        <p>Não foi possível carregar o conteúdo.</p>
        <p style="margin-top:.4rem">${escapar(mensagem)}</p>
        <button class="botao" data-recarregar style="margin-top:1rem">Recarregar</button>
      </div>
    `;
  }

  // ----------------------------------------------------------------- boot

  async function iniciar() {
    ligarEventos();

    try {
      const [dashboard, materias, topicos] = await Promise.all([
        api("/api/dashboard"),
        api("/api/materias"),
        api("/api/topicos")
      ]);

      estado.dashboard = dashboard;
      estado.materias = materias;
      estado.topicos = topicos;
      estado.mesCalendario = dashboard.hoje.slice(0, 7);
      estado.config = {
        dataAlvo: dashboard.dataAlvo,
        metaDiariaMinutos: dashboard.meta.minutosMeta,
        metaQuestoesDia: dashboard.meta.questoesMeta
      };

      try {
        estado.cronograma = await api("/api/cronograma");
      } catch (_) {
        estado.cronograma = null;
      }

      aplicarUrgencia(dashboard.urgencia);
      renderPainel();
      renderTrilhas();
    } catch (erro) {
      $("#view-painel").innerHTML = erroHtml(erro.message);
      return;
    }

    try {
      await carregarQuestoes();
    } catch (erro) {
      $("#view-questoes").innerHTML = erroHtml(erro.message);
    }

    try {
      estado.flashcards = await api("/api/flashcards");
    } catch (_) {
      estado.flashcards = [];
    }

    try {
      await carregarRedacao();
    } catch (erro) {
      $("#view-redacao").innerHTML = erroHtml(erro.message);
    }

    if (estado.view === "revisao") renderRevisao();
    if (estado.view === "painel") renderPainel();
  }

  document.addEventListener("DOMContentLoaded", iniciar);
})();
