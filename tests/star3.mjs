// CI: 1面の目印・いま★いくつ・★3チャレンジ（v1.8.0、オーナー 2026-12-30）
//   goal   1面: 「ゴール」の札とおうちの光、はしまで すべるお手本。1手動かすと「ぶつかるまで 止まらないよ」。おうちに入ると札が消える。2面からは出ない
//   star   手数の表の★: 最短まで3つ、こえると2つになって「さいしょから」が光る、「もどす」でもどる。★3のクリアは PERFECT!、★2は出ない。★1は「あとn手 みじかくすると ★★」
//   c3     ホームの「★3チャレンジ」: まだの面だけ・面の数・じゅんばんに進む・ぜんぶ終わるとホームへ・ホームに出たらふつうの「つぎへ」にもどる
//   node tests/star3.mjs [goal|star|c3]
import { readFileSync } from 'node:fs';
import { serve, launch, SAVE_KEY } from './lib.mjs';
const ALL = JSON.parse(readFileSync(new URL('../stages/stages.json', import.meta.url))).stages;
const only = process.argv[2] || '', fails = []; let n = 0;
const ok = (c, m) => { n++; if (!c) fails.push(m); console.log(`${c ? 'ok' : 'NG'}  ${m}`); };
const srv = await serve(), { browser, open } = await launch();
const ready = p => p.waitForFunction(() => window.PS && PS.STAGES.length);
const hid = (p, s) => p.$eval(s, e => e.hidden || !e.getBoundingClientRect().height);
const plan = p => p.evaluate(() => (PS.E.solveState(PS.E.clone(PS.s)) || []).map(m => [m.id, m.dir]));
const go = async (p, id, dir) => { const m = await p.textContent('#mv'); await p.evaluate(([i, d]) => { PS.go(i, d); }, [id, dir]); await p.waitForFunction(m => document.getElementById('mv').textContent !== m || !document.getElementById('over').hidden, m, { timeout: 4000 }); await p.waitForTimeout(500); };
const clear = async p => { for (const m of await plan(p)) await go(p, ...m); await p.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }); await p.waitForTimeout(400); };
// むだな1手（帰らない・そのあとも解ける手）
const waste = async p => { const m = await p.evaluate(() => { for (const q of PS.s.pens) for (const d of ['up', 'down', 'left', 'right']) { if (q.home) continue; const t = PS.E.clone(PS.s), r = PS.E.slide(t, q.id, d); if (r && !r.home && !r.fall && PS.E.solveState(PS.E.clone(t))) return [q.id, d]; } }); await go(p, ...m); };
const over = async p => { while (await p.evaluate(() => PS.s.moves <= PS.s.opt)) await waste(p); };
const job = async (k, f) => { if (only && only !== k) return; try { await f(); } catch (e) { ok(false, `${k} 例外: ${e.message.split('\n')[0]}`); } };
const boot = async (size, stars) => {
  const e = await open({ viewport: { width: size[0], height: size[1] } });
  if (stars) await e.ctx.addInitScript(([k, stars]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ first: '20270101', tut: 1, tut2: { all: 1 }, chMig: 1, note: { day: 1, sneak: 1 }, stars })); }, [SAVE_KEY, stars]);
  await e.page.goto(srv.url + '?nosw'); await ready(e.page); await e.page.waitForTimeout(300); return e;
};

await Promise.all([
  job('goal', async () => {
    for (const size of [[320, 504], [360, 460], [390, 753]]) {
      const { ctx, page, errors } = await boot(size), w = size.join('x');
      await page.$eval('#play', e => e.click()); await page.waitForTimeout(900);
      const g = await page.evaluate(() => { const r = e => document.querySelector(e)?.getBoundingClientRect(), t = r('.goaltag b'), c = r('.cell.goal'); return t && c && { in: t.left >= 0 && t.right <= innerWidth, dx: Math.abs((t.left + t.right) / 2 - (c.left + c.right) / 2), gap: c.top - t.bottom, nest: document.querySelector('.cell.goal').dataset.c, pen: document.querySelector('#board .pg').dataset.c }; });
      ok(g && g.in && g.dx < 3 && g.gap > -4 && g.gap < 24 && g.nest === g.pen, `${w} 「ゴール」の札が、同じ色のおうちの真上にある ${JSON.stringify(g)}`);
      let far = 0; for (let k = 0; k < 16; k++) { far = Math.max(far, await page.evaluate(() => { const a = document.querySelector('.otehon.slide')?.getBoundingClientRect(), b = document.querySelector('#board .pg:not(.otehon)').getBoundingClientRect(); return a ? (a.left - b.left) / b.width : 0; })); await page.waitForTimeout(170); }
      ok(far > 3.5, `${w} お手本のペンギンが はしまで すべる（${far.toFixed(1)}マス）`);
      const [m, m2] = await plan(page); await go(page, ...m);
      ok(/ぶつかるまで 止まらないよ/.test(await page.textContent('#bRule')) && !await page.$('.otehon') && !!await page.$('.goaltag'), `${w} 1手動かすと、ことばでも教える。お手本は消え、札は残る`);
      await go(page, ...m2); await page.waitForTimeout(300); ok(!await page.$('.goaltag') && !await page.$('.cell.goal'), `${w} おうちに入ると札が消える`);
      await page.evaluate(() => PS.start(1)); await page.waitForTimeout(500); ok(!await page.$('.goaltag') && !await page.$('.otehon'), `${w} 2面には出ない`);
      ok(!errors.length, `${w} エラーなし ${errors[0] || ''}`); await ctx.close();
    }
  }),
  job('star', async () => {
    const { ctx, page, errors } = await boot([390, 753]);
    const st = () => page.evaluate(() => [document.querySelectorAll('#mSt i.on').length, document.getElementById('rs').classList.contains('glow')].join());
    await page.evaluate(() => PS.start(2)); await page.waitForTimeout(400); ok(await st() === '3,false', 'はじめは★3つ');
    await over(page); ok(await st() === '2,true', '最短をこえると★2つになり「さいしょから」が光る ' + await st());
    await page.click('#ud'); await page.waitForTimeout(300); ok(await st() === '3,false', '「もどす」で★がもどる');
    await over(page); await page.click('#rs'); await page.waitForTimeout(400); ok(await st() === '3,false', '「さいしょから」で★3つにもどる');
    await over(page); await clear(page); const s2 = await page.evaluate(() => [document.getElementById('over').classList.contains('s3'), document.getElementById('o3tip').hidden, document.querySelectorAll('#ost i.on').length, document.getElementById('o3').textContent].join());
    ok(/^false,false,(2,.*みじかくできるよ → ★★★|1,.*みじかくすると ★★)$/.test(s2), '★3でない: 金色にしない・つぎの★までの手数・はじめての1回だけ「あとで ホームで」 ' + s2);
    await page.$eval('#oRetry', e => e.click()); await page.waitForTimeout(600); await over(page); await clear(page); ok(await hid(page, '#o3tip'), '「あとで ホームで」は2回目は出ない');
    await page.$eval('#oRetry', e => e.click()); await page.waitForTimeout(600); await clear(page);
    ok(await page.evaluate(() => document.getElementById('over').classList.contains('s3') && getComputedStyle(document.querySelector('#over h2'), '::before').content.includes('PERFECT')), '★3は PERFECT!');
    // ★2（最短+1〜3手）: 「あとn手 みじかくできるよ → ★★★」（この検査でまだ遊んでいない5面で。2回目からは「わかれ道」の文に変わるため）
    await page.evaluate(() => PS.start(4)); await page.waitForTimeout(600);
    const w2 = await page.evaluate(() => { const E = PS.E, s = PS.s; for (const q of s.pens) for (const d of ['up', 'down', 'left', 'right']) { if (q.home) continue; const t = E.clone(s), r = E.slide(t, q.id, d); if (!r || r.home || r.fall) continue; const k = E.solveState(E.clone(t)); if (k && 1 + k.length > s.opt && 1 + k.length <= s.opt + 3) return [q.id, d]; } });
    if (w2) { await go(page, ...w2); await clear(page); const t2 = await page.evaluate(() => [document.querySelectorAll('#ost i.on').length, PS.s.moves - PS.s.opt, document.getElementById('o3').textContent].join()); ok(/^2,(\d+),あと\1手 みじかくできるよ → ★★★/.test(t2), '★2: 「あとn手 みじかくできるよ → ★★★」 ' + t2); }
    else ok(false, '★2になる寄り道が5面にない（検査の面を変える）');
    // ★1（最短+4手から）: 遠い★3より先に、★2までの手数を見せる（★2 = 最短+3手まで。v1.9.0）
    await page.evaluate(() => PS.start(3)); await page.waitForTimeout(600);
    while (await page.evaluate(() => PS.s.moves <= PS.s.opt + 3)) await waste(page);
    await clear(page);
    const s1 = await page.evaluate(() => [document.querySelectorAll('#ost i.on').length, PS.s.moves - PS.s.opt - 3, document.getElementById('o3').textContent].join());
    ok(/^1,(\d+),あと\1手 みじかくすると ★★$/.test(s1), '★1: 「あとn手 みじかくすると ★★」 ' + s1);
    ok(!errors.length, 'star エラーなし ' + (errors[0] || '')); await ctx.close();
  }),
  job('c3', async () => {
    const stars = { s07: 3, s08: 2, s01: 1, s09: 3 };
    const { ctx, page, errors } = await boot([390, 753], stars);
    ok(!await hid(page, '#c3btn') && await page.textContent('#c3n') === 'あと2面', 'ホームに「★3チャレンジ あと2面」');
    await page.click('#c3btn'); ok((await page.$$eval('#c3Grid button', a => a.map(b => b.dataset.i))).join() === '1,2', '★3でない面だけならぶ');
    await page.click('#c3Close'); ok(await hid(page, '#c3Sheet'), 'とじる');
    await page.click('#c3btn'); await page.click('#c3Grid button:nth-child(2)'); await page.waitForTimeout(500); ok(await page.textContent('#lvn') === '3', '押した面が始まる');
    await over(page); await clear(page); ok(/あと1面/.test(await page.textContent('#oNext')), '★3をのがしても、つぎの面へ進める');
    for (const w of [320, 340, 390]) { await page.setViewportSize({ width: w, height: 640 }); await page.waitForTimeout(200); ok(await page.evaluate(() => { const b = document.getElementById('oNext'); return b.scrollWidth <= b.clientWidth && b.getClientRects()[0].height < 75; }), `${w} 「つぎの ★3へ」がボタンに収まる`); }
    await page.setViewportSize({ width: 390, height: 753 });
    await page.click('#oNext'); await page.waitForTimeout(600); ok(await page.textContent('#lvn') === '2', '4面（★3ずみ）をとばして、のこりの2面へ');
    await clear(page); await page.click('#oNext'); await page.waitForTimeout(600); ok(await page.textContent('#lvn') === '3', 'のがした3面にもどる');
    await clear(page); ok(await page.textContent('#oNext') === 'ホームへ' && /ぜんぶ たっせい/.test(await page.textContent('#oNx')), 'ぜんぶ★3で「たっせい」');
    await page.click('#oNext'); await page.waitForTimeout(600); ok(!await hid(page, '#title') && await hid(page, '#c3btn'), 'ホームにもどり、ボタンは消える');
    await page.evaluate(() => PS.start(1)); await page.waitForTimeout(500); await clear(page); ok(await page.textContent('#oNext') === 'つぎへ', 'チャレンジのあとは、ふつうの「つぎへ」');
    ok(!errors.length, 'c3 エラーなし ' + (errors[0] || '')); await ctx.close();
  }),
  job('c3', async () => { // たくさんあるときも、一覧がはみ出さない
    for (const size of [[320, 504], [360, 460], [390, 753]]) {
      const w = size.join('x'), f = await boot(size); ok(await hid(f.page, '#c3btn'), `${w} はじめての人には出さない`); await f.ctx.close();
      const { ctx, page } = await boot(size, Object.fromEntries(ALL.slice(0, 120).map(s => [s.id, 2])));
      const b = await page.evaluate(() => { const t = document.getElementById('title'), r = e => document.getElementById(e).getBoundingClientRect(), a = r('pick'), c = r('c3btn'); return { fit: t.scrollHeight <= t.clientHeight, row: Math.abs(a.top - c.top) < 2 && a.right < c.left, cut: ['pick', 'c3btn'].some(i => { const e = document.getElementById(i); return e.scrollWidth > e.clientWidth; }) }; });
      ok(b.fit && b.row && !b.cut, `${w} ホームは1画面・2つのボタンが横にならぶ ${JSON.stringify(b)}`);
      await page.$eval('#c3btn', e => e.click()); await page.waitForTimeout(300);
      const s = await page.evaluate(() => { const c = document.querySelector('#c3Sheet .card').getBoundingClientRect(), g = document.getElementById('c3Go').getBoundingClientRect(), x = document.getElementById('c3Close').getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight && g.bottom <= innerHeight && x.bottom <= c.bottom + 1; });
      ok(s, `${w} 120面あっても一覧とボタンが画面の中`); await ctx.close();
    }
  }),
]);
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件（${n}件中）:\n  ${fails.join('\n  ')}` : `\n1面の目印・★3 OK（${n}件）`);
process.exit(fails.length ? 1 : 0);
