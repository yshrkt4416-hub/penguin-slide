// ステージの検査と最短手数(opt)の自動計算。
//   node tools/stages.mjs          … 全ステージを検査し、opt を計算して stages.json に書き戻す
//   node tools/stages.mjs --check  … 書き戻さずに検査だけ（optがずれていたらエラー終了）
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check, solve } from '../js/engine.js';

const file = fileURLToPath(new URL('../stages/stages.json', import.meta.url));
const data = JSON.parse(readFileSync(file, 'utf8'));
const onlyCheck = process.argv.includes('--check');
let bad = 0, changed = 0;
const ids = new Set();

data.stages.forEach((st, i) => {
  const label = `#${i + 1} ${st.id ?? '(no id)'} ${st.name ?? ''}`;
  const errs = check(st);
  if (!st.id) errs.push('id がない');
  else if (ids.has(st.id)) errs.push(`id "${st.id}" が重複`);
  ids.add(st.id);
  const t0 = Date.now();
  const opt = errs.length ? -1 : solve(st);
  if (!errs.length && opt < 0) errs.push('解けない（または盤面が大きすぎて探索しきれない）');
  if (errs.length) { bad++; console.log(`NG  ${label}: ${errs.join(' / ')}`); return; }
  const note = st.opt === opt ? '' : st.opt == null ? ' (新規)' : ` (${st.opt} → ${opt})`;
  if (st.opt !== opt) { changed++; if (!onlyCheck) st.opt = opt; }
  console.log(`OK  ${label}: 最短 ${opt}手${note}  [${Date.now() - t0}ms]`);
});

if (!onlyCheck && changed) {
  writeFileSync(file, JSON.stringify(data, null, 2).replace(/\[\n\s+("[^"]*",?\n\s+)+?"[^"]*"\n\s+\]/g, m => '[' + m.slice(1, -1).split('\n').map(s => s.trim()).filter(Boolean).join(' ') + ']') + '\n');
  console.log(`stages.json の opt を ${changed} 件更新しました`);
}
process.exit(bad || (onlyCheck && changed) ? 1 : 0);
