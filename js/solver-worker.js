// ヒント用の最短手順さがし（重い盤面でも画面が固まらないように別スレッドで動かす）
import { solveState } from './engine.js';
onmessage = e => postMessage({ n: e.data.n, path: solveState(e.data.s) });
