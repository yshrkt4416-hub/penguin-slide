// CI: 前からあった取りこぼしの検査（2026-12-26 の2回目の直し）。2分以内。
// ① どこまでもペンギン: 次の面を待っている間（「つぎの面を よういしているよ…」）に「おわる」・ホーム・「もう一度」を押したあと、
//    古い面づくりの結果が後から画面を書きかえない（結果の画面・ホームのまま。新しい回の面が古い面に入れかわらない）。待っている間に おわっても、クリアした面は記録に数える
// ② クリア画面「最短の手順を見る」→ ヒント券0のダイアログ →「きせかえへ」→ 交換 →「もどる」で、もとのクリア画面にもどる
//    （中身はそのまま・★やコインを足し直さない・「最短の手順を見る」がそのまま押せる。ホームから きせかえ へ行ったときの「もどる」はホーム）
// ③ 点検で見つかった文字の切れ: 「つぎの面を よういしているよ…」が1行・どこまでもの結果カードに「クリアタイム」が出ない・ふりかえりのカードが低い画面でも切れない
//   node tests/leftover.mjs   （ONLY=wait / shopback / fit でしぼる）
import { readFileSync } from 'node:fs';
import { serve, launch, step, SAVE_KEY, ROOT } from './lib.mjs';
const { stages } = JSON.parse(readFileSync(ROOT + 'stages/stages.json'));
const stars = n => Object.fromEntries(stages.slice(0, n).map(s => [s.id, 3]));
const srv = await serve(), { browser, open } = await launch();
const fails = [], ok = (c, m) => { console.log(`${c ? 'OK' : 'NG'}  ${m}`); if (!c) fails.push(m); };
const DAY1 = '20270112';
const at = n => ({ tut: 1, tut2: { all: 1 }, first: DAY1, lastOpen: DAY1, nohintMig: 1, chMig: 1, dailyOpen: 1, badges: {}, coins: { free: 50, paid: 0 }, stars: stars(n), note: { day: 1 }, mail: { at: DAY1 } });

async function env({ save = null, day = '2027-01-14', size = [390, 753], init = null } = {}) {
  const o = await open({ viewport: { width: size[0], height: size[1] } }), p = o.page;
  await p.clock.install({ time: new Date(day + 'T10:00:00+09:00') });
  await o.ctx.addInitScript(([k, v]) => { if (v && !localStorage.getItem(k)) localStorage.setItem(k, v); }, [SAVE_KEY, save && JSON.stringify(save)]);
  if (init) await o.ctx.addInitScript(init);
  o.go = async (q = '') => { await p.goto(srv.url + '?nosw' + q, { waitUntil: 'networkidle' }); await p.waitForTimeout(1800); };
  o.save = () => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), SAVE_KEY);
  o.vis = id => p.$eval('#' + id, e => e.getBoundingClientRect().width > 0);
  o.tap = async id => { const c = await p.$eval('#' + id, b => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.click(...c); await p.waitForTimeout(500); }; // 座標で押す（かくれていたら押せない）
  o.pops = async () => { for (let k = 0; k < 5; k++) { await p.waitForTimeout(450); await p.evaluate(() => document.querySelector('.cfx .cfx-ok')?.click()); } }; // コレクションのおいわいを閉じる（結果の画面のボタンにかぶる）
  o.solve = async () => {
    for (let k = 0; k < 40 && !await o.vis('over'); k++) {
      const m = await p.evaluate(async () => { const E = await import('./js/engine.js'); const r = (E.solveState(PS.s) || [])[0]; return r && [r.id, r.dir]; });
      if (!m) break; await step(p, ...m); await p.waitForTimeout(400);
    }
  };
  return o;
}
const jobs = [], want = process.env.ONLY, job = (k, f) => { if (!want || want === k) jobs.push(f); };

// 面づくりの Worker への頼みごと（どこまでもの k 面目 = __holdK 以上）を、__open(n) を呼ぶまで止めておく。返事が来た数は __back
const HOLD = () => {
  const W = window.Worker; window.__q = []; window.__holdK = 99; window.__back = 0;
  window.Worker = class extends W {
    constructor(...a) { super(...a); this.addEventListener('message', () => { if (this.__held) window.__back++; }); }
    postMessage(m, ...a) { if (m?.kind === 'endless' && m.k >= window.__holdK) { this.__held = true; window.__q.push(() => super.postMessage(m, ...a)); } else super.postMessage(m, ...a); }
  };
  window.__open = (n = 99) => window.__q.splice(0, n).forEach(f => f());
};

job('wait', async () => { // ① 次の面を待っている間に「おわる」・ホーム・「もう一度」
  const e = await env({ save: at(30), init: HOLD }), p = e.page;
  await e.go(); await p.evaluate(() => { window.__holdK = 1; }); // 2面目から先の面づくりを止める（1面目はすぐできる）
  const face = n => p.waitForFunction(n => PS.cur?.endless === n && !document.getElementById('game').hidden && document.getElementById('over').hidden, n, { timeout: 20000 }).then(() => p.waitForTimeout(2500)).catch(() => {});
  const waiting = async () => { await e.solve(); await p.waitForSelector('.hintmsg.nextwait', { timeout: 6000 }).catch(() => {}); return p.evaluate(() => document.querySelector('.hintmsg.nextwait')?.textContent || ''); };
  const made = async n => { await p.evaluate(n => window.__open(n), n); await p.waitForFunction(b => window.__back >= b, await p.evaluate(() => window.__back) + 1, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(700); }; // 止めていた面づくりを n 個うごかして、返事が来るまで待つ
  const now = () => p.evaluate(() => ({ over: !document.getElementById('over').hidden && document.getElementById('over').classList.contains('endless'), title: !document.getElementById('title').hidden, game: !document.getElementById('game').hidden,
    cur: PS.cur?.endless, mv: +document.getElementById('mv').textContent, n: document.getElementById('eN').textContent, line: !!document.querySelector('.hintmsg.nextwait'), btn: document.getElementById('endless').disabled }));

  await p.evaluate(() => document.getElementById('endless').click()); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('eCourseBtn').click());
  await face(1); let w = await waiting();
  ok(w === 'つぎの面を よういしているよ…', `（前提）1面クリアのあと、次の面ができるまで「${w}」で待っている`);
  await e.tap('quit'); let a = await now();
  ok(a.over, '待っている間に「おわる」を押すと、結果の画面が出る');
  await made(1); a = await now();
  ok(a.over && a.cur === 1 && !a.title, `「おわる」のあとで次の面ができても、結果の画面のまま（つぎの面が始まらない）: 結果の画面=${a.over} 面=${a.cur}`);
  const sv = await e.save();
  ok(a.n === '1' && sv.course?.best === 1, `1面をクリアして待っている間に おわったら、記録は1面（クリアした面を数える）: 画面=${a.n}面 きょうのさいこう=${sv.course?.best}`);

  await e.pops(); await e.tap('oNext'); await face(1); w = await waiting(); // 「もう一度」→ 新しい回の1面をクリアして、また待つ
  await e.tap('quit'); await e.pops(); await e.tap('oRetry'); a = await now();
  ok(w && a.title && !a.game, '（前提）待っている間に「おわる」→「もどる」でホームに出られる');
  await made(1); a = await now();
  ok(a.title && !a.game && !a.btn, `ホームに出たあとで次の面ができても、ホームのまま（面が始まらない・どこまでものボタンは押せる）: ホーム=${a.title} ゲーム=${a.game}`);

  await p.evaluate(() => document.getElementById('endless').click()); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('eCourseBtn').click());
  await face(1); w = await waiting(); await e.tap('quit'); await e.pops(); await e.tap('oNext'); await face(1); a = await now(); // 待っている間に「おわる」→「もう一度」: 新しい回の1面が出る（古い回の2面目づくりは止まったまま）
  ok(w && a.game && a.cur === 1 && a.mv === 0, '（前提）待っている間に「おわる」→「もう一度」で、新しい回の1面が始まる');
  await made(1); a = await now(); // 古い回の2面目ができる
  ok(a.game && a.cur === 1 && !a.over, `新しい回を始めたあとで古い回の面ができても、新しい回の1面のまま: 面=${a.cur}`);
  w = await waiting(); await made(9); await face(2); a = await now();
  ok(a.game && a.cur === 2 && !a.line, `新しい回は、そのまま2面目へ進める: 面=${a.cur}`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

job('shopback', async () => { // ② クリア画面「最短の手順を見る」→ 券0 →「きせかえへ」→ 交換 →「もどる」で、もとのクリア画面にもどる
  const id = stages[5].id, e = await env({ save: { ...at(12), tickets: 0, chapAward: { 0: 1 }, miss: { [id]: 1 }, bv: { [id]: stages[5].v } } }), p = e.page;
  const snap = () => p.evaluate(k => { const sv = JSON.parse(localStorage.getItem(k)), on = x => !document.getElementById(x).hidden;
    return { over: on('over'), game: on('game'), title: on('title'), shop: on('shop'), ost: document.getElementById('ost').innerHTML, opp: document.getElementById('opp').textContent, tm: document.getElementById('oTime').textContent,
      watch: document.getElementById('oWatch').getBoundingClientRect().width > 0, stars: JSON.stringify(sv.stars), coins: sv.coins.free, tickets: sv.tickets || 0, miss: JSON.stringify(sv.miss) }; }, SAVE_KEY);
  await e.go(); await p.evaluate(() => document.getElementById('ward').click()); await e.pops();
  const s1 = await snap(); await e.tap('shopBack'); const s2 = await snap();
  ok(s1.shop && s2.title && !s2.over && !s2.game, 'ホームから きせかえ へ行ったときの「もどる」は今までどおりホーム');
  await p.evaluate(() => PS.start(5)); await p.waitForTimeout(2600);
  const m = await p.evaluate(async () => { const E = await import('./js/engine.js'); // 最短にならない1手目をさがす（この面で最短を逃すのは2回目 → 「最短の手順を見る」が出る）
    for (const pen of PS.s.pens) for (const dir of ['up', 'down', 'left', 'right']) { const t = E.clone(PS.s), r = E.slide(t, pen.id, dir); if (!r || r.fall || E.won(t)) continue; const path = E.solveState(t); if (path && path.length + 1 > PS.s.opt) return [pen.id, dir]; }
    return null; });
  await step(p, ...m); await p.waitForTimeout(400); await e.solve(); await p.waitForTimeout(2500); await e.pops();
  const a = await snap();
  ok(a.over && a.watch && a.tickets === 0, '（前提）最短でなくクリア（2回目）: クリア画面に「最短の手順を見る」が出ている・券は0まい');
  await e.tap('oWatch'); const t1 = await p.textContent('#wAskT'); await e.tap('wYes'); let b = await snap();
  ok(t1 === 'ヒント券がないよ' && b.shop, '券0で「最短の手順を見る」→「きせかえへ」で きせかえ がひらく');
  await p.evaluate(() => document.querySelector('#trow button[data-tk]').click()); await p.waitForTimeout(400);
  await e.tap('shopBack'); b = await snap();
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  ok(b.over && b.game && !b.title && !b.shop, `ヒント券と交換して「もどる」→ もとのクリア画面にもどる: クリア画面=${b.over} ホーム=${b.title}`);
  ok(b.ost === a.ost && b.opp === a.opp && b.tm === a.tm && b.stars === a.stars && b.miss === a.miss && b.coins === a.coins - 20 && b.tickets === 1, `クリア画面の中身はそのまま（★・手数・タイム・記録は同じ。コインは交換の20だけへる）: コイン ${a.coins}→${b.coins} 券${b.tickets}まい`);
  let t2 = ''; if (b.over) { await e.tap('oWatch'); t2 = await p.textContent('#wAskT'); await e.tap('wYes'); await p.waitForTimeout(1500); }
  const d = await p.evaluate(k => ({ bar: !!document.getElementById('playBar'), tickets: JSON.parse(localStorage.getItem(k)).tickets }), SAVE_KEY);
  ok(t2 === '最短の手順を見る？' && d.bar && d.tickets === 0, `もどったクリア画面で「最短の手順を見る」がそのまま押せて、手順の再生が始まる（券${d.tickets}まい）`);
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
});

job('fit', async () => { // ③ 点検で見つかった文字の切れ（2026-12-26）
  // 「つぎの面を よういしているよ…」は、盤が小さい 320×568・320×504 でも1行・画面の中
  for (const size of [[320, 568], [320, 504], [390, 753]]) {
    const e = await env({ save: at(30), init: HOLD, size }), p = e.page;
    await e.go(); await p.evaluate(() => { window.__holdK = 1; });
    await p.evaluate(() => document.getElementById('endless').click()); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('eCourseBtn').click());
    await p.waitForFunction(() => PS.cur?.endless === 1 && !document.getElementById('game').hidden, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(2500);
    await e.solve(); await p.waitForSelector('.hintmsg.nextwait', { timeout: 6000 }).catch(() => {});
    const r = await p.evaluate(() => { const m = document.querySelector('.hintmsg.nextwait'); if (!m) return null; const rg = document.createRange(); rg.selectNodeContents(m); const tops = new Set([...rg.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top / 4))), b = m.getBoundingClientRect(); return { lines: tops.size, left: Math.round(b.left), right: Math.round(b.right), vw: innerWidth }; });
    ok(r && r.lines === 1 && r.left >= 4 && r.right <= r.vw - 4, `${size.join('×')}: 「つぎの面を よういしているよ…」は1行で画面の中 ${JSON.stringify(r)}`);
    await e.tap('quit'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => !document.getElementById('over').hidden && getComputedStyle(document.querySelector('#over .res')).display === 'none'), `${size.join('×')}: どこまでもの結果カードに「クリアタイム」の行が出ない`);
    await e.ctx.close();
  }
  // ふりかえり（ことしのペンギン）: 低い画面でもカードが画面の中（題と「とじる」が切れない）・「いちばん手こずった面」の名前が「…」で切れない
  const hard = stages.findIndex(s => [...s.name].length >= 10 && stages.indexOf(s) >= 99); // 3けたの面番号＋10字の名前（いちばん長い形）
  for (const size of [[320, 504], [360, 460], [320, 568], [360, 640], [390, 753]]) {
    const e = await env({ save: { ...at(Math.max(120, hard + 1)), mv: { [stages[hard].id]: 44 }, best: {}, mail: { got: DAY1 } }, day: '2026-12-29', size }), p = e.page;
    await e.go(); await e.pops(); await p.evaluate(() => document.getElementById('recap')?.click()); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const sh = document.getElementById('recapSheet'); if (sh.hidden) return null; const c = sh.querySelector('.card').getBoundingClientRect(), b = sh.querySelector('.wide b'), rg = document.createRange(); rg.selectNodeContents(b);
      const R = x => document.getElementById(x).getBoundingClientRect(), t = sh.querySelector('.rch').getBoundingClientRect();
      return { top: Math.round(Math.min(c.top, t.top)), bottom: Math.round(Math.max(c.bottom, R('rcClose').bottom, R('rcShare').bottom)), vh: innerHeight, name: b.innerText.replace(/\n/g, '／'), cut: b.scrollWidth > b.clientWidth || rg.getBoundingClientRect().width > b.getBoundingClientRect().width + 0.5 }; });
    ok(r && r.top >= 0 && r.bottom <= r.vh && !r.cut && /^STAGE \d+/.test(r.name), `${size.join('×')}: ふりかえりのカードが画面の中・面の名前が切れない ${JSON.stringify(r)}`);
    await e.ctx.close();
  }
});

for (const j of jobs) await j();
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件` : '\nぜんぶOK');
process.exit(fails.length ? 1 : 0);
