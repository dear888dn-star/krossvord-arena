'use strict';
// Kompyuter (server.js) va Cloudflare (worker.js) uchun umumiy API
const QRCode = require('qrcode');
const { extractText } = require('./extract');
const { offlineItems } = require('./offline');
const { aiItems } = require('./ai');
const { cleanItems } = require('./words');
const G = require('./game');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (msg, status = 400) => { throw new HttpError(status, msg); };

const clamp = (v, min, max, def) => Math.min(max, Math.max(min, Math.floor(Number(v)) || def));

/**
 * store: { db: {apiKey, materials, games}, saveGame(g), deleteGame(id), saveMaterials(), saveSettings() }
 * ctx:   { method, parts, query, token, isTeacher(), body(limit), publicUrl, envKey, teacherInfo }
 */
async function handle(store, ctx) {
  const { db } = store;
  const { parts, query } = ctx;
  const post = ctx.method === 'POST';
  const apiKey = () => db.apiKey || ctx.envKey || '';

  const getGame = id => {
    const game = Object.hasOwn(db.games, id) ? db.games[id] : fail('O‘yin topilmadi', 404);
    if (G.tick(game)) store.saveGame(game);
    return game;
  };

  async function teacherView(game) {
    const groups = await Promise.all(game.groups.map(async g => {
      const link = `${ctx.publicUrl}/play.html?g=${game.id}&k=${g.joinKey}`;
      const svg = await QRCode.toString(link, { type: 'svg', margin: 1 });
      return {
        id: g.id, name: g.name, color: g.color, link, puzzle: g.puzzle,
        qr: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
      };
    }));
    return { ...G.base(game), groups, standings: G.standings(game) };
  }

  async function generate(body) {
    const words = clamp(body.words, 5, 30, 12);
    const groups = clamp(body.groups, 1, 8, 1);
    const want = Math.min(150, body.mode === 'same' ? words + 8 : groups * (words + 4));

    let text = String(body.text || '');
    let pdfBase64 = null;
    if (body.file?.data) {
      if (/\.pdf$/i.test(body.file.name)) pdfBase64 = body.file.data;
      else text = (extractText(body.file.name, Buffer.from(body.file.data, 'base64')) + '\n' + text).trim();
    }
    const useAi = body.engine === 'ai';
    if (!pdfBase64 && text.trim().length < 200) fail('Material juda qisqa. Kamida bir necha abzats matn kiriting.');
    if (pdfBase64 && !useAi) fail('PDF fayl faqat sun’iy intellekt rejimida o‘qiladi. Word/PowerPoint/matn yuklang yoki AI ni yoqing.');
    if (text.length > 600000) fail('Matn juda uzun. Uni bo‘limlarga bo‘lib yuklang.');
    if (useAi && !apiKey()) fail('API kalit kiritilmagan. Sozlamalarga kiring.');

    const items = useAi
      ? await aiItems({ apiKey: apiKey(), text, pdfBase64, count: want, subject: body.subject, difficulty: body.difficulty })
          .catch(e => fail(e.message, 502))
      : offlineItems(text, want);
    if (items.length < 5) fail('Materialdan yetarli so‘z topilmadi. Ko‘proq matn kiriting yoki AI rejimidan foydalaning.');

    const title = String(body.title || '').trim().slice(0, 100) || 'Nomsiz ma’ruza';
    if (text.trim()) {
      db.materials = [{ title, text, at: Date.now() }, ...db.materials.filter(m => m.title !== title)].slice(0, 30);
      store.saveMaterials();
    }
    return { items, requested: want };
  }

  // ---------- Talaba ----------
  if (parts[0] === 'join') {
    const body = post ? await ctx.body(5000) : { g: query.get('g'), k: query.get('k') };
    const game = getGame(String(body.g));
    const group = game.groups.find(g => g.joinKey === body.k) || fail('Guruh havolasi noto‘g‘ri', 404);
    if (!post) return { title: game.title, group: group.name, color: group.color, status: game.status };
    const name = String(body.name || '').trim().slice(0, 30) || fail('Ismingizni kiriting');
    if (game.status === 'ended') fail('Bu o‘yin tugagan');
    if (group.members.length >= 60) fail('Guruh to‘lgan');
    const player = { token: G.token(), name, words: 0 };
    group.members.push(player);
    store.saveGame(game);
    return { token: player.token };
  }
  if (parts[0] === 'play') {
    const body = post ? await ctx.body(20000) : {};
    const game = getGame(String(query.get('g')));
    let group, player;
    for (const g of game.groups) {
      const p = g.members.find(m => m.token === ctx.token);
      if (p) { group = g; player = p; break; }
    }
    if (!player) fail('Qaytadan qo‘shiling', 401);
    let result = {};
    if (post) {
      if (game.status !== 'running') fail('O‘yin hozir faol emas', 409);
      G.setLetters(group, body.letters);
      if (body.action === 'check') result = G.check(game, group, player, Number(body.entry));
      else if (body.action === 'hint') result = G.hint(game, group, player, Number(body.entry));
      else G.settle(game, group, player);
      store.saveGame(game);
    }
    return { ...G.playerView(game, group, player), result };
  }
  if (parts[0] === 'board') {
    const game = getGame(String(parts[1]));
    return { ...G.base(game), standings: G.standings(game).map(({ members, ...r }) => ({ ...r, count: members.length })) };
  }

  // ---------- O'qituvchi ----------
  if (!ctx.isTeacher()) fail('PIN yoki parol noto‘g‘ri', 401);

  if (parts[0] === 'state') {
    return {
      ...ctx.teacherInfo, hasKey: Boolean(apiKey()), url: ctx.publicUrl, materials: db.materials,
      games: Object.values(db.games).sort((a, b) => b.createdAt - a.createdAt)
        .map(g => { if (G.tick(g)) store.saveGame(g); return { id: g.id, title: g.title, status: g.status, createdAt: g.createdAt, groups: g.groups.length }; }),
    };
  }
  if (parts[0] === 'settings' && post) {
    db.apiKey = String((await ctx.body(5000)).apiKey || '').trim().slice(0, 300);
    store.saveSettings();
    return { ok: true };
  }
  if (parts[0] === 'generate' && post) return generate(await ctx.body(28e6));
  if (parts[0] === 'games' && post && !parts[1]) {
    const body = await ctx.body(500000);
    const items = cleanItems(body.items).slice(0, 200);
    if (items.length < 5) fail('Kamida 5 ta so‘z va savol kerak');
    const game = G.createGame({
      title: String(body.title || 'Krossvord').slice(0, 100), items,
      words: clamp(body.words, 5, 30, 12),
      groups: clamp(body.groups, 1, 8, 1),
      minutes: clamp(body.minutes, 1, 120, 10),
      mode: body.mode === 'same' ? 'same' : 'different',
    });
    db.games[game.id] = game;
    store.saveGame(game);
    return { id: game.id };
  }
  if (parts[0] === 'games' && parts[1]) {
    const game = getGame(parts[1]);
    if (post) {
      const { action } = await ctx.body(5000);
      if (action === 'start' && game.status === 'lobby') {
        game.status = 'running';
        game.startedAt = Date.now();
        game.endsAt = game.startedAt + game.minutes * 60000;
      } else if (action === 'extend' && game.status === 'running') game.endsAt += 60000;
      else if (action === 'stop' && game.status === 'running') { game.status = 'ended'; game.endedAt = Date.now(); }
      else if (action === 'delete') { delete db.games[game.id]; store.deleteGame(game.id); return { ok: true }; }
      store.saveGame(game);
    }
    return teacherView(game);
  }
  fail('Topilmadi', 404);
}

module.exports = { handle, HttpError, fail };
