// 音（BGM・効果音）。音声ファイルは使わず Web Audio でその場で鳴らす（読み込みゼロ・著作権の心配なし）。
// あとで mp3 に差し替えたくなったら、play() / bgm() の中身だけ入れ替えればよい。
import { key } from './config.js';
const KEY = key('penguin-slide-sound-v1');
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) {}

// P41 せってい: BGM と効果音を別々に（上の on は全体。ゲーム中の🔊）
let mixBgm = true, mixSfx = true;
const BGV = () => mixBgm ? 0.16 : 0.0001;
export function setMix({ bgm = true, sfx = true } = {}) {
  mixBgm = bgm; mixSfx = sfx;
  if (!ac) return;
  if (timer) bgmBus.gain.setTargetAtTime(BGV(), ac.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(mixSfx ? 0.5 : 0, ac.currentTime, 0.03);
}
export function setOn(v) {
  on = !!v;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
  if (ac) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.03);
}
let ac = null, master = null, bgmBus = null, sfxBus = null, noiseBuf = null;
function ctx() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain(); master.gain.value = on ? 1 : 0; master.connect(ac.destination);
  bgmBus = ac.createGain(); bgmBus.gain.value = BGV(); bgmBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = mixSfx ? 0.5 : 0; sfxBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ac;
}

// スマホは「ユーザーが触ったあと」でないと音が出せないので、最初のタッチで起こす。
export function unlock() {
  const a = ctx(); if (!a) return;
  const go = () => { if (wantBgm && !timer) startLoop(); };
  if (a.state === 'suspended') a.resume().then(go); else go();
}

export const isOn = () => on;
export function toggle() {
  on = !on;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
  if (ac) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.03);
  return on;
}

const hz = m => 440 * 2 ** ((m - 69) / 12);

function tone(bus, t, midi, dur, { type = 'triangle', vol = 0.5, slide = 0, attack = 0.005 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(hz(midi), t);
  if (slide) o.frequency.exponentialRampToValueAtTime(hz(midi + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
}

function noise(bus, t, dur, { vol = 0.4, freq = 2000, q = 1, type = 'bandpass', to = 0 } = {}) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.02);
}

// ---------- 効果音 ----------
const SFX = {
  tap: t => tone(sfxBus, t, 84, 0.07, { type: 'square', vol: 0.15 }),
  slide: (t, n = 3) => noise(sfxBus, t, 0.07 * n + 0.1, { vol: 0.35, freq: 900, to: 3200, q: 0.8 }),
  bump: t => { tone(sfxBus, t, 45, 0.14, { type: 'sine', vol: 0.7, slide: -10 }); noise(sfxBus, t, 0.06, { vol: 0.2, freq: 400 }); },
  nope: t => tone(sfxBus, t, 50, 0.1, { type: 'square', vol: 0.12, slide: -4 }),
  home: (t, up = 0) => [76, 79, 84, 88].forEach((m, i) => tone(sfxBus, t + i * 0.07, m + up, 0.22, { type: 'triangle', vol: 0.45 })),
  fall: t => { tone(sfxBus, t, 79, 0.35, { type: 'square', vol: 0.14, slide: -24 }); noise(sfxBus, t + 0.3, 0.45, { vol: 0.6, freq: 700, to: 250, q: 0.7, type: 'lowpass' }); },
  fish: t => { tone(sfxBus, t, 88, 0.08, { type: 'triangle', vol: 0.35 }); tone(sfxBus, t + 0.06, 95, 0.12, { type: 'triangle', vol: 0.3 }); },
  undo: t => tone(sfxBus, t, 72, 0.12, { type: 'triangle', vol: 0.35, slide: -5 }),
  ready: t => { tone(sfxBus, t, 72, 0.12, { type: 'square', vol: 0.15 }); tone(sfxBus, t + 0.14, 79, 0.25, { type: 'square', vol: 0.15 }); },
  go: t => [72, 76, 79].forEach((m, i) => tone(sfxBus, t + i * 0.06, m + 12, 0.18, { type: 'square', vol: 0.12 })),
  clear: t => {
    [[72, 0], [76, .1], [79, .2], [84, .3], [79, .45], [84, .55]].forEach(([m, d]) => tone(sfxBus, t + d, m, d > .5 ? 0.6 : 0.16, { type: 'square', vol: 0.18 }));
    [60, 64, 67].forEach(m => tone(sfxBus, t + 0.55, m, 0.6, { type: 'triangle', vol: 0.3 }));
  },
  // なかまがカベになって止まった「コンッ」
  kon: t => { tone(sfxBus, t, 79, 0.09, { type: 'triangle', vol: 0.5 }); tone(sfxBus, t + 0.08, 86, 0.16, { type: 'triangle', vol: 0.45 }); },
  star: (t, k = 0) => tone(sfxBus, t, [84, 88, 91][k], 0.22, { type: 'triangle', vol: 0.5 }),
  // ★1・★2のクリア（失敗には聞こえない、やわらかい音）
  soft: t => [72, 76, 79].forEach((m, i) => tone(sfxBus, t + i * 0.09, m, 0.3, { type: 'triangle', vol: 0.3 })),
  // その面ではじめて最短を見つけたとき
  found: t => {
    [84, 88, 91, 96, 100, 103].forEach((m, i) => tone(sfxBus, t + i * 0.07, m, i > 4 ? 0.7 : 0.16, { type: 'triangle', vol: 0.36 }));
    [60, 67, 72, 76].forEach(m => tone(sfxBus, t + 0.42, m, 0.9, { type: 'triangle', vol: 0.26 }));
  },
  best: t => [84, 88, 91, 96].forEach((m, i) => tone(sfxBus, t + i * 0.05, m, 0.15, { type: 'triangle', vol: 0.3 })),
};
export function play(name, arg) {
  const a = ctx(); if (!a || !on || a.state !== 'running') return;
  SFX[name]?.(a.currentTime + 0.005, arg);
}

// ---------- BGM（8小節ループ、C-Am-F-G） ----------
// P31 章ごとに少しずつ変える（テンポ・調・音色）。同じメロディを移調・短調にして使う
const STYLES = {
  1: { bpm: 132, key: 0, lead: 'square' },                       // こおりのはら
  2: { bpm: 120, key: 2, lead: 'triangle', bell: true },         // ゆきやま
  3: { bpm: 126, key: -3, lead: 'sawtooth', lv: 0.13 },          // うみのきわ
  4: { bpm: 112, key: 0, lead: 'square', minor: true },          // ひびわれこおり
  5: { bpm: 138, key: 5, lead: 'triangle', bell: true },         // さかなのうみ
  6: { bpm: 144, key: 7, lead: 'square', lv: 0.18 },             // こどもペンギン
  7: { bpm: 150, key: -2, lead: 'sawtooth', lv: 0.12, minor: true }, // ごちゃまぜ
  8: { bpm: 136, key: 3, lead: 'triangle', lv: 0.22, bell: true, minor: true }, // おやこでつるつる（P37）
  9: { bpm: 140, key: 4, lead: 'square', lv: 0.16, bell: true },   // くるくるこおり（P43）
  endless: { bpm: 158, key: 0, lead: 'sawtooth', lv: 0.12, minor: true },
  daily: { bpm: 116, key: 4, lead: 'triangle' },
  xmas: { bpm: 128, key: 0, lead: 'sine', lv: 0.3, bell: true },
  newyear: { bpm: 104, key: 2, lead: 'triangle', lv: 0.26, bell: true }, // P35 おしょうがつ（ゆったり）
};
let ST = STYLES[1], E8 = 60 / ST.bpm / 2;
export function style(name) { ST = STYLES[name] || STYLES[1]; E8 = 60 / ST.bpm / 2; }
const MINOR = { 4: -1, 9: -1, 11: -1 }; // ミ・ラ・シを半音下げて短調に
const pitch = m => m + ST.key + (ST.minor ? MINOR[m % 12] || 0 : 0);
const MEL = [
  72, 0, 76, 0, 79, 76, 74, 72, 69, 0, 72, 0, 76, 0, 74, 0, 72, 0, 74, 72, 69, 0, 65, 0, 67, 0, 71, 74, 79, 0, 0, 0,
  76, 0, 79, 76, 74, 72, 74, 76, 72, 0, 69, 0, 72, 74, 76, 0, 77, 0, 76, 74, 72, 0, 69, 72, 74, 0, 71, 0, 67, 0, 0, 0,
];
const ROOT = [48, 45, 41, 43];
let wantBgm = false, timer = null, step = 0, nextT = 0;

function schedule() {
  while (nextT < ac.currentTime + 0.25) {
    const i = step % 64, bar = Math.floor(i / 8) % 4, b = i % 8, t = nextT;
    const m = MEL[i];
    if (m) tone(bgmBus, t, pitch(m), E8 * 1.6, { type: ST.lead, vol: ST.lv || 0.22 });
    if (m) tone(bgmBus, t, pitch(m) + 12, E8 * 0.8, { type: ST.bell ? 'sine' : 'triangle', vol: ST.bell ? 0.14 : 0.08 });
    tone(bgmBus, t, pitch(ROOT[bar]) + (b % 2 ? 12 : 0) - 12, E8 * 0.9, { type: 'triangle', vol: 0.55 });
    if (b % 4 === 0) tone(bgmBus, t, 36, 0.12, { type: 'sine', vol: 0.6, slide: -12 });
    if (b % 2 === 1) noise(bgmBus, t, 0.04, { vol: 0.12, freq: 8000, type: 'highpass' });
    if (b === 4) noise(bgmBus, t, 0.09, { vol: 0.18, freq: 1800, q: 0.6 });
    step++; nextT += E8;
  }
}
function startLoop() {
  if (!ac || ac.state !== 'running' || timer) return;
  bgmBus.gain.cancelScheduledValues(ac.currentTime);
  bgmBus.gain.setTargetAtTime(BGV(), ac.currentTime, 0.3);
  step = 0; nextT = ac.currentTime + 0.05;
  timer = setInterval(schedule, 60); schedule();
}
function stopLoop() {
  clearInterval(timer); timer = null;
  if (ac) bgmBus.gain.setTargetAtTime(0.0001, ac.currentTime, 0.08);
}
export function bgm(want) {
  wantBgm = want;
  if (!want) return stopLoop();
  if (ac && ac.state === 'suspended') ac.resume().then(startLoop); else startLoop();
}
// クリア画面などで少しだけ音量を下げる
export function duck(down) { if (ac) bgmBus.gain.setTargetAtTime(!mixBgm ? 0.0001 : down ? 0.05 : 0.16, ac.currentTime, 0.2); }

document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) { stopLoop(); ac.suspend(); }
  else ac.resume().then(() => { if (wantBgm) startLoop(); });
});
