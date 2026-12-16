'use strict';
// O'yin holati, ball hisoblash va mukofotlar
const crypto = require('crypto');
const { buildCrossword } = require('./crossword');

const WORD_POINTS = 10;      // + har bir harf uchun 2
const HINT_COST = 5;
const WRONG_COST = 2;
const PLACE_BONUS = [100, 70, 50, 30];
const NAMES = ['Lochinlar', 'Burgutlar', 'Yulduzlar', 'Bilimdonlar', 'Zukkolar', 'Chaqmoqlar', 'Olimlar', 'Kashfiyotchilar'];
const COLORS = ['#e5484d', '#2f6fed', '#12a150', '#e08a00', '#8e4ec6', '#0894a8', '#d6409f', '#6b7280'];

const token = () => crypto.randomBytes(12).toString('hex');
const cellKeys = e => e.cells.map((_, i) => (e.r + (e.dir === 'down' ? i : 0)) + ',' + (e.c + (e.dir === 'across' ? i : 0)));

// Har bir guruhga alohida so'zlar; so'z yetmasa aylanma tartibda qayta ishlatiladi
function splitItems(items, groups, perGroup) {
  const each = Math.floor(items.length / groups);
  return Array.from({ length: groups }, (_, g) => {
    const own = items.filter((_, i) => i % groups === g);
    if (own.length >= Math.min(perGroup + 3, each) && own.length >= perGroup) return own;
    const shift = (g * Math.max(1, Math.floor(items.length / groups))) % items.length;
    const rest = items.slice(shift).concat(items.slice(0, shift)).filter(x => !own.includes(x));
    return own.concat(rest).slice(0, Math.max(perGroup + 4, own.length));
  });
}

function createGame({ title, items, groups, words, minutes, mode }) {
  const lists = mode === 'same' ? Array(groups).fill(items) : splitItems(items, groups, words);
  let shared = null;
  const list = lists.map((own, g) => {
    const puzzle = mode === 'same' ? (shared ||= buildCrossword(own, words, 250)) : buildCrossword(own, words);
    if (!puzzle) throw new Error('Krossvord tuzib bo‘lmadi: so‘zlar yetarli emas');
    return {
      id: g, name: NAMES[g], color: COLORS[g], joinKey: crypto.randomBytes(4).toString('hex'),
      puzzle, letters: {}, solved: {}, hinted: {}, score: 0, hints: 0, wrong: 0,
      finishedAt: null, place: null, members: [],
    };
  });
  return {
    id: token().slice(0, 8), title, minutes, mode, status: 'lobby',
    createdAt: Date.now(), startedAt: null, endsAt: null, endedAt: null, groups: list,
  };
}

function tick(game) {
  if (game.status === 'running' && Date.now() >= game.endsAt) { game.status = 'ended'; game.endedAt = game.endsAt; return true; }
  return false;
}

const lockedCells = group => {
  const set = new Set(Object.keys(group.hinted));
  for (const e of group.puzzle.entries) if (group.solved[e.id]) cellKeys(e).forEach(k => set.add(k));
  return set;
};

// Kesishmalar orqali to'liq ochilgan so'zlarni ham hisobga oladi
function settle(game, group, player) {
  const newly = [];
  for (const e of group.puzzle.entries) {
    if (group.solved[e.id]) continue;
    if (cellKeys(e).every((k, i) => group.letters[k] === e.cells[i])) {
      const hinted = cellKeys(e).every(k => group.hinted[k]);
      group.solved[e.id] = { by: player?.name || '', at: Date.now() };
      if (!hinted) {
        group.score += WORD_POINTS + e.cells.length * 2;
        if (player) player.words++;
      }
      newly.push(e.id);
    }
  }
  if (!group.finishedAt && group.puzzle.entries.every(e => group.solved[e.id])) {
    group.finishedAt = Date.now();
    group.place = game.groups.filter(g => g.finishedAt).length;
    const secondsLeft = Math.max(0, Math.floor((game.endsAt - group.finishedAt) / 1000));
    group.finishBonus = (PLACE_BONUS[group.place - 1] || 20) + Math.floor(secondsLeft / 10);
    group.score += group.finishBonus;
    if (game.groups.every(g => g.finishedAt || !g.members.length)) { game.status = 'ended'; game.endedAt = Date.now(); }
  }
  return newly;
}

function setLetters(group, changes) {
  const valid = new Set(group.puzzle.entries.flatMap(cellKeys));
  const locked = lockedCells(group);
  for (const [k, v] of Object.entries(changes || {}).slice(0, 100)) {
    if (!valid.has(k) || locked.has(k)) continue;
    if (v) group.letters[k] = String(v).slice(0, 2); else delete group.letters[k];
  }
}

// So'z to'liq yozilgan, lekin noto'g'ri bo'lsa jarima
function check(game, group, player, entryId) {
  const e = group.puzzle.entries[entryId];
  if (!e || group.solved[e.id]) return { newly: [] };
  const keys = cellKeys(e);
  if (!keys.every(k => group.letters[k])) return { newly: [], incomplete: true };
  if (!keys.every((k, i) => group.letters[k] === e.cells[i])) {
    group.wrong++;
    group.score = Math.max(0, group.score - WRONG_COST);
    return { newly: [], wrong: true };
  }
  return { newly: settle(game, group, player) };
}

function hint(game, group, player, entryId) {
  const e = group.puzzle.entries[entryId];
  if (!e || group.solved[e.id]) return { newly: [] };
  const keys = cellKeys(e);
  const i = keys.findIndex((k, n) => group.letters[k] !== e.cells[n]);
  if (i >= 0) {
    group.letters[keys[i]] = e.cells[i];
    group.hinted[keys[i]] = true;
    group.hints++;
    group.score = Math.max(0, group.score - HINT_COST);
  }
  return { newly: settle(game, group, player) };
}

const elapsed = (game, g) => g.finishedAt ? Math.round((g.finishedAt - game.startedAt) / 1000) : null;

function standings(game) {
  const rows = game.groups.map(g => ({
    id: g.id, name: g.name, color: g.color, score: g.score, hints: g.hints, wrong: g.wrong,
    solved: Object.keys(g.solved).length, total: g.puzzle.entries.length,
    place: g.place, seconds: elapsed(game, g), finishBonus: g.finishBonus || 0,
    members: g.members.map(m => ({ name: m.name, words: m.words })),
    awards: [],
  }));
  rows.sort((a, b) => b.score - a.score || (a.seconds ?? 1e9) - (b.seconds ?? 1e9));
  for (const r of rows) {
    if (r.place === 1) r.awards.push('⚡ Eng tezkor');
    if (r.solved === r.total) r.awards.push('🎯 To‘liq yechdi');
    if (r.solved > 0 && r.hints === 0) r.awards.push('🧠 Yordamsiz');
    if (r.solved > 0 && r.wrong === 0) r.awards.push('💎 Xatosiz');
  }
  return rows;
}

const base = game => ({
  id: game.id, title: game.title, status: game.status, minutes: game.minutes,
  remaining: game.status === 'running' ? Math.max(0, Math.ceil((game.endsAt - Date.now()) / 1000)) : null,
});

// Talabaga javoblar yuborilmaydi (faqat yechilgan kataklar)
function playerView(game, group, player) {
  const waiting = game.status === 'lobby';
  return {
    ...base(game),
    me: { name: player.name, words: player.words },
    group: {
      name: group.name, color: group.color, score: group.score, place: group.place,
      members: group.members.map(m => m.name), letters: group.letters,
      locked: [...lockedCells(group)], solved: Object.keys(group.solved).map(Number),
    },
    puzzle: waiting ? null : {
      rows: group.puzzle.rows, cols: group.puzzle.cols,
      entries: group.puzzle.entries.map(({ cells, ...e }) => ({ ...e, length: cells.length })),
    },
    standings: standings(game).map(({ members, ...r }) => r),
  };
}

module.exports = { createGame, tick, setLetters, check, hint, settle, standings, base, playerView, token };
