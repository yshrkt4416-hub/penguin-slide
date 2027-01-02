# 公開ドメインの引っこし（github.io → penguin.katodev.net）

状態: **ベータと本番は移し終えた（2027-01-02）。残りは審査用**（下の「切りかえの順番と進み具合」）。

## なぜ移すか

- 未認証の LINEミニアプリは、ヘッダーにエンドポイントURLのドメイン名が出る。
- 認証後に本番用のエンドポイントURLを変えると、原則として再審査が必要。→ 認証の申請より前に移す。

## 記録は引き継がない

記録は端末の localStorage にあり、ドメインごとに別。**新しいドメインでは最初からになる**（2027-01-02 オーナーの決定。公開後まもなく、遊んでいるのがほぼ身内のため）。前のドメインの記録は消えない。
v1.9.1〜1.9.2 には引き継ぎの仕組み（`move.html`）があったが、v1.9.3 で外した。要るときは PR #138 を見る。

## 置き場所（Cloudflare Workers）

`wrangler.jsonc` の設定で、同じリポジトリから3つ出す。公開しないファイルは `.assetsignore`。GitHub Pages も今までどおり出し続ける。

| | ブランチ | Worker の名前 | Deploy command | URL |
|---|---|---|---|---|
| ベータ | `beta` | `penguin-slide-beta` | `npx wrangler deploy --env beta` | https://penguin-beta.katodev.net/ |
| 本番 | `main` | `penguin-slide` | `npx wrangler deploy --env=""` | https://penguin.katodev.net/ |
| 審査用（予定） | `review` | `penguin-slide-review` | `npx wrangler deploy --env review` | https://penguin-review.katodev.net/ |

- 画面では Settings → Build の「Production branch」と「Deploy command」に上の表の値を入れる（Build command は空）。Deploy command が初期値の `npx wrangler deploy` のままだと、ベータや審査用の Worker に本番の設定が入り、本番のドメインがそちらへ移るおそれがある。入れ忘れたときは `tools/check-worker.mjs` が Worker の名前を見て、公開の前に止める（`wrangler.jsonc` の `build.command`）。
- 設定を変えただけでは出し直されないことがある。そのブランチに次のマージが入ると出る。
- デプロイすると、DNS の行と証明書も Cloudflare が作る（`custom_domain`）。手で DNS を足さない。
- 本番以外のブランチのビルド（非本番ブランチのビルド）は切っておく。
- Cloudflare は push のたびにすぐ出す（GitHub Pages と違い、ブランチの test を待たない）。**PR の test が全部緑になってからマージする。**

## LINE の入口と LIFF ID

`js/config.js` が、開いた場所で LIFF ID を選ぶ。

| 開いた場所 | LIFF ID |
|---|---|
| `penguin-beta.katodev.net` | 開発用 |
| `penguin-review.katodev.net` | 審査用 |
| `penguin.katodev.net` ・ 前の本番（github.io） | 本番用 |
| 前のベータ（github.io の `/beta/`） | なし（LINE につながない） |

## 切りかえの順番と進み具合

1. 済み（2027-01-02）: Cloudflare にベータの置き場所を作る。
2. 済み（2027-01-02）: LINE の開発用のエンドポイントURLを `https://penguin-beta.katodev.net/` にし、実機でヘッダーのドメイン・記録が残ること・シェアのボタンが出ることを確かめる。開発用はこのまま変えない。
3. 済み（2027-01-02）: Cloudflare に本番の置き場所を作る。ブラウザで v1.9.3 が開いた。
4. 済み（2027-01-02）: **本番用**のエンドポイントURLを `https://penguin.katodev.net/` にする。困ったら前の URL に戻す（前のドメインの記録は残っている。新しいドメインで進めた分は戻らない）。
5. 済み（2027-01-02）: 本番の入口から LINE で開き、ヘッダーのドメインと、画像付きのシェアが送れることを確かめる。`og:image` は v1.9.4 で新しいドメインにした。残り: コンソールのプライバシーポリシーの URL を `https://penguin.katodev.net/privacy` にする（`privacy.html` で開いてもここへ移る）。
6. 予定（認証の申請の前）: 審査用の置き場所を作り、審査用の URL を変える。手順は [review.md](review.md)。
