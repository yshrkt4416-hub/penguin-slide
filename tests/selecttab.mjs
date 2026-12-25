// P-5・C-12: ステージえらびのカギの章タブと、ホームのおしらせの帯の ×。
// 1) カギの章タブ（.ctab.lock）は押せる（disabled ではなく aria-disabled）。押すと面のリスト（#stages）だけがスクロールして、
//    「あと★いくつで開くか」のカギの章カード（.chcard.lock）が見える所に来る。章は開かない・面は始まらない・押しても沈まない。
//    カードが今の一覧にないとき（手前の章を見ているとき）は、カードのある章（開いている最後の章）に切りかえてから見せる。
//    開いている章タブは今までどおり切りかわる。320×504・360×640・390×844。
// 2) おしらせの帯（.nband）の × は、見た目 30×30 のまま、まわり 5px を押しても × になる（当たり 44×44）。
//    帯の本体（「見る」）のまん中は帯のまま。× の当たりは画面の中にあり、ホームのほかのボタンにかぶらない。ホームは1画面のまま。320・390・480。
// 3) V-4 ゲームの上バーの ≡・🏠・🔊 は、幅 320〜480 のどの表示（hudfit と同じ4通り）でも押せる幅が 36px 以上。バーはあふれない。
//   node tests/selecttab.mjs
import { serve, launch, SAVE_KEY } from './lib.mjs';

const srv = await serve(), { browser, open } = await launch();
const fails = [], ok = (c, m) => { console.log(`${c ? 'OK' : 'NG'}  ${m}`); if (!c) fails.push(m); };
const DAY = '2027-01-12T10:00:00+09:00'; // ふだんの日（イベントなし。週替わりのおしらせの帯が出る）

// セーブを入れてホームを開く。stars = n面までの★の数
async function env([w, h], n, star, extra = {}) {
  const o = await open({ viewport: { width: w, height: h } }), p = o.page;
  await p.clock.install({ time: new Date(DAY) });
  await p.goto(srv.url + '?nosw'); await p.waitForFunction(() => window.PS?.STAGES?.length >= 300);
  await p.evaluate(([k, n, star, extra]) => { const stars = Object.fromEntries(PS.STAGES.slice(0, n).map(s => [s.id, star]));
    localStorage.setItem(k, JSON.stringify({ ...PS.save, stars, tut: 1, tut2: { all: 1 }, dailyOpen: 1, nohintMig: 1, chMig: 1, ...extra })); sessionStorage.clear(); }, [SAVE_KEY, n, star, extra]);
  await p.reload(); await p.waitForFunction(() => window.PS?.STAGES?.length >= 300); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
  return o;
}

// ---------- 1) P-5 カギの章タブ ----------
const toSelect = async p => { await p.evaluate(() => { const b = document.getElementById('pick'); if (b && !b.hidden) b.click(); else document.getElementById('play').click(); }); await p.waitForTimeout(900); };
// 章タブ c のまん中（見えている所）と、そこを押したときに当たる物
const tabAt = (p, c) => p.evaluate(c => { const t = document.querySelector(`#ctabs .ctab[data-ch="${c}"]`); if (!t) return null; const r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
  return { x, y, hit: !!e && t.contains(e), top: e ? (e.id || e.className || e.tagName) + '' : 'none', lock: t.classList.contains('lock'), disabled: t.disabled, aria: t.getAttribute('aria-disabled') }; }, c);
const state = p => p.evaluate(() => { const R = e => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom) }; };
  const st = document.getElementById('stages'), k = st.querySelector('.chcard.lock'), line = k?.querySelector('.lockt'), first = st.querySelector('button[data-i]');
  return { select: !document.getElementById('select').hidden, game: !document.getElementById('game').hidden, cur: +(document.querySelector('#ctabs [aria-current]')?.dataset.ch || 0), first: first ? +first.dataset.i : -1,
    st: R(st), card: k && R(k), cardCh: k ? +k.dataset.ch : 0, line: line && R(line), text: line ? line.textContent.replace(/\s+/g, '') : '', scroll: Math.round(st.scrollTop), vh: innerHeight,
    moved: [scrollY, document.documentElement.scrollTop, document.getElementById('app').scrollTop, Math.round(document.getElementById('app').getBoundingClientRect().top)] }; });
// カギのカードの「あと★…」の行まで、リストの見える所（と画面）の中に入っているか
const cardSeen = s => !!s.card && !!s.line && s.card.t >= s.st.t - 1 && s.line.t >= s.st.t && s.line.b <= Math.min(s.st.b, s.vh) + 1;
const waitCard = p => p.waitForFunction(() => { const st = document.getElementById('stages'), l = st.querySelector('.chcard.lock .lockt'); if (!l) return false; const a = l.getBoundingClientRect(), b = st.getBoundingClientRect(); return a.top >= b.top && a.bottom <= Math.min(b.bottom, innerHeight) + 1; }, null, { timeout: 4000 }).catch(() => {});

for (const size of [[320, 504], [360, 640], [390, 844]]) {
  const sz = size.join('x');
  { // A: 1〜10面が★1（★10 < 15）→ 第2章がカギ。第1章を見ている
    const { ctx, page: p, errors } = await env(size, 10, 1);
    await toSelect(p);
    const t = await tabAt(p, 2), s0 = await state(p);
    ok(s0.select && t && t.lock, `${sz} A: えらぶ画面に第2章のカギのタブがある`);
    if (t) {
      ok(!t.disabled && t.aria === 'true', `${sz} A: カギのタブは disabled ではなく aria-disabled="true"（disabled=${t.disabled} aria=${t.aria}）`);
      ok(t.hit, `${sz} A: カギのタブのまん中を押せる（手前にある物: ${t.top}）`);
      // 押している間も沈まない（見た目はカギのまま）
      const look = () => p.evaluate(() => { const c = getComputedStyle(document.querySelector('#ctabs .ctab.lock')); return [c.transform, c.boxShadow, c.backgroundColor, c.opacity].join(' | '); });
      const rest = await look(); await p.mouse.move(t.x, t.y); await p.mouse.down(); await p.waitForTimeout(200); const down = await look(); await p.mouse.up();
      ok(rest === down, `${sz} A: カギのタブは押している間も見た目が同じ（${rest === down ? '沈まない' : rest + ' → ' + down}）`);
      await waitCard(p); await p.waitForTimeout(400);
      const s1 = await state(p);
      ok(cardSeen(s1) && s1.cardCh === 2, `${sz} A: 押すとカギの章カードが見える所に来る（カード ${s0.card?.t}〜${s0.card?.b} → ${s1.card?.t}〜${s1.card?.b}、条件の行 ${s1.line?.t}〜${s1.line?.b}、リスト ${s1.st.t}〜${s1.st.b}、スクロール ${s0.scroll} → ${s1.scroll}）`);
      ok(/あと★5/.test(s1.text), `${sz} A: カードに「あと★5」が書いてある（${s1.text}）`);
      ok(s1.select && !s1.game && s1.cur === 1 && s1.first === 0, `${sz} A: 章は開かない・面は始まらない（今の章 ${s1.cur}、はじめの面 ${s1.first + 1}、ゲーム画面 ${s1.game}）`);
      ok(s1.moved.every(v => v === 0), `${sz} A: 画面全体はずれない（scrollY・html・#app・#app の上 = ${s1.moved.join(',')}）`);
      const t2 = await tabAt(p, 2); ok(t2 && t2.lock && t2.aria === 'true', `${sz} A: 押した後もカギのタブのまま`);
    }
    ok(!errors.length, `${sz} A: エラーなし${errors.length ? ' ' + errors[0] : ''}`);
    await ctx.close();
  }
  { // B: 1〜10面が★3 → 第2章まで開いていて、第3章がカギ。開いているタブの切りかえと、手前の章からカギのタブを押したとき
    const { ctx, page: p, errors } = await env(size, 10, 3);
    await toSelect(p);
    const s0 = await state(p);
    ok(s0.select && s0.cur === 2 && s0.cardCh === 3, `${sz} B: えらぶ画面は第2章（つぎに遊ぶ章）で、下に第3章のカギのカードがある（今の章 ${s0.cur}、カード 第${s0.cardCh}章）`);
    let t = await tabAt(p, 1);
    if (t && t.hit) { await p.mouse.click(t.x, t.y); await p.waitForTimeout(500); }
    const s1 = await state(p);
    ok(t && !t.lock && s1.cur === 1 && s1.first === 0 && s1.scroll === 0 && !s1.card, `${sz} B: 開いている第1章のタブを押すと第1章に切りかわる（今の章 ${s1.cur}、はじめの面 ${s1.first + 1}、カギのカード ${s1.card ? 'あり' : 'なし'}）`);
    t = await tabAt(p, 3);
    ok(t && t.lock && t.hit && !t.disabled, `${sz} B: 第3章のカギのタブを押せる（手前にある物: ${t?.top}）`);
    if (t && t.hit) { await p.mouse.click(t.x, t.y); await waitCard(p); await p.waitForTimeout(400); }
    const s2 = await state(p);
    ok(cardSeen(s2) && s2.cardCh === 3 && s2.cur === 2, `${sz} B: 第1章を見ていてカギのタブを押すと、カギのカードのある第2章に切りかわってカードが見える（今の章 ${s2.cur}、カード ${s2.card?.t}〜${s2.card?.b}、条件の行 ${s2.line?.t}〜${s2.line?.b}、リスト ${s2.st.t}〜${s2.st.b}）`);
    ok(s2.select && !s2.game && s2.first === 10 && s2.moved.every(v => v === 0), `${sz} B: 面は始まらない・画面全体はずれない（はじめの面 ${s2.first + 1}、ずれ ${s2.moved.join(',')}）`);
    const locked = await p.$$eval('#ctabs .ctab', bs => bs.filter(b => b.classList.contains('lock')).map(b => +b.dataset.ch));
    ok(locked.length === 28 && locked[0] === 3, `${sz} B: 第3章からあとはカギのまま（カギのタブ ${locked.length} こ、はじめは第${locked[0]}章）`);
    t = await tabAt(p, 1);
    if (t && t.hit) { await p.mouse.click(t.x, t.y); await p.waitForTimeout(500); }
    const s3 = await state(p);
    ok(s3.cur === 1 && s3.first === 0 && s3.scroll === 0, `${sz} B: そのあとも開いているタブは切りかわる（今の章 ${s3.cur}）`);
    ok(!errors.length, `${sz} B: エラーなし${errors.length ? ' ' + errors[0] : ''}`);
    await ctx.close();
  }
}

// ---------- 2) C-12 おしらせの帯の × ----------
// 遊んだことのある人（12面クリア＝おしらせが開いている）のふだんの日のホーム。週替わりのおしらせの帯が出る
for (const size of [[320, 568], [390, 844], [480, 900], [320, 504], [360, 640]]) {
  const sz = size.join('x');
  const { ctx, page: p, errors } = await env(size, 12, 3, { door: { 2: 1 }, note: { day: 1, sneak: 1 } });
  const m = () => p.evaluate(() => {
    const nb = document.getElementById('nband'), t = document.getElementById('title'), de = document.documentElement;
    if (nb.hidden || !nb.getBoundingClientRect().height) return { hidden: true, cls: t.className };
    const x = nb.querySelector('.nx'), go = nb.querySelector('.ngo'), see = go.querySelector('b'), xr = x.getBoundingClientRect(), br = nb.getBoundingClientRect(), sr = see.getBoundingClientRect(), gr = go.getBoundingClientRect();
    const cx = xr.left + xr.width / 2, cy = xr.top + xr.height / 2;
    const at = (px, py) => { const e = document.elementFromPoint(px, py), b = e?.closest('button'); return b ? (b.className || b.id) : e ? 'ボタンでない所(' + (e.id || e.className || e.tagName) + ')' : 'none'; };
    // × の当たり = 見た目の四角 ＋ ::after の四角（inset がマイナスのぶん外へ広がる）
    const a = getComputedStyle(x, '::after'), has = a.content !== 'none' && a.position === 'absolute', n = v => has ? -(parseFloat(v) || 0) : 0;
    const hit = { l: xr.left - Math.max(0, n(a.left)), t: xr.top - Math.max(0, n(a.top)), r: xr.right + Math.max(0, n(a.right)), b: xr.bottom + Math.max(0, n(a.bottom)) };
    // ホームのほかの押せる物（帯の中は除く）と × の当たりのすきま（0 より小さい = かぶる）
    const others = [...document.querySelectorAll('button,a,[role=button]')].filter(e => !nb.contains(e) && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden')
      .map(e => { const r = e.getBoundingClientRect(), dx = Math.max(r.left - hit.r, hit.l - r.right), dy = Math.max(r.top - hit.b, hit.t - r.bottom); return { id: e.id || e.className, gap: Math.round(Math.max(dx, dy) * 10) / 10 }; }).sort((p, q) => p.gap - q.gap);
    return { id: nb.dataset.id, x: [xr.width, xr.height].map(v => Math.round(v * 10) / 10), band: [br.left, br.top, br.right, br.bottom].map(Math.round), hit: [hit.l, hit.t, hit.r, hit.b].map(Math.round), hitSize: [hit.r - hit.l, hit.b - hit.t].map(Math.round),
      around: { 左: at(xr.left - 5, cy), 上: at(cx, xr.top - 5), 右: at(xr.right + 5, cy), 下: at(cx, xr.bottom + 5), まん中: at(cx, cy) }, body: at(gr.left + gr.width / 2, gr.top + gr.height / 2), see: at(sr.left + sr.width / 2, sr.top + sr.height / 2),
      near: others.slice(0, 2), vw: innerWidth, vh: innerHeight, over: [t.scrollHeight - t.clientHeight, de.scrollHeight - innerHeight, de.scrollWidth - innerWidth], left5: [xr.left - 5, cy], cls: t.className.replace('screen', '').trim() };
  });
  const a = await m();
  if (a.hidden) { // 低い画面では帯をたたむ（#title.fit4 .nband{display:none}。おしらせは🔔の●で残る）ので、見る物がない
    ok(size[1] < 568, `${sz} 帯: 帯が出ている（出ていない。title の class = ${a.cls}）`); if (size[1] < 568) console.log(`--  ${sz} 帯: この大きさでは帯をたたむので見ない（${a.cls}）`);
    await ctx.close(); continue;
  }
  ok(a.x[0] === 30 && a.x[1] === 30, `${sz} 帯: × の見た目は 30×30 のまま（${a.x.join('×')}）`);
  ok(Object.values(a.around).every(v => v === 'nx'), `${sz} 帯: × のまわり 5px を押しても × になる（${Object.entries(a.around).map(([k, v]) => k + '=' + v).join(' ')}、当たり ${a.hitSize.join('×')}）`);
  ok(a.body === 'ngo' && a.see === 'ngo', `${sz} 帯: 帯の本体のまん中・「見る」のまん中は帯のまま（本体=${a.body} 見る=${a.see}）`);
  ok(a.hit[0] >= 0 && a.hit[1] >= 0 && a.hit[2] <= a.vw && a.hit[3] <= a.vh, `${sz} 帯: × の当たりは画面の中（当たり ${a.hit.join(',')}、帯 ${a.band.join(',')}、画面 ${a.vw}×${a.vh}）`);
  ok(a.near.length > 0 && a.near[0].gap > 0, `${sz} 帯: × の当たりはホームのほかのボタンにかぶらない（近い順に ${a.near.map(o => `${o.id} まで ${o.gap}px`).join('、')}）`);
  ok(a.over.every(v => v <= 0), `${sz} 帯: ホームは1画面のまま（title の縦のあふれ ${a.over[0]}、ページの縦 ${a.over[1]}・横 ${a.over[2]}）`);
  // × の左 5px（見た目の外）を押す → その おしらせ が既読になって帯が変わる。帯の本体の行き先（きせかえ・おしらせ一覧）は開かない
  await p.mouse.click(a.left5[0], a.left5[1]); await p.waitForTimeout(500);
  const r = await p.evaluate(id => ({ read: !!PS.save.newsRead?.[id], now: document.getElementById('nband').hidden ? '(帯なし)' : document.getElementById('nband').dataset.id, title: !document.getElementById('title').hidden, opened: [...document.querySelectorAll('.screen:not([hidden]),.over:not([hidden])')].map(e => e.id).filter(i => i !== 'title').join(',') }), a.id);
  ok(r.read && r.now !== a.id && r.title && !r.opened, `${sz} 帯: × の左 5px を押すと、とじる（既読 ${r.read}、帯 ${a.id} → ${r.now}、ほかに開いた物 ${r.opened || 'なし'}）`);
  ok(!errors.length, `${sz} 帯: エラーなし${errors.length ? ' ' + errors[0] : ''}`);
  await ctx.close();
}

// ---------- 3) V-4 上バーの ≡・🏠・🔊 は最小36px ----------
{
  const CASES = [['1', '0', '3', '0.0'], ['300', '199', '19', '59.9'], ['12/31', '88', '12', '9:59'], ['∞999', '199', '19', '59:59']]; // tests/hudfit.mjs と同じ（いちばん短い表示と、いちばん長くなる表示）
  const { ctx, page: p, errors } = await open({ viewport: { width: 320, height: 740 } });
  await p.goto(srv.url + '?nosw&dev=1'); await p.waitForFunction(() => window.PS?.STAGES?.length >= 300);
  await p.evaluate(() => PS.start(PS.STAGES.length - 1)); await p.waitForTimeout(2600);
  for (const W of [320, 340, 360, 375, 390, 414, 480]) {
    await p.setViewportSize({ width: W, height: 740 });
    const bad = [], seen = [];
    for (const c of CASES) {
      await p.evaluate(([lv, mv, op, tm]) => { const $ = id => document.getElementById(id); $('lvn').textContent = lv; $('mv').textContent = mv; $('op').textContent = op; $('tm').textContent = tm; dispatchEvent(new Event('resize')); }, c);
      await p.waitForTimeout(120);
      const r = await p.evaluate(() => { const bar = document.querySelector('#game .bar'); return { over: bar.scrollWidth - bar.clientWidth, btn: [...bar.querySelectorAll('button')].map(b => ({ id: b.id, w: Math.round(b.getBoundingClientRect().width * 10) / 10, h: Math.round(b.getBoundingClientRect().height) })).filter(b => b.w > 0) }; });
      seen.push(...r.btn.map(b => b.w));
      if (r.btn.length < 3) bad.push(`${c[0]}: ボタンが ${r.btn.length} こ`);
      for (const b of r.btn) if (b.w < 35.95 || b.h < 36) bad.push(`${c[0]}: ${b.id} が ${b.w}×${b.h}`);
      if (r.over > 1) bad.push(`${c[0]}: バーがあふれる +${r.over}px`);
    }
    ok(!bad.length, `幅${W} 上バー: ≡・🏠・🔊 は4通りとも 36px 以上・バーはあふれない（いちばん細いボタン ${Math.min(...seen)}px）${bad.length ? ' → ' + bad.join(' / ') : ''}`);
  }
  ok(!errors.length, `上バー: エラーなし${errors.length ? ' ' + errors[0] : ''}`);
  await ctx.close();
}

await browser.close(); srv.close();
if (fails.length) { console.error(`\nNG ${fails.length} 件:\n` + fails.map(f => '  ' + f).join('\n')); process.exit(1); }
console.log('\nえらぶ画面のカギの章タブ・おしらせの帯の ×・上バーのボタンの大きさ OK');
