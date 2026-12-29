// 新しい版への切りかえ。遊んでいる途中では絶対に読み込みなおさず、面と面のあいだ・ホーム・ステージ選択でだけ切りかえる。
//  1. 新しい版が出たら、裏で全部のファイルを取りおわるまで待つ（sw.js が別のしまい場所に取る。いま遊んでいる版のファイルには触らない）
//  2. 区切り（host.idle() か、クリア画面の「つぎへ」）で「あたらしくするよ」を出し、記録を保存できたことを確かめてから読み込みなおす
//  3. 読み込みなおしたら、行くはずだった面・画面（plan）へそのまま進む
// Service Worker が使えない所（LINE の中など）では、sw.js の V を見て新しい版に気づき、同じ流れで切りかえる。
import { key } from './config.js';

const ROOT = new URL('../', import.meta.url).href;
const PLAN_KEY = key('penguin-slide-update-v1');
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const GAP = 5 * 6e4; // 新しい版があるかをたずねる間隔（少なくとも5分あける）

let me = '', host = null, reg = null, next = ''; // next: SW が次の版を持っている 'sw' ／いまの画面だけ古い 'reload'
let blocked = false, working = false, retryAt = 0, asked = 0, polling = 0;
let got = { v: '', at: 0 }; // Service Worker なしで取っておいた版と時刻

export const busy = () => working;
export const ready = () => !blocked && !working && !!host && (next === 'reload' || !!reg?.waiting) && Date.now() >= retryAt;

// 起動のはじめに1回。切りかえた直後なら { plan }、ふつうの起動なら null
export function booted(version) {
  me = version;
  let r = null;
  try { r = JSON.parse(sessionStorage.getItem(PLAN_KEY) || 'null'); sessionStorage.removeItem(PLAN_KEY); } catch { }
  if (!r) return null;
  if (r.from === version) { blocked = true; return { plan: r.plan || {}, same: true }; } // 読み込みなおしても同じ版だった: くり返さない（次に開いたときにまかせる）
  return { plan: r.plan || {} };
}

// host: { idle(): 切りかえてよい画面か, plan(): いまの画面, save(): 記録を保存して読みなおせたか, cover(on): 案内の幕, more(): plan に足すもの, url(): 開きなおすURL, warm(): あとで読むファイルを先に読む }
export function watch(h) {
  host = h;
  const sw = navigator.serviceWorker;
  if (sw) sw.addEventListener('controllerchange', async () => { // ほかの画面の都合などで SW だけ先に新しくなった: この画面も次の区切りで
    const v = working ? '' : await ask(sw.controller, 'ver');
    if (v && v !== me) found('reload');
  });
  (async () => {
    try { reg = (sw && await sw.register('sw.js')) || null; } catch (e) { console.warn('[sw]', e); }
    if (!reg) { host.warm(); check(true); return; }
    if (reg.waiting) found('sw');
    const track = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && reg.waiting && sw.controller) found('sw'); /* はじめて入ったとき（まだ前の版がない）は数えない */ });
    track(reg.installing);
    reg.addEventListener('updatefound', () => track(reg.installing));
  })();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(() => { if (!document.hidden) check(); }, 30 * 6e4);
}

// 新しい版が出ていないかたずねる（閉じずに置いてある画面のため）
export async function check(now = false) {
  if (!host || blocked || next === 'reload' || reg?.waiting || (!now && Date.now() - asked < GAP)) return;
  asked = Date.now();
  if (reg) { reg.update().catch(() => { }); return; }
  if (await pull()) found('reload');
}

// Service Worker なし: 新しい版が出ていたら全部のファイルを取り、ブラウザのしまい物も新しくする（読み込みなおしたとき版がまざらないように）。新しい版がそろっていれば true
async function pull() {
  try {
    const get = async (f, cache) => { const r = await fetch(new URL(f, ROOT), { cache }); if (!r.ok) throw new Error(f + ' ' + r.status); return r; };
    const t = await (await get('sw.js', 'no-store')).text(), v = t.match(/const V = '([^']+)'/)?.[1];
    if (!v || v === me) return false;
    if (got.v === v && Date.now() - got.at < 8 * 6e4) return true; // ブラウザのしまい物は10分で切れるので、その前なら取りなおさない
    const files = [...t.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    const all = await Promise.all(files.map(async f => [f, await (await get(f, 'reload')).text()]));
    if (!all.find(([f]) => f === 'js/app.js')?.[1].includes(`const VERSION = '${v}'`)) return false;
    got = { v, at: Date.now() };
    return true;
  } catch { return false; } // つながらない: 次の機会に
}

function found(kind) {
  if (next !== 'reload') next = kind;
  if (polling) return;
  let n = 0;
  polling = setInterval(() => { // 区切りの画面で2回つづけて何もしていなければ切りかえる
    n = ready() && host.idle() ? n + 1 : 0;
    if (n >= 2) { n = 0; apply(host.plan(), host.idle); }
  }, 700);
}

function ask(w, msg, ms = 2000) {
  return new Promise(ok => {
    if (!w) return ok('');
    const c = new MessageChannel(), tm = setTimeout(() => ok(''), ms);
    c.port1.onmessage = e => { clearTimeout(tm); ok(e.data); };
    w.postMessage(msg, [c.port2]);
  });
}

// 切りかえる。できたら true（このあとページが読み込みなおされる）。できなければ false で、いまの版のまま続ける
// still: 確かめている間に面が始まったりしていないか（始まっていたら切りかえない）
export async function apply(plan = {}, still = () => true) {
  if (!ready()) return false;
  working = true;
  const quit = (ms, covered) => { retryAt = Date.now() + ms; working = false; if (covered) host.cover(false); return false; };
  if (reg?.waiting && await ask(reg.waiting, 'can', 800) !== 'ok') return quit(3e5); // ほかの画面で遊んでいるかもしれない: 待つ
  if (!still()) return quit(0);
  if (!host.save()) return quit(3e5);
  host.cover(true);
  const t0 = Date.now();
  try {
    if (!await toNew()) return quit(6e4, true);
    sessionStorage.setItem(PLAN_KEY, JSON.stringify({ from: me, plan: { ...plan, ...host.more() } }));
  } catch (e) { console.warn('[update]', e); return quit(3e5, true); }
  await wait(Math.max(0, 1000 - (Date.now() - t0))); // 案内を読めるように
  try { history.replaceState(null, '', host.url()); } catch { }
  location.reload();
  return true;
}
async function toNew() {
  const sw = navigator.serviceWorker, w = reg?.waiting;
  if (!w) return next === 'reload' && (!!reg || await pull());
  let changed;
  const done = new Promise(ok => { changed = () => ok(true); sw.addEventListener('controllerchange', changed, { once: true }); });
  if (await ask(w, 'apply') !== 'ok') { sw.removeEventListener('controllerchange', changed); return false; }
  const ok = await Promise.race([done, wait(6000).then(() => false)]);
  if (!ok) { sw.removeEventListener('controllerchange', changed); next = 'reload'; }
  return ok;
}
