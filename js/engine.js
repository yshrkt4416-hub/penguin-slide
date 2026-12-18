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
  // Example for later (not used by any stage yet):
  // 'x': { onEnter: (s, p, r, j) => ... }   // cracked ice, fish, etc.
};

const PEN = /[RBYG]/;

export function load(stage) {
  const rows = stage.map;
  const R = rows.length, C = Math.max(...rows.map(r => r.length));
  const t = [], pens = [];
  let id = 0;
  rows.forEach((row, i) => {
    t.push([]);
    for (let j = 0; j < C; j++) {
      const ch = row[j] ?? '#';
      if (PEN.test(ch)) {
        t[i].push('.');
        pens.push({ id: ++id, c: ch.toLowerCase(), r: i, j, home: false });
      } else {
        if (!TILES[ch]) throw new Error(`unknown map char "${ch}" at row ${i + 1}, col ${j + 1}`);
        t[i].push(ch);
      }
    }
  });
  // dyn: the board itself can change (gimmick tiles), so the solver must remember it too.
  const dyn = t.flat().some(ch => TILES[ch].onEnter);
  return { t, R, C, pens, moves: 0, opt: stage.opt ?? 0, extra: {}, dyn, sea: stage.edge === 'sea' };
}

export const clone = s => s.dyn
  ? { ...s, t: s.t.map(r => [...r]), pens: s.pens.map(p => ({ ...p })), extra: JSON.parse(JSON.stringify(s.extra)) }
  : { ...s, pens: s.pens.map(p => ({ ...p })) };

export const penAt = (s, r, j) => s.pens.find(p => p.r === r && p.j === j);

// Moves penguin `id` in `dir`. Mutates s. Returns {id, cells, home} or null if it can't move.
// On a 'sea' stage, sliding off the rim returns {id, cells, fall: true}: the penguin stays where it was.
export function slide(s, id, dir) {
  const p = s.pens.find(q => q.id === id);
  if (!p || p.home) return null;
  const [dr, dc] = DIRS[dir];
  const cells = [];
  let r = p.r, j = p.j;
  for (;;) {
    const nr = r + dr, nj = j + dc;
    if (nr < 0 || nj < 0 || nr >= s.R || nj >= s.C) {
      if (!s.sea) break;
      s.moves++;
      return { id, cells, fall: true };
    }
    const tile = TILES[s.t[nr][nj]];
    if (tile.solid || penAt(s, nr, nj)) break;
    const ev = tile.onEnter?.(s, p, nr, nj);
    if (ev === 'block') break;
    r = nr; j = nj; cells.push([r, j]);
    if (tile.nest === p.c || ev === 'stop') break;
  }
  if (!cells.length) return null;
  p.r = r; p.j = j;
  p.home = TILES[s.t[r][j]].nest === p.c;
  s.moves++;
  return { id, cells, home: p.home };
}

export const won = s => s.pens.every(p => p.home);
const key = s => s.pens.map(p => p.r + ',' + p.j).join(';') + (s.dyn ? '|' + JSON.stringify(s.extra) + '|' + s.t.map(r => r.join('')).join('') : '');

// Shortest number of moves to clear, or -1 if unsolvable / too big.
export function solve(stage, cap = 400000) {
  const s0 = load(stage);
  const seen = new Set([key(s0)]);
  let fr = [s0], d = 0;
  while (fr.length) {
    const nx = [];
    for (const s of fr) {
      if (won(s)) return d;
      for (const p of s.pens) if (!p.home) for (const dir in DIRS) {
        const t = clone(s);
        const res = slide(t, p.id, dir);
        if (!res || res.fall) continue; // falling only wastes a move
        const k = key(t);
        if (seen.has(k)) continue;
        seen.add(k); nx.push(t);
        if (seen.size > cap) return -1;
      }
    }
    fr = nx; d++;
  }
  return -1;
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
