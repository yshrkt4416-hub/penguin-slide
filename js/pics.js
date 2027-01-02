// ★をあつめると完成するドット絵（オーナー 2026-12-27）。
// 本編の★の合計だけから計算する（セーブに新しい記録は要らない）。1枚目から順に、★1つで絵の1かけらが埋まる。
// 絵のドット（48×48）は js/pics-data.js。図形から tools/pics.mjs で作る。
// need = その絵に要る★。16枚の合計が 900（本編300面 × ★3）になるようにする（tests/pics.mjs が見る）。
import { N, DOTS } from './pics-data.js';
export { N };
export const PICS = [
  { id: 'kikyu', name: 'ゆきやまのききゅう', need: 12 },
  { id: 'daruma', name: 'ゆきだるま', need: 18 },
  { id: 'tebukuro', name: 'あったかてぶくろ', need: 24 },
  { id: 'sakana', name: 'こおりのしたのさかな', need: 30 },
  { id: 'cocoa', name: 'ゆきのひのココア', need: 36 },
  { id: 'usagi', name: 'ゆきうさぎ', need: 42 },
  { id: 'momi', name: 'ゆきのもみのき', need: 48 },
  { id: 'kamakura', name: 'かまくらのあかり', need: 54 },
  { id: 'skate', name: 'スケートぐつ', need: 60 },
  { id: 'koya', name: 'ゆきやまのこや', need: 66 },
  { id: 'kujira', name: 'こおりのうみのくじら', need: 72 },
  { id: 'kuma', name: 'しろくまのともだち', need: 78 },
  { id: 'aurora', name: 'オーロラのよる', need: 84 },
  { id: 'toudai', name: 'ほしぞらのとうだい', need: 90 },
  { id: 'oyako', name: 'ペンギンのおやこ', need: 93 },
  { id: 'minna', name: 'みんないっしょ', need: 93 },
];

// 称号: 完成した絵の枚数で決まる
export const TITLES = [
  { n: 3, name: 'ゆきあそび名人', tier: 'bronze' },
  { n: 6, name: 'こおりの絵かき', tier: 'bronze' },
  { n: 9, name: 'ゆきやまの旅人', tier: 'silver' },
  { n: 12, name: 'オーロラ博士', tier: 'silver' },
  { n: 16, name: 'ゆきぐにの王さま', tier: 'gold' },
];
export const titleAt = done => TITLES.filter(t => t.n <= done).pop() || null;
export const nextTitle = done => TITLES.find(t => t.n > done) || null;

// ★の合計 → { i: いま埋めている絵（全部できたら PICS.length）, have: その絵の★, done: できた枚数 }
export function at(stars) {
  let i = 0, have = Math.max(0, stars);
  while (i < PICS.length && have >= PICS[i].need) have -= PICS[i++].need;
  return { i, have: i < PICS.length ? have : 0, done: i };
}

// 絵の色を1ドットずつの配列にもどす
const cache = {};
export function dots(i) {
  if (cache[i]) return cache[i];
  const [pal, run] = DOTS[PICS[i].id], cols = pal.split(' ').map(c => '#' + c), out = [];
  for (const [, ch, n] of run.matchAll(/([a-zA-Z])(\d*)/g)) { const c = cols['abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(ch)]; for (let k = +n || 1; k; k--) out.push(c); }
  return (cache[i] = out);
}

// ドットを need 個のかけらに分ける: ちらばらせた need 個の点から、近いところを1ドットずつ広げていく（どれもほぼ同じ大きさの、ひとかたまりのかけらになる）。
// 埋まる順は絵ごとに決まった混ぜ方（毎回同じ）。少しずつ、何の絵かがわかってくる
const orders = {};
export function pieces(i) { // かけらの配列（埋まる順）。1つ = マス番号（行×N＋列）の配列
  if (orders[i]) return orders[i];
  const n = PICS[i].need;
  let x = 7919 * (i + 3);
  const rnd = m => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor(x / 65536) % m; };
  let pts = Array.from({ length: n }, () => [rnd(N * 10) / 10, rnd(N * 10) / 10]), own = [];
  for (let t = 0; t < 20; t++) { // 点を自分の持ち場のまん中へ動かして、大きさをそろえる
    own = Array.from({ length: n }, () => []);
    for (let k = 0; k < N * N; k++) { const px = k % N + .5, py = Math.floor(k / N) + .5; let b = 0, bd = 1e9; for (let j = 0; j < n; j++) { const d = (pts[j][0] - px) ** 2 + (pts[j][1] - py) ** 2; if (d < bd) { bd = d; b = j; } } own[b].push(k); }
    pts = own.map((o, j) => o.length ? [o.reduce((a, k) => a + k % N + .5, 0) / o.length, o.reduce((a, k) => a + Math.floor(k / N) + .5, 0) / o.length] : [rnd(N * 10) / 10, rnd(N * 10) / 10]);
  }
  for (let k = n - 1; k > 0; k--) { const j = rnd(k + 1); [own[k], own[j]] = [own[j], own[k]]; }
  return (orders[i] = own);
}

// マス番号の集まりを、色ごとに1つの path にまとめる（横に続くドットは1本の長方形）
function paths(i, on) {
  const d = dots(i), by = {};
  for (let y = 0; y < N; y++) for (let x = 0; x < N;) {
    const k = y * N + x; if (!on.has(k)) { x++; continue; }
    const c = d[k], x0 = x; while (x < N && on.has(y * N + x) && d[y * N + x] === c) x++;
    by[c] = (by[c] || '') + `M${x0} ${y}h${x - x0}v1h${x0 - x}z`;
  }
  return Object.entries(by).map(([c, p]) => `<path d="${p}" fill="${c}"/>`).join('');
}
// 絵の SVG。have = 埋まったかけらの数、from = 前に見たときの数（それより後のかけらは、ぽんと出る動きをつける）、next = つぎに埋まるかけらを光らせる
export function svg(i, have = PICS[i].need, { from = have, next = false } = {}) {
  const full = have >= PICS[i].need && from >= have, ps = have || next ? pieces(i) : [];
  const old = full ? new Set(Array(N * N).keys()) : new Set(ps.slice(0, Math.min(from, have)).flat());
  let blank = ''; // まだのところは、うすい方眼
  if (!full) for (let k = 0; k < N; k += 3) blank += `M0 ${k}h${N}v.5h-${N}zM${k} 0h.5v${N}h-.5z`;
  const fresh = ps.slice(from, have).map((p, k) => `<g class="pxn" style="--d:${Math.min(k * 90, 1500)}ms">${paths(i, new Set(p))}</g>`).join('');
  const nx = next && have < ps.length ? `<path class="pxnext" d="${ps[have].map(k => `M${k % N} ${Math.floor(k / N)}h1v1h-1z`).join('')}"/>` : '';
  return `<svg class="px" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${N}" height="${N}" fill="#e3f0fa"/>${blank ? `<path d="${blank}" fill="#f6fbff"/>` : ''}${paths(i, old)}${fresh}${nx}</svg>`;
}
