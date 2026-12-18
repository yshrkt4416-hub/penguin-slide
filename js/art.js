// 見た目（SVG）。Canvaの静止画に差し替えるときは、ART に画像パスを入れる。
//   例: ART.penguin = c => `assets/penguin-${c}.png`
export const COL = { r: '#ff4f8b', b: '#2f8cff', y: '#ffc61a', g: '#ff7a2e' };
export const DK = { r: '#c2195a', b: '#155fc2', y: '#d39a00', g: '#d0520f' };
export const ART = { penguin: null, home: null };

export function penguin(c) {
  if (ART.penguin) return `<img src="${ART.penguin(c)}" alt="" draggable="false">`;
  return `<svg viewBox="0 0 100 100">
  <ellipse cx="50" cy="93" rx="26" ry="6" fill="rgba(10,60,120,.22)"/>
  <ellipse cx="36" cy="90" rx="9" ry="5" fill="#ff9d1c"/><ellipse cx="64" cy="90" rx="9" ry="5" fill="#ff9d1c"/>
  <path d="M50 12 C76 12 82 40 80 62 C78 84 66 92 50 92 C34 92 22 84 20 62 C18 40 24 12 50 12Z" fill="#1d2d5a"/>
  <path d="M50 12 C76 12 82 40 80 62 C78 84 66 92 50 92 C64 86 70 70 70 56 C70 34 64 18 50 12Z" fill="#14204a"/>
  <path d="M18 56 Q8 66 14 78 Q22 70 24 62Z" fill="#1d2d5a"/><path d="M82 56 Q92 66 86 78 Q78 70 76 62Z" fill="#14204a"/>
  <path d="M50 34 C66 34 70 52 68 66 C66 82 58 88 50 88 C42 88 34 82 32 66 C30 52 34 34 50 34Z" fill="#fff"/>
  <circle cx="40" cy="36" r="8" fill="#fff"/><circle cx="60" cy="36" r="8" fill="#fff"/>
  <circle cx="41.5" cy="37" r="4.5" fill="#0b1638"/><circle cx="61.5" cy="37" r="4.5" fill="#0b1638"/>
  <circle cx="43" cy="35.4" r="1.6" fill="#fff"/><circle cx="63" cy="35.4" r="1.6" fill="#fff"/>
  <path d="M43 45 Q50 41 57 45 Q50 53 43 45Z" fill="#ff9d1c"/>
  <ellipse cx="31" cy="47" rx="4.5" ry="2.6" fill="#ff8fb3" opacity=".8"/><ellipse cx="69" cy="47" rx="4.5" ry="2.6" fill="#ff8fb3" opacity=".8"/>
  <path d="M26 55 Q50 66 74 55 L74 63 Q50 74 26 63Z" fill="${COL[c]}"/>
  <path d="M60 64 L70 84 L60 82 L56 66Z" fill="${DK[c]}"/>
  <path class="heart" d="M74 14 c4 -6 13 -2 10 5 l-10 10 l-10 -10 c-3 -7 6 -11 10 -5z" fill="#ff4f8b" stroke="#fff" stroke-width="2.5"/>
 </svg>`;
}

export function home(c) {
  if (ART.home) return `<img class="home" src="${ART.home(c)}" alt="" draggable="false">`;
  return `<svg class="home" viewBox="0 0 100 100"><ellipse cx="50" cy="84" rx="44" ry="10" fill="rgba(10,60,120,.15)"/>
  <path d="M8 84 C8 40 30 22 50 22 C70 22 92 40 92 84Z" fill="#fff" stroke="${COL[c]}" stroke-width="6"/>
  <path d="M14 64 H86 M10 76 H90 M24 46 H76" stroke="${COL[c]}" stroke-width="3" opacity=".45"/>
  <path d="M36 84 C36 64 42 56 50 56 C58 56 64 64 64 84Z" fill="${COL[c]}"/>
  <path d="M50 22 V6" stroke="#0b2d5c" stroke-width="3"/><path d="M50 6 L66 11 L50 16Z" fill="${COL[c]}"/></svg>`;
}

export const arrow = deg => `<svg viewBox="0 0 24 24" style="transform:rotate(${deg}deg)"><path d="M12 3 L21 14 H15 V21 H9 V14 H3Z" fill="#0b2d5c"/></svg>`;
