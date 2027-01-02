// [データ係 P50案] リポジトリ js/engine.js（v0.40.0）に「ワープのあな」を足したもの。
// ワープのあな 'o' 'p' 'q'（同じ文字の2つが1組）: 入ると相方の穴から同じ向きに出て滑り続ける。
//   相方の穴にペンギン（子も）が乗っていたら、入口の穴は岩と同じ（手前で止まる）。出口の先がすぐ岩なら出口の穴の上で止まる。
//   穴の上から動くときはワープしない（入ったときだけ効く）。同じ穴に同じ向きで2回入る＝ループ → 動けない手（LOOPS++）。
// Penguin Slide engine: pure logic, no DOM. Works in the browser and in Node (tools/stages.mjs).
//
// Map chars:  '#' rock   '.' ice   r/b/y/g nest (igloo)   R/B/Y/G penguin on ice
// Colors:     r=pink  b=blue  y=yellow  g=orange
// Edge:       stage.edge = 'wall' (default: the outer rim stops penguins)
//             or 'sea' (sliding off the rim = splash; the penguin swims back and the move still counts)
//
// Adding a gimmick: add a char to TILES (how the tile looks to the rules), and if the
// penguin should react when sliding onto it, give it an onEnter(state, pen, r, j) that
// returns 'stop' (stop here), 'block' (can't enter) or nothing (keep sliding).

export const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
export const COLORS = ['r', 'b', 'y', 'g'];

export const TILES = {
  '#': { solid: true },
  '.': {},
  r: { nest: 'r' }, b: { nest: 'b' }, y: { nest: 'y' }, g: { nest: 'g' },
  // 割れる氷: ペンギンが通りすぎる（または離れる）たびに x → z → _（穴）。穴に入ると落ちる（海と同じく1手ムダ）。
  x: { crack: 'z' }, z: { crack: '_' }, _: { hole: true },
  // 雪の結晶（クリスマスイベント）: 乗ると止まる
  '*': { stop: true },
  // 矢印の氷（P43 第9章、データ係 engine-p43）: 乗るとその向きに曲がって滑り続ける。向きは固定。
  //   曲がった先がすぐ岩・ペンギン・外枠なら矢印の上で止まる。1回の滑りで同じ矢印に2回乗る＝ループ → その手は動けない手（null）
  o: { warp: 'o' }, p: { warp: 'p' }, q: { warp: 'q' },
  '^': { arrow: [-1, 0] }, v: { arrow: [1, 0] }, '<': { arrow: [0, -1] }, '>': { arrow: [0, 1] },
};
export let LOOPS = 0; // ループで止めた手の数（CI の data/loopcheck.mjs 用）
export const resetLoops = () => { LOOPS = 0; };
// 魚 'f': 氷の上の魚。通ると取れる（止まらない）。ルールの上ではただの氷なので、load で '.' にして
// 場所だけ s.fish に持つ（最短手数・★・ヒントの計算は魚を無視する）。

const PEN = /[RBYG]/;
// 子ペンギン（第6章の試作）: '1'〜'4' = r b y g の子。自分では動かず、親がすべると同じ向きについていき、
// 親が止まったマスの1つうしろ（親が通ってきたマス）に止まる。ほかのペンギンにとっては壁と同じ。おうちに入る必要はない。
const KID = { 1: 'r', 2: 'b', 3: 'y', 4: 'g' };

export function load(stage) {
  const rows = stage.map;
  const R = rows.length, C = Math.max(...rows.map(r => r.length));
  const t = [], pens = [], fish = [], kids = [];
  let id = 0;
  rows.forEach((row, i) => {
    t.push([]);
    for (let j = 0; j < C; j++) {
      const ch = row[j] ?? '#';
      if (ch === 'f') { t[i].push('.'); fish.push([i, j]); }
      else if (KID[ch]) { t[i].push('.'); kids.push({ c: KID[ch], r: i, j }); }
      else if (PEN.test(ch)) {
        t[i].push('.');
        pens.push({ id: ++id, c: ch.toLowerCase(), r: i, j, home: false });
      } else {
        if (!TILES[ch]) throw new Error(`unknown map char "${ch}" at row ${i + 1}, col ${j + 1}`);
        t[i].push(ch);
      }
    }
  });
  for (const k of kids) { const par = pens.find(p => p.c === k.c && !p.kid); if (!par) throw new Error(`child "${k.c}" has no parent`); pens.push({ id: ++id, c: k.c, r: k.r, j: k.j, home: false, kid: par.id }); }
  // dyn: the board itself can change (gimmick tiles), so the solver must remember it too.
  const dyn = t.flat().some(ch => TILES[ch].onEnter || TILES[ch].crack || TILES[ch].hole);
  return { t, R, C, pens, moves: 0, opt: stage.opt ?? 0, extra: {}, dyn, sea: stage.edge === 'sea', fish, fish0: fish.length };
}

export const clone = s => s.dyn
  ? { ...s, t: s.t.map(r => [...r]), pens: s.pens.map(p => ({ ...p })), extra: JSON.parse(JSON.stringify(s.extra)) }
  : { ...s, pens: s.pens.map(p => ({ ...p })) };

// ワープの相方（盤面は変わらないので最初に1回だけ作る）
function warpPartner(s, r, j) {
  if (!s.wp) { s.wp = {}; const at = {}; s.t.forEach((row, i) => row.forEach((ch, c) => { if (TILES[ch].warp) (at[ch] ||= []).push([i, c]); })); for (const ch in at) { const [a, b] = at[ch]; if (!b) throw new Error(`ワープ ${ch} が1つしかない`); s.wp[a] = b; s.wp[b] = a; } }
  return s.wp[[r, j]];
}
export const penAt = (s, r, j) => s.pens.find(p => p.r === r && p.j === j);

// 落ちる手でも、その手で通ったひびの氷は割れが進む（出発マスは元に戻ってくるので割れない）。何か割れたら true。
function crackAll(s, cells) {
  let any = false;
  for (const [cr, cj] of cells) { const nx = TILES[s.t[cr][cj]].crack; if (nx) { s.t[cr][cj] = nx; any = true; } }
  return any;
}

// 通ったマスの魚を取る。s.fish は作り直す（clone が配列を共有していても安全）。取った魚の場所を返す。
function grab(s, cells) {
  if (!s.fish?.length) return [];
  const got = s.fish.filter(([fr, fj]) => cells.some(([cr, cj]) => cr === fr && cj === fj));
  if (got.length) s.fish = s.fish.filter(f => !got.includes(f));
  return got;
}

// Moves penguin `id` in `dir`. Mutates s. Returns {id, cells, home} or null if it can't move.
// On a 'sea' stage, sliding off the rim returns {id, cells, fall: true}: the penguin stays where it was.
export function slide(s, id, dir) {
  const p = s.pens.find(q => q.id === id);
  if (!p || p.home || p.kid) return null;
  let [dr, dc] = DIRS[dir];
  const cells = [];
  let r = p.r, j = p.j;
  const seenArrow = new Set(), seenWarp = new Set();
  let by = null; // カベになって止めたペンギンの id
  for (;;) {
    const nr = r + dr, nj = j + dc;
    if (nr < 0 || nj < 0 || nr >= s.R || nj >= s.C) {
      if (!s.sea) break;
      s.moves++;
      return { id, cells, fall: true, cracked: crackAll(s, cells), fish: grab(s, cells) };
    }
    const tile = TILES[s.t[nr][nj]];
    if (tile.solid) break;
    { const q = penAt(s, nr, nj); if (q) { by = q.id === id ? null : q.id; break; } }
    if (tile.hole) { s.moves++; const cracked = crackAll(s, cells); return { id, cells: [...cells, [nr, nj]], fall: true, hole: true, cracked, fish: grab(s, cells) }; }
    if (tile.warp) {
      const [wr, wj] = warpPartner(s, nr, nj);
      if (penAt(s, wr, wj)) break; // 出口にペンギンがいる穴には入れない
      const wk = nr + ',' + nj + ',' + dr + ',' + dc; if (seenWarp.has(wk)) { LOOPS++; return null; } // 同じ穴に同じ向きで2回＝ループ
      seenWarp.add(wk);
      cells.push([nr, nj]); r = wr; j = wj; cells.push([r, j]);
      continue;
    }
    const ev = tile.onEnter?.(s, p, nr, nj);
    if (ev === 'block') break;
    r = nr; j = nj; cells.push([r, j]);
    if (tile.nest === p.c || ev === 'stop' || tile.stop) break;
    if (tile.arrow) {
      const k = r + ',' + j; if (seenArrow.has(k)) { LOOPS++; return null; } // 同じ矢印に2回＝ループ
      seenArrow.add(k); [dr, dc] = tile.arrow;
    }
  }
  if (!cells.length) return null;
  const p0r = p.r, p0j = p.j;
  // 通りすぎたマス（出発マスと途中のマス）にひびを入れる
  for (const [cr, cj] of [[p.r, p.j], ...cells.slice(0, -1)]) { const nx = TILES[s.t[cr][cj]].crack; if (nx) s.t[cr][cj] = nx; }
  p.r = r; p.j = j;
  p.home = TILES[s.t[r][j]].nest === p.c;
  // 子ペンギン（P37 第8章ルール、データ係の案）: 子は親の通ったマスを通って、親の1つうしろに止まる。
  //   子が通ったマス（子の出発マス・親の出発マス・親の通ったマス）もひびが進む（親と子で2回通ると2つ進む）。
  //   子の道すじ（止まるマス含む）に穴があれば、子はそこで落ちて元の位置に戻る（出発マスは割れない）。親はそのまま。手数は1。
  //   海の面で親が落ちたときは、上の return で子は動かない。
  let kid = null;
  const k = s.pens.find(q => q.kid === id);
  if (k) {
    const route = [[p0r, p0j], ...cells].slice(0, cells.length); // 親の出発マス〜子の止まるマス（親の1つうしろ）
    const from = [k.r, k.j];
    let fallAt = -1;
    for (let x = 0; x < route.length; x++) if (TILES[s.t[route[x][0]][route[x][1]]].hole) { fallAt = x; break; }
    if (fallAt < 0) {
      for (const [cr, cj] of [from, ...route.slice(0, -1)]) { const nx = TILES[s.t[cr][cj]].crack; if (nx) s.t[cr][cj] = nx; }
      const [tr, tj] = route[route.length - 1];
      k.r = tr; k.j = tj;
      kid = { id: k.id, from, to: [tr, tj] };
    } else {
      for (const [cr, cj] of route.slice(0, fallAt)) { const nx = TILES[s.t[cr][cj]].crack; if (nx) s.t[cr][cj] = nx; }
      kid = { id: k.id, from, to: from, fall: true, at: route[fallAt], path: route.slice(0, fallAt + 1) };
    }
  }
  s.moves++;
  return { id, cells, home: p.home, fish: grab(s, cells), kid, by };
}

export const won = s => s.pens.every(p => p.home || p.kid);
const key = s => s.pens.map(p => p.r + ',' + p.j).join(';') + (s.dyn ? '|' + JSON.stringify(s.extra) + '|' + s.t.map(r => r.join('')).join('') : '');

// solveState が null を返したとき、「ぜんぶ調べて解けない」と「広すぎて途中でやめた」を分ける印。
// 途中でやめただけの盤面を「行き止まり」と言わないため（v1.9.0。それまでは 21・28面などで、まだ解けるのに「行き止まりかも」と出て、ヒントも出なかった）
let capHit = false;
// ヒント用の手順さがし。{ path, best } を返す。
//   path: 手順の列 ／ null = ぜんぶ調べて、もう解けない ／ false = 広すぎて分からない
//   best: path が最短なら true。最短さがしが広すぎて終わらなかったときは、最短でなくてもよいので解ける手順を1つ探す（best = false）
export function plan(s0, cap) {
  capHit = false;
  const p = solveState(s0, cap);
  return p || !capHit ? { path: p, best: true } : { path: anyPath(s0) || false, best: false };
}
// 「まだ解けるか」だけを手早く調べる（1手ごとの行き止まりの知らせ用）。返り値は plan と同じ形。
//   ① 近くだけ最短さがし（ゴールが近い・行ける盤面が少ないときは、ここで決まる）
//   ② おうちに近づく手から先に探す（ゴールが遠い盤面でも、解けるならたいていすぐ見つかる。①で決まらなかった解ける盤面の 99% はここまで）
//   ③ どちらでも決まらなければ plan と同じだけ調べる
// ランダムに歩いた9,000あまりの盤面（全300面）で、全状態を数えた答えと食いちがい0、分からない0（2027-01-02。tests/deadend.mjs に一部を残してある）
export function probe(s0) {
  capHit = false;
  const near = solveState(s0, 3000);
  if (near || !capHit) return { path: near, best: true };
  const p = anyPath(s0, 12000, 8);
  return p ? { path: p, best: false } : plan(s0);
}
// 最短でなくてよいので、解ける手順を1つ早く見つける（おうちに帰った数が多い盤面から先に調べる）。見つからなければ null（解けないとは言えない）
// w: まだ帰っていない1匹を何手ぶんに数えるか。大きいほど早く見つかり、手順は少し長くなる（4 = 最短より5%ほど長い、8 = 10%ほど）
export function anyPath(s0, cap = 60000, w = 4) {
  const start = clone(s0), seen = new Set([key(start)]), q = [[{ s: start, up: null, d: 0 }]];
  const left = s => s.pens.reduce((a, p) => a + (!p.home && !p.kid), 0);
  for (let f = 0; f < q.length; f++) for (let h = 0; q[f] && h < q[f].length; h++) {
    const e = q[f][h];
    for (const p of e.s.pens) if (!p.home && !p.kid) for (const dir in DIRS) {
      const t = clone(e.s), res = slide(t, p.id, dir);
      if (!res || (res.fall && !res.cracked)) continue;
      const k = key(t);
      if (seen.has(k)) continue;
      seen.add(k);
      const c = { s: t, up: e, m: { id: p.id, dir }, d: e.d + 1 };
      if (won(t)) { const out = []; for (let x = c; x.up; x = x.up) out.unshift(x.m); return out; }
      if (seen.size > cap) return null;
      (q[Math.max(f, c.d + w * left(t))] ||= []).push(c); // 手数＋（まだ帰っていない数×w）の小さい順
    }
    e.s = null; // 調べ終わった盤面は手放す
  }
  return null;
}

// Shortest solution from state s0 (not mutated): [{id, dir}, ...] ([] if already won), or null if unsolvable / too big.
// （null の2つを分けたいときは plan / probe を使う）
export function solveState(s0, cap = 400000) {
  const fastOk = !s0.pens.some(p => p.kid) && !s0.t.flat().some(ch => TILES[ch].onEnter || TILES[ch].arrow || TILES[ch].warp) && !Object.keys(s0.extra || {}).length
    && s0.R * s0.C <= 256 && s0.pens.length <= 4 && s0.t.flat().filter(ch => ch in LEVEL).length <= 12;
  if (fastOk) return fastSolve(s0, cap);
  // 矢印・ワープの面（第9・10章、デイリー木金、エンドレス）も速い版で（データ係: 約4倍速い、最短手数一致 100/100）。使えない面は undefined が返り、下のふつうの探索へ
  if (s0.t.flat().some(ch => TILES[ch].arrow || TILES[ch].warp)) { const f = fastSolveExt(s0, cap); if (f !== undefined) return f; }
  const start = clone(s0);
  const seen = new Map([[key(start), null]]); // key -> [parentKey, move]
  let fr = [start];
  const path = k => { const out = []; for (let e = seen.get(k); e; e = seen.get(e[0])) out.unshift(e[1]); return out; };
  while (fr.length) {
    const nx = [];
    for (const s of fr) {
      const ks = key(s);
      if (won(s)) return path(ks);
      for (const p of s.pens) if (!p.home && !p.kid) for (const dir in DIRS) {
        const t = clone(s);
        const res = slide(t, p.id, dir);
        if (!res || (res.fall && !res.cracked)) continue; // falling only wastes a move (unless it cracked some ice)
        const k = key(t);
        if (seen.has(k)) continue;
        seen.set(k, [ks, { id: p.id, dir }]); nx.push(t);
        if (seen.size > cap) { capHit = true; return null; }
      }
    }
    fr = nx;
  }
  return null;
}

// データ係 gen-ext の fastSolveExt: fastSolve に矢印・ワープを足したもの（生成用。エンジニア係へ: engine の fastSolve をこれに置きかえれば、
// 矢印・ワープの面のヒント・最短の計算も速くなる）。子・onEnter のある面、5匹以上、ひび13個以上は null（＝使えない）を返す。
// 動きは engine.slide と同じ: 矢印に乗ると曲がる（同じ矢印に2回＝その手は無し）、ワープは出口にペンギンがいれば岩と同じ、
// 同じ穴に同じ向きで2回＝その手は無し、出発マスが穴でもワープしない。落ちる手は何か割れたときだけ数える。
export function fastSolveExt(s0, cap = 400000, loopCheck = false) { // loopCheck=true: 行ける状態をぜんぶ回ってループ手があれば false、なければ true
  const { R, C, t, sea } = s0, N = s0.pens.length, ids = s0.pens.map(p => p.id);
  if (s0.pens.some(p => p.kid) || N > 4 || R * C > 256 || Object.keys(s0.extra || {}).length) return undefined;
  const flat = t.flat();
  if (flat.some(ch => TILES[ch].onEnter)) return undefined;
  const solid = flat.map(ch => !!TILES[ch].solid), nest = flat.map(ch => TILES[ch].nest), stopAt = flat.map(ch => !!TILES[ch].stop);
  const arrow = flat.map(ch => TILES[ch].arrow || null);
  const wp = new Array(R * C).fill(-1); { const at = {}; flat.forEach((ch, q) => { if (TILES[ch].warp) (at[ch] ||= []).push(q); }); for (const ch in at) { const [a, b] = at[ch]; wp[a] = b; wp[b] = a; } }
  const crackAt = new Map(); flat.forEach((ch, q) => { if (ch in LEVEL) crackAt.set(q, crackAt.size); });
  const K = crackAt.size; if (K > 12) return undefined;
  const col = s0.pens.map(p => p.c);
  const enc = a => { let k = 0; for (let i = 0; i < N; i++) k = k * 256 + a[i]; for (let i = N; i < N + K; i++) k = k * 3 + a[i]; return k; };
  const dirs = Object.entries(DIRS);
  const start = [...s0.pens.map(p => p.r * C + p.j), ...[...crackAt.keys()].map(q => LEVEL[flat[q]])];
  const done = a => { for (let i = 0; i < N; i++) if (nest[a[i]] !== col[i]) return false; return true; };
  const occupied = (a, q) => { for (let i = 0; i < N; i++) if (a[i] === q) return true; return false; };
  const crack = (b, q) => { const k = crackAt.get(q); if (k !== undefined && b[N + k] < 2) b[N + k]++; };
  const seen = new Map([[enc(start), -1]]), mv = new Map();
  let fr = [start];
  while (fr.length) {
    const nx = [];
    for (const a of fr) {
      const ka = enc(a);
      if (!loopCheck && done(a)) { const out = []; for (let k = ka; seen.get(k) !== -1; k = seen.get(k)) out.unshift(mv.get(k)); return out; }
      for (let i = 0; i < N; i++) {
        if (nest[a[i]] === col[i]) continue;
        if (loopCheck && done(a)) continue;
        for (const [dir, [d0r, d0c]] of dirs) {
          let r = Math.floor(a[i] / C), j = a[i] % C, dr = d0r, dc = d0c, fall = false, loop = false;
          const path = []; const seenA = new Set(), seenW = new Set();
          for (;;) {
            const nr = r + dr, nj = j + dc;
            if (nr < 0 || nj < 0 || nr >= R || nj >= C) { fall = sea; break; }
            const q = nr * C + nj;
            if (solid[q] || occupied(a, q)) break;
            const k = crackAt.get(q);
            if (k !== undefined && a[N + k] === 2) { fall = true; break; }
            if (wp[q] >= 0) {
              const w = wp[q]; if (occupied(a, w)) break;
              const wk = q * 9 + (dr + 1) * 3 + (dc + 1); if (seenW.has(wk)) { loop = true; break; } seenW.add(wk);
              path.push(q); r = Math.floor(w / C); j = w % C; path.push(w); continue;
            }
            r = nr; j = nj; path.push(q);
            if (nest[q] === col[i] || stopAt[q]) break;
            if (arrow[q]) { if (seenA.has(q)) { loop = true; break; } seenA.add(q); [dr, dc] = arrow[q]; }
          }
          if (loop) { if (loopCheck) return false; continue; }
          let b;
          if (fall) {
            if (!path.some(q => crackAt.has(q) && a[N + crackAt.get(q)] < 2)) continue;
            b = a.slice(); for (const q of path) crack(b, q);
          } else {
            if (!path.length) continue;
            b = a.slice(); crack(b, a[i]); for (let x = 0; x < path.length - 1; x++) crack(b, path[x]);
            b[i] = r * C + j;
          }
          const kb = enc(b);
          if (seen.has(kb)) continue;
          seen.set(kb, ka); mv.set(kb, { id: ids[i], dir }); nx.push(b);
          if (seen.size > cap) { capHit = true; return null; }
        }
      }
    }
    fr = nx;
  }
  return loopCheck ? true : null;
}
// 速いBFSのループ検査（状態が cap を超えたら null）
// Same search, packed into one number per state, for boards whose only changing tiles are cracking ice (x z _).
// State = pen positions (base 256) + crack level of each crack cell (base 3: 0=x 1=z 2=hole).
const LEVEL = { x: 0, z: 1, _: 2 };
function fastSolve(s0, cap) {
  const { R, C, t, sea } = s0, N = s0.pens.length, ids = s0.pens.map(p => p.id);
  const flat = t.flat();
  const solid = flat.map(ch => !!TILES[ch].solid), nest = flat.map(ch => TILES[ch].nest), stopAt = flat.map(ch => !!TILES[ch].stop);
  const crackAt = new Map(); flat.forEach((ch, q) => { if (ch in LEVEL) crackAt.set(q, crackAt.size); });
  const K = crackAt.size;
  const col = s0.pens.map(p => p.c);
  const enc = a => { let k = 0; for (let i = 0; i < N; i++) k = k * 256 + a[i]; for (let i = N; i < N + K; i++) k = k * 3 + a[i]; return k; };
  const dirs = Object.entries(DIRS);
  const start = [...s0.pens.map(p => p.r * C + p.j), ...[...crackAt.keys()].map(q => LEVEL[flat[q]])];
  const done = a => { for (let i = 0; i < N; i++) if (nest[a[i]] !== col[i]) return false; return true; };
  const occupied = (a, q) => { for (let i = 0; i < N; i++) if (a[i] === q) return true; return false; };
  const crack = (b, q) => { const k = crackAt.get(q); if (k !== undefined && b[N + k] < 2) b[N + k]++; };
  const seen = new Map([[enc(start), -1]]), mv = new Map();
  let fr = [start];
  while (fr.length) {
    const nx = [];
    for (const a of fr) {
      const ka = enc(a);
      if (done(a)) {
        const out = []; for (let k = ka; seen.get(k) !== -1; k = seen.get(k)) out.unshift(mv.get(k));
        return out;
      }
      for (let i = 0; i < N; i++) {
        if (nest[a[i]] === col[i]) continue; // already home
        for (const [dir, [dr, dc]] of dirs) {
          let r = Math.floor(a[i] / C), j = a[i] % C, fall = false;
          const path = [];
          for (;;) {
            const nr = r + dr, nj = j + dc;
            if (nr < 0 || nj < 0 || nr >= R || nj >= C) { fall = sea; break; }
            const q = nr * C + nj;
            if (solid[q] || occupied(a, q)) break;
            const k = crackAt.get(q);
            if (k !== undefined && a[N + k] === 2) { fall = true; break; } // hole
            r = nr; j = nj; path.push(q);
            if (nest[q] === col[i] || stopAt[q]) break;
          }
          let b;
          if (fall) { // 落ちる手: 位置は戻るが、通ったひびの氷は割れる。何も割れないならムダな手なので調べない
            if (!path.some(q => crackAt.has(q) && a[N + crackAt.get(q)] < 2)) continue;
            b = a.slice(); for (const q of path) crack(b, q);
          } else {
            if (!path.length) continue;
            b = a.slice();
            crack(b, a[i]); for (let x = 0; x < path.length - 1; x++) crack(b, path[x]);
            b[i] = r * C + j;
          }
          const kb = enc(b);
          if (seen.has(kb)) continue;
          seen.set(kb, ka); mv.set(kb, { id: ids[i], dir }); nx.push(b);
          if (seen.size > cap) { capHit = true; return null; }
        }
      }
    }
    fr = nx;
  }
  return null;
}

// わかれ道さがし: 開始の盤面 s0 から moves（[id, dir] の列）で遠回りしてクリアしたとき、最短の道の上にいられた手数を返す
// （0 = はじめの1手がわかれ道、k = k+1手目がわかれ道）。「手数＋残りの最短」は減らないので、二分探索で少ない回数だけ解く。
export function forkAt(s0, moves, opt) {
  const at = [clone(s0)];
  for (const [id, dir] of moves) { const t = clone(at[at.length - 1]); slide(t, id, dir); at.push(t); }
  let lo = 0, hi = moves.length;
  if (hi <= opt) return null;
  while (hi - lo > 1) {
    capHit = false;
    const mid = (lo + hi) >> 1, rest = solveState(at[mid]);
    if (!rest && capHit) return null; // 広すぎて調べきれない: まちがったわかれ道を教えない
    if (rest && mid + rest.length <= opt) lo = mid; else hi = mid;
  }
  return lo;
}

// Shortest number of moves to clear, or -1 if unsolvable / too big.
export function solve(stage, cap = 400000) {
  const p = solveState(load(stage), cap);
  return p ? p.length : -1;
}

// ★3 = shortest, ★2 = within shortest+3, ★1 = otherwise.
export const stars = (moves, opt) => moves <= opt ? 3 : moves <= opt + 3 ? 2 : 1;

// Basic checks used by tools/stages.mjs and the dev loader.
export function check(stage) {
  const errs = [];
  let s;
  try { s = load(stage); } catch (e) { return [e.message]; }
  if (stage.map.some(r => r.length !== s.C)) errs.push('rows have different lengths');
  for (const c of COLORS) {
    const pens = s.pens.filter(p => p.c === c).length;
    const nests = s.t.flat().filter(t => TILES[t].nest === c).length;
    if (pens && !nests) errs.push(`no nest for ${c.toUpperCase()}`);
  }
  if (!s.pens.length) errs.push('no penguins');
  return errs;
}
