// CI 10: 設定（js/config.js）とプライバシーポリシーの文（js/policy.js）の食い違い（第3期、法務係の線引き: project memory legal.md）。
// ADS / IAP / METRICS_URL / RANK_URL / OPERATOR の組み合わせを全部作って policyHTML() を呼び、
// 「送られることはありません」「広告」「有料のアイテム」「集計表」「外部送信について」などが設定どおりに出る／出ないかを見る。
// あわせて、いまの config.js の値そのもので privacy.html と「このアプリについて」が同じ policyHTML を使っているかも見る。
//   node tests/policy.mjs
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const real = readFileSync(join(ROOT, 'js/config.js'), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'policy-'));
const fails = [], warns = new Set();
let n = 0;
const has = (html, s) => html.includes(s);
try {
  const combos = [];
  for (const ADS of [false, true]) for (const IAP of [false, true]) for (const METRICS of ['', 'https://example.invalid/m']) for (const RANK of ['', 'mock', 'https://example.invalid/r']) for (const OP of ['', 'テスト運営'])
    combos.push({ ADS, IAP, METRICS, RANK, OP });
  for (const c of combos) {
    const sub = join(dir, String(n++)); writeFileSync(join(dir, 'x'), '');
    const cfg = real
      .replace(/export const ADS = [^;]+;/, `export const ADS = ${c.ADS};`)
      .replace(/export const IAP = [^;]+;/, `export const IAP = ${c.IAP};`)
      .replace(/export const METRICS_URL = [^;]+;/, `export const METRICS_URL = '${c.METRICS}';`)
      .replace(/export const RANK_URL = [^;]+;/, `export const RANK_URL = '${c.RANK}';`)
      .replace(/export const OPERATOR = \{[^}]*\};/, `export const OPERATOR = { name: '${c.OP}', contact: '' };`);
    for (const k of ['ADS', 'IAP', 'METRICS_URL', 'RANK_URL', 'OPERATOR']) if (!new RegExp(`export const ${k} =`).test(real)) fails.push(`config.js に ${k} がない（テストを直す）`);
    mkdirSync(sub);
    writeFileSync(join(sub, 'config.js'), cfg); copyFileSync(join(ROOT, 'js/policy.js'), join(sub, 'policy.js'));
    const { policyHTML } = await import(pathToFileURL(join(sub, 'policy.js')).href);
    const h = policyHTML(), tag = JSON.stringify(c);
    const sends = !!((c.RANK && c.RANK !== 'mock') || c.METRICS);
    const want = [
      ['「サーバーに送られることはありません」', has(h, '送られることはありません'), !sends],
      ['広告の段落（広告が表示されます）', has(h, '広告が表示されます'), c.ADS],
      ['「広告の表示や…購入はありません」', has(h, '広告の表示やアプリ内での購入はありません'), !c.ADS && !c.IAP],
      ['有料アイテムの段落', has(h, '有料のアイテム'), c.IAP],
      ['計測の段落（集計表）', has(h, '集計表'), !!c.METRICS],
      ['外部送信について（LIFF SDK）', has(h, '外部送信について') && has(h, 'LIFF SDK'), true],
      ['運営者名', c.OP ? has(h, c.OP + '（運営者）') : has(h, 'このポリシーは運営者が定めます'), true],
      ['LINEヤフーのポリシーへのリンク', has(h, 'lycorp.co.jp'), true],
    ];
    for (const [what, got, exp] of want) if (got !== exp) fails.push(`${tag}: ${what} が${exp ? '出ない' : '出てしまう'}`);
    if (c.RANK && c.RANK !== 'mock' && !/ランキング/.test(h)) warns.add('RANK_URL を入れた形では、タイムをサーバーに送る説明（ランキングの段落）が policy.js にまだない。RANK_URL を入れる PR で段落を足し、ここを fails に変える');
  }
  // 画面とファイルが同じ文を使っているか
  const priv = readFileSync(join(ROOT, 'privacy.html'), 'utf8'), app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  if (!/policyHTML/.test(priv)) fails.push('privacy.html が policyHTML() を使っていない（文が二重管理になる）');
  if (!/policyHTML\(\)/.test(app)) fails.push('「このアプリについて」(app.js) が policyHTML() を使っていない');
  // privacy.html の「JS が動かなくても読める」本文が、いまの設定の policyHTML() と同じか（12/20: 計測オン後も「送られることはありません」が残っていた）
  const { fillOperator, ON_REQUEST } = await import(pathToFileURL(join(ROOT, 'js/policy.js')).href);
  // 氏名・住所は書かず「請求があれば回答します」を出す
  globalThis.document = { createElement: () => ({ textContent: '', append() {} }) };
  const rows = []; fillOperator({ append: (dt, dd) => rows.push([dt.textContent, dd.textContent]), children: rows });
  delete globalThis.document;
  if (!rows.some(([k, v]) => k === '氏名・住所' && v === ON_REQUEST)) fails.push('運営者の行に「氏名・住所 請求があれば回答します」が出ない');
  const { policyHTML: livePolicy } = await import(pathToFileURL(join(ROOT, 'js/policy.js')).href);
  const fixed = priv.match(/<div id="policy">([\s\S]*?)<\/div><!--/)?.[1];
  if (fixed !== livePolicy()) fails.push('privacy.html の固定の本文（JSなしで見える文）が、いまの設定のポリシー文と違う。policyHTML() の出力で書き直す');
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`${n} 通りの設定でポリシー文を確認`);
for (const w of warns) console.log('注意（赤にしない）: ' + w);
if (fails.length) { console.log('NG\n  ' + [...new Set(fails)].slice(0, 40).join('\n  ')); process.exit(1); }
console.log('OK  設定とポリシー文は食い違っていない');
