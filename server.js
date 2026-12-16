'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { handle, HttpError, fail } = require('./lib/api');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB = path.join(DATA, 'db.json');

fs.mkdirSync(DATA, { recursive: true });
let db = { pin: String(crypto.randomInt(100000, 1000000)), apiKey: '', materials: [], games: {} };
if (fs.existsSync(DB)) db = { ...db, ...JSON.parse(fs.readFileSync(DB, 'utf8')) };

let timer = null;
function save() {
  if (timer) return;
  timer = setTimeout(() => { timer = null; flush(); }, 400);
}
function flush() {
  fs.writeFileSync(DB + '.tmp', JSON.stringify(db));
  fs.renameSync(DB + '.tmp', DB);
}
flush();

function lanAddress() {
  const all = Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => list.map(a => ({ ...a, name })))
    .filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254'));
  const real = all.filter(a => !/virtual|vethernet|vmware|vbox|wsl|hyper-v|tailscale|vpn/i.test(a.name));
  const pick = real.find(a => /wi-?fi|wlan|wireless/i.test(a.name)) || real[0] || all[0];
  return pick ? pick.address : 'localhost';
}
const publicUrl = () => (process.env.PUBLIC_URL || `http://${lanAddress()}:${PORT}`).replace(/\/$/, '');

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Fayl juda katta (20 MB gacha)')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new HttpError(400, 'So‘rov formati noto‘g‘ri')); }
    });
    req.on('error', reject);
  });
}

// Shu kompyuterdan kirilganda PIN so'ralmaydi
function isTeacher(req) {
  const local = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '')
    && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')
    && !req.headers['x-forwarded-for'];
  return local || req.headers['x-pin'] === db.pin;
}

const store = { db, saveGame: save, deleteGame: save, saveMaterials: save, saveSettings: save };

function api(req, url) {
  if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || '')) fail('JSON kutilgan', 415);
  return handle(store, {
    method: req.method,
    parts: url.pathname.split('/').filter(Boolean).slice(1),
    query: url.searchParams,
    token: req.headers['x-token'],
    isTeacher: () => isTeacher(req),
    body: limit => readBody(req, limit),
    publicUrl: publicUrl(),
    envKey: process.env.ANTHROPIC_API_KEY,
    teacherInfo: { pin: db.pin },
  });
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return send(res, 200, await api(req, url));
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = path.join(PUBLIC, name);
    if (!/^[\w-]+\.(html|js|css|svg|json)$/.test(name) || !fs.existsSync(file)) return send(res, 404, { error: 'Topilmadi' });
    send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] + '; charset=utf-8');
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log('\n  KROSSVORD ARENA ishga tushdi');
  console.log(`  O'qituvchi paneli : http://localhost:${PORT}`);
  console.log(`  Talabalar uchun   : ${publicUrl()}  (bir xil Wi-Fi tarmog'ida)`);
  console.log(`  O'qituvchi PIN    : ${db.pin}\n`);
});
process.on('SIGINT', () => { flush(); process.exit(0); });
