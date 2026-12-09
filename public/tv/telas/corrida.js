// A Pirâmide na TV, em rodadas com a mesma pergunta para todos.
// Referência: teste/teste-piramide-final.html.
//
// A tela tem dois modos:
//  - "rodada": ataque, leitura e resposta. A tela é da pergunta, com o tempo e
//    um cartão por jogador (andar, poder do andar, ordem de acerto).
//  - "subida": a pirâmide ocupa a tela toda. Os bichos sobem um de cada vez,
//    na ordem de acerto, e ela fica parada uns segundos antes da próxima rodada.
window.TelaCorrida = (() => {
  const ICONE_PODER = { congelamento: "🧊", mordicadores: "😬", nevoa: "🌫️" };
  const NOME_PODER = { congelamento: "Congelamento", mordicadores: "Mordicadores", nevoa: "Névoa" };
  const COR_PODER = { congelamento: "azul", mordicadores: "laranja", nevoa: "roxo" };
  const NOME_NIVEL = { facil: "Fácil", medio: "Médio", dificil: "Difícil" };

  let piramide = null;
  let totalAndares = 16;
  let andaresColetivos = 0;
  let poderesPorAndar = ["congelamento", "mordicadores", "nevoa"];
  let token = 0;
  let intervalo = null;
  let ordemDeEntrada = [];
  const jogadores = new Map(); // id -> { id, nome, avatar, posicao, conectado }
  const acertos = new Map(); // id -> ordem, na pergunta atual
  let alternativas = [];

  const $ = (id) => document.getElementById(id);
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function status(texto, vitoria = false) {
    const e = $("cr-status");
    e.textContent = texto;
    e.classList.toggle("vitoria", vitoria);
  }

  function poderDoAndar(andar) {
    const n = poderesPorAndar.length;
    return poderesPorAndar[((andar % n) + n) % n];
  }
  const coletivo = (andar) => andaresColetivos > 0 && andar > totalAndares - andaresColetivos;
  const nomeAndar = (n) => (n <= 0 ? "o chão" : n >= totalAndares ? "o topo" : `o andar ${n}`);
  const rotuloAndar = (n) => (n <= 0 ? "Chão" : n >= totalAndares ? "Topo 🏆" : `Andar ${n}`);
  const comBicho = (j) => `${j.avatar ? j.avatar.emoji + " " : ""}${j.nome}`;

  function modo(m) {
    const tela = $("tela-piramide");
    if (tela.dataset.modo === m) return;
    tela.dataset.modo = m;
    // a pirâmide estava escondida: mede de novo no tamanho da tela inteira
    if (m === "subida" && piramide) piramide.redimensionar();
  }

  function atualizarJogadores(lista) {
    for (const j of lista || []) jogadores.set(j.id, { ...(jogadores.get(j.id) || {}), ...j });
  }

  // ---------- montagem ----------

  // payload: { totalAndares, andaresColetivos, poderesPorAndar, jogadores: [{ id, nome, avatar, posicao }] }
  function montar(payload, ordem) {
    parar();
    ordemDeEntrada = ordem;
    totalAndares = payload.totalAndares;
    andaresColetivos = payload.andaresColetivos || 0;
    if (payload.poderesPorAndar) poderesPorAndar = payload.poderesPorAndar;
    atualizarJogadores(payload.jogadores);

    const tela = $("tela-piramide");
    tela.dataset.modo = "subida"; // mede com a área visível
    piramide = Piramide3D.criar({
      raiz: tela,
      area: $("cr-area"),
      totalAndares,
      // a pirâmide ocupa a tela toda: a altura projetada é bem menor que a largura
      alturaEmBlocos: totalAndares * 0.9,
      maxBloco: 140,
      andaresVermelhos: andaresColetivos,
      iconeDoAndar: (pos) => ICONE_PODER[poderDoAndar(pos)] || "",
      poderDoAndar,
    });
    piramide.desenhar();
    const faixas = Piramide3D.distribuirFaixas(
      ordem.filter((j) => payload.jogadores.some((p) => p.id === j.id))
    );
    for (const j of payload.jogadores) {
      const s = piramide.adicionar(j, faixas.get(j.id) || { lado: "esquerda", faixa: 0.5 }, j.posicao);
      s.animal.classList.add("visivel");
    }
    marcarConexao(payload.jogadores);
    tela.dataset.modo = "rodada";
    montarLegenda();
    legenda();
  }

  // o card ao lado da pirâmide: cada poder com a sua cor, e a zona vermelha
  function montarLegenda() {
    const itens = poderesPorAndar.map((p) => {
      const item = el("div", `cr-legenda-item poder-${p}`);
      item.append(el("span", "cr-legenda-icone", ICONE_PODER[p]),
        el("span", "cr-legenda-texto", ""));
      item.lastChild.append(el("b", "", NOME_PODER[p]), el("small", "", `cor ${COR_PODER[p]}`));
      return item;
    });
    if (andaresColetivos > 0) {
      const item = el("div", "cr-legenda-item vermelha");
      item.append(el("span", "cr-legenda-icone", "🔴"), el("span", "cr-legenda-texto", ""));
      item.lastChild.append(el("b", "", "Ataque em todos"),
        el("small", "", `cor vermelha · andar ${totalAndares - andaresColetivos + 1}+`));
      itens.push(item);
    }
    $("cr-legenda").replaceChildren(el("p", "cr-legenda-titulo", "Poder de cada andar"), ...itens);
  }

  function garantir(payload, ordem) {
    if (!piramide) montar(payload, ordem);
    else posicionar(payload.jogadores);
  }

  function montado() {
    return piramide !== null;
  }

  // coloca cada um no andar certo sem animar
  function posicionar(lista) {
    atualizarJogadores(lista);
    if (!piramide) return;
    for (const j of lista || []) {
      const s = piramide.animais.get(j.id);
      if (s && s.nivel !== j.posicao) piramide.colocar(s, j.posicao);
    }
    marcarConexao(lista);
  }

  function marcarConexao(lista) {
    atualizarJogadores(lista);
    if (piramide) {
      for (const j of lista || []) {
        const s = piramide.animais.get(j.id);
        if (s) s.animal.classList.toggle("desconectado", j.conectado === false);
      }
    }
    for (const card of $("cr-jogadores").children) {
      const j = jogadores.get(card.dataset.id);
      if (j) card.classList.toggle("desconectado", j.conectado === false);
    }
  }

  // ---------- modo rodada ----------

  function limparTimer() {
    clearInterval(intervalo);
    intervalo = null;
  }

  function contar(rotulo, ms, classe) {
    limparTimer();
    const timer = $("cr-timer");
    timer.className = `cr-timer ${classe}`;
    $("cr-timer-rotulo").textContent = rotulo;
    const numero = $("cr-timer-numero");
    const inicio = Date.now();
    const atualizar = () => {
      const resta = Math.max(0, ms - (Date.now() - inicio));
      const seg = Math.ceil(resta / 1000);
      numero.textContent = String(seg);
      timer.classList.toggle("urgente", classe === "resposta" && seg <= 5 && seg > 0);
      timer.style.setProperty("--fracao", String(ms > 0 ? resta / ms : 0));
      if (resta <= 0) limparTimer();
    };
    atualizar();
    intervalo = setInterval(atualizar, 100);
  }

  // Um cartão por jogador, do mais alto para o mais baixo. `extra(j)` decide o
  // que vai embaixo do nome: o poder do andar (no ataque) ou o acerto (na pergunta).
  function cartoes(extra) {
    const lista = [...jogadores.values()].sort((a, b) => b.posicao - a.posicao ||
      ordemDeEntrada.findIndex((o) => o.id === a.id) - ordemDeEntrada.findIndex((o) => o.id === b.id));
    $("cr-jogadores").replaceChildren(...lista.map((j) => {
      const card = el("li", "cr-jogador");
      card.dataset.id = j.id;
      card.style.setProperty("--cor", j.avatar ? j.avatar.cor : "#94a3b8");
      card.classList.toggle("zona-vermelha", coletivo(j.posicao));
      card.classList.toggle("desconectado", j.conectado === false);
      const andar = el("span", "cr-jogador-andar", rotuloAndar(j.posicao));
      card.append(el("span", "cr-jogador-bicho", j.avatar ? j.avatar.emoji : "❔"), el("span", "cr-jogador-nome", j.nome), andar);
      card.append(extra(j));
      return card;
    }));
  }

  function legenda() {
    const painel = $("cr-painel");
    painel.dataset.fase = "legenda";
    $("cr-rodada").textContent = "Pirâmide do Conhecimento";
    $("cr-categoria").textContent = "";
    $("cr-pergunta").textContent = "A mesma pergunta para todos. Quem acerta primeiro sobe mais!";
    $("cr-timer").className = "cr-timer oculto";
    $("cr-regras").replaceChildren(
      ...["🥇 1º sobe 4", "🥈 2º sobe 3", "🥉 3º sobe 2", "✅ Demais sobem 1"].map((t) => el("li", "cr-regra", t))
    );
    cartoes(() => el("span", "cr-jogador-extra", ""));
    status("🏁 Valendo! Quem acerta primeiro sobe mais: até 4 andares");
  }

  // escolha de alvo: cada um ataca com o poder do andar em que está
  function ataque(msg) {
    token++; // uma subida atrasada não mexe mais nesta fase
    modo("rodada");
    $("cr-painel").dataset.fase = "ataque";
    $("cr-rodada").textContent = `Rodada ${msg.rodada || 1} · Ataque`;
    $("cr-categoria").textContent = "";
    $("cr-pergunta").textContent = "Cada um ataca com o poder do seu andar";
    const zona = andaresColetivos > 0 ? totalAndares - andaresColetivos + 1 : null;
    const regras = poderesPorAndar.map((p) => el("li", `cr-regra poder poder-${p}`, `${ICONE_PODER[p]} ${NOME_PODER[p]}`));
    if (zona) regras.push(el("li", "cr-regra vermelha", `🔴 Andar ${zona} em diante: ataque em todos`));
    $("cr-regras").replaceChildren(...regras);
    cartoes((j) => {
      const p = poderDoAndar(j.posicao);
      const extra = el("span", `cr-jogador-extra poder poder-${p}`, `${ICONE_PODER[p]} ${NOME_PODER[p]}`);
      if (coletivo(j.posicao)) extra.append(el("b", "", " em todos"));
      return extra;
    });
    contar("Escolhendo os alvos", msg.tempoLimiteMs, "ataque");
    status("🎯 Escolham em quem atacar no celular");
  }

  // perguntaPiramide: a pergunta da rodada, na leitura
  function pergunta(msg) {
    token++;
    modo("rodada");
    atualizarJogadores(msg.jogadores);
    acertos.clear();
    alternativas = msg.alternativas || [];
    $("cr-painel").dataset.fase = "pergunta";
    $("cr-rodada").textContent = `Rodada ${msg.rodada} · ${NOME_NIVEL[msg.dificuldade] || ""}`;
    $("cr-categoria").textContent = msg.categoria;
    $("cr-pergunta").textContent = msg.pergunta;
    $("cr-regras").replaceChildren();
    cartaoDeResposta();
    if (msg.tempoLeituraMs > 0) {
      contar("Leia com atenção", msg.tempoLeituraMs, "leitura");
      status("📖 Leiam a pergunta…");
    }
  }

  function cartaoDeResposta() {
    cartoes((j) => {
      const ordem = acertos.get(j.id);
      return ordem
        ? el("span", "cr-jogador-extra acertou", `✅ ${ordem}º a acertar`)
        : el("span", "cr-jogador-extra pensando", "🤔 pensando…");
    });
  }

  function iniciarResposta(msg) {
    contar("Tempo para acertar", msg.tempoLimiteMs, "resposta");
    status("⚡ Valendo! Errou? Tente outra.");
  }

  // progressoRodadaPiramide { acertaram: [{ id, ordem }], total }
  function progresso(msg) {
    for (const a of msg.acertaram) acertos.set(a.id, a.ordem);
    for (const card of $("cr-jogadores").children) {
      const ordem = acertos.get(card.dataset.id);
      const extra = card.querySelector(".cr-jogador-extra");
      if (ordem && !extra.classList.contains("acertou")) {
        extra.className = "cr-jogador-extra acertou";
        extra.textContent = `✅ ${ordem}º a acertar`;
        card.classList.add("acertou");
      }
    }
    const faltam = msg.total - msg.acertaram.length;
    status(faltam > 0 ? `✅ ${msg.acertaram.length} de ${msg.total} acertaram · faltam ${faltam}` : "✅ Todos acertaram!");
  }

  // ---------- modo subida ----------

  function marcar(id, texto, classe = "") {
    const s = piramide && piramide.animais.get(id);
    if (!s) return;
    let m = s.animal.querySelector(".cr-marca");
    if (!m) {
      m = el("span", "cr-marca");
      s.animal.querySelector(".p3d-icone").append(m);
    }
    m.className = `cr-marca ${classe}`;
    m.textContent = texto;
  }

  function limparMarcas() {
    for (const s of piramide ? piramide.animais.values() : []) {
      const m = s.animal.querySelector(".cr-marca");
      if (m) m.remove();
      s.animal.classList.remove("ativo", "esperando");
    }
  }

  // resultadoRodadaPiramide: a pirâmide toma a tela, aparece a resposta certa
  // e os bichos sobem um de cada vez, do 1º a acertar ao último
  async function subir(msg) {
    const meu = ++token;
    limparTimer();
    modo("subida");
    limparMarcas();
    atualizarJogadores(msg.jogadores);
    marcarConexao(msg.jogadores);
    const t = msg.tempos || { aberturaMs: 1800, porJogadorMs: 700, porAndarMs: 420 };
    const certa = msg.respostaCorreta ?? alternativas[msg.respostaCorretaIndex];
    $("cr-titulo").replaceChildren(
      el("small", "", `Rodada ${msg.rodada} · resposta certa`),
      el("b", "", certa !== undefined ? certa : "—")
    );
    $("cr-titulo").classList.add("resposta");
    if (!piramide) return;

    if (msg.subidas.length === 0) {
      status("⏱️ Ninguém acertou a tempo: ninguém sobe");
      return;
    }
    // quem vai subir já ganha o selinho da ordem
    for (const sub of msg.subidas) {
      marcar(sub.id, `${sub.colocacao}º`);
      const s = piramide.animais.get(sub.id);
      if (s) s.animal.classList.add("esperando");
    }
    status("🚀 Agora todo mundo sobe, na ordem de acerto");
    await esperar(t.aberturaMs);

    for (const sub of msg.subidas) {
      if (meu !== token) return;
      await esperar(t.porJogadorMs);
      const s = piramide && piramide.animais.get(sub.id);
      if (!s || meu !== token) continue;
      status(`${sub.colocacao}º a acertar: ${comBicho(sub)} sobe ${sub.saltos} ${sub.saltos === 1 ? "andar" : "andares"}`);
      s.animal.classList.remove("esperando");
      s.animal.classList.add("ativo");
      marcar(sub.id, `+${sub.saltos}`, "ganho");
      while (s.nivel < sub.para) {
        const alvo = s.nivel + 1;
        const ok = await piramide.animarSubida(s, alvo, t.porAndarMs);
        if (!ok) return;
        piramide.pulsarRotulo(alvo);
      }
      s.animal.classList.remove("ativo");
    }
    if (meu !== token) return;
    posicionar(msg.jogadores);

    if (!msg.vencedorId) {
      const lider = [...msg.jogadores].sort((a, b) => b.posicao - a.posicao)[0];
      status(lider ? `👑 ${comBicho(lider)} lidera, ${lider.posicao >= totalAndares ? "no topo" : `no andar ${lider.posicao}`} · próxima rodada já já` : "");
    }
  }

  // vencedorPiramide: o bicho no topo ganha o troféu
  function vencedor(payload) {
    modo("subida");
    if (!piramide) return;
    posicionar(payload.jogadores);
    const s = piramide.animais.get(payload.vencedorId);
    if (s) s.animal.classList.add("venceu");
    status(`🏆 ${payload.vencedorNome} chegou ao topo e venceu a partida!`, true);
  }

  function redimensionar() {
    if (piramide && $("tela-piramide").dataset.modo === "subida") piramide.redimensionar();
  }

  function parar() {
    token++;
    limparTimer();
    if (piramide) piramide.destruir();
    piramide = null;
    jogadores.clear();
    acertos.clear();
    const titulo = $("cr-titulo");
    titulo.classList.remove("resposta");
    titulo.textContent = "Pirâmide do Conhecimento!";
  }

  return { montar, garantir, montado, ataque, pergunta, iniciarResposta, progresso, subir, vencedor, marcarConexao, redimensionar, parar };
})();
