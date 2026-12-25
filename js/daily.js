// デイリー「きょうの1問」: 日付（JSTの0時で切り替わる）から、だれが開いても同じ盤面を作る。
import { generate, rng } from './gen.js';
import * as E from './engine.js';

// 'YYYYMMDD'（日本時間）
export function jstDate(t = Date.now()) {
  const d = new Date(t + 9 * 3600e3);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}
export const isYmd = v => /^\d{8}$/.test(v || '');
// ymd の前日
export function prevDay(ymd) {
  const t = Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) - 86400e3;
  return jstDate(t - 9 * 3600e3);
}
export const label = ymd => `${+ymd.slice(4, 6)}/${+ymd.slice(6, 8)}`;

// P39 曜日カーブ（データ係 data/daily-curve.mjs）。曜日は日本時間、0=日 … 6=土。
// CURVE_FROM より前の日は今までの作り方のまま（すでに配った盤面を変えないため。過去7日のカレンダーで同じ盤面が出る）。
export const CURVE_FROM = '20261221';
export const DAILY_CURVE = {
  1: { pens: 2, R: 6, C: 6, min: 6, max: 8, sea: 0, crack: 0, dead: 30 },
  2: { pens: 3, R: 6, C: 6, min: 7, max: 9, sea: 0, crack: 0, dead: 40 },
  3: { pens: 3, R: 7, C: 6, min: 8, max: 10, sea: 0.3, crack: 0, dead: 50 },
  4: { pens: 3, R: 7, C: 6, min: 9, max: 11, sea: 0, crack: 2, dead: 60 },
  5: { pens: 3, R: 7, C: 6, min: 10, max: 12, sea: 0.5, crack: 0, dead: 60 },
  6: { pens: 4, R: 6, C: 6, min: 11, max: 13, sea: 0.3, crack: 0, dead: 60 },
  0: { pens: 4, R: 6, C: 6, min: 12, max: 14, sea: 0.3, crack: 0, dead: 70 },
};
export const WEEK = '日月火水木金土';
export const weekday = ymd => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay();
// 難しさ3段（企画係）: 月=やさしい 1 / 火〜金=ふつう 2 / 土日=むずかしい 3。カーブより前の日はふつう。
export const level = ymd => ymd < CURVE_FROM ? 2 : [3, 1, 2, 2, 2, 2, 3][weekday(ymd)];
export const LEVEL_NAME = ['', 'やさしい', 'ふつう', 'むずかしい'];
// ymd から n 日前
export function daysAgo(ymd, n) { let d = ymd; for (let k = 0; k < n; k++) d = prevDay(d); return d; }

// 行き止まり率（data/daily-curve.mjs の deadRate と同じ数え方）。状態が cap を超えたら null。海の面の生成で上限を見るのに使う。
export function deadRate(st, cap = 20000) {
  const s0 = E.load(st);
  const key = s => s.pens.map(p => p.r + ',' + p.j).join(';') + (s.dyn ? '|' + s.t.map(r => r.join('')).join('') : '');
  const ids = new Map([[key(s0), 0]]), states = [s0], out = [], won = [];
  for (let h = 0; h < states.length; h++) {
    const s = states[h]; won[h] = E.won(s); out[h] = [];
    if (!won[h]) for (const p of s.pens) if (!p.home && !p.kid) for (const d in E.DIRS) {
      const t = E.clone(s); const r = E.slide(t, p.id, d);
      if (!r || (r.fall && !r.cracked)) continue;
      const k = key(t); let i = ids.get(k);
      if (i === undefined) { if (states.length >= cap) return null; i = states.length; ids.set(k, i); states.push(t); }
      out[h].push(i);
    }
  }
  const good = new Uint8Array(states.length); won.forEach((w, i) => { if (w) good[i] = 1; });
  for (let ch = true; ch;) { ch = false; for (let i = 0; i < states.length; i++) if (!good[i] && out[i].some(j => good[j])) { good[i] = 1; ch = true; } }
  return 100 * (states.length - good.reduce((a, b) => a + b, 0)) / states.length;
}

// P53（データ係 p53-p55、企画係の決定 16:46）: 木=矢印2枚・金=ワープ1組を混ぜる。デイリーは全員同じ盤面（章を解放していない人にも同じ。帯で「はじめて！」）。
// GIMMICK_FROM より前の日は今のまま（配った盤面を変えない）。ギミックの日は「はじめての人でも解ける」基準（行き止まり≤40%、遠回り罰≤3）で作る。
export const GIMMICK_FROM = '20261224';
export const FIRST_DEAD = 40, FIRST_DETOUR = 3;
export function dailyOpts(ymd) {
  const wd = weekday(ymd), o = { ...DAILY_CURVE[wd] };
  if (ymd >= GIMMICK_FROM && wd === 4) Object.assign(o, { crack: 0, arrows: 2, R: 6, dead: FIRST_DEAD }); // 木: ひびの代わりに矢印2枚（6×6）
  if (ymd >= GIMMICK_FROM && wd === 5) Object.assign(o, { warps: 1, dead: FIRST_DEAD });                 // 金: ワープ1組（海はそのまま）
  return o;
}
// 行き止まり率と遠回り罰（data/metrics.mjs の measure と同じ数え方）を1回のBFSで出す。状態が cap を超えたら null。
// D.deadRate を広げたもの。遠回り罰 = でたらめ2手（その場に戻るだけの落ちる手も1手）のあと最短で解き直した増分の平均、詰んだ分は除く。
export function firstTimeRate(st, cap = 60000) {
  const s0 = E.load(st);
  const key = s => s.pens.map(p => p.r + ',' + p.j).join(';') + (s.dyn ? '|' + s.t.map(r => r.join('')).join('') : '');
  const ids = new Map([[key(s0), 0]]), states = [s0], out = [], stay = [], won = [];
  for (let h = 0; h < states.length; h++) {
    const s = states[h]; won[h] = E.won(s); out[h] = []; stay[h] = 0;
    if (!won[h]) for (const p of s.pens) if (!p.home && !p.kid) for (const d in E.DIRS) {
      const t = E.clone(s); const r = E.slide(t, p.id, d);
      if (!r) continue;
      if (r.fall && !r.cracked) { stay[h]++; continue; }
      const k = key(t); let i = ids.get(k);
      if (i === undefined) { if (states.length >= cap) return null; i = states.length; ids.set(k, i); states.push(t); }
      out[h].push(i);
    }
  }
  const n = states.length, dist = new Int32Array(n).fill(-1), rev = Array.from({ length: n }, () => []);
  out.forEach((o, a) => o.forEach(b => rev[b].push(a)));
  let q = []; for (let i = 0; i < n; i++) if (won[i]) { dist[i] = 0; q.push(i); }
  while (q.length) { const nq = []; for (const b of q) for (const a of rev[b]) if (dist[a] < 0) { dist[a] = dist[b] + 1; nq.push(a); } q = nq; }
  const opt = dist[0]; if (opt < 0) return null;
  const choices = a => [...out[a], ...Array(stay[a]).fill(a)];
  let pen = 0, wAlive = 0; const c0 = choices(0);
  for (const a of c0) {
    const ca = dist[a] === 0 ? [] : choices(a);
    for (const b of (ca.length ? ca : [a])) { const w = 1 / c0.length / Math.max(1, ca.length); if (dist[b] >= 0) { pen += w * ((ca.length ? 2 : 1) + dist[b] - opt); wAlive += w; } }
  }
  return { dead: 100 * dist.reduce((c, d) => c + (d < 0), 0) / n, detour: wAlive ? pen / wAlive : 0 };
}
export function dailyStage(ymd) {
  if (ymd >= CURVE_FROM) return dailyStageCurve(ymd);
  return dailyStageOld(ymd);
}
function dailyStageCurve(ymd) {
  const o = dailyOpts(ymd), gim = !!(o.arrows || o.warps);
  const r = rng(+ymd * 31 + 7);
  const sea = r() < o.sea;
  let seed = Math.floor(r() * 1e9), st = null;
  for (;;) {
    st = generate(seed++, { R: o.R, C: o.C, pens: o.pens, min: o.min, max: o.max, sea, crack: o.crack, arrows: o.arrows || 0, warps: o.warps || 0 }, 3000, true);
    if (!st) continue;
    if (gim) { // ギミックの日は海でなくても見る
      const f = firstTimeRate({ map: st.map, ...(sea ? { edge: 'sea' } : {}) });
      if (f && f.dead <= o.dead && +f.detour.toFixed(2) <= FIRST_DETOUR) break;
      continue;
    }
    if (!sea) break; // 海でない面は行き止まりが低いので見ない
    const d = deadRate({ map: st.map, edge: 'sea' });
    if (d !== null && d <= o.dead) break;
  }
  return { id: 'd' + ymd, daily: ymd, name: `きょうの1問 ${label(ymd)}`, map: st.map, opt: st.opt, ...(sea ? { edge: 'sea' } : {}) };
}

// 12/20 までの作り方: 最短 8〜12手、ペンギン3〜4匹、4日に1回くらい海の面。
function dailyStageOld(ymd) {
  const r = rng(+ymd * 31 + 7);
  const pens = r() < 0.5 ? 3 : 4, sea = r() < 0.25;
  const [R, C] = pens === 3 ? [7, 6] : [6, 6];
  let seed = Math.floor(r() * 1e9), st = null;
  while (!st) st = generate(seed++, { R, C, pens, min: 8, max: 12, sea }, 3000, true);
  return { id: 'd' + ymd, daily: ymd, name: `きょうの1問 ${label(ymd)}`, map: st.map, opt: st.opt, ...(sea ? { edge: 'sea' } : {}) };
}

// きのうの面の岩が1つうごく: クリアした面の岩を1つだけ2マス以内で動かし、同じ解き方では解けない別の面を作る。
// 気軽に1回すべれるように最短4〜MOVED_MAX手の中から、6手にいちばん近いものを選ぶ。budget ms で見つからなければ null（そのときは予告も出さない）。
export const MOVED_MAX = 8;
// 土曜などのむずかしい日は 4〜8手の面が作れない → 予備として「4手〜min(元の最短, MOVED_ALT_MAX)手」でいちばん短い面を採る（9手以上のときは おかえりカードに最短手数を添える）
export const MOVED_ALT_MAX = 10;
export function movedStage(st, budget = 5000) {
  const t0 = Date.now(), path = E.solveState(E.load(st)), rnd = rng(+(st.daily || 1) * 7 + 5);
  if (!path) return null;
  const rocks = [], free = [], pairs = [];
  st.map.forEach((row, r) => [...row].forEach((ch, j) => { if (ch === '#') rocks.push([r, j]); else if (ch === '.') free.push([r, j]); }));
  for (const a of rocks) for (const b of free) if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 2) pairs.push([a, b]);
  for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  let best = null, alt = null; const cap = Math.min(path.length, MOVED_ALT_MAX);
  for (const [a, b] of pairs) {
    if (Date.now() - t0 > budget) break;
    const g = st.map.map(row => [...row]); g[a[0]][a[1]] = '.'; g[b[0]][b[1]] = '#';
    const next = { map: g.map(row => row.join('')), ...(st.edge ? { edge: st.edge } : {}) }, s = E.load(next);
    if (path.every(m => E.slide(s, m.id, m.dir)) && E.won(s)) continue; // きのうと同じ手順で解けてしまう
    const opt = E.solve(next);
    if (opt > MOVED_MAX && opt <= cap && (!alt || opt < alt.opt)) alt = { ...next, opt, to: b };
    if (opt < 4 || opt > MOVED_MAX || (best && Math.abs(opt - 6) >= Math.abs(best.opt - 6))) continue;
    best = { ...next, opt, to: b };
    if (opt === 6) break;
  }
  return best || alt;
}

// どこまでもペンギン: 1面目から3匹・最短8手前後。5面ごとに一段むずかしく（上限 4匹・最短14手）。
// 6面目からは海の面、11面目からは割れる氷の面がまざる。k は 0 はじまり。
export function endlessParams(k) {
  const tier = Math.floor(k / 5);
  const pens = tier < 2 ? 3 : 4;
  const min = Math.min(12, (pens === 3 ? 7 : 8) + tier), max = min + 2;
  const sea = k >= 5 && k % 3 === 2;
  const crack = k >= 10 && !sea && k % 3 === 0 ? 2 : 0;
  // 割れる氷の面は探すのに時間がかかるので、最短は9手までにおさえる
  const m = crack ? Math.min(min, 9) : min;
  return { R: pens === 3 ? 7 : 6, C: 6, pens, min: m, max: m + 2, sea, crack };
}
// P55（データ係 p53-p55）: 11面目（k=10）から3面に1回 矢印2枚（11,14,17…面目、海の面は除く）、21面目から6面に1回 ワープ1組（21,27,33…面目。その面はひびなし）。子は出さない。
// きょうのコースは日付シードで全員同じ。ENDLESS_FROM より前の日のコースは今までの条件（ext=false）。
export const ENDLESS_FROM = '20261221';
// 4匹の矢印・ひびの面は面づくりが重い（1面に数秒〜数十秒かかり、次の面が出てこない）ので、3匹 7×6 にする（最短は9〜11手のまま）。
// ENDLESS_LIGHT_FROM より前の日のコースは今までの盤面のまま（light=false。配った盤面を変えない）。ランダムはいつも light。
export const ENDLESS_LIGHT_FROM = '20261227';
export function endlessParamsExt(k, light = true) {
  const o = endlessParams(k);
  // 矢印・ワープの面は「使う」面だけ残すので探すのに時間がかかる → 割れる氷の面と同じく最短は9手までにおさえる
  if (k >= 10 && k % 3 === 1 && !o.sea) Object.assign(o, { arrows: 2, min: Math.min(o.min, 9), max: Math.min(o.min, 9) + 2 });
  if (k >= 20 && (k - 20) % 6 === 0) Object.assign(o, { warps: 1, crack: 0, min: Math.min(o.min, 9), max: Math.min(o.min, 9) + 2 });
  if (light && o.pens === 4 && (o.arrows || o.crack)) Object.assign(o, { pens: 3, R: 7 });
  return o;
}
export function endlessStage(k, seed, ext = true, light = true) {
  const o = ext ? endlessParamsExt(k, light) : endlessParams(k);
  let st = null, s = seed;
  while (!st) st = generate(s++, o, 2000, true);
  return { id: 'e', endless: k + 1, name: `${k + 1}面目`, map: st.map, opt: st.opt, ...(o.sea ? { edge: 'sea' } : {}) };
}
export { rng as rngOf };
