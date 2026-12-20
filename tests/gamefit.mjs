// ゲーム画面が低い画面にも収まるか（12/20 の不具合: 360×460 で7行の盤だと下のボタン列が画面の外）
// 全面 × 低い画面4つで、下のボタン列（もどす・さいしょから・ヒント）が画面の中・盤が上下のバーと重ならない・
// 駒（ペンギン）がマスの真ん中にいる（外枠のふちの太さが変わってもずれない）を見る。
// SHARD=i/n で大きさを分ける（CI は2並列）。SIZES=360x460 のように絞れる。
import { serve, launch } from './lib.mjs';
const ALL = [[360, 460], [320, 504], [320, 568], [375, 603]];
const [si, sn] = (process.env.SHARD || '1/1').split('/').map(Number);
const SIZES = ALL.filter(([w, h], i) => (!process.env.SIZES || process.env.SIZES.split(',').includes(`${w}x${h}`)) && i % sn === si - 1);
const srv = await serve(); const { browser, open } = await launch();
const fails = [];
for (const [W, H] of SIZES) {
  const { page, errors } = await open({ viewport: { width: W, height: H } });
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForFunction(() => window.PS && PS.STAGES);
  const n = await page.evaluate(() => PS.STAGES.length); const bad = [];
  for (let i = 0; i < n; i++) {
    await page.evaluate(i => PS.start(i), i);
    await page.waitForTimeout(450);
    const r = await page.evaluate(() => {
      const R = e => e.getBoundingClientRect();
      const top = R(document.querySelector('#game .bar')), ft = R(document.querySelector('#game .bar.bottom')), bd = R(document.getElementById('board'));
      const cells = [...document.querySelectorAll('#grid .cell')], C = PS.s.C, pgs = [...document.querySelectorAll('#board .pg')];
      let off = 0; PS.s.pens.forEach((p, k) => { const c = cells[p.r * C + p.j], e = pgs[k]; if (!c || !e) return; const a = R(c), b = R(e); off = Math.max(off, Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2)); });
      return { ft: Math.round(ft.bottom), bdTop: Math.round(bd.top), bdBot: Math.round(bd.bottom), topBot: Math.round(top.bottom), ftTop: Math.round(ft.top), right: Math.round(bd.right), off: Math.round(off * 10) / 10, cell: Math.round(R(cells[0]).width), RC: PS.s.R + 'x' + C };
    });
    const why = [];
    if (r.ft > H + 1) why.push(`下のボタン列が画面の外 +${r.ft - H}px`);
    if (r.bdBot > r.ftTop + 1 || r.bdTop < r.topBot - 1) why.push('盤が上下のバーと重なる');
    if (r.right > W + 1) why.push('盤が右にはみ出し');
    if (r.off > 1.5) why.push(`駒がマスの真ん中から横に ${r.off}px`);
    if (why.length) bad.push(`${i + 1}面(${r.RC} マス${r.cell}px) ${why.join('・')}`);
  }
  if (errors.length) bad.push('pageerror: ' + errors.join(' / '));
  console.log(`${bad.length ? 'NG' : 'OK'}  ${W}x${H}  ${n}面${bad.length ? `\n    ${bad.slice(0, 10).join('\n    ')}${bad.length > 10 ? `\n    …ほか ${bad.length - 10}件` : ''}` : ''}`);
  fails.push(...bad.map(b => `${W}x${H} ${b}`));
  await page.close();
}
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件` : '\nゲーム画面はどの低い画面にも収まる');
process.exit(fails.length ? 1 : 0);
