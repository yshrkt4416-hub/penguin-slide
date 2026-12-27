// CI 11: はじめての人として ?fresh=1 から1〜10面まで通す（P64 と 2026-12-25 の作り直し）。
// 340×640 と 360×460（LINEの中の低いAndroid）で見る:
//   ・ひらいたらホーム。「あそぶ」を指す吹き出しが出て、そこを押すと1面が始まる（加藤さん 2026-12-27）
//   ・面の中とクリア画面では、吹き出しもコレクションの全画面演出も出ない（操作を止めない）。教えるのは帯の1行
//   ・コレクションは2面クリアまで出さず、3面クリアから「つぎへ」を止めない1行で出る
//   ・EXPECTED の吹き出し（タイトル）が、どれも1回ずつ出る。画面の中にあり、指している丸にかぶらない
//   ・7面クリアのヒント券+1 が1回だけ
//   ・「とばす」で以後ひとつも出ない／せっていの「見る」でまた出る／前から遊んでいる人（10面以上クリア）には出ない
//   node tests/tutorial.mjs
import { mkdirSync } from 'node:fs';
import { serve, launch, swipe, step } from './lib.mjs';

// 出るはずの吹き出し（save.tut2 のキー）。チュートリアルを変えたらここも変える
const EXPECTED = ['pic', 't8', 't9', 't10'];
const SIZES = [[340, 640], [360, 460]];
const FKEY = 'penguin-slide-fresh';
const OUT = new URL('../test-results/tutorial/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const srv = await serve();
const { browser, open } = await launch();
const fails = [];
const tut2 = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}').tut2 || {}, FKEY);
const plan = page => page.evaluate(async () => { const E = await import('./js/engine.js'); return (E.solveState(PS.s) || []).map(m => [m.id, m.dir]); });
const shownNow = page => page.$('.coach').then(Boolean);
const mclick = async (page, sel) => { const e = await page.$(sel); const b = e && await e.boundingBox(); if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); else await page.$eval(sel, e => e.click()).catch(() => {}); };

for (const [w, h] of SIZES) {
  const sz = `${w}x${h}`;
  const { ctx, page, errors } = await open({ tut: true, viewport: { width: w, height: h } });
  const seen = {}; // キー → 出た回数
  let prev = new Set(); // 前に見たときの tut2 のキー（吹き出しは出す前に「済み」を付けるので、新しく付いたキーが今出ているもの）
  // 出ている吹き出しを調べて閉じる（タップの吹き出しは丸の中を押す）
  const calm = async where => { if (await page.$('.coach, .cfx')) fails.push(`${sz} ${where}: 操作を止める吹き出し・演出が出た`); }; // 面の中とクリア画面では何も止めない
  const handle = async where => {
    for (let k = 0; k < 4; k++) {
      await page.waitForTimeout(1200);
      if (!await shownNow(page)) return;
      const before = await tut2(page);
      const c = await page.evaluate(() => { const o = document.querySelector('.coach'); const b = o.querySelector('.cm-box').getBoundingClientRect(); const rings = [...o.querySelectorAll('.cm-ring')].map(r => r.getBoundingClientRect());
        const ov = (a, c) => a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2;
        return { text: o.querySelector('.cm-t').innerText.replace(/\s+/g, ' ').slice(0, 24), tap: !!o.querySelector('.cm-do'), inView: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, box: [b.left, b.top, b.right, b.bottom].map(Math.round), cover: rings.some(r => ov(b, r)) && (rings[0].width * rings[0].height < innerWidth * innerHeight / 4 || [...document.querySelectorAll('#board .pg, #board .cell .home')].some(e => ov(b, e.getBoundingClientRect()))), ring: rings[0] && [rings[0].left + rings[0].width / 2, rings[0].top + rings[0].height / 2] }; });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: new URL(`${sz}_${where}_${k}.png`.replace(/[^\w.-]+/g, '_'), OUT).pathname });
      if (!c.inView) fails.push(`${sz} ${where}「${c.text}」: 吹き出しが画面の外 (${c.box})`);
      if (c.cover) fails.push(`${sz} ${where}「${c.text}」: 吹き出しが指している丸にかぶる`);
      if (c.tap && c.ring) await page.mouse.click(...c.ring); else await mclick(page, '.coach .cm-ok');
      await page.waitForTimeout(300);
      const k2 = Object.keys(before).filter(x => !prev.has(x)).pop() || '?';
      prev = new Set(Object.keys(before));
      seen[k2] = (seen[k2] || 0) + 1;
      console.log(`  ${sz} ${where}: ${k2}「${c.text}」${c.tap ? '（押す）' : ''}`);
    }
  };
  const playToClear = async where => {
    for (let i = 0; i < 40 && !await page.$eval('#over', e => !e.hidden); i++) {
      await calm(where);
      const p = await plan(page); if (!p.length) break;
      await step(page, ...p[0]); await page.waitForTimeout(700);
    }
    await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).catch(() => {});
  };
  try {
    await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
    const on = id => page.$eval('#' + id, e => e.getBoundingClientRect().width > 0);
    if (!await on('title') || await on('game')) fails.push(`${sz}: ひらいたらホーム、にならない`);
    await page.waitForSelector('.coach', { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(400);
    await page.screenshot({ path: new URL(`${sz}_first.png`, OUT).pathname });
    if (!/「あそぶ」をおしてみよう/.test(await page.$eval('.coach .cm-t', e => e.innerText.replace(/\s+/g, '')).catch(() => ''))) fails.push(`${sz}: はじめてのホームで「あそぶ」の吹き出しが出ない`);
    await mclick(page, '#play'); await page.waitForTimeout(2400); // 座標で押す（丸の中が #play に重なっていること）
    if (!await on('game') || await page.textContent('#lvn') !== '1' || await shownNow(page)) fails.push(`${sz}: 「あそぶ」を押しても1面が始まらない`);
    let tickets = 0;
    for (let n = 1; n <= 10; n++) {
      const rule = (await page.textContent('#bRule')).trim(); if (n <= 7 && n !== 6 && !rule) fails.push(`${sz} ${n}面: 帯の1行がない`);
      await playToClear(`game${n}`); await page.waitForTimeout(1300); await calm(`game${n}-clear`);
      const badge = await on('oBadge'); if (n < 3 && badge) fails.push(`${sz} ${n}面: コレクションが早く出た`); if (n === 3 && !badge) fails.push(`${sz}: 3面クリアでコレクションの1行が出ない`);
      await page.screenshot({ path: new URL(`${sz}_clear${n}.png`, OUT).pathname });
      if (await page.$eval('#oTicket', e => !e.hidden && /\+1/.test(e.textContent))) tickets++;
      if (n === 5) { // P81 5面は「つぎへ」を押すと「きょうの1問」の案内のカード（t5 の代わり。クリア画面には自動で出さない 2026-12-26）。つづきへ で6面へ
        await page.waitForTimeout(1500); if (await on('noteCard')) fails.push(`${sz}: 5面のクリア画面に「きょうの1問」の案内が自動で出た`);
        await page.$eval('#oNext', e => e.click());
        await page.waitForFunction(() => !document.getElementById('noteCard').hidden, null, { timeout: 6000 }).catch(() => {});
        if (!await on('noteCard') || !/きょうの1問/.test(await page.textContent('#ncT'))) fails.push(`${sz}: 5面の「つぎへ」で「きょうの1問」の案内が出ない`);
        await page.waitForTimeout(400); await mclick(page, '#ncNo'); await page.waitForTimeout(2400);
      } else if ([2, 8, 9, 10].includes(n)) { // えらぶ → もどる でタイトルへ
        await page.$eval('#oSel', e => e.click()); await page.waitForTimeout(1000); await page.$eval('#selBack', e => e.click());
        if (n === 8) { // P82 はじめてのホームでは封の手紙。閉じて開きなおすと、いつもの吹き出し
          await page.waitForTimeout(1500); if (!/おたのしみ/.test(await page.textContent('#ncT'))) fails.push(`${sz}: ホームで封の手紙が出ない`);
          if (await shownNow(page)) fails.push(`${sz}: 封の手紙と吹き出しが重なる`);
          await mclick(page, '#ncYes'); await page.waitForTimeout(300); await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' });
        }
        await handle(`title${n}`);
        if (n < 10) { if (!await page.$eval('#title', e => !e.hidden)) await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(800); await handle(`title${n}b`); await page.$eval('#play', e => e.click()); await page.waitForTimeout(2400); }
      } else if (n < 10) { await page.$eval('#oNext', e => e.click()); await page.waitForTimeout(2400); }
    }
    const marked = await tut2(page);
    for (const k of EXPECTED) { if (!seen[k]) fails.push(`${sz}: 吹き出し ${k} が出ない${marked[k] ? '（指す先が見えず「済み」だけ付いた）' : ''}`); else if (seen[k] > 1) fails.push(`${sz}: 吹き出し ${k} が${seen[k]}回出た`); }
    if (tickets !== 1) fails.push(`${sz}: 7面クリアのヒント券+1 が ${tickets} 回`);
    // 2回目: リロードして遊び直しても出ない
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
    if (await shownNow(page)) fails.push(`${sz}: 2回目のタイトルで吹き出しが出る`);
  } catch (e) { fails.push(`${sz} 例外: ${e.message.split('\n')[0]}`); }
  if (errors.length) fails.push(`${sz} エラー ${errors[0]}`);
  await ctx.close();
}

// とばす／見る／前から遊んでいる人
{
  const { ctx, page, errors } = await open({ tut: true, viewport: { width: 340, height: 640 } });
  try {
    await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    await page.evaluate(k => { sessionStorage.removeItem('penguin-slide-resume-v1'); localStorage.setItem(k, JSON.stringify({ ...PS.save, note: { day: 1 }, mail: { got: PS.save.first }, dailyOpen: 1, tut2: { t5: 1 }, stars: Object.fromEntries(PS.STAGES.slice(0, 8).map(s => [s.id, 3])) })); }, FKEY);
    const home = async () => { await page.goto('about:blank'); await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(1800); };
    await home(); if (await page.$eval('#title', e => e.hidden)) { await page.$eval('#gHome', b => b.click()); await page.waitForTimeout(400); await page.$eval('#ghYes', b => b.click()); await page.waitForTimeout(1800); }
    if (!await shownNow(page)) fails.push('とばす: タイトルに吹き出しが出ない');
    await mclick(page, '.coach .cm-skip'); await page.waitForTimeout(300);
    if (!(await tut2(page)).all) fails.push('とばす: tut2.all にならない');
    await home();
    if (await shownNow(page)) fails.push('とばす: そのあとタイトルで吹き出しが出る');
    await page.$eval('#tSet', e => e.click()); await page.waitForTimeout(400); await mclick(page, '#setTut'); await page.waitForTimeout(300); await page.$eval('#setClose', e => e.click());
    if ((await tut2(page)).all) fails.push('見る: tut2.all が消えない');
    await home(); if (!await shownNow(page)) fails.push('見る: タイトルに吹き出しがまた出ない');
  } catch (e) { fails.push(`とばす／見る 例外: ${e.message.split('\n')[0]}`); }
  if (errors.length) fails.push(`とばす／見る エラー ${errors[0]}`);
  await ctx.close();
}
{
  const { ctx, page } = await open({ tut: true, viewport: { width: 340, height: 640 } });
  await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
  await page.evaluate(k => { localStorage.setItem(k, JSON.stringify({ tut: 1, first: '20261201', stars: Object.fromEntries(PS.STAGES.slice(0, 12).map(s => [s.id, 3])) })); }, FKEY);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
  const t = await tut2(page); if (!t.all) fails.push(`前から遊んでいる人（12面クリア）: tut2 が ${JSON.stringify(t)}（all になるはず）`);
  if (await shownNow(page)) fails.push('前から遊んでいる人: タイトルで吹き出しが出る');
  await ctx.close();
}

await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件:\n  ${fails.join('\n  ')}` : '\nチュートリアル OK（340×640・360×460）');
process.exit(fails.length ? 1 : 0);
