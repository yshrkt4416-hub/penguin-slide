// P65 タイトルはスマホ1画面（スクロール禁止。加藤さんの禁止事項）。
// 5サイズ × 状態（はじめて／遊びこんだ人のふだんの日・クリスマス・お正月・ひなまつり・ことしのペンギンの日）で、
// タイトルの scrollHeight が見える高さをこえないこと、ボタンが画面の中にあることを見る。1つでもこえたら赤。
//   node tests/titlefit.mjs
import { serve, launch, SAVE_KEY } from './lib.mjs';

const SIZES = [[340, 568], [360, 640], [375, 667], [390, 844], [414, 896]];
const DATES = { plain: '2027-01-12T10:00:00+09:00', xmas: '2026-12-22T10:00:00+09:00', newyear: '2027-01-01T10:00:00+09:00', hina: '2027-03-02T10:00:00+09:00', recap: '2026-12-30T10:00:00+09:00' };
const fakeDate = t => { const off = t - Date.now(); const O = Date; class F extends O { constructor(...a) { if (a.length) super(...a); else super(O.now() + off); } static now() { return O.now() + off; } } window.Date = F; };
const srv = await serve();
const { browser, open } = await launch();
const fails = [];
let n = 0;
try {
  for (const [w, h] of SIZES) for (const [dn, dt] of Object.entries(DATES)) for (const who of ['fresh', 'vet']) {
    if (who === 'fresh' && dn !== 'plain') continue;
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h } });
    await page.addInitScript(fakeDate, new Date(dt).getTime());
    await page.goto(srv.url + '?nosw');
    await page.waitForFunction(() => window.PS?.STAGES?.length);
    if (who === 'vet') { // 45面まで★2・デイリーあり・🔥がとぎれた声かけ・コイン・着せかえ（いちばんにぎやかな形）
      await page.evaluate(k => { const s = PS.save; PS.STAGES.slice(0, 45).forEach(st => { s.stars[st.id] = 2; }); Object.assign(s, { daily: { 20261201: { stars: 1 } }, dailyOpen: 1, fish: { a: 5 }, streak: { last: '20261210', n: 3 }, own: { muffler: 1 }, wear: 'muffler' }); s.coins.free = 120; localStorage.setItem(k, JSON.stringify(s)); }, SAVE_KEY);
      await page.reload(); await page.waitForFunction(() => window.PS?.STAGES?.length);
    }
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(900);
    const r = await page.evaluate(() => { const t = document.getElementById('title'); const H = innerHeight;
      const out = [...t.querySelectorAll('button')].filter(b => !b.closest('[hidden]') && b.getBoundingClientRect().height > 0 && getComputedStyle(b).visibility !== 'hidden' && b.getBoundingClientRect().bottom > H + 1 && getComputedStyle(b).position !== 'fixed').map(b => b.id || b.className);
      return { over: t.scrollHeight - t.clientHeight, docOver: document.documentElement.scrollHeight - H, out, cls: t.className }; });
    const label = `${w}x${h}/${dn}/${who}`; n++;
    if (r.over > 0 || r.docOver > 0 || r.out.length || errors.length) fails.push(`${label}: はみ出し ${r.over}px（ページ ${r.docOver}px）${r.out.length ? ' 画面の外のボタン ' + r.out.join(',') : ''}${errors.length ? ' エラー ' + errors[0] : ''}`);
    else console.log(`OK  ${label}  ${r.cls.replace('screen', '').trim() || '(詰めなし)'}`);
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
if (fails.length) { console.error('\nタイトルが1画面に収まっていない:\n' + fails.map(f => '  ' + f).join('\n')); process.exit(1); }
console.log(`\nタイトル 1画面 OK（${n} 通り）`);
