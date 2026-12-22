const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../game.js');
function setup(limit = 2) {
  const s = G.fresh();
  G.addPlayer(s, 'Ana', '🌸', 'a');
  G.addPlayer(s, 'Bia', '🐱', 'b');
  G.start(s, limit); return s;
}
function playing(limit) { const s = setup(limit); G.beginRound(s, 1000, () => 0); return s; }
test('limites de jogadores, nomes equivalentes e nomes vazios', () => {
  const s = G.fresh();
  assert.throws(() => G.start(s, 5));
  G.addPlayer(s,'Ána','', 'a');
  assert.throws(() => G.addPlayer(s,' ana ','', 'b'));
  assert.throws(() => G.addPlayer(s,' ','', 'b'));
  for(let i=0;i<9;i++) G.addPlayer(s, 'P'+i, '', 'p'+i);
  assert.equal(s.players.length,10);
  assert.throws(() => G.addPlayer(s,'extra','','z'));
});
test('limite inteiro e proteção contra nova rodada prematura', () => {
  const s = G.fresh(); G.addPlayer(s,'Ana','','a'); G.addPlayer(s,'Bia','','b');
  assert.throws(() => G.start(s,1.5));
  assert.throws(() => G.start(s,-1));
  G.start(s,1); G.beginRound(s,1000,()=>0);
  assert.throws(() => G.beginRound(s,1000,()=>0));
  assert.throws(() => G.score(s));
  G.stop(s,2000); assert.throws(() => G.beginRound(s));
  G.score(s,3000); assert.equal(s.phase,'complete');
  assert.throws(() => G.score(s));
  assert.throws(() => G.beginRound(s));
});
test('10 única, 5 repetida com acentos, 0 inválida e revisão manual', () => {
  const s = playing();
  G.answer(s,'a','comida',' Açaí ',2000); G.answer(s,'b','comida','acai',2000);
  G.answer(s,'a','animal','Arara',2000); G.answer(s,'b','animal','Baleia',2000);
  G.answer(s,'a','cidade','Aleatória',2000); G.answer(s,'b','objeto','Abajur',2000);
  G.stop(s,3000); G.reject(s,'a','cidade',true);
  assert.deepEqual(G.score(s,4000).scores,{a:15,b:15});
  assert.equal(G.ranking(s)[0].wins,1); assert.deepEqual(G.winners(s).map(x=>x.id),['a','b']);
  assert.equal(s.history.length,1);
});
test('repetição é por categoria, não por palavra global', () => {
  const s = playing();
  G.answer(s,'a','nome','Ariel',2000); G.answer(s,'b','objeto','Ariel',2000);
  G.stop(s,3000); assert.deepEqual(G.score(s,4000).scores,{a:10,b:10});
});
test('relógio por deadline e bloqueio após encerramento', () => {
  const s = playing();
  assert.equal(G.remaining(s,61000),240000);
  assert.equal(G.answer(s,'a','nome','Ana',301001),false);
  assert.equal(s.phase,'review');
  assert.equal(G.remaining(s,999999),0);
  assert.equal(G.answer(s,'a','nome','Ana',303000),false);
});
test('respostas e rejeições persistem em serialização', () => {
  const s = playing();
  G.answer(s,'a','nome','Ana',2000);
  const restored=G.validate(JSON.parse(JSON.stringify(s)));
  assert.equal(restored.active.answers.a.nome.text,'Ana');
  G.stop(restored,3000); G.reject(restored,'a','nome',true);
  assert.equal(G.validate(JSON.parse(JSON.stringify(restored))).active.answers.a.nome.rejected,true);
});
test('26 letras únicas e novo ciclo ilimitado', () => {
  const s=setup(0), used=[];
  for(let i=0;i<27;i++){
    G.beginRound(s,1000,()=>0); used.push(s.active.letter);
    G.stop(s,2000); G.score(s,3000);
  }
  assert.equal(new Set(used.slice(0,26)).size,26);
  assert.equal(s.cycle,2); assert.equal(s.history.length,27);
});
test('não há vencedor em empate de zero pontos; continuar ilimitado', () => {
  const s=playing(1); G.stop(s,2000); G.score(s,3000);
  assert.deepEqual(G.winners(s),[]);
  assert.equal(G.continueChampionship(s),true); assert.equal(s.limit,0);
  G.beginRound(s,4000,()=>0); assert.equal(s.active.number,2);
});
test('configuração unicode e somente jogadores/limite', () => {
  const s=setup(4);
  const decoded=G.decodeConfig(G.encodeConfig(s));
  assert.deepEqual(decoded,{players:s.players,limit:4});
  assert.throws(()=>G.decodeConfig('invalid'));
  const invalid=Buffer.from(JSON.stringify({players:[s.players[0],s.players[0]],roundLimit:4})).toString('base64');
  assert.throws(()=>G.decodeConfig(invalid));
});
test('dados corrompidos rejeitados', () => {
  assert.throws(()=>G.validate({schema:2}));
  const s=playing(); delete s.active.answers.a.nome;
  assert.throws(()=>G.validate(s));
});
test('migração conserva scores, ordena histórico e deixa dados originais intactos', () => {
  const old={theme:'dark',players:[{id:'a',name:'Ana',avatar:''},{id:'b',name:'Bia',avatar:''}],roundLimit:2,usedLetters:['A','B'],history:[{round:3,letter:'B',scores:{Ana:10,Bia:5},date:'hoje'},{round:1,letter:'A',scores:{Ana:5,Bia:10},date:'ontem'}]};
  const before=JSON.stringify(old); const s=G.migrate(old);
  assert.equal(s.phase,'complete'); assert.equal(G.ranking(s)[0].points,15); assert.equal(s.history[1].number,2);
  assert.equal(JSON.stringify(old),before);
});
