'use strict';
const { toCells } = require('./words');

const STEP = { across: [0, 1], down: [1, 0] };
const k = (r, c) => r + ',' + c;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// So'z shu joyga sig'sa, kesishuvlar sonini qaytaradi, aks holda -1
function fits(grid, cells, r, c, dir) {
  const [dr, dc] = STEP[dir];
  if (grid.has(k(r - dr, c - dc)) || grid.has(k(r + dr * cells.length, c + dc * cells.length))) return -1;
  let crosses = 0;
  for (let i = 0; i < cells.length; i++) {
    const y = r + dr * i, x = c + dc * i;
    const cur = grid.get(k(y, x));
    if (cur) {
      if (cur.ch !== cells[i] || cur.dirs.has(dir)) return -1;
      crosses++;
    } else if (grid.has(k(y + dc, x + dr)) || grid.has(k(y - dc, x - dr))) {
      return -1; // yonma-yon yopishib qolmasin
    }
  }
  return crosses;
}

function attempt(words, target) {
  const grid = new Map();
  const placed = [];
  let box = null;
  let crossings = 0;

  const put = (w, r, c, dir) => {
    const [dr, dc] = STEP[dir];
    w.cells.forEach((ch, i) => {
      const y = r + dr * i, x = c + dc * i;
      if (!grid.has(k(y, x))) grid.set(k(y, x), { ch, r: y, c: x, dirs: new Set() });
      grid.get(k(y, x)).dirs.add(dir);
    });
    const r2 = r + dr * (w.cells.length - 1), c2 = c + dc * (w.cells.length - 1);
    box = box
      ? { top: Math.min(box.top, r), left: Math.min(box.left, c), bottom: Math.max(box.bottom, r2), right: Math.max(box.right, c2) }
      : { top: r, left: c, bottom: r2, right: c2 };
    placed.push({ ...w, r, c, dir });
  };

  let queue = words.slice();
  put(queue.shift(), 0, 0, 'across');

  for (let pass = 0; pass < 3 && placed.length < target; pass++) {
    const rest = [];
    for (const w of queue) {
      if (placed.length >= target) break;
      let best = null;
      for (const cell of grid.values()) {
        if (cell.dirs.size > 1) continue;
        const dir = cell.dirs.has('across') ? 'down' : 'across';
        const [dr, dc] = STEP[dir];
        for (let i = 0; i < w.cells.length; i++) {
          if (w.cells[i] !== cell.ch) continue;
          const r = cell.r - dr * i, c = cell.c - dc * i;
          const x = fits(grid, w.cells, r, c, dir);
          if (x < 1) continue;
          const h = Math.max(box.bottom, r + dr * (w.cells.length - 1)) - Math.min(box.top, r) + 1;
          const wd = Math.max(box.right, c + dc * (w.cells.length - 1)) - Math.min(box.left, c) + 1;
          const score = x * 40 - Math.max(h, wd) * 3 - Math.abs(h - wd) * 2 + Math.random() * 4;
          if (!best || score > best.score) best = { r, c, dir, score, x };
        }
      }
      if (best) { put(w, best.r, best.c, best.dir); crossings += best.x; }
      else rest.push(w);
    }
    queue = rest;
  }
  const side = Math.max(box.bottom - box.top, box.right - box.left) + 1;
  return { placed, box, score: placed.length * 1000 + crossings * 20 - side * 5 };
}

/** items: [{answer, clue}] — ro'yxat boshidagilar ustuvor. */
function buildCrossword(items, target, tries = 150) {
  const words = items.map(it => ({ ...it, cells: toCells(it.answer) })).filter(w => w.cells.length >= 2);
  if (!words.length) return null;
  target = Math.min(target, words.length);

  let best = null;
  for (let t = 0; t < tries; t++) {
    // Avval asosiy so'zlar, keyingi urinishlarda zaxiradagilar ham aralashadi
    const poolSize = Math.min(words.length, target + Math.floor((t / tries) * (words.length - target + 1)));
    const pool = shuffle(words.slice(0, poolSize)).sort((a, b) => b.cells.length - a.cells.length + (Math.random() - 0.5) * 4);
    const res = attempt(pool.concat(words.slice(poolSize)), target);
    if (!best || res.score > best.score) best = res;
  }

  const { placed, box } = best;
  const entries = placed.map(p => ({ ...p, r: p.r - box.top, c: p.c - box.left }))
    .sort((a, b) => a.r - b.r || a.c - b.c);
  const numbers = new Map();
  for (const e of entries) {
    if (!numbers.has(k(e.r, e.c))) numbers.set(k(e.r, e.c), numbers.size + 1);
    e.num = numbers.get(k(e.r, e.c));
  }
  return {
    rows: box.bottom - box.top + 1,
    cols: box.right - box.left + 1,
    entries: entries.map((e, id) => ({ id, num: e.num, dir: e.dir, r: e.r, c: e.c, cells: e.cells, clue: e.clue })),
  };
}

module.exports = { buildCrossword };
