// CI 2: 通しプレイ。最短手順だけでなく、タップ・動かない手・海や穴に落ちる手・寄り道・戻す・最初からを混ぜて、
// 指定した範囲の面を本物の画面でスワイプして解く。クリア画面・★・次へ が正しく出るかを見る。
//   node tests/play.mjs [from=1] [to=最後] [seed=1]
//   SHARD=2/20 node tests/play.mjs  … 全面を20に分けた2つ目だけ（CI で並列に走らせる用）
import { serve, launch, rng, step, swipe, moves, overShown, settle } from './lib.mjs';

let [from = 1, toArg, seed = 1] = process.argv.slice(2).map(Number);
const srv = await serve();
const { browser, open } = await launch();
const { page, errors } = await open();
const fails = [];
const say = (...a) => console.log(...a);
const INTRO = 2700; // 開始表示(約2.2秒)の間のスワイプは捨てられる

// ページの中でエンジンを使う小道具
const probe = (page, what) => page.evaluate(async what => {
  const E = await import('./js/engine.js'); const s = PS.s;
  const movable = s.pens.filter(p => !p.home && !p.kid);
  const out = [];
  for (const p of movable) for (const d in E.DIRS) { const t = E.clone(s); const r = E.slide(t, p.id, d); out.push({ id: p.id, d, kind: !r ? 'none' : r.fall ? 'fall' : 'move' }); }
  if (what === 'solve') { const path = E.solveState(s); return path && path.map(m => [m.id, m.dir]); }
  return out;
}, what);
const pens = page => page.evaluate(() => JSON.stringify(PS.s.pens.map(p => [p.r, p.j, p.home])));

try {
  await page.goto(srv.url + '?dev=1', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const total = await page.evaluate(() => PS.STAGES.length);
  if (process.env.SHARD) { const [i, n] = process.env.SHARD.split('/').map(Number); const per = Math.ceil(total / n); from = (i - 1) * per + 1; toArg = Math.min(i * per, total); }
  const to = Math.min(toArg || total, total);
  if (from > to) { console.log('この範囲に面はありません'); await browser.close(); srv.close(); process.exit(0); }
  console.log(`${from}〜${to}面を通しプレイ (seed ${seed})`);
  await page.evaluate(i => PS.start(i), from - 1);
  await page.waitForTimeout(INTRO);

  for (let k = from; k <= to; k++) {
    const R = rng(seed * 1000 + k), pick = a => a[Math.floor(R() * a.length)];
    const t0 = Date.now(), issues = [];
    const id = await page.evaluate(() => PS.cur.id), opt = await page.evaluate(() => PS.s.opt);
    const lvn = (await page.textContent('#lvn')).trim(); if (lvn !== String(k)) issues.push(`面番号の表示 ${lvn}≠${k}`);

    // 1) タップで向きの矢印が出る
    const first = (await probe(page))[0];
    await (await page.$$('#board .pg'))[first.id - 1].tap({ force: true }).catch(() => {});
    await page.waitForTimeout(250);
    if (!(await page.$$eval('.arw', a => a.length))) issues.push('タップしても矢印が出ない');
    await page.mouse.click(3, 3); await page.waitForTimeout(150);

    // 2) 動かない手（数えない）
    const none = (await probe(page)).filter(m => m.kind === 'none');
    if (none.length) { const m = pick(none); const n0 = await moves(page); await swipe(page, m.id, m.d); await page.waitForTimeout(600); if (await moves(page) !== n0) issues.push(`動かない手 ${m.id}${m.d} が数えられた`); }

    // 3) 落ちる手（1手ふえて、位置は戻る）
    let fell = 0;
    const falls = (await probe(page)).filter(m => m.kind === 'fall');
    if (falls.length) {
      const m = pick(falls); const before = await pens(page); const n0 = await moves(page);
      if (!(await step(page, m.id, m.d))) issues.push(`落ちる手 ${m.id}${m.d} の手数が増えない`);
      await page.waitForTimeout(1500);
      if (await moves(page) !== n0 + 1) issues.push(`落ちた後の手数 ${await moves(page)}≠${n0 + 1}`);
      const after = await pens(page); if (before !== after && !(await page.evaluate(() => PS.s.dyn))) issues.push('落ちた後に位置が戻らない');
      fell = 1;
    }

    // 4) 寄り道を2手（クリアしてしまったら打ち切り）
    for (let i = 0; i < 2 && !(await overShown(page)); i++) {
      const ms = (await probe(page)).filter(m => m.kind === 'move'); if (!ms.length) break;
      const m = pick(ms); if (!(await step(page, m.id, m.d))) issues.push(`寄り道 ${m.id}${m.d} が数えられない`); await settle(page);
    }

    // 5) 戻す（1手へって、盤面が1手前に戻る）
    if (!(await overShown(page))) {
      const ms = (await probe(page)).filter(m => m.kind === 'move');
      if (ms.length) {
        const m = pick(ms); const before = await pens(page);
        await step(page, m.id, m.d); await settle(page);
        if (!(await overShown(page))) {
          const n1 = await moves(page); await page.$eval('#ud', e => e.click()); await page.waitForTimeout(600);
          if (await moves(page) !== n1 - 1) issues.push(`戻す ${n1}→${await moves(page)}`);
          if (await pens(page) !== before) issues.push('戻しても盤面が戻らない');
        }
      }
    }

    // 6) 5面に1回は「最初から」
    if (k % 5 === 0 && !(await overShown(page))) {
      await page.$eval('#rs', e => e.click()); await page.waitForTimeout(900);
      if (await moves(page) !== 0) issues.push(`最初からで手数が0にならない (${await moves(page)})`);
    }

    // 7) 今の盤面から最短で解く
    let path = (await overShown(page)) ? [] : await probe(page, 'solve');
    let note = '';
    if (!path) { note = ' (寄り道で行き止まり→最初から)'; await page.$eval('#rs', e => e.click()); await page.waitForTimeout(900); path = await probe(page, 'solve'); }
    if (!path) { issues.push('最初からでも解けない'); fails.push(`${k} ${id}: ${issues.join(' / ')}`); say(k, id, issues); break; }
    for (const [p, d] of path) if (!(await step(page, p, d))) issues.push(`手 ${p}${d} が数えられない`); else await settle(page);

    const shown = await page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 8000 }).then(() => true, () => false);
    if (!shown) issues.push('クリア画面が出ない');
    await page.waitForTimeout(2600);
    const mv = await moves(page);
    const exp = mv <= opt ? 3 : mv <= opt + 3 ? 2 : 1;
    const saved = await page.evaluate(id => PS.save.stars[id] || 0, id);
    if (saved < exp) issues.push(`保存された★${saved} < 期待★${exp}`);
    const o3 = await page.$eval('#o3', e => !e.hidden).catch(() => null); if (o3 !== null && o3 !== (exp < 3)) issues.push(`「あとn手で★3」の表示 ${o3} (★${exp})`);

    say(`${issues.length ? 'NG' : 'OK'}  ${k} ${id} opt ${opt} 手数 ${mv} ★${exp} 落${fell} [${((Date.now() - t0) / 1000).toFixed(0)}s]${note}${issues.length ? '  ' + issues.join(' / ') : ''}`);
    if (issues.length) fails.push(`${k} ${id}: ${issues.join(' / ')}`);
    if (k === to) break;

    // 8) 「次へ」が本当に押せる（上に幕がかぶっていない）
    // コレクションを手に入れた演出（.cfx、クリア画面の0.8秒後）は「やったね！」で閉じてから見る
    await page.evaluate(() => { PS.cfxNow?.(); for (let i = 0; i < 5; i++) { const b = document.querySelector('.cfx .cfx-ok'); if (!b) break; b.click(); } });
    const hit = await page.$eval('#oNext', e => { if (e.hidden || !e.offsetParent) return 'hidden'; const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return e.contains(t) ? 'ok' : 'covered by ' + (t?.id || t?.className); }).catch(e => 'none');
    if (hit !== 'ok') { fails.push(`${k} ${id}: 次へ ボタン ${hit}`); say('  次へ', hit); }
    await page.$eval('#oNext', e => e.click());
    await page.waitForTimeout(INTRO);
    // 章の区切りなどで出る案内を閉じる
    for (let i = 0; i < 3; i++) {
      const lv = await page.evaluate(() => document.getElementById('game').offsetParent !== null && PS.cur && PS.STAGES.indexOf(PS.cur) + 1);
      if (lv === k + 1) break;
      say('  次の面に進まない。見えている画面:', await page.evaluate(() => [...document.querySelectorAll('section,.modal,[role=dialog]')].filter(e => e.offsetParent).map(e => e.id || e.className).join(',')));
      await page.evaluate(i => PS.start(i), k); await page.waitForTimeout(INTRO);
    }
  }
} catch (e) { fails.push('例外: ' + e.message); console.error(e); }

if (errors.length) fails.push('ページのエラー: ' + errors.join(' | '));
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length} 件\n` + fails.join('\n') : '\n通しプレイ OK');
process.exit(fails.length ? 1 : 0);
