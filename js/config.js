// LINE Developers コンソールで LINEミニアプリチャネルを作ると発行される LIFF ID を入れる。
// 空のままなら LIFF を読み込まず、ふつうのWebページとして動く（ブラウザでの開発用）。
export const LIFF_ID = '2013266013-yl5EuiVg';

// 開発用: URL に ?dev=1 を付けると全ステージ解放、?map=.....|..R..|r.... で任意のマップを試せる。

// クリアタイムのランキング（上位何%）を集めるサーバーのURL。
// gas/README.md の手順で Google Apps Script を公開すると出る「ウェブアプリのURL」を入れる。
// 空のままなら、ランキングは出さず自己ベストだけを表示する。
// 開発用: URL に ?rank=mock を付ける（または 'mock' と書く）と、ダミーのタイム分布で表示を試せる。
export const RANK_URL = '';

// P38 計測の送り先（空なら何も送らない）。入れるとプライバシーポリシーの文も切り替わる。
export const METRICS_URL = 'https://script.google.com/macros/s/AKfycbxOvWBycTv3sY5eQiA5J9YCMqpigIs7VOuGt1PS_rMTg8oDBYz0I7bOnCQaKZ4CActb/exec';

// 「このアプリについて」画面に出す運営者情報。空の項目は表示しない（審査前に必ず入れる）。
export const OPERATOR = { name: '', contact: '' };

// 広告・アプリ内課金のスイッチ（P10）。当面は両方オフ（審査・インボイス登録の後にオンにする）。
// 開発用: URL に ?ads=mock を付けると、ダミーの広告枠と「広告を見てヒント+1」を試せる。
export const ADS = false;
export const IAP = false;

// P12「ホーム画面に追加」のおさそい。liff.createShortcutOnHomeScreen は認証済ミニアプリでのみ使えるため、
// 認証が下りるまでは false のまま（true にしても LINE の外や未対応の端末では何も出ない）。
export const HOME_SHORTCUT = false;

// シェアのカード（Flex Message）の画像を置いている公開URL（GitHub Pages）。画像は https で外から見える場所に置く必要がある。
export const PUBLIC_BASE = 'https://yshrkt4416-hub.github.io/penguin-slide/';
