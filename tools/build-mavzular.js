'use strict';
// node tools/build-mavzular.js  ->  public/mavzular.json
const fs = require('fs');
const path = require('path');
const { cleanItems } = require('../lib/words');
const src = require('./mavzular-src');
const extra = require('./mavzular-extra');

const out = src.map(ch => ({
  id: ch.id,
  title: ch.title,
  items: cleanItems([...ch.items, ...(extra[ch.id] || [])].map(([answer, clue]) => ({ answer, clue }))),
}));
fs.writeFileSync(path.join(__dirname, '../public/mavzular.json'), JSON.stringify(out));
for (const c of out) console.log(c.id, c.items.length);
