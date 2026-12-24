// CI 16: P81〜P86 また遊びたくなる流れ（加藤さん 2026-12-24）。はじめての人の初日〜翌日を、日付を進めて通す。
//   ・5面クリアで「きょうの1問」の案内が1回。やってみる→デイリー→クリアで「あしたは🔥2日目」
//   ・ホームで封の手紙が1回（はじめて遊んだ日だけ）。同じ日は開かない。べつの日に「おかえり！」→かばん→2択。2回目は出ない
//   ・10面の「つぎへ」で、ひびの氷のちょい見せが1回。★・コインは増えない。そのあと本編へ進む
//   ・20面までは、解けなくなった手のすぐあとに「もどす」が光り、もどすと消える
//   ・はじめてのホームにイベントの帯が出ない（3面クリアで出る）。クリア画面は「この章の★」
//   ・カードがどの大きさでも画面に収まる
//   node tests/comeback.mjs   （ONLY=flow / size / stuck / visit でしぼる）
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, step, SAVE_KEY, ROOT } from './lib.mjs';
const OUT = new URL('../test-results/comeback/', import.meta.url); mkdirSync(OUT, { recursive: true });
const { stages } = JSON.parse(readFileSync(ROOT + 'stages/stages.json'));
const stars = n => Object.fromEntries(stages.slice(0, n).map(s => [s.id, 3]));
const srv = await serve(), { browser, open } = await launch();
const fails = [], ok = (c, m) => { console.log(`${c ? 'OK' : 'NG'}  ${m}`); if (!c) fails.push(m); };
const DAY1 = '20270112';
const at = n => ({ tut: 1, tut2: { all: 1 }, first: DAY1, lastOpen: DAY1, nohintMig: 1, chMig: 1, dailyOpen: 1, badges: {}, coins: { free: 50, paid: 0 }, stars: stars(n) });

async function env({ save = null, day = '2027-01-12', size = [390, 753] } = {}) {
  const o = await open({ tut: true, viewport: { width: size[0], height: size[1] } }), p = o.page;
  await p.clock.install({ time: new Date(day + 'T10:00:00+09:00') });
  await o.ctx.addInitScript(([k, v]) => { if (v && !localStorage.getItem(k)) localStorage.setItem(k, v); }, [SAVE_KEY, save && JSON.stringify(save)]);
  o.go = async (q = '') => { await p.goto(srv.url + '?nosw' + q, { waitUntil: 'networkidle' }); await p.waitForTimeout(1800); };
  o.save = () => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), SAVE_KEY);
  o.vis = id => p.$eval('#' + id, e => e.getBoundingClientRect().width > 0);
  o.title = () => p.textContent('#ncT');
  o.card = async re => { await p.waitForFunction(() => !document.getElementById('noteCard').hidden, null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(500); return await o.vis('noteCard') && re.test(await o.title()); };
  o.shot = n => p.screenshot({ path: new URL(n + '.png', OUT).pathname });
  o.pops = async () => { for (let k = 0; k < 6; k++) { await p.evaluate(() => document.querySelector('.cfx .cfx-ok, .coach .cm-ok')?.click()); await p.waitForTimeout(500); } };
  o.solve = async () => {
    for (let k = 0; k < 40 && !await o.vis('over') && !await o.vis('noteCard'); k++) {
      const m = await p.evaluate(async () => { const E = await import('./js/engine.js'); const r = (E.solveState(PS.s) || [])[0]; return r && [r.id, r.dir]; });
      if (!m) break; await step(p, ...m); await p.waitForTimeout(400);
    }
    await p.waitForTimeout(1200);
  };
  o.win = async i => { await p.evaluate(i => PS.start(i), i); await p.waitForTimeout(2500); await o.solve(); await o.pops(); };
  return o;
}
const jobs = [], want = process.env.ONLY, job = (k, f) => { if (!want || want === k) jobs.push(f); };

job('flow', async () => { // 初日: 4面まで遊んだ人 → 5面 → きょうの1問 → ホーム → 翌日
  const e = await env({ save: at(4) }), p = e.page; await e.go();
  ok(!await e.vis('noteCard'), '5面の前はホームで何も出ない');
  await e.win(4); ok(await e.card(/きょうの1問/), '5面クリアで「きょうの1問」の案内');
  ok(/この章の★\s*15\s*\/ 30/.test((await p.textContent('#oTot')).replace(/\s+/g, ' ')), 'クリア画面は「この章の★ 15 / 30」');
  await e.shot('1-daily'); await p.click('#ncYes'); await p.waitForTimeout(4000);
  ok(await p.evaluate(() => !!PS.cur?.daily), '「やってみる」できょうの1問が始まる');
  await e.solve(); await e.pops();
  ok(/1日連続.*あしたは🔥2日目/.test(await p.textContent('#oStreak')), 'クリアで「あしたは🔥2日目」'); await e.shot('2-streak');
  await p.$eval('#oSel', b => b.click()); await p.waitForTimeout(500);
  ok(await e.card(/おたのしみ/), 'ホームにもどると封の手紙'); await e.shot('3-seal');
  await p.click('#ncYes'); ok(/あした てがみ/.test(await p.textContent('#title .tag')), 'ホームに「あした てがみが ひらけるよ」');
  await e.go(); ok(!await e.vis('noteCard'), '同じ日にまた開いても、手紙は開かない・重ねて出ない');
  const s1 = await e.save(); ok(!s1.own.kaban && s1.mail.at === DAY1, 'かばんはまだ');
  await e.win(5); await p.waitForTimeout(2500); ok(!await e.vis('noteCard'), '6面クリアで案内は重ねて出ない'); const s = await e.save(); ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  for (const [day, what] of [['2027-01-13', '翌日'], ['2027-01-20', '8日後']]) {
    const n = await env({ save: s, day }), q = n.page; await n.go();
    ok(await n.card(/おかえり/), `${what}: 「おかえり！」`); await n.shot('4-okaeri'); await q.click('#ncYes'); await q.waitForTimeout(300);
    ok(/てがみ/.test(await n.title()) && (await n.save()).own.kaban === 1, `${what}: 手紙とかばん`); await n.shot('5-letter'); await q.click('#ncYes'); await q.waitForTimeout(300);
    ok((await n.save()).wear === 'kaban', `${what}: 「つける」でつく`);
    ok(/きょうの1問/.test(await q.textContent('#ncYes')) && /STAGE 7/.test(await q.textContent('#ncNo')), `${what}: きょうの1問／つづきから STAGE 7`); await n.shot('6-choice');
    await q.click('#ncNo'); await q.waitForTimeout(1500); ok(await q.textContent('#lvn') === '7', `${what}: つづきからで7面`);
    await q.evaluate(() => sessionStorage.clear()); await n.go(); ok(!await n.vis('noteCard'), `${what}: 2回目は出ない`);
    ok(!n.errors.length, 'エラーなし ' + (n.errors[0] || '')); await n.ctx.close();
  }
});
job('flow', async () => { // 封を見ないでやめた人・少しだけ遊んだ人・リンクから・まだ遊んでいない人
  let n = await env({ save: at(2), day: '2027-01-14' }); await n.go(); ok(await n.card(/おかえり/), '2面でやめた人にも、べつの日に手紙');
  await n.page.click('#ncYes'); await n.page.waitForTimeout(200); await n.page.click('#ncNo'); await n.page.waitForTimeout(200);
  ok(/STAGE 3/.test(await n.page.textContent('#ncYes')) && !await n.vis('ncNo') && /あと3面/.test(await n.page.textContent('#ncP')), '5面まえは「つづきから」だけ');
  await n.page.click('#ncHome'); ok(await n.vis('title') && !await n.vis('noteCard'), '「ホームへ」で閉じる'); await n.ctx.close();
  n = await env({ save: at(0), day: '2027-01-14' }); await n.go(); ok(!await n.vis('noteCard'), '1面もクリアしていない人には出ない'); await n.ctx.close();
  n = await env({ save: at(6), day: '2027-01-14' }); await n.go('&st=s07&m=2&t=3000'); await n.page.waitForTimeout(1000); ok(!await n.vis('noteCard') && await n.vis('game'), 'リンクから来たときはじゃましない'); await n.ctx.close();
});
job('flow', async () => { // 10面 → ちょい見せ → 第2章
  const e = await env({ save: { ...at(9), note: { day: 1 }, mail: { at: DAY1 } } }), p = e.page; await e.go();
  await e.win(9); const c0 = await e.save(); await p.$eval('#oNext', b => b.click());
  ok(await e.card(/この先の氷/), '10面の「つぎへ」でちょい見せの案内'); await e.shot('7-sneak'); await p.click('#ncYes'); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => !!PS.cur?.sneak) && /おためし/.test(await p.textContent('#bSt')), 'ちょい見せの面'); ok(await p.$eval('#app', a => a.scrollLeft === 0), 'ちょい見せの面が横にずれない'); await e.shot('8-sneakgame');
  await e.solve(); ok(await e.card(/すべれたね/), 'クリアで「31面から本番」'); await e.shot('9-sneakend');
  const c1 = await e.save(); ok(c1.coins.free === c0.coins.free && JSON.stringify(c1.stars) === JSON.stringify(c0.stars), '★・コインは変わらない');
  await p.click('#ncYes'); await p.waitForTimeout(800); ok(await p.$('.chdoor') || await p.textContent('#lvn') === '11', '第2章へ進む');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  const n = await env({ save: c1 }); await n.go(); await n.win(9); await n.page.$eval('#oNext', b => b.click()); await n.page.waitForTimeout(800); ok(!await n.vis('noteCard'), '2回目は出ない'); await n.ctx.close();
  const g = await env({ save: at(9) }); await g.go(); await g.page.waitForTimeout(500); await g.page.evaluate(() => { document.getElementById('ncYes').click(); }); // ホームの封
  ok((await g.save()).mail?.at === DAY1, '9面までの人もホームで封の手紙'); await g.ctx.close();
});
job('visit', async () => { // 「おかえり！」は開いた直後だけ（加藤さん 12/25）
  const home = async p => { await p.$eval('#gHome', b => b.click()); await p.waitForTimeout(500); await p.$eval('#ghYes', b => b.click()); await p.waitForTimeout(2500); };
  let e = await env({ save: { ...at(6), note: { day: 1 }, mail: { at: DAY1 } } }), p = e.page; await e.go(); // 遊んでいる途中に0時をまたぐ
  await p.evaluate(() => PS.start(6)); await p.waitForTimeout(1500); await p.clock.setSystemTime(new Date('2027-01-13T00:02:00+09:00')); await home(p);
  ok(await e.vis('title') && !await e.vis('noteCard'), '遊んでいる途中に0時をまたいでホームに戻っても、おかえりは出ない');
  const away = async () => { await p.evaluate(() => { const v = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }; v(true); window.__back = () => v(false); }); };
  await e.go(); ok(await e.card(/おかえり/), 'そのあと開きなおすと出る'); await e.ctx.close();
  e = await env({ save: { ...at(6), first: '20270105', note: { day: 1 }, mail: { got: '20270106' } } }); p = e.page; await e.go(); // 途中の面から再開 → ホーム
  await p.evaluate(() => PS.start(6)); await p.waitForTimeout(1200); await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); delete s.mail; localStorage.setItem(k, JSON.stringify(s)); }, SAVE_KEY);
  await e.go(); ok(await e.vis('game'), '途中の面から再開'); await home(p); ok(await e.vis('title') && !await e.vis('noteCard'), '再開したあとホームに戻っても、おかえりは出ない');
  await e.go(); ok(await e.card(/おかえり/), '次に開いたときに出る'); await e.ctx.close();
  e = await env({ save: { ...at(6), note: { day: 1 }, mail: { at: DAY1 } } }); p = e.page; await e.go(); await p.evaluate(() => PS.start(6)); await p.waitForTimeout(1200); await home(p); // 閉じずに裏に残して翌朝もどる
  await away(); await p.clock.setSystemTime(new Date('2027-01-13T08:00:00+09:00')); await p.evaluate(() => window.__back()); ok(await e.card(/おかえり/), '閉じずに翌朝もどってきたときは出る');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
job('stuck', async () => { // 4面のわな: 2手進めてピンクを先に入れると詰む
  const e = await env({ save: { ...at(3), mail: { at: DAY1 } } }), p = e.page; await e.go();
  await p.evaluate(() => PS.start(3)); await p.waitForTimeout(2500);
  const path = await p.evaluate(async () => { const E = await import('./js/engine.js'); // 詰むまでのいちばん短い手順をさがす
    let fr = [[E.clone(PS.s), []]]; const seen = new Set();
    for (let d = 0; d < 6; d++) { const nx = []; for (const [s, m] of fr) for (const q of s.pens) if (!q.home) for (const dir in E.DIRS) { const t = E.clone(s), r = E.slide(t, q.id, dir); if (!r || r.fall || E.won(t)) continue; const k = JSON.stringify(t.pens); if (seen.has(k)) continue; seen.add(k); const mm = [...m, [q.id, dir]]; if (!E.solveState(t)) return mm; nx.push([t, mm]); } fr = nx; } return null; });
  ok(!!path, `詰む手順がある (${path?.length}手)`);
  const glow = () => p.$eval('#ud', b => b.classList.contains('stuck'));
  for (const m of path) { ok(!await glow(), '詰む前は光らない'); await step(p, ...m); await p.waitForTimeout(700); }
  ok(await glow() && /行き止まり/.test(await p.textContent('#board')), '詰んだ手のすぐあとに「もどす」が光る'); await e.shot('10-stuck');
  await p.click('#ud'); await p.waitForTimeout(700); ok(!await glow(), 'もどすと消える'); await e.ctx.close();
});
job('flow', async () => { // イベントの帯
  for (const [n, w] of [[0, false], [2, false], [3, true]]) { const e = await env({ save: { ...at(n), first: '20261222', mail: { at: '20261222' } }, day: '2026-12-22' }); await e.go(); ok(await e.vis('xmas') === w, `${n}面クリア: クリスマスの帯は${w ? '出る' : '出ない'}`); await e.ctx.close(); }
});
for (const size of [[320, 504], [340, 640], [360, 460], [390, 753], [430, 829]]) job('size', async () => {
  const chk = async (e, what) => { const r = await e.page.evaluate(() => { const c = document.querySelector('#noteCard .card'), b = c.getBoundingClientRect(); return { in: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + .5 && b.bottom <= innerHeight + .5, sc: c.scrollHeight - c.clientHeight, sx: c.scrollWidth - c.clientWidth }; }); ok(r.in && r.sc <= 1 && r.sx <= 1, `${size.join('x')} ${what}: 画面に収まる ${JSON.stringify(r)}`); await e.shot(`${size.join('x')}-${what}`); };
  let e = await env({ save: { ...at(6), note: { day: 1 } }, size }); await e.go(); if (await e.card(/おたのしみ/)) await chk(e, 'seal'); else ok(false, `${size} 封が出ない`); await e.ctx.close();
  e = await env({ save: at(6), size, day: '2027-01-13' }); await e.go(); if (await e.card(/おかえり/)) { await chk(e, 'okaeri'); await e.page.click('#ncYes'); await e.page.waitForTimeout(300); await chk(e, 'letter'); await e.page.click('#ncNo'); await e.page.waitForTimeout(300); await chk(e, 'choice'); } else ok(false, `${size} おかえりが出ない`); await e.ctx.close();
  e = await env({ save: at(4), size }); await e.go(); await e.win(4); if (await e.card(/1問/)) await chk(e, 'daily'); else ok(false, `${size} 案内が出ない`); await e.ctx.close();
  e = await env({ save: { ...at(9), mail: { at: DAY1 } }, size }); await e.go(); await e.win(9); await e.page.$eval('#oNext', b => b.click()); if (await e.card(/この先/)) await chk(e, 'sneak'); else ok(false, `${size} ちょい見せが出ない`); await e.ctx.close();
});
const run = async () => { for (let j; (j = jobs.shift());) try { await j(); } catch (e) { ok(false, '例外 ' + e.message.split('\n')[0]); } };
await Promise.all([run(), run(), run(), run()]);
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件:\n  ${fails.join('\n  ')}` : '\nまた遊びたくなる流れ OK');
process.exit(fails.length ? 1 : 0);
