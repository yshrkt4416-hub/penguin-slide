// クリアタイムの送信と「上位何%・偏差値」の計算。
// サーバーは差し替えできるように、ここでは「送って結果を受け取る」だけにしている。
//   サーバーの返事: { ok, rank, total, top, dev }  top=上位何%  dev=偏差値（人数が少ないと null）
import { RANK_URL, key } from './config.js';

const UID_KEY = key('penguin-slide-uid');
export function uid() {
  try {
    let u = localStorage.getItem(UID_KEY);
    if (!u) { u = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 16); localStorage.setItem(UID_KEY, u); }
    return u;
  } catch (e) { return 'anon'; }
}

const MOCK = RANK_URL === 'mock' || new URLSearchParams(location.search).get('rank') === 'mock';
export const enabled = () => !!RANK_URL || MOCK;

// 自分のタイム ms と、ほかのプレイヤーの自己ベスト一覧から順位を出す（gas/Code.gs と同じ計算）
export function stats(ms, others) {
  const total = others.length + 1;
  const rank = 1 + others.filter(x => x < ms).length;
  const top = Math.max(1, Math.ceil(rank / total * 100));
  let dev = null;
  if (total >= 5) {
    // タイムは「速い人が少なく、遅い人が長く伸びる」分布なので、対数をとってから偏差値にする
    const xs = [...others, ms].map(Math.log), mu = xs.reduce((a, b) => a + b) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / xs.length) || 1;
    dev = Math.round(Math.min(90, Math.max(10, 50 + 10 * (mu - Math.log(ms)) / sd)));
  }
  return { ok: true, rank, total, top, dev };
}

function mock(stage, ms, opt) {
  // それっぽい分布: 最短手数×1.2秒あたりを中心に、ばらつきを持たせる
  let seed = [...stage].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const base = Math.max(4000, (opt || 5) * 1800);
  const others = Array.from({ length: 180 }, () => base * Math.exp((rnd() + rnd() + rnd() - 1.5) * 0.9));
  return new Promise(ok => setTimeout(() => ok(stats(ms, others)), 500));
}

// 結果を送って、順位を返す。失敗したら null（ゲームは止めない）
export async function submit({ stage, ms, moves, opt }) {
  if (MOCK) return mock(stage, ms, opt);
  if (!RANK_URL) return null;
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
    // Content-Type を付けない（text/plain 扱い）ことで、Apps Script でも CORS の事前確認が要らなくなる
    const res = await fetch(RANK_URL, { method: 'POST', body: JSON.stringify({ stage, ms: Math.round(ms), moves, uid: uid() }), signal: ctl.signal });
    clearTimeout(tm);
    const j = await res.json();
    return j && j.ok ? j : null;
  } catch (e) { console.warn('[rank]', e); return null; }
}

export const fmt = ms => {
  const s = ms / 1000;
  return s < 60 ? s.toFixed(1) + '秒' : `${Math.floor(s / 60)}分${(s % 60).toFixed(1).padStart(4, '0')}秒`;
};
