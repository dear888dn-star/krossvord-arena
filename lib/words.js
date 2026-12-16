'use strict';
// So'zni katakchalarga bo'lish: O‘ va G‘ bitta katak, tutuq belgisi tashlab yuboriladi.
const APOS = /['`´‘’ʻʼ′]/g;

function toCells(word) {
  const s = String(word || '').toUpperCase().replace(APOS, "'");
  const cells = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ((ch === 'O' || ch === 'G') && s[i + 1] === "'") { cells.push(ch + '‘'); i++; }
    else if (/[\p{L}\p{N}]/u.test(ch)) cells.push(ch);
  }
  return cells;
}

// Takrorlar va yaroqsiz so'zlarni olib tashlaydi
function cleanItems(items) {
  const seen = new Set();
  const out = [];
  for (const it of items || []) {
    const answer = String(it.answer || '').trim();
    const clue = String(it.clue || '').trim();
    const cells = toCells(answer);
    const key = cells.join('');
    if (!clue || cells.length < 3 || cells.length > 18 || seen.has(key)) continue;
    seen.add(key);
    out.push({ answer: key, clue });
  }
  return out;
}

module.exports = { toCells, cleanItems };
