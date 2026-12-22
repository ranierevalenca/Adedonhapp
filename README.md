# Adedonha Bribs Championship

Jogo de Adedonha em modo campeonato local, de 2 a 10 jogadores.

**Versão candidata 2026.12.22-rc.2** — estabilização do núcleo. O multiplayer entre celulares ainda não está disponível. Compartilhar uma configuração cria uma partida independente, sem trocar respostas, cronômetro ou ranking.

## Jogar

1. Cadastre os jogadores (nomes únicos) e escolha de 1 a 999 rodadas ou ilimitado.
2. Inicie o campeonato e sorteie uma letra. O cronômetro é de 5 minutos.
3. Preencha as categorias no mesmo aparelho. Stop encerra a rodada; o tempo também a encerra automaticamente.
4. Na etapa de revisão, anule respostas inadequadas à categoria ou às regras do grupo. A verificação automática é apenas da inicial, não do significado.
5. Confirme a pontuação: 10 pontos por palavra única, 5 por repetida na mesma categoria e 0 por vazia/inválida. A comparação ignora acentos, caixa e espaços redundantes.
6. O ranking é acumulado somente para rodadas pontuadas. Empates no total são reconhecidos. Ao esgotar as 26 letras, começa um novo ciclo.
7. Abra Ranking Geral para imprimir ou salvar em PDF pelo navegador. O histórico detalha as respostas das rodadas novas.
8. O campeonato local é salvo no navegador. A primeira abertura migra o histórico anterior quando válido, sem apagar a chave original. Respostas em andamento da versão antiga não eram salvas e não podem ser recuperadas. Não use duas abas para editar a mesma partida.

O link compartilhado contém somente a configuração da partida (incluindo nomes dos jogadores), codificada, não criptografada; compartilhe com consentimento. O QR externo foi removido nesta etapa para evitar repassar dados a terceiros. Links antigos podem importar a configuração, sem sincronização online.

## Executar e testar

Sem build e sem dependências para a aplicação:
```sh
python3 -m http.server 4173
```
Abra http://localhost:4173. Para os testes unitários use Node.js 22+:
```sh
npm test
```

Para executar os testes de interface também:

```sh
npm install
npx playwright install chromium webkit
npm run test:browser
BROWSER=webkit npm run test:browser
```

GitHub Pages: https://ranierevalenca.github.io/Adedonhapp/

## PWA

Instalação depende do navegador (no iPhone use o menu Compartilhar > Adicionar à Tela de Início). Após carregar uma vez, o shell pode abrir offline. A atualização usa um cache versionado e não apaga dados nem caches de outros aplicativos. Se uma versão nova esperar pela anterior, feche todas as abas/janelas da versão antiga e reabra.

## Próxima etapa

Multiplayer real requer um serviço remoto autenticado com salas, respostas, controle de acesso, relógio e ranking autoritativos. Não simular rede com armazenamento local. Antes de publicar uma versão estável, testar dispositivos reais, instalação offline e migração.
