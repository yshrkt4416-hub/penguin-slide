// CI: 版の上げ忘れ検査（sw.js があるとき）。
// sw.js は版ごと（penguin-slide-<V>）にファイルをしまい、しまってあるものを先に使う。だから sw.js の FILES にある
// ファイル（index.html・js・css・stages など）を直したのに VERSION を上げないと、一度開いた人には直した中身が届かない。
// PR で FILES のどれかが比べる先（ふつうは main）から変わっていたら、js/app.js の VERSION も変わっているかを見る。
//   node tests/version.mjs [比べる先=origin/main]   （CI では GITHUB_BASE_REF を使う。PR 以外では何もしない）
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)); // lib.mjs は playwright を読むので使わない（このジョブは npm install しない）

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const base = process.argv[2] || (process.env.GITHUB_BASE_REF ? 'origin/' + process.env.GITHUB_BASE_REF : process.env.GITHUB_EVENT_NAME ? '' : 'origin/main');
if (!base) { console.log('PR ではないので版の検査はしない'); process.exit(0); }
if (!existsSync(join(ROOT, 'sw.js'))) { console.log('sw.js がないので版の検査はしない'); process.exit(0); }
let baseApp;
try { git('show', `${base}:sw.js`); baseApp = git('show', `${base}:js/app.js`); }
catch { console.log(`${base} にはまだ sw.js がない（しまってある人がいない）ので検査しない`); process.exit(0); }

const ver = s => s.match(/const VERSION = '([^']+)'/)?.[1];
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const FILES = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1] === './' ? 'index.html' : m[1]);
const changed = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
const hit = changed.filter(f => FILES.includes(f));
const v0 = ver(baseApp), v1 = ver(readFileSync(join(ROOT, 'js/app.js'), 'utf8'));
console.log(`比べる先 ${base}: VERSION ${v0} → この PR ${v1} / しまうファイルの変更 ${hit.length} 件${hit.length ? ' (' + hit.join(', ') + ')' : ''}`);
if (hit.length && v0 === v1) {
  console.log(`NG  sw.js にしまうファイルを変えたのに VERSION が ${v1} のまま。js/app.js の VERSION と sw.js の V を上げてください（上げないと一度開いた人に届かない）`);
  process.exit(1);
}
const wv = readFileSync(join(ROOT, 'js/solver-worker.js'), 'utf8').match(/const V = '([^']+)'/)?.[1], sv = sw.match(/const V = '([^']+)'/)?.[1];
if (wv !== v1 || sv !== v1) { console.log(`NG  版の番号がそろっていない: app.js ${v1} / sw.js ${sv} / solver-worker.js ${wv}`); process.exit(1); }
console.log('OK');
