// CI 3: 旧セーブ互換。昔の版のセーブ（localStorage penguin-slide-save-v1）を入れた状態で開き、
// エラーなく起動するか、★の合計・面の解放がセーブどおりか、遊んでもセーブが消えないかを見る。
//   node tests/oldsave.mjs
import { readFileSync } from 'node:fs';
import { serve, launch, step, settle, SAVE_KEY } from './lib.mjs';

const { stages } = JSON.parse(readFileSync(new URL('../stages/stages.json', import.meta.url)));
const ids = stages.map(s => s.id);
const first = n => Object.fromEntries(ids.slice(0, n).map((id, i) => [id, 1 + (i % 3)]));

// 版ごとのセーブの形（memory: improve-loop.md の項目一覧から）
const SAVES = {
  'v0.1 (5面, starsだけ)': { stars: { s01: 3, s02: 2, s03: 1, s04: 3, s05: 1 } },
  'v0.2 (6面, best付き)': { stars: { s01: 3, s02: 3, s03: 2, s04: 3, s05: 1, s06: 3 }, best: { s01: 4.2, s02: 9.1 } },
  'v0.5 (ヒント・デイリー・連続日数)': { stars: first(18), best: {}, hints: { s03: 2 }, daily: { '2026-12-17': { stars: 3, moves: 7 } }, streak: { last: '2026-12-17', n: 2 }, tickets: 1, chapAward: { 1: 1 } },
  'v0.22 (コイン・魚・きせかえ)': { stars: first(45), best: {}, hints: {}, daily: {}, streak: { last: '', n: 0 }, tickets: 0, chapAward: { 1: 1, 2: 1, 3: 1, 4: 1 }, wear: 'scarf', lastCh: 5, endless: { best: 7 }, coins: { free: 120, paid: 0 }, fish: { s41: 2 }, fcomp: { s41: 1 }, own: { scarf: 1 }, xmas: {}, badges: { first: 1 }, nohint: {}, tut: 1, dailyOpen: 1 },
  'v0.28 (全面クリア・すべての項目)': { stars: Object.fromEntries(ids.map(id => [id, 3])), best: {}, hints: {}, daily: {}, streak: { last: '2026-12-18', n: 5, best: 5 }, tickets: 2, chapAward: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1 }, wear: null, lastCh: 7, endless: { best: 12 }, coins: { free: 300, paid: 0 }, fish: {}, fcomp: {}, own: {}, home: null, xmas: {}, badges: {}, nohint: {}, nohintMig: 1, tkx: {}, dailyOpen: 1, tut: 1, ed: { map: '' }, mine: [], nick: 'テスト' },
  '知らない項目と消えた面のid': { stars: { s01: 3, s07: 2, zz99: 3 }, future: { x: 1 } },
  '壊れたJSON': '{"stars":{"s01":3',
};

const srv = await serve();
const { browser, open } = await launch();
const fails = [];

for (const [name, data] of Object.entries(SAVES)) {
  const issues = [];
  const { ctx, page, errors } = await open();
  await page.goto(srv.url, { waitUntil: 'networkidle' });
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, typeof data === 'string' ? data : JSON.stringify(data)]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const stars = typeof data === 'string' ? {} : data.stars;
  const starOf = i => stars[ids[i]] || 0;
  const expTotal = ids.reduce((a, id) => a + (stars[id] || 0), 0);
  const expOpen = i => i === 0 || starOf(i) > 0 || starOf(i - 1) > 0;

  try {
    // ステージ選択を開く（案内やトーストが出ていても DOM の click で）
    await page.evaluate(() => { const b = document.getElementById('pick'); if (b && !b.hidden) b.click(); else document.getElementById('play').click(); });
    await page.waitForTimeout(800);
    const onSelect = await page.$eval('#select', e => !e.hidden);
    if (onSelect) {
      const total = +(await page.textContent('#starTotal'));
      if (total !== expTotal) issues.push(`★の合計 ${total}≠${expTotal}`);
      // 章ごとに面ボタンの解放を確かめる
      const tabs = await page.$$eval('#ctabs button', bs => bs.map(b => ({ ch: +b.dataset.ch, open: !b.classList.contains('lock') }))); // カギの章タブは disabled ではなく .lock（P-5 押すとカギのカードまでスクロール）
      for (const t of tabs.length ? tabs : [{ ch: 1, open: true }]) {
        if (t.open !== expOpen((t.ch - 1) * 10)) issues.push(`第${t.ch}章タブ 解放${t.open}≠${expOpen((t.ch - 1) * 10)}`);
        if (!t.open) continue;
        if (tabs.length) { await page.$eval(`#ctabs button[data-ch="${t.ch}"]`, b => b.click()); await page.waitForTimeout(150); }
        const btns = await page.$$eval('#stages button', bs => bs.map(b => ({ i: +b.dataset.i, open: !b.disabled, n: (b.querySelector('span')?.textContent.match(/★/g) || []).length - (b.querySelector('span i')?.textContent.length || 0) })));
        for (const b of btns) {
          if (b.open !== expOpen(b.i)) issues.push(`${b.i + 1}面 解放${b.open}≠${expOpen(b.i)}`);
          if (b.open && b.n !== starOf(b.i)) issues.push(`${b.i + 1}面 ★${b.n}≠${starOf(b.i)}`);
        }
      }
    } else if (typeof data !== 'string' && Object.keys(stars).length) issues.push('ステージ選択が開けない');

    // 1面をクリアしても、前のセーブが残る
    await page.evaluate(() => PS.start(0)); await page.waitForTimeout(2700);
    const path = await page.evaluate(async () => (await import('./js/engine.js')).solveState(PS.s).map(m => [m.id, m.dir]));
    for (const [p, d] of path) { await step(page, p, d); await settle(page); }
    await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).catch(() => issues.push('1面のクリア画面が出ない'));
    await page.waitForTimeout(1500);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    const after = await page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, SAVE_KEY);
    if (!after?.stars) issues.push('セーブが読めなくなった');
    else {
      for (const [id, n] of Object.entries(stars)) if ((after.stars[id] || 0) < n) issues.push(`${id} の★が ${n}→${after.stars[id] || 0} に減った`);
      if (!after.stars[ids[0]]) issues.push('1面のクリアが保存されない');
      if (typeof data === 'object') for (const k of Object.keys(data)) if (!(k in after)) issues.push(`セーブの項目 ${k} が消えた`);
    }
  } catch (e) { issues.push('例外: ' + e.message.split('\n')[0]); }
  if (errors.length) issues.push('ページのエラー: ' + errors.join(' | '));
  console.log(`${issues.length ? 'NG' : 'OK'}  ${name}${issues.length ? '\n    ' + issues.join('\n    ') : ''}`);
  if (issues.length) fails.push(name);
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails.length ? `\nNG: ${fails.join(', ')}` : '\n旧セーブ互換 OK');
process.exit(fails.length ? 1 : 0);
