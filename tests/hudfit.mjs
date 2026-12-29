// ゲーム上バー（≡・ST・手数/最短・タイム・🏠・🔊）の文字が重ならないか（12/20 加藤さんの実機で「手数0 / 最短3」が重なっていた）。
// 幅 320〜480 × いちばん長くなる表示（面番号 300・きょうの1問 12/31・どこまでも ∞999、手数 199、最短 19、タイム 59:59）で、
// ① バーが横にあふれない ② となりの部品どうしが重ならない ③ pill の中の文字どうしが重ならず、枠からはみ出さない ④ 🏠 などボタンの絵が細くつぶれない を見る。
// 手数の表（目標・いま・あと）が、どの幅・低い画面・文字1.3倍でも枠からはみ出さず、数が合っているかも見る。
// 下のボタン列（もどす・さいしょから・おわる・ヒント）の字の切れと、ヒントの丸のかぶりも見る（ファイルの最後）。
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
  // R-2: 面の帯の先頭（#bSt）に日本語が入るとき（おしょうがつ 4/5・おためし・れんしゅう・12/31の面）。和文の太字で出て、面名・最速・最短とぶつからず、帯からはみ出さない。
  //   お正月の4面目（面名がいちばん長い「おせちのじゅうばこ」）を本物の入口から開き、あとは文字だけ入れかえる
  if ([320, 340, 390].includes(W)) {
    await page.goto(srv.url + '?nosw&dev=1&event=newyear'); await page.waitForFunction(() => window.PS && PS.STAGES);
    await page.evaluate(() => { PS.save.newyear = { ny1: 3, ny2: 3, ny3: 3 }; document.getElementById('newyear').click(); });
    await page.waitForFunction(() => /4\/5/.test(document.getElementById('bSt').textContent), null, { timeout: 6000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
    for (const [t, nm, best] of [[null, null, ''], ['おしょうがつ 4/5', 'おせちのじゅうばこ', '最速 59:59'], ['バレンタイン 5/5', 'さんにんでおうちへ', '最速 59:59'], ['12/31の面', 'ペンギンのクリスマス', ''], ['れんしゅう', 'おせちのじゅうばこ', '最速 59:59'], ['おためし', 'ペンギンのクリスマス', '']]) {
      const bad = await page.evaluate(([t, nm, best]) => {
        const $ = id => document.getElementById(id), R = e => e.getBoundingClientRect(), out = [], st = $('bSt');
        if (t) { st.textContent = t; $('bName').textContent = nm; $('bBest').hidden = !best; $('bBest').textContent = best; $('op').textContent = '19'; }
        const cs = getComputedStyle(st), bd = $('band'), kids = [...bd.querySelector('.btop').children].filter(e => R(e).width > 0), rg = document.createRange();
        if (!/^"?M PLUS Rounded 1c/.test(cs.fontFamily) || +cs.fontWeight < 700) out.push(`和文の太字でない (${cs.fontWeight} ${cs.fontFamily})`);
        rg.selectNodeContents(st); const tr = [...rg.getClientRects()].filter(r => r.width > 0);
        if (new Set(tr.map(r => Math.round(r.top))).size > 1) out.push('2行に折れる');
        for (const r of tr) if (r.left < R(bd).left + 2 || r.right > R(bd).right - 2) out.push('文字が帯からはみ出す');
        for (const k of kids) if (R(k).left < R(bd).left - 0.5 || R(k).right > R(bd).right + 0.5 || R(k).top < R(bd).top - 0.5) out.push(`${k.id || k.className} が帯からはみ出す`);
        for (let a = 0; a < kids.length; a++) for (let b = a + 1; b < kids.length; b++) { const p = R(kids[a]), q = R(kids[b]); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5) out.push(`${kids[a].id || kids[a].className} と ${kids[b].id || kids[b].className} が重なる`); }
        if (R(bd).right > innerWidth + 0.5 || R(bd).left < -0.5) out.push('帯が画面からはみ出す');
        return [`${st.textContent}`, [...new Set(out)]];
      }, [t, nm, best]);
      if (!t && !/おしょうがつ 4\/5/.test(bad[0])) fails.push(`${W}px お正月の4面が開かない（#bSt=${bad[0]}）`);
      if (bad[1].length) fails.push(`${W}px 帯 [${bad[0]}${nm ? ' / ' + nm : ''}] ${bad[1].join('・')}`);
    }
  }
  if (errors.length) fails.push(`${W}px pageerror: ${errors.join(' / ')}`);
  await page.close();
}
// 帯の面の名前: 最速の記録がある面（もう一度あそぶ人）でも「まっすぐお…」と切れない。入りきらない幅では「最速」の札の方を出さない
const BW = [320, 340, 360, 375, 390, 414, 430, 480]; let bandN = 0;
for (const W of BW) {
  const { page, errors } = await open({ viewport: { width: W, height: 740 } });
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForFunction(() => window.PS && PS.STAGES);
  await page.evaluate(() => document.fonts.ready);
  // 長い名前（9字より上は全部、8・7字は先頭から少し）＋報告のあった2面・4面＋3けたの面番号＋短い名前の1面
  // 幅390・320 は300面ぜんぶ（短い名前でも、魚の数や「最速」の札とならぶと入りきらない面があった: 149面「うず…」など）。全部の面に★3と最速を入れて見る
  const full = W === 390 || W === 320 || !!process.env.ALLNAMES;
  const list = await page.evaluate(all => { const len = s => [...s.name].length, pick = new Set([0, 1, 3, 109, 299]); let k8 = 0, k7 = 0; PS.STAGES.forEach((s, i) => { if (all || len(s) >= 9 || len(s) === 8 && k8++ < 4 || len(s) === 7 && k7++ < 4) pick.add(i); }); for (const i of pick) { PS.save.best[PS.STAGES[i].id] = 59900; if (all) PS.save.stars[PS.STAGES[i].id] = 3; } return [...pick]; }, full);
  for (const i of list) {
    await page.evaluate(i => PS.start(i), i); await page.waitForTimeout(full ? 40 : 120);
    const bad = await page.evaluate(() => {
      const $ = id => document.getElementById(id), out = [], R = e => e.getBoundingClientRect(), n = $('bName'), top = n.parentElement, band = R($('band'));
      const rg = document.createRange(); rg.selectNodeContents(n); // 1px でも入りきらないと「…」になるので、ゆるみなし・小数の幅でも見る（+1px のゆるみで「うみのおしょう…」を見のがしていた）
      if (n.scrollWidth > n.clientWidth || rg.getBoundingClientRect().width > R(n).width + 0.05) out.push(`面の名前が切れる（${n.scrollWidth} > ${n.clientWidth}px）`);
      const kids = [...top.children].filter(e => !e.hidden && R(e).width > 0);
      for (const e of kids) if (R(e).left < band.left - 0.5 || R(e).right > band.right + 0.5) out.push(`${e.id || e.className} が帯からはみ出す`);
      for (let a = 0; a < kids.length; a++) for (let b = a + 1; b < kids.length; b++) { const p = R(kids[a]), q = R(kids[b]); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5) out.push(`${kids[a].id || kids[a].className} と ${kids[b].id || kids[b].className} が重なる`); }
      return { out, best: !$('bBest').hidden, name: n.textContent, h: Math.round(band.height) };
    });
    bandN++;
    if (process.env.ALLNAMES) console.log(`${W}px ${i + 1}面「${bad.name}」最速の札 ${bad.best ? 'あり' : 'なし'} 帯の高さ${bad.h}`);
    if (i === 0 && W >= 414 && !bad.best) bad.out.push('名前が短いのに「最速」の札が出ていない');
    if (bad.out.length) fails.push(`${W}px 帯 ${i + 1}面「${bad.name}」 ${bad.out.join('・')}`);
  }
  if (errors.length) fails.push(`${W}px 帯 pageerror: ${errors.join(' / ')}`);
  await page.close();
}
// 下のボタン列（もどす・さいしょから・［おわる］・ヒント）: 字がボタンのふちで切れない／ヒントの右上の丸（3・🎟3・0）と字が重ならない／列が画面の外に出ない（2026-12-26）。
// どこまでもペンギンはボタンが4つ。v1.4.0 までは「さいしょから」が「さいしょか」で切れ、ヒント券の丸（🎟3）が「ヒント」の「ト」にかぶっていた
let rowN = 0;
for (const W of [320, 330, 331, 340, 360, 374, 375, 390, 399, 400, 412, 430, 480]) {
  const { page, errors } = await open({ viewport: { width: W, height: 740 } });
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForFunction(() => window.PS && PS.STAGES);
  await page.evaluate(() => document.fonts.ready);
  for (const mode of ['ふつうの面', 'どこまでも']) {
    if (mode === 'どこまでも') { await page.evaluate(() => document.getElementById('eRandBtn').click()); await page.waitForFunction(() => document.getElementById('game').classList.contains('endless') && !document.getElementById('quit').hidden && document.getElementById('grid').children.length > 0, null, { timeout: 30000 }); }
    else await page.evaluate(() => PS.start(10));
    await page.waitForTimeout(200);
    for (const badge of mode === 'どこまでも' ? ['1', '0'] : ['3', '🎟3', '🎟99', '0']) {
      const bad = await page.evaluate(badge => {
        const $ = id => document.getElementById(id), out = [], R = e => e.getBoundingClientRect(), vw = innerWidth, hb = $('hb'), hn = $('hn');
        hn.textContent = badge; hb.classList.toggle('ticket', badge.startsWith('🎟')); hb.classList.toggle('zero', badge === '0');
        const btns = [...document.querySelectorAll('#game .bar.bottom button')].filter(b => !b.hidden && R(b).width > 0), nr = R(hn);
        for (const b of btns) {
          const br = R(b), name = b.id === 'hb' ? 'ヒント' : b.textContent.trim();
          if (br.left < -0.5 || br.right > vw + 0.5) out.push(`「${name}」が画面の外`);
          for (const k of b.id === 'hb' ? [...b.querySelectorAll('.hi,.ht')].filter(e => getComputedStyle(e).display !== 'none') : [b]) {
            const rg = document.createRange(); rg.selectNodeContents(k); const t = rg.getBoundingClientRect();
            if (t.left < br.left + 3 || t.right > br.right - 3) out.push(`「${name}」の字がふちで切れる（左${Math.round(t.left - br.left)}・右${Math.round(br.right - t.right)}px）`);
            // 丸と字: 横に1pxもあいていなくて、字の上のはし（行の高さの余りを引いた所）が丸の下のはしより上なら重なり
            if (b.id === 'hb' && nr.left - t.right < 1 && t.top + (t.height - parseFloat(getComputedStyle(k).fontSize)) / 2 < nr.bottom) out.push(`ヒントの丸「${badge}」が字にかぶる（横 ${Math.round((nr.left - t.right) * 10) / 10}px）`);
          }
        }
        if (nr.right > vw + 0.5) out.push('ヒントの丸が画面の外');
        for (let a = 0; a < btns.length; a++) for (let b = a + 1; b < btns.length; b++) { const p = R(btns[a]), q = R(btns[b]); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5) out.push(`${btns[a].id} と ${btns[b].id} が重なる`); }
        if (!btns.some(b => b.id === 'hb') || btns.length < 3) out.push('ボタンが足りない');
        return out;
      }, badge);
      rowN++;
      if (bad.length) fails.push(`${W}px 下のボタン列（${mode}・丸「${badge}」） ${bad.join('・')}`);
    }
  }
  if (errors.length) fails.push(`${W}px 下のボタン列 pageerror: ${errors.join(' / ')}`);
  await page.close();
}
// 文字1.3倍（Android の文字サイズ設定は LINE の中でも効く）: ふつうの面で「さいしょから」の字がボタンからはみ出して、となりのヒントにかぶらない。
// tests/homefit.mjs と同じやり方（スタイルシートの font-size をすべて1.3倍に書きかえる）。どこまでもペンギン（ボタン4つ）の1.3倍は、まだ入りきらない幅があるので見ていない
for (const W of [320, 360, 375, 393, 412]) {
  const { page, errors } = await open({ viewport: { width: W, height: 740 } });
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForFunction(() => window.PS && PS.STAGES);
  await page.evaluate(() => document.fonts.ready); await page.evaluate(() => PS.start(10)); await page.waitForTimeout(200);
  await page.evaluate(z => { const px = v => v.replace(/(\d+(?:\.\d+)?)px/, (m, n) => (n * z).toFixed(2) + 'px');
    const walk = rules => { for (const r of rules) { if (r.cssRules) walk(r.cssRules); if (!r.style) continue; const fs = r.style.getPropertyValue('font-size'); if (/px/.test(fs)) r.style.setProperty('font-size', px(fs), r.style.getPropertyPriority('font-size')); } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) {} } dispatchEvent(new Event('resize')); }, 1.3);
  await page.waitForTimeout(300);
  const bad = await page.evaluate(() => {
    const R = e => e.getBoundingClientRect(), out = [], vw = innerWidth, btns = [...document.querySelectorAll('#game .bar.bottom button')].filter(b => !b.hidden && R(b).width > 0);
    for (const b of btns) { const br = R(b), rg = document.createRange(); rg.selectNodeContents(b.id === 'hb' ? (b.querySelector('.ht').offsetParent ? b.querySelector('.ht') : b.querySelector('.hi')) : b); const t = rg.getBoundingClientRect();
      if (t.left < br.left - 0.5 || t.right > br.right + 0.5) out.push(`「${b.id === 'hb' ? 'ヒント' : b.textContent.trim()}」の字がボタンからはみ出す（左${Math.round(t.left - br.left)}・右${Math.round(br.right - t.right)}px）`);
      if (br.left < -0.5 || br.right > vw + 0.5) out.push(`${b.id} が画面の外`); }
    for (let a = 0; a < btns.length; a++) for (let b = a + 1; b < btns.length; b++) { const p = R(btns[a]), q = R(btns[b]); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5) out.push(`${btns[a].id} と ${btns[b].id} が重なる`); }
    return out;
  });
  rowN++;
  if (bad.length) fails.push(`${W}px 下のボタン列（ふつうの面・文字1.3倍） ${bad.join('・')}`);
  if (errors.length) fails.push(`${W}px 下のボタン列 1.3倍 pageerror: ${errors.join(' / ')}`);
  await page.close();
}
// 手数の表（加藤さん 2026-12-29）: 目標・いま・あと の3つが、枠からはみ出さず・重ならず・画面の中。「あと」＝目標−いま、こえたら赤い「オーバー」。メモリは目標の数
let goalN = 0;
await Promise.all([[320, 568], [360, 460], [375, 603], [390, 740], [430, 900]].map(async ([W, H]) => {
  const { page, errors } = await open({ viewport: { width: W, height: H } });
  await page.goto(srv.url + '?nosw&dev=1'); await page.waitForFunction(() => window.PS && PS.STAGES); await page.evaluate(() => document.fonts.ready);
  for (const z of [1, 1.3]) {
    if (z > 1) await page.evaluate(z => { const px = v => v.replace(/(\d+(?:\.\d+)?)px/, (m, n) => (n * z).toFixed(2) + 'px');
      const walk = rules => { for (const r of rules) { if (r.cssRules) walk(r.cssRules); if (!r.style) continue; const fs = r.style.getPropertyValue('font-size'); if (/px/.test(fs)) r.style.setProperty('font-size', px(fs), r.style.getPropertyPriority('font-size')); } };
      for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) {} } }, z);
    for (const [i, mv] of [[0, 0], [299, 5], [299, 18], [299, 19], [299, 188]]) {
      const bad = await page.evaluate(async ([i, mv]) => {
        PS.start(i); PS.s.moves = mv; PS.hud(); await new Promise(r => setTimeout(r, 700));
        const $ = id => document.getElementById(id), R = e => e.getBoundingClientRect(), out = [], o = PS.s.opt, rg = document.createRange();
        const cs = [...document.querySelectorAll('#mvs .mvc')], big = cs.map(c => parseFloat(getComputedStyle(c.querySelector('b')).fontSize));
        if (+$('op').textContent !== o || +$('mv').textContent !== mv || +$('lf').textContent !== Math.abs(o - mv)) out.push(`数が合わない ${$('mvs').innerText}`);
        if ($('lfL').textContent !== (mv > o ? 'オーバー' : 'あと')) out.push(`見出しが「${$('lfL').textContent}」`);
        if ($('mPips').children.length !== o || $('mPips').querySelectorAll('.on').length !== Math.min(o, mv)) out.push('メモリの数が合わない');
        if (Math.min(...big) < 25) out.push(`数字が小さい ${big}`);
        for (const c of cs) { rg.selectNodeContents(c); const t = rg.getBoundingClientRect(), r = R(c); if (t.left < r.left + 1 || t.right > r.right - 1) out.push(`「${c.innerText.replace(/\s/g, '')}」が枠からはみ出す（左${Math.round(t.left - r.left)}・右${Math.round(r.right - t.right)}）`); if (r.left < 0 || r.right > innerWidth) out.push('画面の外'); }
        if (R($('ud')).bottom > innerHeight + 1) out.push('下のボタン列が画面の外');
        return out;
      }, [i, mv]);
      goalN++; if (bad.length) fails.push(`${W}x${H} 文字${z}倍 手数の表 [${i + 1}面 ${mv}手] ${bad.join('・')}`);
    }
  }
  if (errors.length) fails.push(`${W}x${H} 手数の表 pageerror: ${errors.join(' / ')}`);
  await page.close();
}));
await browser.close(); srv.close();
console.log(fails.length ? `NG ${fails.length}件\n  ${fails.join('\n  ')}` : `OK  上バーは ${WIDTHS.length}幅 × ${CASES.length}通りで重ならない／帯の面の名前は ${bandN}通りで切れない／手数の表は ${goalN}通りで収まる・数が合う／下のボタン列は ${rowN}通りで字が切れない・丸がかぶらない`);
process.exit(fails.length ? 1 : 0);
