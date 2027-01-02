# ベータ → 本番の出し方

## 公開先

| | URL | もとのブランチ | 置き場所 | セーブ | 計測 |
|---|---|---|---|---|---|
| ベータ | https://penguin-beta.katodev.net/ | `beta` | Cloudflare（`penguin-slide-beta`） | `penguin-slide-beta-…` | 送らない |
| 本番（予定） | https://penguin.katodev.net/ | `main` | Cloudflare（`penguin-slide`） | `penguin-slide-save-v1` など | 送る |
| いまの本番 | https://yshrkt4416-hub.github.io/penguin-slide/ | `main` | GitHub Pages | 同上 | 送る |
| 前のベータ | https://yshrkt4416-hub.github.io/penguin-slide/beta/ | `beta` | GitHub Pages | `penguin-slide-beta-…` | 送らない |

本番を `penguin.katodev.net` へ移している途中（進み具合と手順は [domain-move.md](domain-move.md)）。セーブはドメインごとに別で、引き継がない。

- Cloudflare は、ブランチにマージするとすぐ出す（test を待たない）。**PR の test が全部緑になってからマージする。**
- GitHub Pages の公開は `.github/workflows/pages.yml` がする。`main` か `beta` に変更が入り、そのブランチの `test` が全部通ったら、両方をまとめて出し直す。テストが落ちたら前の版のまま。
- ベータは画面の版表示に「/ ベータ」、タブ名に「[ベータ]」が付く。
- ベータでは本番のセーブを読まず、ゼロから始まる。本番の進み具合で試したいときは、ベータのURLに `?copysave=1` を付けて1回開く（本番のセーブを写すだけで、本番側は書きかえない）。
- ベータで遊んでも本番の集計（METRICS_URL）には送らない。

## ふだんの流れ

1. 作業ブランチ（`claude/…` など）を作り、**`beta` に向けて** PR を出す。
2. PR の自動テスト（test）が全部緑になったら `beta` にマージする。
3. 数分後、ベータのURLと LINE の開発用の入口（https://miniapp.line.me/2013266013-yl5EuiVg ）に出る。
4. **本番に出す前に、スマホの LINE で開発用の入口を開き、前の版で遊んだ記録（★・コイン・つづきの面）が更新のあとも残っていることを確かめる。**先に前の版で1面以上遊んでおく。自動テスト（`tests/oldsave.mjs`・`tests/update.mjs`）だけで済ませない。オーナーが「そのまま本番へ」と言った件だけは省いてよい。
5. オーナーの「本番に出して」をもらい、**`beta` → `main`** の PR を出してマージする（マージコミットで。squash にしない）。
6. 本番に出たら、本番のページの版の番号を見て確かめる。

いくつかの直しをベータにためてから、まとめて本番に出してよい。

## 遊んでいる人への影響をなくす決まり（v1.6.0〜）

しくみは `js/update.js` と `sw.js`、自動テストは `tests/update.mjs`。

- 新しい版は裏で全部取りおわるまで待つ。面の途中では読み込みなおさず、**クリア画面の「つぎへ」・ホーム・ステージ選択**で「あたらしくするよ」を1秒ほど出して切りかわり、行くはずだった面・画面へ進む。閉じて次に開いたときも新しい版になる。
- 記録（セーブ）を端末に書けたと確かめてから切りかえる。控え（`…-bak`）も残し、こわれて読めないときは控えから戻す。

版を出すときに守ること:

1. 版の番号は `js/app.js`・`sw.js`・`js/solver-worker.js` の3か所を同じにする。
2. セーブの項目は**名前も形も変えない・消さない**。足すだけにする。形を変えたいときは新しい名前で足し、起動時に古い項目から写す。
3. 面の `id` は消さない・使い回さない。盤面を差しかえるときは同じ `id` のまま `"v"` を上げる（★は残る。最速タイムだけ取り直しになる）。
4. むずかしさ・値段・報酬を変えても、もらった★・コイン・券・きせかえ・開いた章は取り上げない。
5. 期間限定のごほうびの条件を、期間の途中できびしくしない。

## 急ぎの直し（本番で困っているとき）

1. `main` から直しのブランチを作り、`main` に PR → テスト緑でマージ（本番に出る）。
2. すぐに `main` を `beta` に取りこむ（`main` → `beta` の PR をマージ）。忘れるとベータが本番より古くなる。

## 本番を元に戻す

- `main` で問題の PR を revert する PR を出してマージ（テストが通れば数分で戻る）。
- 公開の仕組みそのものが止まったときは、Actions の「pages」を開いて Run workflow で出し直す。

## LINEミニアプリとの対応

LINEミニアプリのチャネルには3つの入口があり、それぞれ LIFF ID とエンドポイントURL（コンソールの「ウェブアプリ設定」）が別。`js/config.js` は、開いた場所を見て LIFF ID を選ぶ。**本番のコードに開発用の LIFF ID を入れない**（一般の人が開けなくなるおそれがある）。

| 入口 | LIFF ID | エンドポイントURL | いま（2027-01-02） |
|---|---|---|---|
| 開発用（管理者・テスターだけ） | `2013266013-yl5EuiVg` | **いつもベータ** `https://penguin-beta.katodev.net/` | 設定ずみ |
| 審査用 | `2013266015-OGiQYk2w` | `https://penguin.katodev.net/?ch=review`（中身は本番と同じ。計測は送らない） | LINE の仮のページ。申請の前に変える（予定） |
| 本番用（一般の人） | `2013266016-vo3VSns1` | `https://penguin.katodev.net/` | 前のURL（github.io）。これから変える（予定） |

- 一般の人に配るリンクは `https://miniapp.line.me/2013266016-vo3VSns1`。ドメインが変わっても同じ。
- エンドポイントURLを変えたら、3つとも `https://miniapp.line.me/<LIFF ID>` のページの `liffEndpointUrl` で行き先を確かめる。公式ガイドには「未認証の間は開発用の内容が本番用に反映される」とあるが、2026-12-21 と 2027-01-02 に開発用の URL を変えたとき、本番用の URL は変わらなかった。
- シェアには、コンソールの「シェアターゲットピッカー」がオンであることが要る（2027-01-02 にオン）。

### 認証を申請するとき

1. 本番用が `https://penguin.katodev.net/` になっていて、シェアも動くことを確かめる（認証のあとに本番用の URL やシェアターゲットピッカーを変えると、原則として再審査）。
2. 審査用を `https://penguin.katodev.net/?ch=review` にして、開けることを確かめる。開発用はベータのまま変えない。
3. 申請する。
4. **申請のすぐあとと、承認・公開のすぐあとに、3つの入口の `liffEndpointUrl` を見直す。**公式ガイドには「審査開始時に審査用へ、公開時に本番用へ、開発用の設定がコピーされる」とあり、エンドポイントURLがふくまれるかは書かれていない。審査用か本番用がベータになっていたら、すぐに上の表の URL へ戻す。

## 最初に1回だけ（設定）

- Cloudflare: [domain-move.md](domain-move.md) の「置き場所」。
- GitHub のリポジトリ → Settings → Pages → Build and deployment の Source を **GitHub Actions** にする。（2026-12-21 済み）

## 認証が下りたら: ホーム画面に置く案内を出す（P80）

`liff.createShortcutOnHomeScreen()` は認証済ミニアプリだけの機能なので、`js/config.js` の `HOME_SHORTCUT` を `false` にしてある。

1. 認証が下りたら `HOME_SHORTCUT = true` にして（VERSION も上げる）、いつもどおり beta → main で出す。
2. iPhone と Android の LINE で、せってい →「ホーム画面に置く」から実際に置き、アイコンからひらいてプレゼントが届くかを確かめる。

認証の前は、ベータのURL（https://penguin-beta.katodev.net/ ）に `?homemock=1` を付けると案内と特典の流れを試せる（アイコンは実際には置かれない）。
