# Domínio pelo Saber

Jogo de quiz para jogar na sala de casa: a **TV** (ou um notebook ligado nela) mostra o jogo, e cada pessoa usa o **próprio celular como controle**. De 2 a 8 jogadores, todos na mesma rede Wi-Fi.

É uma recriação caseira do *Knowledge is Power* (PS4/PlayLink) — a mecânica original que serviu de base está documentada em [docs/conhecimento-e-poder.md](docs/conhecimento-e-poder.md).

---

## O que você precisa

- **Node.js 18 ou mais novo** (testado no 24) — [nodejs.org](https://nodejs.org)
- Um computador para ser o servidor (pode ser um Raspberry Pi, um notebook, qualquer coisa)
- Uma tela grande com navegador — a TV, ou o notebook ligado na TV por HDMI
- 2 a 8 celulares, **todos na mesma rede Wi-Fi do servidor**

Nada é instalado além das dependências do servidor. Não precisa de internet durante a partida (só a fonte de texto é baixada da web; sem internet o jogo funciona igual, só muda a tipografia).

---

## Como rodar

### 1. Instalar as dependências (só na primeira vez)

```bash
cd server
npm install
```

### 2. Ligar o servidor

```bash
npm start
```

O console mostra algo assim:

```
Sala criada com o código: REKM
Servidor rodando em http://localhost:3000
TV:         http://localhost:3000/tv
Controle:   http://localhost:3000/controlador
Na rede:    http://192.168.18.201:3000/controlador?codigo=REKM
```

Guarde o **código da sala** (4 letras) e a linha **`Na rede:`** — é esse endereço que os celulares vão abrir.

### 3. Abrir a TV

No navegador da tela grande, abra:

```
http://localhost:3000/tv
```

Se a TV for outro aparelho, use o IP em vez de `localhost` (ex.: `http://192.168.18.201:3000/tv`).

A tela de lobby mostra o código da sala e um **QR code** com o link do controle.

### 4. Entrar com os celulares

Cada jogador faz uma das duas coisas:

- **Escanear o QR code** que está na TV (já entra com o código preenchido), ou
- Digitar na mão o endereço da linha `Na rede:` do console

Depois é só **digitar o nome** e o **código da sala**, e **escolher um animal** (cada animal é de um jogador só — são 8).

### 5. Começar

O **primeiro jogador que entrou é o anfitrião**: só ele tem o botão de iniciar a partida. Precisa de no mínimo 2 jogadores, e todos têm que ter escolhido um animal.

---

## Implantação rápida com Docker Compose

É necessário ter Docker Engine e Docker Compose v2 (já incluídos no Docker Desktop). Não precisa instalar Node.js na máquina: o servidor usa a imagem `node:lts-alpine`.

1. Copie `.env.example` para `.env`:

   ```bash
   cp .env.example .env
   ```

   No PowerShell, use `Copy-Item .env.example .env`. Edite `IP_ANUNCIADO` com o IPv4 local da máquina que roda Docker, na interface Wi-Fi ou cabeada (por exemplo, `192.168.1.23`). **Não use o IP interno do contêiner.** Esse endereço é colocado no QR code para que os celulares consigam acessar o servidor. A máquina, a TV e os celulares devem estar na mesma rede.

2. Na pasta do projeto, suba o jogo:

   ```bash
   docker compose up --build -d
   ```

Se a TV for outro aparelho na rede, acesse `http://IP_ANUNCIADO:PORTA/tv` (com os valores do `.env`). Se for na mesma máquina do docker, acesse `http://localhost:3000/tv`. Os celulares podem escanear o QR code da TV para fácil acesso à sala do jogo.

Para parar o servidor, use `docker compose down`. Depois de editar o código, os arquivos de `public/` ou os bancos em `data/`, aplique as mudanças com `docker compose up --build -d`.

---

## Usar outra porta

A porta padrão é a 3000. Para mudar altere no arquivo .env e reinicie o servidor.

---

## Rodar no Raspberry Pi

O Pi é o lugar natural desse jogo: fica ligado atrás da TV e nunca mais precisa de atenção. E a instalação é leve — o servidor tem 97 dependências, **todas JavaScript puro**, sem nenhum pacote que precise compilar. Não existe aqui aquela espera de 20 minutos compilando pacote nativo no ARM.

**Modelos que funcionam:** Pi 2, 3, 4, 5 e Zero 2 W. Pi 1, Pi Zero e Zero W originais são ARMv6, arquitetura que o Node.js não distribui mais oficialmente — dariam bastante trabalho.

### Antes de tudo: pôr o Pi na rede

O jogo inteiro depende disso — é por essa rede que os celulares chegam na partida. E sem rede não dá nem para clonar o repositório.

**O jeito mais fácil é configurar antes do primeiro boot**, na hora de gravar o cartão SD. No Raspberry Pi Imager, depois de escolher o sistema e o cartão, clique na engrenagem (ou em "Editar definições") e preencha:

- Nome da rede Wi-Fi e senha
- **País do Wi-Fi: BR** — não pule esse campo, explicado logo abaixo
- Nome de usuário e senha
- Hostname (sugestão: `dominio`, que vira o endereço `dominio.local`)
- SSH ligado, se quiser administrar o Pi de outro computador depois

O Pi já liga conectado, sem precisar de teclado para a parte de rede.

**Se o Pi já está ligado na TV**, é mais simples ainda: clique no ícone de rede no canto superior direito da área de trabalho, escolha o Wi-Fi e digite a senha. Uma vez só — ele reconecta sozinho em todo boot.

**Pelo terminal**, se preferir:

```bash
nmcli device wifi list                                   # ver as redes por perto
sudo nmcli device wifi connect "NOME-DA-REDE" password "senha"
```

Ou `sudo raspi-config` → System Options → Wireless LAN, que também pergunta o país.

#### Dois detalhes que travam muita gente

**O país do Wi-Fi é obrigatório.** Sem ele o rádio fica bloqueado por software e o Pi simplesmente não enxerga rede nenhuma — sem mensagem de erro que ajude. Se o Wi-Fi "não funciona" e nem lista redes, é quase sempre isso: `sudo raspi-config` → Localisation Options → WLAN Country → BR.

**Instrução antiga que não funciona mais:** muito tutorial manda criar um `wpa_supplicant.conf` na partição de boot do cartão SD pelo Windows. Isso valia até o Raspberry Pi OS Bullseye. Do Bookworm em diante, quem cuida da rede é o NetworkManager e esse arquivo é ignorado. Use o Imager ou o `nmcli`.

#### Cabo também serve

Se o Pi ficar perto do roteador, o cabo de rede é mais estável e dispensa configuração — basta plugar. Os celulares continuam no Wi-Fi normalmente, porque é o mesmo roteador.

Só não deixe **cabo e Wi-Fi ligados ao mesmo tempo**: o servidor escolhe o primeiro IP que encontra ([index.js:12](server/index.js#L12)) e pode anunciar no QR code a interface errada. Escolha uma das duas.

#### E se não houver Wi-Fi no lugar?

Para levar o jogo a um lugar sem rede, o Pi pode criar a própria:

```bash
sudo nmcli device wifi hotspot ssid DominioPeloSaber password umasenhaboa
```

Os celulares entram nessa rede e jogam normalmente. O porém: sem internet nessa conexão, o Android costuma avisar que "a rede não tem acesso à internet" e pode querer voltar para os dados móveis — alguém vai precisar mandar o celular continuar conectado. Para uso em casa, entrar no Wi-Fi normal é bem menos atrito.

### Instalação (uma vez só)

No próprio Pi, já conectado à internet:

```bash
git clone https://github.com/zmixtv1/GameConhecimentoEPoder.git
cd GameConhecimentoEPoder
./raspberry-pi/instalar.sh
```

Rode **sem `sudo`** — o script pede sozinho onde precisa. Como root, os atalhos iriam parar na área de trabalho do root em vez da sua.

| Etapa | Por quê |
|---|---|
| Instala o Node.js 22, se preciso | O Node do `apt` do Raspberry Pi OS costuma ser velho demais para o jogo |
| Instala Chromium e zenity | O primeiro mostra a TV; o segundo mostra avisos na tela, já que o atalho roda sem terminal |
| Instala as dependências do servidor | 97 pacotes, todos JavaScript puro |
| Cria os atalhos na área de trabalho | "Domínio pelo Saber" e "Parar o jogo" |
| Desliga o apagamento de tela | Senão a TV apaga no meio da partida |
| Desliga a economia de energia do Wi-Fi | O rádio do Pi dorme entre pacotes por padrão, somando atraso num jogo que dá bônus por velocidade |

**Nada passa a subir sozinho no boot.** Quem decide a hora de rodar é você.

### Jogar, em qualquer casa

Dois passos, nessa ordem:

1. **Entre no Wi-Fi do lugar** — ícone de rede, no canto da área de trabalho
2. **Abra o atalho "Domínio pelo Saber"** na área de trabalho

A TV abre em tela cheia com o código da sala e o QR code. Os celulares escaneiam e entram.

#### Por que a ordem importa

O servidor lê o IP da máquina **uma única vez, ao iniciar** ([index.js:12](server/index.js#L12)), para montar o link do QR code. Abrir o jogo antes de entrar no Wi-Fi daria uma TV sem QR code e sem jeito de os celulares chegarem na partida.

Por isso o [jogar.sh](raspberry-pi/jogar.sh) confere a rede antes de qualquer coisa: se não houver nenhuma, ele avisa na tela e não abre nada, em vez de deixar você descobrir o problema com a sala cheia de gente esperando.

Levar o Pi para outra casa não tem segredo nenhum: é esse mesmo par de passos. Da segunda vez naquele lugar, o Pi já guardou a rede e só falta abrir o atalho.

### Fechar a janela não acaba a partida

O servidor e a tela da TV são coisas separadas, de propósito. Um `Alt+F4` sem querer no meio do jogo fecha só a janela — **a partida continua**, os celulares seguem conectados, e abrir o atalho de novo traz a TV de volta no mesmo ponto.

Para encerrar de verdade, use o atalho **"Parar o jogo"**. Serve também para começar do zero com um código de sala novo, sem reiniciar o Pi.

### Detalhes do dia a dia

**Atualizar o jogo** depois de mudanças no repositório:

```bash
cd ~/GameConhecimentoEPoder && git pull
cd server && npm install
```

**Ver o que o servidor está fazendo**, se algo sair errado:

```bash
cat /run/user/$(id -u)/dominio-pelo-saber/servidor.log
```

**Rodar sem a TV em tela cheia** (só o servidor, para testar de outro aparelho):

```bash
cd ~/GameConhecimentoEPoder/server && npm start
```

**Cabo e Wi-Fi ao mesmo tempo funcionam.** O servidor anuncia no QR code o IP da interface que sai para o roteador (a rota padrão), que é onde os celulares do mesmo Wi-Fi conseguem chegar.

## Como é uma partida

| Fase | O que acontece |
|---|---|
| **5 temas × 3 perguntas** | Cada tema abre com 4 portas; a mais votada vence. Os temas ficam mais difíceis: 2 fáceis, 2 médios e 1 difícil. Na 2ª e na 3ª pergunta de cada tema há um **Jogo de Poder** antes da pergunta, e a TV mostra quem atacou quem. |
| **Um desafio por tema** | Alternando: Ligação (ligar pares contra o tempo) nos temas 1, 3 e 5, Classificação (separar itens em duas categorias) nos temas 2 e 4. |
| **Pirâmide do Conhecimento** | Finale de 16 andares. A TV mostra os pontos de cada um virando o andar de largada (do chão até o andar 5). Depois, rodadas com a mesma pergunta para todos (10s de leitura, 20s para acertar): o 1º a acertar sobe 4 andares, o 2º sobe 3, o 3º sobe 2 e os demais 1. Dá para errar e tentar de novo, com 1s de trava. Antes de cada pergunta, cada um ataca com o poder do seu andar — e dos andares 13 a 16 o ataque vai em todos. Quem chega ao topo primeiro vence. |

Detalhes úteis na hora de jogar:

- **Jogos de Poder:** três de ataque, sempre oferecidos (Congelamento, Mordicadores e Névoa), e um especial sorteado a cada pergunta entre Escudo, Aposta e Festa de Pontos. Vários jogadores podem mirar a mesma pessoa, e os efeitos se acumulam. Detalhes no [manual](manual.md).
- **Garantir a porta:** cada jogador pode, **uma única vez na partida**, forçar a abertura da sua porta mesmo contra a maioria.
- **Caiu a conexão?** O celular volta sozinho para o mesmo lugar, com pontos e animal, se reconectar em até **1 minuto**. Depois disso o jogador é removido da partida.
- **No fim da partida**, só o anfitrião pode reiniciar ou levar todos de volta ao lobby. Se o anfitrião sair, outra pessoa assume automaticamente.

---

## Rodar os testes

```bash
cd server
npm test
```

São 162 testes do motor do jogo (sala, placar, poderes, Pirâmide, reconexão, partida completa e o acervo de perguntas). Levam cerca de 35 segundos, porque alguns esperam timers reais.

**Conferir o banco de perguntas** (ao adicionar perguntas novas):

```bash
cd server
npm run validar
```

Mostra quantas perguntas cada tema tem em cada nível e acusa os erros de digitação que só apareceriam no meio de uma partida: id repetido, nível escrito errado (`difícil` em vez de `dificil`), alternativa igual à resposta certa, enunciado duplicado. Um tema precisa de **3 perguntas de um nível** para poder ser sorteado como porta naquele nível.

---

## Estrutura do projeto

```
server/            servidor Node (HTTP + WebSocket) e todo o motor do jogo
  index.js         liga o servidor, descobre o IP da rede local
  app.js           rotas, WebSocket, roteamento das mensagens
  sala.js          o jogo: estados, rodadas, pontuação, poderes
  tests/           testes automatizados
public/tv/         tela da TV (o que todos olham)
  telas/           as telas animadas: poderes, pontuação, desafios, largada, corrida, pódio
public/controlador/ tela do celular (o controle de cada jogador)
  telas/           escolha de poder e de alvo, gelo e névoa, resultado dos desafios, fim de jogo
data/              banco de conteúdo: perguntas, ligações, classificações
docs/              documentação da mecânica original do jogo
raspberry-pi/      instalador e atalhos para rodar o jogo no Pi
design/            protótipos de tela (não entram na partida)
teste/             referência visual de design, feita à parte (não entra na partida)
upgrade_a_fazer.md fila de mudanças planejadas do projeto
```

---

## Adicionar ou editar perguntas

Tudo fica em [data/](data/), em JSON. Os arquivos são lidos a cada sorteio, então **não precisa reiniciar o servidor** depois de editar — só não vale mexer no meio de uma partida.

**[data/perguntas.json](data/perguntas.json)** — 470 perguntas em 8 temas, 28 fáceis, 12 difíceis e o resto médias em cada um (Geografia, História, Ciência e Natureza, Esportes, Cinema e TV, Música, Games, Arte e Literatura):

```json
{
  "id": 1,
  "categoria": "Geografia",
  "dificuldade": "facil",
  "pergunta": "Qual é o maior país do mundo em extensão territorial?",
  "resposta_correta": "Rússia",
  "alternativas_erradas": ["Canadá", "China", "Estados Unidos"]
}
```

**[data/associacoes.json](data/associacoes.json)** — conjuntos do Desafio de Ligação (5 pares cada):

```json
{
  "id": 1,
  "tema": "Capitais e Países",
  "pares": [{ "esquerda": "Brasil", "direita": "Brasília" }]
}
```

**[data/classificacoes.json](data/classificacoes.json)** — conjuntos do Desafio de Classificação (`"A"` ou `"B"` diz a qual categoria o item pertence):

```json
{
  "id": 1,
  "categoriaA": "Marvel",
  "categoriaB": "DC",
  "itens": [{ "nome": "Homem-Aranha", "categoria": "A" }]
}
```

Use um `id` novo em cada item que adicionar, e mantenha exatamente **3 alternativas erradas** por pergunta — o jogo monta 4 opções embaralhadas a partir disso.

---

## Quando algo dá errado

**O QR code não aparece na TV** — o console avisou `Não achei um IP de rede local`. Acontece quando o servidor não tem conexão de rede ativa (só loopback). Conecte o computador ao Wi-Fi ou ao cabo e reinicie o servidor; enquanto isso, dá para entrar digitando o endereço na mão.

**O celular não abre o endereço** — confira os três suspeitos, nesta ordem:
1. O celular está na **mesma rede** do servidor? Rede de visitantes normalmente não enxerga os outros aparelhos.
2. O **firewall do Windows** está bloqueando o Node? Na primeira execução aparece um aviso pedindo permissão — é preciso liberar para "redes privadas".
3. Alguns roteadores têm **isolamento de clientes** (*AP isolation*) ligado, o que impede um aparelho de falar com o outro. Precisa desligar nas configurações do roteador.

**"Código da sala inválido"** — o código muda a cada vez que o servidor é reiniciado. Confira o código que está na TV agora.

**"A partida já começou"** — não dá para entrar com a partida rolando. O anfitrião pode voltar todos ao lobby no fim da partida, e aí o novo jogador entra.

**"Sala cheia"** — o limite é 8 jogadores, um por animal.
