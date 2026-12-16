'use strict';
// Sun'iy intellektsiz rejim: ta'riflar va muhim so'zlarni matndan ajratadi
const { toCells, cleanItems } = require('./words');

const STOP = new Set(('bilan uchun hamda lekin ammo biroq chunki bo‘lib bo‘lgan bo‘ladi bo‘lsa qilib qilish qiladi qilingan ' +
  'ushbu mazkur boshqa barcha ularning uning hisoblanadi deyiladi aytiladi orqali asosida haqida kerak mumkin ' +
  'shuningdek masalan keyin oldin yoki yana juda eng bir necha shunday qaysi qanday ' +
  'который которые является могут также чтобы между').split(' '));

const norm = w => toCells(w).join('').toLowerCase();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD = /[\p{L}][\p{L}'`‘’ʻʼ]*/gu;

function blank(sentence, word) {
  return sentence.replace(new RegExp(esc(word) + "[\\p{L}'‘’ʻʼ]*", 'giu'), '_____');
}

function offlineItems(text, count) {
  const sentences = text.replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 15);
  const items = [];

  // 1) "Atama — ta'rif", "Atama - bu ta'rif", "Atama: ta'rif"
  const def = /^(?:\d+[.)]\s*|[•*-]\s*)?([\p{L}'`‘’ʻʼ]{3,20})(?:\s+\([^)]*\))?\s*(?:[—–:]|\s-\s)\s*(?:bu\s+|это\s+)?(.{12,260})$/iu;
  const isDef = /^([\p{L}'`‘’ʻʼ]{3,20})\s+(?:—\s*)?bu\s+(.{12,260})$/iu;
  for (const s of sentences) {
    const m = s.match(def) || s.match(isDef);
    if (m && !STOP.has(norm(m[1]))) items.push({ answer: m[1], clue: blank(m[2], m[1]) });
  }

  // 2) Ko'p uchraydigan so'zlar: gapdan so'zni yashirib savol qilamiz
  const freq = new Map();
  for (const s of sentences) {
    for (const w of s.match(WORD) || []) {
      const key = norm(w);
      if (key.length < 4 || key.length > 14 || STOP.has(key)) continue;
      const f = freq.get(key) || { word: w, n: 0, sentences: [] };
      f.n++;
      if (w.length < f.word.length) f.word = w;
      if (s.length >= 35 && s.length <= 240) f.sentences.push({ s, w });
      freq.set(key, f);
    }
  }
  const ranked = [...freq.values()].filter(f => f.sentences.length)
    .sort((a, b) => b.n * Math.min(b.word.length, 9) - a.n * Math.min(a.word.length, 9));
  const used = new Set();
  const stems = new Set(items.map(i => norm(i.answer).slice(0, 5)));
  for (const f of ranked) {
    if (items.length >= count) break;
    const stem = norm(f.word).slice(0, 5);
    const hit = f.sentences.find(x => !used.has(x.s));
    if (!hit || stems.has(stem)) continue;
    used.add(hit.s);
    stems.add(stem);
    items.push({ answer: hit.w, clue: 'Nuqtalar o‘rniga mos so‘zni toping: ' + blank(hit.s, hit.w) });
  }
  return cleanItems(items).slice(0, count);
}

module.exports = { offlineItems };
