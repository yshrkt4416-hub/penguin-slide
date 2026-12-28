// CI 10: 設定（js/config.js）とプライバシーポリシーの文（js/policy.js）の食い違い（第3期、法務係の線引き: project memory legal.md）。
// ADS / IAP / METRICS_URL / RANK_URL / OPERATOR の組み合わせを全部作って policyHTML() を呼び、
// 「送られることはありません」「広告」「購入」「集計表」「外部への送信」などが設定どおりに出る／出ないか（広告・課金がオフなら、その言葉が1つも出ないか）を見る。
// あわせて、単独ページ privacy.html・terms.html とアプリの画面が js/policy.js の同じ文を使い、運営者情報がいちばん下に1回だけ出るかも見る。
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
    const { policyHTML, termsHTML } = await import(pathToFileURL(join(sub, 'policy.js')).href);
    const h = policyHTML(), tag = JSON.stringify(c);
    const sends = !!((c.RANK && c.RANK !== 'mock') || c.METRICS);
    const want = [
      ['「サーバーに送られることはありません」', has(h, '送られることはありません'), !sends],
      ['広告の段落', has(h, '広告配信事業者'), c.ADS],
      ['有料アイテムの段落', has(h, 'アイテムの購入'), c.IAP],
      ['広告・課金の言葉（両方オフなら1つも出さない）', /広告|購入|課金|有料|決済|特定商取引/.test(h + termsHTML()), c.ADS || c.IAP],
      ['計測の段落（集計表・Google）', has(h, '集計表') && has(h, 'Google LLC'), !!c.METRICS],
      ['外部への送信（LIFF SDK・GitHub）', has(h, '外部への送信') && has(h, 'LIFF SDK') && has(h, 'GitHub, Inc.'), true],
      ['運営者名', !c.OP || has(h, `<dd>${c.OP}</dd>`), true],
      ['LINEヤフーのポリシーへのリンク', has(h, 'lycorp.co.jp'), true],
    ];
    for (const [what, got, exp] of want) if (got !== exp) fails.push(`${tag}: ${what} が${exp ? '出ない' : '出てしまう'}`);
    if (c.RANK && c.RANK !== 'mock' && !/ランキング/.test(h)) warns.add('RANK_URL を入れた形では、タイムをサーバーに送る説明（ランキングの段落）が policy.js にまだない。RANK_URL を入れる PR で段落を足し、ここを fails に変える');
  }
  // 単独ページ（privacy.html・terms.html）が、いまの設定の文と同じか。アプリの画面も同じ LEGAL を使っているか
  const { LEGAL, ON_REQUEST, operatorHTML } = await import(pathToFileURL(join(ROOT, 'js/policy.js')).href);
  const { PAGES, legalPage } = await import(pathToFileURL(join(ROOT, 'tools/legal-pages.mjs')).href);
  for (const [f, d] of Object.entries(PAGES)) if (readFileSync(join(ROOT, f), 'utf8') !== legalPage(d)) fails.push(`${f} が js/policy.js の文とずれている。node tools/legal-pages.mjs で作り直す`);
  if (!/LEGAL\[/.test(readFileSync(join(ROOT, 'js/app.js'), 'utf8'))) fails.push('アプリの画面 (app.js) が LEGAL を使っていない（文が二重管理になる）');
  // 運営者情報は各ページのいちばん下に1回だけ。氏名・住所は書かず「ご請求があれば…」を出す
  for (const d of Object.values(LEGAL)) { const h = d.html(), n = h.split('<h2>').length - 1; if (!h.endsWith(operatorHTML(n)) || h.split('運営者情報').length !== 2 || !h.includes(ON_REQUEST)) fails.push(`${d.title}: 運営者情報がいちばん下に1回だけ、になっていない`); }
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`${n} 通りの設定でポリシー文を確認`);
for (const w of warns) console.log('注意（赤にしない）: ' + w);
if (fails.length) { console.log('NG\n  ' + [...new Set(fails)].slice(0, 40).join('\n  ')); process.exit(1); }
console.log('OK  設定とポリシー文は食い違っていない');
