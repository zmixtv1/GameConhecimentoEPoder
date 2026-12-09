const test = require("node:test");
const assert = require("node:assert/strict");
const { Sala } = require("../sala");
const {
  subirServidorDeTeste, criarCliente, avancarAtePiramide, avancarAteSorting, completarSorting, confirmar,
  chegarNaRespostaPiramide, acertarNaOrdem, jogarPiramideAteVencer,
} = require("./ajuda");

// Sala solta, sem servidor, com jogadores e pontos montados à mão - pra
// testar a fórmula da largada e a classificação final em cenários exatos.
function salaCom(pontos, opcoes = {}) {
  const sala = new Sala({ piramideAndares: 8, piramideMaxPulos: 4, piramideCurva: 1.5, piramidePesoPontos: 0.5, ...opcoes });
  pontos.forEach((p, i) => {
    const id = String(i + 1);
    sala.jogadores.set(id, { id, nome: `J${id}`, pontos: p, avatar: null, conectado: true });
  });
  return sala;
}

function pulosPorId(sala) {
  return Object.fromEntries(sala._calcularLargada().map((j) => [j.id, j.pulos]));
}

// ---------- a largada ----------

test("largada: quem fez mais pontos larga mais alto, e ninguém passa do teto de pulos", () => {
  const sala = salaCom([2600, 2550, 2500, 2480, 2450, 2400, 2380, 2300]);
  const largada = sala._calcularLargada();
  const pulos = largada.map((j) => j.pulos);

  assert.deepEqual(pulos, [4, 3, 2, 2, 1, 1, 0, 0]);
  assert.equal(Math.max(...pulos), 4, "só o primeiro chega no teto de 4");
  // a lista vem do primeiro para o último, e quem tem mais pontos nunca larga abaixo
  for (let i = 1; i < pulos.length; i++) assert.ok(pulos[i] <= pulos[i - 1]);
});

test("largada: um líder disparado não achata o resto da tabela no chão", () => {
  // só com pontos, 3400 contra 2300 levava do 2º ao 8º todos para o chão; a
  // metade do peso que vem da colocação mantém a tabela espalhada
  const sala = salaCom([3400, 2300, 2200, 2100, 2000, 1950, 1800, 1700]);
  const pulos = sala._calcularLargada().map((j) => j.pulos);

  assert.equal(pulos[0], 4);
  assert.ok(pulos[1] > 0, "o 2º colocado não pode largar no chão");
  assert.ok(new Set(pulos.slice(1)).size > 1, "do 2º em diante não pode ficar todo mundo junto");
});

test("largada: empate de pontos divide o lugar e larga no mesmo andar", () => {
  const sala = salaCom([2800, 2500, 2500, 2000]);
  const p = pulosPorId(sala);
  assert.equal(p["2"], p["3"]);
  assert.ok(p["1"] > p["2"] && p["2"] > p["4"]);
});

test("largada: quanto falta é o topo menos o andar de largada", () => {
  const sala = salaCom([3000, 1000]);
  const [primeiro, ultimo] = sala._calcularLargada();
  assert.equal(primeiro.faltam, 8 - primeiro.largada);
  assert.equal(ultimo.largada, 0);
  assert.equal(ultimo.faltam, 8, "quem larga do chão precisa subir os 8 andares");
});

test("largada: TV e celulares recebem quem larga de onde, e a corrida começa sozinha depois", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste();
  t.after(fechar);

  const { jogadores } = await avancarAteSorting(porta, sala, ["Ana", "Bruno"]);
  // a Ana fica bem na frente antes de a Classificação acabar
  sala.jogadores.get(jogadores[0].jogadorId).pontos += 500;
  completarSorting(jogadores, sala);
  await Promise.all(jogadores.map((j) => j.cliente.esperar("resultadoSorting")));
  await confirmar(jogadores);

  const largada = await jogadores[0].cliente.esperar("largadaPiramide");
  assert.equal(largada.totalAndares, sala.cfg.piramideAndares);
  assert.ok(largada.duracaoMs > 0);
  const ana = largada.jogadores.find((j) => j.nome === "Ana");
  const bruno = largada.jogadores.find((j) => j.nome === "Bruno");
  assert.ok(ana.largada > bruno.largada, "quem tem mais pontos larga mais alto");
  assert.equal(ana.largada, ana.pulos);

  // sem ninguém apertar nada, a corrida começa quando a largada termina
  const inicio = await jogadores[0].cliente.esperar("iniciarPiramide");
  assert.equal(inicio.jogadores.find((j) => j.nome === "Ana").posicao, ana.largada);
});

// ---------- as regras da rodada ----------

test("poder do andar: chão congela, 1 morde, 2 névoa e repete; os 4 últimos andares atacam todos", () => {
  const sala = salaCom([0, 0], { piramideAndares: 16, piramideAndaresColetivos: 4 });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((a) => sala._poderDoAndar(a)),
    ["congelamento", "mordicadores", "nevoa", "congelamento", "mordicadores", "nevoa"]);
  assert.equal(sala._andarColetivo(12), false);
  assert.deepEqual([13, 14, 15, 16].map((a) => sala._andarColetivo(a)), [true, true, true, true]);
});

test("animação dos ataques: coletivos primeiro, e em cada grupo do andar mais alto para o mais baixo", () => {
  const sala = salaCom([0, 0, 0, 0]);
  sala.estado = "escolha_alvo";
  sala.piramideAtual = {
    rodada: 1,
    progresso: new Map([
      ["1", { posicao: 2 }], ["2", { posicao: 7 }], ["3", { posicao: 14 }], ["4", { posicao: 15 }],
    ]),
  };
  sala.poderesEscolhidos = new Map([["1", "nevoa"], ["2", "mordicadores"], ["3", "nevoa"], ["4", "congelamento"]]);
  sala.alvoDe = new Map([["1", "2"], ["2", "1"], ["3", "todos"], ["4", "todos"]]);

  const seq = sala._montarSequenciaPiramide();
  assert.deepEqual(seq.map((m) => m.deId), ["4", "3", "2", "1"]);
  assert.equal(seq[0].coletivo, true);
  assert.deepEqual(seq[0].alvos, ["1", "2", "3"], "o coletivo atinge todos menos quem atacou");
});

// ---------- a rodada ----------

test("a rodada abre com o ataque: cada um recebe o poder do próprio andar e só escolhe o alvo", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste();
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno"]);
  const escolhas = await Promise.all(jogadores.map((j) => j.cliente.esperar("escolhaAlvo")));
  jogadores.forEach((j, i) => {
    const e = escolhas[i];
    assert.equal(e.piramide, true);
    assert.equal(e.precisaAlvo, true);
    assert.equal(e.tipo, sala._poderDoAndar(sala.piramideAtual.progresso.get(j.jogadorId).posicao));
    assert.equal(e.coletivo, false);
    assert.deepEqual(e.alvosPossiveis.map((a) => a.id), jogadores.filter((o) => o !== j).map((o) => o.jogadorId));
  });
});

test("a pergunta é a mesma para todos, e durante a leitura ninguém consegue responder", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideTempoLeituraMs: 300 });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno"]);
  await Promise.all(jogadores.map((j) => j.cliente.esperar("escolhaAlvo")));
  for (const j of jogadores) j.cliente.enviar({ type: "escolherAlvoPoder", alvoId: null });
  const [pa, pb] = await Promise.all(jogadores.map((j) => j.cliente.esperar("perguntaPiramide")));

  assert.equal(pa.pergunta, pb.pergunta);
  assert.deepEqual(pa.alternativas, pb.alternativas);
  assert.equal(pa.tempoLeituraMs, 300);
  assert.equal(sala.estado, "piramide_leitura");

  jogadores[0].cliente.enviar({ type: "responderPiramide", alternativaIndex: 0 });
  const erro = await jogadores[0].cliente.esperar("erroAcao");
  assert.match(erro.mensagem, /leitura/i);
});

test("errar não tira da pergunta: a alternativa sai e as outras travam por um instante", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideTravaErroMs: 200 });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno"]);
  await chegarNaRespostaPiramide(jogadores);
  const [ana] = jogadores;
  const certa = sala.piramideAtual.pergunta.indiceCorreto;
  const errada = (certa + 1) % 4;

  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: errada });
  const aviso = await ana.cliente.esperar("respostaErradaPiramide");
  assert.equal(aviso.alternativaIndex, errada);
  assert.equal(aviso.travaMs, 200);

  // dentro da trava, nem a certa vale
  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: certa });
  assert.match((await ana.cliente.esperar("erroAcao")).mensagem, /trava/i);

  await new Promise((r) => setTimeout(r, 220));
  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: errada });
  assert.match((await ana.cliente.esperar("erroAcao")).mensagem, /já foi tentada/i);

  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: certa });
  const acerto = await ana.cliente.esperar("acertoPiramide");
  assert.equal(acerto.ordem, 1);
});

test("ninguém sobe no momento do acerto: todos sobem juntos quando a rodada termina", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideAndares: 40, piramideMaxPulos: 0 });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno"]);
  await chegarNaRespostaPiramide(jogadores);
  const [ana, bruno] = jogadores;

  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: sala.piramideAtual.pergunta.indiceCorreto });
  await ana.cliente.esperar("acertoPiramide");
  const progresso = await bruno.cliente.esperar("progressoRodadaPiramide");
  assert.deepEqual(progresso.acertaram, [{ id: ana.jogadorId, ordem: 1 }]);
  assert.equal(sala.piramideAtual.progresso.get(ana.jogadorId).posicao, 0, "ainda não subiu");
  assert.equal(sala.estado, "piramide");

  bruno.cliente.enviar({ type: "responderPiramide", alternativaIndex: sala.piramideAtual.pergunta.indiceCorreto });
  const resultado = await ana.cliente.esperar("resultadoRodadaPiramide");
  assert.deepEqual(resultado.subidas.map((s) => [s.nome, s.saltos]), [["Ana", 4], ["Bruno", 3]]);
  assert.equal(sala.piramideAtual.progresso.get(ana.jogadorId).posicao, 4);

  // depois da subida, a próxima rodada começa sozinha, de novo pelo ataque
  const proxima = await ana.cliente.esperar("escolhaAlvo");
  assert.equal(proxima.tipo, sala._poderDoAndar(4));
});

test("saltos pela ordem de acerto: 4, 3, 2 e depois 1; quem não acerta não sobe", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideAndares: 40, piramideMaxPulos: 0 });
  t.after(fechar);

  const nomes = ["Ana", "Bruno", "Carla", "Davi", "Eva", "Fábio"];
  const { jogadores } = await avancarAtePiramide(porta, sala, nomes);
  await chegarNaRespostaPiramide(jogadores);
  // Fábio não responde; os outros acertam numa ordem diferente da de entrada
  const ordem = [jogadores[3], jogadores[0], jogadores[4], jogadores[1], jogadores[2]];
  const [resultado] = await acertarNaOrdem(jogadores, sala, ordem);

  assert.deepEqual(
    resultado.subidas.map((s) => [s.nome, s.colocacao, s.saltos]),
    [["Davi", 1, 4], ["Ana", 2, 3], ["Eva", 3, 2], ["Bruno", 4, 1], ["Carla", 5, 1]]
  );
  const fabio = resultado.jogadores.find((j) => j.nome === "Fábio");
  assert.equal(fabio.posicao, 0);
  assert.ok(!resultado.subidas.some((s) => s.nome === "Fábio"));
  assert.equal(resultado.vencedorId, null);
});

test("quem caiu é esperado até o fim do tempo: a rodada não termina antes", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideTempoRespostaMs: 400 });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno", "Carla"]);
  await chegarNaRespostaPiramide(jogadores);
  const [ana, bruno, carla] = jogadores;
  carla.cliente.fechar();

  const certa = sala.piramideAtual.pergunta.indiceCorreto;
  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: certa });
  bruno.cliente.enviar({ type: "responderPiramide", alternativaIndex: certa });
  await Promise.all([ana, bruno].map((j) => j.cliente.esperar("acertoPiramide")));
  assert.equal(sala.estado, "piramide", "os dois conectados acertaram, mas a Carla ainda é esperada");

  const resultado = await ana.cliente.esperar("resultadoRodadaPiramide", 2000);
  assert.deepEqual(resultado.subidas.map((s) => s.nome), ["Ana", "Bruno"]);
});

test("quem volta no meio da pergunta recebe a mesma pergunta e o que já errou", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideTempoRespostaMs: 2000 });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno"]);
  const [pergunta] = await chegarNaRespostaPiramide(jogadores);
  const [ana] = jogadores;
  const errada = (sala.piramideAtual.pergunta.indiceCorreto + 1) % 4;
  ana.cliente.enviar({ type: "responderPiramide", alternativaIndex: errada });
  await ana.cliente.esperar("respostaErradaPiramide");

  ana.cliente.fechar();
  const volta = criarCliente(porta);
  t.after(() => volta.fechar());
  await volta.aberto();
  volta.enviar({ type: "reconectar", token: ana.token, codigoSala: sala.codigo });
  const reenviada = await volta.esperar("perguntaPiramide");
  const resposta = await volta.esperar("iniciarRespostaPiramide");

  assert.equal(reenviada.pergunta, pergunta.pergunta);
  assert.equal(reenviada.tempoLeituraMs, 0);
  assert.deepEqual(resposta.erradas, [errada]);
  assert.equal(resposta.acerto, null);
  assert.ok(resposta.tempoLimiteMs > 0 && resposta.tempoLimiteMs <= 2000);
});

// ---------- os ataques ----------

test("ataque individual: o efeito chega só no alvo, na hora de responder", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste();
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno", "Carla"]);
  const [ana, bruno, carla] = jogadores;
  const escolhas = await Promise.all(jogadores.map((j) => j.cliente.esperar("escolhaAlvo")));
  ana.cliente.enviar({ type: "escolherAlvoPoder", alvoId: "todos" });
  assert.match((await ana.cliente.esperar("erroAcao")).mensagem, /últimos andares/i);

  ana.cliente.enviar({ type: "escolherAlvoPoder", alvoId: bruno.jogadorId });
  bruno.cliente.enviar({ type: "escolherAlvoPoder", alvoId: null });
  carla.cliente.enviar({ type: "escolherAlvoPoder", alvoId: null });

  await Promise.all(jogadores.map((j) => j.cliente.esperar("olheParaTv")));
  const [ra, rb, rc] = await Promise.all(jogadores.map((j) => j.cliente.esperar("iniciarRespostaPiramide")));
  assert.deepEqual(rb.efeitosAtivos.map((e) => [e.tipo, e.deNome]), [[escolhas[0].tipo, "Ana"]]);
  assert.deepEqual(ra.efeitosAtivos, []);
  assert.deepEqual(rc.efeitosAtivos, []);
});

test("ataque coletivo nos últimos andares: atinge todos os adversários e não quem atacou", async (t) => {
  // com 5 andares coletivos numa pirâmide de 4, até o chão ataca todos
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideAndaresColetivos: 5 });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno", "Carla"]);
  const [ana, bruno, carla] = jogadores;
  const escolhas = await Promise.all(jogadores.map((j) => j.cliente.esperar("escolhaAlvo")));
  assert.equal(escolhas[0].coletivo, true);

  ana.cliente.enviar({ type: "escolherAlvoPoder", alvoId: bruno.jogadorId });
  assert.match((await ana.cliente.esperar("erroAcao")).mensagem, /todos/i);

  ana.cliente.enviar({ type: "escolherAlvoPoder", alvoId: "todos" });
  bruno.cliente.enviar({ type: "escolherAlvoPoder", alvoId: null });
  carla.cliente.enviar({ type: "escolherAlvoPoder", alvoId: null });

  const [ra, rb, rc] = await Promise.all(jogadores.map((j) => j.cliente.esperar("iniciarRespostaPiramide")));
  assert.deepEqual(ra.efeitosAtivos, []);
  assert.equal(rb.efeitosAtivos.length, 1);
  assert.equal(rc.efeitosAtivos.length, 1);
  assert.equal(rb.efeitosAtivos[0].tipo, escolhas[0].tipo);
});

// ---------- a vitória ----------

test("dois chegam ao topo na mesma rodada: vence quem acertou primeiro, o outro fica em 2º", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste({ piramideMaxPulos: 0, piramideSaltos: [4, 4] });
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno", "Carla"]);
  const [ana, bruno] = jogadores;
  await chegarNaRespostaPiramide(jogadores);
  const [resultado] = await acertarNaOrdem(jogadores, sala, [bruno, ana]);
  assert.equal(resultado.vencedorId, bruno.jogadorId);

  const vitoria = await ana.cliente.esperar("vencedorPiramide");
  assert.equal(vitoria.vencedorNome, "Bruno");
  const fim = await ana.cliente.esperar("fimDePartida", 2000);
  assert.deepEqual(fim.classificacao.map((j) => j.nome), ["Bruno", "Ana", "Carla"]);
  assert.deepEqual(fim.classificacao.map((j) => j.chegouAoTopo), [true, true, false]);
  assert.equal(sala.estado, "fim");
});

test("depois da vitória o pódio vem sozinho, e ninguém mais responde", async (t) => {
  const { porta, sala, fechar } = await subirServidorDeTeste();
  t.after(fechar);

  const { jogadores } = await avancarAtePiramide(porta, sala, ["Ana", "Bruno"]);
  const [ana, bruno] = jogadores;
  await jogarPiramideAteVencer(jogadores, sala, ana);
  await bruno.cliente.esperar("vencedorPiramide");

  bruno.cliente.enviar({ type: "responderPiramide", alternativaIndex: 0 });
  assert.match((await bruno.cliente.esperar("erroAcao")).mensagem, /não está em andamento/i);

  const fim = await bruno.cliente.esperar("fimDePartida", 2000);
  assert.equal(fim.vencedorNome, "Ana");
  assert.equal(fim.classificacao[0].colocacao, 1);
  assert.equal(fim.placarFinal.length, 2, "o placar de pontos vai junto, como história da partida");
});

// ---------- a classificação final ----------

test("classificação: quem chegou ao topo é o 1º mesmo tendo feito menos pontos", () => {
  const sala = salaCom([2300, 2600, 2550]);
  sala.piramideAtual = {
    progresso: new Map([
      ["1", { posicao: 8, largada: 0 }], // a virada: era a última e chegou ao topo
      ["2", { posicao: 6, largada: 4 }],
      ["3", { posicao: 6, largada: 3 }],
    ]),
  };
  const classificacao = sala._classificacaoFinal();
  assert.deepEqual(classificacao.map((j) => j.id), ["1", "2", "3"]);
  assert.equal(classificacao[0].chegouAoTopo, true);
});

test("classificação: do 2º em diante vale o andar, e os pontos só desempatam quem parou junto", () => {
  const sala = salaCom([1000, 3000, 2000, 2500]);
  sala.piramideAtual = {
    progresso: new Map([
      ["1", { posicao: 8, largada: 0 }],
      ["2", { posicao: 4, largada: 4 }], // mais pontos de todos, mas parou baixo
      ["3", { posicao: 6, largada: 2 }],
      ["4", { posicao: 6, largada: 3 }],
    ]),
  };
  const ids = sala._classificacaoFinal().map((j) => j.id);
  // 4 e 3 pararam no mesmo andar: desempata quem tem mais pontos (o 4)
  assert.deepEqual(ids, ["1", "4", "3", "2"]);
});
