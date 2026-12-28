// プライバシーポリシーの本文（ABOUT 画面と privacy.html の両方で使う）。
// 広告・購入の段落は config.js の ADS / IAP に合わせて自動で切り替わる。設定を変えたらこのファイルの文も見直すこと。
import { ADS, IAP, RANK_URL, METRICS_URL, OPERATOR } from './config.js';

const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// 運営者名（config.js OPERATOR.name）。空なら「運営者」。審査はポリシーの事業者名＝プロバイダー名の一致を見る
export const operatorMissing = () => !OPERATOR.name;

// 氏名（本名）と住所はアプリ内に書かない。代わりに出す文。書き方はどの画面でもこの1つにそろえる（特商法の表記を足すときも同じ文を使う）
export const ON_REQUEST = '請求があれば回答します';

// 運営者・お問い合わせ・氏名と住所の行（ABOUT 画面と privacy.html の両方で使う）。空の項目は出さない。https:// の問い合わせ先はリンクにする
export function fillOperator(dl) {
  dl.innerHTML = '';
  for (const [k, v] of [['運営者', OPERATOR.name], ['お問い合わせ', OPERATOR.contact], ['氏名・住所', OPERATOR.contact && ON_REQUEST]]) {
    if (!v) continue;
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k;
    if (/^https:\/\//.test(v)) { const a = document.createElement('a'); a.href = v; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'お問い合わせフォーム'; dd.append(a); }
    else dd.textContent = v;
    dl.append(dt, dd);
  }
  dl.hidden = !dl.children.length;
}

export function policyHTML() {
  const sends = !!((RANK_URL && RANK_URL !== 'mock') || METRICS_URL); // サーバーに送るものがあるときは「送られることはありません」を出さない
  const p = [
    `このポリシーは${OPERATOR.name ? esc(OPERATOR.name) + '（運営者）' : '運営者'}が定めます。`,
    'このアプリは、ゲームの進み具合（クリアした面・★・タイム・ヒントの使用回数・ヒント券・さかなコイン・着せかえ・おうちの見た目・つくったマップと出題用のニックネーム・コレクション・連続日数・最短を逃した回数・途中でやめた面・前の日に遊んだ面・設定・はじめて遊んだ日と最後に開いた日など）を、お使いの端末の中（ブラウザの保存領域）に保存します。' + (sends ? '' : 'これらの情報が運営者のサーバーに送られることはありません。'),
    'LINEのお名前・プロフィール画像・友だち一覧などは取得しません。「ともだちに挑戦状をおくる」「結果をシェア」「出題する」などを使ったときは、LINEの送信先選択画面（またはお使いの端末の共有画面）が開き、選んだ相手に、記録や、つくった問題（マップとニックネーム）のメッセージが送られます（送信はLINEや端末の機能で行われ、運営者は内容や送り先を受け取りません）。',
  ];
  if (!ADS && !IAP) p.push('現在、広告の表示やアプリ内での購入はありません。導入する場合は、このページを更新してからお知らせします。');
  if (ADS) p.push('このアプリには広告が表示されます。広告の配信のため、広告配信事業者が広告識別子などの情報を利用することがあります。動画広告は、あなたが「動画を見る」を押したときだけ再生されます。');
  else if (IAP) p.push('現在、広告の表示はありません。導入する場合は、このページを更新してからお知らせします。');
  // TODO（IAP をオンにするとき）: 下の文を「購入の確認のため、購入記録（商品・日時・LINEのユーザー識別子）を運営者のサーバーで扱います」をふくむ文に切り替える。
  if (IAP) p.push('このアプリには有料のアイテムがあります。購入の手続きは決済事業者を通じて行われ、運営者はカード番号などの決済情報を受け取りません。');
  else if (ADS) p.push('現在、アプリ内での購入はありません。導入する場合は、このページを更新してからお知らせします。');
  if (METRICS_URL) p.push('遊びやすさを良くするため、起動したこと（その日はじめての起動か、はじめて遊んだ日から何日目か、アプリのバージョン、起動してからの時間、起動のたびに作りなおす番号。この番号は端末には保存しません）、アプリのタイトル画面で押したボタン、チュートリアルをどこまで見たか・とばしたか、クリア画面の「もう一度」や「おかえり」のカードの表示と選んだこと、面の開始・クリア・途中でやめたときの手数と時間、最短の手順を見つけたかどうか、ヒント・ヒント券・コインのもらい方と使い方（きせかえの画面を開いたこと、交換した品）、クリアした面の数と持っているコイン・ヒント券の数、シェアボタンを押したかどうか、スマホの「ホーム画面に置く」案内の表示と操作・ホーム画面のアイコンから開いたことを、運営者の集計表（Google LLC の Google Apps Script 上）に送ります。LINEのお名前やユーザーIDは送らず、送った情報からあなたを特定することはしません。通信の仕組み上、IPアドレスなどがGoogleに届きますが、運営者は記録しません。');
  p.push('<b>外部送信について</b> このアプリを開くと、LINEミニアプリとして動かすために、LINEヤフー株式会社の LIFF SDK が読み込まれ、端末やLINEの利用環境の情報がLINEヤフーに送られます。送られた情報は LINEヤフーのプライバシーポリシーに従って扱われます。');
  p.push('LINEミニアプリとしての利用には、LINEヤフー株式会社のプライバシーポリシーも適用されます。<br><a href="https://www.lycorp.co.jp/ja/company/privacypolicy/" target="_blank" rel="noopener">LINEヤフー プライバシーポリシー</a>');
  return p.map(t => `<p>${t}</p>`).join('');
}
