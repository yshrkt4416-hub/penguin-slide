// 章のとびら（章の1面目に初めて入るときに出る 絵・「第n章」・章名・詩・「はじめる」。.chdoor）:
// 「はじめる」が、クリア画面の「つぎへ」（#oNext）と同じ場所・同じ大きさで下に固定されているか（12/26 会議 P-1。親指を動かさずに「つぎへ → はじめる」と進めるように）。
// 320×504・360×460・390×753・480×900 × 第2〜30章の29枚で、
// ① 絵・「第n章」・章名・詩の下端が、ボタンの上端より 6px 以上うえ ② 絵が上に切れない ③ 部品どうしが重ならない
// ④ 文字が横にはみ出さない・切れない（scrollWidth > clientWidth なし） ⑤ 章名が1行（幅320で第19章「よにんでしゅっぱつ」・第23章「ワープのちえくらべ」が2行に折れていた）
// ⑥ ボタンの中心の高さと大きさが、同じ画面の ?show=clear の #oNext と同じ を見る。
// 「つぎへ」と同じ場所になったので、二度押しで とびらを見ずに飛ばないことも見る（出てから0.4秒は押しても無視する）:
// ⑦ 出てすぐの押し（150ms あけて2回）では消えない → 0.45秒より後の押しで閉じて、その章の1面目が始まる（どの画面・どの章でも）
// ⑧ 390×753 で20面を本当にクリアして「つぎへ」を二度押し → とびらが残る → 0.5秒後の押しで閉じて21面が始まる。
// とびらは open({ tut: true }) のときだけ出る（ふだんの検査は __noTut で出さない）。?dev=1 で全面をひらき、PS.start で章の1面目へ。
//   node tests/door.mjs（SIZES=320x504,… CHS=19,23 でしぼれる。SHOT=フォルダ で画面を残す）
import { serve, launch, SAVE_KEY } from './lib.mjs';
import { mkdirSync } from 'node:fs';

const SIZES = (process.env.SIZES || '320x504,360x460,390x753,480x900').split(',').map(x => x.split('x').map(Number));
const CHS = process.env.CHS ? process.env.CHS.split(',').map(Number) : Array.from({ length: 29 }, (_, i) => i + 2);
const SHOT = process.env.SHOT || '';
if (SHOT) mkdirSync(SHOT, { recursive: true });
const srv = await serve(), { browser, open } = await launch();
const bad = []; let checked = 0;
const ready = page => page.waitForFunction(() => window.PS && PS.STAGES.length >= 300);
const wipe = async (page, save) => { await page.goto(srv.url + 'nope.html'); await page.evaluate(([k, v]) => { localStorage.clear(); sessionStorage.clear(); if (v) localStorage.setItem(k, v); }, [SAVE_KEY, save ? JSON.stringify(save) : '']); };

// とびらの部品の場所（文字は Range で、字そのものの箱を取る）
const measure = page => page.evaluate(() => {
  const d = document.querySelector('.chdoor'), a = document.getElementById('app').getBoundingClientRect();
  const tr = el => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter(x => x.width > 0); };
  const box = rs => rs.length ? { t: Math.min(...rs.map(r => r.top)), b: Math.max(...rs.map(r => r.bottom)), l: Math.min(...rs.map(r => r.left)), r: Math.max(...rs.map(r => r.right)) } : null;
  const lines = el => new Set(tr(el).map(r => Math.round(r.top))).size;
  const p = d.querySelector('p'), h2 = d.querySelector('h2'), sm = d.querySelector('small'), go = d.querySelector('.cd-go'), art = d.querySelector('.cc-art');
  const artR = [...art.querySelectorAll('svg,span,i')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
  const g = go.getBoundingClientRect();
  return { a: { t: a.top, b: a.bottom, l: a.left, r: a.right, h: a.height }, art: box(artR), sm: box(tr(sm)), h2: box(tr(h2)), p: box(tr(p)), gt: box(tr(go)),
    go: { t: g.top, b: g.bottom, l: g.left, r: g.right, h: g.height, w: g.width }, pLines: lines(p), h2Lines: lines(h2),
    clip: [['詩', p], ['章名', h2], ['第n章', sm], ['ボタン', go]].filter(([, e]) => e.scrollWidth > e.clientWidth + 1).map(([n]) => n), name: h2.textContent };
});

for (const [w, h] of SIZES) {
  const vp = w + 'x' + h, { page, errors } = await open({ tut: true, viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  // 1) クリア画面の #oNext の場所と大きさ（?show=clear はセーブを書かない）
  await wipe(page);
  await page.goto(srv.url + '?show=clear&n=12&stars=3&nosw'); await page.waitForSelector('#over:not([hidden])'); await page.waitForTimeout(700);
  const nx = await page.evaluate(() => { const a = document.getElementById('app').getBoundingClientRect(), r = document.getElementById('oNext').getBoundingClientRect(); return { cy: r.top + r.height / 2 - a.top, h: r.height, w: r.width, l: r.left - a.left }; });
  // 2) とびら: tut2.all = 1（吹き出しを出さない）＋ ?dev=1（全面ひらく）
  await wipe(page, { tut2: { all: 1 }, tut: 1 });
  await page.goto(srv.url + '?dev=1&nosw'); await ready(page); await page.waitForTimeout(500);
  let minGap = 1e9, minTop = 1e9, minArt = 1e9, goCy = 0, goH = 0;
  for (const c of CHS) {
    const tag = `${vp} 第${c}章`;
    // ⑦ とびらを出して、すぐにボタンのまん中を2回押す（150ms あけて）。押すのは「その座標のいちばん手前の部品」＝指で押したのと同じ
    const early = await page.evaluate(async i => {
      PS.start(i);
      const d = document.querySelector('.chdoor'); if (!d) return null;
      const t0 = performance.now(), hit = () => { const r = d.querySelector('.cd-go').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); e?.click(); return !!e?.closest('.cd-go'); };
      const h1 = hit(); await new Promise(r => setTimeout(r, 150)); const h2 = d.isConnected && hit();
      return { h1, h2, dt: performance.now() - t0, still: d.isConnected };
    }, (c - 1) * 10);
    if (!early) { bad.push(`${tag}: とびらが出ない`); continue; }
    checked++;
    if (!early.h1) bad.push(`${tag}: 「はじめる」のまん中が押せない（ほかの部品が手前にある）`);
    if (!early.still) { if (early.dt < 380) bad.push(`${tag}: 出てすぐの押し（0.4秒以内）でとびらが消えた`); else console.log(`  （${tag}: 端末がおそくて、出てすぐの押しを確かめられなかった ${Math.round(early.dt)}ms）`); await page.waitForTimeout(150); continue; }
    await page.waitForTimeout(320); // 出てから 0.45秒より後（.3s のフェードも終わっている）
    const m = await measure(page), e = [];
    if (SHOT) await page.screenshot({ path: `${SHOT}/door-${vp}-ch${c}.png` });
    const cy = (m.go.t + m.go.b) / 2 - m.a.t;
    if (Math.abs(cy - nx.cy) > 1.5) e.push(`ボタンの中心の高さ ${cy.toFixed(1)}px ≠ つぎへ ${nx.cy.toFixed(1)}px`);
    if (Math.abs(m.go.h - nx.h) > 1 || Math.abs(m.go.w - nx.w) > 1 || Math.abs(m.go.l - m.a.l - nx.l) > 1) e.push(`ボタンの大きさ ${m.go.w.toFixed(0)}x${m.go.h.toFixed(0)} ≠ つぎへ ${nx.w.toFixed(0)}x${nx.h.toFixed(0)}`);
    if (m.go.b > m.a.b - 4 || m.go.l < m.a.l + 4 || m.go.r > m.a.r - 4) e.push('ボタンが画面のはしに付く/出る');
    for (const [k, n] of [['art', '絵'], ['sm', '第n章'], ['h2', '章名'], ['p', '詩']]) if (!m[k]) e.push(`${n} がない`); else if (m[k].b > m.go.t - 6) e.push(`${n} の下端 ${m[k].b.toFixed(0)} が ボタンの上端 ${m.go.t.toFixed(0)} に近い/かぶる`);
    if (m.art && m.sm && m.h2 && m.p) {
      if (m.art.t < m.a.t + 2) e.push(`絵が上に切れる（上端 ${m.art.t.toFixed(0)}）`);
      if (m.art.b > m.sm.t) e.push(`絵と「第n章」が重なる（${(m.art.b - m.sm.t).toFixed(1)}px）`);
      if (m.sm.b > m.h2.t + 1) e.push('「第n章」と章名が重なる');
      if (m.h2.b > m.p.t + 1) e.push('章名と詩が重なる');
      minGap = Math.min(minGap, m.go.t - m.p.b); minTop = Math.min(minTop, m.art.t - m.a.t); minArt = Math.min(minArt, m.sm.t - m.art.b);
    }
    for (const [k, n] of [['sm', '第n章'], ['h2', '章名'], ['p', '詩'], ['gt', 'ボタンの字']]) if (m[k] && (m[k].l < m.a.l + 4 || m[k].r > m.a.r - 4)) e.push(`${n} が横にはみ出す`);
    if (!m.gt || m.gt.l < m.go.l + 4 || m.gt.r > m.go.r - 4 || m.gt.t < m.go.t || m.gt.b > m.go.b) e.push('ボタンの字がボタンから出る');
    if (m.clip.length) e.push(`文字の切れ（scrollWidth > clientWidth）: ${m.clip.join('・')}`);
    if (m.h2Lines !== 1) e.push(`章名が${m.h2Lines}行`);
    goCy = cy; goH = m.go.h;
    // 0.45秒より後の押し（こんどは本物のマウスで、ボタンのまん中の座標を押す）で閉じて、その章の1面目が始まる
    await page.mouse.click((m.go.l + m.go.r) / 2, (m.go.t + m.go.b) / 2);
    const closed = await page.waitForSelector('.chdoor', { state: 'detached', timeout: 3000 }).then(() => true, () => false);
    if (!closed) { e.push('0.45秒より後に押しても閉じない'); await page.evaluate(() => document.querySelector('.chdoor')?.remove()); }
    else if (await page.textContent('#lvn') !== String((c - 1) * 10 + 1)) e.push(`閉じたあと ${(c - 1) * 10 + 1}面が始まらない（ST ${await page.textContent('#lvn')}）`);
    if (e.length) bad.push(`${tag}（${m.name}・詩${m.pLines}行）: ${e.join(' / ')}`);
    await page.waitForTimeout(100);
  }
  if (errors.length) bad.push(`${vp}: pageerror ${errors.join(' | ')}`);
  console.log(`${vp}: つぎへ 中心 ${nx.cy.toFixed(1)}px・高さ ${nx.h.toFixed(0)}px ／ はじめる 中心 ${goCy.toFixed(1)}px・高さ ${goH.toFixed(0)}px ／ 詩とボタンの間 いちばんせまい所 ${Math.round(minGap)}px・絵の上の空き ${Math.round(minTop)}px・絵と「第n章」の間 ${minArt.toFixed(1)}px`);
  await page.context().close();
}

// ⑧ 本当に20面をクリアして「つぎへ」を二度押し（1〜19面は★3・第2章のとびらは見た人。日付は ほかの検査と同じ 2027-01-12 に止める）
if (!process.env.CHS) {
  const { page, errors } = await open({ tut: true, viewport: { width: 390, height: 753 } });
  await page.clock.install({ time: new Date('2027-01-12T10:00:00+09:00') });
  await wipe(page); await page.goto(srv.url + '?nosw'); await ready(page);
  await page.evaluate(k => { const stars = Object.fromEntries(PS.STAGES.slice(0, 19).map(s => [s.id, 3])); localStorage.setItem(k, JSON.stringify({ ...PS.save, stars, tut2: { all: 1 }, tut: 1, door: { 2: 1 }, note: { day: 1, sneak: 1 }, dailyOpen: 1, first: '20270105', lastOpen: '20270112', mail: { at: '20270105', got: '20270106' } })); }, SAVE_KEY);
  await page.goto(srv.url + 'nope.html'); await page.evaluate(() => sessionStorage.clear());
  await page.goto(srv.url + '?nosw'); await ready(page); await page.waitForTimeout(800);
  await page.evaluate(() => PS.start(19)); await page.waitForTimeout(2600);
  const path = await page.evaluate(() => PS.E.solveState(PS.E.clone(PS.s)));
  for (const m of path) { await page.evaluate(m => PS.go(m.id, m.dir), m); await page.waitForTimeout(700); }
  const over = await page.waitForSelector('#over:not([hidden])', { timeout: 8000 }).then(() => true, () => false);
  if (!over) bad.push('二度押し: 20面のクリア画面が出ない');
  else {
    await page.waitForTimeout(3000);
    for (let k = 0; k < 12 && await page.$('.cfx'); k++) { await page.evaluate(() => { const c = document.querySelector('.cfx'); (c.querySelector('button') || c).click(); }); await page.waitForTimeout(700); } // コレクションなどの演出を閉じる
    await page.waitForTimeout(600);
    const bb = await page.$eval('#oNext', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    // 「つぎへ」のまん中を押す → 150ms 後に同じ場所をもう1回（その座標のいちばん手前の部品を押す＝指と同じ）
    const r = await page.evaluate(async ({ x, y }) => {
      const hit = () => { const e = document.elementFromPoint(x, y); e?.click(); return e ? (e.id || e.className || e.tagName) + '' : ''; };
      const h1 = hit(), t0 = performance.now(), d1 = !!document.querySelector('.chdoor');
      await new Promise(r => setTimeout(r, 150));
      const h2 = hit();
      return { h1, h2, dt: performance.now() - t0, d1, d2: !!document.querySelector('.chdoor'), lv: document.getElementById('lvn').textContent };
    }, bb);
    checked++;
    if (r.h1 !== 'oNext') bad.push(`二度押し: 「つぎへ」が押せない（手前に ${r.h1}）`);
    else if (!r.d1) bad.push('二度押し: 「つぎへ」で第3章のとびらが出ない');
    else if (!/cd-go/.test(r.h2)) bad.push(`二度押し: 「つぎへ」と同じ場所に「はじめる」がない（そこにあるのは ${r.h2}）`);
    else if (!r.d2 && r.dt < 380) bad.push(`二度押し: ${Math.round(r.dt)}ms 後の2回目でとびらが消えた（絵も詩も見ずに ${r.lv}面へ）`);
    else if (!r.d2) console.log(`  （二度押し: 端末がおそくて確かめられなかった ${Math.round(r.dt)}ms）`);
    else {
      await page.waitForTimeout(500); await page.mouse.click(bb.x, bb.y);
      const closed = await page.waitForSelector('.chdoor', { state: 'detached', timeout: 3000 }).then(() => true, () => false), lv = await page.textContent('#lvn');
      if (!closed || lv !== '21') bad.push(`二度押し: 0.5秒後の押しで ${closed ? '' : '閉じない・'}21面が始まらない（ST ${lv}）`);
      else console.log(`二度押し（390x753・20面の「つぎへ」）: ${Math.round(r.dt)}ms 後の2回目ではとびらが残る → 0.5秒後の押しで21面`);
    }
  }
  if (errors.length) bad.push(`二度押し: pageerror ${errors.join(' | ')}`);
  await page.context().close();
}
await browser.close(); srv.close();
console.log(`\n章のとびら: ${checked}通りを検査`);
if (bad.length) { console.error(`NG ${bad.length}件\n` + bad.join('\n')); process.exit(1); }
console.log('OK: 「はじめる」は「つぎへ」と同じ場所・同じ大きさ、文字のかぶり・切れ・はみ出しなし、章名は1行、二度押しでとびらは消えない');
