# ベータ → 本番の出し方

## 2つの公開先

| | URL | もとのブランチ | セーブ | 計測 |
|---|---|---|---|---|
| 本番 | https://yshrkt4416-hub.github.io/penguin-slide/ | `main` | `penguin-slide-save-v1` など | 送る |
| ベータ | https://yshrkt4416-hub.github.io/penguin-slide/beta/ | `beta` | `penguin-slide-beta-…`（本番と別） | 送らない |

- 公開は `.github/workflows/pages.yml` がする。`main` か `beta` に変更が入り、そのブランチの `test` が全部通ったら、両方をまとめて出し直す。テストが落ちたら前の版のまま。
- ベータは画面の版表示に「/ ベータ」、タブ名に「[ベータ]」が付く。
- ベータでは本番のセーブを読まず、ゼロから始まる。本番の進み具合で試したいときは、ベータのURLに `?copysave=1` を付けて1回開く（本番のセーブを写すだけで、本番側は書きかえない）。
- ベータで遊んでも本番の集計（METRICS_URL）には送らない。

## ふだんの流れ

1. 作業ブランチ（`claude/…` など）を作り、**`beta` に向けて** PR を出す。
2. PR の自動テスト（test）が全部緑になったら `beta` にマージする。
3. 数分後、ベータのURL（とLINEの開発用ミニアプリ）に出る。スマホ・LINEの中で確認する。
4. 問題なければ、**`beta` → `main`** の PR を出してマージする（マージコミットで。squash にしない）。
5. `main` の test が通ると本番に出る。

いくつかの直しをベータにためてから、まとめて本番に出してよい。

## 急ぎの直し（本番で困っているとき）

1. `main` から直しのブランチを作り、`main` に PR → テスト緑でマージ（本番に出る）。
2. すぐに `main` を `beta` に取りこむ（`main` → `beta` の PR をマージ）。忘れるとベータが本番より古くなる。

## 本番を元に戻す

- `main` で問題の PR を revert する PR を出してマージ（テストが通れば数分で戻る）。
- 公開の仕組みそのものが止まったときは、Actions の「pages」を開いて Run workflow で出し直す。

## LINEミニアプリとの対応

LINEミニアプリのチャネルには「開発用・審査用・本番用」の3つの入口があり、それぞれ LIFF ID とエンドポイントURLが別。

| LINEの入口 | エンドポイントURL | `js/config.js` |
|---|---|---|
| 開発用（テスターだけ開ける） | ベータのURL `…/penguin-slide/beta/` | `LIFF_ID_BETA` に開発用の LIFF ID |
| 審査用・本番用 | 本番のURL `…/penguin-slide/` | `LIFF_ID_PROD`（いまの LIFF ID） |

`LIFF_ID_BETA` が空のあいだ、ベータはLINEにつながないふつうのWebページとして動く（ブラウザでは問題なく遊べる。シェアなどLINEの機能だけ使えない）。

## 最初に1回だけ（設定）

- GitHub のリポジトリ → Settings → Pages → Build and deployment の Source を **GitHub Actions** にする。
  これまでの「main ブランチから」のままだと、ベータのURLは出ない（本番はいままでどおり出る）。
- LINE Developers → このミニアプリのチャネル → 開発用の LIFF の設定で、エンドポイントURLをベータのURLにする。その LIFF ID を `LIFF_ID_BETA` に入れる。
