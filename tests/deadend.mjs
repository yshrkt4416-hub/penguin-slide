// CI: 「まだ解けるか」の答え合わせ（v1.9.0、node だけ）。
// tests/data/deadend-cases.json = ランダムに歩いた先の盤面310こと、全状態を数えて出した正しい答え（残りの最短手数。-1 = 行き止まり）。
// 盤はファイルの中に入っているので、stages.json の面を差しかえても、この検査はそのまま使える。
// engine.js の probe（1手ごとの知らせ用）と plan（ヒント用）が
//   ・解ける盤面を「行き止まり」と言わない。とくに、最短さがしが40万状態で打ち切られる広い盤面
//     （v1.8.0 までは打ち切り＝行き止まり扱いで、21面などで2手動かしただけで「行き止まりかも」と出て、ヒントも出なかった）
//   ・行き止まりの盤面に手順を返さない
//   ・返した手順は本当にクリアまで行く。best = true なら最短
// を見る。
//   node tests/deadend.mjs
import { readFileSync } from 'node:fs';
import * as E from '../js/engine.js';

const { boards, cases } = JSON.parse(readFileSync(new URL('./data/deadend-cases.json', import.meta.url), 'utf8'));
const DIR = ['up', 'down', 'left', 'right'];
const fails = [], ng = m => { fails.push(m); console.log('NG  ' + m); };

// 答えの確かめ。'' = 正しい
function judge(s, r, dist) {
  if (r.path === false) return '分からない（false）が返った';
  if (r.path === null) return dist >= 0 ? `あと${dist}手で解けるのに「行き止まり」` : '';
  if (dist < 0) return '行き止まりなのに手順が返った';
  const t = E.clone(s);
  for (const m of r.path) if (!E.slide(t, m.id, m.dir)) return '動けない手が入っている';
  if (!E.won(t)) return '手順どおりに動かしてもクリアにならない';
  if (r.best && r.path.length !== dist) return `最短（best）と言ったのに ${r.path.length}手（正しくは ${dist}手）`;
  if (r.path.length < dist) return `正しい最短 ${dist}手より短い ${r.path.length}手`;
  return '';
}

const t0 = Date.now();
let nProbe = 0, nPlan = 0, rough = 0, slow = 0, wide = 0;
cases.forEach(([no, dist, walk, cap], i) => {
  const s = E.load(boards[no]);
  for (const m of walk.split(' ')) {
    const [id, d] = m.split(',').map(Number), r = E.slide(s, id, DIR[d]);
    if (!r || (r.fall && !r.cracked)) { ng(`${no}面 #${i}: 歩く手 ${m} で盤面が変わらない（エンジンの動きが変わった？）`); return; }
  }
  const a = performance.now(), pr = E.probe(s), ms = performance.now() - a;
  nProbe++; if (ms > 1500) slow++;
  const e1 = judge(s, pr, dist);
  if (e1) ng(`${no}面 #${i} probe: ${e1}（歩いた手 ${walk}）`);
  if (cap || i % 6 === 0) { // ヒント用の plan は時間がかかるので、広い盤面ぜんぶと、ほかは6つに1つ
    const pl = E.plan(s); nPlan++;
    const e2 = judge(s, pl, dist);
    if (e2) ng(`${no}面 #${i} plan: ${e2}（歩いた手 ${walk}）`);
    if (cap) { wide++; if (pl.path && !pl.best) rough++; }
  }
});
const alive = cases.filter(c => c[1] >= 0).length;
console.log(`probe ${nProbe}こ（解ける ${alive}・行き止まり ${cases.length - alive}）／plan ${nPlan}こ／広い盤面 ${wide}このうち、最短でない手順でつないだもの ${rough}こ／probe が1.5秒をこえた ${slow}こ／${((Date.now() - t0) / 1000).toFixed(1)}秒`);
if (slow > 3) ng(`probe が遅い盤面が多い（${slow}こ）。1手ごとに使うので、手早く終わること`);
console.log(fails.length ? `\nNG ${fails.length} 件` : '\nOK');
process.exit(fails.length ? 1 : 0);
