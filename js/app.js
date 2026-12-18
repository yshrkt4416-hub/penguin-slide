import * as E from './engine.js';
import * as A from './art.js';
import * as Line from './line.js';

const VERSION = '0.1.0';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEV = params.has('dev');

// ---------- data ----------
let STAGES = [];
const SAVE_KEY = 'penguin-slide-save-v1';
let save = { stars: {} };
try { save = { stars: {}, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch (e) {}
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };
const starsOf = st => save.stars[st.id] || 0;
const unlocked = i => DEV || i === 0 || starsOf(STAGES[i - 1]) > 0;

async function loadStages() {
  const custom = params.get('map'); // ?map=.....|..R..|r....
  if (custom) {
    const st = { id: 'custom', name: 'おためしマップ', map: custom.split('|') };
    const errs = E.check(st);
    if (errs.length) alert('マップエラー: ' + errs.join(' / '));
    else return [st];
  }
  const res = await fetch('stages/stages.json', { cache: 'no-cache' });
  return (await res.json()).stages;
}

// ---------- screens ----------
function show(name) {
  for (const s of ['title', 'select', 'game']) $(s).hidden = s !== name;
  $('over').hidden = true;
  if (name === 'select') drawSelect();
}

$('hero').innerHTML = ['r', 'b', 'y', 'g'].map(c => `<div>${A.penguin(c)}</div>`).join('');
$('play').onclick = () => {
  const next = STAGES.findIndex(st => !starsOf(st));
  STAGES.length === 1 ? start(0) : show('select');
  if (next >= 0 && !DEV && STAGES.length > 1) $('stages').children[next]?.scrollIntoView({ block: 'nearest' });
};
$('selBack').onclick = () => show('title');
$('gBack').onclick = () => { if (!busy) show(STAGES.length === 1 ? 'title' : 'select'); };

function drawSelect() {
  const total = STAGES.reduce((a, st) => a + starsOf(st), 0);
  $('starTotal').textContent = `${total}/${STAGES.length * 3}`;
  $('stages').innerHTML = STAGES.map((st, i) => {
    const n = starsOf(st), open = unlocked(i);
    const cls = !open ? 'lock' : !n ? 'cur' : '';
    return `<button type="button" class="${cls}" data-i="${i}" ${open ? '' : 'disabled'} aria-label="ステージ${i + 1}">
      ${open ? i + 1 : '🔒'}<span>${open && n ? '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>` : ''}</span></button>`;
  }).join('');
}
$('stages').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) start(+b.dataset.i); };

// ---------- game ----------
const boardEl = $('board'), grid = $('grid');
let L = 0, s = null, hist = [], els = new Map(), sel = null, busy = false, cs = 56;

const ARROW = { up: 0, right: 90, down: 180, left: 270 };
const arrows = {};
for (const d in ARROW) {
  const a = document.createElement('div');
  a.className = 'arw'; a.setAttribute('role', 'button'); a.setAttribute('aria-label', d);
  a.innerHTML = A.arrow(ARROW[d]);
  a.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (sel) go(sel, d); });
  boardEl.appendChild(a); arrows[d] = a;
}

function start(i) {
  L = i; show('game');
  const st = STAGES[i];
  s = E.load(st);
  if (st.opt == null) st.opt = E.solve(st); // 開発中にoptを書いていないマップでも遊べるように
  s.opt = st.opt;
  hist = []; sel = null; busy = false;
  $('lvn').textContent = st.id === 'custom' ? '?' : i + 1;
  $('sname').textContent = st.name || '';
  grid.innerHTML = s.t.map(r => r.map(t =>
    `<div class="cell${t === '#' ? ' rock' : ''}">${t === '#' ? '<i></i>' : E.TILES[t].nest ? A.home(t) : ''}</div>`).join('')).join('');
  els.forEach(e => e.remove()); els.clear();
  for (const p of s.pens) {
    const e = document.createElement('div');
    e.className = 'pg'; e.innerHTML = A.penguin(p.c);
    e.setAttribute('role', 'button'); e.setAttribute('aria-label', 'ペンギン');
    e.addEventListener('pointerdown', ev => down(ev, p.id));
    boardEl.appendChild(e); els.set(p.id, e);
  }
  layout(); hud();
}

function layout() {
  if (!s) return;
  const area = $('area');
  const w = area.clientWidth, h = area.clientHeight;
  cs = Math.max(28, Math.floor(Math.min((w - 12) / s.C, (h - 22) / s.R, 72)));
  document.documentElement.style.setProperty('--cs', cs + 'px');
  grid.style.gridTemplateColumns = `repeat(${s.C}, ${cs}px)`;
  place(); showArrows();
}
new ResizeObserver(() => { if (!busy) layout(); }).observe($('area'));

const pos = (r, j) => ({ x: 6 + cs * (j + .5), y: 6 + cs * (r + .5) });
const put = (e, p) => { e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; };
function place() {
  for (const p of s.pens) {
    const e = els.get(p.id); put(e, pos(p.r, p.j));
    e.classList.toggle('home', p.home); e.classList.toggle('sel', sel === p.id);
  }
}
function hud() {
  $('mv').textContent = s.moves;
  $('op').textContent = s.opt > 0 ? s.opt + '手' : '-';
  $('ud').disabled = !hist.length;
}
$('rs').onclick = () => { if (!busy) start(L); };
$('ud').onclick = () => { if (busy || !hist.length) return; s = hist.pop(); sel = null; place(); hud(); showArrows(); };

function showArrows() {
  const p = sel && s.pens.find(q => q.id === sel);
  for (const d in arrows) {
    const a = arrows[d];
    if (!p || p.home || busy || !E.slide(E.clone(s), p.id, d)) { a.classList.remove('on'); continue; }
    const [dr, dc] = E.DIRS[d], q = pos(p.r, p.j);
    put(a, { x: q.x + dc * cs * .78, y: q.y + dr * cs * .78 }); a.classList.add('on');
  }
  els.forEach((e, id) => e.classList.toggle('sel', id === sel));
}

// swipe / tap
let drag = null;
function down(ev, id) {
  if (busy) return;
  const p = s.pens.find(q => q.id === id); if (p.home) return;
  ev.preventDefault(); ev.stopPropagation();
  drag = { id, x: ev.clientX, y: ev.clientY, done: false };
}
addEventListener('pointermove', ev => {
  if (!drag || drag.done) return;
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (Math.hypot(dx, dy) < 22) return;
  drag.done = true; // 指を離す前でも、一定距離動いたら即スタート（気持ちよさ優先）
  sel = drag.id;
  go(drag.id, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
});
addEventListener('pointerup', () => {
  if (!drag) return; const d = drag; drag = null;
  if (!d.done) { sel = sel === d.id ? null : d.id; showArrows(); }
});
addEventListener('pointercancel', () => { drag = null; });
boardEl.addEventListener('pointerdown', e => { if (!e.target.closest('.pg,.arw')) { sel = null; showArrows(); } });
addEventListener('keydown', e => {
  const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
  if (m && sel && !$('game').hidden) { e.preventDefault(); go(sel, m); }
});

const vib = ms => { try { navigator.vibrate?.(ms); } catch (e) {} };

async function go(id, dir) {
  if (busy) return;
  const before = E.clone(s);
  const r = E.slide(s, id, dir);
  const e = els.get(id);
  const [dr, dc] = E.DIRS[dir];
  if (!r) {
    e.animate([{ transform: 'none' }, { transform: `translate(${dc * 6}px,${dr * 6}px)` }, { transform: 'none' }], { duration: 160 });
    return;
  }
  hist.push(before); busy = true; showArrows();
  const p0 = before.pens.find(q => q.id === id);
  const pts = [pos(p0.r, p0.j), ...r.cells.map(c => pos(...c))];
  await e.animate(pts.map(p => ({ left: p.x + 'px', top: p.y + 'px' })),
    { duration: 70 * r.cells.length + 90, easing: 'cubic-bezier(.3,.1,.5,1)' }).finished;
  put(e, pts[pts.length - 1]);
  if (r.home) {
    e.classList.add('home'); vib(30);
    await e.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-30%) scale(1.15)' }, { transform: 'none' }],
      { duration: 380, easing: 'ease-out' }).finished;
    sel = null;
  } else {
    vib(10);
    await e.animate([{ transform: 'none' }, { transform: `translate(${dc * 5}px,${dr * 5}px) scale(${dc ? .9 : 1.1},${dr ? .9 : 1.1})` }, { transform: 'none' }],
      { duration: 180 }).finished;
  }
  busy = false; hud(); showArrows();
  if (E.won(s)) end();
}

function end() {
  const st = STAGES[L];
  const n = s.opt > 0 ? E.stars(s.moves, s.opt) : 3;
  $('ost').innerHTML = '<b>' + '★'.repeat(n) + '</b>' + '★'.repeat(3 - n);
  $('opp').textContent = s.moves <= s.opt ? `最短の ${s.moves}手でクリア！` : `${s.moves}手でクリア（最短は ${s.opt}手）`;
  if (st.id !== 'custom' && n > starsOf(st)) { save.stars[st.id] = n; persist(); }
  const next = L < STAGES.length - 1;
  $('oNext').hidden = !next;
  $('oShare').hidden = !Line.canShare();
  $('oShare').onclick = () => Line.shareResult(`🐧 PENGUIN SLIDE! ステージ${L + 1}を${s.moves}手でクリア ${'★'.repeat(n)}`);
  $('over').hidden = false;
  vib([20, 40, 20]);
}
$('oRetry').onclick = () => start(L);
$('oNext').onclick = () => start(L + 1);

// ---------- boot ----------
(async () => {
  const [line, stages] = await Promise.all([Line.initLine(), loadStages()]);
  STAGES = stages;
  $('ver').textContent = `v${VERSION}${DEV ? ' / DEV' : ''}${line.ok ? (line.inClient ? ' / LINE' : ' / LIFF') : ''}`;
  if (params.has('map')) start(0);
  window.PS = { E, STAGES, start, save, reset: () => { localStorage.removeItem(SAVE_KEY); location.reload(); } }; // コンソールからいじる用
})();
