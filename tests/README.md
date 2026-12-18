# 自動テスト（CI）

PR を出すたび（と main に入るたび）に GitHub Actions で次の4つが自動で回ります（`.github/workflows/test.yml`）。
PR の画面の下の「Checks」が全部緑ならマージしてOK、赤ならどこで落ちたかをログで見られます。

| ジョブ | 中身 | 時間のめやす |
|---|---|---|
| 全面のBFS解きなおし (`tests/bfs.mjs`) | `tools/stages.mjs --check` に加えて、エンジンの高速ソルバーを使わない素直なBFS（盤面込み）で全面を解き直し、opt・engine.solve と一致するか、その手順で本当にクリアになるかを見る | 約1.5分 |
| 通しプレイ 1/7〜7/7 (`tests/play.mjs`) | 本物の画面でスワイプして全面を解く。各面で タップ→矢印、動かない手（数えない）、海や穴に落ちる手（1手ふえて位置が戻る）、寄り道2手、戻す、5面ごとに最初から を混ぜてから最短で解き、クリア画面・保存された★・「あとn手で★3」・「次へ」が押せるか（幕がかぶっていないか）を見る。7つに分けて並列 | 各3分前後 |
| 旧セーブ互換 (`tests/oldsave.mjs`) | v0.1 / v0.2 / v0.5 / v0.22 / v0.28 の形のセーブ、知らない項目、壊れたJSON を入れて開き、★の合計・面と章タブの解放・★の数がセーブどおりか、1面をクリアしても前のセーブが消えないかを見る | 約1.5分 |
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
- 新しい画面を足したら `tests/narrow.mjs` で開いて `check(page, '<section id>', '名前')` を1行足す。
- 面が増えても `play.mjs` / `bfs.mjs` は stages.json から全部読むので、そのままでよい。
