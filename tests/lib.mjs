// CI 用の共通部品: 依存なしの静的サーバーと、Playwright の起動（LIFF SDK は読ませない）。
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

// revalidate: true で GitHub Pages の期限切れ後と同じ「毎回たずねて、変わっていなければ 304」にする（tests/speed.mjs）
// net: { rtt, kbps } で遅い回線のまねをする（返すまで 往復時間＋大きさ÷速さ だけ待つ）
export function serve({ revalidate = false, net = null } = {}) {
  const wait = n => net ? new Promise(r => setTimeout(r, net.rtt + n * 8 / net.kbps)) : null;
  return new Promise(ok => {
    const srv = createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = normalize(join(ROOT, p));
      if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      try {
        const b = await readFile(f), type = TYPES[extname(f)] || 'application/octet-stream';
        if (!revalidate) { await wait(b.length); res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(b); return; }
        const tag = '"' + b.length + '-' + createHash('sha1').update(b).digest('hex').slice(0, 12) + '"';
        if (req.headers['if-none-match'] === tag) { await wait(0); res.writeHead(304, { etag: tag }).end(); return; }
        await wait(b.length);
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', etag: tag }).end(b);
      }
      catch { res.writeHead(404).end('not found'); }
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => srv.close() }));
  });
}

// 外部への通信は止める（LIFF SDK など）。LINE の外で開いたときと同じ「LIFFなし」の状態でテストする。
export async function launch() {
  const browser = await chromium.launch();
  const open = async ({ tut = false, ...opts } = {}) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', ...opts }); // sw.js は tests/speed.mjs だけで動かす
    if (!tut) await ctx.addInitScript(() => { window.__noTut = 1; }); // チュートリアルの吹き出しは操作を止めるので、ふだんの検査では出さない（open({ tut: true }) で出す）
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    return { ctx, page, errors };
  };
  return { browser, open };
}

export const SAVE_KEY = 'penguin-slide-save-v1';

// 小さなシード付き乱数（毎回同じ手順で再現できるように）
export function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; }; }

const D = { up: [0, -40], down: [0, 40], left: [-40, 0], right: [40, 0] };
export async function swipe(page, id, dir) {
  const el = (await page.$$('#board .pg'))[id - 1];
  const bb = await el.boundingBox();
  const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  await page.mouse.move(cx, cy); await page.mouse.down();
  await page.mouse.move(cx + D[dir][0], cy + D[dir][1], { steps: 3 }); await page.mouse.up();
}
export const moves = page => page.evaluate(() => +document.getElementById('mv').textContent);
export const overShown = page => page.$eval('#over', e => !e.hidden).catch(() => false);
// 1手すべらせて、手数が増える（またはクリア画面が出る）まで待つ。落ちる手は表示が約1.3秒遅れる。
export async function step(page, id, dir, timeout = 4000) {
  const n = await moves(page);
  await swipe(page, id, dir);
  const ok = await page.waitForFunction(n => +document.getElementById('mv').textContent > n || !document.getElementById('over').hidden, n, { timeout }).then(() => true, () => false);
  return ok;
}
// アプリが動き終わるまで待つ（開始表示・すべり中・落ちる演出）
export const settle = page => page.waitForTimeout(350);
