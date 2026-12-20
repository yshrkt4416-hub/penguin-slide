// ゲーム上バー（≡・ST・手数/最短・タイム・🏠・🔊）の文字が重ならないか（12/20 加藤さんの実機で「手数0 / 最短3」が重なっていた）。
// 幅 320〜480 × いちばん長くなる表示（面番号 300・きょうの1問 12/31・どこまでも ∞999、手数 199、最短 19、タイム 59:59）で、
// ① バーが横にあふれない ② となりの部品どうしが重ならない ③ pill の中の文字どうしが重ならず、枠からはみ出さない ④ 🏠 などボタンの絵が細くつぶれない を見る。
//   node tests/hudfit.mjs
import { serve, launch } from './lib.mjs';
const WIDTHS = [320, 340, 360, 375, 390, 393, 412, 414, 430, 480];
const CASES = [['1', '0', '3', '0.0'], ['300', '199', '19', '59.9'], ['12/31', '88', '12', '9:59'], ['∞999', '199', '19', '59:59']];
const srv = await serve(); const { browser, open } = await launch();
const fails = [];
for (const W of WIDTHS) {
  const { page, errors } = await open({ viewport: { width: W, height: 740 } });
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForFunction(() => window.PS && PS.STAGES);
  await page.evaluate(() => PS.start(PS.STAGES.length - 1)); await page.waitForTimeout(400);
  for (const [lv, mv, op, tm] of CASES) {
    await page.evaluate(([lv, mv, op, tm]) => { const $ = id => document.getElementById(id); $('lvn').textContent = lv; $('mv').textContent = mv; $('op').textContent = op; $('tm').textContent = tm; dispatchEvent(new Event('resize')); }, [lv, mv, op, tm]);
    await page.waitForTimeout(80);
    const bad = await page.evaluate(() => {
      const out = [], bar = document.querySelector('#game .bar'), R = e => e.getBoundingClientRect();
      const kids = [...bar.children].filter(e => R(e).width > 0);
      if (bar.scrollWidth > bar.clientWidth + 1 || R(bar).right > innerWidth + 0.5) out.push(`バーがあふれる +${bar.scrollWidth - bar.clientWidth}px`);
      for (let k = 1; k < kids.length; k++) if (R(kids[k - 1]).right > R(kids[k]).left + 0.5) out.push(`${kids[k - 1].id || kids[k - 1].className} と ${kids[k].id || kids[k].className} が重なる`);
      for (const sv of bar.querySelectorAll('button svg')) { const r = R(sv); if (r.width && Math.abs(r.width - r.height) > 2) out.push(`ボタンの絵がつぶれる ${Math.round(r.width)}x${Math.round(r.height)}`); }
      for (const p of kids.filter(e => e.classList.contains('pill'))) {
        // 見えている文字そのもの（テキストと ::before は Range では測れないので、テキストノード＋要素の箱の両方）を左から順に並べて比べる
        const pr = R(p), rs = [], rg = document.createRange(), tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode());) { if (!n.textContent.trim()) continue; rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 0.5) rs.push(r); }
        for (const r of rs) if (r.right > pr.right - 1.5 || r.left < pr.left + 1.5) out.push(`「${p.textContent.trim()}」の文字が枠からはみ出す`);
        rs.sort((a, b) => a.left - b.left);
        for (let k = 1; k < rs.length; k++) if (rs[k - 1].right > rs[k].left + 0.5) out.push(`「${p.textContent.trim()}」の中で文字が重なる`);
        for (const c of p.querySelectorAll('*')) if (R(c).width > 0 && c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'inline') out.push(`「${p.textContent.trim()}」の中身が箱より広い`);
      }
      return [...new Set(out)];
    });
    if (bad.length) fails.push(`${W}px [${lv} / ${mv} / ${op} / ${tm}] ${bad.join('・')}`);
  }
  if (errors.length) fails.push(`${W}px pageerror: ${errors.join(' / ')}`);
  await page.close();
}
await browser.close(); srv.close();
console.log(fails.length ? `NG ${fails.length}件\n  ${fails.join('\n  ')}` : `OK  上バーは ${WIDTHS.length}幅 × ${CASES.length}通りで重ならない`);
process.exit(fails.length ? 1 : 0);
