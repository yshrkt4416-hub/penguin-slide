// CI 16: P81〜P86 また遊びたくなる流れ（オーナー 2026-12-24）。はじめての人の初日〜翌日を、日付を進めて通す。
//   ・5面クリアの「つぎへ」で「きょうの1問」の案内が1回（クリア画面には自動で出さない 2026-12-26）。やってみる→デイリー→クリアで「あしたは🔥2日目」
//   （v1.7.0: 案内カードの目立つボタンは「つづきへ」。おかえりは手紙と1枚にまとめ、閉じるとホーム）
//   ・ホームで封の手紙が1回（はじめて遊んだ日だけ）。同じ日は開かない。べつの日に「おかえり！」→かばん→2択。2回目は出ない
//   ・10面の「つぎへ」で、ひびの氷のちょい見せが1回。★・コインは増えない。そのあと本編へ進む
//   ・20面までは、解けなくなった手のすぐあとに「もどす」が光り、もどすと消える
//   ・はじめてのホームにイベントの帯が出ない（3面クリアで出る）。クリア画面は「この章の★」
//   ・きょうの1問をクリアすると「あした、岩が1つ うごくよ」→ べつの日に、岩が動いた面のカードが1回。クリアしてきょうの1問へ（2026-12-25）
//   ・最短を逃した面・途中でやめた面は、べつの日に「おしい面」のカードが1回
//   ・最短を逃すと1回目は「あとn手 ちぢむ道」、2回目は「n手目が わかれ道」→ わかれ道からやり直せる（1面に1回）
//   ・差し替えた面は、前の盤面の最速タイムと途中の手順を引きつがない（★は残る）。リンクの記録も比べない
//   ・カードがどの大きさでも画面に収まる
//   node tests/comeback.mjs   （ONLY=flow / midnight / size / stuck / visit / cache / back / fork / board / race でしぼる）
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, step, SAVE_KEY, ROOT } from './lib.mjs';
const OUT = new URL('../test-results/comeback/', import.meta.url); mkdirSync(OUT, { recursive: true });
const { stages } = JSON.parse(readFileSync(ROOT + 'stages/stages.json'));
const stars = n => Object.fromEntries(stages.slice(0, n).map(s => [s.id, 3]));
const srv = await serve(), { browser, open } = await launch();
const fails = [], ok = (c, m) => { console.log(`${c ? 'OK' : 'NG'}  ${m}`); if (!c) fails.push(m); };
const DAY1 = '20270112';
const BV = Object.fromEntries(stages.filter(x => x.v).map(x => [x.id, x.v])); // いまの版の盤で遊んだ人（前の版の盤の記録は、差しかえたときに消える → board）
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
  await e.win(4); ok(await e.vis('over') && !await e.vis('noteCard') && !(await e.save()).note?.day, '5面のクリア画面には「きょうの1問」の案内が自動で出ない（クリアを先に見せる）');
  await p.$eval('#oNext', b => b.click()); ok(await e.card(/きょうの1問/) && await e.vis('over') && await p.evaluate(() => PS.cur?.id) === stages[4].id, '5面の「つぎへ」で「きょうの1問」の案内');
  ok(/この章の★\s*15\s*\/ 30/.test((await p.textContent('#oTot')).replace(/\s+/g, ' ')), 'クリア画面は「この章の★ 15 / 30」');
  await e.shot('1-daily'); await p.click('#ncNo'); await p.waitForTimeout(4000);
  ok(await p.evaluate(() => !!PS.cur?.daily), '「やってみる」できょうの1問が始まる');
  await e.solve(); await e.pops();
  ok(/1日連続.*あしたは🔥2日目/.test(await p.textContent('#oStreak')), 'クリアで「あしたは🔥2日目」'); await p.waitForFunction(() => document.querySelector('#oStreak .pnext'), null, { timeout: 12000 }).catch(() => {});
  ok(/岩が1つ/.test(await p.textContent('#oStreak')) && (await e.save()).moved?.ymd === DAY1, '「あした、岩が1つ うごくよ」と予告して、面を用意する'); await e.shot('2-streak');
  await p.$eval('#oSel', b => b.click()); await p.waitForTimeout(500);
  ok(await e.card(/おたのしみ/), 'ホームにもどると封の手紙'); await e.shot('3-seal');
  await p.click('#ncYes'); ok(/あした てがみ/.test(await p.textContent('#title .tag')), 'ホームに「あした てがみが ひらけるよ」');
  await e.go(); ok(!await e.vis('noteCard'), '同じ日にまた開いても、手紙は開かない・重ねて出ない');
  const s1 = await e.save(); ok(!s1.own.kaban && s1.mail.at === DAY1, 'かばんはまだ');
  await e.win(5); await p.waitForTimeout(2500); ok(!await e.vis('noteCard'), '6面クリアで案内は重ねて出ない'); const s = await e.save();
  await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(2500); ok(!await e.vis('noteCard') && await p.textContent('#lvn') === '7', '6面の「つぎへ」でも案内は重ねて出ない（7面へ進む）'); ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  for (const [day, what] of [['2027-01-13', '翌日'], ['2027-01-20', '8日後']]) {
    const n = await env({ save: s, day }), q = n.page; await n.go();
    ok(await n.card(/おかえり/), `${what}: 「おかえり！」`); await n.shot('4-okaeri'); 
    ok(await q.$('#ncBody .ncletter') && (await n.save()).own.kaban === 1, `${what}: 手紙とかばん`); await n.shot('5-letter'); await q.click('#ncYes'); await q.waitForTimeout(300);
    ok((await n.save()).wear === 'kaban', `${what}: 「つける」でつく`);
    ok(/岩が1つ/.test(await q.textContent('#ncP')) && /すべってみる/.test(await q.textContent('#ncYes')) && /STAGE 7/.test(await q.textContent('#ncNo')), `${what}: 手紙のつぎは、岩がうごいた面／つづきから STAGE 7`); await n.shot('6-choice');
    await q.click('#ncNo'); await q.waitForTimeout(1500); ok(await q.textContent('#lvn') === '7', `${what}: つづきからで7面`);
    await q.evaluate(() => sessionStorage.clear()); await n.go(); ok(!await n.vis('noteCard'), `${what}: 2回目は出ない`);
    ok(!n.errors.length, 'エラーなし ' + (n.errors[0] || '')); await n.ctx.close();
  }
});
job('flow', async () => { // P81 の案内は「つぎへ」を押したときに（2026-12-26 P-2）: 「えらぶ」の人には出さず、次にクリアした面の「つぎへ」で1回。二度押しで先へ進まない。10面はちょい見せだけ
  const e = await env({ save: at(4) }), p = e.page; await e.go();
  await e.win(4); await p.$eval('#oSel', b => b.click()); await p.waitForTimeout(1500);
  ok(await e.vis('select') && !await e.vis('noteCard') && !(await e.save()).note?.day, '5面で「えらぶ」を押した人には、まだ出ない');
  await e.win(5); ok(await e.vis('over') && !await e.vis('noteCard'), '6面のクリア画面にも自動では出ない');
  const bb = await (await p.$('#oNext')).boundingBox(), tap = () => p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); // 「つぎへ」を座標で2回（二度押し）
  await tap(); await p.waitForTimeout(150); await tap(); await p.waitForTimeout(700);
  ok(await e.vis('noteCard') && /きょうの1問/.test(await e.title()) && await e.vis('over') && await p.evaluate(() => PS.cur?.id) === stages[5].id, '次にクリアした面（6面）の「つぎへ」で出る。二度押しでも先へ進まない');
  await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(300); ok(await e.vis('noteCard') && await p.evaluate(() => PS.cur?.id) === stages[5].id, 'カードが出ている間の「つぎへ」は受けつけない');
  await p.click('#ncYes'); await p.waitForTimeout(2500); ok(!await e.vis('noteCard') && await p.textContent('#lvn') === '7', '「つづきへ」で次の面（7面）へ');
  await e.win(6); await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(2500); ok(!await e.vis('noteCard') && await p.textContent('#lvn') === '8', '2回目は出ない（7面の「つぎへ」は8面へ）');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  const n = await env({ save: { ...at(9), mail: { at: DAY1 } } }), q = n.page; await n.go(); await n.win(9); await q.$eval('#oNext', b => b.click());
  ok(await n.card(/この先の氷/) && !(await n.save()).note?.day, '10面の「つぎへ」は、ちょい見せだけ（きょうの1問の案内は出ない）');
  await q.click('#ncNo'); await q.waitForTimeout(1500); ok(!await n.vis('noteCard') && (!!await q.$('.chdoor') || await q.textContent('#lvn') === '11'), 'ちょい見せを閉じたら第2章へ。きょうの1問の案内はつづけて出ない');
  ok(!n.errors.length, 'エラーなし ' + (n.errors[0] || '')); await n.ctx.close();
});
job('flow', async () => { // P-2 ホーム画面に置く案内（P80。ここでは ?homemock=1 でオン）とカードを重ねない・同じクリア画面で2枚つづけない
  const fresh = { ...at(4), tut2: {} }; // チュートリアルをとばしていない人は、3面クリアからホーム画面の案内が出る
  let e = await env({ save: fresh }), p = e.page; await e.go('&homemock=1');
  await e.win(4); ok(await e.vis('homeAsk') && !await e.vis('noteCard'), 'ホーム画面の案内が先に出たクリア画面');
  await p.click('#homeNo'); await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(2500);
  ok(!await e.vis('noteCard') && await p.textContent('#lvn') === '6' && !(await e.save()).note?.day, 'その画面の「つぎへ」では、きょうの1問の案内をつづけて出さない（6面へ）');
  await e.win(5); await p.$eval('#oNext', b => b.click()); ok(await e.card(/きょうの1問/) && !await e.vis('homeAsk'), '次の面の「つぎへ」で出る'); ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  e = await env({ save: fresh }); p = e.page; await e.go('&homemock=1'); await p.evaluate(() => PS.start(4)); await p.waitForTimeout(2500);
  const fast = p.evaluate(() => new Promise(r => { const t = setInterval(() => { if (document.getElementById('over').hidden) return; clearInterval(t); document.getElementById('oNext').click(); r(); }, 20); })); // クリア画面が出たらすぐ「つぎへ」（ホーム画面の案内が出る 1.2秒後より前）
  await e.solve(); await fast; await p.waitForTimeout(2500);
  ok(await e.vis('noteCard') && /きょうの1問/.test(await e.title()) && !await e.vis('homeAsk') && !(await e.save()).hs?.ask, 'カードが出ている上に、ホーム画面の案内を重ねない（回数も数えない）');
  await p.click('#ncNo'); await p.waitForTimeout(2500); await e.win(5); ok(await e.vis('homeAsk') && !await e.vis('noteCard'), 'ホーム画面の案内は、次のクリア画面で出る');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
job('midnight', async () => { // 0時またぎ: その日のうちに始めたきょうの1問は、0時を過ぎてクリアしても「その日の分」。0時を過ぎてから開いた前の日の分は過去の日あつかい
  const base = { ...at(40), first: '20261220', lastOpen: '20261231', mail: { at: '20261220', got: '20261221' }, own: { kaban: 1 }, back: '20261231', streak: { last: '20261230', n: 5, best: 5 }, daily: { 20261230: { stars: 3 } } };
  const at2358 = async () => { const e = await env({ save: base, day: '2026-12-31' }); await e.page.clock.setSystemTime(new Date('2026-12-31T23:58:00+09:00')); await e.go(); return e; };
  const openDaily = async (e, d) => { // ホームの「きょうの1問」→ カレンダーで日付をえらんで「あそぶ」。面が出るまで待つ（混んでいると面を作るのに時間がかかる）
    await e.page.evaluate(() => document.getElementById('daily').click()); await e.page.waitForFunction(() => !document.getElementById('calSheet').hidden, null, { timeout: 10000 }).catch(() => {}); await e.page.waitForTimeout(300);
    await e.page.evaluate(d => document.querySelector(`#cweek .cd[data-d="${d}"]`).click(), d); await e.page.waitForFunction(() => !document.getElementById('calPlay').disabled, null, { timeout: 10000 }).catch(() => {}); await e.page.waitForTimeout(300);
    await e.page.evaluate(() => document.getElementById('calPlay').click());
    await e.page.waitForFunction(d => PS.cur?.daily === d && !!PS.s && !document.getElementById('game').hidden, d, { timeout: 20000 }).catch(() => {});
    await e.page.waitForTimeout(3000); await e.pops();
    return e.page.evaluate(() => PS.cur?.daily);
  };
  const over = e => e.page.evaluate(() => ({ streak: document.getElementById('oStreak').textContent.replace(/\s+/g, ' '), coin: document.getElementById('oCoin').hidden ? '' : document.getElementById('oCoin').textContent.replace(/\s+/g, ' ').trim(), ticket: document.getElementById('oTicket').hidden ? '' : document.getElementById('oTicket').textContent.trim(), now: new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 16) }));
  // ① 🔥5日の人が 12/31 23:58 に始めて、1/1 0:01 すぎにクリア
  let e = await at2358(), p = e.page;
  ok(await openDaily(e, '20261231') === '20261231', '12/31 23:58 にきょうの1問を始める');
  const s0 = await e.save(); await p.clock.runFor(180000); await e.solve(); await e.pops();
  let o = await over(e), s = await e.save();
  ok(o.now.startsWith('2027-01-01T00:0'), `クリアしたのは 1/1 の0時すぎ（${o.now}）`);
  ok(s.streak.last === '20261231' && s.streak.n === 6, `0時をまたいでも🔥がつながる（5日→6日） ${JSON.stringify(s.streak)}`);
  ok(/\+10/.test(o.coin) && /\+1/.test(o.ticket) && (s.tickets || 0) === (s0.tickets || 0) + 1 && !s.daily['20261231'].late, `コイン+10・ヒント券+1 は「その日の分」 ${o.coin} / ${o.ticket}`);
  ok(/🔥6日連続/.test(o.streak) && /きょうの1問で🔥7日目になるよ/.test(o.streak) && !/あした/.test(o.streak.replace(/あした、この面の.*/, '')), `0時をすぎたら「あしたは」と言わない: ${o.streak}`); await e.shot('m1-late');
  // ② そのまま 1/1 のきょうの1問をクリア → 🔥+1
  await p.$eval('#oSel', b => b.click()); await p.waitForTimeout(800);
  ok(await e.vis('title') && /🔥\s*6/.test(await p.textContent('#daily')), `ホームの「きょうの1問」は🔥6日のまま: ${(await p.textContent('#daily')).replace(/\s+/g, ' ').trim()}`);
  ok(await openDaily(e, '20270101') === '20270101', '1/1 のきょうの1問を始める'); await e.solve(); await e.pops();
  o = await over(e); s = await e.save();
  ok(s.streak.last === '20270101' && s.streak.n === 7 && s.streak.best === 7, `つぎの日の1問で🔥が+1（7日） ${JSON.stringify(s.streak)}`);
  ok(/🔥7日連続.*あしたは🔥8日目/.test(o.streak) && /\+10/.test(o.coin), `ふだんの文のまま: ${o.streak}`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  // ③ 0時を過ぎてから開いた前の日の分は、今までどおり過去の日あつかい（🔥は数えない・コイン+5・券なし）
  e = await env({ save: base, day: '2027-01-01' }); p = e.page; await p.clock.setSystemTime(new Date('2027-01-01T00:01:00+09:00')); await e.go();
  ok(await openDaily(e, '20261231') === '20261231', '1/1 0:01 に 12/31 の1問を開く'); await e.solve(); await e.pops();
  o = await over(e); s = await e.save();
  ok(s.streak.last === '20261230' && s.streak.n === 5 && s.daily['20261231'].late === 1 && /\+5/.test(o.coin) && !o.ticket, `0時を過ぎてから開いた分は過去の日あつかい ${JSON.stringify(s.streak)} ${o.coin}`);
  ok(/12\/31の1問 クリア！/.test(o.streak) && /🔥をはじめよう/.test(o.streak), `過去の日の文: ${o.streak}`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  // ④ 途中で閉じて 0時すぎに開きなおしても（つづきから）、始めた日を引きつぐ
  e = await at2358(); p = e.page; ok(await openDaily(e, '20261231') === '20261231', '12/31 23:58 に始めて、1手だけ動かす');
  const m = await p.evaluate(async () => { const E = await import('./js/engine.js'); const r = (PS.s && E.solveState(PS.s) || [])[0]; return r && [r.id, r.dir]; }); if (m) await step(p, ...m); await p.waitForTimeout(600);
  await p.clock.runFor(180000); await e.go(); await p.waitForFunction(() => PS.cur?.daily === '20261231' && PS.s?.moves === 1, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => PS.cur?.daily === '20261231' && PS.s?.moves === 1 && !document.getElementById('game').hidden), '0時すぎに開きなおすと、12/31 の1問の つづきから');
  await e.solve(); await e.pops(); o = await over(e); s = await e.save();
  ok(s.streak.last === '20261231' && s.streak.n === 6 && /\+10/.test(o.coin), `つづきからでも🔥がつながる ${JSON.stringify(s.streak)} ${o.coin}`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  // お年玉（1/1〜1/3）が出る起動では「まえは 🔥n日 つづいたね！」を重ねない。次の起動で出る
  e = await env({ save: { ...base, lastOpen: '20261228', streak: { last: '20261228', n: 5, best: 5 } }, day: '2027-01-01' }); p = e.page;
  await e.ctx.addInitScript(() => { window.__soff = ''; new MutationObserver(() => { const o = document.querySelector('.soff'); if (o) window.__soff = o.textContent; }).observe(document, { childList: true, subtree: true }); }); // 知らせは4秒で消えるので、出た文を覚えておく
  const boot = async () => { await e.go(); await p.waitForFunction(k => JSON.parse(localStorage.getItem(k) || '{}').otoshi === '2027', SAVE_KEY, { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(600); return [await e.save(), await p.evaluate(() => window.__soff)]; };
  let [s1, soff] = await boot(); ok(s1.otoshi === '2027' && s1.coins.free >= 80 && !soff && !s1.streak.told, `お年玉（+30）の起動では🔥の声かけを出さない ${JSON.stringify(s1.streak)} ${soff}`);
  [s1, soff] = await boot(); ok(/まえは 🔥5日 つづいたね/.test(soff) && !/とぎれ/.test(soff) && s1.streak.told === '20261228', `次の起動で「まえは 🔥5日 つづいたね！」（とぎれた、とは言わない） ${soff}`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
job('flow', async () => { // 封を見ないでやめた人・少しだけ遊んだ人・リンクから・まだ遊んでいない人
  let n = await env({ save: at(2), day: '2027-01-14' }); await n.go(); ok(await n.card(/おかえり/), '2面でやめた人にも、べつの日に手紙');
  await n.page.click('#ncNo'); await n.page.waitForTimeout(400); ok(await n.vis('title') && !await n.vis('noteCard') && /STAGE 3/.test(await n.page.textContent('#play')), 'カードは1枚だけ。閉じるとホームで「つづきから STAGE 3」'); await n.ctx.close();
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
job('back', async () => { // 岩が1つうごいた面 → きょうの1問
  const mv = { ymd: DAY1, map: ['....#', '...R.', '...bB', '#....', 'r.#..'], opt: 6, to: [3, 0] };
  const old = { ...at(6), note: { day: 1 }, mail: { got: DAY1 }, moved: mv, near: { id: stages[4].id, day: DAY1, k: 1 }, bv: BV };
  let e = await env({ save: old }), p = e.page; await e.go(); ok(!await e.vis('noteCard'), '同じ日には出ない'); await e.ctx.close();
  e = await env({ save: old, day: '2027-01-13' }); p = e.page; await e.go();
  ok(await e.card(/おかえり/) && /きのうの1問/.test(await p.textContent('#ncP')) && !!await p.$('#ncBody .minimap'), 'つぎの日に「きのうの1問、岩が1つうごいたよ」'); await e.shot('11-moved');
  await p.click('#ncYes'); await p.waitForTimeout(1500); ok(await p.evaluate(() => PS.cur?.moved) === DAY1, '1回のタップで始まる');
  await p.evaluate(async () => { const E = await import('./js/engine.js'); const m = E.solveState(PS.s)[0]; await PS.go(m.id, m.dir); }); await e.go(); ok(await p.evaluate(() => PS.cur?.moved === '20270112' && PS.s.moves === 1), '途中で読み込みなおしても続きから');
  const s0 = JSON.stringify((await e.save()).stars); await e.solve(); ok(await e.vis('over') && /きょうの1問/.test(await p.textContent('#oNext')), 'クリアすると「きょうの1問へ」'); ok(JSON.stringify((await e.save()).stars) === s0, '本編の★は変わらない');
  await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(3500); ok(await p.evaluate(() => PS.cur?.daily) === '20270113', 'きょうの1問が始まる');
  await p.evaluate(() => sessionStorage.clear()); await p.$eval('#gHome', b => b.click()); await p.waitForTimeout(400); await p.$eval('#ghYes', b => b.click()); await p.waitForTimeout(400); await e.go(); ok(!await e.vis('noteCard'), '1日に1枚だけ');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  const o = { ...at(6), note: { day: 1 }, mail: { got: DAY1 }, near: { id: stages[4].id, day: DAY1, k: 1 }, bv: BV };
  o.stars[stages[4].id] = 2; e = await env({ save: o, day: '2027-01-13' }); p = e.page; await e.go(); ok(await e.card(/おかえり/) && /おしい面/.test(await p.textContent('#ncP')) && /あと1手/.test(await p.textContent('#ncP')), '「きのうのおしい面。あと1手で★3だったよ」'); await e.shot('12-near');
  await p.click('#ncYes'); await p.waitForTimeout(1500); ok(await p.textContent('#lvn') === '5', 'その面が始まる'); await e.ctx.close();
  e = await env({ save: { ...at(6), note: { day: 1 }, mail: { got: DAY1 } } }); p = e.page; await e.go(); await p.evaluate(() => PS.start(6)); await p.waitForTimeout(1200); // 途中でやめる
  await p.evaluate(async () => { const E = await import('./js/engine.js'); const m = E.solveState(PS.s)[0]; await PS.go(m.id, m.dir); }); await p.$eval('#gHome', b => b.click()); await p.waitForTimeout(400); await p.$eval('#ghYes', b => b.click()); await p.waitForTimeout(400);
  const q = await e.save(); ok(q.near?.id === stages[6].id && q.near.k === 0, '途中でやめた面を覚える'); await e.ctx.close();
  e = await env({ save: q, day: '2027-01-15' }); p = e.page; await e.go(); ok(await e.card(/おかえり/) && /このまえ.*とちゅう/.test(await p.textContent('#ncP')) && /STAGE 7/.test(await p.textContent('#ncYes')) && !await e.vis('ncNo'), '「このまえ とちゅうだった面」'); await e.ctx.close();
});
job('fork', async () => { // 最短を逃したとき（「最短の手順を見る」は、券0で7面がまだの人には出さない＝tests/firstplay.mjs。ここは券を1まい持っている人で見る）
  const e = await env({ save: { ...at(3), tickets: 1, mail: { at: DAY1 } } }), p = e.page; await e.go(); await p.evaluate(() => PS.start(3)); await p.waitForTimeout(1500);
  const miss = async () => { // 1手目は最短の道、2手目で遠回り
    const m = await p.evaluate(async () => { const E = await import('./js/engine.js'); const s = PS.s, k = E.solveState(s).length, a = E.solveState(s)[0], t = E.clone(s); E.slide(t, a.id, a.dir); for (const q of t.pens) if (!q.home) for (const d in E.DIRS) { const u = E.clone(t), r = E.slide(u, q.id, d), z = r && !r.fall && !E.won(u) && E.solveState(u); if (z && z.length + 2 > k) return [[a.id, a.dir], [q.id, d]]; } });
    for (const x of m) { await step(p, ...x); await p.waitForTimeout(400); } await e.solve();
  };
  await miss(); ok(/みじかく(できるよ|すると)/.test(await p.textContent('#o3')) && /順番を変えて/.test(await p.textContent('#oRetry')) && !await e.vis('oWatch'), '1回目は「あとn手 みじかくできるよ」だけ'); await e.shot('13-miss1');
  await p.click('#oRetry'); await p.waitForTimeout(1200); await miss(); ok(/2手目が わかれ道/.test(await p.textContent('#o3')) && /わかれ道から/.test(await p.textContent('#oRetry')) && await e.vis('oWatch'), '2回目は「2手目が わかれ道だったよ」'); await e.shot('14-miss2');
  await p.click('#oRetry'); await p.waitForTimeout(1200); ok(await p.evaluate(() => PS.s.moves) === 1 && !await p.$eval('#ud', b => b.disabled), 'わかれ道の盤面（1手目のあと）から始まる'); await e.shot('15-fork');
  await e.solve(); ok(/発見/.test(await p.textContent('#over h2')) && (await e.save()).stars[stages[3].id] === 3, 'そこから最短で解くと「最短ルート 発見！」★3');
  await p.click('#oRetry'); await p.waitForTimeout(1200); await miss(); ok(!/わかれ道/.test(await p.textContent('#oRetry')), 'わかれ道からは1面に1回'); ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
job('board', async () => { // 差し替えた面（stages.json の v）
  const i = stages.findIndex((s, k) => k > 0 && s.v), st = stages[i], other = stages[i - 1];
  const e = await env({ save: { ...at(i + 1), mail: { got: DAY1 }, best: { [st.id]: 1234, [other.id]: 2345 }, mv: { [st.id]: 30 }, near: { id: st.id, day: 1, k: 2 }, miss: { [st.id]: 2, [other.id]: 1 } } }), p = e.page;
  await p.addInitScript(id => sessionStorage.setItem('penguin-slide-resume-v1', JSON.stringify({ st: id, moves: [[1, 'up']], ms: 900 })), st.id);
  await e.go(); const s = await e.save(); ok(s.stars[st.id] === 3 && !s.best[st.id] && !s.mv[st.id] && s.best[other.id] === 2345, '★は残り、差し替えた面の最速だけ取り直し'); ok(!s.near && !s.miss[st.id] && s.miss[other.id] === 1, '差し替えた面は「おしい面。あとn手」に出さない（盤がちがうので）'); ok(await e.vis('title'), '前の盤面の途中の手順では再開しない'); await e.ctx.close();
  for (const [v, w] of [['', false], ['&v=' + st.v, true]]) { const n = await env({ save: at(i + 1) }); await n.go(`&st=${st.id}&m=9&t=3000${v}`); ok(/ともだちの記録/.test(await n.page.textContent('#bRule')) === w, `リンクの記録（${v || '前の盤面'}）は${w ? '比べる' : '比べない'}`); await n.ctx.close(); }
});
job('visit', async () => { // 「おかえり！」は開いた直後だけ（オーナー 12/25）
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
job('cache', async () => { // きょうの盤面の先作り・しまいこみと、どこまでもの次の面づくり（幅320）
  const DK = SAVE_KEY.replace('save-v1', 'daily-v1'), kept = p => p.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, DK);
  const put = (p, v) => p.evaluate(([k, v]) => localStorage.setItem(k, v), [DK, typeof v === 'string' ? v : JSON.stringify(v)]);
  const opt = async p => { await p.evaluate(() => document.getElementById('daily').click()); await p.waitForTimeout(150); return +(/最短 (\d+)手/.exec(await p.textContent('#calDay')) || [])[1]; };
  let slow = 0;
  let e = await env({ save: { ...at(30), note: { day: 1 }, mail: { at: DAY1 } }, day: '2027-01-14', size: [320, 640] }), p = e.page; // 1/14(木)=矢印の日
  await p.route('**/solver-worker.js', async r => { if (slow) await new Promise(f => setTimeout(f, slow)); r.fallback(); });
  await e.go(); await p.waitForFunction(k => !!localStorage.getItem(k), DK, { timeout: 15000 }).catch(() => {});
  const k1 = await kept(p), len = JSON.stringify(k1 || '').length;
  ok(k1?.ymd === '20270114' && Array.isArray(k1.map) && k1.opt > 0 && Object.keys(k1).every(x => ['ymd', 'map', 'opt', 'edge'].includes(x)) && len <= 250, `起動して数秒で、きょうの盤面がしまわれている（盤だけ・${len}字）`);
  await put(p, { ...k1, opt: k1.opt + 1 }); await e.go();
  ok(await opt(p) === k1.opt + 1, 'しまった盤面があれば作り直さない（しまってある方が出る）');
  for (const [v, m] of [['{{', '読めない'], [{ ...k1, map: ['###', '#'] }, '盤の形がおかしい'], [{ ...k1, ymd: '20270113' }, 'きのうの分']]) {
    await put(p, v); await e.go(); await p.waitForTimeout(1500);
    ok(await opt(p) === k1.opt && JSON.stringify(await kept(p)) === JSON.stringify(k1), `しまった盤面が「${m}」ときは作り直して入れかえる`);
  }
  const w = await p.evaluate(() => { document.querySelector('.cd[data-d="20270110"]').click(); const b = document.getElementById('calPlay'); b.click(); // 過去の日（まだ作っていない）を押したすぐあと
    const n = document.getElementById('calNote'), r = n.getBoundingClientRect(), q = b.getBoundingClientRect();
    return { text: n.textContent, wait: b.classList.contains('wait') && b.disabled, fit: n.scrollWidth <= n.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && r.width > 0 && (r.right <= q.left + 1 || r.bottom <= q.top + 1 || r.top >= q.bottom - 1) }; });
  ok(w.wait && w.text === '面を よういしているよ…' && w.fit, `盤面を作っているあいだは「${w.text}」（幅320でボタンにかぶらない）`);
  await p.waitForFunction(() => PS.cur?.daily === '20270110', null, { timeout: 15000 }).catch(() => {});
  ok(await p.evaluate(() => PS.cur?.daily) === '20270110' && (await kept(p))?.ymd === '20270114', '過去の日は今までどおり作る（しまうのは きょうの分だけ）');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  e = await env({ save: { ...at(30), note: { day: 1 }, mail: { at: DAY1 } }, day: '2027-01-14', size: [320, 640] }); p = e.page; // どこまでも（きょうのコース）
  await p.route('**/solver-worker.js', async r => { if (slow) await new Promise(f => setTimeout(f, slow)); r.fallback(); });
  await e.go(); await p.evaluate(() => document.getElementById('endless').click()); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('eCourseBtn').click());
  const face = n => p.waitForFunction(n => PS.cur?.endless === n, n, { timeout: 30000 }).then(() => p.waitForTimeout(2500)).catch(() => {});
  await face(1); slow = 14000; await e.solve(); await face(2); // ここから先の Worker（3面目づくり）はわざと遅らせる
  const t0 = Date.now(); await p.evaluate(() => document.getElementById('hb').click());
  await p.waitForFunction(() => /すべらせよう/.test(document.querySelector('.hintmsg')?.textContent || ''), null, { timeout: 4000 }).catch(() => {});
  ok(/すべらせよう/.test(await p.evaluate(() => document.querySelector('.hintmsg')?.textContent || '')), `次の面を作っているあいだもヒントがすぐ返る（${Date.now() - t0}ms）`);
  await e.solve(); await p.waitForSelector('.hintmsg.nextwait', { timeout: 6000 }).catch(() => {});
  const line = await p.evaluate(() => { const m = document.querySelector('.hintmsg.nextwait'); if (!m) return null; const r = m.getBoundingClientRect(), b = m.parentElement.getBoundingClientRect();
    return { text: m.textContent, fit: m.scrollWidth <= m.clientWidth + 1 && r.left >= Math.max(0, b.left) && r.right <= Math.min(innerWidth, b.right) && r.height < 40 }; });
  ok(line && line.text === 'つぎの面を よういしているよ…' && line.fit, `クリアしても次の面がまだのときは「${line?.text}」が盤の上に1行（幅320ではみ出さない）`); await e.shot('11-nextwait');
  slow = 0; await face(3);
  ok(await p.evaluate(() => PS.cur?.endless === 3 && !document.querySelector('.hintmsg.nextwait')), '次の面ができたら消えて、3面目がはじまる');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  for (const opt of [10, 8]) { // 9手以上の「岩がうごいた面」は、おかえりカードに（最短n手）を添える（幅320で切れない・かぶらない）
    e = await env({ save: { ...at(6), note: { day: 1 }, mail: { got: DAY1 }, moved: { ymd: DAY1, map: ['....#', '...R.', '...bB', '#....', 'r.#..'], opt, to: [3, 0] } }, day: '2027-01-13', size: [320, 640] }); p = e.page; await e.go();
    const shown = await e.card(/おかえり/), t = await p.textContent('#ncP');
    const fit = await p.evaluate(() => { const n = document.getElementById('ncP'), r = n.getBoundingClientRect(), b = document.getElementById('ncBody').getBoundingClientRect();
      return n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1 && r.left >= 0 && r.right <= innerWidth && r.bottom <= b.top + 1; });
    ok(shown && /岩が1つうごいたよ/.test(t) && (opt >= 9 ? t.endsWith(`（最短${opt}手）`) : !/最短/.test(t)) && fit, `岩がうごいた面が最短${opt}手のとき、おかえりカードは「${t}」（幅320で切れない）`);
    if (opt >= 9) await e.shot('11-moved-opt'); await e.ctx.close();
  }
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
  ok(await glow() && /行き止まり/.test(await p.textContent('#band')), '詰んだ手のすぐあとに「もどす」が光る'); await e.shot('10-stuck');
  await p.click('#ud'); await p.waitForTimeout(700); ok(!await glow() && !/行き止まり/.test(await p.textContent('#band')), 'もどすと消える'); await e.ctx.close();
});
job('flow', async () => { // イベントの帯
  for (const [n, w] of [[0, false], [2, false], [3, true]]) { const e = await env({ save: { ...at(n), first: '20261222', mail: { at: '20261222' } }, day: '2026-12-22' }); await e.go(); ok(await e.vis('xmas') === w, `${n}面クリア: クリスマスの帯は${w ? '出る' : '出ない'}`); await e.ctx.close(); }
});
for (const size of [[320, 504], [340, 640], [360, 460], [390, 753], [430, 829]]) job('size', async () => {
  const chk = async (e, what) => { const r = await e.page.evaluate(() => { const c = document.querySelector('#noteCard .card'), b = c.getBoundingClientRect(); return { in: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + .5 && b.bottom <= innerHeight + .5, sc: c.scrollHeight - c.clientHeight, sx: c.scrollWidth - c.clientWidth }; }); ok(r.in && r.sc <= 1 && r.sx <= 1, `${size.join('x')} ${what}: 画面に収まる ${JSON.stringify(r)}`); await e.shot(`${size.join('x')}-${what}`); };
  let e = await env({ save: { ...at(6), note: { day: 1 } }, size }); await e.go(); if (await e.card(/おたのしみ/)) await chk(e, 'seal'); else ok(false, `${size} 封が出ない`); await e.ctx.close();
  e = await env({ save: at(6), size, day: '2027-01-13' }); await e.go(); if (await e.card(/おかえり/)) { await chk(e, 'okaeri'); } else ok(false, `${size} おかえりが出ない`); await e.ctx.close();
  e = await env({ save: { ...at(6), mail: { got: DAY1 }, moved: { ymd: DAY1, map: ['..##..', '.R....', '#.....', '#..#.b', 'y.B.r#', '......', '..Y#.#'], opt: 7, to: [3, 3] } }, size, day: '2027-01-13' }); await e.go(); if (await e.card(/おかえり/)) await chk(e, 'moved'); else ok(false, `${size} 岩のカードが出ない`); await e.ctx.close();
  e = await env({ save: at(4), size }); await e.go(); await e.win(4); await e.page.$eval('#oNext', b => b.click()); if (await e.card(/1問/)) await chk(e, 'daily'); else ok(false, `${size} 案内が出ない`); await e.ctx.close();
  e = await env({ save: { ...at(9), mail: { at: DAY1 } }, size }); await e.go(); await e.win(9); await e.page.$eval('#oNext', b => b.click()); if (await e.card(/この先/)) await chk(e, 'sneak'); else ok(false, `${size} ちょい見せが出ない`); await e.ctx.close();
});
// 2026-12-26 読みこみが遅いとき・押すのが早いときの取りこぼし（ONLY=race）
job('race', async () => { // 10面の「つぎへ」を、ちょい見せの面を読みこんでいる間にもう1回押す → 先へ進まず、読めたらカードが出る
  const e = await env({ save: { ...at(9), mail: { at: DAY1 } } }), p = e.page; let open = null; const gate = new Promise(r => { open = r; });
  await p.route('**/stages/practice.json', async r => { await gate; r.continue().catch(() => {}); });
  await e.go(); await e.win(9);
  await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(400); await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(600);
  const mid = await p.evaluate(() => ({ cur: PS.cur?.id, over: !document.getElementById('over').hidden, door: !!document.querySelector('.chdoor'), sneak: PS.save.note?.sneak || 0 }));
  ok(mid.cur === stages[9].id && mid.over && !mid.door && !mid.sneak, `読みこみ中に「つぎへ」を2回押しても、先へ進まない・印はまだ付かない ${JSON.stringify(mid)}`);
  open(); ok(await e.card(/この先の氷/), '読めたら、ちょい見せのカードが出る'); ok(!await p.$('.chdoor') && (await e.save()).note?.sneak === 1, 'とびらは出ていない・印はカードを出したときに付く');
  await p.$eval('#oNext', b => b.click()); await p.waitForTimeout(300); ok(await e.vis('noteCard') && await p.evaluate(() => PS.cur?.id) === stages[9].id, 'カードが出ている間の「つぎへ」は受けつけない');
  await p.click('#ncYes'); await p.waitForTimeout(2500); ok(await p.evaluate(() => !!PS.cur?.sneak), '「すべってみる」でちょい見せの面');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
job('race', async () => { // べつの日に、イベント面の途中から再開（読みこみが遅い）→ 起動時のカードは出さず、岩がうごいた面は次の機会まで残る
  const e = await env({ save: { ...at(12), first: '20261220', lastOpen: '20261225', note: { day: 1, sneak: 1 }, mail: { at: '20261220', got: '20261221' }, own: { kaban: 1 }, moved: { map: stages[4].map, opt: stages[4].opt, ymd: '20261225' } }, day: '2026-12-26' }), p = e.page;
  await e.ctx.addInitScript(() => { if (localStorage.getItem('race-once')) return; localStorage.setItem('race-once', '1'); sessionStorage.setItem('penguin-slide-resume-v1', JSON.stringify({ ev: 'xmas', evn: 1, moves: [], ms: 0 })); });
  await p.route('**/stages/xmas.json', async r => { await new Promise(q => setTimeout(q, 1500)); r.continue().catch(() => {}); });
  await p.goto(srv.url + '?nosw', { waitUntil: 'commit' });
  let seen = false; for (let t = 0; t < 14; t++) { await p.waitForTimeout(250); seen ||= await p.evaluate(() => !document.getElementById('noteCard').hidden).catch(() => false); }
  const s = await e.save(); ok(await p.evaluate(() => PS.cur?.ev) === 'xmas' && await e.vis('game'), 'おそい読みこみでも、イベント面の途中から再開する');
  ok(!seen && !!s.moved && !s.back, `再開するときは、起動時のカードを出さない・岩がうごいた面は消えない（カード=${seen} moved=${!!s.moved} back=${s.back}）`);
  await p.unroute('**/stages/xmas.json'); await p.$eval('#gHome', b => b.click()); await p.waitForTimeout(300); await p.$eval('#ghYes', b => b.click()); await p.waitForTimeout(1500);
  ok(await e.vis('title') && !await e.vis('noteCard') && !!(await e.save()).moved, '再開した面からホームにもどっても、まだ出さない');
  await e.go(); ok(await e.card(/おかえり/) && /岩が1つ/.test(await p.textContent('#ncP')), '次に開いたときに、岩がうごいた面のカードが出る');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
job('race', async () => { // クリアした直後（クリア画面が出る前）に「さいしょから」「もどす」を押す → 解いた盤のままクリア画面
  const e = await env({ save: { ...at(13), note: { day: 1, sneak: 1 }, mail: { got: DAY1 } } }), p = e.page; await e.go();
  await p.evaluate(() => PS.start(13)); await p.waitForTimeout(2500);
  for (let k = 0; k < 40; k++) { const m = await p.evaluate(() => { const r = PS.E.solveState(PS.E.clone(PS.s)) || []; return r.length > 1 ? [r[0].id, r[0].dir] : null; }); if (!m) break; await step(p, ...m); await p.waitForTimeout(400); }
  const opt = stages[13].opt;
  await p.evaluate(async () => { const m = PS.E.solveState(PS.E.clone(PS.s))[0]; await PS.go(m.id, m.dir); document.getElementById('rs').click(); document.getElementById('ud').click(); });
  await p.waitForTimeout(3000);
  const r = await p.evaluate(() => ({ over: !document.getElementById('over').hidden, won: PS.E.won(PS.s), mv: PS.s.moves, hud: document.getElementById('mv').textContent, opp: document.getElementById('opp').textContent }));
  ok(r.over && r.won && r.mv === opt && +r.hud === opt && !/\D0手/.test(r.opp), `クリアした直後に「さいしょから」「もどす」を押しても、解いた盤（最短の ${opt}手）のままクリア画面 ${JSON.stringify(r)}`);
  await e.pops(); await p.$eval('#oRetry', b => b.click()); await p.waitForTimeout(2600); const one = () => p.evaluate(async () => { const m = PS.E.solveState(PS.E.clone(PS.s))[0]; await PS.go(m.id, m.dir); return PS.s.moves; });
  ok(await one() === 1 && await p.$eval('#ud', b => (b.click(), PS.s.moves)) === 0, 'クリア画面の「もう一度」のあとは、ふつうに「もどす」が効く');
  await one(); await p.$eval('#rs', b => b.click()); await p.waitForTimeout(500); ok(await p.evaluate(() => PS.s.moves === 0 && !PS.E.won(PS.s)) && !await e.vis('over'), 'クリア前の「さいしょから」もふつうに効く');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});
const run = async () => { for (let j; (j = jobs.shift());) try { await j(); } catch (e) { ok(false, '例外 ' + e.message.split('\n')[0]); } };
await Promise.all([run(), run(), run(), run()]);
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件:\n  ${fails.join('\n  ')}` : '\nまた遊びたくなる流れ OK');
process.exit(fails.length ? 1 : 0);
