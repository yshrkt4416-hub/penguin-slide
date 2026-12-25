// 見た目（SVG）。Canvaの静止画に差し替えるときは、ART に画像パスを入れる。
//   例: ART.penguin = c => `assets/penguin-${c}.png`
// 色ごとに「体の色」と「マーク」をそろえて、ペンギンとおうちの対応がひと目でわかるようにしている。
//   r=ピンク♥  b=青◆  y=黄★  g=オレンジ●
export const COL = { r: '#f03d80', b: '#1a66d6', y: '#ffd21f', g: '#ff8533' };
export const DK = { r: '#b3124f', b: '#0d469c', y: '#d9a400', g: '#d65d12' };
export const LT = { r: '#ffd0e1', b: '#cddfff', y: '#fff2b8', g: '#ffdcc2' };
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
// デザイン係 v39（P57）: <g class="mkg"> で包み、白いふち .mko（ふだんは見えない）を足す。中心より少し上を軸に大きくする
export const mark = (c, x, y, size, fill) => { const t = `translate(${x - size / 2} ${y - size / 2}) scale(${size / 20})`;
  return `<g class="mkg" style="transform-origin:${x}px ${y - size / 4}px"><path class="mko" d="${MARK[c]}" fill="#fff" stroke="#fff" stroke-width="3.4" stroke-linejoin="round" transform="${t}"/><path d="${MARK[c]}" fill="${fill}" transform="${t}"/></g>`; };
export const markSvg = (c, fill = COL[c]) => `<svg viewBox="0 0 20 20" class="mk">${mark(c, 10, 10, 20, fill)}</svg>`;

export function penguin(c) {
  if (ART.penguin) return `<img src="${ART.penguin(c)}" alt="" draggable="false">`;
  return `<svg viewBox="0 0 100 100">
  <ellipse cx="50" cy="93" rx="26" ry="6" fill="rgba(10,60,120,.22)"/>
  ${wearBackAny(WEAR.now)}
  <ellipse cx="36" cy="90" rx="9" ry="5" fill="#ffa21c"/><ellipse cx="64" cy="90" rx="9" ry="5" fill="#ffa21c"/>
  <path d="M50 10 C77 10 83 40 81 62 C79 84 66 92 50 92 C34 92 21 84 19 62 C17 40 23 10 50 10Z" fill="${COL[c]}"/>
  <path d="M50 10 C77 10 83 40 81 62 C79 84 66 92 50 92 C64 86 70 70 70 56 C70 34 64 18 50 10Z" fill="${DK[c]}"/>
  <path d="M17 56 Q6 66 12 79 Q22 70 24 62Z" fill="${COL[c]}"/><path d="M83 56 Q94 66 88 79 Q78 70 76 62Z" fill="${DK[c]}"/>
  <path d="M50 30 C67 30 71 50 69 66 C67 82 59 88 50 88 C41 88 33 82 31 66 C29 50 33 30 50 30Z" fill="#fff"/>
  ${FACES}
  <ellipse cx="31" cy="46" rx="4.5" ry="2.6" fill="#ff8fb3" opacity=".8"/><ellipse cx="69" cy="46" rx="4.5" ry="2.6" fill="#ff8fb3" opacity=".8"/>
  ${mark(c, 50, 68, 22, COL[c])}
  ${wearAny(WEAR.now)}
  <g class="heart"><circle cx="80" cy="18" r="13" fill="#fff"/><path d="M73 18 l5 5 l9 -10" fill="none" stroke="#14b85a" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>
 </svg>`;
}

// おうち = 床に描いた色つきマット＋小さなイグルー。上をほかの色のペンギンはすべって通れる。
export function home(c) {
  if (HOME.now && HOME_SVG[HOME.now]) return homeSkin(c, HOME.now); // おうちの見た目（v12）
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
export const wearIcon = id => `<svg viewBox="${WEAR_VB[String(id).split('@')[0]] || '0 0 100 100'}" class="wi">${wearBackAny(id)}${wearAny(id)}</svg>`; // WEAR_VB はデザイン v9（下）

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
// ==== デザイン係 v6: js/art.js に追記 ====
// 色は色ルール（ピンク・青・黄・オレンジ）と重ならないものだけ: 魚=ミント/シルバー、ぼうし=むらさき、リボン=ラベンダー、めがね=こん色。

// --- 魚マス（盤面）: 氷の上の魚。通ると取れる ---
export const fish = () => `<svg class="fishi" viewBox="0 0 100 100">
  <ellipse cx="50" cy="72" rx="22" ry="5" fill="rgba(10,60,120,.15)"/>
  <path d="M18 50 C26 32 50 28 64 39 L84 27 C81 40 81 58 84 71 L64 59 C50 72 26 68 18 50Z" fill="#3fcfbd" opacity="0"/>
  <path d="M22 50 C30 34 50 30 64 40 L80 30 C78 40 78 56 80 66 L64 56 C50 68 30 64 22 50Z" fill="#3fcfbd"/>
  <path d="M22 50 C30 62 50 68 64 56 L80 66 C78 58 78 52 79 48 L64 50 C52 58 36 58 22 50Z" fill="#14907f"/>
  <path d="M40 38 C46 30 54 30 58 36 C52 35 46 36 40 38Z" fill="#14907f"/>
  <circle cx="34" cy="47" r="4.5" fill="#fff"/><circle cx="33" cy="47" r="2.6" fill="#0b1638"/>
  <path d="M44 42 C48 46 48 54 44 58" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>
 </svg>`;

// --- さかなコイン（UI用。盤面には置かない） ---
export const coin = () => `<svg class="coin" viewBox="0 0 40 40">
  <circle cx="20" cy="21" r="17" fill="#e0a400"/><circle cx="20" cy="19" r="17" fill="#ffd54a"/>
  <circle cx="20" cy="19" r="12.5" fill="#ffe58a"/>
  <path d="M11 19 C14 14 21 13 25 17 L30 14 C29 17 29 21 30 24 L25 21 C21 25 14 24 11 19Z" fill="#e0a400"/>
  <circle cx="15" cy="18" r="1.4" fill="#ffe58a"/>
 </svg>`;

// --- 着せかえ（v1 の WEAR_SVG に足す。penguin() の viewBox 0..100 にそのまま重なる） ---
Object.assign(WEAR_SVG, {
  hat: `<g class="wear">
    <path d="M25 23 C25 8 37 -2 50 -2 C63 -2 75 8 75 23 Q50 14 25 23Z" fill="#8a63e8"/>
    <path d="M50 -2 C63 -2 75 8 75 23 Q64 19 54 18 C62 12 60 2 50 -2Z" fill="#6a45c8"/>
    <path d="M22 22 Q50 13 78 22 L79 28 Q50 20 21 28Z" fill="#6a45c8"/>
    <path d="M30 20 L31 26 M40 17.5 L40.5 23.5 M50 16.5 V22.5 M60 17.5 L59.5 23.5 M70 20 L69 26" stroke="#8a63e8" stroke-width="2.5"/>
    <circle cx="50" cy="-4" r="7" fill="#fff"/><circle cx="52.5" cy="-2" r="4" fill="#e3dcff"/>
  </g>`,
  glasses: `<g class="wear">
    <path fill-rule="evenodd" fill="#1d2b4f" d="M28.5 34 a11.5 11.5 0 1 0 23 0 a11.5 11.5 0 1 0 -23 0Z M31.5 34 a8.5 8.5 0 1 0 17 0 a8.5 8.5 0 1 0 -17 0Z
      M48.5 34 a11.5 11.5 0 1 0 23 0 a11.5 11.5 0 1 0 -23 0Z M51.5 34 a8.5 8.5 0 1 0 17 0 a8.5 8.5 0 1 0 -17 0Z"/>
    <path d="M33 30 C35 27 38 26 41 26 C38 28 36 30 35 33Z M53 30 C55 27 58 26 61 26 C58 28 56 30 55 33Z" fill="#fff" opacity=".8"/>
  </g>`,
  ribbon: `<g class="wear">
    <path d="M66 14 L52 4 C49 2 46 5 47 8 L52 22Z" fill="#b06cf0"/>
    <path d="M66 14 L82 6 C85 5 88 8 86 11 L78 26Z" fill="#b06cf0"/>
    <path d="M66 14 L52 22 L50 16Z M66 14 L78 26 L82 20Z" fill="#8a45d0"/>
    <circle cx="66" cy="14" r="5.5" fill="#8a45d0"/><circle cx="64.5" cy="12.5" r="2" fill="#d9b6ff"/>
  </g>`,
});
// 複数同時につけるなら: WEAR.now を配列にして  wear = ids => [].concat(ids || []).map(id => WEAR_SVG[id] || '').join('')
// 重なりの順は muffler → glasses → hat → ribbon（帽子とリボンはどちらか1つ推奨）。

// 絵があるかどうか（ショップは絵のある着せかえだけ並べる）
export const hasWear = id => !!WEAR_SVG[String(id).split('@')[0]];
// ==== デザイン係 v8: js/art.js に追記（v6 の後ろ） ====
// 着せかえ4点。色ルール（ピンク・青・黄・オレンジ）を避け、サンタぼうしは濃いえんじ、おうかんは金＋ミントの宝石。
Object.assign(WEAR_SVG, {
  santa: `<g class="wear">
    <path d="M25 23 C26 6 40 -4 56 -3 C70 -2 82 8 88 22 C82 18 74 16 68 18 C72 20 75 22 76 24 Q50 15 25 23Z" fill="#c8203a"/>
    <path d="M56 -3 C70 -2 82 8 88 22 C82 18 74 16 68 18 C66 10 62 2 56 -3Z" fill="#9b1530"/>
    <path d="M21 21 Q50 11 79 21 L80 29 Q50 19 20 29Z" fill="#fff"/>
    <path d="M50 16 Q66 16 79 21 L80 29 Q66 23 50 22Z" fill="#dce9f5"/>
    <circle cx="89" cy="24" r="7.5" fill="#fff"/><circle cx="91" cy="26" r="4" fill="#dce9f5"/>
  </g>`,
  crown: `<g class="wear">
    <path d="M30 21 L28 3 L40 12 L50 -1 L60 12 L72 3 L70 21 Q50 16 30 21Z" fill="#ffd54a"/>
    <path d="M50 -1 L60 12 L72 3 L70 21 Q60 18 52 18Z" fill="#f0b81e"/>
    <path d="M30 16 Q50 11 70 16 L70 22 Q50 17 30 22Z" fill="#e0a400"/>
    <circle cx="50" cy="15" r="3.4" fill="#2ed3b7"/><circle cx="38" cy="17" r="2.2" fill="#b06cf0"/><circle cx="62" cy="17" r="2.2" fill="#b06cf0"/>
    <circle cx="28" cy="3" r="2.5" fill="#ffd54a"/><circle cx="50" cy="-1" r="2.8" fill="#ffd54a"/><circle cx="72" cy="3" r="2.5" fill="#f0b81e"/>
  </g>`,
  phones: `<g class="wear">
    <path d="M18 38 C17 6 83 6 82 38 L76 38 C77 14 23 14 24 38Z" fill="#1d2b4f"/>
    <rect x="11" y="31" width="15" height="22" rx="7" fill="#8a63e8"/><rect x="74" y="31" width="15" height="22" rx="7" fill="#6a45c8"/>
    <rect x="15" y="35" width="7" height="14" rx="3.5" fill="#1d2b4f"/><rect x="78" y="35" width="7" height="14" rx="3.5" fill="#1d2b4f"/>
  </g>`,
  cape: `<g class="wear">
    <path d="M22 44 L38 50 L31 58Z" fill="#5b3cc4"/><path d="M78 44 L62 50 L69 58Z" fill="#4a2fa8"/>
    <circle cx="44" cy="51" r="3" fill="#ffd54a"/><circle cx="56" cy="51" r="3" fill="#ffd54a"/>
    <path d="M44 51 H56" stroke="#ffd54a" stroke-width="2"/>
  </g>`,
});
// マントは体の「うしろ」にも絵がある。penguin() の影の ellipse の直後に ${wearBack(WEAR.now)} を1行足す。
const WEAR_BACK = {
  cape: `<g class="wear">
    <path d="M20 42 C8 58 6 82 12 96 L88 96 C94 82 92 58 80 42 Q50 52 20 42Z" fill="#5b3cc4"/>
    <path d="M50 49 Q66 49 80 42 C92 58 94 82 88 96 L70 96 C78 80 78 60 50 49Z" fill="#4a2fa8"/>
    <path d="M12 96 L20 86 L28 96Z M72 96 L80 86 L88 96Z" fill="#ffd54a"/>
  </g>`,
};
export const wearBack = id => (id && WEAR_BACK[id]) || '';

// --- ヒント券（ショップの交換行・持っている数の表示に） ---
export const ticket = () => `<svg class="tk" viewBox="0 0 48 32">
  <path d="M4 4 H44 V12 A4 4 0 0 0 44 20 V28 H4 V20 A4 4 0 0 0 4 12Z" fill="#e3dcff"/>
  <path d="M30 4 H44 V12 A4 4 0 0 0 44 20 V28 H30Z" fill="#cfc3ff"/>
  <path d="M17 8 C12 8 9 12 10 16 C10.5 18 12 19.5 13 21 V23 H21 V21 C22 19.5 23.5 18 24 16 C25 12 22 8 17 8Z" fill="#ffb000"/>
  <rect x="13" y="24" width="8" height="3" rx="1.5" fill="#8a63e8"/>
  <path d="M15 12 C15.5 10.5 17 10 18 10" stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"/>
 </svg>`;

// ==== デザイン係 v9: js/art.js に追記（v8 の後ろ） ====

// --- 雪の結晶マス（乗ると止まる）。ラベンダーの台＋白い結晶。色ルール4色は使わない ---
export const snow = () => `<svg class="flk" viewBox="0 0 100 100">
  <rect x="6" y="6" width="88" height="88" rx="16" fill="#b9a8ff"/>
  <path d="M94 40 V78 C94 87 87 94 78 94 H40 C70 88 88 70 94 40Z" fill="#9c88f2"/>
  <g fill="#fff">
    <rect x="47" y="18" width="6" height="64" rx="3"/>
    <rect x="47" y="18" width="6" height="64" rx="3" transform="rotate(60 50 50)"/>
    <rect x="47" y="18" width="6" height="64" rx="3" transform="rotate(-60 50 50)"/>
    <g id="br"><path d="M50 27 L42 20 L45 17 L50 22 L55 17 L58 20Z"/><path d="M50 73 L42 80 L45 83 L50 78 L55 83 L58 80Z"/></g>
    <path d="M50 27 L42 20 L45 17 L50 22 L55 17 L58 20Z M50 73 L42 80 L45 83 L50 78 L55 83 L58 80Z" transform="rotate(60 50 50)"/>
    <path d="M50 27 L42 20 L45 17 L50 22 L55 17 L58 20Z M50 73 L42 80 L45 83 L50 78 L55 83 L58 80Z" transform="rotate(-60 50 50)"/>
    <circle cx="50" cy="50" r="8"/>
  </g>
  <circle cx="50" cy="50" r="3.5" fill="#9c88f2"/>
 </svg>`;

export const flake = snow; // 別名

// --- 限定着せかえ: トナカイのつの（茶色＋ひいらぎの葉） ---
Object.assign(WEAR_SVG, {
  antlers: `<g class="wear">
    <path d="M33 18 C30 10 26 4 20 0 L23 -3 C27 0 30 3 32 7 C32 2 30 -3 27 -7 L31 -9 C35 -3 36 4 35 10 C37 7 40 4 43 3 L44 7 C40 9 38 13 38 18Z" fill="#9a6a3c"/>
    <path d="M67 18 C70 10 74 4 80 0 L77 -3 C73 0 70 3 68 7 C68 2 70 -3 73 -7 L69 -9 C65 -3 64 4 65 10 C63 7 60 4 57 3 L56 7 C60 9 62 13 62 18Z" fill="#7a4f28"/>
    <path d="M36 16 C40 12 46 12 48 16 C44 18 40 18 36 16Z" fill="#2fa36b"/><path d="M48 16 C50 11 56 10 59 13 C56 16 52 17 48 16Z" fill="#1f7f52"/>
    <circle cx="48" cy="17" r="2.8" fill="#c8203a"/><circle cx="51.5" cy="18.5" r="2.4" fill="#c8203a"/>
  </g>`,
});

// --- じっせきバッジ（メダル）。中身は絵文字1文字、色は段階（bronze/silver/gold）。未達成は CSS でシルエット ---
//   A.badge('🏠', 'gold')
export const badge = (icon, tier = 'bronze') => `<span class="bdg ${tier}"><i class="rb"></i><i class="md"><span class="be">${icon}</span></i></span>`;

// --- 着せかえアイコン用の viewBox（v1 の wearIcon をこれに置きかえる） ---
export const WEAR_VB = {
  muffler: '14 38 72 46', hat: '18 -14 64 44', glasses: '24 18 52 32', ribbon: '42 -2 50 32',
  santa: '16 -12 84 46', crown: '22 -12 56 38', phones: '6 2 88 56', cape: '4 38 92 60', antlers: '14 -12 72 38',
};
// export const wearIcon = id => `<svg viewBox="${WEAR_VB[id] || '0 0 100 100'}" class="wi">${wearBack(id)}${wear(id)}</svg>`;
// ==== デザイン係 v12: おうちの見た目（かまくら・ログハウス・おしろ）。js/art.js に追記 ====
// 色ルールを守るため、どの見た目でも「色つきマット(.pad)」「下のマーク」「屋根や旗＝その色」は共通。建物の本体だけが変わる。
//   使い方: home(c) の中を  if (HOME.now && HOME_SVG[HOME.now]) return homeSkin(c, HOME.now);  で分岐。
export const HOME = { now: null };            // null | 'kamakura' | 'log' | 'castle'
const HOME_SVG = {
  // かまくら: 雪のドーム＋黒い入口、入口の上にその色の小さなのれん
  kamakura: c => `
  <path d="M16 64 C16 30 31 16 50 16 C69 16 84 30 84 64Z" fill="#fff"/>
  <path d="M50 16 C69 16 84 30 84 64 H64 C72 48 68 26 50 16Z" fill="${COL[c]}" opacity=".38"/>
  <path d="M16 64 C16 58 17 53 18 49 H82 C83 53 84 58 84 64Z" fill="${COL[c]}"/>
  <path d="M60 49 H82 C83 53 84 58 84 64 H62Z" fill="${DK[c]}"/>
  <path d="M38 64 C38 49 43 42 50 42 C57 42 62 49 62 64Z" fill="#1d2b4f"/>
  <path d="M34 40 H66 V52 Q62 48 58 52 Q54 48 50 52 Q46 48 42 52 Q38 48 34 52Z" fill="${COL[c]}"/>
  <path d="M34 40 H66 V43 H34Z" fill="${DK[c]}"/>
  <path d="M23 34 C27 28 31 25 36 23" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9"/>`, // v15: 影・足もとの帯・のれんがその色
  // ログハウス: 茶色の丸太の壁＋屋根がその色＋窓
  log: c => `
  <path d="M24 40 H76 V64 H24Z" fill="#b5804a"/>
  <path d="M24 46 H76 M24 52 H76 M24 58 H76" stroke="#8f5f30" stroke-width="2.5"/>
  <path d="M60 40 H76 V64 H60Z" fill="#9a6a3c" opacity=".55"/>
  <path d="M16 42 L50 18 L84 42 L78 45 L50 26 L22 45Z" fill="${COL[c]}"/>
  <path d="M50 18 L84 42 L78 45 L50 26Z" fill="${DK[c]}"/>
  <path d="M43 64 V52 H57 V64Z" fill="#5a3a1c"/>
  <rect x="29" y="48" width="9" height="8" rx="1.5" fill="#fff5c9"/>`,
  // おしろ: 白い壁と塔、とんがり屋根と旗がその色
  castle: c => `
  <path d="M20 40 H80 V64 H20Z" fill="#e6edf7"/>
  <path d="M62 40 H80 V64 H62Z" fill="#cdd9ea"/>
  <path d="M20 40 V34 H26 V40 H32 V34 H38 V40Z M62 40 V34 H68 V40 H74 V34 H80 V40Z" fill="#e6edf7"/>
  <path d="M37 64 V28 H63 V64Z" fill="#fff"/><path d="M54 28 H63 V64 H54Z" fill="#e6edf7"/>
  <path d="M33 30 L50 8 L67 30Z" fill="${COL[c]}"/><path d="M50 8 L67 30 H54Z" fill="${DK[c]}"/>
  <path d="M50 8 V-1 L61 2.5 L50 6Z" fill="${COL[c]}"/>
  <path d="M43 64 C43 54 46 50 50 50 C54 50 57 54 57 64Z" fill="${COL[c]}"/>
  <rect x="47" y="35" width="6" height="8" rx="3" fill="#1d2b4f"/>
  <rect x="25" y="46" width="5" height="7" rx="2.5" fill="#1d2b4f"/><rect x="70" y="46" width="5" height="7" rx="2.5" fill="#1d2b4f"/>`,
};
export function homeSkin(c, skin) {
  return `<svg class="home" viewBox="0 0 100 100">
  <rect class="pad" x="5" y="5" width="90" height="90" rx="18" fill="${LT[c]}" stroke="${COL[c]}" stroke-width="5" stroke-dasharray="11 7"/>
  ${HOME_SVG[skin](c)}
  ${mark(c, 50, 79, 22, COL[c])}
 </svg>`;
}
// ショップの見本: 4色を2×2に並べた1枚  homeSample('castle')
export const homeSample = skin => `<svg viewBox="0 0 200 200" class="hs">${['r', 'b', 'y', 'g'].map((c, i) =>
  `<g transform="translate(${(i % 2) * 100} ${Math.floor(i / 2) * 100})">${homeSkin(c, skin).replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')}</g>`).join('')}</svg>`;
// ==== デザイン係 v13: 週替わりの着せかえ（P25）。js/art.js に追記（v12 の後ろ） ====
// 既存8品を「色違い」にする。id は '<もとの品>@<色>'（例 'muffler@enji'）。色はペンギンの4色（ピンク・青・黄・オレンジ）とかぶらないものだけ。
export const PAL = {
  mint: ['#2ed3b7', '#16a58d', 'ミント'],   purple: ['#8a63e8', '#6a45c8', 'むらさき'], lav: ['#b06cf0', '#8a45d0', 'ラベンダー'],
  enji: ['#c8203a', '#9b1530', 'えんじ'],   navy: ['#2b3a7a', '#1d2b4f', 'こん'],       brown: ['#9a6a3c', '#7a4f28', 'ちゃいろ'],
  silver: ['#c9d3e0', '#9aa8bb', 'ぎん'],   lime: ['#8fd14f', '#5fa82a', 'わかくさ'],   green: ['#178a5e', '#0e5e3f', 'ふかみどり'],
  ice: ['#eaf6ff', '#bcd6ec', 'こおり'],    wine: ['#7a2350', '#561639', 'ワイン'],     black: ['#3a3f4b', '#22262e', 'くろ'],
};
// 各品の「色を差し替える2色」（明・影）。めがねはフレーム1色、おうかんは金の3色を明・影・影に。
const BASE = {
  muffler: ['#2ed3b7', '#16a58d'], hat: ['#8a63e8', '#6a45c8'], glasses: ['#1d2b4f'], ribbon: ['#b06cf0', '#8a45d0'],
  santa: ['#c8203a', '#9b1530'], cape: ['#5b3cc4', '#4a2fa8'], crown: ['#ffd54a', '#f0b81e', '#e0a400'], phones: ['#8a63e8', '#6a45c8'],
};
const tint = (svg, base, pal) => base.reduce((s, col, i) => s.split(col).join(pal[Math.min(i, 1)]), svg);
// penguin() の中の wear()/wearBack() をこの2つに置きかえる（色なしの id はそのまま）
export const wearAny = id => { if (!id) return ''; const [b, p] = id.split('@'); const s = wear(b); return p && PAL[p] && BASE[b] ? tint(s, BASE[b], PAL[p]) : s; };
export const wearBackAny = id => { if (!id) return ''; const [b, p] = id.split('@'); const s = wearBack(b); return p && PAL[p] && BASE[b] ? tint(s, BASE[b], PAL[p]) : s; };
export const wearName = (id, names) => { const [b, p] = id.split('@'); return (p && PAL[p] ? PAL[p][2] + 'の' : '') + (names[b] || b); };

// 16週ぶん×2品。週の番号 = (2026-12-21(月) からの週数) % 16。月曜 0:00 JST に切り替え。
// 9〜16週は 1〜8週・ふだんの色（初期色）と同じ組み合わせを使わない。色ルール4色（ピンク/青/黄/オレンジ）は使わない。
export const WEEKLY = [
  ['muffler@enji', 'hat@lime'],     // 1: えんじのマフラー / わかくさのニットぼう
  ['glasses@brown', 'ribbon@mint'], // 2: ちゃいろのめがね / ミントのリボン
  ['crown@silver', 'phones@mint'],  // 3: ぎんのおうかん / ミントのヘッドホン（12/28 の週。お正月の週にサンタぼうしが並ばないよう 4 と入れかえた）
  ['santa@green', 'cape@enji'],     // 4: ふかみどりのサンタぼうし / えんじのマント
  ['muffler@purple', 'hat@navy'],   // 5
  ['glasses@wine', 'ribbon@enji'],  // 6
  ['santa@navy', 'cape@green'],     // 7
  ['crown@ice', 'phones@silver'],   // 8
  ['muffler@navy', 'hat@wine'],     // 9: こんのマフラー / ワインのニットぼう
  ['glasses@enji', 'ribbon@navy'],  // 10: えんじのめがね / こんのリボン
  ['santa@wine', 'cape@navy'],      // 11: ワインのサンタぼうし / こんのマント
  ['crown@purple', 'phones@black'], // 12: むらさきのおうかん / くろのヘッドホン
  ['muffler@brown', 'hat@mint'],    // 13: ちゃいろのマフラー / ミントのニットぼう
  ['glasses@green', 'ribbon@wine'], // 14: ふかみどりのめがね / ワインのリボン
  ['santa@lav', 'cape@black'],      // 15: ラベンダーのサンタぼうし / くろのマント
  ['crown@navy', 'phones@enji'],    // 16: こんのおうかん / えんじのヘッドホン
];
// ==== デザイン係 v20 P35 お正月: js/art.js の末尾に追記 ====
// --- 限定着せかえ「おもちぼうし」: 白い2段のおもち＋みどりの葉＋紅白の台紙。色ルール4色は使わない ---
Object.assign(WEAR_SVG, {
  mochi: `<g class="wear" transform="translate(0 -2)">
    <path d="M29 14 L50 6 L71 14 L50 22Z" fill="#fff"/>
    <path d="M29 14 L50 22 L50 24 L29 16Z" fill="#c8203a"/><path d="M71 14 L50 22 L50 24 L71 16Z" fill="#a3172d"/>
    <ellipse cx="50" cy="9" rx="17" ry="8" fill="#fffaf0"/>
    <path d="M67 9 C67 14 59 17 50 17 C60 14 64 11 64 5 C66 6 67 7 67 9Z" fill="#e9dcc4"/>
    <ellipse cx="50" cy="-1" rx="12" ry="6.5" fill="#fffaf0"/>
    <path d="M62 -1 C62 3 57 5.5 50 5.5 C57 3 59 0 59 -5 C61 -4 62 -3 62 -1Z" fill="#e9dcc4"/>
    <path d="M50 -7 C52 -13 58 -15 62 -13 C59 -9 55 -7 50 -7Z" fill="#3a9a4a"/>
    <path d="M50 -7 C47 -12 42 -13 39 -11 C42 -8 46 -7 50 -7Z" fill="#2c7a39"/>
    <ellipse cx="44" cy="-3" rx="4" ry="1.6" fill="#fff" opacity=".9"/>
  </g>`,
});
WEAR_VB.mochi = '26 -19 48 44';

// --- タイトルの入口ボタンの絵: 初日の出（海から出る太陽＋雲）。 A.hinode() ---
export const hinode = () => `<svg viewBox="0 0 40 40" aria-hidden="true">
  <circle cx="20" cy="26" r="13" fill="#ffd9a0"/>
  <path d="M7 26 A13 13 0 0 1 33 26Z" fill="#ffb36b"/>
  <rect x="2" y="26" width="36" height="12" rx="3" fill="#1f5fd0"/>
  <path d="M6 31 H14 M20 31 H34 M10 35 H26" stroke="#7fb4ff" stroke-width="2" stroke-linecap="round"/>
  <path d="M4 14 C4 11 8 10 10 12 C11 9 16 9 17 13 C19 13 20 15 19 16 H5 C4 16 4 15 4 14Z" fill="#fff"/>
 </svg>`;

// --- お年玉の帯の絵: ポチ袋（えんじ＋白い梅）。 A.pochi() ---
export const pochi = () => `<svg viewBox="0 0 40 48" aria-hidden="true">
  <rect x="6" y="4" width="28" height="40" rx="4" fill="#c8203a"/>
  <path d="M26 4 H30 C32 4 34 6 34 8 V40 C34 42 32 44 30 44 H22 C28 40 28 20 26 4Z" fill="#a3172d"/>
  <path d="M6 14 L20 22 L34 14" stroke="#a3172d" stroke-width="2.5" fill="none"/>
  <g fill="#fff"><circle cx="20" cy="30" r="3"/><circle cx="20" cy="24.5" r="3"/><circle cx="25.2" cy="28.3" r="3"/><circle cx="23.2" cy="34.4" r="3"/><circle cx="16.8" cy="34.4" r="3"/><circle cx="14.8" cy="28.3" r="3"/></g>
  <circle cx="20" cy="30" r="2" fill="#f6c0c8"/>
 </svg>`;
// ==== デザイン係 v26 P43 第9章「くるくるこおり」: js/art.js の末尾に追記 ====
// --- 矢印の氷マス。dir は '^' 'v' '<' '>'（マップ文字そのまま）または 'u' 'd' 'l' 'r'。
//     水色の氷の台＋白い太い矢印（線なし2トーン）。色ルール4色は使わない。
//     盤: <div class="cell turn" data-dir="^">${A.turn('^')}</div>   帯: <span class="cks">${A.turn('>')}</span>
const TURN_DEG = { '^': 0, u: 0, '>': 90, r: 90, v: 180, d: 180, '<': 270, l: 270 };
export const turn = dir => `<svg class="trn" viewBox="0 0 100 100">
  <rect x="6" y="6" width="88" height="88" rx="16" fill="#9fdcf7"/>
  <path d="M94 40 V78 C94 87 87 94 78 94 H40 C70 88 88 70 94 40Z" fill="#7cc9ee"/>
  <g transform="rotate(${TURN_DEG[dir] ?? 0} 50 50)">
    <path d="M50 22 L76 50 H60 V78 H40 V50 H24Z" fill="#4aa8d8" transform="translate(3 4)"/>
    <path d="M50 22 L76 50 H60 V78 H40 V50 H24Z" fill="#fff"/>
  </g>
 </svg>`;
// ==== デザイン係 v27: きょうのコースのアイコン（📅 の代わり）。js/art.js の末尾に追記 ====
// 📅 は端末によって「JUL 17」など決まった日付が描かれるため、当日の日付を入れたSVGにする。
//   A.calIcon(19)  → 上が紅、下が白、まん中に 19。色ルール4色は使わない。
export const calIcon = day => `<svg class="cal" viewBox="0 0 40 40" aria-hidden="true">
  <rect x="4" y="6" width="32" height="30" rx="6" fill="#fff"/>
  <path d="M4 12 C4 8.7 6.7 6 10 6 H30 C33.3 6 36 8.7 36 12 V15 H4Z" fill="#c8203a"/>
  <rect x="11" y="3" width="4" height="8" rx="2" fill="#0b2d5c"/><rect x="25" y="3" width="4" height="8" rx="2" fill="#0b2d5c"/>
  <text x="20" y="31" text-anchor="middle" font-family="Lilita One, sans-serif" font-size="15" fill="#0b2d5c">${Number(day)}</text>
 </svg>`;

// ==== デザイン係 v32 P49 ペンギンの表情: js/art.js の penguin(c) の「目〜くちばし」の4行をこれに置きかえる ====
// 4つの顔を全部入れておき、CSS（v32-face.css）で1つだけ見せる。差し替えは親の要素に data-face を付けるだけ（SVGを作り直さない）。
//   ふつう f-n / ぶつかった f-bump（ぎゅっと目をつぶる）/ おうちに帰った f-home（にっこり）/ 落ちた f-fall（あわてる）
// penguin(c) の中で:  ${FACES}  を、今の <circle cx="40" ...（白目）から <path d="M43 44 ...（くちばし）までの代わりに入れる。
export const FACES = `
  <g class="f-n">
    <circle cx="40" cy="34" r="8.5" fill="#fff"/><circle cx="60" cy="34" r="8.5" fill="#fff"/>
    <circle cx="41.5" cy="35" r="4.8" fill="#0b1638"/><circle cx="61.5" cy="35" r="4.8" fill="#0b1638"/>
    <circle cx="43" cy="33.4" r="1.7" fill="#fff"/><circle cx="63" cy="33.4" r="1.7" fill="#fff"/>
    <path d="M43 44 Q50 40 57 44 Q50 52 43 44Z" fill="#ffa21c"/>
  </g>
  <g class="f-bump">
    <path d="M32 29 L46 34.5 L32 40 L34.5 34.5Z" fill="#0b1638"/><path d="M68 29 L54 34.5 L68 40 L65.5 34.5Z" fill="#0b1638"/>
    <path d="M43 45 Q50 42 57 45 Q50 49 43 45Z" fill="#ffa21c"/>
    <path d="M24 22 L29 26 M22 30 L28 31 M76 22 L71 26 M78 30 L72 31" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>
  </g>
  <g class="f-home">
    <path d="M32 36 Q40 25 48 36 Q40 31 32 36Z" fill="#0b1638"/><path d="M52 36 Q60 25 68 36 Q60 31 52 36Z" fill="#0b1638"/>
    <path d="M42 43 Q50 40 58 43 Q56 53 50 53 Q44 53 42 43Z" fill="#ffa21c"/><path d="M45 46 Q50 51 55 46 Q50 48 45 46Z" fill="#c8203a"/>
  </g>
  <g class="f-fall">
    <circle cx="40" cy="33" r="10" fill="#fff"/><circle cx="60" cy="33" r="10" fill="#fff"/>
    <circle cx="40" cy="33" r="2.6" fill="#0b1638"/><circle cx="60" cy="33" r="2.6" fill="#0b1638"/>
    <ellipse cx="50" cy="47" rx="5" ry="5.5" fill="#ffa21c"/><ellipse cx="50" cy="48" rx="2.6" ry="3" fill="#7a3d00"/>
    <path d="M77 14 C80 20 83 23 83 26 A6 6 0 0 1 71 26 C71 23 74 20 77 14Z" fill="#9fdcf7"/><ellipse cx="75" cy="25" rx="1.5" ry="2.4" fill="#fff"/>
  </g>`;

// ==== デザイン係 v35 P50 第10章「ワープのあな」: js/art.js の末尾に追記 ====
// ワープのあな（マップ文字 o p q。同じ文字2つで1組）。色ルール4色・UIの緑/赤・ミントは使わない。
// 色だけで見分けなくてよいように、ふちの角に白い粒を 1つ(o)・2つ(p)・3つ(q)。粒と色のふちは角にあるので、ペンギンが上に乗っても見える。
export const WARP_COL = {
  o: ['#8a4fe0', '#4b2396', 'むらさき'],
  p: ['#9ccf24', '#557f0a', 'きみどり'],
  q: ['#a0683a', '#5a3417', 'ちゃいろ'],
};
const WARP_DOT = { o: [[17, 17]], p: [[17, 17], [83, 83]], q: [[17, 17], [83, 17], [83, 83]] };
export const warp = k => { const [c, d] = WARP_COL[k] || WARP_COL.o; return `<svg class="wrp" viewBox="0 0 100 100">
  <rect x="6" y="6" width="88" height="88" rx="18" fill="${c}"/>
  <rect x="14" y="14" width="72" height="72" rx="13" fill="#eaf6ff" opacity=".35"/>
  <ellipse cx="50" cy="52" rx="31" ry="27" fill="${d}"/>
  <path d="M50 30 C70 30 78 46 70 58 C63 68 46 66 44 56 C42 48 52 44 57 50" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
  <path d="M28 46 C30 36 38 30 46 28" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
  ${WARP_DOT[k].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff"/>`).join('')}
 </svg>`; };

// 常設品「うちゅうヘルメット」（第10章, v39 で首わを上へ）: すきとおった丸い玉＋ぎんの首わ＋むらさきのアンテナ。
Object.assign(WEAR_SVG, {
  helmet: `<g class="wear">
    <circle cx="50" cy="32" r="27" fill="#dff3ff" opacity=".3"/>
    <circle cx="50" cy="32" r="27" fill="none" stroke="#c9d3e0" stroke-width="3.5"/>
    <path d="M30 22 C33 13 41 8 50 7" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".9"/>
    <path d="M24 47 Q50 56 76 47 L76 52 Q50 61 24 52Z" fill="#c9d3e0"/>
    <path d="M50 56.5 Q64 56 76 47 L76 52 Q64 60 50 60.5Z" fill="#9aa8bb"/>
    <path d="M50 5 V-3" stroke="#9aa8bb" stroke-width="3" stroke-linecap="round"/>
    <circle cx="50" cy="-5" r="5" fill="#8a4fe0"/>
  </g>`,
});
WEAR_VB.helmet = '18 -12 64 76'; // v39 首わをマークより上へ
// ==== デザイン係 v33 P51 せつぶん・バレンタイン: js/art.js の末尾に追記 ====
// 色ルールのため、ハート（ピンクのペンギンのマーク）と4色は使わない。バレンタインは「チョコ」で表す。
// --- 限定きせかえ「おにのつの」（id: oni）: クリーム色の2本のつの＋茶色のしま、根元に紺の巻き毛 ---
Object.assign(WEAR_SVG, {
  oni: `<g class="wear">
    <path d="M30 20 C27 10 27 2 31 -6 C35 2 38 10 38 17Z" fill="#fff1d6"/>
    <path d="M31 -6 C35 2 38 10 38 17 L34 18 C35 10 34 3 31 -6Z" fill="#e8d2ad"/>
    <path d="M28.5 8 L36.5 6.5 M28 14 L37.5 12.5" stroke="#b07a4a" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M70 20 C73 10 73 2 69 -6 C65 2 62 10 62 17Z" fill="#fff1d6"/>
    <path d="M69 -6 C65 2 62 10 62 17 L66 18 C65 10 66 3 69 -6Z" fill="#e8d2ad"/>
    <path d="M71.5 8 L63.5 6.5 M72 14 L62.5 12.5" stroke="#b07a4a" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="44" cy="15" r="4.5" fill="#26335e"/><circle cx="50" cy="13" r="5" fill="#26335e"/><circle cx="56" cy="15" r="4.5" fill="#26335e"/>
  </g>`,
  // --- 限定きせかえ「チョコリボン」（id: choco）: 頭の横にチョコ色のリボン＋クリームのしま。ハートは使わない ---
  choco: `<g class="wear">
    <path d="M66 14 L82 4 C86 2 89 5 88 9 L84 20 C83 24 79 25 76 22Z" fill="#7a4326"/>
    <path d="M66 14 L52 2 C48 0 45 3 46 7 L52 18 C54 22 58 22 61 20Z" fill="#7a4326"/>
    <path d="M82 4 C86 2 89 5 88 9 L84 20 C83 24 79 25 76 22 C82 18 85 10 82 4Z" fill="#5a2f19"/>
    <path d="M73 9 L80 19 M57 7 L53 16" stroke="#f3d6b0" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="66" cy="15" r="5" fill="#5a2f19"/><circle cx="64.5" cy="13.5" r="1.5" fill="#f3d6b0"/>
  </g>`,
});
WEAR_VB.oni = '24 -10 52 34';
WEAR_VB.choco = '42 -2 50 30';

// --- 入口ボタンの絵 ---
// せつぶん: 豆の入ったます（木の色＋クリームの豆）。 A.masu()
export const masu = () => `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path d="M6 16 H34 L31 35 H9Z" fill="#d9a066"/><path d="M26 16 H34 L31 35 H25Z" fill="#b97f46"/>
  <rect x="5" y="13" width="30" height="5" rx="2" fill="#e8b47a"/>
  <g fill="#fff1d6"><circle cx="13" cy="11" r="3.4"/><circle cx="19.5" cy="9" r="3.4"/><circle cx="26" cy="11" r="3.4"/><circle cx="16.5" cy="13" r="3"/><circle cx="23" cy="13" r="3"/></g>
  <g fill="#ecd3a8"><circle cx="20.5" cy="10" r="1.3"/><circle cx="27" cy="12" r="1.2"/></g>
 </svg>`;
// バレンタイン: 板チョコ（かじったあと）。 A.chocoBar()
export const chocoBar = () => `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path d="M8 6 H32 V30 C29 30 28 33 29 35 C26 34 24 36 23 34 H8Z" fill="#7a4326"/>
  <path d="M24 6 H32 V30 C29 30 28 33 29 35 C26 34 24 36 23 34Z" fill="#5a2f19"/>
  <g fill="#8f5534"><rect x="11" y="9" width="7" height="7" rx="1.5"/><rect x="11" y="19" width="7" height="7" rx="1.5"/><rect x="21" y="9" width="7" height="7" rx="1.5"/></g>
  <rect x="6" y="20" width="28" height="14" rx="2" fill="#f3d6b0"/><rect x="6" y="24" width="28" height="3" fill="#c8203a"/>
 </svg>`;
// ==== デザイン係 v37 P56 ひなまつり・ホワイトデー: js/art.js の末尾に追記 ====
// 色ルール: ピンク・ハート・青・黄・オレンジは使わない（もも色・ハートのかわりに、えぼしの黒と紅、うさみみの白とぎん）。
Object.assign(WEAR_SVG, {
  // ひなまつり限定「えぼし」: 黒いたかい帽子＋金のひも（おだいりさま風）
  eboshi: `<g class="wear">
    <path d="M34 22 C33 6 42 -8 58 -10 C60 -2 62 8 66 22Z" fill="#2a2d36"/>
    <path d="M50 -6 C56 -9 60 -6 58 -10 C60 -2 62 8 66 22 L56 22 C56 10 54 2 50 -6Z" fill="#171a21"/>
    <path d="M30 20 Q50 14 70 20 L70 26 Q50 20 30 26Z" fill="#2a2d36"/>
    <path d="M32 24 Q50 19 68 24" fill="none" stroke="#e0b64a" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M40 6 C42 -2 48 -6 54 -8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".35"/>
  </g>`,
  // ホワイトデー限定「しろうさみみ」: 白いうさぎの耳のカチューシャ。耳の内側はぎん（ピンクにしない）
  usamimi: `<g class="wear">
    <path d="M37 19 C27 4 27 -16 34 -20 C42 -22 46 -4 45 15Z" fill="#b8c5d6"/>
    <path d="M36 18 C28 4 28 -14 34 -18 C40 -20 44 -4 44 14Z" fill="#ffffff"/>
    <path d="M36 12 C32 2 32 -10 35 -13 C38 -13 40 -2 40 10Z" fill="#d9e3ee"/>
    <path d="M55 15 C55 -4 61 -22 68 -20 C76 -16 73 4 65 19Z" fill="#b8c5d6"/>
    <path d="M56 14 C56 -4 62 -20 68 -18 C74 -14 72 4 64 18Z" fill="#ffffff"/>
    <path d="M60 10 C60 -2 63 -13 66 -13 C69 -10 68 2 64 12Z" fill="#d9e3ee"/>
    <path d="M24 26 Q50 6 76 26" fill="none" stroke="#c9d3e0" stroke-width="5" stroke-linecap="round"/>
    <path d="M24 26 Q50 6 76 26" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>
  </g>`,
});
WEAR_VB.eboshi = '22 -14 56 44';
WEAR_VB.usamimi = '18 -22 64 52';

// ひなまつり: ぼんぼり（クリームの灯り＋紅のふた・台）。 A.bonbori()
export const bonbori = () => `<svg viewBox="0 0 40 40" aria-hidden="true">
  <rect x="18.5" y="30" width="3" height="7" fill="#7a4326"/><rect x="12" y="36" width="16" height="3" rx="1.5" fill="#c8203a"/>
  <path d="M10 14 C10 8 30 8 30 14 L30 26 C30 32 10 32 10 26Z" fill="#fff6d6"/>
  <path d="M20 9 C27 9 30 11 30 14 L30 26 C30 31 26 32 22 32 C25 28 25 14 20 9Z" fill="#f4dcb4"/>
  <rect x="9" y="7" width="22" height="4" rx="2" fill="#c8203a"/><rect x="9" y="28" width="22" height="4" rx="2" fill="#c8203a"/>
 </svg>`;
// ホワイトデー: つつんだ白いあめ（ねじった両はしは銀）。 A.candy()
export const candy = () => `<svg viewBox="0 0 40 40" aria-hidden="true">
  <path d="M1 10 L11 17 L11 23 L1 30 L5 20Z" fill="#9aa8bb"/><path d="M39 10 L29 17 L29 23 L39 30 L35 20Z" fill="#9aa8bb"/>
  <ellipse cx="20" cy="20" rx="12" ry="10.5" fill="#fff"/><path d="M20 9.5 C28 10 32 15 32 20 C32 26 26 30.5 20 30.5 C26 27 27 14 20 9.5Z" fill="#dfe8f3"/>
  <path d="M13 13 L19 29 M20 10.5 L26 27" stroke="#8fa6cf" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="16" cy="16" rx="3" ry="1.6" fill="#fff" opacity=".9"/>
 </svg>`;
// ==== デザイン係 v46 P79 4章ごとの着せかえ5つ・おうち5軒: js/art.js の末尾に追記 ====
// 第14・18・22・26・30章のあとに1つずつ（着せかえ150・おうち300、ビジネス係）。色ルール4色は着せかえに使わない。おうちは今と同じく「その色」を差し色に使う。
Object.assign(WEAR_SVG, {
  // 14章のあと「さかなのぼうし」: 頭にのった銀青の魚
  sakana: `<g class="wear">
    <path d="M28 20 C34 6 58 4 70 14 L82 6 L80 22 L84 34 L70 26 C58 36 34 34 28 20Z" fill="#8fb8d8"/>
    <path d="M28 20 C34 30 56 34 70 26 L84 34 L80 22 C72 26 56 28 42 24Z" fill="#5f8fb8"/>
    <circle cx="38" cy="17" r="3.4" fill="#1d2b4f"/><circle cx="39" cy="16" r="1.1" fill="#fff"/>
    <path d="M50 12 C54 16 54 22 50 26 M58 12 C62 16 62 22 58 26" stroke="#c9dcec" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </g>`,
  // 18章のあと「こおりのかんむり」: すきとおった氷のとげ
  korikan: `<g class="wear">
    <path d="M26 24 L30 4 L38 16 L44 -4 L50 14 L56 -4 L62 16 L70 4 L74 24Z" fill="#d6f0ff"/>
    <path d="M50 14 L56 -4 L62 16 L70 4 L74 24 L50 24Z" fill="#a9d6f2"/>
    <path d="M26 22 H74 V28 H26Z" fill="#7fbfe6"/>
    <path d="M33 10 L35 18 M45 4 L47 14" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
  </g>`,
  // 22章のあと「たんけんぼうし」: カーキのぼうし＋こげ茶の帯
  tanken: `<g class="wear">
    <path d="M30 20 C30 4 70 4 70 20Z" fill="#c8b07a"/>
    <path d="M50 6 C62 7 70 12 70 20 H56 C58 14 56 9 50 6Z" fill="#a8905a"/>
    <path d="M20 22 Q50 14 80 22 Q50 30 20 22Z" fill="#b39a62"/>
    <path d="M30 17 H70 V21 H30Z" fill="#6b5a3a"/>
  </g>`,
  // 26章のあと「オーロラのマフラー」: むらさき→みどり→ラベンダーのしま（ミントではなく深いみどり）
  aurora: `<g class="wear">
    <path d="M20 45 Q50 53 80 45 L81 53 Q50 60 19 53Z" fill="#8a63e8"/>
    <path d="M28 47.5 Q50 53 72 47.5 L72.5 55.5 Q50 60 27.5 55.5Z" fill="#2a9d8f"/>
    <path d="M38 49.5 Q50 52.5 62 49.5 L62 57 Q50 59 38 57Z" fill="#b06cf0"/>
    <path d="M64 52 L75 50 L78 74 L67 76Z" fill="#6a45c8"/><path d="M66 60 L76 58.5 M67 67 L77 65.5" stroke="#2a9d8f" stroke-width="3"/>
  </g>`,
  // 30章のあと「きんのはちまき」: 金のはちまき＋うしろになびく2本
  hachimaki: `<g class="wear">
    <path d="M22 24 Q50 14 78 24 L78 31 Q50 21 22 31Z" fill="#e8b923"/>
    <path d="M50 19 Q66 20 78 24 L78 31 Q66 27 50 26Z" fill="#c99a10"/>
    <path d="M76 26 L92 20 L90 28Z M76 29 L94 32 L88 37Z" fill="#c99a10"/>
    <path d="M30 24 Q40 20 48 20" stroke="#fff3c4" stroke-width="2" fill="none" stroke-linecap="round"/>
  </g>`,
});
Object.assign(WEAR_VB, { sakana: '22 -2 66 40', korikan: '22 -8 56 40', tanken: '16 0 68 34', aurora: '14 38 72 46', hachimaki: '18 10 80 32' });

Object.assign(HOME_SVG, {
  // 14章のあと「うみのいえ」: 白い貝がらの家（すじはグレー）、足もとの帯がその色
  umi: c => `
  <path d="M16 62 C14 34 32 16 50 16 C68 16 86 34 84 62Z" fill="#f4f1ea"/>
  <path d="M50 16 L50 62 M36 20 L28 62 M64 20 L72 62 M24 30 L18 62 M76 30 L82 62" stroke="#d8d0c4" stroke-width="3"/>
  <path d="M16 56 H84 V64 H16Z" fill="${COL[c]}"/><path d="M60 56 H84 V64 H60Z" fill="${DK[c]}"/>
  <path d="M40 64 C40 50 44 44 50 44 C56 44 60 50 60 64Z" fill="#1d2b4f"/>`,
  // 18章のあと「こおりのとう」: 水色の塔＋とがった屋根がその色
  koritou: c => `
  <path d="M32 30 H68 V64 H32Z" fill="#d6f0ff"/><path d="M54 30 H68 V64 H54Z" fill="#a9d6f2"/>
  <path d="M28 32 L50 8 L72 32Z" fill="${COL[c]}"/><path d="M50 8 L72 32 H56Z" fill="${DK[c]}"/>
  <path d="M42 64 C42 52 45 48 50 48 C55 48 58 52 58 64Z" fill="#1d2b4f"/>
  <rect x="44" y="36" width="12" height="8" rx="3" fill="#fff"/>`,
  // 22章のあと「テント」: カーキのテントにその色のしま
  tent: c => `
  <path d="M14 64 L50 16 L86 64Z" fill="#c8b07a"/><path d="M50 16 L86 64 H62Z" fill="#a8905a"/>
  <path d="M50 16 L36 64 H44 Z M50 16 L58 64 H66Z" fill="${COL[c]}" opacity=".85"/>
  <path d="M42 64 L50 40 L58 64Z" fill="#1d2b4f"/>`,
  // 26章のあと「ほしぞらのいえ」: 紺のドームに白い光の点（星の形は使わない）、足もとがその色
  hoshi: c => `
  <path d="M16 64 C16 30 31 16 50 16 C69 16 84 30 84 64Z" fill="#24306e"/>
  <path d="M50 16 C69 16 84 30 84 64 H66 C72 46 66 26 50 16Z" fill="#1a2350"/>
  <circle cx="34" cy="34" r="2.4" fill="#fff"/><circle cx="58" cy="26" r="2" fill="#fff"/><circle cx="70" cy="42" r="2.4" fill="#fff"/><circle cx="44" cy="22" r="1.4" fill="#fff"/><circle cx="28" cy="48" r="1.6" fill="#fff"/>
  <path d="M16 56 H84 V64 H16Z" fill="${COL[c]}"/>
  <path d="M40 64 C40 50 44 44 50 44 C56 44 60 50 60 64Z" fill="#0b1638"/>`,
  // 30章のあと「とうだい」: 白と紺のしまの灯台、てっぺんの灯りがその色
  toudai: c => `
  <path d="M38 22 H62 L66 64 H34Z" fill="#fff"/>
  <path d="M37 34 H63 L64 44 H36Z M35 52 H65 L66 60 H34Z" fill="#2b3a7a"/>
  <path d="M40 10 H60 V22 H40Z" fill="${COL[c]}"/><path d="M36 22 H64 V26 H36Z" fill="#2b3a7a"/>
  <path d="M44 4 H56 L58 10 H42Z" fill="#2b3a7a"/>
  <path d="M45 64 C45 56 47 54 50 54 C53 54 55 56 55 64Z" fill="#1d2b4f"/>`,
});

// ==== デザイン係 v47 ホームボタン・コレクション: js/art.js の末尾に追記（絵だけ） ====
// ゲーム中の上バーのホームボタン（紺の四角ボタンの中に白い家）。 A.houseIcon()
export const houseIcon = () => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 L12 4 L21 11.5" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 10.5 V20 H10 V15 H14 V20 H18 V10.5" fill="#fff"/></svg>`;
// 「ホームにもどる？」の上の絵: ペンギンとおうち。 A.goHomeArt()
export const goHomeArt = () => `<svg viewBox="0 0 120 70" aria-hidden="true">
  <ellipse cx="60" cy="64" rx="54" ry="5" fill="rgba(10,60,120,.15)"/>
  <path d="M70 62 C70 34 80 24 94 24 C108 24 118 34 118 62Z" fill="#d6ecfb"/><path d="M94 24 C108 24 118 34 118 62 H104 C110 46 106 30 94 24Z" fill="#b9dcf3"/><path d="M86 62 C86 50 90 46 94 46 C98 46 102 50 102 62Z" fill="#1d2b4f"/>
  <path d="M74 44 H114" stroke="#cfe6f7" stroke-width="2.5"/>
 </svg>`;
// コレクションの宝ばこ（見出し用）。 A.chest()
export const chest = () => `<svg viewBox="0 0 48 40" aria-hidden="true">
  <path d="M4 16 C4 6 44 6 44 16Z" fill="#9a6a3c"/><path d="M4 16 H44 V36 H4Z" fill="#b5804a"/>
  <path d="M4 16 H44 V20 H4Z M20 6.6 H28 V36 H20Z" fill="#e0a400"/><rect x="21" y="18" width="6" height="7" rx="1.5" fill="#fff6d6"/>
  <path d="M10 26 H16 M32 26 H38" stroke="#8f5f30" stroke-width="2"/>
 </svg>`;

// ==== P80 ホーム画面のアイコンからひらくともらえる「おうちぼうし」（id: yane）: 雪のつもった小さなおうち。4色とピンクは使わない ====
WEAR_SVG.yane = `<g class="wear">
    <path d="M58 -14 H65 V2 H58Z" fill="#8f5534"/><path d="M56 -17 H67 V-12 H56Z" fill="#fff"/>
    <path d="M32 6 H68 V24 Q50 18 32 24Z" fill="#fff6d6"/><path d="M54 6 H68 V24 Q61 21.5 54 21Z" fill="#ead9ae"/>
    <path d="M45 21.2 V13 C45 7.5 55 7.5 55 13 V21.2 Q50 20.6 45 21.2Z" fill="#6b3d24"/>
    <path d="M24 9 L50 -14 L76 9 L70 13 L50 -4 L30 13Z" fill="#9a5b38"/><path d="M50 -14 L76 9 L70 13 L50 -4Z" fill="#7a4326"/>
    <path d="M50 -17 L68 -1 C64 3 61 -1 58 1 C55 3 53 -4 50 -3 C47 -4 45 3 42 1 C39 -1 36 3 32 -1Z" fill="#fff"/>
  </g>`;
WEAR_VB.yane = '22 -18 56 44';

// ==== P82 ペンギンのてがみ: 封をした手紙 A.letter() と、手紙といっしょにとどく「ゆうびんかばん」（id: kaban）。4色とピンクは使わない ====
export const letter = () => `<svg viewBox="0 0 100 72" class="letter" aria-hidden="true"><rect x="4" y="6" width="92" height="62" rx="9" fill="#fff6d6"/><path d="M4 60 L38 34 H62 L96 60 V59 Q96 68 87 68 H13 Q4 68 4 59Z" fill="#ead9ae"/><path d="M6 11 Q8 6 13 6 H87 Q92 6 94 11 L55 42 Q50 46 45 42Z" fill="#fffdf2" stroke="#ead9ae" stroke-width="2.5"/><circle cx="50" cy="42" r="11" fill="#16a58d"/><path d="M50 35 l2.1 4.5 4.9.6 -3.6 3.4 .9 4.9 -4.3-2.4 -4.3 2.4 .9-4.9 -3.6-3.4 4.9-.6Z" fill="#fff"/></svg>`;
WEAR_SVG.kaban = `<g class="wear">
    <path d="M27 47 Q52 55 76 72" fill="none" stroke="#6b3d24" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M66 70 H92 V84 Q92 90 86 90 H72 Q66 90 66 84Z" fill="#9a5b38"/><path d="M84 70 H92 V84 Q92 90 86 90 H82 Q85 80 84 70Z" fill="#7a4326"/>
    <path d="M71 64 H87 V74 H71Z" fill="#fffdf2"/><path d="M71 64 L79 70 L87 64" fill="none" stroke="#c9b98a" stroke-width="1.8"/>
    <path d="M64 70 H94 V75 Q94 81 88 81 H70 Q64 81 64 75Z" fill="#b5804a"/><rect x="76" y="77" width="6" height="7" rx="2" fill="#fff6d6"/>
  </g>`;
WEAR_VB.kaban = '20 42 78 52';

// 面の小さな絵（「きのうの面」のカード用）。hi = [行, 列] のマスをピンクの枠で囲む
export function miniMap(map, hi) {
  const KID = { 1: 'r', 2: 'b', 3: 'y', 4: 'g' }, WARP = { o: '#7a4fd6', p: '#14a88f', q: '#e08a00' }, TURN = { '^': 0, '>': 90, v: 180, '<': 270 };
  const cell = (ch, r, j) => {
    const x = j * 20, y = r * 20, low = ch.toLowerCase(), pen = 'RBYG'.includes(ch) ? COL[low] : KID[ch] ? COL[KID[ch]] : '';
    let o = `<rect x="${x + 1}" y="${y + 1}" width="18" height="18" rx="4" fill="#d9f0ff"/>`;
    if (ch === '#') o += `<rect x="${x + 2}" y="${y + 2}" width="16" height="16" rx="6" fill="#3a4766"/><rect x="${x + 4}" y="${y + 3}" width="12" height="5" rx="2.5" fill="#fff"/>`;
    else if (pen) { const k = KID[ch] ? .65 : 1; o += `<g transform="translate(${x + 10} ${y + 10}) scale(${k})"><ellipse rx="6.5" ry="8" fill="${pen}"/><ellipse cy="2" rx="4" ry="5" fill="#fff"/></g>`; }
    else if ('rbyg'.includes(ch)) o += `<rect x="${x + 2.5}" y="${y + 2.5}" width="15" height="15" rx="4" fill="${COL[ch]}" opacity=".45"/><path d="M${x + 5} ${y + 15}a5 6 0 0 1 10 0z" fill="#fff"/>`;
    else if (WARP[ch]) o += `<rect x="${x + 2}" y="${y + 2}" width="16" height="16" rx="5" fill="${WARP[ch]}"/><circle cx="${x + 10}" cy="${y + 10}" r="4" fill="none" stroke="#fff" stroke-width="2"/>`;
    else if (ch in TURN) o += `<path transform="rotate(${TURN[ch]} ${x + 10} ${y + 10})" d="M${x + 10} ${y + 4}l5 6h-3v6h-4v-6h-3z" fill="#1a66d6"/>`;
    else if ('xz_'.includes(ch)) o += `<path d="M${x + 5} ${y + 4}l4 5-2 3 4 4M${x + 9} ${y + 9}l6-2" fill="none" stroke="#2f7fb8" stroke-width="1.8" stroke-linecap="round"/>`;
    else if (ch === '*') o += `<path d="M${x + 10} ${y + 4}v12M${x + 5} ${y + 7}l10 6M${x + 15} ${y + 7}l-10 6" stroke="#5a9fd0" stroke-width="1.8" stroke-linecap="round"/>`;
    else if (ch === 'f') o += `<path d="M${x + 4} ${y + 10}q5-6 9 0l4-3v6l-4-3q-4 6-9 0z" fill="#f08a24"/>`;
    return o;
  };
  const C = Math.max(...map.map(row => row.length));
  return `<svg class="minimap" viewBox="0 0 ${C * 20} ${map.length * 20}" role="img" aria-label="面の絵">${map.map((row, r) => [...row].map((ch, j) => cell(ch, r, j)).join('')).join('')}`
    + (hi ? `<rect x="${hi[1] * 20 + 1}" y="${hi[0] * 20 + 1}" width="18" height="18" rx="5" fill="none" stroke="#ff4b87" stroke-width="3"/>` : '') + '</svg>';
}
