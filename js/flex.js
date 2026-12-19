// シェア用のカード（Flex Message・バブル1枚）。LINEミニアプリの「カスタムアクションボタン」のガイドライン（標準タイプ）に沿う:
//   hero 画像 / タイトル(lg・太字・2行まで) / サブタイトル(sm・灰色・2行まで) / 詳細(ラベル＋説明) / ボタン(primary が1つ目) /
//   フッター(アプリのアイコン・名前・公式の go ボタン画像。リンクは https://miniapp.line.me/{LIFF_ID})
// https://developers.line.biz/ja/docs/line-mini-app/develop/share-messages/
import { LIFF_ID, PUBLIC_BASE } from './config.js';

const APP = 'PENGUIN SLIDE!';
const GO_BTN = 'https://vos.line-scdn.net/service-notifier/footer_go_btn.png';

// card: { alt, title, sub, rows: [[ラベル, 説明], ...], url, button, image: 'stage'|'daily'|'endless' }
export function flexMessage({ alt, title, sub, rows = [], url, button = 'いっしょにあそぶ', image = 'stage' }) {
  const top = `https://miniapp.line.me/${LIFF_ID}`;
  const body = [
    { type: 'text', text: title, size: 'lg', color: '#000000', weight: 'bold', wrap: true, maxLines: 2 },
  ];
  if (sub) body.push({ type: 'text', text: sub, size: 'sm', color: '#999999', wrap: true, maxLines: 2, margin: 'sm' });
  if (rows.length) body.push({
    type: 'box', layout: 'vertical', margin: 'lg', spacing: 'sm',
    contents: rows.slice(0, 10).map(([label, desc]) => ({
      type: 'box', layout: 'baseline', spacing: 'sm', contents: [
        { type: 'text', text: label, size: 'sm', color: '#999999', flex: 2 },
        { type: 'text', text: desc, size: 'sm', color: '#000000', flex: 5, wrap: true },
      ],
    })),
  });
  body.push({ type: 'box', layout: 'vertical', margin: 'xl', contents: [
    { type: 'button', style: 'primary', color: '#ff4f8b', height: 'md', action: { type: 'uri', label: button, uri: url || top } },
  ] });
  return {
    type: 'flex',
    altText: alt.slice(0, 400),
    contents: {
      type: 'bubble',
      hero: { type: 'image', url: `${PUBLIC_BASE}assets/share-${image}.png`, size: 'full', aspectRatio: '20:13', aspectMode: 'cover', action: { type: 'uri', uri: url || top } },
      body: { type: 'box', layout: 'vertical', contents: body },
      footer: { type: 'box', layout: 'vertical', contents: [
        { type: 'separator', color: '#f0f0f0' },
        { type: 'box', layout: 'horizontal', flex: 1, spacing: 'md', margin: 'md', contents: [
          { type: 'image', url: PUBLIC_BASE + 'assets/icon-192.png', flex: 1, gravity: 'center' },
          { type: 'text', text: APP, flex: 19, size: 'xs', color: '#999999', weight: 'bold', gravity: 'center', wrap: false },
          { type: 'image', url: GO_BTN, flex: 1, gravity: 'center', size: 'xxs', action: { type: 'uri', label: 'action', uri: top } },
        ] },
      ] },
    },
  };
}
