// 重い計算（ヒントの最短手順さがし、行き止まり調べ、デイリーの盤面づくり）を別スレッドで動かして、画面が固まらないようにする
import { plan, probe, forkAt } from './engine.js';
import { dailyStage, endlessStage, movedStage } from './daily.js';
const V = '1.9.0'; // app.js の VERSION と同じ（tests/version.mjs が見る）
onmessage = e => {
  const { n, kind } = e.data;
  if (e.data.v && e.data.v !== V) return postMessage({ n }); // 遊んでいる途中で新しい版が出て、画面と別の版の計算係が来た: 答えず、画面側で計算してもらう
  if (kind === 'daily') postMessage({ n, stage: dailyStage(e.data.ymd) });
  else if (kind === 'endless') postMessage({ n, stage: endlessStage(e.data.k, e.data.seed, e.data.ext, !!e.data.light) }); // light を送らない前の版の画面からは、今までの盤面のまま
  else if (kind === 'fork') postMessage({ n, value: forkAt(e.data.s, e.data.moves, e.data.opt) });
  else if (kind === 'moved') postMessage({ n, value: movedStage(e.data.stage) });
  else if (kind === 'probe') postMessage({ n, ...probe(e.data.s) }); // 1手ごとの「まだ解けるか」
  else postMessage({ n, ...plan(e.data.s) }); // ヒントの手順（kind なし）
};
