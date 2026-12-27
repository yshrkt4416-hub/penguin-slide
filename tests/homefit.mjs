// CI 10: ホーム画面（タイトル）は1画面に収まる。縦スクロールが出たら赤（第4期、テスト係。加藤さんの禁止事項）。
// スマホの画面そのままの大きさに加えて、LINEの中で開いたとき（上にLINEの見出しの帯が出て、使える高さが減る）の大きさも見る。
// 状態: はじめての人／遊んだことのある人（さかな・連続日数つき）／全部★3の人 × ふだん・週替わりの帯・クリスマス・お正月・ふりかえり・ひなまつり・ホワイトデー。
// 見ること:
//   ・#title の scrollHeight が clientHeight 以下（#title は overflow-y:auto なので、あふれるとスクロールが出る）
//   ・ページ全体（document）も innerHeight をこえない
//   ・見えているボタンが画面の上下に切れていない
//   ・縦にならぶ部品どうしが重ならない・ドット絵のカードの中身がカードの外に出ない（2026-12-27）
// tests/titlefit.mjs（5サイズの速い検査）より広く見る。KNOWN はない（禁止事項なので、例外は作らない）。スクショは test-results/homefit/。
//   node tests/homefit.mjs
//   SIZES=375x603 node tests/homefit.mjs   大きさをしぼる（カンマ区切り）
//   SHARD=1/2 node tests/homefit.mjs       大きさを半分に分けて回す
// 文字1.3倍: ZOOM の大きさだけ、#title の中の文字をすべて1.3倍にして測る（ふだん・お正月・ふりかえりの日）
import { mkdirSync, readFileSync } from 'node:fs';
import { serve, launch, SAVE_KEY } from './lib.mjs';

// [幅, 高さ, 説明]。LINEの中は「画面の高さ − 上のステータスバー − LINEの見出し(44px)」
const ALL = [
  [320, 568, 'iPhone SE(第1世代)'], [340, 640, '小さめAndroid'], [360, 640, 'Android'], [375, 667, 'iPhone SE'], [390, 844, 'iPhone 13'], [414, 736, 'iPhone 8 Plus'], [430, 932, 'iPhone Pro Max'],
  [320, 504, 'LINE内 SE(第1世代)'], [375, 603, 'LINE内 iPhone SE'], [390, 753, 'LINE内 iPhone 13'], [430, 829, 'LINE内 Pro Max'], [360, 460, 'LINE内 低いAndroid'],
];
// 文字1.3倍（Android の文字サイズ設定は LINE の中でも効く）を見る大きさ
const ZOOM = new Set(['360x640', '360x460', '390x753']);
const [si, sn] = (process.env.SHARD || '1/1').split('/').map(Number); // SHARD=1/2 で半分ずつ（CI は2並列）
const SIZES = ALL.filter(([w, h], i) => (!process.env.SIZES || process.env.SIZES.split(',').includes(`${w}x${h}`)) && i % sn === si - 1);
const DATES = { plain: '2027-01-12T10:00:00+09:00', week: '2026-12-21T10:00:00+09:00', xmas: '2026-12-22T10:00:00+09:00', newyear: '2027-01-01T10:00:00+09:00', recap: '2026-12-30T10:00:00+09:00', hina: '2027-03-02T10:00:00+09:00', white: '2027-03-13T10:00:00+09:00' };
const { stages } = JSON.parse(readFileSync(new URL('../stages/stages.json', import.meta.url)));
const ids = stages.map(s => s.id);
const base = { tut: 1, dailyOpen: 1, nohintMig: 1, first: '20261201', coins: { free: 500, paid: 0 }, tickets: 2, fish: { s41: 3, s42: 2 }, streak: { last: '20261220', n: 12, best: 12 } };
const SAVES = {
  first: null,
  vet: { ...base, stars: Object.fromEntries(ids.slice(0, 40).map((id, k) => [id, k % 5 === 2 ? 2 : 3])), lastCh: 4 },
  gate: { ...base, chMig: 1, stars: Object.fromEntries(ids.slice(0, 10).map(id => [id, 1])), lastCh: 1 }, // P76 ★が足りず第2章が開かない（あそぶ＝「第2章まで あと★n／★をあつめる」）
  all3: { ...base, stars: Object.fromEntries(ids.map(id => [id, 3])), lastCh: 10, endless: { best: 25 } },
};
const OUT = new URL('../test-results/homefit/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const srv = await serve();
const { browser, open } = await launch();
const fails = [];
try {
  for (const [w, h, label] of SIZES) {
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1 });
    // 開くたびに window.name の { t: 日時, save } で日付とセーブを入れなおす（1つのタブで続けて開いても、前の状態が残らない）
    await page.addInitScript(K => { let o = {}; try { o = JSON.parse(window.name || '{}'); } catch (e) {} if (!o.t) return;
      const off = o.t - Date.now(); const O = Date; class F extends O { constructor(...a) { if (a.length) super(...a); else super(O.now() + off); } static now() { return O.now() + off; } } window.Date = F;
      localStorage.clear(); sessionStorage.clear(); if (o.save) localStorage.setItem(K, o.save); }, SAVE_KEY);
    for (const [sn, save] of Object.entries(SAVES)) for (const [dn, when] of Object.entries(DATES)) for (const zoom of ZOOM.has(`${w}x${h}`) ? [1, 1.3] : [1]) {
      if (!save && !['plain', 'xmas'].includes(dn)) continue; // はじめての人はイベントの帯が出ない日と出る日だけ
      if (zoom > 1 && !['plain', 'recap', 'newyear'].includes(dn)) continue;
      const key = `${w}x${h}/${sn}@${dn}${zoom > 1 ? '/文字1.3倍' : ''}`;
      errors.length = 0;
      await page.evaluate(o => { window.name = JSON.stringify(o); }, { t: new Date(when).getTime(), save: save ? JSON.stringify(save) : null });
      await page.goto(srv.url + '?_=' + Math.random().toString(36).slice(2), { waitUntil: 'networkidle' });
      await page.waitForFunction(() => { const t = document.getElementById('title'); return t && !t.hidden; }, null, { timeout: 5000 }).catch(() => {});
      await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(700);
      await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
      // 文字1.3倍: スタイルシートの font-size（font の大きさ部分も）をすべて1.3倍に書きかえてから、画面の大きさが変わったことにして測りなおさせる
      if (zoom > 1) { await page.evaluate(z => { const px = v => v.replace(/(\d+(?:\.\d+)?)px/, (m, n) => (n * z).toFixed(2) + 'px');
        const walk = rules => { for (const r of rules) { if (r.cssRules) walk(r.cssRules); if (!r.style) continue; const fs = r.style.getPropertyValue('font-size'); if (/px/.test(fs)) r.style.setProperty('font-size', px(fs), r.style.getPropertyPriority('font-size')); } };
        for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) {} }
        for (const e of document.querySelectorAll('#title [style*="font"]')) if (/px/.test(e.style.fontSize)) e.style.fontSize = px(e.style.fontSize);
        dispatchEvent(new Event('resize')); }, zoom); await page.waitForTimeout(300); }
      const fitc = await page.evaluate(() => [...document.getElementById('title').classList].filter(c => /^fit/.test(c)).join(' '));
      await page.waitForTimeout(150);
      const m = await page.evaluate(() => {
        const t = document.getElementById('title'), d = document.scrollingElement, H = innerHeight, out = [];
        if (t.hidden) return ['タイトル画面が出ていない'];
        if (t.scrollHeight > t.clientHeight + 1) out.push(`縦スクロールが出る（中身 ${t.scrollHeight}px / 画面 ${t.clientHeight}px、${t.scrollHeight - t.clientHeight}px あふれ）`);
        if (d.scrollHeight > H + 1) out.push(`ページ全体が縦にのびる（${d.scrollHeight}px / ${H}px）`);
        // 収まって見えても、縮んで重なっていないか（カードの中身が外に出る・となりのボタンと重なる）
        const R = e => e.getBoundingClientRect(), vis = e => !e.closest('[hidden]') && R(e).height > 0 && !['absolute', 'fixed'].includes(getComputedStyle(e).position);
        const flow = [...t.querySelectorAll(':scope > :not(.menu), .menu > :not(.menu2), .menu2 > *')].filter(vis).sort((a, b) => R(a).top - R(b).top || R(a).left - R(b).left);
        flow.forEach((e, i) => { const n = flow[i + 1]; if (n && R(n).top < R(e).bottom - 3 && R(n).left < R(e).right - 3 && R(e).left < R(n).right - 3) out.push(`「${e.id || e.className}」と「${n.id || n.className}」が重なる`); });
        { const c = document.getElementById('picCard'), cr = R(c); for (const e of c.querySelectorAll('*')) { if (e.closest('svg')?.tagName === 'svg' && e.tagName !== 'svg') continue; const r = R(e); if (r.height && (r.top < cr.top - 1 || r.bottom > cr.bottom + 1 || r.left < cr.left - 1 || r.right > cr.right + 1)) { out.push(`絵のカードの中身「${e.className?.baseVal ?? (e.className || e.tagName)}」がカードの外に出る`); break; } } }
        for (const b of t.querySelectorAll('button, a')) { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); if (!r.width || !r.height || cs.visibility === 'hidden' || b.closest('[hidden]')) continue;
          if (r.top < -1 || r.bottom > H + 1) out.push(`「${(b.innerText || b.getAttribute('aria-label') || b.id).replace(/\s+/g, ' ').slice(0, 16)}」が${r.top < -1 ? '上' : '下'}に切れる (${Math.round(r.top)}〜${Math.round(r.bottom)}px)`); }
        return out;
      });
      if (errors.length) m.push('エラー ' + errors[0]);
      await page.screenshot({ path: new URL(`${key.replace(/[^\w-]+/g, '_')}.png`, OUT).pathname });
      console.log(`${m.length ? 'NG' : 'OK'}  ${key}（${label}）${fitc ? ' [' + fitc + ']' : ''}${m.length ? '\n    ' + m.join('\n    ') : ''}`);
      if (m.length) fails.push(key);
    }
    await ctx.close();
  }
} catch (e) { fails.push('例外: ' + e.message.split('\n')[0]); console.error(e); }
await browser.close(); srv.close();
console.log(fails.length ? `\nNG ${fails.length}件（ホーム画面は1画面に収めるきまり）:\n  ${fails.join('\n  ')}` : '\nホーム画面はどの大きさ・状態でも1画面に収まる');
process.exit(fails.length ? 1 : 0);
