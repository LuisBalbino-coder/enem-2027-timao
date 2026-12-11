/* Leitor em voz alta do ENEM 2027 Timão.
   Lê o conteúdo da aba aberta, destaca o bloco em leitura e para ao trocar de aba.
   Usa a API speechSynthesis do navegador. No Linux, alguns navegadores precisam da
   voz do sistema habilitada (Brave: --enable-speech-dispatcher; Chrome já funciona). */
(() => {
  "use strict";

  const LIMITE = 180;
  const synth = window.speechSynthesis;
  const SELETOR = "h1, h2, h3, h4, p, li, blockquote, summary";
  const IGNORAR = ".topo, .abas, .tts-ignorar, .botao-concluir, .backup-local, .toast, noscript";
  const ICONE_LER = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 4v16l13-8L7 4z"/></svg>';
  const ICONE_PAUSAR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';

  let fila = [];
  let proximo = 0;
  let situacao = "parado"; // parado | lendo | pausado
  let blocoAtual = null;
  let voz = null;
  let avisoSemVoz = false;

  const botao = () => document.getElementById("botao-tts");
  const rotulo = () => document.getElementById("tts-label");

  function normalizar(texto) {
    return String(texto || "").replace(/\s+/g, " ").trim();
  }

  function visivel(el) {
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }

  function blocos() {
    const view = document.querySelector(".view.ativa");
    if (!view) return [];
    const vistos = new Set();
    const lista = [];
    view.querySelectorAll(SELETOR).forEach((el) => {
      if (el.closest("details:not([open])")) return;
      if (!visivel(el) || el.closest(IGNORAR)) return;
      const texto = normalizar(el.textContent);
      if (!texto || vistos.has(texto)) return;
      vistos.add(texto);
      lista.push({ texto, el });
    });
    return lista;
  }

  function dividir(texto) {
    const frases = texto.match(/[^.!?…]+[.!?…]+["”']?|\S[^.!?…]*$/g) || [texto];
    const partes = [];
    let atual = "";
    frases.forEach((frase) => {
      const limpa = normalizar(frase);
      if (!limpa) return;
      if (!atual) atual = limpa;
      else if ((atual + " " + limpa).length <= LIMITE) atual += " " + limpa;
      else {
        partes.push(atual);
        atual = limpa;
      }
    });
    if (atual) partes.push(atual);

    const saida = [];
    partes.forEach((parte) => {
      let resto = parte;
      while (resto.length > LIMITE) {
        let corte = resto.lastIndexOf(" ", LIMITE);
        if (corte < 60) corte = LIMITE;
        saida.push(resto.slice(0, corte).trim());
        resto = resto.slice(corte).trim();
      }
      if (resto) saida.push(resto);
    });
    return saida;
  }

  function escolherVoz() {
    if (!synth) return null;
    const vozes = synth.getVoices();
    if (!vozes.length) return null;
    voz = vozes.find((v) => /^pt[-_]?BR/i.test(v.lang)) ||
          vozes.find((v) => /^pt/i.test(v.lang)) ||
          null;
    return voz;
  }

  let timerAviso = null;

  function avisar(mensagem) {
    const elemento = document.getElementById("toast");
    if (!elemento) return;
    elemento.textContent = mensagem;
    elemento.classList.remove("oculto");
    clearTimeout(timerAviso);
    timerAviso = setTimeout(() => elemento.classList.add("oculto"), 8000);
  }

  function pintar() {
    const btn = botao();
    if (!btn) return;
    const ativo = situacao === "lendo";
    btn.setAttribute("aria-pressed", ativo ? "true" : "false");
    btn.setAttribute("aria-label", ativo ? "Pausar leitura" : situacao === "pausado" ? "Continuar leitura" : "Ler em voz alta");
    btn.title = ativo ? "Pausar leitura" : situacao === "pausado" ? "Continuar leitura" : "Ler esta seção em voz alta";
    const icone = ativo ? "pausar" : "ler";
    if (btn.dataset.icone !== icone) {
      btn.dataset.icone = icone;
      btn.innerHTML = ativo ? ICONE_PAUSAR : ICONE_LER;
    }
    const txt = rotulo();
    const novoRotulo = ativo ? "Pausar" : situacao === "pausado" ? "Continuar" : "Ler";
    if (txt && txt.textContent !== novoRotulo) txt.textContent = novoRotulo;
  }

  function limparDestaque() {
    if (blocoAtual) blocoAtual.classList.remove("tts-lendo");
    blocoAtual = null;
  }

  function destacar(el) {
    if (blocoAtual === el) return;
    limparDestaque();
    blocoAtual = el;
    el.classList.add("tts-lendo");
    try {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (_) {
      el.scrollIntoView();
    }
  }

  function parar(silencioso) {
    if (synth) {
      try { synth.cancel(); } catch (_) { /* ignora */ }
    }
    situacao = "parado";
    fila = [];
    proximo = 0;
    limparDestaque();
    pintar();
    if (!silencioso) avisar("Leitura parada.");
  }

  function falarProximo() {
    if (situacao !== "lendo") return;
    if (proximo >= fila.length) {
      parar(true);
      avisar("Fim da leitura.");
      return;
    }
    const item = fila[proximo++];
    destacar(item.el);

    const fala = new SpeechSynthesisUtterance(item.texto);
    fala.lang = "pt-BR";
    fala.rate = 0.98;
    fala.pitch = 1;
    fala.volume = 1;
    if (voz) fala.voice = voz;

    fala.onend = () => {
      if (situacao === "lendo") falarProximo();
    };
    fala.onerror = (evento) => {
      const erro = evento && evento.error;
      if (erro === "interrupted" || erro === "canceled") return;
      if (!avisoSemVoz) {
        avisoSemVoz = true;
        avisar("Sem voz neste navegador. Abra o site no Google Chrome. No Brave, inicie com --enable-speech-dispatcher.");
      }
      parar(true);
    };

    try {
      synth.speak(fala);
    } catch (_) {
      avisar("Não foi possível iniciar a leitura neste navegador.");
      parar(true);
    }
  }

  function iniciar() {
    if (!synth) {
      avisar("Seu navegador não suporta leitura em voz alta.");
      return;
    }
    const lista = blocos();
    if (!lista.length) {
      avisar("Não há texto para ler nesta tela.");
      return;
    }
    try { synth.cancel(); } catch (_) { /* ignora */ }
    escolherVoz();
    fila = [];
    lista.forEach((bloco) => {
      dividir(bloco.texto).forEach((texto) => fila.push({ texto, el: bloco.el }));
    });
    proximo = 0;
    situacao = "lendo";
    pintar();
    falarProximo();
    if (!voz) avisar("Lendo com a voz padrão do navegador.");
  }

  function alternar() {
    if (!synth) {
      avisar("Seu navegador não suporta leitura em voz alta.");
      return;
    }
    if (situacao === "lendo") {
      try { synth.pause(); } catch (_) { /* ignora */ }
      situacao = "pausado";
      pintar();
      return;
    }
    if (situacao === "pausado") {
      try { synth.resume(); } catch (_) { /* ignora */ }
      situacao = "lendo";
      pintar();
      return;
    }
    iniciar();
  }

  function ligarBotao() {
    const btn = botao();
    if (!btn || btn.dataset.ttsLigado === "true") return;
    btn.dataset.ttsLigado = "true";
    btn.addEventListener("click", alternar);
  }

  function montarBotao() {
    let btn = botao();
    if (btn) {
      ligarBotao();
      pintar();
      return;
    }
    const config = document.getElementById("abrir-config");
    if (!config || !config.parentElement) return;
    const caixa = document.createElement("div");
    caixa.className = "botao-audiolivro";
    btn = document.createElement("button");
    btn.type = "button";
    btn.id = "botao-tts";
    btn.className = "icone-botao tts-btn";
    btn.innerHTML = ICONE_LER;
    const label = document.createElement("span");
    label.className = "tts-label";
    label.id = "tts-label";
    label.textContent = "Ler";
    caixa.appendChild(btn);
    caixa.appendChild(label);
    config.parentElement.insertBefore(caixa, config.nextSibling);
    ligarBotao();
    pintar();
  }

  function vigiarTrocaDeTela() {
    const main = document.getElementById("conteudo");
    if (!main) return;
    new MutationObserver((mudancas) => {
      const trocouTela = mudancas.some((m) =>
        m.target.classList && m.target.classList.contains("view"));
      if (trocouTela && situacao !== "parado") parar(true);
    }).observe(main, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  function start() {
    if (!synth) {
      const btn = botao();
      if (btn) {
        btn.disabled = true;
        btn.title = "Seu navegador não suporta leitura em voz alta";
      }
      return;
    }
    try { synth.getVoices(); } catch (_) { /* ignora */ }
    synth.addEventListener("voiceschanged", escolherVoz);
    montarBotao();
    // O app.js redesenha o cabeçalho? Observa apenas para religar o mesmo botão.
    const topo = document.querySelector("header.topo");
    if (topo) {
      new MutationObserver(() => montarBotao()).observe(topo, { childList: true, subtree: true });
    }
    vigiarTrocaDeTela();
    document.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape" && situacao !== "parado") parar(true);
    });
    window.addEventListener("beforeunload", () => parar(true));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  window.Leitor = {
    alternar,
    parar,
    textoAtual: () => blocos().map((bloco) => bloco.texto)
  };
})();
