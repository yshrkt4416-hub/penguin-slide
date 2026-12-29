// CI: はじめて来た人の動線（v1.7.0、加藤さん 2026-12-30「新しいユーザーの動線をとにかく大事に」）
//   home   読みこみ中とあとで「あそぶ」の場所が動かない（4px まで）・スクロールなし／読みこみ中に押した「あそぶ」が効く／お手本を押しても始まる／ふりかえりを出さない
//   finger 1面の指のお手本は、タップしただけなら少しおいてまた出る
//   clear  1〜4面のクリア画面に 村のあかり・この章の★・コインを出さない（5面から出る）。解けた盤が見える。1ぴきの面で「順番を変えて」と言わない
//   play   すべっている間の「さいしょから」が効く／ヒントが0のとき「さいしょから」で3回にもどると教え、ボタンにかぶらない
//   back   べつの日の最初のカードは1枚。閉じたら「つづきから」のホーム
//   node tests/newcomer.mjs [home|finger|clear|play|back]
import { serve, launch, swipe, SAVE_KEY } from './lib.mjs';
const only = process.argv[2] || '', fails = []; let n = 0;
const ok = (c, m) => { n++; if (!c) fails.push(m); console.log(`${c ? 'ok' : 'NG'}  ${m}`); };
const srv = await serve(), { browser, open } = await launch();
const rect = (p, s) => p.$eval(s, e => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: r.width, h: r.height }; });
const tap = async (p, s) => { const r = await rect(p, s); await p.mouse.click(r.l + r.w / 2, r.t + r.h / 2); };
const ready = p => p.waitForFunction(() => window.PS && PS.STAGES.length);
const plan = p => p.evaluate(() => (PS.E.solveState(PS.E.clone(PS.s)) || []).map(m => [m.id, m.dir]));
const go = async (p, id, dir) => { const m = await p.textContent('#mv'); await p.evaluate(([i, d]) => { PS.go(i, d); }, [id, dir]); await p.waitForFunction(m => document.getElementById('mv').textContent !== m || !document.getElementById('over').hidden, m, { timeout: 4000 }).catch(() => {}); };
const clear = async p => { for (const m of await plan(p)) await go(p, ...m); await p.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }); await p.waitForTimeout(500); };
const job = async (k, f) => { if (only && only !== k) return; try { await f(); } catch (e) { ok(false, `${k} 例外: ${e.message.split('\n')[0]}`); } };

await job('home', async () => {
  for (const [w, h] of [[320, 504], [320, 568], [360, 460], [360, 640], [390, 753], [430, 850]]) {
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h }, timezoneId: 'Asia/Tokyo' });
    await page.clock.install({ time: new Date('2026-12-30T10:00:00+09:00') });
    let free; const gate = new Promise(r => { free = r; });
    await page.route('**/js/app.js', async r => { await gate; r.continue().catch(() => {}); });
    await page.goto(srv.url + '?nosw', { waitUntil: 'commit' }); await page.waitForSelector('#play'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
    const a = await rect(page, '#play'); free(); await ready(page); await page.waitForTimeout(500); const b = await rect(page, '#play');
    ok(Math.abs(a.t - b.t) <= (h < 520 ? 60 : 4), `${w}x${h} 「あそぶ」が読みこみの前後で動かない ${Math.round(a.t)}→${Math.round(b.t)}`); // 520px より低い画面だけは、詰める段（fit）が読みこみのあとにかかる
    ok(await page.$eval('#title', e => e.scrollHeight <= e.clientHeight), `${w}x${h} スクロールなし`);
    ok(await page.$eval('#recap', e => e.hidden), `${w}x${h} まだ遊んでいない人に「ことしのペンギン」を出さない`);
    const d = await rect(page, '#picCard'), l = await rect(page, '#wel'); ok(d.b <= l.t + 6 && l.b <= b.t + 2, `${w}x${h} お手本・吹き出し・「あそぶ」が重ならない`);
    ok(!errors.length, `${w}x${h} エラーなし ${errors[0] || ''}`); await ctx.close();
  }
  { const { ctx, page } = await open(); let free; const gate = new Promise(r => { free = r; });
    await page.route('**/js/app.js', async r => { await gate; r.continue().catch(() => {}); });
    await page.goto(srv.url + '?nosw', { waitUntil: 'commit' }); await page.waitForSelector('#play'); await page.waitForTimeout(300); await tap(page, '#play'); free();
    ok(await page.waitForFunction(() => !document.getElementById('game').hidden, null, { timeout: 6000 }).then(() => true, () => false), '読みこみ中に押した「あそぶ」で、終わりしだい1面が始まる'); await ctx.close(); }
  { const { ctx, page } = await open(); await page.goto(srv.url + '?nosw'); await ready(page); await page.waitForTimeout(300); await tap(page, '#picCard'); await page.waitForTimeout(300);
    ok(await page.$eval('#game', e => !e.hidden), 'お手本を押しても1面が始まる'); await ctx.close(); }
});
await job('finger', async () => {
  const { ctx, page } = await open(); await page.goto(srv.url + '?nosw'); await ready(page); await tap(page, '#play'); await page.waitForTimeout(600);
  ok(!!await page.$('.finger'), '1面: 指のお手本が出る'); await tap(page, '#board .pg'); await page.waitForTimeout(100); ok(!await page.$('.finger'), 'さわると消える');
  await page.waitForTimeout(2600); ok(!!await page.$('.finger'), 'まだ動かしていなければ、また出る');
  const [m] = await plan(page); await swipe(page, ...m); await page.waitForTimeout(3000); ok(!await page.$('.finger') && await page.textContent('#mv') === '1', '1手動いたら、もう出ない'); await ctx.close();
});
await job('clear', async () => {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 753 } }); await page.goto(srv.url + '?nosw'); await ready(page);
  const vis = s => page.$eval(s, e => e.getBoundingClientRect().height > 0);
  for (let i = 0; i < 5; i++) {
    await page.evaluate(i => PS.start(i), i); await page.waitForTimeout(500);
    if (i === 0) { const w = await page.evaluate(() => { for (const d of ['down', 'left', 'right', 'up']) { const t = PS.E.clone(PS.s); if (PS.E.slide(t, 1, d) && !PS.E.won(t) && (PS.E.solveState(PS.E.clone(t)) || []).length >= 2) return d; } }); await go(page, 1, w); }
    await clear(page);
    if (i === 0) ok(await vis('#o3') && await page.textContent('#oRetry') === 'もう一度', '1ぴきの面で最短を逃しても「順番を変えて」と言わない');
    const [tot, coin, tuck] = [await vis('#oTot'), await vis('#oCoin'), await page.$eval('#board', e => e.classList.contains('tuck'))];
    ok(i < 4 ? !tot && !coin && !tuck : tot && coin, `${i + 1}面クリア: 村・章の★${tot ? 'あり' : 'なし'}／コイン${coin ? 'あり' : 'なし'}／盤${tuck ? 'かくれる' : '見える'}`);
  }
  ok(await page.evaluate(() => PS.save.coins.free > 0), '見せていない間も、コインは貯まっている'); ok(!errors.length, 'エラーなし ' + (errors[0] || '')); await ctx.close();
});
await job('play', async () => {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 753 } }); await page.goto(srv.url + '?nosw'); await ready(page);
  await page.evaluate(() => PS.start(4)); await page.waitForTimeout(500);
  const [m] = await plan(page); await page.evaluate(([i, d]) => { PS.go(i, d); }, m); await page.waitForTimeout(60); await page.$eval('#rs', b => b.click()); await page.waitForTimeout(1200);
  ok(await page.textContent('#mv') === '0', 'すべっている間の「さいしょから」が、止まってから効く');
  for (let k = 0; k < 3; k++) { const p = await plan(page); await page.click('#hb'); await page.waitForTimeout(500); await go(page, ...p[0]); await page.waitForTimeout(500); }
  ok(await page.textContent('#hn') === '0', 'ヒントを3回使った'); await page.click('#hb'); await page.waitForTimeout(400);
  const t = await page.evaluate(() => { const e = document.querySelector('.hintmsg.top'), r = e?.getBoundingClientRect(), b = document.getElementById('rs').getBoundingClientRect(); return e && { s: e.textContent, clear: r.bottom < b.top, in: r.left >= 0 && r.right <= innerWidth }; });
  ok(t && /さいしょから.*3回/.test(t.s) && t.clear && t.in, `ヒントが0のとき ${JSON.stringify(t)}`);
  await page.click('#rs'); await page.waitForTimeout(400); ok(await page.textContent('#hn') === '3', '「さいしょから」でヒントが3回にもどる'); ok(!errors.length, 'エラーなし ' + (errors[0] || '')); await ctx.close();
});
await job('back', async () => {
  const { ctx, page } = await open({ tut: true, timezoneId: 'Asia/Tokyo' }); await page.clock.install({ time: new Date('2027-01-13T10:00:00+09:00') });
  await ctx.addInitScript(([k]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ first: '20270112', tut: 1, tut2: { pic: 1 }, stars: { s07: 3, s08: 1 }, near: { id: 's08', day: '20270112', k: 2 } })); }, [SAVE_KEY]);
  await page.goto(srv.url + '?nosw'); await ready(page); await page.waitForFunction(() => !document.getElementById('noteCard').hidden, null, { timeout: 5000 });
  ok(/おかえり/.test(await page.textContent('#ncT')) && !!await page.$('#ncBody .ncget'), 'べつの日: 手紙とかばんが1枚のカードに'); await page.waitForTimeout(300); await tap(page, '#ncYes'); await page.waitForTimeout(600);
  ok(await page.$eval('#noteCard', e => e.hidden) && /STAGE 3/.test(await page.textContent('#play')), '閉じたら、すぐ「つづきから STAGE 3」'); await tap(page, '#play'); await page.waitForTimeout(400); ok(await page.textContent('#lvn') === '3', '開いてから2タップで続きの面'); await ctx.close();
});
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}/${n}\n  ${fails.join('\n  ')}` : `\nはじめての人の動線 OK（${n}件）`); process.exit(fails.length ? 1 : 0);
