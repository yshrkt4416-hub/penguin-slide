# 公開ドメインの引っこし（github.io → penguin.katodev.net）

状態: **準備中。ドメインはまだ切りかえていない。**

## なぜ移すか

- 未認証の LINEミニアプリは、ヘッダーにエンドポイントURLのドメイン名が出る。
- 認証後に本番用のエンドポイントURLを変えると、原則として再審査が必要。→ 認証の申請より前に移す。

## 記録は引き継がない

記録は端末の localStorage にあり、ドメインごとに別。**新しいドメインでは最初からになる**（2027-01-02 オーナーの決定。公開後まもなく、遊んでいるのがほぼ身内のため）。前のドメインの記録は消えない。
v1.9.1〜1.9.2 には引き継ぎの仕組み（`move.html`）があったが、v1.9.3 で外した。要るときは PR #138 を見る。

## 置き場所（Cloudflare Workers）

`wrangler.jsonc` の設定で、同じリポジトリから2つ出す。公開しないファイルは `.assetsignore`。GitHub Pages も今までどおり出し続ける。

| | ブランチ | Worker の名前 | Deploy command | URL |
|---|---|---|---|---|
| ベータ | `beta` | `penguin-slide-beta` | `npx wrangler deploy --env beta` | https://penguin-beta.katodev.net/ |
| 本番 | `main` | `penguin-slide` | `npx wrangler deploy --env=""` | https://penguin.katodev.net/ |

- 画面では Settings → Build の「Production branch」と「Deploy command」に上の表の値を入れる（Build command は空）。Deploy command が初期値の `npx wrangler deploy` のままだと、ベータの Worker に本番のドメインが付くおそれがある。
- 設定を変えただけでは出し直されないことがある。そのブランチに次のマージが入ると出る。
- デプロイすると、DNS の行と証明書も Cloudflare が作る（`custom_domain`）。手で DNS を足さない。
- 本番以外のブランチのビルド（非本番ブランチのビルド）は切っておく。
- Cloudflare は push のたびにすぐ出す（GitHub Pages と違い、ブランチの test を待たない）。**PR の test が全部緑になってからマージする。**

## LINE の入口と LIFF ID

`js/config.js` が、開いた場所で LIFF ID を選ぶ。

| 開いた場所 | LIFF ID |
|---|---|
| `penguin-beta.katodev.net` | 開発用 |
| `penguin.katodev.net/?ch=review` | 審査用 |
| `penguin.katodev.net` ・ いまの本番 | 本番用 |
| いまのベータ（github.io の `/beta/`） | なし（LINE につながない） |

## 切りかえの順番（それぞれオーナーの確認を取ってから）

1. Cloudflare にベータの置き場所を作る。
2. LINE Developers の**開発用**のエンドポイントURLだけを `https://penguin-beta.katodev.net/` にする。すぐに `https://miniapp.line.me/<本番用の LIFF ID>` の `liffEndpointUrl` を見て、本番用が変わっていないことを確かめる（変わっていたら元の URL に戻す）。
3. iPhone と Android の LINE で、開発用のリンクから確かめる（ヘッダーのドメイン、遊んだ記録が残るか、シェア、面へのリンク）。
4. `wrangler.jsonc` を `main` にも出し、Cloudflare に本番の置き場所を作る。ブラウザで開けることを確かめる。
5. **本番用**のエンドポイントURLを `https://penguin.katodev.net/` にする。困ったら前の URL に戻す（前のドメインの記録は残っている。新しいドメインで進めた分は戻らない）。
6. 認証の申請前に、開発用を `https://penguin.katodev.net/`、審査用を `https://penguin.katodev.net/?ch=review` にし、ポリシーと規約の URL、`og:image`、`docs/release.md` をそろえる。申請のときに開発用の設定が審査用・本番用へ写る可能性があるため、開発用をベータのままにしない。
