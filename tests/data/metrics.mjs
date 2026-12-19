// Penguin Slide 難しさの指標（共通計測スクリプト）— データ・レベルデザイン係
// 定義は data/README.md。企画・テスト・エンジニア・データ係はこれ1本で数字を出す。
//
//   node data/metrics.mjs --repo <リポジトリのパス> [対象...] [--json 出力先] [--cap 400000]
//   --engine <engine.js> でルール案（例 data/engine-p37.js）に差し替え
//   対象: 省略=stages.json 全面 / 面番号(1〜) / id(s38) / 範囲(31-40) / --file <stages形式のJSON> / --map "R..r|.#..|..." [--sea]
//   例: node data/metrics.mjs --repo ~/penguin-slide 31-40 s61
//       node data/metrics.mjs --repo ~/penguin-slide --file data/boards/ch8.json
//
// ルールはリポジトリの js/engine.js をそのまま使う（ルールが変わっても数え方は変わらない）。
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); if (i < 0) return def; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = name => { const i = argv.indexOf(name); if (i < 0) return false; argv.splice(i, 1); return true; };
const repo = resolve(opt('--repo', process.env.PENGUIN_REPO || '.'));
const jsonOut = opt('--json', null);
const file = opt('--file', null);
const mapArg = opt('--map', null);
const CAP = +opt('--cap', 400000);
const sea = flag('--sea');
const quiet = flag('--quiet');

const engineArg = opt('--engine', null); // 例: --engine data/engine-p37.js（ルール案を試すとき）
const E = await import(pathToFileURL(engineArg ? resolve(engineArg) : resolve(repo, 'js/engine.js')).href);

// ---- 状態グラフ -------------------------------------------------------------
// 状態 = 全ペンギン（子ペンギン含む）の位置 + おうち済み + （盤面が変わる面なら）盤面そのもの。魚はルール外なので含めない。
// 手 = 状態が変わるスワイプ。落ちる手（海・穴）は「何かが割れた」ときだけ数える（割れないなら元の状態に戻るだけ）。
const keyOf = s => s.pens.map(p => p.r + ',' + p.j + (p.home ? 'h' : '')).join(';') + (s.dyn ? '|' + s.t.map(r => r.join('')).join('') : '');

export function graph(stage, cap = CAP, Eng = E) {
  const E = Eng;
  const s0 = E.load(stage);
  const ids = new Map(), out = [], won = [], st = [], stay = [];
  const add = s => { const k = keyOf(s); let i = ids.get(k); if (i === undefined) { i = st.length; ids.set(k, i); st.push(s); out.push(null); stay.push(0); won.push(E.won(s)); } return i; };
  add(s0);
  let capped = false;
  for (let h = 0; h < st.length; h++) {
    const s = st[h], e = [];
    if (!won[h]) for (const p of s.pens) if (!p.home && !p.kid) for (const dir in E.DIRS) {
      const t = E.clone(s); const res = E.slide(t, p.id, dir);
      if (!res) continue;
      if (res.fall && !res.cracked) { stay[h]++; continue; } // その場に戻るだけの落ちる手（遠回り罰では1手と数える）
      if (st.length >= cap && !ids.has(keyOf(t))) { capped = true; continue; }
      e.push(add(t));
    }
    out[h] = e; st[h] = null; // 状態の中身は捨ててメモリを節約
  }
  // おうちまでの最短手数（逆向きBFS）
  const n = out.length, inc = Array.from({ length: n }, () => []);
  out.forEach((e, a) => e.forEach(b => inc[b].push(a)));
  const dist = new Int32Array(n).fill(-1); let q = [];
  won.forEach((w, i) => { if (w) { dist[i] = 0; q.push(i); } });
  while (q.length) { const nq = []; for (const b of q) for (const a of inc[b]) if (dist[a] < 0) { dist[a] = dist[b] + 1; nq.push(a); } q = nq; }
  return { n, out, stay, dist, capped };
}

// 速い版: 子ペンギンなし・ひび12マス以下・4匹以下の面は、状態を1つの数（位置 base256 + ひび base3）にして数える。
// ルールは engine.js の fastSolve と同じ。graph() と同じ結果になることを確認済み（data/README.md）。
const LV = { x: 0, z: 1, _: 2 };
function fastOk(s0, E) {
  return !s0.pens.some(p => p.kid) && !s0.t.flat().some(ch => E.TILES[ch].onEnter || E.TILES[ch].arrow || E.TILES[ch].warp) && s0.R * s0.C <= 256 && s0.pens.length <= 4
    && s0.t.flat().filter(ch => ch in LV).length <= 12;
}
export function graphFast(stage, cap = CAP, Eng = E) {
  const E = Eng, s0 = E.load(stage);
  const { R, C, t, sea } = s0, N = s0.pens.length, flat = t.flat();
  const solid = flat.map(ch => !!E.TILES[ch].solid), nest = flat.map(ch => E.TILES[ch].nest), stopAt = flat.map(ch => !!E.TILES[ch].stop);
  const crackAt = new Map(); flat.forEach((ch, q) => { if (ch in LV) crackAt.set(q, crackAt.size); });
  const K = crackAt.size, col = s0.pens.map(p => p.c);
  const enc = a => { let k = 0; for (let i = 0; i < N; i++) k = k * 256 + a[i]; for (let i = N; i < N + K; i++) k = k * 3 + a[i]; return k; };
  const dec = k => { const a = new Array(N + K); for (let i = N + K - 1; i >= N; i--) { a[i] = k % 3; k = Math.floor(k / 3); } for (let i = N - 1; i >= 0; i--) { a[i] = k % 256; k = Math.floor(k / 256); } return a; };
  const DV = Object.values(E.DIRS);
  const ids = new Map(); let keys = new Float64Array(1 << 16), n = 0;
  let eo = new Int32Array(1 << 18), ne = 0; const start = [], stayA = [], wonA = [];
  let off = new Int32Array(1 << 16);
  const add = k => { let i = ids.get(k); if (i === undefined) { i = n++; ids.set(k, i); if (n > keys.length) { const nk = new Float64Array(keys.length * 2); nk.set(keys); keys = nk; } keys[i] = k; } return i; };
  const s0a = [...s0.pens.map(p => p.r * C + p.j), ...[...crackAt.keys()].map(q => LV[flat[q]])];
  add(enc(s0a));
  let capped = false;
  for (let h = 0; h < n; h++) {
    const a = dec(keys[h]);
    if (off.length < n + 2) { const no = new Int32Array(off.length * 2); no.set(off); off = no; }
    off[h] = ne; let stay = 0;
    let done = true; for (let i = 0; i < N; i++) if (nest[a[i]] !== col[i]) { done = false; break; }
    wonA[h] = done;
    if (!done) for (let i = 0; i < N; i++) {
      if (nest[a[i]] === col[i]) continue;
      for (const [dr, dc] of DV) {
        let r = Math.floor(a[i] / C), j = a[i] % C, fall = false; const path = [];
        for (;;) {
          const nr = r + dr, nj = j + dc;
          if (nr < 0 || nj < 0 || nr >= R || nj >= C) { fall = sea; break; }
          const q = nr * C + nj;
          if (solid[q]) break;
          let occ = false; for (let x = 0; x < N; x++) if (a[x] === q) { occ = true; break; } if (occ) break;
          const kk = crackAt.get(q);
          if (kk !== undefined && a[N + kk] === 2) { fall = true; break; }
          r = nr; j = nj; path.push(q);
          if (nest[q] === col[i] || stopAt[q]) break;
        }
        let b;
        if (fall) {
          if (!path.some(q => crackAt.has(q) && a[N + crackAt.get(q)] < 2)) { stay++; continue; }
          b = a.slice(); for (const q of path) { const kk = crackAt.get(q); if (kk !== undefined && b[N + kk] < 2) b[N + kk]++; }
        } else {
          if (!path.length) continue;
          b = a.slice();
          for (const q of [a[i], ...path.slice(0, -1)]) { const kk = crackAt.get(q); if (kk !== undefined && b[N + kk] < 2) b[N + kk]++; }
          b[i] = r * C + j;
        }
        const kb = enc(b);
        if (!ids.has(kb) && n >= cap) { capped = true; continue; }
        if (ne >= eo.length) { const x = new Int32Array(eo.length * 2); x.set(eo); eo = x; }
        eo[ne++] = add(kb);
      }
    }
    stayA[h] = stay;
  }
  off[n] = ne;
  const out = Array.from({ length: n }, (_, i) => Array.from(eo.subarray(off[i], off[i + 1])));
  ids.clear();
  // 逆向きBFS（CSRのまま）
  const indeg = new Int32Array(n + 1); for (let e = 0; e < ne; e++) indeg[eo[e] + 1]++;
  for (let i = 0; i < n; i++) indeg[i + 1] += indeg[i];
  const src = new Int32Array(ne), fill = indeg.slice(0, n);
  for (let a = 0; a < n; a++) for (let e = off[a]; e < off[a + 1]; e++) src[fill[eo[e]]++] = a;
  const dist = new Int32Array(n).fill(-1); let q = [];
  for (let i = 0; i < n; i++) if (wonA[i]) { dist[i] = 0; q.push(i); }
  while (q.length) { const nq = []; for (const b of q) for (let e = indeg[b]; e < indeg[b + 1]; e++) { const a = src[e]; if (dist[a] < 0) { dist[a] = dist[b] + 1; nq.push(a); } } q = nq; }
  return { n, out, stay: stayA, dist, capped };
}

export function measure(stage, cap = CAP, Eng = E) {
  const E = Eng;
  const t0 = Date.now();
  const s00 = E.load(stage);
  const { n, out, stay, dist, capped } = (fastOk(s00, E) && !process.env.NO_FAST ? graphFast : graph)(stage, cap, E);
  const opt = dist[0];
  const dead = dist.reduce((c, d) => c + (d < 0), 0);
  const first = [...new Set(out[0])];
  const firstDead = first.filter(b => dist[b] < 0).length;
  const firstBest = first.filter(b => dist[b] === opt - 1).length;
  // 遠回りの罰: でたらめに2手（その盤面でできるスワイプから等確率。その場に戻るだけの落ちる手も1手）動いたあと、
  // 最短で解き直した合計 − 最短手数。2手のうちに詰んだ分は別に「2手後詰%」に出し、平均には入れない。
  const choices = a => [...out[a], ...Array(stay[a]).fill(a)];
  let pen = 0, wAlive = 0, wDead = 0;
  const c0 = choices(0);
  for (const a of c0) {
    const ca = dist[a] === 0 ? [] : choices(a); // 1手目でクリアしたらそこで終わり
    for (const b of (ca.length ? ca : [a])) {
      const w = 1 / c0.length / Math.max(1, ca.length);
      const moves = ca.length ? 2 : 1;
      if (dist[b] < 0) wDead += w; else { pen += w * (moves + dist[b] - opt); wAlive += w; }
    }
  }
  // 最短解の本数（多いほどやさしい）
  const ways = new Float64Array(n); ways[0] = 1;
  let layer = [0];
  for (let k = 0; k < opt; k++) {
    const nx = new Set();
    for (const a of layer) for (const b of out[a]) if (dist[b] === opt - k - 1) { ways[b] += ways[a]; nx.add(b); }
    layer = [...nx];
  }
  const solutions = layer.reduce((c, b) => c + ways[b], 0);
  const s0 = E.load(stage);
  return {
    opt, states: n, capped,
    dead: +(100 * dead / n).toFixed(1),
    firstMoves: first.length, firstDead, firstBest,
    detour2: wAlive ? +(pen / wAlive).toFixed(2) : null,
    dead2: +(100 * wDead).toFixed(1),
    solutions,
    pens: s0.pens.filter(p => !p.kid).length, kids: s0.pens.filter(p => p.kid).length,
    fish: s0.fish0, sea: s0.sea, crack: s0.t.flat().filter(c => 'xz_'.includes(c)).length,
    ms: Date.now() - t0,
  };
}

// 目安の判定（data/README.md の「合格の目安」）。null = 判定なし
export function verdict(m, { chapterStart = false } = {}) {
  const ng = [];
  if (m.opt < 0) return ['解けない'];
  if (m.capped) ng.push('探索打ち切り');
  if (m.dead > 60) ng.push(`行き止まり${m.dead}%>60`);
  if (m.firstDead > 0 && m.firstDead === m.firstMoves - m.firstBest && m.firstBest === 1) ng.push('正解以外の初手がすべて詰み');
  if (chapterStart && m.detour2 > 3) ng.push(`遠回り+${m.detour2}>3`);
  if (m.detour2 > 5) ng.push(`遠回り+${m.detour2}>5`);
  return ng;
}

// ---- CLI --------------------------------------------------------------------
if (import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  let list;
  if (mapArg) list = [{ id: 'map', name: '(--map)', map: mapArg.split('|'), ...(sea ? { edge: 'sea' } : {}) }];
  else {
    const all = JSON.parse(readFileSync(file ? resolve(file) : resolve(repo, 'stages/stages.json'), 'utf8'));
    const stages = (Array.isArray(all) ? all : all.stages).map((s, i) => ({ ...s, no: i + 1 }));
    if (!argv.length) list = stages;
    else list = argv.flatMap(a => {
      if (/^\d+-\d+$/.test(a)) { const [x, y] = a.split('-').map(Number); return stages.slice(x - 1, y); }
      if (/^\d+$/.test(a)) return [stages[+a - 1]];
      return stages.filter(s => s.id === a);
    }).filter(Boolean);
  }
  const rows = [];
  if (!quiet) console.log('面  id    最短 状態数  行止% 初手(詰/最善/全) 遠回り2 2手後詰% 最短解数  ms');
  for (const st of list) {
    const m = measure(st);
    const chapterStart = st.no ? (st.no - 1) % 10 === 0 : false;
    const row = { no: st.no ?? null, id: st.id, name: st.name ?? '', ...m, ng: verdict(m, { chapterStart }) };
    rows.push(row);
    if (!quiet) console.log(`${String(row.no ?? '-').padStart(3)} ${String(st.id).padEnd(5)} ${String(m.opt).padStart(4)} ${String(m.states).padStart(7)}${m.capped ? '+' : ' '} ${String(m.dead).padStart(5)} ${String(m.firstDead).padStart(5)}/${m.firstBest}/${m.firstMoves}`.padEnd(48)
      + ` ${String(m.detour2).padStart(6)} ${String(m.dead2).padStart(7)} ${String(m.solutions).padStart(8)} ${String(m.ms).padStart(5)}  ${row.ng.join(' / ')}`);
  }
  if (jsonOut) { writeFileSync(jsonOut, JSON.stringify({ measuredAt: new Date().toISOString(), repo, rows }, null, 1)); console.log('→', jsonOut); }
}
