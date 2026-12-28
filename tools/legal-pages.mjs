// js/policy.js の文から、単独ページ privacy.html（プライバシーポリシー）と terms.html（利用規約）を作る。JS なしで読める。
// URL は LINE Developers の登録に使うので変えない。
//   node tools/legal-pages.mjs          作り直す
//   node tools/legal-pages.mjs --check  ずれていたら赤（tests/policy.mjs からも見る）
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEGAL } from '../js/policy.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const legalPage = ({ title, html }) => `<!DOCTYPE html>
<html lang="ja">
<!-- tools/legal-pages.mjs が js/policy.js から作ったファイル。手で直さない -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | PENGUIN SLIDE!</title>
<link rel="stylesheet" href="fonts/fonts.css">
<style>
  body{margin:0;background:#e8f7ff;color:#0b2d5c;font:500 15px/1.8 "M PLUS Rounded 1c",system-ui,sans-serif}
  main{max-width:640px;margin:0 auto;padding:24px 18px 48px}
  .app{font:400 22px/1.2 "Lilita One",sans-serif;color:#2f9cf0;text-decoration:none}
  h1{font-weight:800;font-size:22px;margin:8px 0 12px}
  h2{font-weight:800;font-size:17px;margin:28px 0 6px;border-left:6px solid #2f9cf0;padding-left:8px}
  p{margin:0 0 10px}ul{margin:0 0 10px;padding-left:1.3em}
  dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 10px}dt{font-weight:800}dd{margin:0}
  main a:not(.app){color:#155fc2}
</style>
</head>
<body>
<main>
  <a class="app" href="./">PENGUIN SLIDE!</a>
  <h1>${title}</h1>
  ${html()}
</main>
</body>
</html>
`;
export const PAGES = { 'privacy.html': LEGAL.privacy, 'terms.html': LEGAL.terms };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0;
  for (const [f, d] of Object.entries(PAGES)) {
    const want = legalPage(d);
    if (!process.argv.includes('--check')) writeFileSync(ROOT + f, want);
    else if (readFileSync(ROOT + f, 'utf8') !== want) { console.log(`NG  ${f} が js/policy.js とずれている`); bad = 1; }
  }
  process.exit(bad);
}
