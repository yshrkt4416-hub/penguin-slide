// デイリー「きょうの1問」: 日付（JSTの0時で切り替わる）から、だれが開いても同じ盤面を作る。
import { generate, rng } from './gen.js';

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

// 日付 → ステージ。最短 8〜12手、ペンギン3〜4匹、4日に1回くらい海の面。
export function dailyStage(ymd) {
  const r = rng(+ymd * 31 + 7);
  const pens = r() < 0.5 ? 3 : 4, sea = r() < 0.25;
  const [R, C] = pens === 3 ? [7, 6] : [6, 6];
  let seed = Math.floor(r() * 1e9), st = null;
  while (!st) st = generate(seed++, { R, C, pens, min: 8, max: 12, sea }, 3000, true);
  return { id: 'd' + ymd, daily: ymd, name: `きょうの1問 ${label(ymd)}`, map: st.map, opt: st.opt, ...(sea ? { edge: 'sea' } : {}) };
}

// エンドレス「どこまでもペンギン」: k 面目（0から）の盤面。だんだん難しく（2匹・4手 → 4匹・14手）。
// どこまでもペンギン: 1面目から3匹・最短8手前後。5面ごとに一段むずかしく（上限 4匹・最短14手）。
// 6面目からは海の面、11面目からは割れる氷の面がまざる。k は 0 はじまり。
export function endlessParams(k) {
  const tier = Math.floor(k / 5);
  const pens = tier < 2 ? 3 : 4;
  const min = Math.min(12, (pens === 3 ? 7 : 8) + tier), max = min + 2;
  const sea = k >= 5 && k % 3 === 2;
  const crack = k >= 10 && !sea && k % 3 === 0 ? 2 : 0;
  // 割れる氷の面は探すのに時間がかかるので、最短は10手までにおさえる
  const m = crack ? Math.min(min, 10) : min;
  return { R: pens === 3 ? 7 : 6, C: 6, pens, min: m, max: m + 2, sea, crack };
}
export function endlessStage(k, seed) {
  const o = endlessParams(k);
  let st = null, s = seed;
  while (!st) st = generate(s++, o, 2000, true);
  return { id: 'e', endless: k + 1, name: `どこまでも ${k + 1}面目`, map: st.map, opt: st.opt, ...(o.sea ? { edge: 'sea' } : {}) };
}
