// ★で完成していくドット絵（js/pics.js、加藤さん 2026-12-27）の検査。
//   ・データ: 16枚とも 48×48・使う★の合計が本編の★の最大と同じ・かけらが全部のドットを1回ずつ埋める・称号の枚数が絵の枚数をこえない
//   ・はじめてのホーム: 「あそぶ」を指す吹き出しが画面の中・ほかの所を押すと閉じる・指の絵は残る
//   ・前から遊んでいる人: ★・コイン・着せかえ・メダルがそのまま、★の数だけ絵ができている
//   ・コレクション: 絵とメダルのタブ、絵を大きく見る、「★を あつめにいく」
//   ・クリア画面: ★がふえたら絵の1行、完成したら完成の文（10面までは全画面の演出なし、こえたら演出 → 称号）
//   node tests/pics.mjs
import { readFileSync } from 'node:fs';
import { PICS, TITLES, N, pieces, at, dots } from '../js/pics.js';
import { serve, launch, SAVE_KEY } from './lib.mjs';

const { stages } = JSON.parse(readFileSync(new URL('../stages/stages.json', import.meta.url)));
const fails = []; let count = 0;
const ok = (c, msg) => { count++; if (!c) fails.push(msg); console.log(`${c ? 'ok' : 'NG'}  ${msg}`); };

ok(PICS.every((p, i) => dots(i).length === N * N && dots(i).every(c => /^#[0-9a-f]{6}$/.test(c))), `どの絵も ${N}×${N}`);
ok(PICS.reduce((a, p) => a + p.need, 0) === stages.length * 3, `絵に要る★の合計 = 本編の★の最大（${stages.length * 3}）`);
ok(PICS.every((p, i) => { const c = pieces(i).flat(); return pieces(i).length === p.need && c.length === N * N && new Set(c).size === N * N && pieces(i).every(x => x.length); }), 'かけらは★の数だけあり、全部のドットを1回ずつ埋める');
ok(PICS.every((p, i) => { const n = pieces(i).map(x => x.length), m = N * N / p.need; return Math.min(...n) > m * .4 && Math.max(...n) < m * 1.8; }), 'かけらの大きさは、だいたいそろっている');
ok(PICS.every((p, i) => !i || p.need >= PICS[i - 1].need), '絵に要る★は、あとの絵ほど多い');
ok(TITLES.at(-1).n === PICS.length, 'さいごの称号は、絵が全部できたとき');
ok(at(0).i === 0 && at(11).have === 11 && at(12).done === 1 && at(12).have === 0 && at(900).done === PICS.length, '★の数 → 絵の進み具合');

const srv = await serve(), { browser, open } = await launch();
const starsN = n => Object.fromEntries(stages.slice(0, n).map(s => [s.id, 3]));
const seed = async (page, sv) => { await page.goto(srv.url + 'tests/none'); await page.evaluate(([k, sv]) => { sessionStorage.clear(); localStorage.clear(); if (sv) localStorage.setItem(k, JSON.stringify(sv)); }, [SAVE_KEY, sv]); await page.goto(srv.url + '?nosw', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.PS?.STAGES?.length); await page.evaluate(() => document.fonts.ready); };
const old = n => ({ tut: 1, tut2: { all: 1 }, first: '20261201', nohintMig: 1, chMig: 1, dailyOpen: 1, mail: { got: '20261202' }, badges: Object.fromEntries(['first', 'nohint10', 'star30', 'ch1', 'clear30', 'ch4', 'fish5', 'ch8', 'ch9', 'wear3'].map(k => [k, 1])), coins: { free: 70, paid: 5 }, own: { hat: 1 }, wear: 'hat', stars: starsN(n) });
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });

try {
  // はじめてのホーム
  for (const [w, h] of [[320, 504], [360, 460], [390, 753]]) {
    const { ctx, page, errors } = await open({ tut: true, viewport: { width: w, height: h } });
    await seed(page, null); await page.waitForSelector('.coach', { timeout: 5000 }); await page.waitForTimeout(400);
    const b = await box(page, '.cm-box'), r = await box(page, '.cm-ring'), p = await box(page, '#play');
    ok(b.x >= 0 && b.y >= 0 && b.r <= w && b.b <= h && (b.b <= r.y + 2 || b.y >= r.b - 2), `${w}x${h} はじめて: 吹き出しが画面の中で、「あそぶ」にかぶらない`);
    ok(Math.abs(r.cx - p.cx) < 3 && Math.abs(r.cy - p.cy) < 3, `${w}x${h} はじめて: 丸が「あそぶ」を囲む`);
    await page.setViewportSize({ width: w, height: h + 30 }); await page.waitForTimeout(700); const r2 = await box(page, '.cm-ring'), p2 = await box(page, '#play');
    ok(Math.abs(r2.cy - p2.cy) < 3, `${w}x${h} はじめて: 画面の高さが変わっても、丸がついてくる`);
    await page.mouse.click(8, 8); await page.waitForTimeout(300);
    ok(!await page.$('.coach') && await page.$eval('#title', e => !e.hidden) && !!await page.$('#play .pfing'), `${w}x${h} はじめて: ほかの所を押すと閉じ、指の絵は残る`);
    ok(!errors.length, `${w}x${h} はじめて: エラーなし ${errors[0] || ''}`);
    await ctx.close();
  }
  // 前から遊んでいる人（40面 = ★120 → 絵は5枚ちょうど）
  {
    const { ctx, page, errors } = await open({ viewport: { width: 390, height: 753 } });
    await seed(page, old(40)); await page.waitForTimeout(900);
    const sv = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE_KEY);
    ok(Object.keys(sv.stars).length === 40 && sv.coins.paid === 5 && sv.coins.free === 70 && sv.own.hat && sv.wear === 'hat' && Object.keys(sv.badges).length === 10, '前から遊んでいる人: ★・コイン・着せかえ・メダルがそのまま');
    ok(/5\/16/.test(await page.textContent('#picCard')) && /★42/.test(await page.textContent('#picCard')) && /ゆきあそび名人/.test(await page.textContent('#picCard')), '前から遊んでいる人: ホームに 5/16・あと★42・称号');
    await page.click('#picCard'); await page.waitForTimeout(300);
    ok(await page.$$eval('.pi.got', e => e.length) === 5 && await page.$$eval('.pi', e => e.length) === PICS.length, 'コレクション: できた絵5枚・ぜんぶで16枚');
    await page.click('.pi.got'); await page.waitForTimeout(300); ok(await page.textContent('#ncT') === PICS[0].name, 'コレクション: 絵を押すと大きく見られる'); await page.click('#ncYes');
    await page.click('#tabBdg'); await page.waitForTimeout(200); ok(await page.$$eval('#bgrid .bi.got', e => e.length) === 10 && !await page.$eval('#bgrid', e => e.hidden) && await page.$eval('#pgal', e => e.hidden), 'コレクション: メダルのタブに、これまでのメダル10個');
    await page.click('#tabPic'); await page.click('.pgo'); await page.waitForTimeout(500); ok(await page.textContent('#lvn') === '41', '「★を あつめにいく」でつぎの面へ');
    ok(!errors.length, '前から遊んでいる人: エラーなし ' + (errors[0] || ''));
    await ctx.close();
  }
  // クリア画面: n 面目をいま最短でクリア（前の面はぜんぶ★3）
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 753 } });
  const clear = async n => {
    await seed(page, old(n - 1)); await page.evaluate(i => PS.start(i), n - 1); await page.waitForTimeout(2400);
    for (const [id, d] of await page.evaluate(() => PS.E.solveState(PS.E.clone(PS.s)).map(m => [m.id, m.dir]))) {
      const mv = await page.textContent('#mv'); await page.evaluate(([i, d]) => { PS.go(i, d); }, [id, d]);
      await page.waitForFunction(m => document.getElementById('mv').textContent !== m || !document.getElementById('over').hidden, mv, { timeout: 5000 }); await page.waitForTimeout(200);
    }
    await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }); await page.waitForTimeout(1500);
    return page.evaluate(() => ({ t: document.getElementById('oPic').hidden ? '' : document.getElementById('oPic').innerText.replace(/\s+/g, ''), cfx: document.querySelector('.cfx-n')?.innerText.replace(/\s+/g, '') || '' }));
  };
  let c = await clear(3); ok(/あと★3$/.test(c.t) && !c.cfx, `3面クリア: 1行で「あと★3」 ${JSON.stringify(c)}`);
  c = await clear(4); ok(c.t.includes(PICS[0].name) && /かんせい/.test(c.t) && !c.cfx, `4面クリア: 1枚目が完成（操作は止めない） ${JSON.stringify(c)}`);
  c = await clear(18); ok(/あったかてぶくろ/.test(c.t) && c.cfx === 'あったかてぶくろ', `18面クリア: 3枚目の完成の演出 ${JSON.stringify(c)}`);
  await page.click('.cfx-ok'); await page.waitForTimeout(400); ok((await page.textContent('.cfx-n')).replace(/\s+/g, '') === TITLES[0].name, 'つづけて、称号の演出');
  await page.click('.cfx-go'); await page.waitForTimeout(400); ok(await page.$eval('#pgal', e => !e.hidden) && /3\/16/.test(await page.textContent('#bdgN')), '演出の「コレクションを見る」で絵のタブへ');
  await clear(18); await page.evaluate(() => { document.querySelectorAll('.cfx-ok').forEach(b => b.click()); }); await page.evaluate(() => PS.start(17)); await page.waitForTimeout(500);
  ok(await page.evaluate(() => PS.save.stars[PS.STAGES[17].id]) === 3, 'もう一度あそんでも★は減らない');
  ok(!errors.length, 'クリア画面: エラーなし ' + (errors[0] || ''));
  await ctx.close();
} catch (e) { ok(false, '例外: ' + e.message.split('\n')[0]); }
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件（${count}件中）:\n  ${fails.join('\n  ')}` : `\n★のドット絵 OK（${count}件）`);
process.exit(fails.length ? 1 : 0);
