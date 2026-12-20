// スワイプの検査（第5期 P71）: 軽いスワイプで動く・盤のまわりから始めても近いペンギンが動く・
// 下スワイプをブラウザに渡さない（LINE の中ではミニアプリが小さくなる誤操作のもと）・スクロールが要る所は指で動く。
// 実際のタッチ（CDP Input.dispatchTouchEvent）で試す。LINE 実機での最小化そのものはここでは再現できない。
import { serve, launch } from './lib.mjs';
const srv = await serve(); const { browser, open } = await launch();
const fails = []; const ng = m => { fails.push(m); console.log('NG ' + m); };
const V = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

async function mk(W, H, q = '') {
  const { page, ctx, errors } = await open({ viewport: { width: W, height: H } });
  await page.goto(srv.url + '?nosw' + q); await page.waitForFunction(() => window.PS && PS.STAGES);
  const cdp = await ctx.newCDPSession(page);
  const drag = async (x, y, dx, dy, steps = 4) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / steps, y: y + dy * i / steps }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(200);
  };
  const spy = () => page.evaluate(() => { window.__tm = []; if (!window.__spy) { window.__spy = 1; addEventListener('touchmove', e => setTimeout(() => window.__tm.push(e.defaultPrevented), 0), { passive: true, capture: true }); } });
  const prevented = () => page.evaluate(() => window.__tm);
  return { page, ctx, drag, spy, prevented, errors };
}
const st = async (page, i) => { await page.evaluate(i => PS.start(i), i); await page.waitForTimeout(2600); };
const mv = page => page.$eval('#mv', e => +e.textContent);
const info = page => page.evaluate(() => { const s = PS.s, E = PS.E, pgs = [...document.querySelectorAll('#board .pg')];
  const pens = s.pens.filter(p => !p.home && !p.kid).map(p => { const r = pgs[s.pens.indexOf(p)].getBoundingClientRect(); return { id: p.id, x: r.x + r.width / 2, y: r.y + r.height / 2, dirs: ['up', 'down', 'left', 'right'].filter(d => E.slide(E.clone(s), p.id, d)) }; });
  return { pens, cell: document.querySelector('#grid .cell').getBoundingClientRect().width }; });
const at = (page, id) => page.evaluate(id => { const q = PS.s.pens.find(q => q.id === id); return q.r + ',' + q.j; }, id);
const solve = async page => { const sol = await page.evaluate(() => (PS.E.solveState(PS.E.clone(PS.s)) || []).map(m => [m.id ?? m[0], m.dir ?? m[1]]));
  for (const [id, d] of sol) { await page.evaluate(([id, d]) => PS.go(id, d), [id, d]); await page.waitForTimeout(1300); } await page.waitForTimeout(1500); };
const allStopped = (t, name) => { if (!t.length || !t.every(x => x)) ng(`${name}: 下スワイプの touchmove を止めていない（${t.filter(x => x).length}/${t.length}）`); };

// 1) ゲーム画面 390×753
{
  const { page, ctx, drag, spy, prevented, errors } = await mk(390, 753);
  for (const d of [10, 12]) { await st(page, 2); const p = (await info(page)).pens[0], dir = p.dirs[0], m0 = await mv(page);
    await drag(p.x, p.y, V[dir][0] * d, V[dir][1] * d); await page.waitForTimeout(1500);
    const moved = (await mv(page)) !== m0; if (d >= 12 && !moved) ng(`${d}px のスワイプで動かない`); if (d < 12 && moved) ng(`${d}px で動いた（指が触れただけで動く）`); }
  let n = 0, okN = 0; const miss = [];
  for (const i of [1, 2, 5, 8]) for (const off of ['up', 'down', 'left', 'right']) {
    await st(page, i); const I = await info(page); const p = I.pens[0], dir = p.dirs[0]; if (!dir) continue;
    const b = await at(page, p.id); await drag(p.x + V[off][0] * I.cell * .8, p.y + V[off][1] * I.cell * .8, V[dir][0] * 16, V[dir][1] * 16); await page.waitForTimeout(1600);
    n++; if ((await at(page, p.id)) !== b) okN++; else miss.push(`${i}面 ${off}へ0.8マス→${dir}`); }
  if (okN < n) ng(`ペンギンの横0.8マスから始めたスワイプで動かない ${n - okN}/${n}: ${miss.join(' ')}`);
  await st(page, 2); { const p = (await info(page)).pens[0];
    await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300); const a = await page.$('.arw.on');
    if (!a) ng('タップしても向きの矢印が出ない'); else { const m0 = await mv(page), bb = await a.boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(1600); if ((await mv(page)) !== m0 + 1) ng('矢印を押しても動かない'); } }
  await st(page, 2); await spy(); await drag(195, 12, 0, 120, 6); allStopped(await prevented(), 'ゲーム画面の上端');
  await spy(); { const I = await info(page); await drag(I.pens[0].x, I.pens[0].y, 0, 120, 6); } allStopped(await prevented(), 'ペンギンの上');
  await page.$eval('#gBack', e => e.click()); await page.waitForTimeout(500);
  await spy(); await drag(195, 12, 0, 120, 6); allStopped(await prevented(), '≡メニューの背景');
  await page.$eval('#gmGo', e => e.click()); await page.waitForTimeout(400);
  await solve(page);
  if (!(await page.$eval('#over', e => !e.hidden))) ng('クリア画面が開かない（検査の前提）');
  await spy(); await drag(195, 8, 0, 120, 6); allStopped(await prevented(), 'クリア画面の背景');
  for (const [n, q] of [['タイトル', ''], ['ステージ選択', '&show=select']]) { await page.goto(srv.url + '?nosw' + q); await page.waitForTimeout(1500); await spy(); await drag(195, 12, 0, 120, 6); allStopped(await prevented(), n + 'の上端'); }
  if (errors.length) ng('pageerror: ' + errors.join(' / '));
  await ctx.close();
}
// 2) スクロールが要る所は指で動く（360×460）
{
  const { page, ctx, drag } = await mk(360, 460, '&dev=1');
  const check = async name => {
    const S = await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.offsetParent && /(auto|scroll)/.test(getComputedStyle(e).overflowY + getComputedStyle(e).overflowX) && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2))
      .map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.className.toString().slice(0, 20), v: e.scrollHeight > e.clientHeight + 2, x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
    if (!S.length) ng(`${name}: スクロールする入れ物がない（検査の前提）`);
    for (const s of S) { await drag(s.x, s.y, s.v ? 0 : -120, s.v ? -120 : 0, 10); await page.waitForTimeout(600);
      const after = await page.evaluate(([x, y, v]) => { let e = document.elementFromPoint(x, y); while (e && !(v ? e.scrollTop : e.scrollLeft)) e = e.parentElement; return e ? 1 : 0; }, [s.x, s.y, s.v]);
      if (!after) ng(`${name} の ${s.id}（${s.v ? '縦' : '横'}）が指でスクロールできない`); } };
  await page.goto(srv.url + '?nosw&dev=1&show=select'); await page.waitForTimeout(1500); await check('ステージ選択');
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForTimeout(1500); await page.$eval('#tSet', e => e.click()); await page.waitForTimeout(800); await check('せってい');
  await page.goto(srv.url + '?nosw&dev=1&show=zukan'); await page.waitForTimeout(1500); await check('ずかん');
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件:\n  ${fails.join('\n  ')}` : '\nスワイプ OK');
process.exit(fails.length ? 1 : 0);
