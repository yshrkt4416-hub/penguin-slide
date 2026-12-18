// LIFF（LINEミニアプリのSDK）まわりをここに閉じ込める。ゲーム側はこのファイルだけを使う。
import { LIFF_ID } from './config.js';

const SDK = 'https://static.line-scdn.net/liff/edge/2/sdk.js';
let liff = null;

function loadScript(src) {
  return new Promise((ok, ng) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => ng(new Error('LIFF SDK load failed'));
    document.head.appendChild(s);
  });
}

export async function initLine() {
  if (!LIFF_ID) return { ok: false, reason: 'no-liff-id' };
  try {
    await loadScript(SDK);
    await window.liff.init({ liffId: LIFF_ID });
    liff = window.liff;
    return { ok: true, inClient: liff.isInClient() };
  } catch (e) {
    console.warn('[line] init failed', e);
    return { ok: false, reason: String(e?.message || e) };
  }
}

export const inLine = () => !!liff?.isInClient();

// 友だちにシェアできる環境か（LINEミニアプリ側で shareTargetPicker を有効にしておく必要あり）
export const canShare = () => !!liff?.isApiAvailable?.('shareTargetPicker');

// query: '?st=s05&m=12&t=34500' のような、開いた人を同じ面へ直行させるための付け足し
export async function shareResult(text, query = '') {
  if (!canShare()) return false;
  if (!liff.isLoggedIn()) { liff.login(); return false; }
  const res = await liff.shareTargetPicker([{ type: 'text', text: `${text}\nhttps://miniapp.line.me/${LIFF_ID}${query}` }]);
  return !!res;
}

export function close() { if (inLine()) liff.closeWindow(); }
