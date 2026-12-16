// Cloudflare Workers versiyasi: sahifalar — static assets, holat — bitta Durable Object
import { DurableObject } from 'cloudflare:workers';
import { createHash, timingSafeEqual } from 'node:crypto';
import api from './lib/api.js';

const { handle, HttpError, fail } = api;
const MIN_PASSWORD = 8;
const MAX_FAILS = 10;
const BLOCK_MS = 10 * 60 * 1000;

const reply = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const digest = s => createHash('sha256').update(s).digest();

async function readJson(request, limit) {
  const tooBig = () => new HttpError(413, 'Fayl juda katta (20 MB gacha)');
  if (Number(request.headers.get('content-length')) > limit) throw tooBig();
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body || []) {
    if ((size += chunk.length) > limit) throw tooBig();
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
  catch { throw new HttpError(400, 'So‘rov formati noto‘g‘ri'); }
}

export class KrossvordArena extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.fails = new Map();
    const db = { apiKey: '', materials: [], games: {} };
    const kv = ctx.storage;
    this.store = {
      db,
      saveGame: g => kv.put('game:' + g.id, g),
      deleteGame: id => kv.delete('game:' + id),
      // Har bir material alohida yozuv: bitta qiymat hajmi cheklangan
      saveMaterials: () => {
        for (let i = 0; i < 30; i++) {
          if (db.materials[i]) kv.put('material:' + i, db.materials[i]);
          else kv.delete('material:' + i);
        }
      },
      saveSettings: () => kv.put('apiKey', db.apiKey),
    };
    ctx.blockConcurrencyWhile(async () => {
      db.apiKey = (await kv.get('apiKey')) || '';
      for (const g of (await kv.list({ prefix: 'game:' })).values()) db.games[g.id] = g;
      db.materials = [...(await kv.list({ prefix: 'material:' })).values()].sort((a, b) => b.at - a.at);
    });
  }

  isTeacher(request) {
    const password = this.env.ADMIN_PASSWORD || '';
    if (password.length < MIN_PASSWORD) fail(`Serverda ADMIN_PASSWORD o‘rnatilmagan (kamida ${MIN_PASSWORD} belgi)`, 503);
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const record = this.fails.get(ip);
    if (record && record.until < Date.now()) this.fails.delete(ip);
    if (this.fails.get(ip)?.count >= MAX_FAILS) fail('Juda ko‘p noto‘g‘ri urinish. 10 daqiqadan keyin qayta urining.', 429);
    const given = request.headers.get('x-pin');
    if (given === null) return false;
    if (timingSafeEqual(digest(given), digest(password))) { this.fails.delete(ip); return true; }
    this.fails.set(ip, { count: (this.fails.get(ip)?.count || 0) + 1, until: Date.now() + BLOCK_MS });
    return false;
  }

  async fetch(request) {
    try {
      const url = new URL(request.url);
      if (request.method === 'POST' && !/^application\/json/.test(request.headers.get('content-type') || '')) fail('JSON kutilgan', 415);
      return reply(await handle(this.store, {
        method: request.method,
        parts: url.pathname.split('/').filter(Boolean).slice(1),
        query: url.searchParams,
        token: request.headers.get('x-token'),
        isTeacher: () => this.isTeacher(request),
        body: limit => readJson(request, limit),
        publicUrl: url.origin,
        envKey: this.env.ANTHROPIC_API_KEY,
        teacherInfo: {},
      }));
    } catch (e) {
      if (!e.status) console.error(e);
      return reply({ error: e.status ? e.message : 'Serverda xatolik' }, e.status || 500);
    }
  }
}

export default {
  fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    return env.ARENA.getByName('main').fetch(request);
  },
};
