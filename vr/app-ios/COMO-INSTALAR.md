# App Treinador VR (iPhone) — como instalar

O app abre o treinador em tela cheia e usa a câmera de trás do iPhone para medir
quanto você anda. Assim a quadra acompanha o seu passo para os lados, para a frente
e para trás. O Bluetooth da raquete também passa a funcionar pelo próprio app
(não precisa mais do Bluefy).

## Cuidado antes de jogar
Com o óculos você não enxerga o lugar onde está. Use uma sala ou quintal vazio,
sem móveis, degraus nem pessoas por perto, e ande devagar no começo.

## Do que precisa
- O Mac com o **Xcode** (grátis na App Store do Mac).
- O cabo do iPhone.
- Uma conta Apple (a mesma do iPhone serve).
- No óculos, a câmera de trás do iPhone tem que ficar livre. Se a tampa da frente
  do VR Box cobrir a câmera, tire ou abra a tampa.
- Lugar bem iluminado: no escuro a câmera não consegue medir o passo.

## Passo a passo (uma vez)
1. Baixe o arquivo `TreinadorVR-app.zip` no Mac e abra. Vai aparecer a pasta
   `TreinadorVR.swiftpm`.
2. Dê dois cliques em `TreinadorVR.swiftpm`. O Xcode abre o projeto.
3. No Xcode, menu **Xcode > Settings > Accounts**, toque no **+** e entre com a sua conta Apple.
4. Ligue o iPhone no Mac pelo cabo e toque em **Confiar** no iPhone.
5. No iPhone: **Ajustes > Privacidade e Segurança > Modo de Desenvolvedor**, ligue e
   deixe o iPhone reiniciar.
6. No Xcode, na barra de cima, escolha o seu iPhone como destino.
7. Clique no primeiro item da lista da esquerda (o projeto), abra a aba **Signing & Capabilities**
   e em **Team** escolha o seu nome (Personal Team).
8. Clique no botão ▶ (Run). O app é instalado no iPhone.
9. Na primeira vez o iPhone pode bloquear: **Ajustes > Geral > VPN e Gerenciamento de
   Dispositivo**, toque no seu e-mail e em **Confiar**. Abra o app de novo.
10. Aceite o uso da **câmera** e, quando conectar a raquete, do **Bluetooth**.

Com a conta Apple grátis o app funciona por 7 dias. Depois, ligue o iPhone no Mac
e clique em ▶ de novo no Xcode.

## Como usar
- Abra o app **Treinador VR**, toque em **Entrar no óculos** (ou na demonstração)
  e encaixe o celular deitado no óculos.
- Fique no lugar onde quer começar e toque na tela (ou aperte o botão da placa)
  para recentrar: esse ponto vira o seu lugar atrás da linha de base.
- Em **Onde a bola vem** escolha "um passo" ou "dois passos para os lados" para a
  máquina jogar a bola longe de você e você ter que se mexer.
- Se aparecer "a câmera não está vendo bem o lugar", acenda a luz ou olhe para uma
  parede com objetos; parede lisa e branca atrapalha.

O app abre a página do site, então as melhorias que eu publicar chegam sozinhas.
Ele precisa de internet para abrir.
Os comandos de voz ainda não funcionam dentro do app.
