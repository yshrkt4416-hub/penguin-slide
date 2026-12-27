// CI: はじめての人まわりの小さな直し（アップデート会議 2回目 N-2・N-5・N-7・N-8・N-4）。
//   N-2 はじめての人（ヒント券0・7面がまだ）のクリア画面には「最短の手順を見る」を出さない（押しても「ヒント券がないよ」で行き止まり）。
//       7面クリア済みで券0の人・券を持っている人には、今までどおり2回目から出る
//   N-5 第1章がぜんぶ★3の人のホームの吹き出し（t10）は「ここから すきな面を えらべるよ」。★3でない面がある人には「★3をねらえるよ」のまま
//   N-7 ホームの「きせかえをおしてみよう」の吹き出し（t8）に OK がある。OK でも きせかえボタンでも閉じる。
//       320×504・360×640・390×753 で吹き出しが画面の中・字が切れない・指している丸にかぶらない
//   N-8 1手も動かしていない面の家ボタンは、確認を出さずにホームへ。1手動かしたあと・イベント面・どこまでも は確認が出る
//   N-4 ホームの吹き出しの文（幅320・340・360・390）: 数字とそのあとの漢字が行で分かれない（「毎日1／問」）・1字だけの行がない・絵文字で行が終わらない
//   node tests/firstplay.mjs        （1つだけ回す: node tests/firstplay.mjs n2|tips|n8）
import { serve, launch, moves } from './lib.mjs';

const FKEY = 'penguin-slide-fresh';
const srv = await serve();
const { browser, open } = await launch();
const FRESH = srv.url + '?fresh=1&nosw';
const fails = [];
let count = 0;
const only = process.argv[2] || '';
const ok = (c, msg) => { count++; if (!c) fails.push(msg); console.log(`${c ? 'ok' : 'NG'}  ${msg}`); };
const mclick = async (page, sel) => { const e = await page.$(sel); const b = e && await e.boundingBox(); if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); return !!b; }; // 座標で押す（上に何かかぶっていたら押せない）
// 1手すすめて、手数がふえる（またはクリア画面が出る）まで待つ
const go1 = async (page, id, dir) => { const m = await moves(page); await page.evaluate(([i, d]) => { PS.go(i, d); }, [id, dir]); return page.waitForFunction(m => +document.getElementById('mv').textContent > m || !document.getElementById('over').hidden, m, { timeout: 4000 }).then(() => true, () => false); };
// 今の面をクリアする。best=false なら、はじめに1手むだにして「最短でなく」クリアする
const clearNow = async (page, best) => {
  const plan = await page.evaluate(best => {
    const E = PS.E, s0 = E.clone(PS.s), opt = E.solveState(E.clone(s0)) || [], arr = ms => ms.map(m => [m.id, m.dir]);
    if (best) return arr(opt);
    for (const p of s0.pens) for (const dir of Object.keys(E.DIRS)) { const t = E.clone(s0), was = JSON.stringify(t.pens); E.slide(t, p.id, dir); if (JSON.stringify(t.pens) === was || E.won(t)) continue; const rest = E.solveState(E.clone(t)); if (rest && rest.length + 1 > opt.length) return [[p.id, dir], ...arr(rest)]; }
    return null;
  }, best);
  if (!plan) return false;
  for (const [id, dir] of plan) { if (!await go1(page, id, dir)) return false; await page.waitForTimeout(150); }
  return page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).then(() => true, () => false);
};

// ── N-2 クリア画面の「最短の手順を見る」
if (!only || only === 'n2') {
  const { ctx, page, errors } = await open({ tut: true, viewport: { width: 390, height: 753 } });
  try {
    await page.goto(FRESH, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.PS && PS.STAGES.length); await page.$eval('#play', e => e.click()); await page.waitForTimeout(2400);
    ok(await page.textContent('#lvn') === '1' && await page.evaluate(() => !(PS.save.tickets > 0)), 'N-2 はじめての人: 1面から始まり、ヒント券は0');
    ok(await clearNow(page, true), 'N-2 1面をクリア'); await page.waitForTimeout(1300);
    await page.$eval('#oNext', e => e.click()); await page.waitForTimeout(2400);
    const watch = async () => { await page.waitForTimeout(1300); return page.evaluate(() => ({ lv: document.getElementById('lvn').textContent, shown: !document.getElementById('oWatch').hidden && document.getElementById('oWatch').getBoundingClientRect().width > 0, o3: !document.getElementById('o3').hidden, miss: PS.save.miss?.[PS.cur.id] || 0, tickets: PS.save.tickets || 0, s7: PS.save.stars[PS.STAGES[6].id] || 0 })); };
    const again = async () => { await page.$eval('#oRetry', e => e.click()); await page.waitForTimeout(2400); return clearNow(page, false); };
    ok(await clearNow(page, false), 'N-2 2面を最短でなくクリア（1回目）');
    let w = await watch(); ok(w.lv === '2' && w.o3 && w.miss === 1 && !w.shown, `N-2 1回目は出ない（今までどおり） ${JSON.stringify(w)}`);
    ok(await again(), 'N-2 2面を最短でなくクリア（2回目）');
    w = await watch(); ok(w.miss === 2 && w.tickets === 0 && !w.s7 && !w.shown, `N-2 はじめての人（券0・7面がまだ）: 2回目も「最短の手順を見る」を出さない ${JSON.stringify(w)}`);
    await page.evaluate(() => { PS.save.stars[PS.STAGES[6].id] = 1; }); // 7面クリア済み・券0（チュートリアルをとばした人・前からの人）
    ok(await again(), 'N-2 2面を最短でなくクリア（3回目）');
    w = await watch(); ok(w.tickets === 0 && w.s7 === 1 && w.shown, `N-2 7面クリア済み・券0: 今までどおり出る ${JSON.stringify(w)}`);
    await page.evaluate(() => { delete PS.save.stars[PS.STAGES[6].id]; PS.save.tickets = 1; }); // 券を持っている（7面はまだ）
    ok(await again(), 'N-2 2面を最短でなくクリア（4回目）');
    w = await watch(); ok(w.tickets === 1 && !w.s7 && w.shown, `N-2 券1まい（7面はまだ）: 出る ${JSON.stringify(w)}`);
  } catch (e) { ok(false, `N-2 例外: ${e.message.split('\n')[0]}`); }
  ok(!errors.length, 'N-2 エラーなし ' + (errors[0] || ''));
  await ctx.close();
}

// ── ホームの吹き出し（N-5・N-7・N-4）: はじめての人のセーブを入れて、ホームを開きなおす
// n: クリアした面の数、v: ★の数、two: この番号（0始まり）の面だけ★2
let base = null, IDS = null; // はじめて開いたときのセーブと、はじめの面の id（毎回ここから作る。開いた回数などを持ちこさない）
const setHome = async (page, { n, v = 3, two = -1, tut2 = {}, note = { day: 1 } }) => {
  if (!base) { await page.waitForTimeout(800); [base, IDS] = await page.evaluate(() => [JSON.parse(JSON.stringify(PS.save)), PS.STAGES.slice(0, 12).map(s => s.id)]); }
  await page.goto(srv.url + 'tests/none', { waitUntil: 'load' }); // アプリのないページ（同じ場所・404）に出てからセーブを入れる（アプリが閉じぎわに書きもどしたり、面の途中を「つづきから」にしたりしないように）
  await page.evaluate(([k, sv]) => { sessionStorage.removeItem('penguin-slide-resume-v1'); localStorage.setItem(k, JSON.stringify(sv)); }, [FKEY, { ...base, note, mail: { got: base.first }, dailyOpen: 1, tickets: 0, tut2: { pic: 1, ...tut2 }, stars: Object.fromEntries(IDS.slice(0, n).map((id, i) => [id, i === two ? 2 : v])) }]);
  await page.goto(FRESH, { waitUntil: 'networkidle' });
  return page.waitForSelector('.coach', { timeout: 4000 }).then(() => page.evaluate(() => document.fonts.ready)).then(() => page.waitForTimeout(300)).then(() => true, () => false);
};
// 出ている吹き出しの行（1字ずつの位置から行を組みたてる）・画面の中か・字が切れていないか・丸にかぶっていないか
const bubble = page => page.evaluate(() => {
  const o = document.querySelector('.coach'); if (!o) return null;
  const R = e => e.getBoundingClientRect(), box = o.querySelector('.cm-box'), b = R(box), t = o.querySelector('.cm-t');
  const lines = [], rg = document.createRange(), tw = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); let last = null;
  for (let nd; (nd = tw.nextNode());) for (const m of nd.data.matchAll(/./gsu)) { rg.setStart(nd, m.index); rg.setEnd(nd, m.index + m[0].length); const c = rg.getBoundingClientRect(); if (!c.width) continue; const y = Math.round(c.top + c.height / 2); if (last === null || Math.abs(y - last) > 8) { lines.push(''); last = y; } lines[lines.length - 1] += m[0]; }
  const rings = [...o.querySelectorAll('.cm-ring')].map(R), ov = (a, c) => a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2;
  return { lines, text: t.innerText.replace(/\s+/g, ''), ok: !!o.querySelector('.cm-ok'), tapDo: !!o.querySelector('.cm-do'),
    inView: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, box: [b.left, b.top, b.right, b.bottom].map(Math.round),
    cut: [...box.children].filter(e => { const r = R(e); return r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.className),
    cover: rings.some(r => ov(b, r)), ring: rings[0] && [rings[0].left + rings[0].width / 2, rings[0].top + rings[0].height / 2] };
});
if (!only || only === 'tips') {
  const { ctx, page, errors } = await open({ tut: true, viewport: { width: 390, height: 753 } });
  try {
    await page.goto(FRESH, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.PS && PS.STAGES);
    // ── N-7 t8 に OK
    const T8 = { n: 8, tut2: { t5: 1 } };
    const after = () => page.evaluate(k => ({ coach: !!document.querySelector('.coach'), shop: !document.getElementById('shop').hidden, title: !document.getElementById('title').hidden, t8: (JSON.parse(localStorage.getItem(k) || '{}').tut2 || {}).t8 || 0 }), FKEY);
    for (const [w, h] of [[320, 504], [360, 640], [390, 753]]) {
      await page.setViewportSize({ width: w, height: h });
      const up = await setHome(page, T8); let b = await bubble(page);
      ok(up && !!b && /きせかえと交換できるよ/.test(b.text) && b.tapDo && b.ok, `N-7 ${w}x${h}: t8 に「きせかえをおしてみよう」と OK がある ${JSON.stringify(b && b.lines)}`);
      ok(!!b && b.inView && !b.cut.length && !b.cover, `N-7 ${w}x${h}: 吹き出しが画面の中・字が切れない・丸にかぶらない ${JSON.stringify(b && [b.box, b.cut, b.cover])}`);
      await mclick(page, '.coach .cm-ok'); await page.waitForTimeout(400);
      let a = await after(); ok(!a.coach && !a.shop && a.title && a.t8 === 1, `N-7 ${w}x${h}: OK で閉じる（きせかえは開かない・済みになる） ${JSON.stringify(a)}`);
      await setHome(page, T8); b = await bubble(page);
      if (b?.ring) await page.mouse.click(...b.ring); await page.waitForTimeout(500);
      a = await after(); ok(!!b && !a.coach && a.shop && a.t8 === 1, `N-7 ${w}x${h}: きせかえボタンを押しても閉じて、きせかえが開く ${JSON.stringify(a)}`);
    }
    // ── N-4 行の折れ・N-5 t10 の文
    const seen = { t5: 0, t8: 0, t9: 0, all3: 0, one2: 0 };
    const CASES = [
      ['t5', { n: 5, note: {} }, /きょうの1問がひらいたよ！毎日1問、/],
      ['t8', T8, /コインが30たまると、きせかえと交換できるよ/],
      ['t9', { n: 9, tut2: { t5: 1, t8: 1 } }, /コレクション・.*せっていはここだよ。.*ずかんはせっていからも開けるよ/],
      ['all3', { n: 10, tut2: { t5: 1, t8: 1, t9: 1 } }, /^第1章クリア！ここからすきな面をえらべるよ$/], // N-5 第1章がぜんぶ★3
      ['one2', { n: 10, two: 9, tut2: { t5: 1, t8: 1, t9: 1 } }, /^第1章クリア！前の面にもどって★3をねらえるよ$/], // N-5 ★2が1つ
    ];
    for (const [w, h] of [[320, 568], [340, 640], [360, 640], [390, 753]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const [key, sv, want] of CASES) {
        const up = await setHome(page, sv), b = await bubble(page);
        if (!up || !b) { ok(false, `${key} ${w}x${h}: 吹き出しが出ない ${JSON.stringify(await page.evaluate(k => ({ title: !document.getElementById('title').hidden, gift: !document.getElementById('homeGift').hidden, ask: !document.getElementById('homeAsk').hidden, note: !document.getElementById('noteCard').hidden, tut2: JSON.parse(localStorage.getItem(k) || '{}').tut2 }), FKEY))}`); continue; }
        seen[key]++;
        if (key === 'all3') ok(want.test(b.text) && !/★3/.test(b.text), `N-5 ${w}x${h}: 第1章がぜんぶ★3の人には「ここから すきな面を えらべるよ」 ${b.text}`);
        else if (key === 'one2') ok(want.test(b.text), `N-5 ${w}x${h}: ★2が1つある人には「★3をねらえるよ」のまま ${b.text}`);
        else ok(want.test(b.text), `N-4 ${key} ${w}x${h}: 文 ${b.text}`);
        const L = b.lines, bad = [];
        L.forEach((ln, i) => {
          if ([...ln].length < 2) bad.push(`1字だけの行「${ln}」`);
          if (i < L.length - 1 && /[0-9]$/.test(ln) && /^\p{Script=Han}/u.test(L[i + 1])) bad.push(`数字と漢字が分かれる「${ln}／${L[i + 1]}」`);
          if (i < L.length - 1 && /\p{Extended_Pictographic}$/u.test(ln)) bad.push(`絵文字で行が終わる「${ln}／${L[i + 1]}」`);
        });
        ok(!bad.length && b.inView && !b.cut.length, `N-4 ${key} ${w}x${h}: ${L.join('／')}${bad.length ? ' → ' + bad.join('・') : ''}${b.inView ? '' : ' 画面の外'}${b.cut.length ? ' 切れ ' + b.cut : ''}`);
      }
    }
  } catch (e) { ok(false, `吹き出し 例外: ${e.message.split('\n')[0]}`); }
  ok(!errors.length, '吹き出し エラーなし ' + (errors[0] || ''));
  await ctx.close();
}

// ── N-8 ゲーム画面の家ボタン
if (!only || only === 'n8') {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 753 } });
  try {
    const boot = async q => { await page.goto(srv.url + '?nosw&dev=1' + q, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.PS && PS.STAGES); };
    const st = () => page.evaluate(() => ({ ask: !document.getElementById('goHomeAsk').hidden, title: !document.getElementById('title').hidden, game: !document.getElementById('game').hidden, mv: +document.getElementById('mv').textContent, ev: !!PS.cur?.ev, endless: !!PS.cur?.endless }));
    const home = async () => { await page.waitForTimeout(2500); await mclick(page, '#gHome'); await page.waitForTimeout(500); return st(); };
    await boot(''); await page.evaluate(() => PS.start(2));
    let a = await home(); ok(a.mv === 0 && !a.ask && a.title && !a.game, `N-8 本編・手数0で家: 確認なしでホーム ${JSON.stringify(a)}`);
    await page.evaluate(() => PS.start(2)); await page.waitForTimeout(2500);
    const first = await page.evaluate(() => PS.E.solveState(PS.E.clone(PS.s)).map(m => [m.id, m.dir])[0]);
    await go1(page, ...first);
    a = await home(); ok(a.mv === 1 && a.ask && a.game, `N-8 1手動かして家: 確認が出る ${JSON.stringify(a)}`);
    await mclick(page, '#ghNo'); await page.waitForTimeout(300); a = await st(); ok(!a.ask && a.game && a.mv === 1, 'N-8 いいえ → 面にもどる（手数そのまま）');
    await mclick(page, '#gHome'); await page.waitForTimeout(400); await mclick(page, '#ghYes'); await page.waitForTimeout(500); a = await st(); ok(!a.ask && a.title, 'N-8 はい → ホーム');
    await boot('&event=newyear'); await page.evaluate(() => document.getElementById('newyear').click());
    await page.waitForFunction(() => !!PS.cur?.ev && !document.getElementById('game').hidden, null, { timeout: 8000 }).catch(() => {});
    a = await home(); ok(a.ev && a.mv === 0 && a.ask && a.game, `N-8 イベント面: 手数0でも確認が出る ${JSON.stringify(a)}`);
    await boot(''); await page.evaluate(() => document.getElementById('eRandBtn').click());
    await page.waitForFunction(() => document.getElementById('game').classList.contains('endless') && !document.getElementById('quit').hidden && document.getElementById('grid').children.length > 0, null, { timeout: 30000 }).catch(() => {});
    a = await home(); ok(a.endless && a.mv === 0 && a.ask && a.game, `N-8 どこまでも: 手数0でも確認が出る ${JSON.stringify(a)}`);
  } catch (e) { ok(false, `N-8 例外: ${e.message.split('\n')[0]}`); }
  ok(!errors.length, 'N-8 エラーなし ' + (errors[0] || ''));
  await ctx.close();
}

await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件（${count}件中）:\n  ${fails.join('\n  ')}` : `\nはじめての人まわり OK（${count}件）`);
process.exit(fails.length ? 1 : 0);
