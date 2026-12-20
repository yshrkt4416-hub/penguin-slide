// 広告・課金の差し込み口（P10）。ゲーム側はここの関数だけを呼ぶ。
// いまは ADS=false のため何もしない。?ads=mock のときだけダミーを表示して動きを試せる。
// 本番の広告SDK（LINE/Yahoo の動画リワード・インタースティシャル・バナー）を入れるときは、この中身だけを差し替える。
import { ADS } from './config.js';
import { track } from './metrics.js'; // P38 広告の計測（ADS オフの間は呼ばれない）

// ダミー表示は手元の確認（localhost）だけ。公開URLに ?ads=mock を付けても一般の人には出さない
const MOCK = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('ads') === 'mock';
export const adsOn = () => ADS || MOCK;

function mockOverlay(text, ms) {
  return new Promise(ok => {
    const o = document.createElement('div');
    o.className = 'admock'; o.innerHTML = `<div><b>広告（ダミー）</b><small>${text}</small></div>`;
    document.getElementById('app').appendChild(o);
    setTimeout(() => { o.remove(); ok(true); }, ms);
  });
}

// 動画リワード: 最後まで見たら true。ヒント+1 に使う。
export async function showRewarded() {
  if (!adsOn()) return false;
  track('ad', { kind: 'rewarded', step: 'watch' });
  if (MOCK) return mockOverlay('動画を最後まで見るとヒント券+1', 1500);
  return false; // TODO: 本番SDK
}

// 割り込み広告: ステージ選択へ戻るときの1か所だけ。最初の10面のあいだと、はじめて遊んだ日は出さない。
// 出すのは「章をクリアした直後」か「前回の広告から3面以上クリア、かつ4分以上たったとき」だけ。
let lastShown = Date.now(), sinceAd = 0; // 開いてから4分は出さない（章クリア直後の1回は別）
export const noteClear = () => { sinceAd++; };
export async function maybeInterstitial({ cleared, firstDay, chapterDone = false }) {
  if (!adsOn() || cleared < 10 || firstDay) return false;
  if (!chapterDone && (sinceAd < 3 || Date.now() - lastShown < 4 * 60e3)) return false;
  lastShown = Date.now(); sinceAd = 0;
  track('ad', { kind: 'interstitial', step: 'shown', chapter: chapterDone });
  if (MOCK) return mockOverlay(chapterDone ? '章クリアのあとだけ' : 'ステージ選択へ戻るときだけ', 1200);
  return false; // TODO: 本番SDK
}

// バナー: ステージ選択の最下部だけ。
export function bannerSlot(el) {
  el.hidden = !adsOn();
  if (MOCK) el.textContent = '広告バナー（ダミー）';
}
