// ステージの自動生成（ブラウザのデイリーと tools/ の両方で使う）。ランダムに盤面を作り、BFS（engine.solveState）で最短手数を出してふるいにかける。
//   node tools/gen.mjs <seed> <R> <C> <ペンギン数> <最短の下限> <最短の上限> [sea] [岩の割合=0.18]
// 条件に合う盤面を1つ見つけたら JSON で出力する。stages.json へ入れたあと `npm run stages` で再確認する。
import { load, solveState, slide, clone, DIRS, fastSolveExt } from './engine.js';

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// P53・P55（データ係 gen-ext）: 矢印の氷・ワープのあなも置ける。arrows=warps=0 のときは今までと同じ乱数の使い方（配ったデイリー・コースの盤面は変わらない）
const AR = ['^', 'v', '<', '>'];
// 速い版（生成用）: ペンギンを置かない盤面で、全マス×4方向に滑らせてループするかを見る。
// ペンギンやおうちは「止める」だけで曲げることはないので、ここでループしなければ実際の盤面でもループしない（安全側。
// おうち・穴は通りぬける扱いにして、ループしうる道すじを多めに数える）。R×C×4 回の短い計算だけ。
export function staticLoopFree(st) {
  const g = st.map, R = g.length, C = g[0].length;
  const wp = {}; const at = {}; g.forEach((row, i) => [...row].forEach((ch, j) => { if ('opq'.includes(ch)) (at[ch] ||= []).push([i, j]); }));
  for (const ch in at) { const [a, b] = at[ch]; wp[a] = b; wp[b] = a; }
  const ARD = { '^': [-1, 0], v: [1, 0], '<': [0, -1], '>': [0, 1] };
  for (let r0 = 0; r0 < R; r0++) for (let j0 = 0; j0 < C; j0++) for (const [d0r, d0c] of Object.values(DIRS)) {
    let r = r0, j = j0, dr = d0r, dc = d0c; const seen = new Set();
    for (let step = 0; step < 4 * R * C + 8; step++) {
      const nr = r + dr, nj = j + dc;
      if (nr < 0 || nj < 0 || nr >= R || nj >= C) break;
      const ch = g[nr][nj];
      if (ch === '#' || ch === '*') break;
      if (wp[[nr, nj]]) { const k = nr + ',' + nj + ',' + dr + ',' + dc; if (seen.has(k)) return false; seen.add(k); [r, j] = wp[[nr, nj]]; continue; }
      r = nr; j = nj;
      if (ARD[ch]) { const k = r + ',' + j; if (seen.has(k)) return false; seen.add(k); [dr, dc] = ARD[ch]; }
    }
  }
  return true;
}
// 見つけた最短手順の中で、矢印で曲がる手・ワープする手が1回以上あるか
export function usesGimmick(st, path) {
  const t = load(st);
  for (const m of path) {
    const p = t.pens.find(q => q.id === m.id); let prev = [p.r, p.j], dirs = new Set(), warp = false;
    const r = slide(t, m.id, m.dir);
    for (const c of r.cells) { const dr = c[0] - prev[0], dc = c[1] - prev[1]; if (Math.abs(dr) + Math.abs(dc) !== 1) warp = true; else dirs.add(dr + ',' + dc); prev = c; }
    if (warp || dirs.size > 1) return true;
  }
  return false;
}

const solveAny = (s, cap) => { const f = fastSolveExt(s, cap); return f === undefined ? solveState(s, cap) : f; };

// 1つ候補を作る。条件に合わなければ null。
export function candidate(rand, { R, C, pens, min, max, sea = false, rock = 0.18, crack = 0, snow = 0, arrows = 0, warps = 0 }) {
  const g = Array.from({ length: R }, () => Array(C).fill('.'));
  const cells = []; for (let r = 0; r < R; r++) for (let j = 0; j < C; j++) cells.push([r, j]);
  for (let i = cells.length - 1; i > 0; i--) { const k = Math.floor(rand() * (i + 1)); [cells[i], cells[k]] = [cells[k], cells[i]]; }
  const colors = ['r', 'b', 'y', 'g'];
  for (let i = 3; i > 0; i--) { const k = Math.floor(rand() * (i + 1)); [colors[i], colors[k]] = [colors[k], colors[i]]; }
  colors.length = pens;
  let n = 0;
  for (const c of colors) { const [r, j] = cells[n++]; g[r][j] = c; const [r2, j2] = cells[n++]; g[r2][j2] = c.toUpperCase(); }
  const rocks = Math.round(R * C * rock);
  for (let k = 0; k < rocks; k++) { const [r, j] = cells[n++]; g[r][j] = '#'; }
  for (let k = 0; k < crack; k++) { const [r, j] = cells[n++]; g[r][j] = 'x'; }
  for (let k = 0; k < snow; k++) { const [r, j] = cells[n++]; g[r][j] = '*'; }
  for (let k = 0; k < arrows; k++) { const [r, j] = cells[n++]; g[r][j] = AR[Math.floor(rand() * 4)]; } // ここから下は arrows/warps>0 のときだけ乱数を使う
  for (let k = 0; k < warps; k++) for (let t = 0; t < 2; t++) { const [r, j] = cells[n++]; g[r][j] = 'opq'[k]; }
  const st = { map: g.map(r => r.join('')), ...(sea ? { edge: 'sea' } : {}) };
  const s = load(st);
  if (min >= 4) for (const p of s.pens) for (const d in DIRS) { const t = clone(s); const res = slide(t, p.id, d); if (res?.home) return null; }
  const path = (arrows || warps) ? solveAny(s, 300000) : solveState(s, 300000); // 矢印・ワープなしは今と同じ計算
  if (!path || path.length < min || path.length > max) return null;
  if ((arrows || warps) && (!usesGimmick(st, path) || !staticLoopFree(st))) return null; // 矢印・ワープは「使う」「ループしない」面だけ
  const per = {}; for (const m of path) per[m.id] = (per[m.id] || 0) + 1;
  return { ...st, opt: path.length, spread: Math.min(...Object.values(per)) };
}
export function generate(seed, opts, tries = 20000, firstHit = false) {
  const rand = rng(seed);
  let best = null;
  for (let i = 0; i < tries; i++) {
    const c = candidate(rand, opts);
    if (!c) continue;
    if (!best || c.opt > best.opt || (c.opt === best.opt && c.spread > best.spread)) best = c;
    if (firstHit) break;
    if (best.opt === opts.max && best.spread >= 2) break;
  }
  return best;
}

