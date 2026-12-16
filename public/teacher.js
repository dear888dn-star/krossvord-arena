'use strict';
let pin = sessionStorage.getItem('pin') || '';
let state = null;
let game = null;
let poll = null;

const call = (url, body) => request(url, body, pin ? { 'X-Pin': pin } : {});
const show = id => {
  ['login', 'home-view', 'game-view'].forEach(v => $('#' + v).classList.toggle('hide', v !== id));
  if (id === 'login') $('#pin').focus();
};
const guard = fn => async (...a) => {
  try { await fn(...a); }
  catch (e) {
    if ([401, 429, 503].includes(e.status)) {
      clearInterval(poll);
      show('login');
      $('#loginmsg').textContent = e.status === 401 ? (pin ? 'Parol noto‘g‘ri.' : '') : e.message;
    }
    toast(e.message);
  }
};

const home = guard(async () => {
  clearInterval(poll);
  game = null;
  history.replaceState(null, '', location.pathname);
  state = await call('/api/state');
  show('home-view');
  $('#saved').innerHTML = '<option value="">— tanlang —</option>' + state.materials.map((m, i) => `<option value="${i}">${esc(m.title)}</option>`).join('');
  $('#keystate').textContent = state.hasKey ? '✅ Kalit o‘rnatilgan' : 'Kalit yo‘q — AI rejimi ishlamaydi';
  if (!state.hasKey) $('#engine').value = 'offline';
  $('#info').textContent = `Talabalar manzili: ${state.url}` + (state.pin ? ` · O‘qituvchi PIN: ${state.pin}` : '');
  $('#games').innerHTML = state.games.map(g => `
    <div class="actions" style="margin-bottom:8px">
      <button class="alt" data-open="${g.id}">Ochish</button>
      <b>${esc(g.title)}</b><span class="muted">${g.groups} guruh · ${STATUS[g.status]} · ${new Date(g.createdAt).toLocaleString('uz')}</span>
      <button class="bad" data-del="${g.id}" style="margin-left:auto">O‘chirish</button>
    </div>`).join('') || '<p class="muted">Hali o‘yin yo‘q.</p>';
});

$('#games').onclick = guard(async ev => {
  const { open, del } = ev.target.dataset;
  if (open) await openGame(open);
  if (del && confirm('O‘yin va natijalari o‘chirilsinmi?')) { await call('/api/games/' + del, { action: 'delete' }); await home(); }
});

$('#saved').onchange = () => {
  const m = state.materials[$('#saved').value];
  if (m) { $('#title').value = m.title; $('#text').value = m.text; $('#file').value = ''; }
};

function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, data: r.result.split(',')[1] });
    r.onerror = () => reject(new Error('Faylni o‘qib bo‘lmadi'));
    r.readAsDataURL(file);
  });
}

const settings = () => ({
  title: $('#title').value, subject: $('#subject').value, words: +$('#words').value, groups: +$('#groups').value,
  minutes: +$('#minutes').value, mode: $('#mode').value, difficulty: $('#difficulty').value, engine: $('#engine').value,
});

fetch('mavzular.json').then(r => r.json()).then(list => {
  $('#ready').innerHTML = list.map((c, i) => `<option value="${i}">${esc(c.title)} (${c.items.length} savol)</option>`).join('');
  $('#useready').onclick = () => {
    const c = list[$('#ready').value];
    $('#title').value = c.title;
    $('#words').value = 15;
    $('#groups').value = 4;
    $('#mode').value = 'different';
    $('#items').innerHTML = '';
    c.items.forEach(i => addItem(i.answer, i.clue));
    $('#review').classList.remove('hide');
    $('#status').textContent = `✅ “${c.title}” yuklandi. Tekshirib, “Krossvordlarni tuzish” ni bosing.`;
    $('#review').scrollIntoView({ behavior: 'smooth' });
  };
}).catch(() => {});

function addItem(answer = '', clue = '') {
  const row = document.createElement('div');
  row.className = 'item';
  row.innerHTML = `<input aria-label="Javob" placeholder="Javob" value="${esc(answer)}"><input aria-label="Savol" placeholder="Savol" value="${esc(clue)}"><button class="bad" title="O‘chirish">✕</button>`;
  row.querySelector('button').onclick = () => row.remove();
  $('#items').append(row);
}
$('#add').onclick = () => addItem();

$('#generate').onclick = guard(async () => {
  const file = $('#file').files[0];
  if (file && file.size > 20e6) throw new Error('Fayl 20 MB dan oshmasin');
  $('#generate').disabled = true;
  $('#status').textContent = '⏳ Material o‘rganilmoqda… (AI rejimida 1–3 daqiqa olishi mumkin)';
  try {
    const res = await call('/api/generate', { ...settings(), text: $('#text').value, file: file ? await readFile(file) : null });
    $('#items').innerHTML = '';
    res.items.forEach(i => addItem(i.answer, i.clue));
    $('#review').classList.remove('hide');
    $('#status').textContent = `✅ ${res.items.length} ta so‘z tayyor` + (res.items.length < res.requested ? ` (so‘ralgani ${res.requested}; kam bo‘lsa guruhlar orasida so‘zlar takrorlanishi mumkin)` : '');
    $('#review').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    $('#status').textContent = '❌ ' + e.message;
    if (e.status === 401) throw e;
  } finally {
    $('#generate').disabled = false;
  }
});

$('#create').onclick = guard(async () => {
  const items = [...document.querySelectorAll('.item')].map(r => {
    const [a, c] = r.querySelectorAll('input');
    return { answer: a.value, clue: c.value };
  });
  const { id } = await call('/api/games', { ...settings(), items });
  await openGame(id);
});

$('#savekey').onclick = guard(async () => {
  await call('/api/settings', { apiKey: $('#key').value });
  $('#key').value = '';
  toast('Saqlandi');
  await home();
});

function gridHtml(p, withAnswers) {
  const cells = {};
  for (const e of p.entries) e.cells.forEach((ch, i) => {
    const k = cellKey(e, i);
    cells[k] ||= { ch };
    if (i === 0) cells[k].num = e.num;
  });
  return `<div class="grid" style="--cols:${p.cols}">` + Object.entries(cells).map(([k, c]) => {
    const [r, col] = k.split(',').map(Number);
    return `<div class="cell" style="grid-area:${r + 1}/${col + 1}">${c.num ? `<small>${c.num}</small>` : ''}${withAnswers ? esc(c.ch) : ''}</div>`;
  }).join('') + '</div>';
}

const clueList = (p, dir, answers) => p.entries.filter(e => e.dir === dir)
  .map(e => `<div>${e.num}. ${esc(e.clue)} <span class="muted">(${e.cells.length})</span>${answers ? ` — <b>${esc(e.cells.join(''))}</b>` : ''}</div>`).join('');
const clues = (p, answers) => `<div class="clues"><div><b>Eniga →</b>${clueList(p, 'across', answers)}</div><div><b>Bo‘yiga ↓</b>${clueList(p, 'down', answers)}</div></div>`;

function renderStatic() {
  $('#qrs').innerHTML = game.groups.map(g => `
    <div class="group" style="--c:${esc(g.color)}">
      <h3>${esc(g.name)}</h3><img src="${g.qr}" alt="${esc(g.name)} QR kodi">
      <div><a href="${esc(g.link)}" target="_blank">${esc(g.link)}</a></div>
      <div class="muted">${g.puzzle.entries.length} ta so‘z · <span data-count="${g.id}">0</span> ishtirokchi</div>
    </div>`).join('');
  $('#answers').innerHTML = game.groups.map(g => `<details><summary><b>${esc(g.name)}</b></summary><div class="gridwrap">${gridHtml(g.puzzle, true)}</div>${clues(g.puzzle, true)}</details>`).join('');
  $('#sheets').innerHTML = game.groups.map(g => `<div class="sheet"><h2>${esc(game.title)} — ${esc(g.name)}</h2><p>Ism-familiya: ______________________</p>${gridHtml(g.puzzle, false)}${clues(g.puzzle, false)}</div>`).join('');
  $('#board').href = 'board.html?g=' + game.id;
}

let lastStatus = null;
function renderLive() {
  $('#gtitle').textContent = game.title;
  $('#gstatus').textContent = STATUS[game.status];
  const t = $('#gtimer');
  t.textContent = game.status === 'running' ? mmss(game.remaining) : game.status === 'lobby' ? mmss(game.minutes * 60) : '🏁';
  t.classList.toggle('low', game.status === 'running' && game.remaining <= 30);
  $('#start').classList.toggle('hide', game.status !== 'lobby');
  $('#extend').classList.toggle('hide', game.status !== 'running');
  $('#stop').classList.toggle('hide', game.status !== 'running');
  $('#ranking').innerHTML = ranking(game.standings, game.status) + game.standings.filter(r => r.members.length).map(r =>
    `<p class="muted"><b>${esc(r.name)}:</b> ${r.members.map(m => `${esc(m.name)} (${m.words})`).join(', ')}</p>`).join('');
  for (const r of game.standings) {
    const el = document.querySelector(`[data-count="${r.id}"]`);
    if (el) el.textContent = r.members.length;
  }
  if (lastStatus === 'running' && game.status === 'ended') confetti();
  lastStatus = game.status;
}

async function openGame(id) {
  clearInterval(poll);
  game = await call('/api/games/' + id);
  history.replaceState(null, '', '#' + id);
  lastStatus = null;
  show('game-view');
  renderStatic();
  renderLive();
  window.scrollTo(0, 0);
  poll = setInterval(guard(async () => {
    const next = await call('/api/games/' + id);
    if (game?.id === id) { game = next; renderLive(); }
  }), 3000);
}

const act = action => guard(async () => { game = await call('/api/games/' + game.id, { action }); renderLive(); });
$('#start').onclick = act('start');
$('#extend').onclick = act('extend');
$('#stop').onclick = () => confirm('O‘yin hozir tugatilsinmi?') && act('stop')();
$('#print').onclick = () => window.print();
$('#csv').onclick = () => {
  const safe = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['O‘rin', 'Guruh', 'Ball', 'Yechilgan', 'Jami', 'Vaqt', 'Yordam', 'Xato', 'Ishtirokchilar']]
    .concat(game.standings.map((r, i) => [i + 1, r.name, r.score, r.solved, r.total, r.seconds != null ? mmss(r.seconds) : '', r.hints, r.wrong,
      r.members.map(m => `${m.name} (${m.words})`).join(', ')]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(safe).join(';')).join('\r\n')], { type: 'text/csv' }));
  a.download = 'natijalar.csv';
  a.click();
};

$('#home').onclick = ev => { ev.preventDefault(); home(); };
$('#enter').onclick = () => { pin = $('#pin').value.trim(); sessionStorage.setItem('pin', pin); home(); };
$('#showpin').onchange = () => { $('#pin').type = $('#showpin').checked ? 'text' : 'password'; };
$('#pin').onkeydown =e => e.key === 'Enter' && $('#enter').click();

(async () => {
  const id = location.hash.slice(1);
  await home();
  if (id && state) guard(openGame)(id);
})();
