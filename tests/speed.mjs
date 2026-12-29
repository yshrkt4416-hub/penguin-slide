// P42 起動の速さ: 1回目（何もしまっていない）と2回目（sw.js あり／なし）で、
// 「あそぶ」が押せるようになり文字のフォントがそろうまでの時間をはかる。
// 回線はスマホのやや遅い回線（往復150ms・下り1.6Mbps）のまねをテスト用サーバーでする（1ファイルずつ待たせる）。外のサイト（LIFF SDK）は名前解決で止める。
// sw.js の中身の検査（V が app.js の VERSION と同じか、しまうファイルの書きもれがないか）もここでする。
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';
import { ROOT, serve } from './lib.mjs';

let bad = 0;
const fail = m => { bad++; console.log('NG ' + m); };

// ---- sw.js の検査 ----
const sw = await readFile(join(ROOT, 'sw.js'), 'utf8');
const app = await readFile(join(ROOT, 'js/app.js'), 'utf8');
const V = sw.match(/const V = '([^']+)'/)?.[1], VER = app.match(/const VERSION = '([^']+)'/)?.[1];
if (V !== VER) fail(`sw.js の V (${V}) が app.js の VERSION (${VER}) と違う。sw.js の V も上げてください`);
const WV = (await readFile(join(ROOT, 'js/solver-worker.js'), 'utf8')).match(/const V = '([^']+)'/)?.[1];
if (WV !== VER) fail(`js/solver-worker.js の V (${WV}) が app.js の VERSION (${VER}) と違う`);
const FILES = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
for (const f of FILES) if (f !== './' && !existsSync(join(ROOT, f))) fail(`sw.js の FILES にある ${f} がない`);
const need = [];
for (const [dir, re] of [['js', /\.js$/], ['css', /\.css$/], ['fonts', /\.(css|ttf|woff2)$/], ['stages', /\.json$/]])
  for (const f of await readdir(join(ROOT, dir))) if (re.test(f)) need.push(`${dir}/${f}`);
for (const f of need) if (!FILES.includes(f)) fail(`${f} が sw.js の FILES にない（足さないとオフラインや2回目で古い版とまざる）`);
console.log(`sw.js: V=${V} / ${FILES.length} files`);

// ---- 速さ ----
const srv = await serve({ revalidate: true, net: { rtt: 150, kbps: 1600 } });
const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });

async function load(ctx) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const t0 = Date.now();
  await page.goto(srv.url, { waitUntil: 'commit' });
  const t1 = await page.waitForFunction(() => window.PS && !document.getElementById('play').disabled && document.fonts.status === 'loaded' && [...document.fonts].some(f => f.status === 'loaded') && Date.now(), null, { timeout: 60000, polling: 20 }).then(h => h.jsonValue());
  const ms = t1 - t0; // ページの外（テスト側）の時計から。ナビゲーション開始の時刻はページ内の時計だと応答後になることがあるため
  const sw = await page.evaluate(() => !!navigator.serviceWorker?.controller);
  if (errors.length) fail('ページのエラー: ' + errors.join(' / '));
  return { page, ms, sw };
}

const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const res = { first: [], second_nosw: [], second_sw: [] };
for (let k = 0; k < 3; k++) {
  { // sw.js なし: 2回目はブラウザの HTTP キャッシュに「変わった？」とたずねる（304）
    const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    const a = await load(ctx); res.first.push(a.ms); await a.page.close();
    const b = await load(ctx); res.second_nosw.push(b.ms);
    await ctx.close();
  }
  { // sw.js あり
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const a = await load(ctx);
    await a.page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => fail('sw.js が有効にならない'));
    await a.page.close();
    const b = await load(ctx); res.second_sw.push(b.ms);
    if (!b.sw) fail('2回目が sw.js から開かれていない');
    // ?nosw で外れるか（最後の1回だけ）
    if (k === 2) {
      const p = b.page;
      await p.goto(srv.url + '?nosw', { waitUntil: 'load' });
      await p.waitForTimeout(500);
      const left = await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
      if (left) fail('?nosw で sw.js が外れない');
    }
    await ctx.close();
  }
}
await browser.close(); srv.close();

const line = (name, a) => `| ${name} | ${med(a)} ms | ${a.join(' / ')} |`;
console.log('\n回線: 往復150ms・下り1.6Mbps。「あそぶ」が押せてフォントがそろうまで（3回の中央値）');
console.log('| | 中央値 | 3回 |\n|---|---|---|');
console.log(line('1回目', res.first));
console.log(line('2回目（sw.js なし・304で確認）', res.second_nosw));
console.log(line('2回目（sw.js あり）', res.second_sw));
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import('node:fs/promises');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `### 起動の速さ\n回線: 往復150ms・下り1.6Mbps（3回の中央値）\n\n| | 中央値 | 3回 |\n|---|---|---|\n${line('1回目', res.first)}\n${line('2回目（sw.js なし）', res.second_nosw)}\n${line('2回目（sw.js あり）', res.second_sw)}\n`);
}
if (med(res.second_sw) >= med(res.second_nosw)) fail('sw.js ありの2回目が速くなっていない');
console.log(bad ? `\nNG ${bad}` : '\nOK');
process.exit(bad ? 1 : 0);
