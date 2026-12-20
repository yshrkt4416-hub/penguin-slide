// CI 1: 全面のBFS解きなおし。
// engine.js の高速ソルバー(fastSolve)に頼らず、slide() だけを使う素直なBFS（盤面・extra込みのキー）で
// 全ステージを解き直し、opt と一致するか、手順を再生すると本当にクリアできるかを確かめる。
// 対象は stages/ の .json ぜんぶ（本編 stages.json と、xmas・newyear・setsubun・valentine などのイベント面）。
//   node tests/bfs.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as E from '../js/engine.js';

const dir = fileURLToPath(new URL('../stages/', import.meta.url));
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort((a, b) => (a !== 'stages.json') - (b !== 'stages.json') || a.localeCompare(b));
const CAP = 2_000_000;
const key = s => s.pens.map(p => p.r + ',' + p.j + (p.home ? 'H' : '')).join(';') + '|' + JSON.stringify(s.extra) + '|' + s.t.map(r => r.join('')).join('');

function bfs(stage) {
  const s0 = E.load(stage);
  const seen = new Map([[key(s0), null]]);
  let fr = [s0];
  while (fr.length) {
    const nx = [];
    for (const s of fr) {
      const ks = key(s);
      if (E.won(s)) { const out = []; for (let e = seen.get(ks); e; e = seen.get(e[0])) out.unshift(e[1]); return { path: out, states: seen.size }; }
      for (const p of s.pens) if (!p.home && !p.kid) for (const dir in E.DIRS) {
        const t = E.clone(s); const r = E.slide(t, p.id, dir);
        if (!r || (r.fall && !r.cracked)) continue; // 何も変わらない落ちる手は1手ムダなだけ
        const k = key(t); if (seen.has(k)) continue;
        seen.set(k, [ks, [p.id, dir]]); nx.push(t);
        if (seen.size > CAP) return { path: null, states: seen.size, cap: true };
      }
    }
    fr = nx;
  }
  return { path: null, states: seen.size };
}

let bad = 0, total = 0;
for (const f of files) {
const j = JSON.parse(readFileSync(dir + f, 'utf8')), stages = j.stages || j.practice; // practice.json（P78 れんしゅうの盤）も同じように解きなおす
if (!Array.isArray(stages) || !stages.length) { console.log(`NG  ${f}: stages がない`); bad++; continue; }
if (f !== 'stages.json') console.log(`\n--- ${f}（${j.practice ? 'れんしゅうの盤' : 'イベント面'} ${stages.length}面）`);
const ids = new Set();
stages.forEach((st, i) => {
  total++;
  const errs = [...E.check(st)];
  if (!st.id) errs.push('id がない'); else if (ids.has(st.id)) errs.push(`id ${st.id} が重複`); ids.add(st.id);
  if (typeof st.opt !== 'number') errs.push('opt がない（node tools/stages.mjs を実行）');
  const t0 = Date.now();
  const { path, states, cap } = errs.length ? {} : bfs(st);
  if (!errs.length) {
    if (!path) errs.push(cap ? `探索が ${CAP} 状態を超えた` : '解けない');
    else {
      if (path.length !== st.opt) errs.push(`最短 ${path.length}手 ≠ opt ${st.opt}`);
      const fast = E.solve(st); if (fast !== path.length) errs.push(`engine.solve ${fast} ≠ BFS ${path.length}`);
      const s = E.load(st); for (const [id, d] of path) E.slide(s, id, d);
      if (!E.won(s)) errs.push('手順を再生してもクリアにならない');
    }
  }
  if (errs.length) bad++;
  console.log(`${errs.length ? 'NG' : 'OK'}  ${f === 'stages.json' ? '' : f.replace('.json', ' ')}#${i + 1} ${st.id} opt ${st.opt} bfs ${path ? path.length : '-'} states ${states ?? '-'} [${Date.now() - t0}ms]${errs.length ? '  ' + errs.join(' / ') : ''}`);
});
}
console.log(bad ? `\n${bad} 面に問題があります` : `\n全 ${total} 面 OK（${files.join('・')}）`);
process.exit(bad ? 1 : 0);
