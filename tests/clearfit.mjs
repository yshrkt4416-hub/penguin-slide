// クリア画面のカード: 行が多いとき（章の最後の面＝次の章の予告＋村のあかり＋ヒント券＋コレクション、マフラーをもらう7面、きょうの1問）に、
// 下の行が「もう一度／えらぶ／つぎへ」の段の下にもぐって 文字が途中で切れたり かくれたりしないか（低い画面）。
// ?show=clear はセーブを書かない＝ごほうびの行が出ないので、ここでは本当に遊んでクリアする（PS.start → PS.go）。
// 使い方: node tests/clearfit.mjs（SIZES=320x568,… NS=10,7 STARS=3,1 で しぼれる。REAL=1 で大きさごとに遊び直す。SHOT=フォルダ で画面を残す）
import { serve, launch, SAVE_KEY } from './lib.mjs';
import { mkdirSync } from 'node:fs';

const SIZES = (process.env.SIZES || '320x568,340x568,360x460,360x504,360x640,375x667').split(',').map(x => x.split('x').map(Number));
const NS = (process.env.NS || '10,7').split(',').map(Number), STARS = (process.env.STARS || '3,1').split(',').map(Number);
const REAL = !!process.env.REAL, SHOT = process.env.SHOT || '';
if (SHOT) mkdirSync(SHOT, { recursive: true });
const srv = await serve(), { browser, open } = await launch();
const bad = []; let checked = 0;

// カードの中で見えているはずの文字（と村の家の列）が、ボタンの段の上端より上にぜんぶ入っているか
const measure = page => page.evaluate(() => {
  const $ = id => document.getElementById(id), card = $('over').querySelector('.card'), row = card.querySelector('.row');
  const shown = e => { for (let p = e; p && p !== card.parentElement; p = p.parentElement) { const c = getComputedStyle(p); if (p.hidden || c.display === 'none' || c.visibility === 'hidden') return false; } return true; };
  const rt = row.getBoundingClientRect().top, ct = card.getBoundingClientRect().top, cut = [];
  for (const e of card.querySelectorAll('*')) {
    if (row.contains(e) || !shown(e)) continue;
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()), box = e.classList.contains('vil') || e.classList.contains('ncv') || e.classList.contains('gp');
    if (!own && !box) continue;
    let r = e.getBoundingClientRect();
    if (own && !box) { const g = document.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); }
    if (!r.height || !r.width) continue;
    const name = `${e.id || e.className || e.tagName}「${e.textContent.trim().slice(0, 14)}」y${Math.round(r.top)}-${Math.round(r.bottom)}`;
    if (r.bottom > rt + 1) cut.push(`${r.top >= rt - 1 ? 'かくれる' : '切れる'} ${name}（段の上端 ${Math.round(rt)}）`);
    if (r.top < ct - 1) cut.push(`上に切れる ${name}（カードの上端 ${Math.round(ct)}）`);
  }
  const W = innerWidth, H = innerHeight;
  for (const id of ['oRetry', 'oSel', 'oNext']) {
    const b = $(id); if (b.hidden || getComputedStyle(b).display === 'none') continue;
    const r = b.getBoundingClientRect();
    if (r.left < -0.5 || r.right > W + 0.5 || r.top < ct - 0.5 || r.bottom > H + 0.5) cut.push(`ボタン #${id} が画面の外 x${Math.round(r.left)}-${Math.round(r.right)} y${Math.round(r.top)}-${Math.round(r.bottom)}（${W}x${H}）`);
  }
  const topbar = document.querySelector('#game .bar')?.getBoundingClientRect().bottom || 0;
  if (ct < topbar - 1) cut.push(`カードが上のバーにかかる y${Math.round(ct)} < ${Math.round(topbar)}`);
  return { cut, sc: [card.scrollHeight, card.clientHeight], fc: [...card.classList].filter(c => /^fc\d/.test(c)).join(' '), h2: card.querySelector('h2').textContent, rows: [...card.querySelectorAll('.res > p,#o3,#opp,.nextch,.getb')].filter(shown).map(e => e.id || e.className).join(',') };
});
// 最短で解く（detour: さいしょに1手だけ遠回り＝★2で「あと1手 ちぢむ道が あるよ」の行が出る、行のいちばん多い形）
async function solve(page, detour) {
  if (detour) {
    const pre = await page.evaluate(() => { const E = PS.E, s = PS.s, k0 = E.solveState(E.clone(s)).length, ok = []; for (const p of s.pens) for (const d of ['up', 'down', 'left', 'right']) { if (p.kid || p.home) continue; const t = E.clone(s), r = E.slide(t, p.id, d); const rest = r && !r.fall && !E.won(t) && E.solveState(E.clone(t)); if (rest && rest.length + 1 > k0) ok.push({ id: p.id, dir: d, n: rest.length + 1 }); } ok.sort((x, y) => x.n - y.n); return ok[0]; });
    if (pre) { await page.evaluate(m => PS.go(m.id, m.dir), pre); await page.waitForTimeout(900); }
  }
  for (let k = 0; k < 60; k++) {
    const m = await page.evaluate(() => { const E = PS.E; if (E.won(PS.s)) return null; const sol = E.solveState(E.clone(PS.s)); return sol && sol[0]; });
    if (!m) break;
    await page.evaluate(m => PS.go(m.id, m.dir), m); await page.waitForTimeout(800);
  }
  await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 9000 });
  await page.waitForTimeout(2800); // コレクションの行は0.8秒後、あしたの予告は少しあとに足される
}
async function check(page, label, w, h) {
  const m = await measure(page); checked++;
  const over = m.sc[0] - m.sc[1];
  console.log(`${m.cut.length ? 'NG' : 'ok'} ${label} ${w}x${h} 中身${m.sc[0]}/見える${m.sc[1]} ${m.fc || '-'} 「${m.h2}」 ${m.rows}`);
  for (const c of m.cut) { console.log('   ' + c); bad.push(`${label} ${w}x${h}: ${c}`); }
  if (over > 1 && !m.cut.length) console.log(`   （${over}px スクロールできる。文字の切れはなし）`);
  if (SHOT) await page.screenshot({ path: `${SHOT}/${label.replace(/[^a-z0-9]+/gi, '_')}-${w}x${h}.png` });
}
async function run(label, sizes, prep, detour) {
  for (const group of REAL ? sizes.map(x => [x]) : [sizes]) {
    const [w, h] = group[0];
    const { page, ctx, errors } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await prep(page);
    await solve(page, detour);
    await check(page, label, w, h);
    for (const [w2, h2] of group.slice(1)) { // 同じクリア画面のまま大きさを変える（向きを変えた・キーボードが出たときと同じ道）
      await page.setViewportSize({ width: w2, height: h2 }); await page.waitForTimeout(450);
      await check(page, label, w2, h2);
    }
    if (errors.length) bad.push(`${label}: ページのエラー ${errors[0]}`);
    await ctx.close();
  }
}
const ready = page => page.waitForFunction(() => window.PS && PS.STAGES && PS.STAGES.length > 10);
// 本編: 1〜(n-1)面を ★sv でクリアずみの人が n面をクリアする
for (const n of NS) for (const sv of STARS) {
  await run(`${n}面 ★${sv}の人`, SIZES, async page => {
    await page.goto(srv.url + '?dev=1&nosw'); await ready(page);
    await page.evaluate(([k, n, sv]) => { const stars = {}; for (let i = 0; i < n - 1; i++) stars[PS.STAGES[i].id] = sv; localStorage.setItem(k, JSON.stringify({ tut: 1, tut2: { all: 1 }, nohintMig: 1, chMig: 1, dailyOpen: 1, badges: {}, coins: { free: 50, paid: 0 }, stars })); }, [SAVE_KEY, n, sv]);
    await page.goto(srv.url + '?nosw'); await ready(page);
    await page.evaluate(i => PS.start(i), n - 1); await page.waitForTimeout(2600);
  }, process.env.DETOUR ? process.env.DETOUR === '1' : n % 10 === 0);
}
// きょうの1問（🔥れんぞく・あしたの予告の行が出る）
if (!process.env.NODAILY) {
  const ymd = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
  await run('きょうの1問', SIZES, async page => {
    await page.goto(srv.url + '?dev=1&nosw'); await ready(page);
    await page.evaluate(k => { const stars = {}; for (let i = 0; i < 12; i++) stars[PS.STAGES[i].id] = 3; localStorage.setItem(k, JSON.stringify({ tut: 1, tut2: { all: 1 }, nohintMig: 1, chMig: 1, dailyOpen: 1, badges: {}, coins: { free: 50, paid: 0 }, stars })); }, SAVE_KEY);
    await page.goto(srv.url + `?nosw&daily=${ymd}`); await ready(page);
    await page.waitForFunction(() => PS.cur && PS.cur.daily && PS.s, null, { timeout: 9000 }); await page.waitForTimeout(2600);
  }, false);
}
await browser.close(); srv.close();
console.log(`\nクリア画面のカード: ${checked}通りを検査`);
if (bad.length) { console.error(`NG ${bad.length}件\n` + bad.join('\n')); process.exit(1); }
console.log('OK: 文字の切れ・かくれなし、ボタンは画面の中');
