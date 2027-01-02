// P38 遊ばれ方を知る計測（匿名の集計だけ）。送り先は config.js の METRICS_URL。空なら何もしない（通信ゼロ）。
// ?metrics=mock を付けると、送る内容をコンソールに出すだけ（送らない）。
//
// 法務・審査係の条件（project files legal/review.md B節）:
//  - 永続の端末IDは持たない。sid は起動ごとにメモリだけで作る（localStorage / sessionStorage に保存しない）。
//  - かわりに day（初回起動から何日目）と first_today（その日の初回起動か）を送る。
//  - 送らない: LINEのユーザーID・名前、アクセストークン、location.href、ニックネーム、自作マップ、シェアの送り先。
//    → このファイルは URL もセーブデータも読まない。呼び出し側が渡した数値・短いidだけを送る。
import { METRICS_URL, PUBLIC_BASE, BETA, REVIEW, key } from './config.js';

const Q = new URLSearchParams(location.search);
const MOCK = Q.get('metrics') === 'mock';
// 手元の確認・自動テスト（localhost）と、開発用の ?dev / ?show / ?map では送らない（CI の通しプレイが本番の集計に混ざらないように）
const TESTING = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || ['dev', 'show', 'map'].some(k => Q.has(k));
// 送るのは公開ページ（GitHub Pages。LINEミニアプリもここを開く）から開いたときだけ。プレビューなど別の場所からは送らない。
const LIVE = (location.origin + location.pathname).startsWith(PUBLIC_BASE);
// ベータ版（/beta/）と審査用の公開場所（penguin-review.katodev.net）からは送らない（本番の集計に試し遊びや審査の操作を混ぜない）
const URL_ = MOCK || TESTING || !LIVE || BETA || REVIEW ? '' : METRICS_URL;

// テスト端末の印（運営者や Claude の試し遊びを集計から外す）。本人が自分の端末で付ける印で、人を見分けるIDではない。
// ?tester=1 で付け、?tester=0 で外す（ホームのバージョン表示を3秒以内に7回たたいても切り替わる）。
const TKEY = key('penguin-slide-tester');
const LS = new URLSearchParams((Q.get('liff.state') || '').replace(/^[^?]*\?/, '')); // LINEのURL（miniapp.line.me/ID?tester=1）から開くと liff.state の中に入って届く
const tq = Q.get('tester') ?? LS.get('tester');
if (tq === '1') try { localStorage.setItem(TKEY, '1'); } catch {}
if (tq === '0') try { localStorage.removeItem(TKEY); } catch {}
export const isTester = () => { try { return localStorage.getItem(TKEY) === '1'; } catch { return false; } };
export function toggleTester() { try { isTester() ? localStorage.removeItem(TKEY) : localStorage.setItem(TKEY, '1'); } catch {} base.tester = isTester(); return base.tester; }
export const on = () => !!URL_ || MOCK;

const sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); // 起動ごと・メモリだけ
const t0 = Date.now();
let base = {}, queue = [], timer = 0;

// ふつうの値だけ通す（数値・真偽・32文字までの文字列）。オブジェクトや長い文字列は落とす。
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && isFinite(v) || typeof v === 'boolean' || typeof v === 'string' && v.length <= 32));

export function init(info) { base = { ...clean(info), ...(isTester() ? { tester: true } : {}) }; }

export function track(ev, data = {}) {
  if (!on()) return;
  const row = { ev, sid, t: Math.round((Date.now() - t0) / 1000), ...base, ...clean(data) };
  if (!row.tester) delete row.tester;
  if (MOCK) { console.info('[metrics]', JSON.stringify(row)); return; }
  queue.push(row);
  if (queue.length >= 20) flush(); else if (!timer) timer = setTimeout(flush, 15000);
}

export function flush() {
  clearTimeout(timer); timer = 0;
  if (!URL_ || !queue.length) return;
  const body = JSON.stringify({ rows: queue.splice(0) });
  // text/plain で送る（Apps Script は CORS の事前確認に答えられないため）。返事は読まない。
  try {
    if (!navigator.sendBeacon?.(URL_, new Blob([body], { type: 'text/plain' }))) fetch(URL_, { method: 'POST', body, keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch { /* 送れなくても遊びには関係ない */ }
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
