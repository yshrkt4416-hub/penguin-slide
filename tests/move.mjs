// CI: 公開ドメインの引っこし（docs/domain-move.md）。2つのドメインをこのフォルダの中身で作り、記録が引き継がれるかを見る。
//   node tests/move.mjs
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { launch, ROOT, SAVE_KEY } from './lib.mjs';

const OLD = 'https://yshrkt4416-hub.github.io/penguin-slide/', NEW = 'https://penguin.katodev.net/', NEWB = 'https://penguin-beta.katodev.net/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const { browser, open } = await launch();
let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const SAVE = { first: '20261220', tut: 1, tut2: { all: 1 }, chMig: 1, otoshi: '2027', stars: { s01: 3, s02: 2, s03: 1 }, best: { s01: 4.2 }, coins: { free: 77, paid: 0 }, tickets: 2, nick: 'ぺんた🐧' };

async function setup({ old = {}, now = {}, down = false } = {}) {
  const o = await open(), hops = [], st = { down };
  // 本番と同じドメイン名で動かすので、計測が本物の集計へ飛ばないように止める（閉じるときの sendBeacon は route では止まらない）
  await o.ctx.addInitScript(() => { navigator.sendBeacon = () => true; const f = window.fetch; window.fetch = (u, ...a) => /script\.google/.test(String(u?.url || u)) ? Promise.reject(new Error('blocked')) : f(u, ...a); });
  const serve = async r => {
    const u = new URL(r.request().url()), isOld = u.href.startsWith(OLD);
    if (isOld && st.down) return r.abort();
    if (r.request().isNavigationRequest()) hops.push(u.href);
    let p = (isOld ? u.pathname.replace('/penguin-slide/', '/') : u.pathname).replace(/^\/beta\//, '/');
    if (p.endsWith('/')) p += 'index.html';
    try { await r.fulfill({ body: await readFile(join(ROOT, p)), contentType: TYPES[extname(p)], headers: { 'access-control-allow-origin': '*' } }); }
    catch { await r.fulfill({ status: 404, body: 'none' }); }
  };
  await o.ctx.route(OLD + '**', serve); await o.ctx.route(NEW + '**', serve); await o.ctx.route(NEWB + '**', serve);
  const was = st.down; st.down = false;
  for (const [base, kv] of [[OLD, old], [NEW, now]]) {
    await o.page.goto(base + 'none'); await o.page.evaluate(kv => { for (const k in kv) localStorage.setItem(k, typeof kv[k] === 'string' ? kv[k] : JSON.stringify(kv[k])); }, kv);
  }
  st.down = was; hops.length = 0;
  const go = async (url = NEW) => { hops.length = 0; await o.page.goto(url).catch(() => {}); await o.page.waitForFunction(() => window.PS?.STAGES?.length, null, { timeout: 15000 }); };
  const ls = k => o.page.evaluate(k => localStorage.getItem(k), k);
  return { ...o, st, hops, go, ls, save: async () => JSON.parse(await ls(SAVE_KEY) || '{}') };
}
const moved = h => h.some(u => u.includes('move.html'));

{ // 遊んでいた人
  const t = await setup({ old: { [SAVE_KEY]: SAVE, 'penguin-slide-sound-v1': 'off', 'penguin-slide-tester': '1' } });
  await t.go(NEW + '?liff.state=%3Fst%3Ds02#access_token=SECRET');
  const s = await t.save();
  ok(JSON.stringify(s.stars) === JSON.stringify(SAVE.stars) && s.best.s01 === 4.2 && s.coins.free >= 77 && s.tickets >= 2 && s.nick === SAVE.nick && s.first === SAVE.first, '記録がそのまま引き継がれる');
  ok(await t.ls('penguin-slide-sound-v1') === 'off' && await t.ls('penguin-slide-tester') === '1', '音の設定とテスト端末の印も引き継がれる');
  ok(moved(t.hops) && !t.hops.some(u => u.startsWith(OLD) && /SECRET|liff/.test(u)), 'LINE の情報を前のドメインへ渡さない');
  const u = await t.page.evaluate(() => location.href);
  ok(!u.includes('mv=') && u.includes('st%3Ds02'), 'もとの URL にもどる ' + u);
  await t.go(); ok(!moved(t.hops) && (await t.save()).stars.s01 === 3, '2回目からは行かない');
  await t.page.goto(OLD + 'none'); ok(JSON.parse(await t.ls(SAVE_KEY)).stars.s02 === 2, '前のドメインの記録は消えない');
  ok(!t.errors.length, 'エラーなし ' + t.errors); await t.ctx.close();
}
{ // はじめての人
  const t = await setup(); await t.go();
  ok(moved(t.hops) && !Object.keys((await t.save()).stars || {}).length, 'はじめての人は最初から'); await t.go(); ok(!moved(t.hops), 'はじめての人も1回だけ'); await t.ctx.close();
}
{ // つながらない → 遊べる → 次に開いたとき両方の良いほう
  const t = await setup({ old: { [SAVE_KEY]: SAVE }, down: true }); await t.go();
  ok(!moved(t.hops), '前のドメインにつながらなくても始まる');
  await t.page.evaluate(([k, v]) => { addEventListener('pagehide', () => localStorage.setItem(k, v)); }, [SAVE_KEY, JSON.stringify({ first: '20270105', tut: 1, tut2: { all: 1 }, chMig: 1, otoshi: '2027', stars: { s01: 1, s02: 3 }, best: { s01: 3.1 }, coins: { free: 90, paid: 0 } })]);
  await t.page.goto(NEW + 'none'); t.st.down = false; await t.go();
  const s = await t.save();
  ok(s.stars.s01 === 3 && s.stars.s02 === 3 && s.stars.s03 === 1 && s.best.s01 === 3.1 && s.coins.free >= 90, 'あとから受けとると良いほうが残る ' + JSON.stringify([s.stars, s.best, s.coins])); await t.ctx.close();
}
{ // こわれた記録は控えから
  const t = await setup({ old: { [SAVE_KEY]: '{"stars":{', [SAVE_KEY + '-bak']: SAVE } }); await t.go();
  ok((await t.save()).stars?.s01 === 3, 'こわれた記録は控えから引き継ぐ'); await t.ctx.close();
}
{ // よその人が作ったリンク
  const t = await setup({ now: { [SAVE_KEY]: SAVE, 'penguin-slide-moved-v1': '1' } });
  await t.go(NEW + '#mv=' + Buffer.from(JSON.stringify({ 'save-v1': '{"stars":{"s01":1}}' })).toString('base64url'));
  ok((await t.save()).stars.s02 === 2, 'よそのリンクでは記録が変わらない'); await t.ctx.close();
}
{ // ベータ・審査用・おためし
  const t = await setup({ old: { [SAVE_KEY]: SAVE, 'penguin-slide-beta-save-v1': { ...SAVE, stars: { s01: 2 } } } });
  await t.go(NEW + '?ch=review'); ok(!moved(t.hops), '審査用の入口では行かない');
  await t.go(NEW + '?fresh=1'); ok(!moved(t.hops), 'おためしでは行かない');
  await t.go(NEWB); ok(JSON.parse(await t.ls('penguin-slide-beta-save-v1')).stars.s01 === 2 && !await t.ls(SAVE_KEY) && (await t.page.title()).includes('ベータ'), 'ベータはベータの記録だけ');
  const id = p => t.page.evaluate(async () => (await import('/js/config.js')).LIFF_ID);
  ok(await id() === '2013266013-yl5EuiVg', '新しいベータは開発用の LIFF ID'); await t.go(NEW); ok(await id() === '2013266016-vo3VSns1', '新しい本番は本番用の LIFF ID'); await t.ctx.close();
}
{ // いまのドメイン
  const t = await setup({ old: { [SAVE_KEY]: SAVE } }); await t.go(OLD);
  ok(!moved(t.hops) && (await t.save()).stars.s02 === 2, 'いまのドメインでは何も変わらない'); await t.ctx.close();
}
await browser.close();
console.log(bad ? `${bad}件 NG` : 'すべてOK'); process.exit(bad ? 1 : 0);
