'use strict';
const G = window.AdedonhaGame;
const KEY = 'adedonha_championship_v2';
const LEGACY_KEY = 'adedonha_championship_v1';
const BUILD_VERSION = '2026.12.22-rc.2';
const $ = id => document.getElementById(id);
let state = G.fresh();
let lastSaved = null;
let storageBlocked = false;
let stale = false;
let installPrompt = null;
let warnedRound = null;
let importConfig = null;
let loadedLegacy = false;
const message = text => { $('status-message').textContent = text; };
const storageWarning = text => { $('storage-warning').textContent = text; $('storage-warning').classList.toggle('hidden', !text); };
function node(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}
function readState() {
  try {
    lastSaved = localStorage.getItem(KEY);
    if (lastSaved !== null) state = G.validate(JSON.parse(lastSaved));
    else {
      const old = localStorage.getItem(LEGACY_KEY);
      if (old !== null) {
        state = G.migrate(JSON.parse(old));
        loadedLegacy = true;
      }
    }
  } catch {
    storageBlocked = true;
    storageWarning('Não foi possível recuperar os dados salvos. O campeonato desta sessão não será salvo até você confirmar uma restauração. Os dados anteriores permanecem intactos.');
  }
}
function save() {
  if (stale || storageBlocked) return false;
  try {
    if (localStorage.getItem(KEY) !== lastSaved) {
      stale = true;
      message('O campeonato foi alterado em outra aba. Recarregue esta página antes de continuar.');
      renderControls();
      return false;
    }
    const raw = JSON.stringify(state);
    localStorage.setItem(KEY, raw);
    lastSaved = raw;
    storageWarning('');
    return true;
  } catch {
    storageWarning('Não foi possível salvar. Mantenha esta página aberta e verifique o armazenamento do navegador.');
    return false;
  }
}
function guard(fn) {
  if (stale) return message('Recarregue esta página antes de editar o campeonato.');
  try {
    if (!storageBlocked && localStorage.getItem(KEY) !== lastSaved) {
      stale = true; renderControls(); return message('Outra aba alterou o campeonato. Recarregue antes de continuar.');
    }
  } catch { /* The save action reports unavailable storage. */ }
  try { fn(); } catch (error) { message(error.message || 'Não foi possível concluir esta ação.'); }
}
function action(fn, rebuild = false) {
  guard(() => {
    fn();
    save();
    render(rebuild);
  });
}
function renderPlayers() {
  $('players-list').replaceChildren(...state.players.map(p => {
    const li = node('li');
    li.append(node('span', p.avatar + ' ' + p.name));
    if (state.phase === 'setup') {
      const b = node('button', 'Remover', 'btn ghost small');
      b.type = 'button'; b.disabled = stale;
      b.setAttribute('aria-label', 'Remover ' + p.name);
      b.onclick = () => action(() => { state.players = state.players.filter(x => x.id !== p.id); });
      li.append(b);
    }
    return li;
  }));
}
function renderRanking() {
  const ranks = G.ranking(state);
  const table = node('table', undefined, 'ranking-table');
  const header = node('tr');
  for (const text of ['Posição', 'Jogador', 'Pontos', 'Vitórias', 'Média']) header.append(node('th', text));
  const head = node('thead'); head.append(header); table.append(head);
  const body = node('tbody');
  ranks.forEach((p, i) => {
    const row = node('tr');
    const position = ranks.findIndex(x => x.points === p.points) + 1;
    for (const text of [String(position), p.name, String(p.points), String(p.wins), (p.points / Math.max(p.rounds,1)).toFixed(1)]) row.append(node('td', text));
    body.append(row);
  });
  table.append(body);
  $('ranking-content').replaceChildren(ranks.length ? table : node('p', 'Sem jogadores cadastrados.'));
}
function renderHistory() {
  $('history-list').replaceChildren(...[...state.history].reverse().map(h => {
    const li = node('li');
    const date = new Date(h.date);
    const details = node('details');
    details.append(node('summary', 'Rodada ' + h.number + ' (' + h.letter + ') — ' + (Number.isNaN(+date) ? h.date : date.toLocaleString('pt-BR'))));
    const scores = state.players.map(p => p.name + ': ' + h.scores[p.id] + ' pts').join(' · ');
    details.append(node('p', scores));
    if (Array.isArray(h.entries)) {
      const ul = node('ul');
      for (const e of h.entries) ul.append(node('li', state.players.find(p => p.id === e.id).name + ' — ' + e.category + ': ' + (e.text || '—') + ' (' + e.points + ' pts)'));
      details.append(ul);
    }
    li.append(details); return li;
  }));
}
function renderAnswers() {
  const round = state.active;
  const previous = !round ? state.history.at(-1) : null;
  const result = round && state.phase === 'review' ? G.calculate(state.players, round) : null;
  $('answers-body').replaceChildren(...state.players.map(p => {
    const row = node('tr'); row.dataset.player = p.name;
    row.append(node('th', p.avatar + ' ' + p.name));
    for (const c of G.CATEGORIES) {
      const td = node('td');
      td.dataset.label = c.charAt(0).toUpperCase() + c.slice(1);
      const input = node('input'); input.maxLength = 120; input.dataset.cat = c;
      input.setAttribute('aria-label', p.name + ' — ' + c);
      const a = round?.answers[p.id][c];
      const last = previous?.entries?.find(e => e.id === p.id && e.category === c);
      input.value = a?.text ?? last?.text ?? '';
      input.disabled = stale || state.phase !== 'running';
      input.addEventListener('input', () => guard(() => {
        if (G.answer(state, p.id, c, input.value)) save();
        else { save(); render(true); }
      }));
      td.append(input);
      if (result) {
        const e = result.entries.find(e => e.id === p.id && e.category === c);
        input.classList.add(e.valid ? 'valid' : 'invalid');
        const label = node('label', undefined, 'review-check');
        const check = node('input'); check.type = 'checkbox'; check.checked = a.rejected; check.disabled = stale;
        check.setAttribute('aria-label', 'Anular ' + p.name + ' — ' + c);
        check.onchange = () => action(() => G.reject(state, p.id, c, check.checked), true);
        label.append(check, document.createTextNode('Anular · ' + e.points + ' pts'));
        td.append(label);
      }
      row.append(td);
    }
    const score = node('td', String(result?.scores[p.id] ?? previous?.scores[p.id] ?? 0), 'score'); score.dataset.label = 'Pontos'; row.append(score);
    return row;
  }));
}
function renderTimer() {
  const ms = G.remaining(state);
  const seconds = Math.ceil(ms / 1000);
  $('timer').textContent = String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0');
  $('timer').classList.toggle('warning', seconds <= 60 && !!state.active);
}
function renderControls() {
  const setup = state.phase === 'setup';
  $('setup-card').classList.toggle('hidden', !setup);
  $('game-card').classList.toggle('hidden', setup);
  $('history-card').classList.toggle('hidden', setup);
  $('player-name').disabled = stale;
  $('player-avatar').disabled = stale;
  $('add-player').disabled = stale || state.players.length >= 10;
  $('round-limit').disabled = stale || $('round-unlimited').checked;
  $('round-unlimited').disabled = stale;
  $('start-championship').disabled = stale;
  $('join-room').disabled = stale;
  $('new-round').disabled = stale || state.phase !== 'ready';
  $('stop-round').disabled = stale || state.phase !== 'running';
  $('finish-round').disabled = stale || state.phase !== 'review';
  $('reset-championship').disabled = stale;
  $('reset-active').disabled = stale;
  $('continue-rounds').disabled = stale;
  $('new-championship').disabled = stale;
  $('show-champion').classList.toggle('hidden', state.phase !== 'complete');
  $('round-status').textContent = ({ setup:'Cadastro', ready: 'Pronto para a próxima rodada', running: 'Rodada em andamento', review: 'Revise as respostas e anule as inválidas antes de pontuar.', complete: 'Campeonato encerrado' })[state.phase];
  $('round-counter').textContent = String(state.active?.number ?? (state.phase === 'complete' ? state.history.length : state.history.length + 1));
  $('letter-display').textContent = state.active?.letter ?? state.history.at(-1)?.letter ?? '–';
  $('used-letters').textContent = (state.usedLetters.join(', ') || 'nenhuma') + ' · ciclo ' + state.cycle;
  $('championship-progress').textContent = state.history.length + ' rodada(s) pontuada(s)' + (state.limit ? ' de ' + state.limit : ' · ilimitado');
  $('create-room').disabled = state.players.length < 2;
  $('share-whatsapp').disabled = state.players.length < 2;
  if (stale) $('answers-body').querySelectorAll('input').forEach(i => i.disabled = true);
}
function render(rebuild = false) {
  document.documentElement.dataset.theme = state.theme;
  renderPlayers(); renderControls(); renderTimer(); renderRanking(); renderHistory();
  if (rebuild) renderAnswers();
}
function handleTick() {
  if (stale || state.phase !== 'running') return;
  if (G.tick(state)) {
    save(); render(true);
    message('Tempo esgotado! Revise as respostas antes de pontuar.');
  } else {
    renderTimer();
    if (G.remaining(state) <= 60000 && warnedRound !== state.active.number) {
      warnedRound = state.active.number;
      message('Falta um minuto!');
      $('alert-sound').play().catch(() => {});
    }
  }
}
function configFromUI() {
  return $('round-unlimited').checked ? 0 : Number($('round-limit').value);
}
function shareLink() {
  const clone = { ...state, limit: state.phase === 'setup' ? configFromUI() : state.limit };
  if (!G.validLimit(clone.limit) || (state.phase === 'setup' && !$('round-unlimited').checked && clone.limit < 1)) throw Error('Informe um limite válido.');
  const url = new URL(location.pathname, location.origin);
  url.hash = 'config=' + encodeURIComponent(G.encodeConfig(clone));
  return url.toString();
}
function loadImport(raw) {
  const url = new URL(raw, location.href);
  const token = new URLSearchParams(url.hash.slice(1)).get('config') || url.searchParams.get('room');
  if (!token) throw Error('Link de configuração inválido.');
  importConfig = G.decodeConfig(token);
  $('import-summary').textContent = importConfig.players.length + ' jogadores · ' + (importConfig.limit || 'ilimitado') + ' rodadas. O campeonato atual será substituído por uma cópia independente.';
  $('import-modal').showModal();
}
function cleanImportUrl() {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
}
function setupInputs() {
  $('round-limit').value = state.limit || 5;
  $('round-unlimited').checked = state.limit === 0;
}
function reset() {
  if (!confirm('Apagar o campeonato local e começar novamente? O histórico atual será perdido.')) return;
  if (storageBlocked) {
    if (!confirm('Os dados anteriores não puderam ser lidos. Confirmar a substituição dos dados salvos?')) return;
    storageBlocked = false;
    try { lastSaved = localStorage.getItem(KEY); } catch { /* Report via save. */ }
  }
  action(() => { state = G.fresh(state.theme); warnedRound = null; setupInputs(); $('champion-modal').close(); message('Novo campeonato pronto.'); }, true);
}
function showChampion() {
  const winners = G.winners(state);
  $('champion-content').replaceChildren(node('h3', winners.length ? (winners.length === 1 ? 'Campeão: ' : 'Empate: ') + winners.map(p => p.name).join(', ') : 'Sem vencedor — nenhum ponto registrado'), ...(winners.length ? [node('p', winners[0].points + ' pontos')] : []));
  $('champion-modal').showModal();
}
function printRanking() {
  if (!state.players.length) return message('Cadastre os jogadores antes de exportar.');
  $('print-summary').textContent = state.history.length + ' rodadas pontuadas · ' + new Date().toLocaleString('pt-BR');
  const printable = $('ranking-content').cloneNode(true);
  printable.removeAttribute('id');
  $('print-ranking').replaceChildren(printable);
  window.print();
}
readState();
setupInputs();
if (G.tick(state) || loadedLegacy) {
  save();
  if (loadedLegacy) message('Histórico anterior recuperado. Respostas que a versão antiga não salvava não podem ser restauradas.');
}
$('build-version').textContent = 'Build: ' + BUILD_VERSION;
$('add-player').onclick = () => action(() => {
  G.addPlayer(state, $('player-name').value, $('player-avatar').value, crypto.randomUUID());
  $('player-name').value = ''; $('player-avatar').value = ''; message('Jogador cadastrado.');
});
$('player-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('add-player').click(); });
$('round-limit').onchange = () => action(() => {
  const n = configFromUI();
  if (!Number.isInteger(n) || n < 1 || n > 999) throw Error('Informe de 1 a 999 rodadas.');
  state.limit = n;
});
$('round-unlimited').onchange = () => action(() => {
  const n = configFromUI();
  if (!G.validLimit(n) || (!$('round-unlimited').checked && n < 1)) { $('round-limit').value = 5; state.limit = 5; }
  else state.limit = n;
});
$('start-championship').onclick = () => action(() => {
  const n = configFromUI();
  if (!$('round-unlimited').checked && n < 1) throw Error('Informe de 1 a 999 rodadas.');
  G.start(state, n); message('Campeonato iniciado. Sorteie a primeira letra.');
}, true);
$('new-round').onclick = () => action(() => { G.beginRound(state); message(''); }, true);
$('stop-round').onclick = () => action(() => { G.stop(state); message('Rodada encerrada. Revise e pontue.'); }, true);
$('finish-round').onclick = () => {
  action(() => { G.score(state); message('Pontuação registrada.'); }, true);
  if (state.phase === 'complete' && !$('champion-modal').open) showChampion();
};
$('show-champion').onclick = showChampion;
$('continue-rounds').onclick = () => action(() => { G.continueChampionship(state); $('champion-modal').close(); message('Campeonato continuado sem limite.'); }, true);
$('reset-championship').onclick = reset;
$('reset-active').onclick = reset;
$('new-championship').onclick = reset;
$('toggle-theme').onclick = () => action(() => { state.theme = state.theme === 'light' ? 'dark' : 'light'; });
$('open-ranking').onclick = () => { renderRanking(); $('ranking-modal').showModal(); };
$('close-ranking').onclick = () => $('ranking-modal').close();
$('export-ranking-btn').onclick = printRanking;
$('create-room').onclick = () => { try { $('room-link').value = shareLink(); $('room-modal').showModal(); } catch (e) { message(e.message); } };
$('copy-room-link').onclick = async () => {
  try { await navigator.clipboard.writeText($('room-link').value); $('copy-status').textContent = 'Link copiado.'; }
  catch { $('room-link').select(); $('copy-status').textContent = 'Selecione e copie o link manualmente.'; }
};
$('close-room-modal').onclick = () => $('room-modal').close();
$('share-whatsapp').onclick = () => {
  try { window.open('https://wa.me/?text=' + encodeURIComponent('Configuração para uma partida local de Adedonha: ' + shareLink()), '_blank', 'noopener,noreferrer'); }
  catch (e) { message(e.message); }
};
$('join-room').onclick = () => { try { loadImport($('join-link').value); } catch (e) { message('Não foi possível importar: ' + e.message); } };
$('cancel-import').onclick = () => { importConfig = null; $('import-modal').close(); cleanImportUrl(); };
$('confirm-import').onclick = () => {
  if (!importConfig) return;
  if (storageBlocked) { message('Não é possível substituir dados salvos que não foram recuperados.'); return; }
  action(() => {
    state = { ...G.fresh(state.theme), players: importConfig.players, limit: importConfig.limit }; warnedRound = null;
    setupInputs(); importConfig = null; $('import-modal').close(); cleanImportUrl(); message('Configuração importada. Esta partida é local e independente.');
  }, true);
};
$('import-modal').addEventListener('cancel', () => { importConfig = null; cleanImportUrl(); });
window.addEventListener('storage', e => {
  if (e.key === KEY || e.key === null) {
    if (e.newValue === lastSaved && e.key !== null) return;
    stale = true; renderControls(); message('Campeonato modificado em outra aba. Recarregue antes de continuar.');
  }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('install-app').classList.remove('hidden'); });
window.addEventListener('appinstalled', () => { installPrompt = null; $('install-app').classList.add('hidden'); });
$('install-app').onclick = async () => {
  if (!installPrompt) return;
  try { await installPrompt.prompt(); await installPrompt.userChoice; } catch { message('Não foi possível instalar. Use o menu do navegador.'); }
  installPrompt = null; $('install-app').classList.add('hidden');
};
$('force-refresh').onclick = async () => {
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(location.href);
    if (reg) {
      await reg.update();
      if (reg.waiting || reg.installing) {
        message('Atualização encontrada. Feche todas as abas do Adedonha e reabra para aplicar a nova versão. Seu campeonato permanece salvo.');
        return;
      }
    }
  } catch { message('Sem conexão para verificar atualizações.'); return; }
  location.reload();
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
render(true);
if (!storageBlocked && !loadedLegacy && lastSaved === null) save();
try {
  if (new URLSearchParams(location.hash.slice(1)).has('config') || new URLSearchParams(location.search).has('room')) loadImport(location.href);
} catch (e) { message('Não foi possível importar: ' + e.message); cleanImportUrl(); }
setInterval(handleTick, 250);
document.addEventListener('visibilitychange', handleTick);
window.addEventListener('pageshow', handleTick);
