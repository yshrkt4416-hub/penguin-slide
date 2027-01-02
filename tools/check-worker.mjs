// Cloudflare の自動ビルドで、公開の直前に動く確認（wrangler.jsonc の build.command）。
//   node tools/check-worker.mjs <この設定を出してよい Worker の名前>
// 自動ビルドは Worker の名前だけを上書きするので、Deploy command の --env を入れ忘れると、ほかの Worker に本番の設定が入り、
// 本番の独自ドメインがそちらへ移るおそれがある。名前が合わなければ、ここで止める（何も公開されない）。
const want = process.argv[2], got = process.env.WRANGLER_CI_OVERRIDE_NAME;
if (!want || got && got !== want) {
  console.error(`止めました: Worker「${got}」に「${want}」用の設定を出そうとしています。Settings → Build の Deploy command を docs/domain-move.md の表に合わせてください。`);
  process.exit(1);
}
console.log(`Worker の名前 OK: ${got || '（手元）'} / ${want}`);
