// ★をあつめると完成するドット絵（加藤さん 2026-12-27）。
// 本編の★の合計だけから計算する（セーブに新しい記録は要らない）。1枚目から順に、★1つで絵の1かけらが埋まる。
// 絵は 16×16。rows の1文字が1ドット（C の色）。8文字の行は左右対称（右半分は自動で折り返す）。
// need = その絵に要る★。16枚の合計が 900（本編300面 × ★3）になるようにする（tests/pics.mjs が見る）。
// 色は絵のなかだけで使う。ペンギンの4色は、絵でもペンギンにだけ使う。
const C = {
  W: '#ffffff', w: '#d3e8f7', i: '#a4d4f2', s: '#5fc4f2', S: '#2f8fd6', N: '#1b4f92', n: '#0b2d5c', d: '#16264f',
  p: '#f03d80', P: '#b8255c', b: '#2f7ae5', B: '#164fa8', y: '#ffd21f', Y: '#dba400', o: '#ff8533', O: '#d95f14',
  k: '#ffa21c', m: '#2ed3b7', M: '#16a58d', g: '#1fae6a', G: '#0f7f4c', a: '#8af5cf', v: '#8f86ff', V: '#5a4fd6',
  l: '#fff0a8', L: '#ffc93c', t: '#c98a52', T: '#8a5a34', K: '#5a3a1a', r: '#e0455c', R: '#a8283c', c: '#ffb3c9',
};
export const PICS = [
  { id: 'kessho', name: 'ゆきのけっしょう', need: 12, rows: [
    'SSSSSSSS', 'SSSSSSSW', 'SSWSSWSW', 'SSSWSSWW', 'SSSSWSSW', 'SSWSSWSW', 'SSSWSSWW', 'SWWWWWWW',
    'SWWWWWWW', 'SSSWSSWW', 'SSWSSWSW', 'SSSSWSSW', 'SSSWSSWW', 'SSWSSWSW', 'SSSSSSSW', 'SSSSSSSS'] },
  { id: 'daruma', name: 'ゆきだるま', need: 18, rows: [
    'ssssssssssssssss', 'sWsssnnnnnsssssW', 'sssssnnnnnssWsss', 'sssssmmmmmssssss', 'sssnnnnnnnnnssss', 'ssssWWWWWWwsssss', 'sWsWWnWWnWWwssss', 'sssWWWWkkkWwssWs',
    'sssWWWWWWWWwssss', 'ssssmmmmmmmssTss', 'sTsWWWmmWWWwTTss', 'ssTWWWmMWWWWTsss', 'ssWWWWWWWWWWwsss', 'ssWWWWnWWWWWwsWs', 'ssWWWWWWWWWwwsss', 'WWwWWWWWWWwwWWWW'] },
  { id: 'tebukuro', name: 'あったかてぶくろ', need: 24, rows: [
    'VVVVVVVVVVVVVVVV', 'VVVVVmmmmMVVVVVV', 'VWVVmmmmmmMVVVWV', 'VVVmmmmmmmmMVVVV', 'VVVmmmWWmmmMVVVV', 'VVVmWmWWmWmMVMMV', 'VVVmmWWWWmmMmmMV', 'VVVmWWWWWWmmmmMV',
    'VVVmmWWWWmmmmMVV', 'VVVmWmWWmWmmMVVV', 'VWVmmmWWmmmMVVVV', 'VVVMmmmmmmMMVVVV', 'VVVWWWWWWWWwVVWV', 'VVVWwWWwWWwwVVVV', 'VVVWWWWWWWWwVVVV', 'VVVVVVVVVVVVVVVV'] },
  { id: 'sakana', name: 'こおりのしたのさかな', need: 30, rows: [
    'WWWWWWWWWWWWWWWW', 'wWWwwWWWWwWWWwwW', 'iiwwiiwwiiiwwiii', 'NNNNNNNNNNNNNNNN', 'NNNNNNSSSNNNNNNN', 'NsNNsssssssNNNNN', 'NNNssssssssssNNs', 'NNssnsssSssSssss',
    'NsssssssSssSssss', 'NNWWWssSssSssNss', 'NNNWWWWWWWssNNNs', 'NNNNNWWWWWNNNNNN', 'NNNNNNNsSNNNNsNN', 'NNNsNNNNNNNNNNNN', 'NNNNNNNNNNsNNNNN', 'NNNNNNNNNNNNNNNN'] },
  { id: 'cocoa', name: 'ゆきのひのココア', need: 36, rows: [
    'nnnnnnnnnnnnnnnn', 'nWnnnnwnnnwnnnWn', 'nnnnnwnnnwnnnnnn', 'nnnnnnwnnnwnnnnn', 'nWnnnwnnnwnnnnnn', 'nnnTTTTTTTTTnnWn', 'nnTWWTTWWTTTTnnn', 'nnmWWTTWWTTmMmmn',
    'nnmmmmmmmmmmMnmn', 'nnmmWmmWmmWmMnmn', 'nnmWWWWWWWmmMnmn', 'nnmmWmmWmmWmMmmn', 'nnmmmmmmmmmmMnnn', 'nnnmmmmmmmmMnnnn', 'tttttttttttttttt', 'TTTTTTTTTTTTTTTT'] },
  { id: 'usagi', name: 'ゆきうさぎ', need: 42, rows: [
    'iiiiiiiiiiiiiiii', 'iiWiiigGiigGiiii', 'iiiiiggGiggGiiWi', 'iiiiiggGiggGiiii', 'iWiiiggGiggGiiii', 'iiiiiigGigGiiiii', 'iiiiWWgWWgWWiiii', 'iiiWWWWWWWWWWiii',
    'iiWWWWWWWWWWWWii', 'iiWWrWWWWWWWWwii', 'iWWWrWWWWWWWWWwi', 'icWWWWWWWWWWWWwW', 'iWWWWWWWWWWWWwwW', 'iiWWWWWWWWWwwwii', 'ssswwwwwwwwwwsss', 'ssssssssssssssss'] },
  { id: 'momi', name: 'ゆきのもみのき', need: 48, rows: [
    'NNNNNNNNNNNNNNNN', 'NWNNNNNLLNNNNNNN', 'NNNNNNLLLLNNNWNN', 'NNNNNNNLLNNNNNNN', 'NNNNNNWWWWNNNNNN', 'NNWNNWWggGWNNNNN', 'NNNNNggggGGNNNWN', 'NNNNWWWgWWWWNNNN',
    'NNNNggggggGGNNNN', 'NWNggLgggrGGGNNN', 'NNWWWWgWWWWGWWNN', 'NNggggggggGGGGNN', 'NgggrgggLgggGGGN', 'NWWWNNNTTNNNWWWN', 'WWWWWWWTTWWWWWWW', 'wwwwwwwwwwwwwwww'] },
  { id: 'kamakura', name: 'かまくらのあかり', need: 54, rows: [
    'dddddddddddddddd', 'dWdddddddddddddd', 'dddddddddddWdddd', 'ddddddWWWWdddddd', 'ddddWWWWWWWwddWd', 'dddWWwWWWWwWwddd', 'ddWWWWWWWWWWWwdd', 'ddWWwWLLLLWwWwdd',
    'dWWWWLllllLWWWwd', 'dWwWLllllllLWwwd', 'dWWWLlLllLlLWWwd', 'WWWWLllllllLWWww', 'WwWWLlTTTTlLWwww', 'WWWWLlTllTlLWWww', 'WWWWWllllllWWWWW', 'wwwwwwllllwwwwww'] },
  { id: 'skate', name: 'スケートぐつ', need: 60, rows: [
    'ssssssssssssssss', 'sssWWWWWwsssssWs', 'sWsWWWWWwsssssss', 'sssrrrrrRsssssss', 'sssrrrrWWsssWsss', 'sssrrrrrRsssssss', 'sssrrrrWWsssssss', 'sssrrrrrRRssssss',
    'sssrrrrrWrRRssss', 'ssrrrrrrrWrrRsss', 'ssrrrrrrrrrrrRss', 'ssRRRRRRRRRRRRss', 'sssnnssssssnnsss', 'ssnnnnnnnnnnnnns', 'WWWWWWWWWWWWWWWW', 'iiwiiiwwiiiwiiii'] },
  { id: 'koya', name: 'ゆきやまのこや', need: 66, rows: [
    'VVVVVVVVVVVVVVVV', 'VVWVVVVVVVVVVVWV', 'VVVVVVVVVVwTTVVV', 'VWVVVVWWVVVwTVVV', 'VVVVVWWWWVVTTVVV', 'VVVVWWWWWWVTTVWV', 'VVVWWWWWWWWTTVVV', 'VVWWWWWWWWWWWVVV',
    'VWWwwwwwwwwwwWVV', 'VVTttttttttttTVV', 'VVTtLLtttLLLtTVV', 'gVTtLLtttLlLtTVg', 'ggTtttttKLLLtTgg', 'gWTttKKttttttTWg', 'WWTttKKttttttTWW', 'WWWWWWWWWWWWWWWW'] },
  { id: 'kujira', name: 'こおりのうみのくじら', need: 72, rows: [
    'iiiiiiiiiiiiiiii', 'iiiiiWiWiiiiiiii', 'iiiiWiWiWiiiiWWi', 'iiiiiiWiiiiiWWWW', 'iiiiiiWiiiiiiiii', 'iiiNNNNNNiiiNiiN', 'iiNNNNNNNNiiNNNN', 'iNNNNNNNNNNiiNNi',
    'iNNnNNNNNNNNNNNi', 'iNNNNNNNNNNNNNNi', 'iwWWWWNNNNNNNNii', 'sswWWWWWWNNNNsss', 'SsSwwwwwwwNNSsSS', 'SSSSSSSNNSSSSSSS', 'SWWSSSSSSSSSWWWS', 'SSSSSSSSSSSSSSSS'] },
  { id: 'kuma', name: 'しろくまのともだち', need: 78, rows: [
    'mmmmmmmm', 'mWmmmmmm', 'mmWWmmmm', 'mWWWWWWW', 'mWccWWWW', 'mWcWWWWW', 'mmWWWWWW', 'mWWWWnWW',
    'mWWWWnWW', 'mWWcWWww', 'mWWcWwwn', 'mWWWWwwn', 'mmWWWwww', 'mmmWWWww', 'mmVVVVVV', 'mVVVVVVV'] },
  { id: 'aurora', name: 'オーロラのよる', need: 84, rows: [
    'dddddddddddddddd', 'dWddddaaddddddWd', 'ddddaaaaaddddddd', 'dddaammaaaddaadd', 'ddaammmmaaaaaaad', 'ddammvvmmaaaamma', 'daammvvvmmmmmmmm', 'daamvvdvvmmmmvvm',
    'ddmmvddddvvvvvdd', 'dWdvvdddWddvdddd', 'dddddWddddddddWd', 'dddddddddWWddddd', 'dddWWddddWwwdddd', 'ddWWwwddWWwwwddd', 'dWWwwwwWWwwwwwdd', 'WWWWWWWWWWWWWWWW'] },
  { id: 'toudai', name: 'ほしぞらのとうだい', need: 90, rows: [
    'nnnnnnnnnnnnnnWn', 'nWnnnnnrrnnnnnnn', 'nnnnnnrrRRnnnnnn', 'llnnnnLLLLnnnnll', 'llllllLllLllllll', 'llnnnnLLLLnnnnll', 'nnnnnNNNNNNnnnnn', 'nnWnnnWWwwnnnWnn',
    'nnnnnnrrRRnnnnnn', 'nnnnnnWWwwnnnnnn', 'nnnnnWWWwwwnnnnW', 'nWnnnrrrRRRnnnnn', 'nnnnnWWWwwwnnnnn', 'nWWWWWWWwwwWWWnn', 'SSwWWWWWWWWWwwSS', 'SsSSSsSSSSsSSSsS'] },
  { id: 'oyako', name: 'ペンギンのおやこ', need: 93, rows: [
    'iiiiiiiiiiiiiiii', 'iWiibbbbiiiiiiWi', 'iiibbbbbBiiiiiii', 'iibbWWbWWBiiiiii', 'iibbWnbnWBiiiiWi', 'iibbbkkbbBiiiiii', 'iibbWWWWbBiiiiii', 'ibbWWWWWWBBippii',
    'ibbWWWWWWBBppppi', 'bbbWWWWWWBBWppWP', 'biBWWWWWWBinppnP', 'iiBWWWWWWBipkkpP', 'iibBWWWWBBpWWWWP', 'iiibBBBBBipWWWWP', 'WWWkkWWkkWWkWWkW', 'wwwwwwwwwwwwwwww'] },
  { id: 'minna', name: 'みんないっしょ', need: 93, rows: [
    'sssssssssssssssW', 'WsppPssWssbbBsss', 'spppPPsssbbbBBss', 'spnpnPsssbnbnBss', 'sppkpPsssbbkbBss', 'spWWWPsssbWWWBss', 'sPWWWPsWsBWWWBsW', 'sskskssssskskWss',
    'WWWWWWWWWWWWWWWW', 'wwyyYwwwwwooOwww', 'wyyyYYwwwoooOOww', 'wynynYwwwononOww', 'wyykyYwwwookoOww', 'wyWWWYwwwoWWWOww', 'wYWWWYwwwOWWWOww', 'WWkWkWWWWWkWkWWW'] },
].map(p => ({ ...p, rows: p.rows.map(r => r.length === 8 ? r + [...r].reverse().join('') : r) }));
export const N = 16; // 1辺のドット数

// 称号: 完成した絵の枚数で決まる
export const TITLES = [
  { n: 3, name: 'ゆきあそび名人', tier: 'bronze' },
  { n: 6, name: 'こおりの絵かき', tier: 'bronze' },
  { n: 9, name: 'ゆきやまの旅人', tier: 'silver' },
  { n: 12, name: 'オーロラ博士', tier: 'silver' },
  { n: 16, name: 'ゆきぐにの王さま', tier: 'gold' },
];
export const titleAt = done => TITLES.filter(t => t.n <= done).pop() || null;
export const nextTitle = done => TITLES.find(t => t.n > done) || null;

// ★の合計 → { i: いま埋めている絵（全部できたら PICS.length）, have: その絵の★, done: できた枚数 }
export function at(stars) {
  let i = 0, have = Math.max(0, stars);
  while (i < PICS.length && have >= PICS[i].need) have -= PICS[i++].need;
  return { i, have: i < PICS.length ? have : 0, done: i };
}

// ドットを need 個のかけらに分ける: ヒルベルト曲線（となりのマスをたどる一筆書き）にそって同じ数ずつ切るので、どのかけらもひとかたまりになる。
// 埋まる順は絵ごとに決まった混ぜ方（毎回同じ）。少しずつ、何の絵かがわかってくる
const HIL = Array.from({ length: N * N }, (_, d) => { let x = 0, y = 0; for (let k = 1, t = d; k < N; k *= 2) { const rx = 1 & (t / 2), ry = 1 & (t ^ rx); if (!ry) { if (rx) { x = k - 1 - x; y = k - 1 - y; } [x, y] = [y, x]; } x += k * rx; y += k * ry; t = Math.floor(t / 4); } return y * N + x; });
const orders = {};
export function pieces(i) { // かけらの配列（埋まる順）。1つ = マス番号（行×16＋列）の配列
  if (orders[i]) return orders[i];
  const n = PICS[i].need, ps = Array.from({ length: n }, (_, k) => HIL.slice(Math.round(k * N * N / n), Math.round((k + 1) * N * N / n)));
  let x = 7919 * (i + 3);
  for (let k = n - 1; k > 0; k--) { x = (x * 1103515245 + 12345) % 2147483648; const j = Math.floor(x / 65536) % (k + 1); [ps[k], ps[j]] = [ps[j], ps[k]]; }
  return (orders[i] = ps);
}

// 絵の SVG。have = 埋まったかけらの数、from = 前に見たときの数（それより後のかけらは、ぽんと出る動きをつける）、next = つぎに埋まるかけらを光らせる
export function svg(i, have = PICS[i].need, { from = have, next = false } = {}) {
  const ps = pieces(i), rows = PICS[i].rows, cell = k => rows[Math.floor(k / N)][k % N];
  const on = new Set(ps.slice(0, Math.min(from, have)).flat());
  let h = '', blank = '';
  for (let y = 0; y < N; y++) for (let x = 0; x < N;) { // 同じ色の並びは1つの長方形にまとめる
    if (!on.has(y * N + x)) { blank += `M${x + .12} ${y + .12}h.76v.76h-.76z`; x++; continue; }
    const c = cell(y * N + x), x0 = x;
    while (x < N && on.has(y * N + x) && cell(y * N + x) === c) x++;
    h += `<rect x="${x0}" y="${y}" width="${x - x0}" height="1" fill="${C[c]}"/>`;
  }
  const sq = k => `<rect x="${k % N}" y="${Math.floor(k / N)}" width="1" height="1" fill="${C[cell(k)]}"/>`;
  const fresh = ps.slice(from, have).map((p, k) => `<g class="pxn" style="--d:${Math.min(k * 90, 1500)}ms">${p.map(sq).join('')}</g>`).join('');
  const nx = next && have < ps.length ? `<path class="pxnext" d="${ps[have].map(k => `M${k % N} ${Math.floor(k / N)}h1v1h-1z`).join('')}"/>` : '';
  return `<svg class="px" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${N}" height="${N}" fill="#eef7fd"/>${blank ? `<path d="${blank}" fill="#cfe4f4"/>` : ''}${h}${fresh}${nx}</svg>`;
}
