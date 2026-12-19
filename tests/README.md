# 自動テスト（CI）

PR を出すたび（と main に入るたび）に GitHub Actions で次の5つが自動で回ります（`.github/workflows/test.yml`）。
PR の画面の下の「Checks」が全部緑ならマージしてOK、赤ならどこで落ちたかをログで見られます。

| ジョブ | 中身 | 時間のめやす |
|---|---|---|
| 全面のBFS解きなおし (`tests/bfs.mjs`) | `tools/stages.mjs --check` に加えて、エンジンの高速ソルバーを使わない素直なBFS（盤面込み）で全面を解き直し、opt・engine.solve と一致するか、その手順で本当にクリアになるかを見る | 約1.5分 |
| 矢印の氷のループ検査 (`tests/data/loopcheck.mjs`、BFSジョブ内) | stages/*.json の矢印（^ v < >）がある面ごとに、行けるすべての状態ですべての手を試し、1回の滑りで同じ矢印に2回乗るループ手が0か、探索が打ち切られないかを見る。数え方はデータ係の `metrics.mjs` と共通（原本は project files data/）。engine.js が LOOPS と resetLoops() を export している前提 | 矢印の面10面で約15秒 |
| 版の上げ忘れ (`tests/version.mjs`、BFSジョブ内) | PR で sw.js の FILES にあるファイル（index.html・js・css・stages など）が main から変わっていたら、js/app.js の VERSION も変わっているかを見る（上げないと一度開いた人に直した中身が届かない）。PR 以外では何もしない | 数秒 |
| 通しプレイ 1/7〜7/7 (`tests/play.mjs`) | 本物の画面でスワイプして全面を解く。各面で タップ→矢印、動かない手（数えない）、海や穴に落ちる手（1手ふえて位置が戻る）、寄り道2手、戻す、5面ごとに最初から を混ぜてから最短で解き、クリア画面・保存された★・「あとn手で★3」・「次へ」が押せるか（幕がかぶっていないか）を見る。7つに分けて並列 | 各3分前後 |
| 旧セーブ互換 (`tests/oldsave.mjs`) | v0.1 / v0.2 / v0.5 / v0.22 / v0.28 の形のセーブ、知らない項目、壊れたJSON を入れて開き、★の合計・面と章タブの解放・★の数がセーブどおりか、1面をクリアしても前のセーブが消えないかを見る | 約1.5分 |
| 起動の速さ (`tests/speed.mjs`) | `sw.js` の V が `js/app.js` の VERSION と同じか、js/css/fonts/stages のファイルが `sw.js` の FILES に全部あるかを見たうえで、遅い回線のまね（往復150ms・下り1.6Mbps）で 1回目／2回目（sw.js なし）／2回目（sw.js あり）の「あそぶ」が押せるまでの時間をはかる。結果は Actions の Summary に表で出る。sw.js ありの2回目が速くなっていなければ赤 | 約1分 |
| 340px表示 (`tests/narrow.mjs`) | 幅340pxで タイトル（はじめて／全クリ）・ステージ選択・各章の最初の面と大きい盤面・クリア画面・じっせき・このアプリについて・マップをつくる・ショップ を開き、横スクロール、画面の外に切れるボタンや文字、ボタンの重なり、盤面のはみ出しを見る。スクショは Actions の成果物 `narrow-340px` | 約1分 |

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
- 面が増えても `play.mjs` / `bfs.mjs` は stages.json から全部読むので、そのままでよい。

## 画面確認用URL ?show=…（第3期）
セーブを書きかえずに、その画面を直接開く。`&n=` は面の番号（1から、省略時10）、`&stars=` は 2（省略時）か 3。
- 画面: `title` `select` `shop` `badges` `about` `editor` `game`
- シート: `settings` `cal` `emode` `course`（おわったよ）`recap` `news` 
- クリア画面: `clear`（例 `?show=clear&n=10` 章末★2＋次章予告、`?show=clear&n=5&stars=3`）、`watchask`（最短の手順の確認）、`watch`（再生中）
- 日付は `?event=xmas|newyear|recap` や Playwright の clock と組み合わせる。知らない名前ならコンソールに一覧が出る。

## さかなコインの収支（第3期）
`node tests/data/coins.mjs --repo . --check` … ① 一度きり÷常設 35〜50%、② 毎日÷週替わり 30〜50%。外れたら CI が落ちる。値を変えたら business/coin-economy.md も同じPRで直す。
