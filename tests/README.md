# 自動テスト（CI）

PR を出すたび（と main に入るたび）に GitHub Actions で次の5つが自動で回ります（`.github/workflows/test.yml`）。
PR の画面の下の「Checks」が全部緑ならマージしてOK、赤ならどこで落ちたかをログで見られます。

| ジョブ | 中身 | 時間のめやす |
|---|---|---|
| 全面のBFS解きなおし (`tests/bfs.mjs`) | `tools/stages.mjs --check` に加えて、stages/ の .json ぜんぶ（本編とイベント面）を対象に、エンジンの高速ソルバーを使わない素直なBFS（盤面込み）で全面を解き直し、opt・engine.solve と一致するか、その手順で本当にクリアになるかを見る | 約1.5分 |
| 矢印の氷のループ検査 (`tests/data/loopcheck.mjs`、BFSジョブ内) | stages/*.json の矢印（^ v < >）がある面ごとに、行けるすべての状態ですべての手を試し、1回の滑りで同じ矢印に2回乗るループ手が0か、探索が打ち切られないかを見る。数え方はデータ係の `metrics.mjs` と共通（原本は project files data/）。engine.js が LOOPS と resetLoops() を export している前提 | 矢印の面10面で約15秒 |
| 版の上げ忘れ (`tests/version.mjs`、BFSジョブ内) | PR で sw.js の FILES にあるファイル（index.html・js・css・stages など）が main から変わっていたら、js/app.js の VERSION も変わっているかを見る（上げないと一度開いた人に直した中身が届かない）。PR 以外では何もしない | 数秒 |
| 通しプレイ 1/7〜7/7 (`tests/play.mjs`) | 本物の画面でスワイプして全面を解く。各面で タップ→矢印、動かない手（数えない）、海や穴に落ちる手（1手ふえて位置が戻る）、寄り道2手、戻す、5面ごとに最初から を混ぜてから最短で解き、クリア画面・保存された★・「あとn手で★3」・「次へ」が押せるか（幕がかぶっていないか）を見る。7つに分けて並列 | 各3分前後 |
| 旧セーブ互換 (`tests/oldsave.mjs`) | v0.1 / v0.2 / v0.5 / v0.22 / v0.28 の形のセーブ、知らない項目、壊れたJSON を入れて開き、★の合計・面と章タブの解放・★の数がセーブどおりか、1面をクリアしても前のセーブが消えないかを見る | 約1.5分 |
| 起動の速さ (`tests/speed.mjs`) | `sw.js` の V が `js/app.js` の VERSION と同じか、js/css/fonts/stages のファイルが `sw.js` の FILES に全部あるかを見たうえで、遅い回線のまね（往復150ms・下り1.6Mbps）で 1回目／2回目（sw.js なし）／2回目（sw.js あり）の「あそぶ」が押せるまでの時間をはかる。結果は Actions の Summary に表で出る。sw.js ありの2回目が速くなっていなければ赤 | 約1分 |
| 340px表示 (`tests/narrow.mjs`) | 幅340pxで タイトル（はじめて／全クリ）・ステージ選択・各章の最初の面と大きい盤面・クリア画面・じっせき・このアプリについて・マップをつくる・ショップ を開き、横スクロール、画面の外に切れるボタンや文字、ボタンの重なり、盤面のはみ出しを見る。スクショは Actions の成果物 `narrow-340px` | 約1分 |
| 見た目 幅320〜430 (`tests/widths.mjs`、幅ごとに5並列) | 幅 320×568 / 340×640 / 375×667 / 390×844 / 430×932 で、日付を ふだん（1/12）・クリスマス（12/22）・お正月＋ふりかえり（1/1）に変えて、タイトル（はじめて／40面クリア）・ステージ選択・ずかん・ゲーム中のメニュー・じっせき・このアプリについて・カレンダー・設定・どこまでも・ショップ・40面・章の終わりの★2クリア画面・ふりかえり を開き、はみ出し（横・縦）、ボタンどうし／ボタンと文字（版表記など）の重なり、ボタンの文字の切れ、日本語の文が1字だけ次の行に落ちていないか を見る。既知の問題はファイル先頭の KNOWN に理由つきで書くと赤にしない（直したら消す）。スクショは成果物 `widths-<幅>` | 各1分前後 |
| ホーム1画面 (`tests/homefit.mjs`、2並列) | スマホの大きさ7つ＋LINEの中の高さ5つ（320×504・375×603・390×753・430×829・360×460）で、はじめて／遊んだ人／全部★3 × ふだん・週替わりの帯・クリスマス・お正月・ふりかえり・ひなまつり・ホワイトデー のタイトルを開き、#title の縦スクロール・ページののび・画面の外のボタンがあれば赤。360×640・360×460・390×753 では文字1.3倍（Androidの文字サイズ設定）も見る。KNOWN なし（加藤さんの禁止事項） | 各約3分 |
| チュートリアル (`tests/tutorial.mjs`) | `?fresh=1`・`open({ tut: true })` で、はじめての人として1〜10面を 340×640 と 360×460 で通す。EXPECTED の吹き出しがどれも1回ずつ出るか（指す先が見えずに「済み」だけ付いたものも赤）、吹き出しが画面の中か、指す丸（盤全体のときはペンギンとおうち）にかぶらないか、ゲーム中はタイマーが止まるか、7面の券+1が1回か、2回目は出ないか、とばす／せっていの「見る」、10面以上クリアの人には出ないか。チュートリアルを変えたら EXPECTED も変える | 約4分 |
| スワイプ (`tests/swipe.mjs`) | 実際のタッチ（CDP）で試す。12pxで動き10pxでは動かない、ペンギンの横0.8マス（盤の外も）から始めても近いペンギンが動く、タップ→矢印で動く、ゲーム画面・ペンギンの上・≡メニュー・クリア画面・タイトル・ステージ選択で下スワイプの touchmove を止める（LINE の中で下スワイプするとミニアプリが小さくなるため）、360×460 でステージのリスト・章タブ・せってい・ずかんは指でスクロールできる。LINE 実機の最小化そのものは再現できない | 約2分 |
| コインの収支 (`tests/economy.mjs`、BFSジョブ内) | `tests/data/coins.mjs --json` で app.js・art.js・stages から収支を読み、ビジネス係の基準「一度きり÷常設 35〜50%」「毎日÷週替わり 30〜50%」に入っているかを見る。上限まであと何枚かも出る。外れたらビジネス係へ | 数秒 |
| 設定とポリシー文 (`tests/policy.mjs`、BFSジョブ内) | config.js の ADS / IAP / METRICS_URL / RANK_URL / OPERATOR の全48通りで policyHTML() を作り、「送られることはありません」・広告・有料アイテム・計測・外部送信・運営者名の段落が設定どおりに出る／出ないか、privacy.html と「このアプリについて」が同じ policyHTML を使っているかを見る | 数秒 |

LIFF SDK など外への通信はテストでは止めています（LINE の外で開いたときと同じ状態）。

## 手元で回す

```sh
npm install                      # playwright が入る
npx playwright install chromium  # 初回だけ
npm run test:bfs                 # ブラウザ不要
node tests/play.mjs 31 40        # 31〜40面だけ通しプレイ（3つ目の数字は乱数のseed）
SHARD=2/7 node tests/play.mjs    # CI と同じ分け方
npm run test:oldsave
npm run test:narrow              # NARROW_H=568 で高さも変えられる
```

## テストを足すとき

- 新しいセーブ項目を足したら `tests/oldsave.mjs` の SAVES に、その版の形を1つ足す。
- 版を上げたら（`js/app.js` の VERSION）、`sw.js` の V も同じにする。js/css/fonts/stages にファイルを足したら `sw.js` の FILES にも足す（どちらも speed.mjs が見る）。
- ほかのテストでは sw.js は止めてある（`lib.mjs` の `serviceWorkers: 'block'`）。
- 新しい画面を足したら `tests/narrow.mjs` で開いて `check(page, '<section id>', '名前')` を1行足す。
- 新しい画面やボタンを足したら `tests/widths.mjs` でも開く（タイトルに出るものは日付 DATES を足す）。
- コインの報酬や値段、じっせき、面を足したら `node tests/economy.mjs` で基準に入っているかを見る（`tests/data/coins.mjs` が正本、project files data/ は写し）。
- config.js にスイッチを足したら `tests/policy.mjs` の組み合わせと期待する文を足す。
- 面が増えても `play.mjs` / `bfs.mjs` は stages.json から全部読むので、そのままでよい。イベント面は stages/<key>.json を置けば bfs.mjs が自動で対象にする。

## 画面確認用URL ?show=…（第3期）
セーブを書きかえずに、その画面を直接開く。`&n=` は面の番号（1から、省略時10）、`&stars=` は 2（省略時）か 3。
- 画面: `title` `select` `shop` `badges` `about` `editor` `game`
- シート: `settings` `cal` `emode` `course`（おわったよ）`recap` `news` 
- クリア画面: `clear`（例 `?show=clear&n=10` 章末★2＋次章予告、`?show=clear&n=5&stars=3`）、`watchask`（最短の手順の確認）、`watch`（再生中）
- 日付は `?event=xmas|newyear|recap` や Playwright の clock と組み合わせる。知らない名前ならコンソールに一覧が出る。

