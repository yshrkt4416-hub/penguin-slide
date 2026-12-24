// CI 11: 段階チュートリアル（P64）を、はじめての人として ?fresh=1 から1〜10面まで通す（第4期、テスト係）。
// 340×640 と 360×460（LINEの中の低いAndroid）で見る:
//   ・EXPECTED の吹き出しが、どれも1回ずつ出る（出なかった・2回出た は赤）。指す先が見えずに「済み」だけ付いたものも赤
//   ・吹き出しが画面の中にあり、指している丸にかぶらない（盤全体のように大きい丸は、ペンギンとおうちにかからなければよい）
//   ・ゲーム中の吹き出しが出ている間、タイマーが止まっている
//   ・7面クリアのヒント券+1 が1回だけ
//   ・リロードして1〜7面を遊び直しても、もう出ない
//   ・「とばす」で以後ひとつも出ない／せっていの「見る」でまた出る（券は2回目なし）／前から遊んでいる人（10面以上クリア）には出ない
//   node tests/tutorial.mjs
import { mkdirSync } from 'node:fs';
import { serve, launch, swipe, step } from './lib.mjs';

// 出るはずの吹き出し（save.tut2 のキー）。チュートリアルを変えたらここも変える
const EXPECTED = ['s1c', 's2a', 's2b', 's3a', 's3b', 's4a', 's5a', 's6a', 's7c', 't8', 't9', 't10'];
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
  // コレクションを手に入れた演出（.cfx）は「やったね！」で閉じる（人が押すのと同じ。吹き出しの上にかぶるため）
  const noCfx = async () => { const n = await page.evaluate(() => { let n = 0; for (let i = 0; i < 5; i++) { const b = document.querySelector('.cfx .cfx-ok'); if (!b) break; b.click(); n++; } return n; }); if (n) await page.waitForTimeout(800); return n; }; // 閉じたら、そのあとの吹き出しを待つ
  const handle = async where => {
    for (let k = 0; k < 4; k++) {
      await page.waitForTimeout(1200);
      await noCfx();
      if (!await shownNow(page)) return;
      const before = await tut2(page);
      const c = await page.evaluate(() => { const o = document.querySelector('.coach'); const b = o.querySelector('.cm-box').getBoundingClientRect(); const rings = [...o.querySelectorAll('.cm-ring')].map(r => r.getBoundingClientRect());
        const ov = (a, c) => a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2;
        return { text: o.querySelector('.cm-t').innerText.replace(/\s+/g, ' ').slice(0, 24), tap: !!o.querySelector('.cm-do'), inView: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, box: [b.left, b.top, b.right, b.bottom].map(Math.round), cover: rings.some(r => ov(b, r)) && (rings[0].width * rings[0].height < innerWidth * innerHeight / 4 || [...document.querySelectorAll('#board .pg, #board .cell .home')].some(e => ov(b, e.getBoundingClientRect()))), ring: rings[0] && [rings[0].left + rings[0].width / 2, rings[0].top + rings[0].height / 2], tm: document.getElementById('tm')?.textContent }; });
      await page.waitForTimeout(1200);
      const tm2 = await page.$eval('#tm', e => e.textContent).catch(() => '');
      await page.screenshot({ path: new URL(`${sz}_${where}_${k}.png`.replace(/[^\w.-]+/g, '_'), OUT).pathname });
      if (!c.inView) fails.push(`${sz} ${where}「${c.text}」: 吹き出しが画面の外 (${c.box})`);
      if (c.cover) fails.push(`${sz} ${where}「${c.text}」: 吹き出しが指している丸にかぶる`);
      if (where.startsWith('game') && !where.endsWith('clear') && c.tm !== tm2) fails.push(`${sz} ${where}「${c.text}」: 吹き出しの間にタイマーが進む (${c.tm}→${tm2})`);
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
      if (await shownNow(page)) await handle(where);
      const p = await plan(page); if (!p.length) break;
      await step(page, ...p[0]); await page.waitForTimeout(700);
    }
    await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).catch(() => {});
  };
  try {
    await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000); await handle('title');
    await mclick(page, '#play'); await page.waitForTimeout(2400);
    let tickets = 0;
    for (let n = 1; n <= 10; n++) {
      await handle(`game${n}`); await playToClear(`game${n}`); await handle(`game${n}-clear`); await page.waitForTimeout(900); if (await noCfx()) await handle(`game${n}-clear`);
      if (await page.$eval('#oTicket', e => !e.hidden && /\+1/.test(e.textContent))) tickets++;
      if (n === 5) { // P81 5面は「きょうの1問」の案内のカード（t5 の代わり）。つづきへ で6面へ
        await page.waitForFunction(() => !document.getElementById('noteCard').hidden, null, { timeout: 6000 }).catch(() => {});
        if (!/きょうの1問/.test(await page.textContent('#ncT'))) fails.push(`${sz}: 5面クリアで「きょうの1問」の案内が出ない`);
        await page.waitForTimeout(400); await mclick(page, '#ncNo'); await page.waitForTimeout(2400);
      } else if ([8, 9, 10].includes(n)) { // えらぶ → もどる でタイトルへ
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
    for (const i of [0, 1, 2, 3, 4, 5, 6]) {
      await page.evaluate(i => PS.start(i), i); await page.waitForTimeout(2000);
      for (const m of (await plan(page)).slice(0, 2)) { if (await shownNow(page)) break; await step(page, ...m); await page.waitForTimeout(1300); }
      if (await shownNow(page)) { fails.push(`${sz}: 2回目の ${i + 1}面で吹き出しが出る`); await mclick(page, '.coach .cm-skip'); }
    }
  } catch (e) { fails.push(`${sz} 例外: ${e.message.split('\n')[0]}`); }
  if (errors.length) fails.push(`${sz} エラー ${errors[0]}`);
  await ctx.close();
}

// とばす／見る／前から遊んでいる人
{
  const { ctx, page, errors } = await open({ tut: true, viewport: { width: 340, height: 640 } });
  try {
    await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    await page.evaluate(() => PS.start(1)); await page.waitForTimeout(2300);
    if (!await shownNow(page)) fails.push('とばす: 2面のはじめに吹き出しが出ない');
    await mclick(page, '.coach .cm-skip'); await page.waitForTimeout(300);
    if (!(await tut2(page)).all) fails.push('とばす: tut2.all にならない');
    for (const i of [1, 2, 3, 4, 5, 6]) {
      await page.evaluate(i => PS.start(i), i); await page.waitForTimeout(2000);
      for (const m of (await plan(page)).slice(0, 3)) { await step(page, ...m); await page.waitForTimeout(1300); if (await shownNow(page)) break; }
      if (await shownNow(page)) { fails.push(`とばす: そのあと ${i + 1}面で吹き出しが出る`); await mclick(page, '.coach .cm-skip'); }
    }
    await page.goto(srv.url + '?fresh=1&nosw', { waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
    if (await shownNow(page)) fails.push('とばす: そのあとタイトルで吹き出しが出る');
    await page.$eval('#tSet', e => e.click()); await page.waitForTimeout(400); await mclick(page, '#setTut'); await page.waitForTimeout(300); await page.$eval('#setClose', e => e.click());
    if ((await tut2(page)).all) fails.push('見る: tut2.all が消えない');
    await page.evaluate(() => PS.start(1)); await page.waitForTimeout(2300);
    if (!await shownNow(page)) fails.push('見る: 2面のはじめに吹き出しがまた出ない');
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
