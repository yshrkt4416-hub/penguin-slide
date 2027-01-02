// CI: wrangler.jsonc の設定が、名前のちがう Worker に入りそうなときに止まるか（tools/check-worker.mjs）。
//   node tests/worker.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const c = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const sets = [[c.name, c], ...Object.entries(c.env).map(([k, v]) => [`${c.name}-${k}`, v])];
let bad = 0;
for (const [own, conf] of sets) for (const worker of [...sets.map(s => s[0]), '']) {
  const env = { ...process.env, WRANGLER_CI_OVERRIDE_NAME: worker };
  const pass = spawnSync(conf.build.command, { shell: true, env, cwd: new URL('..', import.meta.url) }).status === 0;
  const ok = pass === (!worker || worker === own);
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${own} の設定 → ${worker || '手元'}: ${pass ? '出す' : '止める'}`);
}
const hosts = sets.flatMap(([, s]) => s.routes.map(r => r.pattern));
if (new Set(hosts).size !== sets.length) { bad++; console.log('FAIL ドメインが重なっている'); }
process.exit(bad ? 1 : 0);
