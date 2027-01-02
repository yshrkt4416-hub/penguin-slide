// CI: 遊んでいる途中に新しい版が出ても、じゃまをしない・損をさせない（js/update.js・sw.js）。
// 「いまの版」はこのリポジトリ、「新しい版」は同じファイルの版の番号を 9.9.9 にし、2面と3面の盤面を入れかえ、れんしゅう面のファイルをこわしたもの。
//   node tests/update.mjs          全部
//   ONLY=play node tests/update.mjs  1つだけ（CASES の名前）
//   OLD=<前の版を置いたフォルダ> ONLY=from node tests/update.mjs   本物の前の版から、いまの版への切りかわり
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium, devices } from 'playwright';
import { ROOT, SAVE_KEY, step, settle } from './lib.mjs';

const NEW = '9.9.9';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const ID = JSON.parse(await readFile(join(ROOT, 'stages/stages.json'), 'utf8')).stages.map(s => s.id);
const VER = (await readFile(join(ROOT, 'js/app.js'), 'utf8')).match(/const VERSION = '([^']+)'/)[1];

// 出し直しのできるサーバー。GitHub Pages と同じく、ブラウザに10分おぼえさせる（max-age=600）
function site({ maxAge = 600, oldRoot = null } = {}) {
  const st = { deployed: false };
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
    try {
      let b = await readFile(join(oldRoot && !st.deployed ? oldRoot : ROOT, p));
      if (st.deployed && !oldRoot) {
        if (['/js/app.js', '/sw.js', '/js/solver-worker.js'].includes(p)) b = Buffer.from(String(b).replaceAll(`'${VER}'`, `'${NEW}'`));
        if (p === '/stages/stages.json') { const d = JSON.parse(b), [, x, y] = d.stages; [x.map, y.map] = [y.map, x.map]; [x.opt, y.opt] = [y.opt, x.opt]; [x.edge, y.edge] = [y.edge, x.edge]; x.v = y.v = 99; b = Buffer.from(JSON.stringify(d)); }
        if (p === '/stages/practice.json') b = Buffer.from('{"practice":"NEW"}');
      }
      res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', 'cache-control': maxAge ? `max-age=${maxAge}` : 'no-store' }).end(b);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/`, deploy: () => { st.deployed = true; }, close: () => srv.close() })));
}

const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const SAVE = { stars: { [ID[0]]: 2 }, best: { [ID[0]]: 9000 }, coins: { free: 120, paid: 0 }, tickets: 4, streak: { last: '20261228', n: 6, best: 6 }, own: { scarf: 1 }, fish: {}, first: '20261201', lastOpen: '', tut2: { all: 1 }, chMig: 1, future: { x: 1 } };
const mk = async (sw, opt = {}) => {
  const s = await site(opt), errors = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: sw ? 'allow' : 'block' });
  await ctx.addInitScript(([k, v]) => {
    window.__noTut = 1;
    const now = Date.now.bind(Date); window.__skew = 0; Date.now = () => now() + window.__skew; // 「5分に1回だけたずねる」を待たないため
    if (v && !localStorage.getItem(k)) localStorage.setItem(k, v);
  }, [SAVE_KEY, opt.save === null ? '' : JSON.stringify(opt.save || SAVE)]);
  const open = async (q = '') => {
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(s.url + q); await ready(page, sw); return page;
  };
  return { ...s, ctx, open, errors, end: async () => { await ctx.close(); s.close(); if (errors.length) throw new Error('ページのエラー: ' + errors.join(' / ')); } };
};
const ready = async (page, sw) => {
  await page.waitForFunction(() => window.PS);
  if (sw) await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
  await page.waitForTimeout(2500); // 登録・はじめの確認が終わるまで
  await page.evaluate(() => { window.__mark = 1; });
};
const ver = page => page.evaluate(() => document.getElementById('ver').textContent.match(/v([\d.]+)/)[1]);
const same = page => page.evaluate(() => window.__mark === 1); // 読み込みなおされていない
const save = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE_KEY);
const cond = (ok, m) => { if (!ok) throw new Error(m); };
const eq = (a, b, m) => cond(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}（正しくは ${JSON.stringify(b)}）`);
// 裏から戻ってきたのと同じ合図を送り、新しい版を取りおわるまで待つ
const notice = async (page, sw) => {
  await page.evaluate(() => { window.__skew += 6 * 6e4; document.dispatchEvent(new Event('visibilitychange')); });
  if (sw) { // （waitForFunction は async の関数の返事を待たないので、自分でくり返す）
    for (let k = 0; ; k++) {
      if (await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)) break;
      if (k > 50) throw new Error('新しい版が「待ち」にならない');
      await page.waitForTimeout(200);
    }
  } else await page.waitForTimeout(2500);
};
const solve = async page => {
  const path = await page.evaluate(() => PS.E.solveState(PS.s).map(m => [m.id, m.dir]));
  for (const [i, d] of path) { cond(await step(page, i, d), '手が動かない'); await settle(page); }
};
const cleared = page => page.waitForFunction(() => !document.getElementById('over').hidden, null, { timeout: 9000 });
const updated = page => page.waitForFunction(v => window.PS && document.getElementById('ver').textContent.includes('v' + v), NEW, { timeout: 15000 });
const kept = (a, b) => { // b は a から減っていない
  for (const [id, n] of Object.entries(a.stars)) cond((b.stars[id] || 0) >= n, `${id} の★が減った`);
  cond(b.coins.free >= a.coins.free, `コインが減った ${a.coins.free}→${b.coins.free}`);
  // 連続記録は last・n・best だけを比べる。told は「声かけを出した」印で、記録ではない
  // （1/1〜1/3 はお年玉が出る起動では声かけを出さず、切りかえたあとの起動で出るので、印だけが増える）
  const rec = k => ({ last: k.last, n: k.n, best: k.best });
  cond(b.tickets >= a.tickets, 'ヒント券が減った'); eq(rec(b.streak), rec(a.streak), '連続記録'); eq(b.future, a.future, '知らない項目');
  for (const k in a.own) cond(b.own[k], 'きせかえが消えた');
};

const CASES = {
  // 面の途中では何もしない → クリアの結果と報酬を受け取る → 「つぎへ」で切りかえて次の面へ
  play: async sw => {
    const t = await mk(sw), page = await t.open();
    await page.evaluate(() => PS.start(1)); await page.waitForTimeout(600);
    const map = await page.evaluate(() => JSON.stringify(PS.cur.map));
    const m = await page.evaluate(() => { for (const d of ['up', 'down', 'left', 'right']) for (const p of PS.s.pens) { const c = PS.E.clone(PS.s), r = PS.E.slide(c, p.id, d); if (r && !r.fall && !PS.E.won(c) && PS.E.solveState(c)) return [p.id, d]; } });
    await step(page, ...m); await settle(page);
    t.deploy(); await notice(page, sw); await page.waitForTimeout(3500);
    cond(await same(page), '面の途中で読み込みなおされた'); cond(!(await page.$('.upd')), '面の途中で案内が出た');
    eq(await ver(page), VER, '途中の版');
    if (sw) cond(Array.isArray(await page.evaluate(async () => (await (await fetch('stages/practice.json')).json()).practice)), '遊んでいる途中に、新しい版のファイルがまざった');
    const before = await save(page);
    await solve(page); await cleared(page); await page.waitForTimeout(1200);
    eq(await page.evaluate(() => JSON.stringify(PS.cur.map)), map, '途中の盤面');
    const won = await save(page);
    cond(won.stars[ID[1]] >= 1, 'クリアの★がつかない'); cond(won.coins.free >= before.coins.free, 'コインが減った');
    cond(await same(page), 'クリア画面で勝手に読み込みなおされた');
    await page.click('#oNext'); await page.waitForSelector('.upd', { timeout: 3000 }); await page.waitForTimeout(400);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-cover.png' });
    await updated(page); await page.waitForFunction(() => !document.getElementById('game').hidden);
    eq(await page.evaluate(() => PS.cur.id), ID[2], '切りかえたあとの面');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-after.png' });
    kept(won, await save(page));
    await page.waitForTimeout(5000); eq(await ver(page), NEW, '切りかえのあと'); // くり返し読み込みなおさない
    await solve(page); await cleared(page);
    await t.end();
  },
  // ホーム・ステージ選択では、案内を出して自分で切りかわり、同じ画面にもどる。シェアのリンクの印は外れる
  menu: async sw => {
    for (const scr of ['title', 'select']) {
      const t = await mk(sw), page = await t.open(scr === 'title' ? `?st=${ID[0]}&m=5&t=9000` : '');
      if (scr === 'title') { await page.click('#gHome'); await page.waitForTimeout(300); if (await page.isVisible('#ghYes')) await page.click('#ghYes'); }
      else await page.evaluate(() => document.getElementById('pick').click());
      const a = await save(page);
      t.deploy(); await notice(page, sw).catch(() => { });
      await updated(page); await page.waitForTimeout(800);
      cond(await page.evaluate(s => !document.getElementById(s).hidden && document.getElementById('game').hidden, scr), `${scr} にもどらない`);
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${scr}.png` });
      kept(a, await save(page)); await t.end();
    }
  },
  // せっていなどを開いているあいだは待つ
  sheet: async sw => {
    const t = await mk(sw), page = await t.open();
    await page.click('#tSet'); t.deploy(); await notice(page, sw); await page.waitForTimeout(3500);
    cond(await same(page), 'せっていを開いているのに読み込みなおされた');
    await page.click('#setClose'); await updated(page); await t.end();
  },
  // どこまでもペンギン: 面と面のあいだでは切りかえない。おわったあとの「もう一度」で切りかえて、また1面目から
  endless: async sw => {
    const t = await mk(sw), page = await t.open();
    await page.evaluate(() => document.getElementById('eRandBtn').click()); await page.waitForFunction(() => PS.cur?.endless === 1, null, { timeout: 20000 });
    await page.waitForTimeout(600); t.deploy(); await notice(page, sw);
    await solve(page); await page.waitForFunction(() => PS.cur?.endless === 2, null, { timeout: 20000 });
    await page.waitForTimeout(2500); cond(await same(page), '続きの途中で読み込みなおされた');
    await page.evaluate(() => document.getElementById('quit').click()); await cleared(page);
    eq((await save(page)).endless.best, 1, 'さいこう記録');
    await page.waitForTimeout(500); await page.click('#oNext'); await updated(page);
    await page.waitForFunction(() => PS.cur?.endless === 1, null, { timeout: 20000 });
    eq((await save(page)).endless.best, 1, '切りかえたあとのさいこう記録'); await t.end();
  },
  // 途中でアプリごと読み込みなおされて新しい版になり、その面の盤面が変わっていた: 始めたときの盤面・手数のまま続けられ、★ももらえる
  board: async sw => {
    if (sw) return 'skip';
    const t = await mk(false, { maxAge: 0 }), page = await t.open();
    await page.evaluate(() => PS.start(1)); await page.waitForTimeout(600);
    const map = await page.evaluate(() => JSON.stringify(PS.cur.map));
    const m = await page.evaluate(() => { for (const d of ['up', 'down', 'left', 'right']) for (const p of PS.s.pens) { const c = PS.E.clone(PS.s), r = PS.E.slide(c, p.id, d); if (r && !r.fall && !PS.E.won(c) && PS.E.solveState(c)) return [p.id, d]; } });
    await step(page, ...m); await settle(page); t.deploy();
    for (let k = 0; k < 2; k++) { // 2回読み込みなおされても
      await page.reload(); await updated(page); await page.waitForTimeout(1200);
      eq(await page.evaluate(() => [JSON.stringify(PS.cur.map), PS.s.moves]), [map, 1], '続きの盤面と手数');
    }
    cond(await page.evaluate(() => JSON.stringify(PS.STAGES[1].map)) !== map, 'テストの新しい版で盤面が変わっていない');
    await solve(page); await cleared(page);
    const s = await save(page); cond(s.stars[ID[1]] >= 1, '★がつかない'); cond(!s.best[ID[1]], '前の盤面のタイムが新しい盤面の記録になった'); await t.end();
  },
  // 2つの画面で開いている: 片方で遊んでいるあいだは、もう片方が切りかえない
  two: async sw => {
    if (!sw) return 'skip';
    const t = await mk(true), a = await t.open(), b = await t.open();
    await a.evaluate(() => PS.start(1)); await a.waitForTimeout(500);
    t.deploy(); await notice(b, true); await b.waitForTimeout(4000);
    cond(await same(a) && await same(b), 'ほかの画面で遊んでいるのに切りかわった'); cond(!(await b.$('.upd')), '切りかえないのに案内が出た');
    eq((await a.evaluate(() => caches.keys())).filter(k => k.endsWith(VER)).length, 1, '遊んでいる版のしまい物');
    await a.close(); await b.evaluate(() => { window.__skew += 6 * 6e4; }); await updated(b); await t.end();
  },
  // 閉じて次に開いたら新しい版
  reopen: async sw => {
    if (!sw) return 'skip';
    const t = await mk(true), a = await t.open(); await a.evaluate(() => PS.start(1)); t.deploy(); await notice(a, true);
    const s = await save(a); await a.close(); await new Promise(r => setTimeout(r, 1000));
    const b = await t.open(); eq(await ver(b), NEW, '次に開いた版'); kept(s, await save(b)); await t.end();
  },
  // 記録を書けない端末では、読み込みなおさない（いまの記録が消えるため）
  full: async sw => {
    const t = await mk(sw), page = await t.open();
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); }; PS.save.coins.free += 7; });
    t.deploy(); await notice(page, sw); await page.waitForTimeout(3500);
    cond(await same(page), '記録を保存できないのに読み込みなおされた'); cond(!(await page.$('.upd')), '案内が出たままになった'); await t.end();
  },
  // 記録がこわれて読めない: まっさらにせず、控えから戻す。こわれた中身もとっておく
  broken: async sw => {
    const t = await mk(sw), page = await t.open(), a = await save(page);
    await page.evaluate(k => localStorage.setItem(k, '{"stars":{"s01":'), SAVE_KEY);
    await page.reload(); await ready(page, sw); kept(a, await save(page));
    eq(await page.evaluate(k => localStorage.getItem(k + '-broken'), SAVE_KEY), '{"stars":{"s01":', 'こわれた記録の控え'); await t.end();
  },
  // 本物の前の版（OLD=）で遊んでいる途中に、いまの版が出る。途中はそのまま、閉じて開くと新しい版で、記録は残る
  from: async sw => {
    if (!sw || !process.env.OLD || !existsSync(process.env.OLD)) return 'skip';
    const t = await mk(true, { oldRoot: process.env.OLD }), a = await t.open(), v0 = await ver(a); cond(v0 !== VER, 'OLD が同じ版');
    await a.evaluate(() => PS.start(1)); await a.waitForTimeout(600); t.deploy();
    await a.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()); await a.waitForTimeout(4000);
    cond(await same(a), '途中で読み込みなおされた'); cond((await a.evaluate(() => caches.keys())).some(k => k.endsWith(v0)), '前の版のしまい物が消えた');
    await solve(a); await cleared(a); const s = await save(a); cond(s.stars[ID[1]] >= 1, '★がつかない');
    await a.close(); await new Promise(r => setTimeout(r, 1000));
    const b = await t.open(); eq(await ver(b), VER, '次に開いた版'); kept(s, await save(b)); await t.end();
    console.log(`    ${v0} → ${VER}`);
  },
};

let bad = 0;
for (const [name, f] of Object.entries(CASES)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
  for (const sw of [true, false]) {
    if ((process.env.SW === '1' && !sw) || (process.env.SW === '0' && sw)) continue;
    const label = `${name}（Service Worker ${sw ? 'あり' : 'なし'}）`;
    try { const r = await f(sw); console.log((r === 'skip' ? '--  対象外 ' : 'OK  ') + label); } catch (e) { bad++; console.log(`NG  ${label}\n    ${e.message.split('\n')[0]}`); }
  }
}
await browser.close();
console.log(bad ? `\nNG ${bad}` : '\n更新のとちゅう OK');
process.exit(bad ? 1 : 0);
