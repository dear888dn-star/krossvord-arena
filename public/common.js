'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const STATUS = { lobby: 'Kutilmoqda', running: 'O‘yin ketmoqda', ended: 'Tugagan' };

async function request(url, body, headers = {}) {
  const res = await fetch(url, body === undefined ? { headers } : {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: 'Server javob bermadi' }));
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}

function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 3200);
}

// Kutilmagan xatolar jim qolmasin: sahifa tepasida ko‘rsatiladi (tashxis uchun)
function showFatal(msg) {
  if (document.querySelector('.fatal')) return;
  const el = document.createElement('div');
  el.className = 'fatal';
  el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:40;background:#b42318;color:#fff;padding:10px 16px;font:600 14px system-ui';
  el.textContent = 'Sahifada xatolik: ' + msg + ' — Ctrl+F5 bosib yangilang. Yordam bermasa, shu yozuvni dasturchiga yuboring.';
  document.body.append(el);
}
window.addEventListener('error', e => showFatal(e.message || 'noma’lum xato'));
window.addEventListener('unhandledrejection', e => showFatal(e.reason?.message || String(e.reason)));

function confetti() {
  const colors = ['#e5484d', '#2f6fed', '#12a150', '#ffc53d', '#8e4ec6'];
  for (let i = 0; i < 90; i++) {
    const el = document.createElement('i');
    el.className = 'confetti';
    el.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % 5]};animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random()}s`;
    document.body.append(el);
    setTimeout(() => el.remove(), 5500);
  }
}

function ranking(rows, status) {
  const medals = ['🥇', '🥈', '🥉'];
  return rows.map((r, i) => `
    <div class="rank" style="--c:${esc(r.color)}">
      <div class="pos">${status !== 'lobby' && r.score > 0 ? medals[i] || i + 1 : i + 1}</div>
      <div class="info">
        <b>${esc(r.name)}</b> <span class="muted">${r.solved}/${r.total} so‘z${r.seconds != null ? ` · ${mmss(r.seconds)} da tugatdi` : ''}${r.count != null ? ` · ${r.count} ishtirokchi` : ''}</span>
        <div class="bar"><i style="width:${(r.solved / r.total) * 100}%"></i></div>
        ${r.awards.map(a => `<span class="badge">${esc(a)}</span>`).join('')}
      </div>
      <div class="pts">${r.score}</div>
    </div>`).join('');
}

const cellKey = (e, i) => (e.r + (e.dir === 'down' ? i : 0)) + ',' + (e.c + (e.dir === 'across' ? i : 0));
