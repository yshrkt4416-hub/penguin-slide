// 矢印の氷のループ検査（P43、CI用）— データ・レベルデザイン係
//   node data/loopcheck.mjs --repo <リポジトリ> [stagesのJSON...]   省略時は stages/*.json 全部
// 矢印（^ v < >）がある面ごとに、開始から行けるすべての状態・すべての手を試し、ループする手（1回の滑りで同じ矢印に2回乗る）が0かを見る。
// 1つでもあれば終了コード1。engine.js は LOOPS（ループで止めた手の数）と resetLoops() を export しておくこと（data/engine-p43.js と同じ）。
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { graph } from './metrics.mjs';

const argv = process.argv.slice(2);
const ri = argv.indexOf('--repo'); const repo = resolve(ri >= 0 ? argv.splice(ri, 2)[1] : '.');
const ei = argv.indexOf('--engine'); const enginePath = ei >= 0 ? resolve(argv.splice(ei, 2)[1]) : resolve(repo, 'js/engine.js');
const E = await import(pathToFileURL(enginePath).href);
const files = argv.length ? argv.map(f => resolve(f)) : readdirSync(resolve(repo, 'stages')).filter(f => f.endsWith('.json')).map(f => resolve(repo, 'stages', f));
const ARROW = /[\^v<>opq]/; // 矢印の氷とワープのあな（P50）
let bad = 0, checked = 0;
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const st of (Array.isArray(d) ? d : d.stages || [])) {
    if (!st.map?.some(r => ARROW.test(r))) continue;
    if (typeof E.resetLoops !== 'function') { console.log(`NG  engine.js に LOOPS / resetLoops がない（${st.id}）`); bad++; continue; }
    E.resetLoops();
    const g = graph(st, 3000000, E);
    checked++;
    const ng = E.LOOPS > 0 || g.capped;
    if (ng) bad++;
    console.log(`${ng ? 'NG' : 'OK'}  ${st.id} ${st.name ?? ''}: 状態 ${g.n}${g.capped ? '+（打ち切り）' : ''}、ループする手 ${E.LOOPS}`);
  }
}
console.log(`矢印のある面 ${checked} 面を検査、NG ${bad}`);
process.exit(bad ? 1 : 0);
