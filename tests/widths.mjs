// CI 8: 幅ごと・季節ごとの見た目検査（第3期、テスト係）。
// 幅 320/340/375/390/430（高さはその幅の代表的なスマホ）× 日付（ふだん・クリスマス・お正月＋ふりかえり）で主な画面を開き、
//   ・横スクロール／画面の外に切れるボタンや文字（スクロールする入れ物の中は除く）
//   ・ボタンどうし、ボタンと文字（版表記 .ver など）の重なり
//   ・ボタンの文字の切れ（scrollWidth > clientWidth）
//   ・日本語の文が1字だけ次の行に落ちていないか（「…クリ／ア」）
// を見る。既知の問題は KNOWN に理由つきで書くと「既知」と出して赤にしない（直したら消す）。
// スクショは test-results/widths/ に保存（CI では成果物 widths）。
//   node tests/widths.mjs            ぜんぶ
//   WIDTHS=390 node tests/widths.mjs  幅をしぼる（カンマ区切り）
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, step, settle, SAVE_KEY } from './lib.mjs';

const SIZES = [[320, 568], [340, 640], [375, 667], [390, 844], [430, 932]].filter(([w]) => !process.env.WIDTHS || process.env.WIDTHS.split(',').includes(String(w)));
const DATES = { plain: '2027-01-12T10:00:00+09:00', xmas: '2026-12-22T10:00:00+09:00', newyear: '2027-01-01T10:00:00+09:00', hina: '2027-03-02T10:00:00+09:00', white: '2027-03-13T10:00:00+09:00' };
// 既知の問題: 「幅x高さ/画面ラベル」→ 理由。中身が一致する問題だけ見のがす（ほかの問題が出たら赤）。
const KNOWN = {
};
const OUT = new URL('../test-results/widths/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const { stages } = JSON.parse(readFileSync(new URL('../stages/stages.json', import.meta.url)));
const ids = stages.map(s => s.id);
const VET = { stars: Object.fromEntries(ids.slice(0, 40).map((id, k) => [id, [2, 7, 11, 35].includes(k) ? 2 : 3])), lastCh: 2, coins: { free: 500, paid: 0 }, tickets: 2, tut: 1, dailyOpen: 1, nohintMig: 1, first: '20261201', badges: { first: 1 }, streak: { last: '', n: 0, best: 3 }, fish: { s01: 1 } };

const inspect = (page, root) => page.evaluate(([root]) => {
  const W = innerWidth, H = innerHeight, out = [];
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '')) + (e.innerText ? `「${e.innerText.replace(/\s+/g, ' ').trim().slice(0, 14)}」` : '');
  if (document.documentElement.scrollWidth > W + 1) out.push(`横スクロールが出る (幅 ${document.documentElement.scrollWidth}px)`);
  const scope = document.getElementById(root);
  const visible = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && !e.closest('[hidden]'); };
  const scroller = (e, ax) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p)[ax]; if ((o === 'auto' || o === 'scroll') && (ax === 'overflowX' ? p.scrollWidth > p.clientWidth : p.scrollHeight > p.clientHeight)) return true; } return false; };
  const btns = [...scope.querySelectorAll('button, a, input, select')].filter(visible);
  const texts = [...scope.querySelectorAll('h1,h2,h3,p,small,b,label,li,.ver')].filter(e => visible(e) && e.innerText?.trim());
  for (const e of [...btns, ...texts]) {
    const r = e.getBoundingClientRect();
    if (!scroller(e, 'overflowX') && (r.left < -1 || r.right > W + 1)) out.push(`${name(e)} が横に切れる (${Math.round(r.left)}〜${Math.round(r.right)}px)`);
    if (!scroller(e, 'overflowY') && (r.top < -1 || r.bottom > H + 1)) out.push(`${name(e)} が${r.top < -1 ? '上' : '下'}に切れる (${Math.round(r.top)}〜${Math.round(r.bottom)}px / 高さ${H})`);
  }
  for (const e of btns) if (getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 2) out.push(`${name(e)} の文字が切れる`);
  // 見出しなど1行の文字が自分の枠からはみ出して、となりのボタンの下にもぐる（例: ステージ選択の h2 と 📖）
  for (const e of texts) { if (e.tagName === 'SMALL') continue; const cs = getComputedStyle(e); if (cs.whiteSpace === 'nowrap' && e.scrollWidth > e.clientWidth + 4) out.push(`${name(e)} の文字が枠からはみ出す (${e.scrollWidth}>${e.clientWidth}px)`); }
  // 重なり: ボタン×ボタン、ボタン×（ボタンの外の）文字
  const hit = (p, q) => { const ix = Math.min(p.right, q.right) - Math.max(p.left, q.left), iy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); return ix > 3 && iy > 3 ? `${Math.round(ix)}×${Math.round(iy)}px` : ''; };
  for (let a = 0; a < btns.length; a++) for (let b = a + 1; b < btns.length; b++) {
    if (btns[a].contains(btns[b]) || btns[b].contains(btns[a])) continue;
    const h = hit(btns[a].getBoundingClientRect(), btns[b].getBoundingClientRect()); if (h) out.push(`${name(btns[a])} と ${name(btns[b])} が重なる (${h})`);
  }
  for (const t of texts) {
    if (t.closest('button, a')) continue;
    for (const b of btns) { if (b.contains(t) || t.contains(b)) continue; const h = hit(t.getBoundingClientRect(), b.getBoundingClientRect()); if (h) out.push(`${name(t)} と ${name(b)} が重なる (${h})`); }
  }
  // 1字だけの行（日本語の文。テキストノードごとに1字ずつ行の位置を数える）
  const rg = document.createRange();
  // 1字だけの行は要素ごと（中の span に分かれた文も合わせて）に数える
  for (const e of [...btns, ...texts]) {
    if (texts.some(t => t !== e && e.contains(t))) continue; // 中の文の要素の方で数える
    const all = e.innerText.replace(/\s+/g, ''); if (all.length < 4 || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(all)) continue;
    const tops = [], wk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = wk.nextNode(); n; n = wk.nextNode()) for (let i = 0; i < n.length; i++) { if (/\s/.test(n.textContent[i])) continue; rg.setStart(n, i); rg.setEnd(n, i + 1); const q = rg.getClientRects()[0]; if (q && q.width) tops.push(Math.round(q.top)); }
    const lines = [...new Set(tops)].sort((a, b) => a - b); if (lines.length < 2) continue;
    const last = tops.filter(t => Math.abs(t - lines[lines.length - 1]) < 3).length;
    if (last === 1) out.push(`${name(e)} の「${all.slice(-6)}」が1字だけ次の行に落ちる`);
  }
  return [...new Set(out)];
}, [root]);

const srv = await serve();
const { browser, open } = await launch();
const fails = [], known = [];
let errorsSeen = [];
async function check(page, root, label, key) {
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
  let issues = await inspect(page, root);
  const k = KNOWN[key];
  if (k) { const kn = issues.filter(i => k.re.test(i)); if (kn.length) known.push(`${key}: ${k.why}`); issues = issues.filter(i => !k.re.test(i)); }
  await page.screenshot({ path: new URL(`${key.replace(/[^\w-]+/g, '_')}.png`, OUT).pathname });
  console.log(`${issues.length ? 'NG' : 'OK'}  ${key}${k && issues.length === 0 ? '（既知あり）' : ''}${issues.length ? '\n    ' + issues.join('\n    ') : ''}`);
  if (issues.length) fails.push(key);
}
async function pageAt(w, h, when, save, q = '') {
  const r = await open({ viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1 });
  await r.page.addInitScript(t => { const off = t - Date.now(); const O = Date; class F extends O { constructor(...a) { if (a.length) super(...a); else super(O.now() + off); } static now() { return O.now() + off; } } window.Date = F; }, new Date(when).getTime());
  if (save) await r.page.addInitScript(([k, v]) => { if (!sessionStorage.seeded) { localStorage.setItem(k, v); sessionStorage.seeded = 1; } }, [SAVE_KEY, JSON.stringify(save)]);
  await r.page.goto(srv.url + q, { waitUntil: 'networkidle' }); await r.page.waitForTimeout(1500);
  await r.page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  errorsSeen = r.errors; return r;
}
const home = async page => { await page.goto(srv.url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); };
// イベントの帯（R-1）: 題（b）は n/5 のとき1行、クリア後に折れるなら「ペンギンの」の後だけ。丸（.xp）は1行で、赤い札（small）とも題とも重ならない。ホームは縦にスクロールしない
const EVKEYS = ['xmas', 'newyear', 'setsubun', 'valentine', 'hina', 'white'];
const evBand = (page, key, n) => page.evaluate(([key, n]) => {
  const b = document.getElementById(key), t = b.querySelector('b'), xp = b.querySelector('.xp'), sm = b.querySelector('small'), xf = b.querySelector('.xf'), out = [];
  const R = e => e.getBoundingClientRect(), rg = document.createRange();
  const lines = el => { const o = []; let last = null; const wk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let nd = wk.nextNode(); nd; nd = wk.nextNode()) for (let i = 0; i < nd.length; i++) { rg.setStart(nd, i); rg.setEnd(nd, i + 1); const top = Math.round(rg.getBoundingClientRect().top); if (last === null || Math.abs(top - last) > 3) { o.push(''); last = top; } o[o.length - 1] += nd.data[i]; } return o; };
  const box = el => { rg.selectNodeContents(el); const rs = [...rg.getClientRects()].filter(r => r.width > 0); return { left: Math.min(...rs.map(r => r.left)), right: Math.max(...rs.map(r => r.right)), top: Math.min(...rs.map(r => r.top)), bottom: Math.max(...rs.map(r => r.bottom)) }; };
  const hit = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5;
  const tl = lines(t), xl = lines(xp), tb = box(t), br = R(b), tt = document.getElementById('title');
  if (xl.join('') !== (n >= 5 ? 'クリア！' : `${n}/5`)) out.push(`丸が「${xl.join('')}」（${n}/5 のはず）`);
  if (n < 5 ? tl.length !== 1 : !(tl.length === 1 || (tl.length === 2 && tl[0] === 'ペンギンの'))) out.push(`題が「${tl.join('／')}」と折れる`);
  if (xl.length !== 1) out.push(`丸が「${xl.join('／')}」と折れる`);
  if (hit(R(xp), R(sm))) out.push('丸と札（small）が重なる');
  if (hit(tb, R(xp))) out.push('題と丸が重なる');
  if (hit(tb, R(sm))) out.push('題と札（small）が重なる');
  if (xf && R(xf).width && hit(tb, R(xf))) out.push('題と絵が重なる');
  if (tb.left < br.left + 2 || tb.right > br.right - 2 || tb.top < br.top || tb.bottom > br.bottom || R(xp).right > br.right - 2) out.push('題か丸が帯からはみ出す');
  if (br.left < 0 || br.right > innerWidth) out.push('帯が画面からはみ出す');
  if (tt.scrollHeight > tt.clientHeight) out.push(`ホームが縦にスクロールする (${tt.scrollHeight}>${tt.clientHeight})`);
  return out;
}, [key, n]);
// ごほうびの札（R-3）: 「○○をゲット！」が折れるなら「を」の後だけ。「つける」と重ならない
const getbLines = page => page.evaluate(() => {
  const g = document.getElementById('getb'); if (g.hidden) return ['#getb が出ていない'];
  const b = g.querySelector('b'), rg = document.createRange(), o = []; let last = null;
  const wk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); for (let nd = wk.nextNode(); nd; nd = wk.nextNode()) for (let i = 0; i < nd.length; i++) { rg.setStart(nd, i); rg.setEnd(nd, i + 1); const top = Math.round(rg.getBoundingClientRect().top); if (last === null || Math.abs(top - last) > 3) { o.push(''); last = top; } o[o.length - 1] += nd.data[i]; }
  rg.selectNodeContents(b); const right = Math.max(...[...rg.getClientRects()].map(r => r.right)), out = [];
  if (!(o.length === 1 || (o.length === 2 && o[0].endsWith('を') && o[1] === 'ゲット！'))) out.push(`#getb が「${o.join('／')}」と折れる`);
  if (right > g.querySelector('.gget').getBoundingClientRect().left - 1) out.push(`#getb「${o.join('')}」が「つける」にかかる`);
  return out;
});

try {
  for (const [w, h] of SIZES) {
    const sz = `${w}x${h}`;
    // はじめての人（ふだんの日）
    { const { page, ctx, errors } = await pageAt(w, h, DATES.plain, null);
      await check(page, 'title', 'title-first', `${sz}/title-first`);
      if (errors.length) fails.push(`${sz} エラー ${errors[0]}`); await ctx.close(); }
    // 40面クリアの人: 日付ごとのタイトル
    for (const [dn, when] of Object.entries(DATES)) {
      const { page, ctx, errors } = await pageAt(w, h, when, VET); await page.waitForTimeout(2000);
      await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
      await check(page, 'title', 'title', `${sz}/title-veteran@${dn}`);
      if (dn === 'newyear' && await page.$eval('#recap', e => !e.hidden).catch(() => false)) { await page.$eval('#recap', e => e.click()); await page.waitForTimeout(500); await check(page, 'recapSheet', 'recap', `${sz}/recap@${dn}`); }
      if (dn === 'plain') {
        await page.$eval('#pick', e => e.click()); await page.waitForTimeout(600); await check(page, 'select', 'select', `${sz}/select`);
        // えらぶ画面の「マフラーまで あと★n」カード（★20 まだの人）: 文字の矩形と進みバー .gbar が重ならない
        { const g = await pageAt(w, h, when, { tut: 1, dailyOpen: 1, nohintMig: 1, first: '20261201', stars: { [ids[0]]: 3, [ids[1]]: 2, [ids[2]]: 3 } });
          await g.page.$eval('#pick', e => e.click()); await g.page.waitForTimeout(600); await g.page.evaluate(() => document.fonts.ready);
          const hit = await g.page.evaluate(() => { const goal = document.querySelector('#wearbar .goal:not(.got)'), bar = goal?.querySelector('.gbar'); if (!goal || !bar || !bar.getBoundingClientRect().height) return ['「あと★n」のカードが出ていない'];
            const b = bar.getBoundingClientRect(), out = [], rg = document.createRange(), wk = document.createTreeWalker(goal.querySelector('p'), NodeFilter.SHOW_TEXT);
            for (let n = wk.nextNode(); n; n = wk.nextNode()) { if (!n.textContent.trim()) continue; rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top) > 0.5 && Math.min(q.right, b.right) - Math.max(q.left, b.left) > 0.5) out.push(`「${n.textContent.trim().slice(0, 12)}」(${Math.round(q.top)}〜${Math.round(q.bottom)}px) と .gbar (${Math.round(b.top)}〜${Math.round(b.bottom)}px) が重なる`); }
            return out; });
          console.log(`${hit.length ? 'NG' : 'OK'}  ${sz}/select-goal${hit.length ? '\n    ' + hit.join('\n    ') : ''}`); if (hit.length) fails.push(`${sz}/select-goal`);
          await g.ctx.close(); }
        for (const [btn, root] of [['#bdgBtn', 'badges'], ['#aboutBtn', 'about'], ['#daily', 'calSheet'], ['#tSet', 'setSheet'], ['#endless', 'eMode']]) {
          await home(page);
          const ok = await page.$eval(btn, e => { if (e.hidden) return false; e.click(); return true; }).catch(() => false);
          if (!ok) { console.log(`--  ${sz}/${root}: ${btn} が見えないので飛ばす`); continue; }
          await page.waitForTimeout(600); await check(page, root, root, `${sz}/${root}`);
          if (root === 'about') for (const k of ['privacy', 'terms']) { await page.$eval(`[data-legal="${k}"]`, e => e.click()); await page.waitForTimeout(300); await check(page, 'legal', k, `${sz}/${k}`); await page.$eval('#legalBack', e => e.click()); }
        }
        await home(page); await page.$eval('#pick', e => e.click()); await page.waitForTimeout(500);
        if (await page.$eval('#zkSel', e => (e.click(), true)).catch(() => false)) { await page.waitForTimeout(600); await check(page, 'zukan', 'zukan', `${sz}/zukan`); }
        await home(page); await page.$eval('#pick', e => e.click()); await page.waitForTimeout(500);
        if (await page.$eval('#wearbar button[data-shop]', e => (e.click(), true)).catch(() => false)) { await page.waitForTimeout(600); await check(page, 'shop', 'shop', `${sz}/shop`); }
        // 章の終わり（40面）を★2でクリア: 次の章の予告＋あと何手＋券＋最短の手順を見る
        await home(page); await page.evaluate(() => PS.start(39)); await page.waitForTimeout(2700);
        await check(page, 'game', 'game', `${sz}/game-40`);
        if (await page.$eval('#gBack', e => (e.click(), true)).catch(() => false)) { await page.waitForTimeout(400); await check(page, 'gMenu', 'menu', `${sz}/game-menu`); await page.$eval('#gmGo', e => e.click()); await page.waitForTimeout(300); }
        const det = await page.evaluate(async () => { const E = await import('./js/engine.js'); const s = PS.s; for (const p of s.pens) for (const d of ['up', 'down', 'left', 'right']) { const c = E.clone(s); const r = E.slide(c, p.id, d); if (!r || r.fall) continue; const sol = E.solveState(c); if (sol && sol.length + 1 > s.opt && sol.length + 1 <= s.opt + 3) return [p.id, d]; } return null; });
        if (det) { await step(page, ...det); await settle(page); }
        const path = await page.evaluate(async () => (await import('./js/engine.js')).solveState(PS.s).map(m => [m.id, m.dir]));
        for (const [p, d] of path) { await step(page, p, d); await settle(page); }
        await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2600);
        await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
        await check(page, 'over', 'clear', `${sz}/clear-ch4-star2`);
      }
      if (errors.length) fails.push(`${sz}@${dn} エラー ${errors[0]}`); await ctx.close();
    }
    // クリア画面がいちばん高くなる組み合わせ: 1章の他の9面を★2ずつ(18) → 5面を★2でクリア → 着せかえゲット＋章クリアの券＋あと何手で★3＋つぎの面
    { const { page, ctx, errors } = await pageAt(w, h, DATES.plain, { tut: 1, dailyOpen: 1, first: '20261201' });
      await page.evaluate(k => { const ids = PS.STAGES.map(s => s.id); localStorage.setItem(k, JSON.stringify({ tut: 1, dailyOpen: 1, nohintMig: 1, first: '20261201', stars: Object.fromEntries(ids.slice(0, 10).filter((_, i) => i !== 4).map(i => [i, 2])) })); }, SAVE_KEY);
      await home(page); await page.evaluate(() => PS.start(4)); await page.waitForTimeout(2700);
      const det = await page.evaluate(async () => { const E = await import('./js/engine.js'); const s = PS.s, n = E.solveState(s).length; for (const p of s.pens) for (const d of ['up', 'down', 'left', 'right']) { const c = E.clone(s); const r = E.slide(c, p.id, d); if (!r || r.fall || !r.cells.length) continue; const sol = E.solveState(c); if (sol && sol.length === n) return [p.id, d]; } return null; });
      if (det) { await step(page, ...det); await settle(page); }
      const path = await page.evaluate(async () => (await import('./js/engine.js')).solveState(PS.s).map(m => [m.id, m.dir]));
      for (const [p, d] of path) { await step(page, p, d); await settle(page); }
      await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2600);
      await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
      await check(page, 'over', 'clear', `${sz}/clear-wear-ticket-star2`);
      if (errors.length) fails.push(`${sz}@heavy エラー ${errors[0]}`); await ctx.close(); }
    // イベントの帯（R-1）: 全部のキー × 0/5・3/5・クリア後。お正月とクリスマス（ごほうびの名前がいちばん長い）は、つづけて5面目をクリアして #getb（R-3）も見る
    for (const key of EVKEYS) {
      const { page, ctx, errors } = await pageAt(w, h, DATES.plain, VET, '?event=' + key);
      const evIds = await page.evaluate(async key => (await (await fetch(`stages/${key}.json`)).json()).stages.map(s => s.id), key);
      const issues = [];
      for (const n of [0, 3, 5]) {
        if (n) { await page.evaluate(([key, evIds, n]) => { PS.save[key] = Object.fromEntries(evIds.slice(0, n).map(i => [i, 3])); document.getElementById('pick').click(); }, [key, evIds, n]); await page.waitForTimeout(400); await page.$eval('#selBack', e => e.click()); await page.waitForTimeout(900); }
        await page.evaluate(() => document.fonts.ready); await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
        issues.push(...(await evBand(page, key, n)).map(i => `${n}/5: ${i}`));
        if (n === 5) await page.screenshot({ path: new URL(`${sz}_band-${key}-done.png`, OUT).pathname });
      }
      if (key === 'newyear' || key === 'xmas') {
        await page.evaluate(([key, evIds]) => { PS.save[key] = Object.fromEntries(evIds.slice(0, 4).map(i => [i, 3])); document.getElementById(key).click(); }, [key, evIds]); await page.waitForTimeout(2900);
        const path = await page.evaluate(async () => (await import('./js/engine.js')).solveState(PS.s).map(m => [m.id, m.dir]));
        for (const [p, d] of path) { await step(page, p, d); await settle(page); }
        await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2600);
        issues.push(...await getbLines(page));
        await page.screenshot({ path: new URL(`${sz}_getb-${key}.png`, OUT).pathname });
      }
      console.log(`${issues.length ? 'NG' : 'OK'}  ${sz}/band-${key}${issues.length ? '\n    ' + issues.join('\n    ') : ''}`);
      if (issues.length) fails.push(`${sz}/band-${key}`);
      if (errors.length) fails.push(`${sz}@band-${key} エラー ${errors[0]}`); await ctx.close();
    }
  }
} catch (e) { fails.push('例外: ' + e.message.split('\n')[0]); console.error(e); }

await browser.close(); srv.close();
if (known.length) console.log(`\n既知（赤にしない）:\n  ${[...new Set(known)].join('\n  ')}`);
console.log(fails.length ? `\nNG: ${fails.join(', ')}` : `\n幅 ${SIZES.map(s => s[0]).join('/')} の表示 OK`);
process.exit(fails.length ? 1 : 0);
