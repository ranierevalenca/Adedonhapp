/* Regras determinísticas do campeonato. Sem acesso ao DOM ou armazenamento. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AdedonhaGame = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CATEGORIES = ['nome', 'cidade', 'animal', 'objeto', 'comida', 'cor'];
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const DURATION = 300000;
  const normalize = value => String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  const validLimit = n => Number.isInteger(n) && n >= 0 && n <= 999;
  const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const validPlayer = p => plain(p) && typeof p.id === 'string' && /^[-\w]{1,80}$/.test(p.id) && typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 20 && typeof p.avatar === 'string' && p.avatar.length <= 10;
  function validatePlayers(players, min = 0) {
    if (!Array.isArray(players) || players.length < min || players.length > 10 || !players.every(validPlayer)) throw Error('Lista de jogadores inválida.');
    if (new Set(players.map(p => p.id)).size !== players.length || new Set(players.map(p => normalize(p.name))).size !== players.length) throw Error('Jogadores duplicados.');
    return players.map(p => ({ id: p.id, name: p.name.trim(), avatar: p.avatar.trim() || '🙂' }));
  }
  function fresh(theme = 'light') {
    return { schema: 2, theme: theme === 'dark' ? 'dark' : 'light', players: [], limit: 5, phase: 'setup', usedLetters: [], cycle: 1, active: null, history: [] };
  }
  function addPlayer(s, name, avatar, id) {
    if (s.phase !== 'setup') throw Error('O campeonato já começou.');
    s.players = validatePlayers([...s.players, { id, name: String(name).trim(), avatar: String(avatar).trim() || '🙂' }]);
  }
  function start(s, limit) {
    if (s.phase !== 'setup') throw Error('O campeonato já começou.');
    validatePlayers(s.players, 2);
    if (!validLimit(limit)) throw Error('Informe um número inteiro de 1 a 999, ou escolha ilimitado.');
    s.limit = limit;
    s.phase = 'ready';
  }
  function beginRound(s, now = Date.now(), random = Math.random) {
    if (s.phase !== 'ready') throw Error('Conclua a rodada atual primeiro.');
    if (s.limit && s.history.length >= s.limit) throw Error('O campeonato terminou.');
    const used = s.usedLetters.length === ALPHABET.length ? [] : s.usedLetters;
    const pool = ALPHABET.filter(l => !used.includes(l));
    const letter = pool[Math.floor(random() * pool.length)];
    if (!letter) throw Error('Não foi possível sortear a letra.');
    if (!used.length && s.usedLetters.length) s.cycle++;
    s.usedLetters = [...used, letter];
    s.active = { letter, number: s.history.length + 1, deadline: now + DURATION, stoppedAt: null, answers: Object.fromEntries(s.players.map(p => [p.id, Object.fromEntries(CATEGORIES.map(c => [c, { text: '', rejected: false }]))])) };
    s.phase = 'running';
  }
  function remaining(s, now = Date.now()) {
    if (!s.active) return DURATION;
    return Math.max(0, s.active.deadline - (s.active.stoppedAt ?? now));
  }
  function stop(s, now = Date.now()) {
    if (s.phase !== 'running') return false;
    s.active.stoppedAt = Math.min(now, s.active.deadline);
    s.phase = 'review';
    return true;
  }
  function tick(s, now = Date.now()) {
    return s.phase === 'running' && remaining(s, now) === 0 ? stop(s, now) : false;
  }
  function answer(s, id, category, text, now = Date.now()) {
    tick(s, now);
    if (s.phase !== 'running' || !s.players.some(p => p.id === id) || !CATEGORIES.includes(category)) return false;
    s.active.answers[id][category].text = String(text).slice(0, 120);
    return true;
  }
  function reject(s, id, category, rejected) {
    if (s.phase !== 'review' || !s.players.some(p => p.id === id) || !CATEGORIES.includes(category)) return false;
    s.active.answers[id][category].rejected = Boolean(rejected);
    return true;
  }
  function calculate(players, round) {
    const entries = players.flatMap(p => CATEGORIES.map(category => {
      const a = round.answers[p.id][category];
      const word = normalize(a.text);
      return { id: p.id, category, text: a.text, word, valid: !!word && word.startsWith(round.letter.toLowerCase()) && !a.rejected };
    }));
    const counts = new Map();
    for (const e of entries) if (e.valid) {
      const key = e.category + ':' + e.word;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const scores = Object.fromEntries(players.map(p => [p.id, 0]));
    for (const e of entries) {
      e.points = !e.valid ? 0 : counts.get(e.category + ':' + e.word) === 1 ? 10 : 5;
      scores[e.id] += e.points;
    }
    return { scores, entries };
  }
  function score(s, now = Date.now()) {
    if (s.phase !== 'review') throw Error('Encerre a rodada antes de pontuar.');
    const result = calculate(s.players, s.active);
    s.history.push({ number: s.active.number, letter: s.active.letter, scores: result.scores, entries: result.entries, date: new Date(now).toISOString() });
    s.active = null;
    s.phase = s.limit && s.history.length >= s.limit ? 'complete' : 'ready';
    return result;
  }
  function continueChampionship(s) {
    if (s.phase !== 'complete') return false;
    s.limit = 0; s.phase = 'ready'; return true;
  }
  function ranking(s) {
    const ranks = s.players.map(p => ({ ...p, points: 0, wins: 0, rounds: 0 }));
    for (const h of s.history) {
      const top = Math.max(0, ...Object.values(h.scores));
      for (const p of ranks) {
        const points = h.scores[p.id] || 0;
        p.points += points;
        p.rounds++;
        if (top > 0 && points === top) p.wins++;
      }
    }
    return ranks.sort((a,b) => b.points - a.points || a.name.localeCompare(b.name, 'pt-BR'));
  }
  function winners(s) {
    const ranks = ranking(s);
    return ranks.length && ranks[0].points > 0 ? ranks.filter(p => p.points === ranks[0].points) : [];
  }
  function validate(s) {
    if (!plain(s) || s.schema !== 2 || !['setup','ready','running','review','complete'].includes(s.phase) || !validLimit(s.limit) || !['light','dark'].includes(s.theme)) throw Error('Formato de campeonato inválido.');
    validatePlayers(s.players, s.phase === 'setup' ? 0 : 2);
    if (!Number.isInteger(s.cycle) || s.cycle < 1 || !Array.isArray(s.usedLetters) || !s.usedLetters.every(l => ALPHABET.includes(l)) || new Set(s.usedLetters).size !== s.usedLetters.length || !Array.isArray(s.history)) throw Error('Histórico inválido.');
    for (const [i,h] of s.history.entries()) {
      if (!plain(h) || h.number !== i + 1 || !ALPHABET.includes(h.letter) || typeof h.date !== 'string' || !plain(h.scores) || Object.keys(h.scores).length !== s.players.length || !s.players.every(p => Number.isInteger(h.scores[p.id]) && h.scores[p.id] >= 0 && h.scores[p.id] <= 60)) throw Error('Pontuação salva inválida.');
      if (h.entries != null && (!Array.isArray(h.entries) || !h.entries.every(e => plain(e) && s.players.some(p => p.id === e.id) && CATEGORIES.includes(e.category) && typeof e.text === 'string' && [0,5,10].includes(e.points)))) throw Error('Respostas históricas inválidas.');
    }
    if (s.phase === 'setup' && s.history.length || s.phase === 'complete' && (!s.limit || s.history.length < s.limit) || s.limit && s.history.length >= s.limit && !['setup','complete'].includes(s.phase)) throw Error('Estado de rodada inválido.');
    if (['running','review'].includes(s.phase)) {
      const a = s.active;
      if (!plain(a) || !ALPHABET.includes(a.letter) || a.number !== s.history.length + 1 || !Number.isFinite(a.deadline) || (s.phase === 'running' ? a.stoppedAt !== null : !Number.isFinite(a.stoppedAt)) || !plain(a.answers)) throw Error('Rodada salva inválida.');
      for (const p of s.players) for (const c of CATEGORIES) {
        const v = a.answers[p.id]?.[c];
        if (!plain(v) || typeof v.text !== 'string' || v.text.length > 120 || typeof v.rejected !== 'boolean') throw Error('Resposta salva inválida.');
      }
    } else if (s.active !== null) throw Error('Rodada ativa inesperada.');
    return s;
  }
  function migrate(old) {
    if (!plain(old) || !Array.isArray(old.players) || !Array.isArray(old.history)) throw Error('Dados anteriores inválidos.');
    const s = fresh(old.theme);
    s.players = validatePlayers(old.players);
    s.limit = validLimit(old.roundLimit) ? old.roundLimit : 5;
    s.history = [...old.history].reverse().map((h,i) => ({
      number: i+1, letter: h.letter, date: String(h.date ?? ''), entries: null,
      scores: Object.fromEntries(s.players.map(p => [p.id, Object.hasOwn(h.scores || {}, p.name) ? h.scores[p.name] : 0]))
    }));
    s.usedLetters = [...new Set((old.usedLetters || []).filter(l => ALPHABET.includes(l)))];
    if (s.players.length >= 2 && (s.history.length || old.currentLetter)) s.phase = s.limit && s.history.length >= s.limit ? 'complete' : 'ready';
    return validate(s);
  }
  function encodeConfig(s) {
    validatePlayers(s.players, 2);
    const bytes = new TextEncoder().encode(JSON.stringify({ version: 2, players: s.players, roundLimit: s.limit }));
    return btoa(String.fromCharCode(...bytes));
  }
  function decodeConfig(token) {
    if (typeof token !== 'string' || token.length > 16000) throw Error('Link inválido.');
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(token), c => c.charCodeAt(0))));
    if (!plain(data) || (data.version !== undefined && data.version !== 2) || !validLimit(data.roundLimit)) throw Error('Configuração inválida.');
    return { players: validatePlayers(data.players, 2), limit: data.roundLimit };
  }
  return { CATEGORIES, ALPHABET, DURATION, normalize, validLimit, validatePlayers, fresh, addPlayer, start, beginRound, remaining, stop, tick, answer, reject, calculate, score, continueChampionship, ranking, winners, validate, migrate, encodeConfig, decodeConfig };
});
