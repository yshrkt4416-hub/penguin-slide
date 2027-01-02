// CI: 新しいドメイン（docs/domain-move.md）で開いたときの LIFF ID・ベータの分け方・シェア画像の場所。
//   node tests/domain.mjs
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { launch, ROOT, SAVE_KEY } from './lib.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const { browser, open } = await launch();
let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const GH = 'https://yshrkt4416-hub.github.io/penguin-slide/';
for (const [url, id, beta, base] of [
  ['https://penguin.katodev.net/', '2013266016-vo3VSns1', false, 'https://penguin.katodev.net/'],
  ['https://penguin-review.katodev.net/', '2013266015-OGiQYk2w', false, 'https://penguin-review.katodev.net/'],
  ['https://penguin-beta.katodev.net/', '2013266013-yl5EuiVg', true, 'https://penguin-beta.katodev.net/'],
  [GH, '2013266016-vo3VSns1', false, GH],
  [GH + 'beta/', '', true, GH],
]) {
  const { ctx, page, errors } = await open(), away = [];
  // 本番と同じドメイン名で動かすので、計測が本物の集計へ飛ばないように止める（閉じるときの sendBeacon は route では止まらない）
  await ctx.addInitScript(() => { navigator.sendBeacon = () => true; const f = window.fetch; window.fetch = (u, ...a) => /script\.google/.test(String(u?.url || u)) ? Promise.reject(new Error('blocked')) : f(u, ...a); });
  await ctx.route(new URL(url).origin + '/**', async r => {
    let p = new URL(r.request().url()).pathname.replace(/^\/penguin-slide\//, '/').replace(/^\/beta\//, '/');
    if (p.endsWith('/')) p += 'index.html';
    try { await r.fulfill({ body: await readFile(join(ROOT, p)), contentType: TYPES[extname(p)] }); } catch { await r.fulfill({ status: 404, body: 'none' }); }
  });
  page.on('framenavigated', f => { if (f === page.mainFrame() && new URL(f.url()).origin !== new URL(url).origin) away.push(f.url()); });
  await page.goto(url); await page.waitForFunction(() => window.PS?.STAGES?.length, null, { timeout: 15000 });
  const c = await page.evaluate(async () => { const m = await import(new URL('js/config.js', document.baseURI).href); const mx = await import(new URL('js/metrics.js', document.baseURI).href); return { id: m.LIFF_ID, send: mx.on(), ver: document.body.innerText.includes('審査用'), beta: m.BETA, base: m.PUBLIC_BASE, save: m.key('penguin-slide-save-v1') }; });
  ok(c.id === id && c.beta === beta && c.base === base && (c.save === SAVE_KEY) === !beta, `${url} ${JSON.stringify(c)}`);
  ok(c.send === (id === '2013266016-vo3VSns1') && !c.ver, '  計測を送るのは本番だけ・「審査用」と出さない');
  ok((await page.title()).includes('ベータ') === beta && !errors.length && !away.length, `  表示・エラーなし・よそへ移らない ${errors} ${away}`);
  await ctx.close();
}
await browser.close();
console.log(bad ? `${bad}件 NG` : 'すべてOK'); process.exit(bad ? 1 : 0);
