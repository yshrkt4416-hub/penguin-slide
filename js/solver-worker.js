// 重い計算（ヒントの最短手順さがし、デイリーの盤面づくり）を別スレッドで動かして、画面が固まらないようにする
import { solveState } from './engine.js';
import { dailyStage, endlessStage } from './daily.js';
onmessage = e => {
  const { n, kind } = e.data;
  if (kind === 'daily') postMessage({ n, stage: dailyStage(e.data.ymd, e.data.unlocked) });
  else if (kind === 'endless') postMessage({ n, stage: endlessStage(e.data.k, e.data.seed, e.data.ext) });
  else postMessage({ n, path: solveState(e.data.s) });
};
