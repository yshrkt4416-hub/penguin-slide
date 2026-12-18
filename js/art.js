// 見た目（SVG）。Canvaの静止画に差し替えるときは、ART に画像パスを入れる。
//   例: ART.penguin = c => `assets/penguin-${c}.png`
// 色ごとに「体の色」と「マーク」をそろえて、ペンギンとおうちの対応がひと目でわかるようにしている。
//   r=ピンク♥  b=青◆  y=黄★  g=オレンジ●
export const COL = { r: '#ff4f8b', b: '#2f8cff', y: '#ffc61a', g: '#ff7a2e' };
export const DK = { r: '#c2195a', b: '#155fc2', y: '#d39a00', g: '#d0520f' };
export const LT = { r: '#ffd3e3', b: '#cfe4ff', y: '#fff0b8', g: '#ffdcc6' };
export const NAME = { r: 'ピンク', b: 'あお', y: 'きいろ', g: 'オレンジ' };
export const ART = { penguin: null, home: null, finger: null };

// 20x20 の枠に収まるマーク
const MARK = {
  r: 'M10 17.5 L3 10.5 C0.5 8 1.5 3.5 5.5 3.2 C7.5 3 9 4.3 10 6 C11 4.3 12.5 3 14.5 3.2 C18.5 3.5 19.5 8 17 10.5Z',
  b: 'M10 1.5 L18.5 10 L10 18.5 L1.5 10Z',
  y: 'M10 1 L12.6 7.2 L19.3 7.6 L14.1 11.9 L15.8 18.5 L10 14.8 L4.2 18.5 L5.9 11.9 L0.7 7.6 L7.4 7.2Z',
  g: 'M10 2 A8 8 0 1 1 9.99 2Z',
};
// x,y を中心に大きさ size でマークを描く
export const mark = (c, x, y, size, fill) =>
  `<path d="${MARK[c]}" fill="${fill}" transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 20})"/>`;
export const markSvg = (c, fill = COL[c]) => `<svg viewBox="0 0 20 20" class="mk">${mark(c, 10, 10, 20, fill)}</svg>`;

export function penguin(c) {
  if (ART.penguin) return `<img src="${ART.penguin(c)}" alt="" draggable="false">`;
  return `<svg viewBox="0 0 100 100">
  <ellipse cx="50" cy="93" rx="26" ry="6" fill="rgba(10,60,120,.22)"/>
  <ellipse cx="36" cy="90" rx="9" ry="5" fill="#ffa21c"/><ellipse cx="64" cy="90" rx="9" ry="5" fill="#ffa21c"/>
  <path d="M50 10 C77 10 83 40 81 62 C79 84 66 92 50 92 C34 92 21 84 19 62 C17 40 23 10 50 10Z" fill="${COL[c]}"/>
  <path d="M50 10 C77 10 83 40 81 62 C79 84 66 92 50 92 C64 86 70 70 70 56 C70 34 64 18 50 10Z" fill="${DK[c]}"/>
  <path d="M17 56 Q6 66 12 79 Q22 70 24 62Z" fill="${COL[c]}"/><path d="M83 56 Q94 66 88 79 Q78 70 76 62Z" fill="${DK[c]}"/>
  <path d="M50 30 C67 30 71 50 69 66 C67 82 59 88 50 88 C41 88 33 82 31 66 C29 50 33 30 50 30Z" fill="#fff"/>
  <circle cx="40" cy="34" r="8.5" fill="#fff"/><circle cx="60" cy="34" r="8.5" fill="#fff"/>
  <circle cx="41.5" cy="35" r="4.8" fill="#0b1638"/><circle cx="61.5" cy="35" r="4.8" fill="#0b1638"/>
  <circle cx="43" cy="33.4" r="1.7" fill="#fff"/><circle cx="63" cy="33.4" r="1.7" fill="#fff"/>
  <path d="M43 44 Q50 40 57 44 Q50 52 43 44Z" fill="#ffa21c"/>
  <ellipse cx="31" cy="46" rx="4.5" ry="2.6" fill="#ff8fb3" opacity=".8"/><ellipse cx="69" cy="46" rx="4.5" ry="2.6" fill="#ff8fb3" opacity=".8"/>
  ${mark(c, 50, 68, 22, COL[c])}
  ${wear(WEAR.now)}
  <g class="heart"><circle cx="80" cy="18" r="13" fill="#fff"/><path d="M73 18 l5 5 l9 -10" fill="none" stroke="#14b85a" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>
 </svg>`;
}

// おうち = 床に描いた色つきマット＋小さなイグルー。上をほかの色のペンギンはすべって通れる。
export function home(c) {
  if (ART.home) return `<img class="home" src="${ART.home(c)}" alt="" draggable="false">`;
  return `<svg class="home" viewBox="0 0 100 100">
  <rect class="pad" x="5" y="5" width="90" height="90" rx="18" fill="${LT[c]}" stroke="${COL[c]}" stroke-width="5" stroke-dasharray="11 7"/>
  <path d="M22 60 C22 30 36 18 50 18 C64 18 78 30 78 60Z" fill="#fff" stroke="${COL[c]}" stroke-width="5"/>
  <path d="M28 44 H72 M24 53 H76" stroke="${COL[c]}" stroke-width="2.5" opacity=".4"/>
  <path d="M39 60 C39 46 44 41 50 41 C56 41 61 46 61 60Z" fill="${COL[c]}"/>
  ${mark(c, 50, 79, 22, COL[c])}
 </svg>`;
}

export const arrow = deg => `<svg viewBox="0 0 24 24" style="transform:rotate(${deg}deg)"><path d="M12 3 L21 14 H15 V21 H9 V14 H3Z" fill="#0b2d5c"/></svg>`;

// 指ガイド（デザイン係 v1。指先が左上 (30,8) 付近。Canva画像に替えるなら ART.finger にパス）
export function finger() {
  if (ART.finger) return `<img src="${ART.finger}" alt="" draggable="false">`;
  return `<svg viewBox="0 0 100 100">
  <path d="M30 8 C37 8 40 13 40 19 V46 C43 42 52 42 55 47 C59 43 67 44 69 50 C73 47 82 49 82 57 V72 C82 86 72 96 57 96 H48 C38 96 32 91 27 83 L14 62 C11 57 13 51 18 50 C22 49 25 51 27 55 L20 46 V19 C20 13 23 8 30 8Z" fill="#ffcfa8"/>
  <path d="M82 57 V72 C82 86 72 96 57 96 H48 C60 92 70 84 70 70 V58 C73 54 79 53 82 57Z" fill="#f2a77a"/>
  <path d="M40 46 V58 M55 47 V60 M69 50 V61" stroke="#f2a77a" stroke-width="4" stroke-linecap="round"/>
  <path d="M33 26 C33 22 37 22 37 26" fill="#fff" opacity=".6"/>
 </svg>`;
}

// --- P7 着せかえ（マフラー）。色ルールとかぶらないミント色にしている ---
//   penguin(c) の中、`<g class="heart">` の直前に ${wear(WEAR.now)} を入れる。
export const WEAR = { now: null };            // 'muffler' | null（セーブから読む）
const WEAR_SVG = {
  muffler: `<g class="wear">
    <path d="M64 52 L75 50 L78 74 L67 76Z" fill="#16a58d"/>
    <path d="M67 76 L65 81 M71.5 75.3 L70.5 81 M76 74.6 L76.5 80" stroke="#16a58d" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M66 60 L76 58.5 M67 67 L77 65.5" stroke="#fff" stroke-width="2.5" opacity=".7"/>
    <path d="M20 45 Q50 53 80 45 L81 53 Q50 60 19 53Z" fill="#2ed3b7"/>
    <path d="M50 52 Q66 51 80 45 L81 53 Q66 58 50 56.5Z" fill="#16a58d"/>
    <path d="M30 48 L29.5 55.5 M40 50 L39.5 57.5 M60 50 L60.5 57.5 M70 48 L70.5 55.5" stroke="#fff" stroke-width="3" opacity=".7"/>
  </g>`,
};
export const wear = id => (id && WEAR_SVG[id]) || '';
// 選択画面・タイトルの着せかえ見本アイコン: wearIcon('muffler')
export const wearIcon = id => `<svg viewBox="14 38 72 46" class="wi">${wear(id)}</svg>`;

// ==== デザイン係 v4: js/art.js に追記 ====
// 割れる氷のマス。hp: 3=ふつう 2=ひび 1=割れそう 0=穴。線は使わず、ひびは細い塗りの形で描く。
const CRACK = {
  a: 'M18 30 L40 45 L35 54 L58 64 L82 80 L80 83 L56 68 L31 56 L36 47 L16 33Z',
  b: 'M50 50 L66 34 L70 18 L73 19 L69 36 L53 53Z',
  c: 'M48 52 L34 70 L22 74 L21 71 L32 67 L45 50Z',
  d: 'M52 50 L76 52 L86 44 L88 47 L77 56 L52 54Z',
};
export function crack(hp) {
  const base = hp === 1 ? ['#a6d6f0', '#86c2e6'] : ['#bfe6fb', '#9ad0ee'];
  if (hp <= 0) return `<svg class="ice" viewBox="0 0 100 100">
  <rect x="4" y="4" width="92" height="92" rx="12" fill="#cdeefe"/>
  <path d="M50 14 C74 14 88 28 88 50 C88 72 72 88 50 88 C28 88 12 74 12 52 C12 28 28 14 50 14Z" fill="#2f9cf0"/>
  <path d="M50 22 C70 22 80 34 80 51 C80 68 68 80 50 80 C32 80 20 70 20 53 C20 34 32 22 50 22Z" fill="#0b5bb5"/>
  <path d="M34 46 C38 38 46 35 54 36 C46 39 40 43 37 49Z" fill="#fff" opacity=".7"/>
  <path d="M58 66 C64 64 68 60 70 55 C70 62 66 67 60 69Z" fill="#fff" opacity=".45"/>
  <path d="M10 18 L20 14 L22 22 L13 25Z" fill="#fff"/><path d="M80 82 L90 80 L88 90 L80 89Z" fill="#fff"/>
 </svg>`;
  return `<svg class="ice" viewBox="0 0 100 100">
  <rect x="4" y="4" width="92" height="92" rx="12" fill="${base[0]}"/>
  <path d="M96 40 V84 C96 91 91 96 84 96 H40 C70 90 90 70 96 40Z" fill="${base[1]}"/>
  <path d="M14 22 C14 17 17 14 22 14 H44 C30 18 20 26 15 40Z" fill="#fff" opacity=".85"/>
  <circle cx="78" cy="22" r="4" fill="#fff" opacity=".8"/><circle cx="86" cy="30" r="2.5" fill="#fff" opacity=".8"/>
  ${hp <= 2 ? `<path d="${CRACK.a}" fill="#4f9fd0"/>` : ''}
  ${hp <= 1 ? `<path d="${CRACK.b}" fill="#3d8cc0"/><path d="${CRACK.c}" fill="#3d8cc0"/><path d="${CRACK.d}" fill="#3d8cc0"/>
  <path d="M60 70 L70 74 L66 80 L57 76Z" fill="#94cbe8"/><path d="M26 36 L33 40 L29 45 L23 41Z" fill="#94cbe8"/>` : ''}
 </svg>`;
}
