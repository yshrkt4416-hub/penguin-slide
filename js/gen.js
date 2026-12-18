// ステージの自動生成（ブラウザのデイリーと tools/ の両方で使う）。ランダムに盤面を作り、BFS（engine.solveState）で最短手数を出してふるいにかける。
//   node tools/gen.mjs <seed> <R> <C> <ペンギン数> <最短の下限> <最短の上限> [sea] [岩の割合=0.18]
// 条件に合う盤面を1つ見つけたら JSON で出力する。stages.json へ入れたあと `npm run stages` で再確認する。
import { load, solveState, slide, clone, DIRS } from './engine.js';

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 1つ候補を作る。条件に合わなければ null。
export function candidate(rand, { R, C, pens, min, max, sea = false, rock = 0.18, crack = 0, snow = 0 }) {
  const g = Array.from({ length: R }, () => Array(C).fill('.'));
  const cells = []; for (let r = 0; r < R; r++) for (let j = 0; j < C; j++) cells.push([r, j]);
  for (let i = cells.length - 1; i > 0; i--) { const k = Math.floor(rand() * (i + 1)); [cells[i], cells[k]] = [cells[k], cells[i]]; }
  const colors = ['r', 'b', 'y', 'g'];
  for (let i = 3; i > 0; i--) { const k = Math.floor(rand() * (i + 1)); [colors[i], colors[k]] = [colors[k], colors[i]]; } // sort(乱数) はブラウザで結果が変わるので使わない
  colors.length = pens;
  let n = 0;
  for (const c of colors) { const [r, j] = cells[n++]; g[r][j] = c; const [r2, j2] = cells[n++]; g[r2][j2] = c.toUpperCase(); }
  const rocks = Math.round(R * C * rock);
  for (let k = 0; k < rocks; k++) { const [r, j] = cells[n++]; g[r][j] = '#'; }
  for (let k = 0; k < crack; k++) { const [r, j] = cells[n++]; g[r][j] = 'x'; } // 割れる氷
  for (let k = 0; k < snow; k++) { const [r, j] = cells[n++]; g[r][j] = '*'; } // 雪の結晶（止まる）
  const st = { map: g.map(r => r.join('')), ...(sea ? { edge: 'sea' } : {}) };
  const s = load(st);
  // はじめから1手でおうちに入れるペンギンがいると簡単すぎるので、やさしい面以外は外す
  if (min >= 4) for (const p of s.pens) for (const d in DIRS) { const t = clone(s); const res = slide(t, p.id, d); if (res?.home) return null; }
  const path = solveState(s, 300000);
  if (!path || path.length < min || path.length > max) return null;
  // ペンギン全員が最低1回は動く（＝全員がおうちへ向かう）は必ず満たすが、どのペンギンも2手以上かかる面を優先したいので記録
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

