// 海（ドボン）の面が始める前に分かるか（加藤さん 2026-12-27）:
//  ・海の面だけ、赤い注意の帯と下の1行・海と割れた氷が出る（カベの面には出ない）
//  ・お手本（うすいペンギンが落ちてみせる）は手数を増やさず、はじめの3回だけ。盤にさわると消えて、そのまま1手動かせる
import { serve, launch, step, SAVE_KEY } from './lib.mjs';
const srv = await serve(), { browser, open } = await launch();
const bad = [], ok = (c, m) => { console.log(c ? 'OK  ' : 'NG  ', m); if (!c) bad.push(m); };
const DEMO = '#board .otehon';
const { page, errors } = await open({ tut: true });
await page.addInitScript(([k]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ v: 1, stars: {}, tut2: { all: 1 }, door: { 2: 1 } })); }, [SAVE_KEY]);
await page.goto(srv.url); await page.waitForFunction(() => window.PS?.STAGES?.length);
const sea = await page.evaluate(() => PS.STAGES.findIndex(s => s.edge === 'sea')), wall = await page.evaluate(() => PS.STAGES.findIndex((s, i) => i > 9 && s.edge !== 'sea'));
const start = i => page.evaluate(i => PS.start(i), i);
const look = () => page.evaluate(() => ({ rule: document.querySelector('#bRule').classList.contains('sea'), hint: document.querySelector('#hint').classList.contains('sea'), frame: !!document.querySelector('#board .slab') && document.querySelector('#seaBg').getBoundingClientRect().height > 100 }));
await start(wall); await page.waitForTimeout(1500);
let v = await look(); ok(!v.rule && !v.hint && !v.frame && !(await page.$(DEMO)), 'カベの面には海の注意もお手本も出ない');
await start(sea); v = await look(); ok(v.rule && v.hint && v.frame, '海の面に注意の帯・下の1行・海と割れた氷が出る');
await page.waitForSelector(DEMO, { timeout: 5000 }); ok(true, '1回目: お手本が出る');
await page.waitForFunction(q => !document.querySelector(q), DEMO, { timeout: 5000 });
ok(await page.textContent('#mv') === '0', 'お手本では手数が増えない');
await start(sea); await page.waitForSelector(DEMO, { timeout: 5000 });
const m = await page.evaluate(() => { const s = PS.s, D = ['up', 'down', 'left', 'right']; return { n: s.pens.length, D }; });
let moved = false; for (let id = 1; id <= m.n && !moved; id++) for (const d of m.D) if (await step(page, id, d, 1500)) { moved = true; break; }
ok(moved && !(await page.$(DEMO)), '2回目: 途中でさわると消えて、そのまま動かせる');
await page.waitForTimeout(2000); await start(sea); ok(!!await page.waitForSelector(DEMO, { timeout: 5000 }).catch(() => null), '3回目も出る');
await page.waitForTimeout(3000); await start(sea); await page.waitForTimeout(2000); ok(!(await page.$(DEMO)) && await page.evaluate(k => JSON.parse(localStorage.getItem(k)).seaDemo, SAVE_KEY) === 3, '4回目からは出ない');
ok(!errors.length, 'エラーなし ' + errors.join());
await browser.close(); srv.close();
if (bad.length) { console.error(`\n${bad.length}件 NG`); process.exit(1); }
