'use strict';
const params = new URLSearchParams(location.search);
const gameId = params.get('g');
const joinKey = params.get('k');
const store = `kw:${gameId}:${joinKey}`;
let token = localStorage.getItem(store);
let view = null;
let built = false;
let cur = { entry: 0, i: 0 };
let pending = {};          // hali serverga yetmagan harflar
let sending = Promise.resolve();
let wasSolved = null;
let timeout = null;

const section = id => ['join', 'lobby', 'play', 'end'].forEach(s => $('#' + s).classList.toggle('hide', s !== id));
const api = body => request(`/api/play?g=${encodeURIComponent(gameId)}`, body, { 'X-Token': token });
const entry = () => view.puzzle.entries[cur.entry];
const letterAt = k => (k in pending ? pending[k] : view.group.letters[k]) || '';
const locked = k => view.group.locked.includes(k);

async function showJoin() {
  section('join');
  try {
    const info = await request(`/api/join?g=${encodeURIComponent(gameId)}&k=${encodeURIComponent(joinKey)}`);
    $('#jtitle').textContent = `“${info.title}” — ${info.group} guruhi`;
    $('#jtitle').style.color = info.color;
  } catch (e) { $('#jtitle').textContent = e.message; $('#go').disabled = true; }
}

$('#go').onclick = async () => {
  try {
    token = (await request('/api/join', { g: gameId, k: joinKey, name: $('#name').value })).token;
    localStorage.setItem(store, token);
    refresh();
  } catch (e) { toast(e.message); }
};
$('#name').onkeydown = e => e.key === 'Enter' && $('#go').click();

function build() {
  const p = view.puzzle;
  const cells = {};
  for (const e of p.entries) for (let i = 0; i < e.length; i++) {
    const k = cellKey(e, i);
    cells[k] ||= {};
    if (i === 0) cells[k].num = e.num;
  }
  $('#grid').style.setProperty('--cols', p.cols);
  // Katak o'lchamini ekran kengligiga moslaymiz
  const room = $('main').clientWidth - 70;
  $('#grid').style.setProperty('--size', Math.max(22, Math.min(36, Math.floor(room / p.cols) - 2)) + 'px');
  $('#grid').innerHTML = Object.entries(cells).map(([k, c]) => {
    const [r, col] = k.split(',').map(Number);
    return `<div class="cell" data-k="${k}" style="grid-area:${r + 1}/${col + 1}">${c.num ? `<small>${c.num}</small>` : ''}<span></span></div>`;
  }).join('');
  for (const dir of ['across', 'down']) {
    $('#' + dir).innerHTML = p.entries.filter(e => e.dir === dir)
      .map(e => `<div class="clue" data-e="${e.id}"><b>${e.num}.</b> ${esc(e.clue)} <span class="muted">(${e.length})</span></div>`).join('');
  }
  const cyr = /[А-ЯЁЎҚҒҲ]/i.test(p.entries.map(e => e.clue).join(''));
  const fresh = p.entries.some(e => /[ŞÇÖĞ]/i.test(e.clue));
  const latin = [['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'], ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ...(fresh ? ['Ö', 'Ğ', 'Ş', 'Ç'] : ['O‘', 'G‘'])]];
  const layout = cyr
    ? ['ЙЦУКЕНГШЎЗХЪ', 'ФҚВАПРОЛДЖЭҒ', 'ЯЧСМИТЬБЮЁҲЫЩ']
    : latin;
  $('#keys').innerHTML = layout.map((row, n) => '<div>' + [...row].map(ch => `<button data-ch="${ch}">${ch}</button>`).join('')
    + (n === 2 ? '<button class="wide" data-ch="⌫">⌫</button>' : '') + '</div>').join('');
  built = true;
}

function paint() {
  const e = entry();
  const word = new Set(Array.from({ length: e.length }, (_, i) => cellKey(e, i)));
  for (const el of document.querySelectorAll('.cell')) {
    const k = el.dataset.k;
    el.querySelector('span').textContent = letterAt(k);
    el.classList.toggle('done', locked(k));
    el.classList.toggle('word', word.has(k) && !locked(k));
    el.classList.toggle('cur', k === cellKey(e, cur.i));
  }
  for (const el of document.querySelectorAll('.clue')) {
    el.classList.toggle('on', +el.dataset.e === cur.entry);
    el.classList.toggle('done', view.group.solved.includes(+el.dataset.e));
  }
  $('#curclue').innerHTML = `<b>${e.num} ${e.dir === 'across' ? '→' : '↓'}</b> ${esc(e.clue)} <span class="muted">(${e.length} katak)</span>`;
}

function select(id, i) {
  cur.entry = id;
  const e = entry();
  if (i === undefined) {
    i = 0;
    while (i < e.length - 1 && letterAt(cellKey(e, i))) i++;
  }
  cur.i = i;
  paint();
}

$('#grid').onclick = ev => {
  const k = ev.target.closest('.cell')?.dataset.k;
  if (!k) return;
  const hits = view.puzzle.entries.flatMap(e => Array.from({ length: e.length }, (_, i) => ({ e, i }))).filter(h => cellKey(h.e, h.i) === k);
  const active = cellKey(entry(), cur.i) === k;
  // Kesishgan katakni qayta bosish yo'nalishni almashtiradi
  const hit = (active ? hits.find(h => h.e.id !== cur.entry) : hits.find(h => h.e.id === cur.entry)) || hits[0];
  select(hit.e.id, hit.i);
};
for (const id of ['#across', '#down']) $(id).onclick = ev => {
  const c = ev.target.closest('.clue');
  if (c) { select(+c.dataset.e); $('#grid').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
};

function send(extra = {}) {
  sending = sending.then(async () => {
    const letters = { ...pending };
    if (!extra.action && !Object.keys(letters).length) return;
    try {
      const next = await api({ letters, ...extra });
      for (const k in letters) if (pending[k] === letters[k]) delete pending[k];
      apply(next);
      if (next.result.wrong) toast('❌ Noto‘g‘ri (−2 ball)');
      if (next.result.incomplete) toast('So‘z to‘liq yozilmagan');
    } catch (e) { toast(e.message); }
  });
}

let typeTimer = null;
function type(ch) {
  if (!view?.puzzle || view.status !== 'running') return;
  const e = entry();
  let k = cellKey(e, cur.i);
  if (ch === '⌫') {
    if ((!letterAt(k) || locked(k)) && cur.i > 0) k = cellKey(e, --cur.i);
    if (!locked(k)) pending[k] = '';
  } else {
    if (!locked(k)) pending[k] = ch;
    if (cur.i < e.length - 1) cur.i++;
  }
  paint();
  clearTimeout(typeTimer);
  // So'z to'ldi — avtomatik tekshiramiz
  const full = ch !== '⌫' && Array.from({ length: e.length }, (_, i) => cellKey(e, i)).every(letterAt);
  if (full && k === cellKey(e, e.length - 1)) send({ action: 'check', entry: e.id });
  else typeTimer = setTimeout(send, 350);
}

$('#keys').onclick = ev => ev.target.dataset.ch && type(ev.target.dataset.ch);
$('#check').onclick = () => send({ action: 'check', entry: cur.entry });
$('#hint').onclick = () => send({ action: 'hint', entry: cur.entry });

let apostrophe = null;
document.addEventListener('keydown', ev => {
  if (!view?.puzzle || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.tagName === 'INPUT') return;
  if (ev.key === 'Backspace') type('⌫');
  else if (ev.key === 'Enter') { ev.preventDefault(); $('#check').click(); }
  else if (/^[\p{L}\p{N}]$/u.test(ev.key)) { apostrophe = ev.key.toUpperCase(); type(apostrophe); }
  else if (/^['`‘’ʻ]$/.test(ev.key) && (apostrophe === 'O' || apostrophe === 'G')) {
    // O' yoki G' — oldingi harfga belgi qo'shamiz
    const e = entry();
    if (!(cur.i === e.length - 1 && letterAt(cellKey(e, cur.i)) === apostrophe)) cur.i = Math.max(0, cur.i - 1);
    type(apostrophe + '‘');
    apostrophe = null;
  } else return;
  ev.preventDefault();
});

function apply(next) {
  view = next;
  $('#head').textContent = `${view.group.name} · ${view.me.name}`;
  $('#head').parentElement.style.background = view.group.color;
  $('#score').innerHTML = `⭐ <b>${view.group.score}</b> ball`;
  const t = $('#timer');
  t.textContent = view.status === 'running' ? mmss(view.remaining) : '';
  t.classList.toggle('low', view.status === 'running' && view.remaining <= 30);

  const solved = view.group.solved.length;
  if (wasSolved !== null && solved > wasSolved) toast('✅ To‘g‘ri javob!');
  wasSolved = solved;

  if (view.status === 'lobby') {
    section('lobby');
    $('#members').textContent = 'Guruhdoshlar: ' + view.group.members.join(', ');
    return;
  }
  const finished = view.group.place !== null;
  if (view.status === 'running' && !finished) {
    section('play');
    if (!built) { build(); select(0); } else paint();
    return;
  }
  const first = $('#end').classList.contains('hide');
  section('end');
  const rank = view.standings.findIndex(r => r.name === view.group.name) + 1;
  $('#endtitle').textContent = view.status === 'ended'
    ? `O‘yin tugadi! Guruhingiz ${rank}-o‘rinda`
    : `Barakalla! Krossvordni ${view.group.place}-bo‘lib yechdingiz`;
  $('#final').innerHTML = ranking(view.standings, view.status)
    + `<p class="muted" style="text-align:center">Shaxsiy hissangiz: ${view.me.words} ta so‘z</p>`;
  if (first && (finished || rank === 1)) confetti();
}

async function refresh() {
  clearTimeout(timeout);
  try { apply(await api()); }
  catch (e) {
    if (e.status === 401 || e.status === 404) { localStorage.removeItem(store); token = null; return showJoin(); }
    toast('Aloqa uzildi, qayta urinilmoqda…');
  }
  timeout = setTimeout(refresh, 2500);
}

if (token) refresh(); else showJoin();
