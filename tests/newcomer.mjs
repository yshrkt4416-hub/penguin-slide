// CI: はじめて来た人の動線（v1.7.0、加藤さん 2026-12-30「新しいユーザーの動線をとにかく大事に」）
//   home   読みこみ中とあとで「あそぶ」の場所が動かない（4px まで）・スクロールなし／読みこみ中に押した「あそぶ」が効く／お手本を押しても始まる／ふりかえりを出さない
//   finger 1面の指のお手本は、タップしただけなら少しおいてまた出る
//   clear  1〜4面のクリア画面に 村のあかり・この章の★・コインを出さない（5面から出る）。解けた盤が見える。1ぴきの面で「順番を変えて」と言わない
//   gate   次の章が★で閉じているとき: あと何★かを大きく出し、「つぎへ」が★をふやしやすい面へ。足りた瞬間に「ひらいたよ！」と出て章へ進む。クリア画面の家ボタンが効く
//   play   すべっている間の「さいしょから」が効く／ヒントが0のとき「さいしょから」で3回にもどると教え、ボタンにかぶらない
//   back   べつの日の最初のカードは1枚。閉じたら「つづきから」のホーム
//   node tests/newcomer.mjs [home|finger|clear|gate|play|back]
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
    ok(await page.waitForFunction(() => !document.getElementById('game').hidden, null, { timeout: 6000 }).then(() => true, () => false), '読みこみ中に押した「あそぶ」で、終わりしだい1面が始まる');
    await page.waitForTimeout(500); await page.$eval('#gHome', b => b.click()); await page.waitForTimeout(400); ok(!await page.$eval('#play', e => /early|wait/.test(e.className)), 'そのあとホームにもどると、くるくるは残らない'); await ctx.close(); }
  { const { ctx, page } = await open(); await page.goto(srv.url + '?nosw'); await ready(page); await page.waitForTimeout(300); await tap(page, '#picCard'); await page.waitForTimeout(300);
    ok(await page.$eval('#game', e => !e.hidden), 'お手本を押しても1面が始まる'); await ctx.close(); }
});
await job('finger', async () => {
  for (const [w, h] of [[320, 568], [360, 560], [390, 753]]) { const { ctx, page } = await open({ viewport: { width: w, height: h } }); await page.goto(srv.url + '?nosw'); await ready(page); await page.evaluate(() => PS.start(2)); await page.waitForTimeout(900);
    await page.evaluate(() => document.querySelector('#hb, #hintBtn, .hintb')?.click()); await page.waitForSelector('.hintmsg', { timeout: 8000 }); await page.waitForTimeout(300);
    const g = await page.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), c = [...document.querySelectorAll('#grid .cell')].pop().getBoundingClientRect(); return { m: r('.hintmsg').bottom, t: r('.hintmsg').top, b: r('#rs').top, c: c.bottom }; });
    ok(g.m <= g.b && g.t >= g.c, `${w}x${h} ヒントの吹き出しがボタンにもマスにもかぶらない ${JSON.stringify(g)}`); await ctx.close(); }
  { const { ctx, page } = await open(); await page.goto(srv.url + '?nosw'); await ready(page); await page.waitForTimeout(300); const r = await rect(page, '#picCard');
    await page.mouse.move(r.l + 40, r.t + 30); await page.mouse.down(); await page.mouse.move(r.l + 100, r.t + 32, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(400);
    ok(await page.$eval('#game', e => !e.hidden), 'ホームのお手本をまねてスワイプしても1面が始まる'); await ctx.close(); }
  for (const [w, h] of [[320, 568], [360, 560]]) { const { ctx, page } = await open({ viewport: { width: w, height: h } }); await page.goto(srv.url + '?nosw'); await ready(page); await tap(page, '#play'); await page.waitForTimeout(900);
    const d = async () => page.evaluate(() => { const f = document.querySelector('.finger'), p = document.querySelector('#board .pg'); return Math.hypot(parseFloat(f.style.left) - parseFloat(p.style.left), parseFloat(f.style.top) - parseFloat(p.style.top)); });
    const a = await d(); await page.setViewportSize({ width: w, height: h - 60 }); await page.waitForTimeout(400); const b = await d(); ok(a < 1 && b < 1, `${w}x${h} 指のお手本がペンギンの上から始まる（高さが変わっても） ${a} ${b}`); await ctx.close(); }
  { const { ctx, page } = await open(); await page.goto(srv.url + '?nosw'); await ready(page); await page.evaluate(() => PS.start(3)); await page.waitForTimeout(500);
    const ids = await page.evaluate(() => PS.s.pens.map(p => p.id)); let m = await page.evaluate(() => { for (const d of ['up', 'down', 'left', 'right']) { const t = PS.E.clone(PS.s); const r = PS.E.slide(t, PS.s.pens[0].id, d); if (r && !r.home) return d; } }); await swipe(page, ids[0], m); await page.waitForTimeout(700);
    const o = await page.evaluate(() => { const s = PS.s, b = s.pens[1], at = [...document.querySelectorAll('#board .pg')][1].getBoundingClientRect(), d = ['up', 'down', 'left', 'right'].find(d => { const r = PS.E.slide(PS.E.clone(s), b.id, d); return r; }); return { x: at.left + at.width / 2, y: at.top + at.height / 2, w: at.width, d, r: b.r, j: b.j }; });
    const V = { up: [0, -60], down: [0, 60], left: [-60, 0], right: [60, 0] }[o.d], x = o.x - o.w * .75, y = o.y; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + V[0], y + V[1], { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(800);
    ok(await page.evaluate(o => PS.s.pens[1].r !== o.r || PS.s.pens[1].j !== o.j || PS.s.pens[1].home, o), '2ひきの面: 指の近くにいる子が動く（前に動かした子ではなく）'); await ctx.close(); }
  const { ctx, page } = await open(); await page.goto(srv.url + '?nosw'); await ready(page); await tap(page, '#play'); await page.waitForTimeout(600);
  ok(!!await page.$('.finger'), '1面: 指のお手本が出る'); await tap(page, '#board .pg'); await page.waitForTimeout(100); ok(!await page.$('.finger'), 'さわると消える');
  await page.waitForTimeout(2600); ok(!!await page.$('.finger') && !!await page.$('.arw.on'), 'まだ動かしていなければ、また出る（出した矢印はそのまま）');
  await page.click('#hb'); await page.waitForTimeout(400); await tap(page, '#hb'); await page.waitForTimeout(2600); ok(!!await page.$('.arw.hint'), 'ヒントの矢印は、指のお手本に消されない');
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
await job('gate', async () => {
  for (const [w, h] of [[320, 568], [360, 560], [390, 753]]) for (const c of [1, 2]) {
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h } });
    await ctx.addInitScript(([k, c]) => { window.__c = c; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ first: '20270101', tut: 1, tut2: { all: 1 }, chMig: 1, stars: {} })); }, [SAVE_KEY, c]);
    await page.goto(srv.url + '?nosw'); await ready(page);
    await page.evaluate(c => { const st = PS.save.stars; PS.STAGES.slice(0, c * 10 - 1).forEach((x, i) => { st[x.id] = c === 2 && i < 10 ? 3 : 1; }); if (c === 2) PS.save.chOpen = { 2: 1 }; }, c); // その章はぜんぶ★1
    const last = c * 10 - 1; await page.evaluate(i => PS.start(i), last); await page.waitForTimeout(500);
    await clear(page); // 最後の面は★3 → ★9+3
    const need = [0, 0, 12, 13][c + 1], left = need - 12;
    const o = await page.evaluate(() => { const v = id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return e.hidden || !r.height ? '' : e.textContent; }, n = document.getElementById('oNx'), b = document.getElementById('oNext'); return { nx: v('oNx'), next: v('oNext'), pre: !!document.querySelector('.nextch'), cut: n.scrollWidth > n.clientWidth || b.scrollWidth > b.clientWidth }; });
    if (left <= 0) ok(!o.nx && o.next === 'つぎへ', `${w}x${h} 第${c}章: ★12で足りて、そのまま次の章へ ${JSON.stringify(o)}`);
    else {
      ok(o.nx.includes(`あと★${left}`) && /STAGE \d+ で ★をふやす/.test(o.next) && !o.pre && !o.cut, `${w}x${h} 第${c}章: あと何★と、★をふやす面を出す ${JSON.stringify(o)}`);
      await page.screenshot({ path: new URL(`../test-results/newcomer-gate-${w}.png`, import.meta.url).pathname }).catch(() => {});
      await tap(page, '#oNext'); await page.waitForTimeout(600); const lv = +await page.textContent('#lvn'); ok(lv > (c - 1) * 10 && lv < c * 10, `${w}x${h} 押すと、その章のやさしい面（${lv}面）がすぐ始まる`);
      await clear(page); const q = await page.evaluate(() => ({ t: document.querySelector('.nextch')?.textContent, next: document.getElementById('oNext').textContent }));
      ok(/ひらいたよ/.test(q.t || '') && q.next === `第${c + 1}章へ`, `${w}x${h} ★が足りた瞬間に知らせる ${JSON.stringify(q)}`);
      await tap(page, '#oNext'); await page.waitForTimeout(600); ok(await page.textContent('#lvn') === String(c * 10 + 1), `${w}x${h} 「つぎへ」で新しい章の1面目へ`);
      await clear(page); await tap(page, '#gHome'); await page.waitForTimeout(400); ok(await page.$eval('#title', e => !e.hidden), `${w}x${h} クリア画面の家ボタンでホームへ`);
    }
    ok(!errors.length, `${w}x${h} エラーなし ${errors[0] || ''}`); await ctx.close();
  }
});
await job('gate', async () => { // ★不足で10面をクリアした人の「STAGE n で ★をふやす」は、ちょい見せカードをはさまず、すぐその面へ
  const { ctx, page } = await open({ tut: true, viewport: { width: 390, height: 753 } });
  await ctx.addInitScript(k => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ first: '20270101', tut: 1, tut2: { all: 1, pic: 1 }, chMig: 1, stars: {} })); }, SAVE_KEY);
  await page.goto(srv.url + '?nosw'); await ready(page); await page.evaluate(() => { PS.STAGES.slice(0, 9).forEach(x => { PS.save.stars[x.id] = 1; }); PS.start(9); }); await page.waitForTimeout(500);
  await page.evaluate(() => { const E = PS.E, n = E.solveState(E.clone(PS.s)).length; for (const p of PS.s.pens) for (const d of ['up', 'down', 'left', 'right']) { const t = E.clone(PS.s), r = E.slide(t, p.id, d); if (r && (E.solveState(t) || []).length >= n) { PS.go(p.id, d); return; } } }); await page.waitForTimeout(900); // 1手より道 → ★2まで
  await clear(page); await page.waitForTimeout(1500);
  const t = await page.textContent('#oNext'); await page.evaluate(() => document.getElementById('oNext').click()); await page.waitForTimeout(900);
  const q = await page.evaluate(() => ({ lv: +document.getElementById('lvn').textContent, note: !document.getElementById('noteCard').hidden, over: !document.getElementById('over').hidden }));
  ok(/ふやす/.test(t) && !q.note && !q.over && q.lv < 10, `★不足の10面クリア → すぐ★をふやす面 ${t} ${JSON.stringify(q)}`); await ctx.close();
});
await job('gate', async () => { // ★をふやす面が同じ2つの往復にならない（2回だめなら次の面へ）／先の面のリンクから来た人は、まだの面へもどる
  const { ctx, page } = await open({ viewport: { width: 390, height: 753 } });
  await ctx.addInitScript(k => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ first: '20270101', tut: 1, tut2: { all: 1 }, chMig: 1, stars: {} })); }, SAVE_KEY);
  await page.goto(srv.url + '?nosw'); await ready(page);
  await page.evaluate(() => { PS.STAGES.slice(0, 10).forEach(x => { PS.save.stars[x.id] = 1; }); }); const seen = new Set();
  for (let k = 0; k < 6; k++) { await page.evaluate(() => { document.querySelector('#gHome').click(); }); await page.evaluate(() => document.getElementById('play').click()); await page.waitForTimeout(80); const id = await page.evaluate(() => { const c = PS.cur.id; (PS.save.miss ||= {})[c] = (PS.save.miss[c] || 0) + 1; return c; }); seen.add(id); }
  ok(seen.size === 3, `★をあつめる: 6回で3つの面をすすめる（${[...seen]}）`);
  await page.evaluate(() => { const S = PS.STAGES.slice(0, 10), m = [...S].sort((a, b) => a.opt - b.opt)[0]; PS.save.miss = {}; S.forEach(x => { PS.save.stars[x.id] = 1; }); PS.save.stars[m.id] = 2; document.querySelector('#gHome').click(); }); await page.evaluate(() => document.getElementById('play').click()); await page.waitForTimeout(300);
  ok(await page.evaluate(() => PS.save.stars[PS.cur.id]) === 1, '★をあつめる: ★2の面より、★1の面（ふやしやすい）を先にすすめる'); await ctx.close();
  const q = await open(); await q.page.goto(srv.url + '?nosw&st=s21'); await ready(q.page); await q.page.waitForTimeout(500); await clear(q.page);
  ok(!/ふやす/.test(await q.page.textContent('#oNext')), `リンクから先の面をクリアした人に「★をふやす」を出さない（${await q.page.textContent('#oNext')}）`); await q.ctx.close();
});
await job('play', async () => { // 「ホームへ」「えらぶ」「はい」の二度押しで、次の画面のボタンまで押さない（0.5秒たてば押せる）
  for (const [w, h] of [[360, 560], [390, 753]]) for (const [a, b, to] of [['#gBack', '#gmLeave', 'select'], ['#gBack', '#gmHome', 'title'], ['#gHome', '#ghYes', 'title']]) {
    const { ctx, page } = await open({ viewport: { width: w, height: h } });
    await ctx.addInitScript(k => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ first: '20270101', tut: 1, tut2: { all: 1, pic: 1 }, chMig: 1, stars: { s01: 3, s02: 3, s03: 3 } })); }, SAVE_KEY);
    await page.goto(srv.url + '?nosw'); await ready(page); await page.evaluate(() => PS.start(2)); await page.waitForTimeout(500);
    const [m] = await plan(page); await go(page, ...m); await page.waitForTimeout(900); await tap(page, a); await page.waitForTimeout(500);
    const r = await rect(page, b), x = (r.l + r.r) / 2, y = (r.t + r.b) / 2; await page.touchscreen.tap(x, y); await page.waitForTimeout(110); await page.touchscreen.tap(x, y); await page.waitForTimeout(700);
    const on = await page.evaluate(() => ['title', 'select', 'game', 'shop', 'badges'].filter(i => !document.getElementById(i).hidden).join()); ok(on === to, `${w}x${h} ${b} の二度押し → ${on}`);
    if (to === 'title') { await tap(page, '#play'); await page.waitForTimeout(500); ok(await page.$eval('#game', e => !e.hidden), `${w}x${h} そのあとは、ふつうに押せる`); }
    await ctx.close();
  }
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
