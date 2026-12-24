// LIFF（LINEミニアプリのSDK）まわりをここに閉じ込める。ゲーム側はこのファイルだけを使う。
import { flexMessage } from './flex.js';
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

// LINEの外: 端末の共有シート、なければクリップボードへ。'shared' | 'copied' | false
export async function shareAnywhere(text, query = '', card = null) {
  if (canShare()) return (await shareResult(text, query, card)) ? 'shared' : false;
  const full = `${text}\n${appUrl(query)}`;
  try { if (navigator.share) { await navigator.share({ text: full }); return 'shared'; } } catch (e) { return false; }
  try { await navigator.clipboard.writeText(full); return 'copied'; } catch (e) { return false; }
}
export const appUrl = (query = '') => LIFF_ID ? `https://miniapp.line.me/${LIFF_ID}${query}` : location.origin + location.pathname + query;

// query: '?st=s05&m=12&t=34500' のような、開いた人を同じ面へ直行させるための付け足し
// card があればカード（Flex Message）で送り、だめならテキストで送りなおす
export async function shareResult(text, query = '', card = null) {
  if (!canShare()) return false;
  if (!liff.isLoggedIn()) { liff.login(); return false; }
  const url = `https://miniapp.line.me/${LIFF_ID}${query}`;
  const plain = { type: 'text', text: `${text}\n${url}` };
  if (card) {
    try { return !!(await liff.shareTargetPicker([flexMessage({ alt: text, url, ...card })])); }
    catch (e) { console.warn('[line] flex share failed, sending text', e); }
  }
  try { return !!(await liff.shareTargetPicker([plain])); } catch (e) { console.warn('[line] share failed', e); return false; }
}

export function close() { if (inLine()) liff.closeWindow(); }

// ホーム画面にショートカットを置く（認証済ミニアプリのみ。使えないときは false）
// ?home=1 は「アイコンからひらいた」の印。置いたかどうかを LIFF から知る方法はないので、この印で特典を渡す（js/app.js の P80）
export const canShortcut = () => inLine() && typeof liff?.createShortcutOnHomeScreen === 'function' && !!liff.isApiAvailable?.('createShortcutOnHomeScreen');
export async function addShortcut() {
  if (!canShortcut()) return false;
  try { await liff.createShortcutOnHomeScreen({ url: `https://miniapp.line.me/${LIFF_ID}?home=1` }); return true; }
  catch (e) { console.warn('[line] shortcut failed', e); return false; }
}
