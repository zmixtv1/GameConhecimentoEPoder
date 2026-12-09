// A corrida da Pirâmide na TV, em rodadas com a mesma pergunta para todos.
// Referência: teste/teste-piramide-final.html.
//
// À esquerda, o painel da rodada: o ataque do andar, a pergunta (leitura e
// tempo) e a ordem de quem já acertou. À direita, a pirâmide de 16 andares,
// com os últimos em vermelho (zona do ataque em todos). Ninguém sobe no
// momento do acerto: a subida de todos acontece junto, quando a rodada acaba.
window.TelaCorrida = (() => {
  const DURACAO_PULO = 420;
  const ABERTURA_SUBIDA = 1300; // a resposta certa aparece antes de subirem
  const INTERVALO_ENTRE_JOGADORES = 450;
  const ICONE_PODER = { congelamento: "🧊", mordicadores: "😬", nevoa: "🌫️" };
  const NOME_PODER = { congelamento: "Congelamento", mordicadores: "Mordicadores", nevoa: "Névoa" };
  const NOME_NIVEL = { facil: "Fácil", medio: "Médio", dificil: "Difícil" };

  let piramide = null;
  let totalAndares = 16;
  let andaresColetivos = 0;
  let poderesPorAndar = ["congelamento", "mordicadores", "nevoa"];
  let token = 0;
  let intervalo = null;
  const jogadores = new Map(); // id -> { id, nome, avatar }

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
    return poderesPorAndar[((andar % poderesPorAndar.length) + poderesPorAndar.length) % poderesPorAndar.length];
  }

  function nomeAndar(n) {
    return n <= 0 ? "o chão" : n >= totalAndares ? "o topo" : `o andar ${n}`;
  }

  function nomeComBicho(j) {
    return `${j.avatar ? j.avatar.emoji + " " : ""}${j.nome}`;
  }

  function montado() {
    return piramide !== null;
  }

  // payload: { totalAndares, andaresColetivos, poderesPorAndar, jogadores: [{ id, nome, avatar, posicao }] }
  function montar(payload, ordemDeEntrada) {
    parar();
    totalAndares = payload.totalAndares;
    andaresColetivos = payload.andaresColetivos || 0;
    if (payload.poderesPorAndar) poderesPorAndar = payload.poderesPorAndar;
    const tela = $("tela-piramide");
    const area = $("cr-area");
    piramide = Piramide3D.criar({
      raiz: tela,
      area,
      totalAndares,
      andaresVermelhos: andaresColetivos,
      iconeDoAndar: (pos) => ICONE_PODER[poderDoAndar(pos)] || "",
    });
    piramide.desenhar();

    const faixas = Piramide3D.distribuirFaixas(
      ordemDeEntrada.filter((j) => payload.jogadores.some((p) => p.id === j.id))
    );
    for (const j of payload.jogadores) {
      jogadores.set(j.id, j);
      const s = piramide.adicionar(j, faixas.get(j.id) || { lado: "esquerda", faixa: 0.5 }, j.posicao);
      s.animal.classList.add("visivel");
    }
    marcarConexao(payload.jogadores);
    painelLegenda();
    status("🏁 Valendo! Quem acerta primeiro sobe mais: até 4 andares");
  }

  // garante a pirâmide montada (a TV pode ter passado pela tela de ataques)
  function garantir(payload, ordemDeEntrada) {
    if (!montado()) montar(payload, ordemDeEntrada);
    else posicionar(payload.jogadores);
  }

  // coloca cada um no andar certo sem animar (reconexão, volta da animação de ataques)
  function posicionar(lista) {
    if (!piramide) return;
    for (const j of lista) {
      const s = piramide.animais.get(j.id);
      if (s && s.nivel !== j.posicao) piramide.colocar(s, j.posicao);
    }
    marcarConexao(lista);
  }

  // quem caiu fica apagado na pirâmide até voltar
  function marcarConexao(lista) {
    if (!piramide) return;
    for (const j of lista) {
      const s = piramide.animais.get(j.id);
      if (s) s.animal.classList.toggle("desconectado", j.conectado === false);
    }
  }

  // ---------- o painel da rodada ----------

  function limparTimer() {
    clearInterval(intervalo);
    intervalo = null;
  }

  // contagem regressiva no painel: `rotulo` em cima, segundos grandes embaixo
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

  // antes da primeira pergunta: o que cada andar faz
  function painelLegenda() {
    $("cr-painel").dataset.fase = "legenda";
    $("cr-rodada").textContent = "Pirâmide do Conhecimento";
    $("cr-pergunta").textContent = "A mesma pergunta para todos. Quem acerta primeiro sobe mais!";
    $("cr-categoria").textContent = "";
    $("cr-resposta").classList.add("oculto");
    $("cr-timer").className = "cr-timer oculto";
    $("cr-ordem").replaceChildren(
      ...["1º sobe 4", "2º sobe 3", "3º sobe 2", "Demais sobem 1"].map((t, i) =>
        el("li", "cr-regra", `${["🥇", "🥈", "🥉", "✅"][i]} ${t}`))
    );
  }

  // escolha de alvo: cada um ataca com o poder do andar em que está
  function ataque(msg) {
    token++; // uma subida atrasada não escreve mais por cima desta fase
    for (const s of piramide ? piramide.animais.values() : []) limparMarca(s);
    $("cr-painel").dataset.fase = "ataque";
    $("cr-rodada").textContent = `Rodada ${msg.rodada || 1} · Ataque`;
    $("cr-categoria").textContent = "";
    $("cr-pergunta").textContent = "Cada um ataca com o poder do seu andar";
    $("cr-resposta").classList.add("oculto");
    const zona = andaresColetivos > 0 ? totalAndares - andaresColetivos + 1 : null;
    const itens = poderesPorAndar.map((p) => el("li", "cr-regra", `${ICONE_PODER[p]} ${NOME_PODER[p]}`));
    if (zona) itens.push(el("li", "cr-regra vermelha", `🔴 Do andar ${zona} em diante: ataque em todos`));
    $("cr-ordem").replaceChildren(...itens);
    contar("Escolhendo os alvos", msg.tempoLimiteMs, "ataque");
    status("🎯 Escolham em quem atacar no celular");
  }

  // perguntaPiramide: a pergunta da rodada, ainda na leitura
  function pergunta(msg) {
    token++;
    $("cr-painel").dataset.fase = "pergunta";
    $("cr-rodada").textContent = `Rodada ${msg.rodada} · ${NOME_NIVEL[msg.dificuldade] || ""}`;
    $("cr-categoria").textContent = msg.categoria;
    $("cr-pergunta").textContent = msg.pergunta;
    const resp = $("cr-resposta");
    resp.classList.add("oculto");
    resp.dataset.alternativas = JSON.stringify(msg.alternativas);
    $("cr-ordem").replaceChildren();
    for (const s of piramide ? piramide.animais.values() : []) limparMarca(s);
    if (msg.tempoLeituraMs > 0) {
      contar("Leia com atenção", msg.tempoLeituraMs, "leitura");
      status("📖 Leiam a pergunta…");
    }
  }

  function iniciarResposta(msg) {
    contar("Tempo para acertar", msg.tempoLimiteMs, "resposta");
    status("⚡ Valendo! Errou? Tente outra.");
  }

  // progressoRodadaPiramide { acertaram: [{ id, ordem }], total }
  function progresso(msg) {
    const lista = $("cr-ordem");
    const ja = new Set([...lista.children].map((li) => li.dataset.id));
    for (const a of [...msg.acertaram].sort((x, y) => x.ordem - y.ordem)) {
      if (ja.has(a.id)) continue;
      const j = jogadores.get(a.id) || { nome: "?", avatar: null };
      const li = el("li", "cr-acerto");
      li.dataset.id = a.id;
      li.style.setProperty("--cor", j.avatar ? j.avatar.cor : "#94a3b8");
      li.append(
        el("span", "cr-acerto-ordem", `${a.ordem}º`),
        el("span", "cr-acerto-bicho", j.avatar ? j.avatar.emoji : "❔"),
        el("span", "cr-acerto-nome", j.nome)
      );
      lista.append(li);
      marcar(a.id, `${a.ordem}º`);
    }
    const faltam = msg.total - msg.acertaram.length;
    if (faltam > 0) status(`✅ ${msg.acertaram.length} de ${msg.total} acertaram · faltam ${faltam}`);
    else status("✅ Todos acertaram!");
  }

  // um selinho em cima do bicho: a ordem de acerto, e depois quanto subiu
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

  function limparMarca(s) {
    const m = s.animal.querySelector(".cr-marca");
    if (m) m.remove();
  }

  // resultadoRodadaPiramide: a resposta certa e a subida de todos juntos,
  // um bicho começando um pouco depois do outro, na ordem de acerto
  async function subir(msg) {
    const meu = ++token;
    limparTimer();
    $("cr-timer").className = "cr-timer oculto";
    $("cr-painel").dataset.fase = "subida";
    const resp = $("cr-resposta");
    const alternativas = JSON.parse(resp.dataset.alternativas || "[]");
    const certa = alternativas[msg.respostaCorretaIndex];
    if (certa !== undefined) {
      resp.replaceChildren(el("small", "", "Resposta certa"), el("b", "", certa));
      resp.classList.remove("oculto");
    }
    if (!piramide) return;
    marcarConexao(msg.jogadores);

    if (msg.subidas.length === 0) {
      status("⏱️ Ninguém acertou a tempo: ninguém sobe");
      return;
    }
    status("🚀 Subindo!");
    await esperar(ABERTURA_SUBIDA);
    if (meu !== token) return;

    const pulos = msg.subidas.map(async (sub, i) => {
      await esperar(i * INTERVALO_ENTRE_JOGADORES);
      const s = piramide && piramide.animais.get(sub.id);
      if (!s || meu !== token) return;
      marcar(sub.id, `+${sub.saltos}`, "ganho");
      s.animal.classList.add("ativo");
      while (s.nivel < sub.para) {
        const alvo = s.nivel + 1;
        const ok = await piramide.animarSubida(s, alvo, DURACAO_PULO);
        if (!ok) return;
        piramide.pulsarRotulo(alvo);
      }
      s.animal.classList.remove("ativo");
    });
    await Promise.all(pulos);
    if (meu !== token) return;
    posicionar(msg.jogadores); // garante o lugar final mesmo se algo atrasou

    if (!msg.vencedorId) {
      const lider = [...msg.jogadores].sort((a, b) => b.posicao - a.posicao)[0];
      const primeiro = msg.subidas[0];
      status(`${nomeComBicho(primeiro)} acertou primeiro e foi para ${nomeAndar(primeiro.para)}` +
        (lider && lider.id !== primeiro.id ? ` · ${lider.nome} lidera` : ""));
    }
  }

  // vencedorPiramide: o bicho no topo ganha o troféu
  function vencedor(payload) {
    if (!piramide) return;
    posicionar(payload.jogadores);
    const s = piramide.animais.get(payload.vencedorId);
    if (s) s.animal.classList.add("venceu");
    status(`🏆 ${payload.vencedorNome} chegou ao topo e venceu a partida!`, true);
  }

  function redimensionar() {
    if (piramide) piramide.redimensionar();
  }

  function parar() {
    token++;
    limparTimer();
    if (piramide) piramide.destruir();
    piramide = null;
    jogadores.clear();
  }

  return { montar, garantir, montado, ataque, pergunta, iniciarResposta, progresso, subir, vencedor, marcarConexao, redimensionar, parar };
})();
