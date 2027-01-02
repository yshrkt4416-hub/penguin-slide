# 公開ドメインの引っこし（github.io → penguin.katodev.net）

状態: **仕組みだけ入れてある。ドメインはまだ切りかえていない**（新しいドメインで開いたときだけ動くので、いまの公開先では何も変わらない）。

## なぜ移すか

- 未認証の LINEミニアプリは、ヘッダーにエンドポイントURLのドメイン名が出る。
- 認証後に本番用のエンドポイントURLを変えると、原則として再審査が必要。→ 認証の申請より前に移す。

## 記録の引き継ぎ

記録は端末の localStorage にあり、ドメインごとに別。新しいドメインで**はじめて開いたときに1回だけ**次のことをする。

1. `index.html` の先頭の script が、いまの URL を sessionStorage に控えて、前のドメインの `move.html` へ移る（LINE の情報が入った URL は渡さない）。
2. `move.html` が記録を読み、`#mv=…` に付けて新しいドメインへ戻す。前の記録は消さない。
3. 新しいドメインで書きこみ、読みなおして確かめてから、ゲームを始める。

- 前のドメインにつながらないときは、そのまま始める。次に開いたときにまた試し、両方に記録があれば良いほうを残す。
- 審査用の入口（`?ch=review`）と `?fresh=1` では行わない。
- 検査は `tests/move.mjs`。**LINE の中での動きは実機で未確認。**

## してはいけないこと

- このリポジトリの GitHub Pages に独自ドメインを設定しない。前の URL が新しいほうへ転送されて `move.html` が動かなくなり、記録を引き継げなくなるおそれがある。
- 前の公開先（GitHub Pages）と `move.html` を消さない。久しぶりに開く人の記録がそこにある。

## 置き場所（Cloudflare Workers）

`wrangler.jsonc` の設定で、同じリポジトリから2つ出す。公開しないファイルは `.assetsignore`。GitHub Pages も今までどおり出し続ける。

| | ブランチ | Worker の名前 | Deploy command | URL |
|---|---|---|---|---|
| ベータ | `beta` | `penguin-slide-beta` | `npx wrangler deploy --env beta` | https://penguin-beta.katodev.net/ |
| 本番 | `main` | `penguin-slide` | `npx wrangler deploy --env=""` | https://penguin.katodev.net/ |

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

1. 記録の引き継ぎ（v1.9.1）を本番に出し、前のドメインの `move.html` が開けることを確かめる。
2. Cloudflare にベータの置き場所を作る。
3. LINE Developers の**開発用**のエンドポイントURLだけを `https://penguin-beta.katodev.net/` にする。すぐに `https://miniapp.line.me/<本番用の LIFF ID>` の `liffEndpointUrl` を見て、本番用が変わっていないことを確かめる（変わっていたら元の URL に戻す）。
4. iPhone と Android の LINE で、開発用のリンクから確かめる（ヘッダーのドメイン、ベータの記録の引き継ぎ、シェア、面へのリンク）。
5. `wrangler.jsonc` を `main` にも出し、Cloudflare に本番の置き場所を作る。ブラウザで記録の引き継ぎを確かめる。
6. **本番用**のエンドポイントURLを `https://penguin.katodev.net/` にする。困ったら前の URL に戻す（前のドメインの記録は残っている。新しいドメインで進めた分は戻らない）。
7. 認証の申請前に、開発用を `https://penguin.katodev.net/`、審査用を `https://penguin.katodev.net/?ch=review` にし、ポリシーと規約の URL、`og:image`、`docs/release.md` をそろえる。申請のときに開発用の設定が審査用・本番用へ写る可能性があるため、開発用をベータのままにしない。
