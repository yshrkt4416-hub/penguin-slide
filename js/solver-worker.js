// 重い計算（ヒントの最短手順さがし、デイリーの盤面づくり）を別スレッドで動かして、画面が固まらないようにする
import { solveState, forkAt } from './engine.js';
import { dailyStage, endlessStage, movedStage } from './daily.js';
onmessage = e => {
  const { n, kind } = e.data;
  if (kind === 'daily') postMessage({ n, stage: dailyStage(e.data.ymd) });
  else if (kind === 'endless') postMessage({ n, stage: endlessStage(e.data.k, e.data.seed, e.data.ext, !!e.data.light) }); // light を送らない前の版の画面からは、今までの盤面のまま
  else if (kind === 'fork') postMessage({ n, value: forkAt(e.data.s, e.data.moves, e.data.opt) });
  else if (kind === 'moved') postMessage({ n, value: movedStage(e.data.stage) });
  else postMessage({ n, path: solveState(e.data.s) });
};
