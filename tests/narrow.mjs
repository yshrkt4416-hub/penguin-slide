// CI 4: 340px 幅の表示確認。小さいスマホ（幅340px）で主な画面を開き、
//   ・横にはみ出して横スクロールが出ていないか
//   ・ボタンや文字が画面の外に切れていないか、ボタンどうしが重なっていないか
//   ・盤面とペンギンが画面に収まっているか
// を確かめる。スクリーンショットは test-results/narrow/ に保存（CI では成果物としてダウンロードできる）。
//   node tests/narrow.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, step, settle, SAVE_KEY } from './lib.mjs';

const W = 340, H = +(process.env.NARROW_H || 640);
const OUT = new URL('../test-results/narrow/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const { stages } = JSON.parse(readFileSync(new URL('../stages/stages.json', import.meta.url)));
const ALL = { stars: Object.fromEntries(stages.map(s => [s.id, 3])), coins: { free: 500, paid: 0 }, tut: 1, dailyOpen: 1, nohintMig: 1, badges: { first: 1 }, streak: { last: '', n: 0, best: 3 } };

// 画面の中の見えている要素を調べる（ページの中で動く）
const inspect = (page, root) => page.evaluate(([root, W, H]) => {
  const out = [];
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '')) + (e.innerText ? `「${e.innerText.replace(/\s+/g, ' ').trim().slice(0, 14)}」` : '');
  if (document.documentElement.scrollWidth > W + 1) out.push(`横スクロールが出る (幅 ${document.documentElement.scrollWidth}px)`);
  const scope = document.getElementById(root);
  const visible = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.05; };
  // 横スクロールする入れ物の中（章タブなど）は、はみ出してよい
  const inScroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
  const btns = [...scope.querySelectorAll('button, a, input, select')].filter(e => visible(e) && !e.closest('[hidden]'));
  const texts = [...scope.querySelectorAll('h1,h2,h3,p,small,b,label,li')].filter(e => visible(e) && e.innerText?.trim() && !e.closest('[hidden]'));
  for (const e of [...btns, ...texts]) {
    if (inScroller(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.left < -1 || r.right > W + 1) out.push(`${name(e)} が横に切れる (${Math.round(r.left)}〜${Math.round(r.right)}px)`);
  }
  for (const e of btns) if (getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 2) out.push(`${name(e)} の文字が切れる`);
  for (let a = 0; a < btns.length; a++) for (let b = a + 1; b < btns.length; b++) {
    if (btns[a].contains(btns[b]) || btns[b].contains(btns[a])) continue;
    const p = btns[a].getBoundingClientRect(), q = btns[b].getBoundingClientRect();
    const ix = Math.min(p.right, q.right) - Math.max(p.left, q.left), iy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (ix > 3 && iy > 3) out.push(`${name(btns[a])} と ${name(btns[b])} が重なる (${Math.round(ix)}×${Math.round(iy)}px)`);
  }
  if (root === 'game') {
    const bd = document.getElementById('board').getBoundingClientRect();
    if (bd.left < -1 || bd.right > W + 1 || bd.top < -1 || bd.bottom > H + 1) out.push(`盤面が画面に収まらない (${Math.round(bd.left)},${Math.round(bd.top)}〜${Math.round(bd.right)},${Math.round(bd.bottom)})`);
    for (const p of document.querySelectorAll('#board .pg')) { const r = p.getBoundingClientRect(); if (r.left < bd.left - 2 || r.right > bd.right + 2 || r.top < bd.top - 2 || r.bottom > bd.bottom + 2) { out.push('ペンギンが盤面の外にいる'); break; } }
    for (const id of ['ud', 'rs', 'hb']) { const e = document.getElementById(id); const r = e.getBoundingClientRect(); if (!visible(e) || r.bottom > H + 1 || r.top < -1) out.push(`#${id} ボタンが画面に見えない`); }
  }
  return [...new Set(out)];
}, [root, W, H]);

const srv = await serve();
const { browser, open } = await launch();
const fails = [];
async function check(page, root, label) {
  await page.waitForTimeout(400);
  const issues = await inspect(page, root);
  await page.screenshot({ path: new URL(`${label.replace(/[^\w-]+/g, '_')}.png`, OUT).pathname });
  console.log(`${issues.length ? 'NG' : 'OK'}  ${label}${issues.length ? '\n    ' + issues.join('\n    ') : ''}`);
  if (issues.length) fails.push(label);
}
const ctxOpts = { viewport: { width: W, height: H }, screen: { width: W, height: H }, deviceScaleFactor: 2 };

try {
  // はじめての人
  { const { page, errors, ctx } = await open(ctxOpts);
    await page.goto(srv.url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    await check(page, 'title', 'title-first');
    // 1面をクリアしてクリア画面
    await page.$eval('#play', e => e.click()); await page.waitForTimeout(2700);
    await check(page, 'game', 'game-01');
    const path = await page.evaluate(async () => (await import('./js/engine.js')).solveState(PS.s).map(m => [m.id, m.dir]));
    // 1手すすめて戻す（戻すボタンの表示も通る）
    await step(page, path[0][0], path[0][1]); await settle(page);
    await page.$eval('#ud', e => e.click()); await page.waitForTimeout(500);
    for (const [p, d] of path) { await step(page, p, d); await settle(page); }
    await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }); await page.waitForTimeout(2600);
    await check(page, 'over', 'clear-overlay');
    if (errors.length) { console.log('ページのエラー:', errors); fails.push('errors(first)'); }
    await ctx.close(); }

  // 全部クリアした人
  { const { page, errors, ctx } = await open(ctxOpts);
    await page.goto(srv.url, { waitUntil: 'networkidle' });
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, JSON.stringify(ALL)]);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
    await check(page, 'title', 'title-veteran');
    await page.$eval('#pick', e => e.click()); await page.waitForTimeout(600);
    await check(page, 'select', 'select');
    // 各章の最初の面と、いちばん大きい盤面
    const big = stages.map((s, i) => [s.map.length * s.map[0].length, i]).sort((a, b) => b[0] - a[0])[0][1];
    const tall = stages.map((s, i) => [s.map.length, i]).sort((a, b) => b[0] - a[0])[0][1];
    for (const i of [...new Set([0, 10, 20, 30, 40, 50, 60, 70, 80, big, tall])].filter(i => i < stages.length)) {
      await page.evaluate(i => PS.start(i), i); await page.waitForTimeout(2700);
      await check(page, 'game', `game-${String(i + 1).padStart(2, '0')}`);
    }
    for (const [btn, root] of [['#bdgBtn', 'badges'], ['#aboutBtn', 'about'], ['#make', 'editor'], ['#daily', 'calSheet'], ['#tSet', 'setSheet'], ['#endless', 'eMode']]) {
      await page.goto(srv.url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
      await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
      const ok = await page.$eval(btn, e => { if (e.hidden) return false; e.click(); return true; });
      if (!ok) { console.log(`--  ${root}: ボタン ${btn} が見えないので飛ばす`); continue; }
      await page.waitForTimeout(600); await check(page, root, root);
      if (root === 'about') for (const k of ['privacy', 'terms']) { await page.$eval(`[data-legal="${k}"]`, e => e.click()); await page.waitForTimeout(300); await check(page, 'legal', k); await page.$eval('#legalBack', e => e.click()); }
    }
    // ショップ（ステージ選択の「えらぶ」から）
    await page.$eval('#pick', e => e.click()); await page.waitForTimeout(500);
    if (await page.$eval('#wearbar button[data-shop]', e => (e.click(), true)).catch(() => false)) { await page.waitForTimeout(600); await check(page, 'shop', 'shop'); }
    if (errors.length) { console.log('ページのエラー:', errors); fails.push('errors(veteran)'); }
    await ctx.close(); }
} catch (e) { fails.push('例外: ' + e.message.split('\n')[0]); console.error(e); }

await browser.close(); srv.close();
console.log(fails.length ? `\nNG: ${fails.join(', ')}` : `\n${W}px 表示 OK`);
process.exit(fails.length ? 1 : 0);
