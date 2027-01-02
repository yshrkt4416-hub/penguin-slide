// P42 起動を速くする: 遊ぶのに要るファイルを端末にしまっておき、2回目からはそこから開く。
// - 同じサイトの GET だけを扱う。LIFF SDK・計測・ランキングなど外への通信には一切さわらない。
// - V は js/app.js の VERSION と同じにする（tests/speed.mjs が CI で見る）。V が変わると
//   新しい版を裏で別のしまい場所に全部取り直して「待ち」になる。いま遊んでいる版のファイルは消さない。
//   入れかわるのは ①画面を全部閉じて次に開いたとき ②画面から 'apply' と言われたとき（面の区切りだけ。js/update.js）。
//   ほかにも開いている画面があれば ② は断る（そちらが遊んでいる途中かもしれないので）。
// - 取り直したファイルが本当に新しい版か（app.js の VERSION が V か）を確かめ、違えば入れかえない。
// - ?nosw をつけて開くと、この仕組みを外して普通に読み込む（困ったとき用）。
const V = '1.9.3';
const ROOT = new URL('./', self.location).href;
// ベータ版（/beta/ に置いた beta ブランチ）は同じサイトの中なので、しまい物の名前を分けて、互いに消し合わないようにする
const BETA = /\/beta\/$/.test(ROOT) || self.location.hostname === 'penguin-beta.katodev.net';
const PFX = BETA ? 'penguin-slide-beta-' : 'penguin-slide-';
const CACHE = PFX + V;
const FILES = [
  './',
  'css/style.css',
  'fonts/fonts.css', 'fonts/LilitaOne-Regular.ttf', 'fonts/mplus-500.woff2', 'fonts/mplus-800.woff2',
  'js/app.js', 'js/art.js', 'js/audio.js', 'js/config.js', 'js/daily.js', 'js/engine.js', 'js/flex.js',
  'js/gen.js', 'js/line.js', 'js/metrics.js', 'js/monetize.js', 'js/pics.js', 'js/pics-data.js', 'js/policy.js', 'js/ranking.js', 'js/solver-worker.js', 'js/update.js',
  'stages/stages.json', 'stages/xmas.json', 'stages/newyear.json', 'stages/setsubun.json', 'stages/valentine.json', 'stages/hina.json', 'stages/white.json', 'stages/practice.json',
  'assets/icon-192.png',
];
const KEYS = new Set(FILES.map(f => new URL(f, ROOT).href));

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  const got = await Promise.all(FILES.map(async f => {
    const r = await fetch(new URL(f, ROOT), { cache: 'reload' });
    if (!r.ok) throw new Error(`sw: ${f} ${r.status}`);
    return [f, r];
  }));
  const app = got.find(([f]) => f === 'js/app.js')[1];
  if (!(await app.clone().text()).includes(`const VERSION = '${V}'`)) throw new Error('sw: app.js is not ' + V); // CDN がまだ古い。次の機会に取り直す
  await Promise.all(got.map(([f, r]) => c.put(new URL(f, ROOT), r)));
})()));

self.addEventListener('message', e => {
  const port = e.ports[0];
  if (e.data === 'ver') port?.postMessage(V);
  if (e.data === 'can' || e.data === 'apply') e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = c => { const p = c.url.split(/[?#]/)[0]; return p === ROOT || p === ROOT + 'index.html'; }; // このアプリのゲームの画面（規約だけのページ・ベータ・ほかのアプリは数えない）
    if (all.some(c => c.id !== e.source?.id && page(c))) return port?.postMessage('busy');
    port?.postMessage('ok');
    if (e.data === 'apply') await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PFX) && k !== CACHE && (BETA || !k.startsWith('penguin-slide-beta-'))) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET') return;
  const u = new URL(q.url);
  if (!u.href.startsWith(ROOT)) return; // 外のサイト・ほかのパスはそのまま
  if (u.href.startsWith(ROOT + 'beta/')) return; // ベータ版はベータ自身の sw.js にまかせる
  if (u.searchParams.has('nosw')) return;
  let key = null;
  if (q.mode === 'navigate') { if (u.pathname === new URL(ROOT).pathname || u.pathname.endsWith('/index.html')) key = ROOT; } // ?st= ?q= などは同じ index.html
  else if (!u.search && KEYS.has(u.href)) key = u.href;
  if (!key) return;
  e.respondWith((async () => (await caches.match(key, { cacheName: CACHE })) || fetch(q))());
});
