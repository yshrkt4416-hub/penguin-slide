// CI: 行き止まりの知らせとヒント（v1.9.0）。本物の画面で見る。
//   1. 31面から先でも、解けなくなった手のすぐあとに「行き止まりかも」と「もどす」の合図が出る。もどすと消える。
//      同じ手をもう一度→また出る。「さいしょから」で消え、同じ手でまた出る。ほかの面に移ると残らない
//   2. 行き止まりの盤面で再読みこみ（つづきから）しても、もどってすぐ知らせる
//   3. 広い盤面（最短さがしが40万状態で打ち切られる。tests/data/deadend-cases.json の印つき）で、解けるのに「行き止まりかも」と出ない。
//      💡を押すと次の一手が出て、ヒントが1回へる（v1.8.0 までは、まちがって「行き止まりかも」と出て、ヒントも出なかった）
//   4. 面のはじめの💡は、最短の道の一手（その手のあと、残りの最短がちょうど1へる）
//   5. 「どこまでも」は今までどおり: 最短+3手をこえるまでは、行き止まりでも知らせない
//   node tests/stuck.mjs   （ONLY=late / resume / wide / best / endless でしぼる）
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, step, SAVE_KEY, ROOT } from './lib.mjs';
const OUT = new URL('../test-results/stuck/', import.meta.url); mkdirSync(OUT, { recursive: true });
const { stages } = JSON.parse(readFileSync(ROOT + 'stages/stages.json'));
const fix = JSON.parse(readFileSync(new URL('./data/deadend-cases.json', import.meta.url), 'utf8'));
const srv = await serve(), { browser, open } = await launch();
const fails = [], ok = (c, m) => { console.log(`${c ? 'OK' : 'NG'}  ${m}`); if (!c) fails.push(m); };
const DIR = ['up', 'down', 'left', 'right'];
const SAVE = { tut: 1, tut2: { all: 1 }, first: '20270110', lastOpen: '20270112', nohintMig: 1, chMig: 1, dailyOpen: 1, badges: {}, coins: { free: 50, paid: 0 }, note: { day: 1, sneak: 1, c3: 1 }, mail: { got: '20270111' },
  stars: Object.fromEntries(stages.slice(0, 60).map(s => [s.id, 3])), door: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 1])), chOpen: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, 1])) };

async function env() {
  const o = await open({ viewport: { width: 390, height: 753 } }), p = o.page;
  await p.clock.install({ time: new Date('2027-01-12T10:00:00+09:00') });
  await o.ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SAVE_KEY, JSON.stringify(SAVE)]);
  o.go = async () => { await p.goto(srv.url + '?nosw', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500); };
  o.start = async i => { await p.evaluate(i => PS.start(i), i); await p.waitForTimeout(1500); };
  o.stuck = () => p.evaluate(() => document.getElementById('ud').classList.contains('stuck') && /行き止まり/.test(document.getElementById('band').textContent));
  o.anySign = () => p.evaluate(() => document.getElementById('ud').classList.contains('stuck') || /行き止まり/.test(document.getElementById('band').textContent));
  o.waitStuck = (ms = 4000) => p.waitForFunction(() => document.getElementById('ud').classList.contains('stuck') && /行き止まり/.test(document.getElementById('band').textContent), null, { timeout: ms }).then(() => true, () => false);
  o.shot = n => p.screenshot({ path: new URL(n + '.png', OUT).pathname });
  return o;
}
// いまの盤面から、1手で行き止まりになる手（なければ null）
const fatal = p => p.evaluate(async () => {
  const E = await import('./js/engine.js'), s = PS.s;
  for (const q of s.pens) if (!q.home && !q.kid) for (const dir in E.DIRS) { const t = E.clone(s), r = E.slide(t, q.id, dir); if (!r || r.fall || E.won(t)) continue; if (E.plan(t).path === null) return [q.id, dir]; }
  return null;
});
// 31〜60面で、1手目に行き止まりの手がある面をさがして始める
async function lateTrap(e) {
  for (let i = 30; i < 60; i++) { await e.start(i); const m = await fatal(e.page); if (m) return { i, m }; }
  return null;
}
const jobs = [], want = process.env.ONLY, job = (k, f) => { if (!want || want === k) jobs.push(f); };

job('late', async () => {
  const e = await env(), p = e.page; await e.go();
  const t = await lateTrap(e);
  ok(!!t, `31〜60面に、1手目で行き止まりになる面がある（${t ? t.i + 1 + '面 ' + t.m : 'なし'}）`);
  if (!t) return e.ctx.close();
  ok(!await e.anySign(), '動かす前は知らせない');
  await step(p, ...t.m);
  ok(await e.waitStuck(), `${t.i + 1}面: 解けなくなった手のすぐあとに「行き止まりかも」と「もどす」の合図`); await e.shot('1-late');
  ok(await p.textContent('#hn') === '3', '知らせるだけでは、ヒントはへらない');
  await p.click('#hb'); await p.waitForTimeout(600);
  ok(await e.stuck() && !await p.$('.hintmsg') && await p.textContent('#hn') === '3', '行き止まりで💡を押しても、ヒントはへらず、手も出ない');
  await p.click('#ud'); await p.waitForTimeout(700);
  ok(!await e.anySign(), 'もどすと消える');
  await step(p, ...t.m); ok(await e.waitStuck(1500), '同じ手をもう一度 → すぐまた出る');
  const more = await p.evaluate(async () => { const E = await import('./js/engine.js'), s = PS.s; for (const q of s.pens) if (!q.home && !q.kid) for (const dir in E.DIRS) { const u = E.clone(s), r = E.slide(u, q.id, dir); if (r && !r.fall && !E.won(u)) return [q.id, dir]; } return null; });
  if (more) { await step(p, ...more); ok(await e.waitStuck(1500), '行き止まりから先に動かしても、出たまま'); await p.click('#ud'); await p.waitForTimeout(600); ok(await e.stuck(), '1つもどしても、まだ行き止まりなら出たまま'); }
  await p.click('#rs'); await p.waitForTimeout(1500);
  ok(!await e.anySign(), '「さいしょから」で消える');
  await step(p, ...t.m); ok(await e.waitStuck(1500), 'やり直しても、同じ手でまた出る');
  await e.start(0);
  ok(!await e.anySign() && await p.textContent('#lvn') === '1', 'ほかの面に移ると、知らせは残らない');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

job('resume', async () => {
  const e = await env(), p = e.page; await e.go();
  const t = await lateTrap(e);
  if (!t) { ok(false, '行き止まりの手がある面が見つからない'); return e.ctx.close(); }
  await step(p, ...t.m); await e.waitStuck();
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  ok(await p.textContent('#lvn') === String(t.i + 1) && await p.textContent('#mv') === '1', 'つづきから: 同じ面の同じ手数にもどる');
  ok(await e.waitStuck(), 'もどってすぐ「行き止まりかも」と知らせる'); await e.shot('2-resume');
  await p.click('#ud'); await p.waitForTimeout(700); ok(!await e.anySign(), 'もどすと消える');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

job('wide', async () => {
  const e = await env(), p = e.page; await e.go();
  const wide = fix.cases.filter(c => c[3] === 1 && c[2].split(' ').length <= 6).slice(0, 2);
  ok(wide.length === 2, '広い盤面の例が2つある');
  for (const [no, dist, walk] of wide) {
    const opt = await p.evaluate(async b => { const E = await import('./js/engine.js'); return E.solve(b); }, fix.boards[no]);
    await p.evaluate(([b, opt]) => PS.start(-1, { ...b, opt, name: 'ひろい盤面' }), [fix.boards[no], opt]); await p.waitForTimeout(1500);
    for (const m of walk.split(' ')) { const [id, d] = m.split(',').map(Number); ok(await step(p, id, DIR[d]), `${no}面の盤: ${id}番を${DIR[d]}へ`); await p.waitForTimeout(450); }
    await p.waitForTimeout(3000); // v1.8.0 では、ここで「行き止まりかも」と出ていた
    ok(!await e.anySign(), `${no}面の盤: あと${dist}手で解ける盤面で「行き止まりかも」と言わない`);
    const t0 = Date.now(); await p.click('#hb');
    const got = await p.waitForFunction(() => /にすべらせよう/.test(document.querySelector('.hintmsg')?.textContent || ''), null, { timeout: 30000 }).then(() => true, () => false);
    ok(got && !await e.anySign() && await p.textContent('#hn') === '2', `${no}面の盤: 💡で次の一手が出て、ヒントが1回へる（${Date.now() - t0}ms）`); await e.shot('3-wide-' + no);
    // 出た一手は、まだ解ける手
    const live = await p.evaluate(async () => { const E = await import('./js/engine.js'); const id = [...document.querySelectorAll('#board .pg')].findIndex(x => x.classList.contains('hintme')) + 1, dir = document.querySelector('#board .arw.hint')?.getAttribute('aria-label'); const t = E.clone(PS.s); return !!E.slide(t, id, dir) && !!E.probe(t).path; });
    ok(live, `${no}面の盤: 出た一手のあとも、まだ解ける`);
  }
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

job('best', async () => {
  const e = await env(), p = e.page; await e.go();
  for (const i of [10, 20, 34, 52]) {
    await e.start(i); await p.click('#hb');
    const got = await p.waitForFunction(() => /にすべらせよう/.test(document.querySelector('.hintmsg')?.textContent || ''), null, { timeout: 20000 }).then(() => true, () => false);
    const d = got && await p.evaluate(async () => { const E = await import('./js/engine.js'); const id = [...document.querySelectorAll('#board .pg')].findIndex(x => x.classList.contains('hintme')) + 1, dir = document.querySelector('#board .arw.hint')?.getAttribute('aria-label'); const t = E.clone(PS.s); E.slide(t, id, dir); return [E.solveState(PS.s).length, E.solveState(t)?.length]; });
    ok(got && d[1] === d[0] - 1, `${i + 1}面: はじめの💡は最短の道の一手（残り ${d && d[0]} → ${d && d[1]}）`);
  }
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

job('endless', async () => { // 「どこまでも」の面として始めたとき（ライフと「もどす3回」で遊ぶ面）: 最短+3手をこえるまでは知らせない
  const e = await env(), p = e.page; await e.go();
  const t = await lateTrap(e);
  if (!t) { ok(false, '行き止まりの手がある面が見つからない'); return e.ctx.close(); }
  const b = stages[t.i];
  await p.evaluate(b => PS.start(-1, { map: b.map, opt: b.opt, ...(b.edge ? { edge: b.edge } : {}), endless: 1, name: 'どこまでも' }), b); await p.waitForTimeout(1500);
  await step(p, ...t.m); await p.waitForTimeout(2500);
  ok(!await e.anySign(), `「どこまでも」では、1手目の行き止まりを知らせない（今までどおり。${t.i + 1}面の盤）`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

for (const f of jobs) await f();
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length} 件\n` + fails.join('\n') : '\nOK');
process.exit(fails.length ? 1 : 0);
