// LINE Developers コンソールで LINEミニアプリチャネルを作ると発行される LIFF ID を入れる。
// 空のままなら LIFF を読み込まず、ふつうのWebページとして動く（ブラウザでの開発用）。
export const LIFF_ID = '2013266013-yl5EuiVg';

// 開発用: URL に ?dev=1 を付けると全ステージ解放、?map=.....|..R..|r.... で任意のマップを試せる。

// クリアタイムのランキング（上位何%）を集めるサーバーのURL。
// gas/README.md の手順で Google Apps Script を公開すると出る「ウェブアプリのURL」を入れる。
// 空のままなら、ランキングは出さず自己ベストだけを表示する。
// 開発用: URL に ?rank=mock を付ける（または 'mock' と書く）と、ダミーのタイム分布で表示を試せる。
export const RANK_URL = '';
