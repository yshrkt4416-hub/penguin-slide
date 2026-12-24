// CI 15: P80 ホーム画面に置く案内と特典。偽物の LIFF SDK を読ませ、HOME_SHORTCUT を true にした config.js で試す（本物の LINE の画面は出ない）。
//   ・はじめての人が3面をクリアすると案内が1回出て、「置く」で ?home=1 つきのURLが LIFF に渡る。ほかの面では重ねて出ない
//   ・アイコン（?home=1）からひらくと、はじめては ぼうし・ヒント券3・コイン3、同じ日の2回目はなし、次の日はコイン3だけ
//   ・スイッチがオフ／未対応の端末／LINE の外では、案内も特典も出ない（ここが赤のまま公開しない）
//   ・案内とプレゼントのカードが、どの大きさでも画面の中に収まる
//   node tests/homeicon.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, step, SAVE_KEY, ROOT } from './lib.mjs';

const OUT = new URL('../test-results/homeicon/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const { stages } = JSON.parse(readFileSync(ROOT + 'stages/stages.json'));
const stars = n => Object.fromEntries(stages.slice(0, n).map(s => [s.id, 3]));
const srv = await serve();
const { browser, open } = await launch();
const fails = [], ok = (c, m) => { console.log(`${c ? 'OK' : 'NG'}  ${m}`); if (!c) fails.push(m); };
const CONFIG = readFileSync(ROOT + 'js/config.js', 'utf8');
const SDK = (client, api) => `window.__sc=[];window.liff={init:async()=>{},isInClient:()=>${client},isLoggedIn:()=>true,isApiAvailable:n=>n==='createShortcutOnHomeScreen'?${api}:false,createShortcutOnHomeScreen:async o=>{window.__sc.push(o.url)}};`;

async function env({ on = true, client = true, api = true, save = null, day = '2027-01-12', size = [390, 753], tut = false, ua } = {}) {
  const o = await open({ tut, viewport: { width: size[0], height: size[1] }, ...(ua ? { userAgent: ua } : {}) });
  await o.ctx.route('https://static.line-scdn.net/**', r => r.fulfill({ contentType: 'text/javascript', body: SDK(client, api) }));
  await o.ctx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: CONFIG.replace(/HOME_SHORTCUT = \w+/, `HOME_SHORTCUT = ${on}`) }));
  await o.page.clock.install({ time: new Date(day + 'T10:00:00+09:00') });
  await o.ctx.addInitScript(([k, v]) => { if (v && !localStorage.getItem(k)) localStorage.setItem(k, v); }, [SAVE_KEY, save && JSON.stringify(save)]);
  o.go = async (q = '') => { await o.page.goto(srv.url + '?nosw' + q, { waitUntil: 'networkidle' }); await o.page.waitForTimeout(1500); };
  o.save = () => o.page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), SAVE_KEY);
  o.vis = id => o.page.$eval('#' + id, e => e.getBoundingClientRect().width > 0);
  o.win = async i => { // i 面を最短で解く
    await o.page.evaluate(i => PS.start(i), i); await o.page.waitForTimeout(2500);
    for (let k = 0; k < 40 && !await o.vis('over'); k++) {
      const c = await o.page.$('.coach .cm-ok'); if (c) { await c.evaluate(e => e.click()); await o.page.waitForTimeout(300); }
      const m = await o.page.evaluate(async () => { const E = await import('./js/engine.js'); const p = (E.solveState(PS.s) || [])[0]; return p && [p.id, p.dir]; });
      if (!m) break; await step(o.page, ...m); await o.page.waitForTimeout(500);
    }
    await o.page.waitForTimeout(1500);
    for (let k = 0; k < 8; k++) { await o.page.evaluate(() => document.querySelector('.cfx .cfx-ok, .coach .cm-ok')?.click()); await o.page.waitForTimeout(500); }
  };
  return o;
}

const jobs = []; // 互いに関係ない確認は4つずつ並べて回す
jobs.push(async () => { // はじめての人（チュートリアルあり）
  const e = await env({ tut: true }); await e.go();
  await e.win(0); ok(!await e.vis('homeAsk'), '1面クリアでは案内が出ない');
  await e.win(1); ok(!await e.vis('homeAsk'), '2面クリアでは案内が出ない');
  await e.win(2); ok(await e.vis('homeAsk'), '3面クリアで案内が出る');
  await e.page.click('#homeYes'); await e.page.waitForTimeout(300);
  const u = await e.page.evaluate(() => window.__sc);
  ok(u.length === 1 && /^https:\/\/miniapp\.line\.me\/[\w-]+\?home=1$/.test(u[0]), `「置く」で ?home=1 つきのURLを渡す (${u})`);
  ok(/置けた/.test(await e.page.textContent('#hsT')), '押したあとは「アイコンは置けた？」');
  ok(!(await e.save()).own.yane, '「置く」を押しただけでは特典は渡らない');
  await e.page.click('#homeNo'); await e.win(3); ok(!await e.vis('homeAsk'), '4面クリアでは重ねて出ない');
  // 本物のアイコンと同じ、liff.state に入った形でひらく
  const c0 = await e.save();
  await e.go('&liff.state=' + encodeURIComponent('?home=1'));
  ok(await e.vis('homeGift'), 'アイコンからひらくとプレゼントが出る');
  const c1 = await e.save();
  ok(c1.own.yane === 1 && c1.tickets === (c0.tickets || 0) + 3 && c1.coins.free === c0.coins.free + 3, `ぼうし・ヒント券+3・コイン+3 (${c0.tickets}→${c1.tickets}, ${c0.coins.free}→${c1.coins.free})`);
  await e.page.click('#hgWear'); ok((await e.save()).wear === 'yane', '「ぼうしをつける」でつく');
  await e.go('&home=1'); const c2 = await e.save();
  ok(c2.coins.free === c1.coins.free && c2.tickets === c1.tickets && !await e.vis('homeGift'), '同じ日の2回目はなし');
  ok(!e.errors.length, 'エラーなし ' + (e.errors[0] || '')); await e.ctx.close();
  const n = await env({ save: c2, day: '2027-01-13' }); await n.go('&home=1'); const c3 = await n.save();
  ok(c3.coins.free === c2.coins.free + 3 && c3.tickets === c2.tickets && !await n.vis('homeGift'), '次の日はコイン+3だけ'); await n.ctx.close();
});
{ // 前から遊んでいる人・2回目の案内
  const base = { tut: 1, first: '20261201', nohintMig: 1, dailyOpen: 1, chMig: 1, coins: { free: 50, paid: 0 }, tut2: { all: 1 } };
  const go = (save, i, want, m) => jobs.push(async () => { const e = await env({ save: { ...base, ...save } }); await e.go(); await e.win(i); ok(await e.vis('homeAsk') === want, m); await e.ctx.close(); });
  const now = +new Date('2027-01-12T10:00:00+09:00');
  go({ stars: stars(12) }, 0, true, '前から遊んでいる人は次のクリアで1回出る');
  go({ stars: stars(4) }, 0, false, 'チュートリアルをとばした人は10面まで出ない');
  go({ stars: stars(12), hs: { ask: 1, at: now - 36e5 } }, 0, false, '「あとで」から1日たたないうちは出ない');
  go({ stars: stars(12), hs: { ask: 1, at: now - 2 * 864e5 } }, 0, true, '1日たって10面をこえていれば2回目が出る');
  go({ stars: stars(12), hs: { ask: 2, at: now - 9 * 864e5 } }, 0, false, '3回目は出ない');
  go({ stars: stars(12), hs: { got: '20270110' } }, 0, false, 'もうアイコンからひらいた人には出ない');
}
for (const [m, o] of [['スイッチがオフ', { on: false }], ['未対応の端末', { api: false }], ['LINE の外', { client: false }]]) jobs.push(async () => {
  const e = await env({ ...o, save: { tut: 1, first: '20261201', nohintMig: 1, dailyOpen: 1, chMig: 1, tut2: { all: 1 }, stars: stars(12), coins: { free: 50, paid: 0 } } });
  await e.go('&home=1'); const a = await e.save();
  ok(!a.own?.yane && !a.hs, `${m}: ?home=1 でも特典なし`);
  await e.page.$eval('#tSet', b => b.click()); ok(!await e.vis('setHomeRow'), `${m}: せっていに出ない`); await e.page.$eval('#setClose', b => b.click());
  await e.page.$eval('#ward', b => b.click()); ok(!/おうちぼうし/.test(await e.page.textContent('#items')), `${m}: きせかえに出ない`);
  await e.win(0); ok(!await e.vis('homeAsk'), `${m}: クリアしても案内が出ない`); await e.ctx.close();
});
// 大きさ
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 Line/14.20.0';
for (const size of [[320, 504], [340, 640], [360, 460], [375, 603], [390, 753], [430, 829]]) for (const ua of [undefined, AND]) jobs.push(async () => { const e = await env({ size, ua }); for (const show of ['homeask', 'homewait', 'homegift']) {
  await e.go('&show=' + show);
  const r = await e.page.evaluate(id => { const c = document.querySelector(`#${id} .card`), b = c.getBoundingClientRect(), bad = [];
    if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) bad.push('カードが画面の外');
    if (c.scrollHeight > c.clientHeight + 1) bad.push(`カードの中がスクロール ${c.scrollHeight}/${c.clientHeight}`);
    for (const x of c.querySelectorAll('li, button, b, small')) { const q = x.getBoundingClientRect(); if (q.width && (q.right > b.right + 1 || q.left < b.left - 1 || x.scrollWidth > x.clientWidth + 1 && x.clientWidth)) bad.push('切れ「' + x.textContent.slice(0, 12) + '」'); }
    for (const li of c.querySelectorAll('.hsgift li')) { const l = li.getBoundingClientRect(); for (const x of li.children) { const q = x.getBoundingClientRect(); if (q.left < l.left - 1 || q.right > l.right + 1) bad.push('枠からはみ出す「' + x.textContent + '」'); } }
    return bad; }, show === 'homegift' ? 'homeGift' : 'homeAsk');
  const k = `${size.join('x')}/${ua ? 'Android' : 'iPhone'}/${show}`;
  await e.page.screenshot({ path: new URL(k.replace(/\//g, '_') + '.png', OUT).pathname });
  ok(!r.length && !e.errors.length, `${k} ${[...r, ...e.errors].join('、')}`);
} await e.ctx.close(); });
const only = process.env.ONLY === 'size' ? jobs.splice(-12) : process.env.ONLY === 'flow' ? jobs.slice(0, -12) : jobs; // ONLY=size / flow で半分だけ
await Promise.all(Array.from({ length: 4 }, async () => { while (only.length) await only.shift()().catch(e => ok(false, '例外 ' + e.message.split('\n')[0])); }));
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件:\n  ${fails.join('\n  ')}` : '\nホーム画面に置く案内 OK');
process.exit(fails.length ? 1 : 0);
