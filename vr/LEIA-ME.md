# Treinador de tênis em realidade virtual

Você coloca o iPhone no óculos, prende a placa no cabo da raquete e, quando balança a raquete, vê ela se mexer numa quadra 3D, com uma máquina de bolas jogando para você.

## O que tem nesta pasta

- `index.html` e `js/`: a página do treinador (quadra 3D, tela dividida para o óculos, movimento da cabeça, raquete, máquina de bolas, placar e modo demonstração).
- `firmware/raquete_esp32/raquete_esp32.ino`: programa da placa recomendada (M5StickC Plus2) ou de um ESP32 com MPU6050.
- `firmware/raquete_xiao_sense/raquete_xiao_sense.ino`: programa da alternativa menor (XIAO nRF52840 Sense).

## 1. Placa para a raquete

**Recomendada: M5StickC Plus2.** Já vem com bateria, sensor de movimento (até 16 g e 2000 graus por segundo), botão e caixinha. Não precisa soldar nada.

Alternativas:
- **Opção barata: ESP32-C3 Super Mini + MPU6050 (GY-521)**, mais uma bateria LiPo 3,7 V pequena (300 a 500 mAh) e um módulo carregador TP4056. Use `#define PLACA_ESP32C3_MPU6050` no programa. Ligações: MPU6050 VCC no 3V3, GND no GND, SDA no pino 6, SCL no pino 7. Bateria: TP4056 na bateria, e a saída do TP4056 no pino 5V da placa. Precisa soldar e prender tudo firme numa caixinha.
- **ESP32 + MPU6050** que você já tem (a escolhida): o programa já vem com `#define PLACA_ESP32_MPU6050` ativo. Ligações: MPU6050 VCC no 3V3, GND no GND, SDA no GPIO21, SCL no GPIO22. O botão BOOT recentra a raquete. Bateria: para o primeiro teste, um power bank pequeno no cabo USB. Para ficar definitivo, LiPo 3,7 V + carregador TP4056 + regulador de 3,3 V (HT7333 ou ME6211) ligado no pino 3V3. Não ligue a LiPo no VIN/5V, porque o regulador da placa não funciona bem com 3,7 V.
- **XIAO nRF52840 Sense**: menor e mais leve, mas a bateria tem que ser soldada.

## 2. Gravar o programa na placa (Arduino IDE)

1. Em Preferências, em "URLs adicionais", coloque `https://espressif.github.io/arduino-esp32/package_esp32_index.json`.
2. No Gerenciador de Placas, instale "esp32 by Espressif" (versão 3.x).
3. Abra `firmware/raquete_esp32/raquete_esp32.ino`.
4. No topo do arquivo, deixe ativa a linha da sua placa (hoje está `#define PLACA_ESP32_MPU6050`). Para M5StickC Plus2 use `#define PLACA_M5STICKC_PLUS2`; ESP32 com MPU6050 é `#define PLACA_ESP32_MPU6050` (SDA no pino 21, SCL no 22). Se for ESP32-C3 Super Mini, use `#define PLACA_ESP32C3_MPU6050`.
5. Escolha a placa "M5StickC Plus2" (ou "ESP32 Dev Module", ou "ESP32C3 Dev Module" com "USB CDC On Boot" ligado) e a porta USB, e clique em Carregar.
6. Depois de ligar, deixe a placa parada 2 segundos (o LED pisca enquanto ela mede o sensor).

Não precisa de nenhuma biblioteca extra.

Para o XIAO: instale "Seeed nRF52 mbed-enabled Boards", e as bibliotecas "ArduinoBLE" e "Seeed Arduino LSM6DS3".

## 3. Prender na raquete

Prenda a placa na tampa da ponta do cabo, com fita dupla face forte e uma volta de fita isolante ou abraçadeira. Ela não pode girar nem balançar. A posição exata não importa, porque a calibração corrige.

## 4. Abrir no iPhone

O Safari do iPhone não conversa com Bluetooth de placas. Por isso use o app grátis **Bluefy – Web BLE Browser** (App Store).

1. Abra o endereço da página no Bluefy.
2. Toque em "Conectar raquete" e escolha "Raquete-Tenis".
3. Calibrar: siga os dois passos da tela (raquete apontando para cima, depois raquete para a frente com as cordas em pé).
4. Ajuste mão (direita ou esquerda), altura, golpe, velocidade e dificuldade.
5. Toque em "Entrar no óculos", vire o celular deitado e encaixe no óculos.

No jogo:
- Toque na tela, aperte o botão da placa ou dê duas batidinhas leves no aro: recentra a raquete para a frente.
- Toque longo na tela: volta ao menu.

Sem a placa, o botão "Modo demonstração" mostra a raquete batendo sozinha, para você ver a quadra no óculos.

## 5. Ajuste do óculos

Se a imagem ficar dupla, mude "Distância entre as lentes" em Ajustes até as duas imagens se juntarem. "Campo de visão" deixa a quadra mais perto ou mais longe.

## O que ainda não foi testado

- O programa da placa não foi compilado aqui (não havia o Arduino IDE). Se der erro ao compilar, me mande a mensagem.
- Não consegui ver a aparência da página aqui. A física, a calibração e o modo óculos foram testados por simulação.
- O Bluefy diz que tem Bluetooth na página, mas não confirmei se ele passa o movimento da cabeça. Se a quadra não acompanhar a cabeça, me avise.

## Câmera no tripé (a quadra fica parada quando você anda)
1. Prenda uma bola de tênis amarela no alto do óculos.
2. Num iPhone antigo (ex.: iPhone 6s), abra no Safari:
   https://jorgestefani.github.io/tenis-jorge-germano/vr/camera.html
   e toque em **Ligar câmera**. Aparece um código de 4 números.
3. Ponha esse iPhone num tripé, deitado, a 2 ou 3 m, na altura da cabeça, filmando você de frente.
   Bloqueio automático em **Nunca**.
4. No iPhone do óculos, no menu do treinador, em **Câmera no tripé**, digite o código e toque em
   **Conectar à câmera**. Os dois no mesmo Wi-Fi.
5. Dentro do óculos, toque na tela para recentrar: esse ponto vira o seu lugar na quadra.

A página da câmera acha a bola pela cor e manda a posição para o óculos (direto pelo Wi-Fi; a
internet só serve para os dois se acharem). Se a bola não for marcada, toque nela na imagem
para o celular aprender a cor.

## App do iPhone com câmera (deixado de lado)
Na página, o iPhone só sabe para onde a cabeça vira. O app da pasta `app-ios`
usa a câmera de trás para medir quanto você anda, e também conecta a raquete
pelo Bluetooth sem precisar do Bluefy. Instalação pelo Xcode do Mac: veja
`app-ios/COMO-INSTALAR.md`.


## Modo TV (sem óculos)

A TV vira uma janela para a quadra. O desenho usa o tamanho da tela, a sua distância e a altura da TV do piso para a quadra ficar no tamanho e na altura certos.

1. Ligue o Mac na TV (cabo HDMI ou AirPlay) e abra a página do treinador no Chrome, na tela da TV.
2. Em **Modo TV**, marque o tamanho (85 pol.), a sua distância até a TV e a altura da TV do piso (1,5 m), e diga se essa altura é até o meio ou até a borda de baixo da tela.
3. Para a quadra acompanhar a cabeça: iPhone 6s no tripé logo abaixo da TV, no meio, virado para você, com a página da câmera aberta; bola de tênis presa num boné; digite o código em **Câmera no tripé** e conecte.
4. **Entrar no modo TV** (ou a demonstração). Fique no meio, na distância marcada, e aperte espaço para recentrar. Esc volta ao menu, P pausa.

"Um pouco atrás" põe você 4 m atrás da janela, para ver a bola chegar na raquete. "No meu lugar" é a janela exata, mas a bola sai da tela no último metro.
No iPhone espelhado na TV também funciona (raquete pelo Bluefy), mas o comando de voz pode não funcionar lá.


### Modo TV só com o iPhone (câmera da frente)

1. Ponha o iPhone deitado num suporte logo abaixo da TV, no meio (para a TV de 85 polegadas com o centro a 1,5 m, isso dá uns 90 cm a 1 m do piso), com a câmera da frente virada para você e o celular inclinado um pouco para trás (uns 10 a 15 graus), para a câmera olhar para o seu rosto. Fique a 2,5 m da TV.
2. Abra a página do treinador no Safari e espelhe a tela na TV (Central de Controle > Espelhamento de Tela, ou cabo HDMI).
3. Em **Modo TV**, deixe "Quem segue a sua cabeça" em **A câmera da frente deste aparelho**. Toque em **Testar a câmera da frente** e libere a câmera: deve aparecer "Vendo você" quando você estiver na distância marcada.
4. **Entrar no modo TV** (ou a demonstração). Primeiro aparece o guia da câmera: a imagem da câmera com um quadro tracejado e uma frase (também falada) dizendo o que fazer: inclinar o iPhone para trás ou para a frente, dar um passo para um lado, para a frente ou para trás. Quando o seu rosto fica no quadro por 2 segundos, ele centraliza sozinho e passa para o ajuste da quadra. "Já está bom" (ou dizer "pronto") centraliza na hora; "Pular" segue sem centralizar. Para refazer, toque na tela no ajuste e depois em **Câmera**, ou diga "câmera". **Menu** volta para cá.

Andar: para os lados e para cima e para baixo a TV funciona como uma janela. Para os lados a quadra acompanha metade do passo (50%); no ajuste diga "lados menos" ou "lados mais" (ou use os botões), ou mude "Quanto a quadra anda quando você dá um passo para o lado" no menu (100% = janela de verdade). Para a frente e para trás você anda na quadra: cada passo seu vale 5 na quadra (dá para mudar em "Quando você anda para a frente ou para trás"), então chegando 1,5 m mais perto da TV você fica perto da rede, e lá a bola vem sem quicar, para o voleio.

A página acha seus olhos e orelhas na imagem (MediaPipe, roda no próprio celular, nenhuma imagem sai dele). No recentrar ela aprende a sua distância e a inclinação do celular. Se a quadra andar para o lado errado, mude "Lados da câmera da frente".
No Safari não há Bluetooth, então a raquete de verdade só funciona no Bluefy; a demonstração funciona no Safari.

### Ajuste da quadra na TV (antes de jogar)

Ao entrar no modo TV a bola espera. Diga "mais perto" ou "mais longe" (onde a quadra fica), "maior" ou "menor" (tamanho na tela), "mais alto" ou "mais baixo" (altura na tela), ou toque nos botões no alto da tela. "Esta opção" guarda e começa o jogo. "Ajustar" (botão ou voz) volta ao ajuste. Também vale "perto", "longe", "aproximar", "afastar". Fale um comando de cada vez, depois que o app terminar de falar (ele ignora o que ouve enquanto ele mesmo fala, para não obedecer ao som da TV). No canto de cima aparece "Ouvindo" e a última frase entendida; "Microfone parado" quer dizer que é só tocar nele para ligar de novo. Durante o ajuste nada cobre a quadra: o valor novo aparece nessa faixa do canto, e os botões do ajuste somem sozinhos depois de alguns segundos; toque na tela para eles voltarem.
"Quando você chega perto ou se afasta da TV" escolhe quanto a quadra muda com a sua distância: não muda, muda pouco (padrão) ou como numa janela de verdade. Os lados e a altura continuam seguindo você.

### Escala real (1 metro seu = 1 metro na quadra)

No menu, "Escala do seu passo na quadra": "Treino" usa os ajustes de frente (5x) e de lado (50%); "Real" faz 1 metro seu valer 1 metro na quadra, para a frente e para os lados. Na sala, em escala real, você não chega à rede. Durante o ajuste também vale falar "escala real" ou "escala treino", ou tocar nos botões.

### Raquete de verdade, sem sensor (modo TV com a câmera da frente)

1. Recorte uma cartolina ou uma folha de EVA rosa choque (ou azul forte) no tamanho das cordas e prenda dos dois lados da raquete com fita. Evite laranja, vermelho, amarelo e cor de pele, que a câmera confunde com o rosto e com móveis. A cartolina inteira é bem melhor que uma fita fina: de 2,5 m a câmera vê pouco.
2. Sala bem iluminada, sem nada da mesma cor atrás de você.
3. No menu: "Quem segue a sua cabeça" = câmera da frente, e "Raquete no modo TV" = raquete de verdade.
4. Entre no modo TV. Depois do guia da câmera, o app pede a cor: do seu lugar, mostre a raquete para o iPhone e segure parada uns 2 segundos. O app acha sozinho a cor viva maior da imagem, fala "Cor da raquete gravada, azul" e mostra na tela. Se demorar, diga "pronto" ou toque em "Gravar esta cor". Para gravar de novo, diga "cor" ou toque em "Cor da raquete". Roupa e sofá escuros, mesmo azuis, não atrapalham.
5. Jogue: quando a raquete passa onde a bola está, toca a batida e conta acerto. A câmera vê bem o movimento para os lados e para cima, e pouco o para a frente; por isso o app dá sempre um golpe para a frente com força mínima. Comece com golpes mais lentos (golpe muito rápido pode borrar na câmera).
6. No canto de baixo, à esquerda, fica um aviso pequeno: "Raquete achada", "não achada", "vejo a cor, mas fraca" (precisa de mais luz) ou "cor não gravada". A imagem da câmera só aparece quando a raquete some por mais de um segundo e meio, e some de novo quando ela volta. Diga "esconde quadro" para tirar o aviso, e "mostra quadro" para trazer de volta.
7. Toque no aviso para ver os números amarelos (tamanho do vídeo, brilho médio, cor do centro, a cor viva mais forte e o maior pedaço achado). Toque de novo para esconder. Se a raquete não for achada, mande uma foto da TV com esses números.
8. Depois que a cor está gravada o jogo já está valendo. Se você disser "gravar" ou "registrar" no meio do jogo, o app só avisa que a cor já está gravada. Para gravar outra cor, diga "cor".
9. Pedacinhos pequenos da cor, ou pedaços no rosto, pescoço e gola da camisa, não contam como raquete.
10. A raquete é desenhada no lugar da quadra onde a bola chega e nunca sai da tela. A TV inteira, de um lado ao outro, equivale a uns 1,8 m de movimento da sua raquete.
11. Durante o jogo, fale frases curtas. Diga primeiro de quem é ("raquete", "bola" ou "quadra") e depois o que mudar: "abaixe", "suba", "menor", "maior", "mais devagar", "mais rápido", "mais suave". Depois de dizer "raquete" uma vez, pode falar só "abaixe" ou "mais devagar" que vale para a raquete. "Está bom" guarda tudo. "Está ruim" volta o último ajuste. "O que posso falar" mostra a lista na tela.

### Lançar bola e saque, pela voz (versão 25)
1. Diga "lançar bola" (ou "lança", "joga bola", "outra bola"). A máquina lança uma bola, para forehand ou backhand, ao acaso. Repita quantas vezes quiser. Se pedir com uma bola ainda no ar, a próxima sai logo depois.
2. Depois do primeiro pedido, as bolas só saem quando você pede. Para voltar às bolas automáticas, diga "automático".
3. Diga "saque", "toss" ou "realizar o toss". A bola sobe na sua frente, um pouco para o lado da raquete, num ponto um pouco diferente a cada vez. Com a raquete pela câmera na TV, ela sobe e desce devagar, dentro da tela, para dar tempo de bater. Vale bater depois que ela subiu um pouco.
4. Quando a raquete pega a bola, toca um som de batida parecido com o de verdade (mais forte quanto mais rápido o golpe).
5. O app fala onde a bola caiu: "dentro", "fora, no fundo", "fora, na lateral", "rede". No saque, vale a área de saque na diagonal: "saque dentro", "saque fora, passou da linha de saque", "saque fora, no lado errado".
6. "Silêncio" para de falar o resultado. "Volta a falar" liga de novo.
7. Na barra de baixo da TV também há os botões "Lançar bola" e "Saque".

### Raquete de verdade no óculos (versão 26)
1. No menu, em "Raquete no óculos", deixe "Raquete de verdade, sem sensor". Ao entrar no óculos, o iPhone liga a câmera de trás, que fica virada para a frente, como os seus olhos.
2. A tampa da frente do óculos tem que ficar aberta (ou com o furo da câmera livre). Com ela fechada a câmera não vê nada.
3. Se a cor da raquete ainda não foi gravada, o app pede: segure a raquete na sua frente, no meio da visão, com o braço esticado, e fique parado. Para gravar de novo, diga "cor".
4. A raquete aparece onde ela está de verdade, mas só quando está na frente dos seus olhos. Olhe para a bola, como no jogo de verdade, que a câmera vê a raquete chegando.
5. Valem os mesmos comandos do modo TV: "lançar bola", "saque", "automático", "silêncio", "raquete menor", "abaixe", "está bom", "está ruim". "O que posso falar" mostra a lista no painel, nas duas lentes.
6. Se a raquete andar ao contrário (sobe quando você desce), diga "acertar câmera" (versão 27). "Câmera invertida", "gira a câmera" e "espelha a câmera" mudam na mão.
7. Os botões da tela não dão para tocar com o iPhone dentro do óculos: no óculos tudo é pela voz.

### Raquete parada quando a cabeça mexe (versão 27)
1. Depois de gravar a cor, o app pede para acertar a câmera: segure a raquete parada na sua frente e mexa só a cabeça, devagar, para cima, para baixo e para os lados, uns 5 segundos. Ele descobre sozinho o lado certo da imagem e diz "câmera acertada". Isso fica guardado.
2. Para fazer de novo: diga "acertar câmera". Para desistir no meio: "cancela" (fica como estava).
3. A vista do óculos olha 15 graus acima da sua cabeça. Assim você abaixa um pouco a cabeça, a câmera vê a raquete, e a quadra continua de frente. "Cabeça mais baixa" aumenta 5 graus, "cabeça mais alta" diminui. "Está bom" guarda.
4. Quando a raquete sai da câmera, ela fica parada onde estava por 2 segundos e depois some.
5. Limite: a câmera só vê uns 65 por 50 graus na sua frente. A raquete abaixo da cintura ou atrás do corpo não aparece. A imagem da câmera chega com um pequeno atraso.

### Foco e texto na frente (versão 28)
1. No óculos o resultado da bola é só falado ("dentro", "fora", "passou"). Nenhuma frase aparece na frente durante o jogo. "Mostra o resultado" volta a mostrar; "tira o resultado" esconde de novo.
2. A imagem agora usa todos os pontos da tela do iPhone nas lentes, então fica mais nítida.
3. Diga "foco" (ou "está desfocado"): aparece um quadro com letras e o jogo pausa. Gire a rodinha de cima do óculos devagar até as letras pequenas ficarem nítidas. É ela que faz o foco de verdade: aproxima ou afasta as lentes da tela.
4. Se as letras ou a linha vermelha aparecerem dobradas, diga "olhos mais juntos" ou "olhos mais separados" (1 mm por vez). Se o seu óculos tiver rodinha do lado, ela faz o mesmo nas lentes.
5. Se a imagem estiver mais alta ou mais baixa que o meio da lente, diga "imagem para cima" ou "imagem para baixo".
6. Diga "pronto" para guardar, ou "cancela" para voltar como estava.

### Quando você pula ou se abaixa

No menu, "Quando você pula ou se abaixa": "Como num jogo" (padrão) leva a vista junto, e a quadra desce na tela quando você pula; "Como uma janela de verdade" é o jeito antigo, em que a quadra sobe; "A altura não muda" ignora a altura.
