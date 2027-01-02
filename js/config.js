// ベータ版（https://yshrkt4416-hub.github.io/penguin-slide/beta/ 、beta ブランチから自動公開）で動いているか。
// ベータではセーブ・設定を本番と別のキーにしまい、計測は送らない（docs/release.md）。
// 新しいドメインでは https://penguin-beta.katodev.net/ がベータ（docs/domain-move.md）。
const HOST = typeof location !== 'undefined' ? location.hostname : '';
const BETA_HOST = HOST === 'penguin-beta.katodev.net';
export const BETA = BETA_HOST || typeof location !== 'undefined' && /\/beta\//.test(location.pathname); // node のテストでは location がない
// 本番と同じ名前のキーを、ベータでは penguin-slide-beta-… に読みかえる（本番のキー名は変えない＝セーブはそのまま）
export const key = k => BETA ? k.replace(/^penguin-slide-/, 'penguin-slide-beta-') : k;

// LINE Developers コンソールで LINEミニアプリチャネルを作ると発行される LIFF ID を入れる。
// 空のままなら LIFF を読み込まず、ふつうのWebページとして動く（ブラウザでの開発用）。
// LINEミニアプリは「開発用・審査用・本番用」で LIFF ID が別。本番（main）は LIFF_ID_PROD、ベータは開発用の LIFF ID を使う。
// 開発用のエンドポイントURLをベータのURLにして、その LIFF ID を LIFF_ID_BETA に入れる（空ならベータはLINEにつながないWebページとして動く）。
// 2026-12-21 オーナー: 開発用 2013266013-yl5EuiVg（エンドポイント=ベータ）/ 審査用 2013266015-OGiQYk2w / 本番用 2013266016-vo3VSns1
const LIFF_ID_PROD = '2013266016-vo3VSns1';
// 新しいドメインのベータだけ LINE につなぐ（開発用のエンドポイント = https://penguin-beta.katodev.net/ ）。
// GitHub Pages のベータ（…/beta/）は、これまでどおり LINE につながないWebページとして動かす（空）。
const LIFF_ID_BETA = BETA_HOST ? '2013266013-yl5EuiVg' : '';
// 認証の審査では、審査担当者が審査用の入口（審査用 LIFF ID）から開く。liff.init には開いた入口の LIFF ID を渡す決まりなので、
// 審査用のエンドポイントURLだけ …/penguin-slide/?ch=review にしておき、その印があれば審査用の LIFF ID を使う（中身は本番と同じ）。
const LIFF_ID_REVIEW = '2013266015-OGiQYk2w';
export const REVIEW = !BETA && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ch') === 'review';
export const LIFF_ID = BETA ? LIFF_ID_BETA : REVIEW ? LIFF_ID_REVIEW : LIFF_ID_PROD;

// 開発用: URL に ?dev=1 を付けると全ステージ解放、?map=.....|..R..|r.... で任意のマップを試せる。

// クリアタイムのランキング（上位何%）を集めるサーバーのURL。
// gas/README.md の手順で Google Apps Script を公開すると出る「ウェブアプリのURL」を入れる。
// 空のままなら、ランキングは出さず自己ベストだけを表示する。
// 開発用: URL に ?rank=mock を付ける（または 'mock' と書く）と、ダミーのタイム分布で表示を試せる。
export const RANK_URL = '';

// P38 計測の送り先（空なら何も送らない）。入れるとプライバシーポリシーの文も切り替わる。
export const METRICS_URL = 'https://script.google.com/macros/s/AKfycbxOvWBycTv3sY5eQiA5J9YCMqpigIs7VOuGt1PS_rMTg8oDBYz0I7bOnCQaKZ4CActb/exec';

// プライバシーポリシーと利用規約の最後に出す運営者情報。空の項目は表示しない（審査前に必ず入れる）。
// name はLINE Developersのプロバイダー名と同じ表記にする。contact は個人情報の出ない窓口（メールアドレスはそのままの文字で出る。https:// ならリンクになる）。
// 氏名（本名）と住所は書かない。画面には「氏名・住所 請求があれば回答します」と出る（js/policy.js ON_REQUEST）。
export const OPERATOR = { name: 'katodev', contact: 'info@katodev.net' };

// 広告・アプリ内課金のスイッチ（P10）。当面は両方オフ（審査・インボイス登録の後にオンにする）。
// 開発用: URL に ?ads=mock を付けると、ダミーの広告枠と「広告を見てヒント+1」を試せる。
export const ADS = false;
export const IAP = false;

// P12「ホーム画面に追加」のおさそい。liff.createShortcutOnHomeScreen は認証済ミニアプリでのみ使えるため、
// 認証が下りるまでは false のまま（true にしても LINE の外や未対応の端末では何も出ない）。
// true にすると、案内（3面クリア・せってい・きせかえ）と、アイコンからひらいたときの特典がいっしょに出る。
// 確認用: ベータか手元（localhost）で URL に ?homemock=1 を付けると、false のままでも案内と特典を試せる（アイコンは実際には置かれない）。
export const HOME_SHORTCUT = false;

// シェアのカード（Flex Message）の画像を置いている公開URL。計測もこのURLの下からだけ送る。画像は https で外から見える場所に置く必要がある。
// 新しいドメイン（docs/domain-move.md）で開いたときは、そちらを使う。
export const PUBLIC_BASE = HOST === 'penguin.katodev.net' || BETA_HOST ? `https://${HOST}/` : 'https://yshrkt4416-hub.github.io/penguin-slide/';
