import * as E from './engine.js';
import * as A from './art.js';
import * as Line from './line.js';
import * as Snd from './audio.js';
import * as Rank from './ranking.js';
import * as D from './daily.js';
import { HOME_SHORTCUT, BETA, key } from './config.js';
import * as M from './monetize.js';
import { LEGAL, operatorMissing } from './policy.js';
import * as Mx from './metrics.js';
import * as Pic from './pics.js';
import * as Up from './update.js';

const VERSION = '1.9.4';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
// LINEミニアプリのURL（miniapp.line.me/ID?st=..）から開くと、最初は ?liff.state=%3Fst%3D.. の形で届くので中身も読む
try { const ls = params.get('liff.state'); if (ls) new URLSearchParams(ls.replace(/^[^?]*\?/, '')).forEach((v, k) => { if (!params.has(k)) params.set(k, v); }); } catch (e) {}
const DEV = params.has('dev');
const VIA_LINK = ['q', 'st', 'daily', 'course'].some(k => params.has(k)); // シェアのリンク（出題・挑戦状・デイリー）から開いた

// ---------- data ----------
let STAGES = [];
// P66 ?fresh=1: はじめての人と同じ状態で遊ぶ（オーナーの確認用）。ふだんのセーブには触らず、別のキーを使う。
// そのタブで最初に開いたときだけ別キーを空にする（リロードや LINE の裏の再読み込みでは消さないので、途中から続く）
const FRESH = params.get('fresh') === '1';
const SAVE_KEY = key(FRESH ? 'penguin-slide-fresh' : 'penguin-slide-save-v1');
if (FRESH) try { if (!sessionStorage.getItem(key('penguin-slide-fresh-tab'))) { localStorage.removeItem(SAVE_KEY); sessionStorage.setItem(key('penguin-slide-fresh-tab'), '1'); } } catch (e) {}
// ベータ版: ?copysave=1 で本番のセーブをベータ側に写す（本番のセーブは読むだけで書きかえない）
if (BETA && !FRESH && params.get('copysave') === '1') try { const p = localStorage.getItem('penguin-slide-save-v1'); if (p) localStorage.setItem(SAVE_KEY, p); } catch (e) {}
if (BETA) document.title = '[ベータ] ' + document.title;
let wiping = false; // おためしをやり直す間は書かない
const SHOW = params.get('show') || ''; // 画面確認用 ?show=…（このときはセーブを書きかえない）
const SAVE0 = () => ({ stars: {}, best: {}, hints: {}, daily: {}, streak: { last: '', n: 0 }, tickets: 0, chapAward: {}, first: '', wear: null, lastCh: 1, endless: { best: 0 }, coins: { free: 0, paid: 0 }, fish: {}, fcomp: {}, own: {}, xmas: {}, badges: {}, nohint: {} });
// セーブを読む。知らない項目（前や後の版のもの）もそのまま残す。
// 読めたら控え（-bak）を取り、こわれて読めないときは、こわれた中身を -broken にとっておいて控えから始める（まっさらで上書きしない）
const BAK_KEY = SAVE_KEY + '-bak';
const parseSave = raw => {
  const v = JSON.parse(raw), d = SAVE0();
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('save');
  for (const k in d) if (d[k] && typeof d[k] === 'object' && (!v[k] || typeof v[k] !== 'object')) delete v[k]; // 形のちがう項目だけ、はじめの形にする
  return { ...d, ...v };
};
function readSave() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) {}
  if (!raw) return SAVE0();
  try { const v = parseSave(raw); if (!SHOW) try { localStorage.setItem(BAK_KEY, raw); } catch (e) {} return v; } catch (e) { console.warn('[save] 読めないので控えを使う', e); }
  if (!SHOW) try { localStorage.setItem(SAVE_KEY + '-broken', raw); } catch (e) {}
  try { return parseSave(localStorage.getItem(BAK_KEY)); } catch (e) { return SAVE0(); }
}
let save = readSave();
const persist = () => { if (SHOW || wiping) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };
const starsOf = st => save.stars[st.id] || 0;
// クリア済みの面、または1つ前をクリアした面が遊べる（面の並び替えで古いセーブのクリア済み面が鍵にならないように）
// P76 章のはじめの面は、前の章の★が chNeed(c) 以上で開く（一度開いた章・前から開いていた章は save.chOpen で開いたまま）
const chNeed = c => ({ 2: 12, 3: 13, 4: 14, 5: 16 })[c] || 18; // 開く章 c に要る前の章の★。はじめのうちは少なく（2026-12-30: ★1ばかりの人が20面で必ず止まり、8面のやり直しになっていた。前は 15・18・18・18）
const chGate = i => i > 0 && i % 10 === 0 && !save.chOpen?.[i / 10 + 1] && chapStars(i / 10) < chNeed(i / 10 + 1); // ★が足りなくて閉じている章のはじめ
const gateAt = () => STAGES.findIndex((st, i) => chGate(i) && !starsOf(st) && starsOf(STAGES[i - 1]) > 0);
const unlocked = i => DEV || i === 0 || starsOf(STAGES[i]) > 0 || (starsOf(STAGES[i - 1]) > 0 && !chGate(i));

// 面を差し替えたら stages.json のその面に "v": 2, 3… を付ける。★は残し、前の盤面の最速タイムと最多手数だけ取り直しにする（save.bv = { 面id: 見た版 }）
function migrateBoards() {
  const bv = save.bv ||= {}; let ch = false;
  for (const st of STAGES) if (st.v && bv[st.id] !== st.v) { bv[st.id] = st.v; delete save.best[st.id]; if (save.mv) delete save.mv[st.id]; if (save.near?.id === st.id) delete save.near; delete save.miss?.[st.id]; delete save.forked?.[st.id]; ch = true; }
  if (ch) persist();
}

let fst = null; // リンクで受け取った友だちの問題（1回だけ解く）
async function loadStages() {
  const custom = params.get('map'); // ?map=.....|..R..|r....
  if (custom) {
    const st = { id: 'custom', name: 'おためしマップ', map: custom.split('|'), edge: params.get('edge') || undefined };
    const errs = E.check(st);
    if (errs.length) alert('マップエラー: ' + errs.join(' / '));
    else return [st];
  }
  const res = await fetch('stages/stages.json', { cache: 'no-cache' });
  return (await res.json()).stages;
}

// ---------- screens ----------
// 音: 最初に画面に触れたときに鳴らせるようになる
addEventListener('pointerdown', () => Snd.unlock(), true);
addEventListener('keydown', () => Snd.unlock(), true);
document.addEventListener('click', e => { if (e.target.closest('button:not(.snd)')) Snd.play('tap'); }, true);
// 計測: ホーム画面で押されたボタン（ボタンの id だけ送る。METRICS_URL が空なら何もしない）
$('title').addEventListener('click', e => { const b = e.target.closest('button[id]'); if (b && !b.disabled) Mx.track('tap', { item: b.id }); }, true);
function sndLabel() { $('gSnd').textContent = Snd.isOn() ? '🔊' : '🔇'; }
$('gSnd').onclick = () => { Snd.unlock(); Snd.toggle(); sndLabel(); Snd.play('tap'); }; // ゲーム中の🔊は BGM と効果音をまとめて
sndLabel();
// ---------- P41 せってい（save.set）: BGM・こうかおん・ふるえ・すべる速さ。すぐ反映してセーブに残す ----------
const SET0 = { bgm: true, sfx: true, vib: true, fast: false, bigmark: false }; // P57 bigmark = マークを大きく
const setv = () => ({ ...SET0, ...(save.set || {}) });
const CAN_VIB = typeof navigator.vibrate === 'function';
Snd.setMix(setv());
const applyBigMk = () => document.body.classList.toggle('bigmark', !!setv().bigmark);
applyBigMk();
function drawSet() {
  const v = setv(), on = Snd.isOn();
  for (const b of document.querySelectorAll('#setSheet .sw')) {
    const k = b.dataset.set;
    b.setAttribute('aria-checked', String(k === 'vib' ? CAN_VIB && v.vib : k === 'bigmark' ? !!v.bigmark : on && v[k]));
  }
  $('setVibRow').classList.toggle('na', !CAN_VIB);
  for (const b of document.querySelectorAll('#setSheet .seg button')) b.setAttribute('aria-checked', String((b.dataset.fast === '1') === v.fast));
}
function changeSet(k, val) {
  const v = setv(); v[k] = val;
  if ((k === 'bgm' || k === 'sfx') && val && !Snd.isOn()) { Snd.setOn(true); } // 全体が🔇のときに片方をオンにしたら全体もオンに
  if ((k === 'bgm' || k === 'sfx') && !v.bgm && !v.sfx) Snd.setOn(false);
  save.set = v; persist(); Snd.setMix(v); sndLabel(); drawSet(); applyBigMk();
  if (k === 'vib' && val) vib(20);
}
$('tSet').onclick = () => { Snd.unlock(); drawSet(); $('setHomeRow').hidden = !hsOn(); $('setSheet').hidden = false; };
$('setClose').onclick = () => { $('setSheet').hidden = true; };
$('setSheet').querySelector('.srows').onclick = e => {
  const sw = e.target.closest('.sw'), seg = e.target.closest('.seg button');
  if (sw) { const k = sw.dataset.set; if (k === 'vib' && !CAN_VIB) return; changeSet(k, sw.getAttribute('aria-checked') !== 'true'); }
  else if (seg) changeSet('fast', seg.dataset.fast === '1');
};

let coachClose = null; // 出ているチュートリアルの説明を閉じる関数
// 「ホームへ」「えらぶ」などの二度押しで、次の画面の同じ場所のボタンまで押してしまわない（切りかわって0.4秒、同じ場所だけ）
let tapAt = null, swAt = null;
addEventListener('click', e => {
  if (!e.isTrusted || !e.detail) return;
  if (swAt && performance.now() - swAt.t < 400 && Math.hypot(e.clientX - swAt.x, e.clientY - swAt.y) < 30) { e.stopPropagation(); e.preventDefault(); return; }
  tapAt = { t: performance.now(), x: e.clientX, y: e.clientY };
}, true);
function show(name) {
  coachClose?.(); noteClose?.(); // 画面が変わったら、出ている説明は閉じる
  if (name !== 'game' && tapAt && performance.now() - tapAt.t < 100) swAt = { ...tapAt, t: performance.now() };
  if (name !== 'game') c3 = false;
  if (name !== 'game') { nearQuit(); stopDemo(); mQuit(); stopClock(); hideFinger(); clearResume(); }
  Snd.duck(false);
  for (const s of ['title', 'select', 'game', 'about', 'legal', 'shop', 'badges', 'editor', 'zukan']) $(s).hidden = s !== name;
  $('over').hidden = true;
  if (name === 'game') barFit();
  if (name === 'editor') edOpen();
  if (name === 'select') {
    // P30/P60 開いたときは最後に遊んだ面（起動しなおしても save.lastSt で覚えている）の章。なければ「つづき」の章
    const n = nextStage(), last = L >= 0 && CUR ? L : STAGES.findIndex((st, i) => st.id === save.lastSt && unlocked(i));
    const g = gateAt(); // ★がたりずに次の章が閉じているときは、★をあつめる章（その前の章）を開く
    selCh = chapOf(last >= 0 ? last : n >= 0 ? n : g > 0 ? g - 1 : save.lastCh > 1 ? save.lastCh * 10 - 10 : STAGES.length - 1); // 全クリでつづきがなければ最後の章
    drawSelect(); M.bannerSlot($('banner'));
    const lb = last >= 0 && $('stages').querySelector(`button[data-i="${last}"]`);
    if (lb) { seeStage(lb); lb.classList.add('last'); } // 遊んでいた面のあたりを見せて、枠を光らせる
    chOfScroll();
  }
  if (name === 'title' || name === 'about' || name === 'legal') setCh(save.lastCh || 1);
  if (name === 'title') { if (STAGES.length && otoshiDue() && !otoshiNow && !params.get('event')) otoshidama(); drawTitle(); drawTitleGoal(); drawNews(); drawEvents(); drawRecap(); if (evNow()) setCh(evNow().key); requestAnimationFrame(titleFade); titleNotes(); }
  checkBadges();
  if (name === 'shop') { shopOver = null; drawShop(); Mx.track('shop_open', { from: shopFrom }); }
  if (name === 'badges') { drawCollection(); $('pgal').scrollTop = $('bgrid').scrollTop = 0; colTab = 'pic'; }
  drawCoins();
}

// 見ている章で背景を変える（ステージ選択のスクロール）
function chOfScroll() { if (!$('select').hidden) setCh(selCh); } // 背景は今のタブの章
let selCh = 1; // P30 ステージ選択で開いている章
$('ctabs').onclick = e => { const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('lock')) { // P-5 カギの章タブ: 押したら「あと★いくつで開くか」のカード（.chcard.lock）まで #stages だけをスクロール（scrollIntoView は #app までずらす）。章は開かない
    let p = +b.dataset.ch - 1; while (p > 1 && !unlocked(p * 10 - 10)) p--; // カギのカードは「その手前の開いている章」の一覧の下にある
    Snd.play('tap'); if (p !== selCh) { selCh = p; drawSelect(); $('stages').scrollTop = 0; chOfScroll(); }
    const st = $('stages'), k = st.querySelector('.chcard.lock');
    if (k) st.scrollTo({ top: st.scrollTop + k.getBoundingClientRect().top - st.getBoundingClientRect().top - 8, behavior: 'smooth' });
    return; }
  selCh = +b.dataset.ch; drawSelect(); $('stages').scrollTop = 0; chOfScroll(); };
// タイトル: 未クリアの面があれば「つづきから STAGE n」で1タップでゲームへ。はじめての人は「あそぶ」で1面へ。
const nextStage = () => STAGES.findIndex((st, i) => !starsOf(st) && unlocked(i));
// タイトルが縦に収まらないとき（320×568 でボタンが多い日など）、下のふちをうすくして「下にまだある」とわかるようにする
// P65 タイトルはスマホ1画面に収める（スクロールさせない。オーナーの禁止事項。デザイン係 v40）。
// ふだんは CSS の dvh で縮む。それでもあふれたら fit1〜fit7 を1つずつ足して詰める（ボタンは消さない）
function titleFade() {
  const t = $('title'); if (!t || t.hidden) return;
  const steps = ['fit1', 'fit2', 'fit3', 'fit4', 'fit5', 'fit6', 'fit7', 'fit8', 'fit9'];
  t.classList.remove(...steps);
  for (const c of steps) { if (t.scrollHeight <= t.clientHeight) break; t.classList.add(c); }
}
let fitReq = 0;
const fitSoon = () => { if (!fitReq) fitReq = requestAnimationFrame(() => { fitReq = 0; titleFade(); barFit(); }); };
// ゲームの上バー（ST・タイム・ボタン）が1行に入りきらないとき、fit1〜fit6 を1つずつ足して詰める（文字を重ねない）
function barFit() {
  const b = document.querySelector('#game .bar'); if (!b || $('game').hidden) return;
  const steps = ['fit1', 'fit2', 'fit3', 'fit4', 'fit5', 'fit6'];
  b.classList.remove(...steps);
  for (const c of steps) { if (b.scrollWidth <= b.clientWidth + 1) break; b.classList.add(c); }
}
addEventListener('resize', fitSoon);
// 中身が変わったら（おしらせ帯・イベント枠・声かけなど）測りなおす。クラスの変化は見ないので、詰める処理とループしない
if ($('title')) new MutationObserver(fitSoon).observe($('title'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
document.fonts?.ready.then(fitSoon);
// まだ1面もクリアしていない人のホーム（#title.first）: 絵のカードの場所で、1ぴきがすべって おうちに帰るお手本をくりかえし見せる。吹き出しと箱の大きさは index.html に最初から書いてあり、読みこみ中も「あそぶ」の場所が動かない
const isFirst = () => !STAGES.some(st => starsOf(st)) && !dailyEver();
function drawTitle() {
  if (!STAGES.length) return;
  const n = nextStage(), played = STAGES.some(st => starsOf(st));
  const g = n < 0 ? gateAt() : -1; // P76 ★が足りなくて次の章が開いていない
  $('play').hidden = n < 0 && g < 0;
  $('play').innerHTML = g >= 0 ? `<small id="playSub">第${g / 10 + 1}章まで あと★${chNeed(g / 10 + 1) - chapStars(g / 10)}</small><span id="playMain">★をあつめる</span>`
    : played ? `<small id="playSub">つづきから</small><span id="playMain">STAGE ${n + 1}</span>` : `<span id="playMain">あそぶ</span><i class="pfing">${A.finger()}</i>`; // はじめての人には、押す場所を指で見せる
  $('title').classList.toggle('first', isFirst());
  $('pick').hidden = STAGES.length < 2 || !played;
  $('make').hidden = !makeOpen(); // P27 30面クリアで「つくって出題」
  drawC3();
  $('pick').classList.toggle('big', n < 0); // 全クリア後は「ステージをえらぶ」が主役
  const t = D.jstDate(), done = !!save.daily[t]?.stars, k = streakNow();
  // P21/P64 はじめての人は「あそぶ」だけ。5面クリアで「きょうの1問」が出る（出た日に1回だけお知らせ）
  const dOpen = DEV || mainClear() >= 5 || Object.keys(save.daily).length > 0;
  if (dOpen && !save.dailyOpen) { save.dailyOpen = 1; persist(); if (mainClear() >= 5 && played && save.tut2?.all) toastQ.push({ icon: '📅', tier: 'silver', head: 'あたらしいモード', name: 'きょうの1問があそべるようになったよ！' }); setTimeout(nextToast, 400); }
  $('daily').hidden = !dOpen;
    drawTag();
  drawPicCard();
  $('daily').classList.toggle('done', done);
  $('daily').innerHTML = `${done ? '' : '<i class="dot" aria-label="未クリア"></i>'}<b>きょうの1問</b>${k ? `<span class="fire">🔥${k}日</span>` : ''}`;
  $('endless').hidden = !endlessOpen();
  $('endless').innerHTML = `<b>どこまでもペンギン</b>${save.endless.best ? `<span class="fire">さいこう ${save.endless.best}面</span>` : ''}`;
}
// ---------- 友だちへの挑戦状（P6）----------
// シェアURL: ?st=<面id> または ?daily=YYYYMMDD に、相手の手数 m とタイム t(ミリ秒) を付ける
let challenge = null; // { m, t, id }
function readChallenge() {
  const m = +params.get('m'), t = +params.get('t');
  const id = params.get('st') || (params.get('daily') ? 'd' + params.get('daily') : '');
  return m > 0 && t > 0 ? { m, t, id, v: +params.get('v') || 0 } : null;
}
const challengeFor = st => challenge && challenge.id === st.id && challenge.v === (st.v || 0) ? challenge : null; // 差し替える前の盤面の記録とは比べない
const shareQuery = (st, moves, ms) => (st.daily ? `?daily=${st.daily}` : `?st=${encodeURIComponent(st.id)}`) + `&m=${moves}&t=${Math.round(ms)}${st.v ? `&v=${st.v}` : ''}`;

// ---------- デイリー「きょうの1問」 ----------
// 連続日数: きょう解いたら、前回が「きのう」なら+1、それ以外は1から。1日空いたら表示は0。
function bumpStreak(today) {
  const k = save.streak;
  if (k.last === today) return;
  k.n = k.last === D.prevDay(today) ? k.n + 1 : 1; k.last = today;
  k.best = Math.max(k.best || 0, k.n);
}
function streakNow() { const k = save.streak, t = D.jstDate(); return k.last === t || k.last === D.prevDay(t) ? k.n : 0; }
// 連続日数がとぎれたあとの最初の起動で、タイトルに1回だけ声をかける。
// 「とぎれた」とは言わない（休んだことを責めない）。前につづいた日数をほめて、きょうの1問へさそう（v1.9.0）
function streakBrokeNotice() {
  const k = save.streak;
  if (!k.last || k.n < 2 || streakNow() || k.told === k.last) return;
  if (otoshiDue()) return; // お年玉（+30）が出る起動では重ねない。told を付けないので、次の起動で出る
  k.told = k.last; persist();
  const o = document.createElement('p'); o.className = 'soff';
  o.innerHTML = `<b>まえは 🔥${k.n}日 つづいたね！</b><span>きょうの1問で また🔥をはじめよう</span>`;
  $('title').querySelector('.menu').before(o);
  setTimeout(() => { o.classList.add('bye'); setTimeout(() => o.remove(), 450); }, 4000);
}
const dailyCache = {};
// 日付を受け取って盤面を作る（重いので Worker で。?daily=YYYYMMDD のシェアURLからも使う）
// P53: 木・金のデイリーには矢印・ワープが入る（12/24 から）。シェアで比べられるよう、章を解放していない人にも同じ盤面（企画係）。はじめての人には帯でルール
function dailyOf(ymd) {
  if (dailyCache[ymd]) return Promise.resolve(dailyCache[ymd]);
  const kept = ymd === D.jstDate() && dailyKept(ymd); if (kept) return Promise.resolve(dailyCache[ymd] = kept);
  if (dailyMaking[ymd]) return dailyMaking[ymd]; // 作っている最中なら、できるのを待つ（2回作らない）
  const p = worker ? new Promise(ok => { const n = ++wn; waiting.set(n, ok); worker.postMessage({ n, v: VERSION, kind: 'daily', ymd }); }).then(st => st || D.dailyStage(ymd))
    : Promise.resolve(D.dailyStage(ymd));
  return (dailyMaking[ymd] = p.then(st => { delete dailyMaking[ymd]; dailyKeep(st); return (dailyCache[ymd] = st); }));
}
// きょうの盤面を「その日の分だけ」端末にしまい、開くたびに作り直さない（木〜日は作るのに数秒かかる）。しまうのは盤面だけ（日付・盤・最短・海）。
// 読むときは日付と盤の形を確かめ、こわれていたら作り直す。過去の日はしまわない（今までどおり作る）。日がかわったら新しい日の分で上書き
const DAILY_KEY = key('penguin-slide-daily-v1'), dailyMaking = {};
function dailyKept(ymd) {
  try {
    const v = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null');
    if (!v || v.ymd !== ymd || !Array.isArray(v.map) || !v.map.every(r => typeof r === 'string') || !Number.isInteger(v.opt) || v.opt < 1) return null;
    const st = { id: 'd' + ymd, daily: ymd, name: `きょうの1問 ${D.label(ymd)}`, map: v.map, opt: v.opt, ...(v.edge === 'sea' ? { edge: 'sea' } : {}) };
    return E.check(st).length ? null : st;
  } catch (e) { return null; }
}
function dailyKeep(st) {
  if (SHOW || st.daily !== D.jstDate()) return;
  try { localStorage.setItem(DAILY_KEY, JSON.stringify({ ymd: st.daily, map: st.map, opt: st.opt, ...(st.edge ? { edge: st.edge } : {}) })); } catch (e) {}
}
// 起動して落ちついたあと、きょうの盤面を先に作っておく（ヒント用の Worker をふさがないよう使い捨ての Worker で。Worker が使えない端末では先作りしない）
function dailyWarm() {
  const ymd = D.jstDate();
  if (!worker || !save.dailyOpen || dailyCache[ymd] || dailyMaking[ymd]) return;
  const kept = dailyKept(ymd); if (kept) { dailyCache[ymd] = kept; return; }
  dailyMaking[ymd] = stageAside({ kind: 'daily', ymd }, () => D.dailyStage(ymd)).then(st => { delete dailyMaking[ymd]; dailyKeep(st); return (dailyCache[ymd] = st); });
}
async function startDaily(ymd = D.jstDate()) {
  const b = $('daily'); b.disabled = true; b.classList.add('wait');
  const day0 = D.jstDate(); // 面を開いた日（押したときの日付）。その日のうちに始めた面は、0時を過ぎてクリアしても「その日の分」（end で見る）
  const st = await dailyOf(ymd);
  b.disabled = false; b.classList.remove('wait');
  st.day0 = day0; // 「さいしょから」「もう一度」は同じ st で start するので、開いた日はそのまま
  start(-1, st);
}
// P39 カレンダー: きょうと過去6日。過去の日は🔥に数えない・はじめてのクリアでコイン+5（券はなし）・ヒントは日付ごと3回
const CAL_DAYS = 7;
let calSel = '';
const calDays = () => { const t = D.jstDate(); return Array.from({ length: CAL_DAYS }, (_, k) => D.daysAgo(t, CAL_DAYS - 1 - k)); };
const inCal = ymd => calDays().includes(ymd);
function drawCal() {
  const t = D.jstDate(), days = calDays(), k = streakNow();
  $('calStreak').hidden = !k; $('calStreak').textContent = `🔥${k}日連続`;
  $('cweek').innerHTML = days.map(d => {
    const n = save.daily[d]?.stars || 0, lv = D.level(d);
    return `<li><button type="button" class="cd${n ? ' done' : ''}${d === t ? ' today' : ''}${d === calSel ? ' sel' : ''}" data-d="${d}"${d === t ? ' aria-current="date"' : ''} aria-label="${D.label(d)} ${D.LEVEL_NAME[lv]}${n ? ' クリアずみ' : ''}"><small>${d === t ? 'きょう' : D.WEEK[D.weekday(d)]}</small><i class="lv l${lv}"></i>${n ? `<b>★${n}</b>` : '<b class="go">▶</b>'}<em>${+d.slice(6, 8)}</em></button></li>`;
  }).join('');
  const d = calSel, n = save.daily[d]?.stars || 0, lv = D.level(d), today = d === t, st = dailyCache[d];
  $('calDay').innerHTML = `<b>${D.label(d)}（${D.WEEK[D.weekday(d)]}）</b><span class="lvt l${lv}">${D.LEVEL_NAME[lv]}</span><small>最短 ${st ? st.opt : '…'}手</small>`;
  $('calNote').textContent = today ? (n ? 'きょうはクリアずみ！ あしたもまってるよ' : 'クリアで🔥がつながるよ') : n ? 'クリアずみ・もう一度あそべるよ' : 'コイン+5・🔥はふえないよ';
  $('calPlay').textContent = n ? 'もう一度' : 'あそぶ';
  $('calPlay').classList.toggle('ghost', !!n);
  if (!st) dailyOf(d).then(() => { if (calSel === d && !$('calSheet').hidden) drawCal(); });
}
function openCal() {
  const t = D.jstDate(), days = calDays();
  // はじめに選ぶ日: きょうがまだならきょう、クリアずみなら いちばん近いまだの日、全部クリアならきょう
  calSel = !save.daily[t]?.stars ? t : [...days].reverse().find(d => !save.daily[d]?.stars) || t;
  $('calSheet').hidden = false; drawCal();
}
$('cweek').onclick = e => { const b = e.target.closest('.cd'); if (!b) return; calSel = b.dataset.d; drawCal(); };
$('calClose').onclick = () => { $('calSheet').hidden = true; };
$('calPlay').onclick = async () => {
  const b = $('calPlay'); if (b.disabled) return;
  b.disabled = true; b.classList.add('wait');
  if (!dailyCache[calSel]) $('calNote').textContent = '面を よういしているよ…'; // 作っている最中だとわかるように（できたらシートごと閉じる）
  const day0 = D.jstDate(), st = await dailyOf(calSel);
  b.disabled = false; b.classList.remove('wait');
  $('calSheet').hidden = true; st.day0 = day0; start(-1, st); // day0: 面を開いた日（startDaily と同じ）
};
$('daily').onclick = () => openCal();

// ---------- P45 年末ふりかえり「ことしのペンギン」（12/29〜1/3、?event=recap。デザイン v29）----------
// 中身はセーブから計算するだけ。シェアするのも数字だけ（名前・マップ・ニックネームは送らない）。
const RECAP = { year: '2026', from: '20261229', to: '20270103' };
const recapOn = () => params.get('event') === 'recap' || (D.jstDate() >= RECAP.from && D.jstDate() <= RECAP.to);
function drawRecap() { $('recap').hidden = !recapOn() || !!evNow() || (params.get('event') !== 'recap' && mainClear() < 10); } // お正月など別のイベント中はタイトルに出さず🔔から（デザイン v38、イベント枠は1つ）
function recapData() {
  const cleared = STAGES.map((st, i) => ({ st, i })).filter(x => starsOf(x.st));
  const mv = save.mv || {};
  // いちばん手こずった面: 記録した最多手数が最短をいちばん超えた面。記録がない人は★がいちばん少なく最短がいちばん長い面
  const withMv = cleared.filter(x => mv[x.st.id] && x.st.opt > 0);
  const hard = withMv.length ? withMv.reduce((a, b) => mv[b.st.id] - b.st.opt > mv[a.st.id] - a.st.opt ? b : a)
    : cleared.length ? cleared.reduce((a, b) => starsOf(b.st) < starsOf(a.st) || (starsOf(b.st) === starsOf(a.st) && b.st.opt > a.st.opt) ? b : a) : null;
  return {
    clear: cleared.length,
    stars: STAGES.reduce((a, st) => a + starsOf(st), 0),
    streak: Math.max(save.streak.best || 0, streakNow()),
    fish: Object.values(save.fish || {}).reduce((a, b) => a + (+b || 0), 0),
    hard: hard && { n: hard.i + 1, name: hard.st.name || '', mv: mv[hard.st.id] || 0, opt: hard.st.opt, stars: starsOf(hard.st) },
  };
}
$('recap').onclick = () => {
  const d = recapData();
  $('rcY').textContent = RECAP.year;
  $('rcHero').innerHTML = ['b', 'r', 'y', 'g'].map(c => `<div>${c === 'r' && A.WEAR.now ? penguinWith('r', A.WEAR.now) : A.penguin(c)}</div>`).join('');
  const tile = (icon, v, label) => `<div class="rs${v ? '' : ' zero'}"><i>${icon}</i><b>${v}</b><small>${label}</small></div>`;
  const h = d.hard;
  $('rcGrid').innerHTML = tile('🏁', d.clear, 'クリアした面') + tile('⭐', d.stars, 'あつめた★') + tile('🔥', d.streak, 'さいこう連続') + tile('🐟', d.fish, 'とったさかな') +
    `<div class="rs wide"><i>🧗</i><p>${h ? `<small>いちばん手こずった面</small><b></b><em>${h.mv ? `${h.mv}手（最短 ${h.opt}手）` : `${'★'.repeat(h.stars)}（最短 ${h.opt}手）`}</em>` : '<small>いちばん手こずった面</small><b class="none"><span class="nw">まだないよ。</span><span class="nw">まずは1面から！</span></b>'}</p></div>`;
  if (h) { const b = $('rcGrid').querySelector('.wide b'); b.textContent = ''; for (const t of [`STAGE ${h.n}`, h.name]) if (t) { const sp = document.createElement('span'); sp.textContent = t; b.append(sp, ' '); } } // 入らない幅では名前が2行目へ（「…」で切らない）
  $('recapSheet').hidden = false;
};
$('rcClose').onclick = () => { $('recapSheet').hidden = true; };
$('rcShare').onclick = async () => {
  const d = recapData();
  Mx.track('share', { kind: 'recap' });
  // 0 の項目（🔥0日・魚0ひき など）は文にもカードにも入れない。副題は年が明けてから送っても合うように年の数字で言う
  const text = `🐧 ${RECAP.year} ことしのペンギン\n${[[d.clear, `クリアした面 ${d.clear}`], [d.stars, `あつめた★ ${d.stars}`], [d.streak, `さいこう連続 🔥${d.streak}日`], [d.fish, `とったさかな ${d.fish}ひき`]].filter(x => x[0]).map(x => x[1]).join('・')}`.trim();
  const r = await Line.shareAnywhere(text, '', {
    image: 'recap', title: `${RECAP.year} ことしのペンギン`, sub: `${RECAP.year}年も たくさん おうちに帰ったよ！`,
    rows: [...(d.clear ? [['クリアした面', `${d.clear}面`]] : []), ...(d.stars ? [['あつめた★', `${d.stars}`]] : []), ...(d.streak ? [['さいこう連続', `🔥${d.streak}日`]] : []), ...(d.fish ? [['とったさかな', `${d.fish}ひき`]] : []), ...(d.hard ? [['手こずった面', `STAGE ${d.hard.n}`]] : [])],
  });
  if (r === 'copied') { $('rcShare').textContent = 'コピーしたよ！'; setTimeout(() => { $('rcShare').textContent = 'LINEでシェア'; }, 1500); }
};

// ---------- 期間限定イベント（P17 クリスマス・P35 お正月）----------
// イベントはデータで定義する（期間・面のファイル・ごほうび・見た目）。次のイベントはここに1行足し、stages/<key>.json を置くだけ。
// 期間中（JST）だけタイトルに入口。?event=<key> でいつでも確認できる。特別面5面。
// 5面ぜんぶクリアで限定の着せかえ（コインでは買えない・期間が終わっても残る）。進み具合は save[key] = {面id: ★}。
// 面には st.ev（イベントのkey）と st.evn（1〜5）が付く。
const EVENTS = [
  { key: 'xmas', from: '20261220', to: '20261225', title: 'ペンギンのクリスマス', until: '12/25まで', icon: () => A.snow(), wear: 'antlers', tag: 'XMAS', mark: '🎄', limited: 'クリスマス限定' },
  { key: 'newyear', from: '20261231', to: '20270107', title: 'ペンギンのおしょうがつ', until: '1/7まで', icon: () => A.hinode(), wear: 'mochi', tag: 'おしょうがつ', mark: '🎍', limited: 'おしょうがつ限定' },
  // P51（デザイン v33）: 入口は汎用の button.evb[data-ev]。アイコン関数が無ければ文字だけ
  { key: 'setsubun', from: '20270201', to: '20270203', title: 'ペンギンのせつぶん', until: '2/3まで', icon: () => A.masu?.() || '', wear: 'oni', tag: 'せつぶん', mark: '👹', limited: 'せつぶん限定' },
  { key: 'valentine', from: '20270210', to: '20270214', title: 'ペンギンのバレンタイン', until: '2/14まで', icon: () => A.chocoBar?.() || '', wear: 'choco', tag: 'バレンタイン', mark: '🍫', limited: 'バレンタイン限定' },
  // P56（デザイン v37・データ hina/white）
  { key: 'hina', from: '20270301', to: '20270303', title: 'ペンギンのひなまつり', until: '3/3まで', icon: () => A.bonbori?.() || '', wear: 'eboshi', tag: 'ひなまつり', mark: '🎎', limited: 'ひなまつり限定' },
  { key: 'white', from: '20270312', to: '20270314', title: 'ペンギンのホワイトデー', until: '3/14まで', icon: () => A.candy?.() || '', wear: 'usamimi', tag: 'ホワイトデー', mark: '🍬', limited: 'ホワイトデー限定' },
];
const EV = Object.fromEntries(EVENTS.map(ev => [ev.key, ev]));
const evOn = ev => params.get('event') === ev.key || (D.jstDate() >= ev.from && D.jstDate() <= ev.to);
const evNow = () => EVENTS.find(evOn) || null; // いま開いているイベント（タイトルの背景にも使う）
const evSave = ev => save[ev.key] || (save[ev.key] = {});
const EVSTAGES = {};
const loadEvent = ev => EVSTAGES[ev.key] ? Promise.resolve(EVSTAGES[ev.key]) : fetch(`stages/${ev.key}.json`).then(r => r.json()).then(d => (EVSTAGES[ev.key] = d.stages.map((st, k) => ({ ...st, ev: ev.key, evn: k + 1 }))));
const evDone = ev => (EVSTAGES[ev.key] || []).filter(st => evSave(ev)[st.id]).length;
const evBtn = ev => $(ev.key); // 入口ボタンの id はイベントの key
function drawEvents() {
  for (const ev of EVENTS) {
    const b = evBtn(ev); if (!b) continue;
    b.hidden = !evOn(ev) || (mainClear() < 3 && !DEV && !params.has('event') && !Object.keys(evSave(ev)).length); // P86 はじめての人は「あそぶ」を先に。3面クリアから出す
    if (b.hidden) continue;
    const n = EVSTAGES[ev.key] ? evDone(ev) : Object.keys(evSave(ev)).length;
    b.innerHTML = `<span class="xf">${ev.icon()}</span><b>${ev.title.replace('ペンギンの', 'ペンギンの<wbr>')}</b><span class="xp">${n >= 5 ? 'クリア！' : `${n}/5`}</span><small>${ev.until}</small>`;
    b.classList.toggle('done', n >= 5);
  }
  requestAnimationFrame(titleFade);
}
async function startEvent(ev, k) {
  const list = await loadEvent(ev);
  if (k == null) { k = list.findIndex(st => !evSave(ev)[st.id]); if (k < 0) k = 0; }
  start(-1, list[k]);
}
for (const ev of EVENTS) if (evBtn(ev)) evBtn(ev).onclick = () => startEvent(ev);
const loadOpenEvents = () => Promise.all(EVENTS.filter(evOn).map(loadEvent)).then(drawEvents);
// P35 お年玉: 1/1〜1/3（JST）に起動した人に1回だけ +30コイン（?event=newyear でも確認できる）
let otoshiNow = false; // この起動でお年玉を渡した
const otoshiDue = () => { const t = D.jstDate(); return otoshiNow || (t.slice(4) >= '0101' && t.slice(4) <= '0103' && save.otoshi !== t.slice(0, 4)); }; // この起動でお年玉が出るか（渡す前でも後でも同じ答え）
function otoshidama() {
  const t = D.jstDate(), y = t.slice(0, 4);
  const real = t.slice(4) >= '0101' && t.slice(4) <= '0103', check = params.get('event') === 'newyear';
  if (!real && !check) return;
  if (real) { if (save.otoshi === y || (!mainClear() && !dailyEver())) return; /* はじめての人には、1面クリアしてから（まだ何のコインかわからない） */  save.otoshi = y; otoshiNow = true; addCoins(30, 'otoshidama'); persist(); } // ?event=newyear（期間外）は帯の見た目だけ確認（コインは渡さない）
  toastQ.push({ ny: true, head: 'お年玉', name: 'あけましておめでとう！', coin: 30 }); setTimeout(nextToast, 500);
}

// ---------- エンドレス「どこまでもペンギン」（P11）----------
// 30面クリアで解放。生成器で面を出し続け、だんだん難しく。何面つづけてクリアしたかの自己ベストを残す。
// ヒントは1面1回だけ（券は使わない）。次の面は遊んでいる間に裏で作っておく。
// ライフ🐧×3: 落ちる（海・穴）か「最初から」で1つへる。「戻す」ではへらない（落ちたあと戻してもライフは戻らない）。
// 0 になるか「おわる」で終了し、そのときだけ結果画面を出す（途中の面では出さずに次へ進む）。
const endlessOpen = () => DEV || starsOf(STAGES[29] || {}) > 0;
const LIVES = 3;
let run = null; // { k: 今の面番号(0から), next: Promise<stage>, lives, over }
// P40 きょうのコース: 日付と面番号から種を作るので、同じ日ならだれでも同じ面が同じ順で出る。記録は save.course（その日のさいこう）に別で残す
const courseSeed = (ymd, k) => Math.floor(D.rngOf(+ymd * 131 + k * 7919 + 3)() * 1e9);
const courseBest = () => save.course?.d === D.jstDate() ? save.course.best || 0 : 0;
function endlessOf(k) {
  const seed = run?.course ? courseSeed(run.course, k) : Math.floor(Math.random() * 1e9), ext = !run?.course || run.course >= D.ENDLESS_FROM; // P55 矢印・ワープも出る
  const light = !run?.course || run.course >= D.ENDLESS_LIGHT_FROM; // 矢印・ひびの面は3匹（その日より前のコースは今までの盤面のまま）
  // ヒント用の Worker をふさがないよう、使い捨ての Worker で作る（次の面づくりの間もヒントがすぐ返る）
  return stageAside({ kind: 'endless', k, seed, ext, light }, () => D.endlessStage(k, seed, ext, light));
}
async function startEndless(k = 0, course = null) {
  const b = $('endless'); b.disabled = true; b.classList.add('wait');
  if (k === 0) { run = { k: 0, course, lives: LIVES, over: false, best0: course ? courseBest() : save.endless.best || 0 }; run.next = endlessOf(0); }
  // クリアしたのに次の面がまだできていないときは、盤の上に1行出す（できたら消す）
  const me = run; // この回の印。面を待っている間に「おわる」や「もう一度」があったら、あとからできた古い面は出さない
  const tm = k > 0 ? setTimeout(() => { if (run === me && !run.over && !$('game').hidden) { hintMsg('つぎの面を よういしているよ…', true); boardEl.querySelector('.hintmsg.top')?.classList.add('nextwait'); } }, 300) : 0;
  const st = await me.next;
  clearTimeout(tm);
  if (run !== me) return; // 新しい回がもう始まっている（ボタンや「よういしているよ」は新しい回のもの）
  boardEl.querySelector('.hintmsg.nextwait')?.remove();
  b.disabled = false; b.classList.remove('wait');
  if (me.over) return; // 待っている間に おわった（結果の画面・ホーム）: つぎの面は始めない
  run.k = k; run.next = endlessOf(k + 1); // 次の面を先に作っておく
  start(-1, st);
}
// old: リンクの日付がすぎていて、どこまでもペンギンがまだ開いていない人（企画係: ランダムには入れない）
function openEMode(old = false) {
  const t = D.jstDate(), cb = courseBest(), played = save.course?.d === t, rb = save.endless.best || 0;
  $('eMode').querySelector('h2').textContent = old ? 'そのコースはおわったよ' : 'どこまでもペンギン';
  $('eRandBtn').style.display = old ? 'none' : ''; // button.emb は display:flex なので hidden では消えない
  $('eModeClose').textContent = old ? 'ホームへ' : 'とじる';
  $('eCourseBtn').innerHTML = `<i>${A.calIcon(+t.slice(6))}</i><span><b>${old ? 'きょうのコースへ' : 'きょうのコース'}</b><small>みんな同じ面・${D.label(t)}</small></span>${played && cb ? `<em>きょう ${cb}面</em>` : ''}`;
  $('eCourseBtn').classList.toggle('new', !played);
  $('eRandBtn').innerHTML = `<i>🎲</i><span><b>いつものランダム</b><small>毎回ちがう面</small></span>${rb ? `<em>さいこう ${rb}面</em>` : ''}`;
  $('eMode').hidden = false;
}
$('endless').onclick = () => openEMode();
$('eModeClose').onclick = () => { $('eMode').hidden = true; };
$('eCourseBtn').onclick = () => { $('eMode').hidden = true; startEndless(0, D.jstDate()); };
$('eRandBtn').onclick = () => { $('eMode').hidden = true; startEndless(0); };

$('play').onclick = () => { if (!STAGES.length) { if (loadFail) location.reload(); return; } const n = nextStage(), g = gateGo(); n >= 0 ? start(n) : g >= 0 ? start(g) : show('select'); }; // ★が足りないときは、★をふやしやすい面をすぐ始める
$('pick').onclick = () => {
  show('select');
  const n = nextStage();
  const b = n >= 0 && $('stages').querySelector(`button[data-i="${n}"]`);
  if (b) { seeStage(b); chOfScroll(); }
};
// 面のボタンを真ん中に見せる。章のカードが上で途中まで隠れるなら、面が見えるかぎりカードの頭までもどす（P77 カードが高くなったため）
function seeStage(b) {
  b.scrollIntoView({ block: 'center' });
  let card = b.previousElementSibling; while (card && !card.classList.contains('chcard')) card = card.previousElementSibling;
  if (!card) return;
  const S = $('stages'), sr = S.getBoundingClientRect(), cr = card.getBoundingClientRect(), br = b.getBoundingClientRect();
  if (cr.top < sr.top && br.bottom - cr.top + 8 <= S.clientHeight) S.scrollTop -= sr.top - cr.top + 4;
}
$('selBack').onclick = () => show('title');
// このアプリについて
$('aboutBtn').onclick = () => {
  $('aboutVer').textContent = 'バージョン ' + $('ver').textContent;
  show('about');
};
$('aboutBack').onclick = () => show('title');
// プライバシーポリシー・利用規約（文は js/policy.js）
function openLegal(k) {
  const d = LEGAL[k];
  $('legalBar').textContent = d.bar;
  $('legalDoc').innerHTML = (DEV && operatorMissing() ? '<p class="opwarn">⚠ OPERATOR未記入（js/config.js）。審査の前に運営者名と問い合わせ先を入れてください</p>' : '') + `<h1>${d.title}</h1>` + d.html();
  show('legal'); $('legalDoc').scrollTop = 0;
}
$('about').addEventListener('click', e => { const b = e.target.closest('[data-legal]'); if (b) openLegal(b.dataset.legal); });
$('legalBack').onclick = () => show('about');
// P48 ≡ はメニュー（つづける／ずかん／もどる）。開いている間はタイマーを止める。
const justWon = () => !!s && E.won(s) && !demo; // クリアが決まったあと（クリア画面が出るまでの間も）は、もどす・さいしょから・家・≡ を受けつけない
const leaveGame = () => { if (CUR?.sneak) return show('select'); if (CUR?.practice) return openZukan(prFrom); if (CUR?.endless) return endlessOver(); show(STAGES.length === 1 || CUR?.daily || CUR?.ev || CUR?.moved ? 'title' : 'select'); };
let menuClock = false;
$('gBack').onclick = () => {
  if (busy || justWon()) return;
  if (demo) return leaveGame(); // 最短の手順の再生中はそのまま戻る
  menuClock = clock.on; pauseClock();
  $('gmLeave').textContent = CUR?.sneak ? 'やめる' : CUR?.practice ? 'れんしゅうをやめる' : CUR?.endless ? 'おわる' : STAGES.length === 1 || CUR?.daily || CUR?.ev || CUR?.moved ? 'タイトルへ' : 'えらぶ';
  $('gmLeave').hidden = $('gmLeave').textContent === 'タイトルへ'; // ホームへ と同じなので出さない
  $('gmHome').hidden = !!CUR?.endless; // どこまでもペンギンは「おわる」で記録を出してから
  $('gMenu').hidden = false;
};
const menuBack = () => { $('gMenu').hidden = true; if (menuClock && !E.won(s)) { menuClock = false; startClock(); } };
$('gmGo').onclick = menuBack;
$('gmLeave').onclick = () => { $('gMenu').hidden = true; menuClock = false; leaveGame(); };
$('gmHome').onclick = () => { $('gMenu').hidden = true; menuClock = false; show('title'); }; // 第5期: ゲーム中からホームへ
// ゲーム画面の家のボタン（いつも見える）。押すと「ホームにもどる？」→ はい でタイトルへ（デザイン v47）。開いている間はタイマーを止める
$('gHome').innerHTML = A.houseIcon();
$('ghArt').innerHTML = A.goHomeArt() + `<span class="ghp">${A.penguin('b')}</span>`;
let ghClock = false;
$('gHome').onclick = () => {
  if (busy || justWon()) return;
  if (demo) return show('title'); // 最短の手順の再生中はそのまま
  if (!s.moves && !hintCount && !CUR?.endless && !CUR?.moved && !CUR?.sneak && !CUR?.ev && !CUR?.from) return show('title'); // まだ1手も動かしていない（ヒントも使っていない）ふつうの面は、なくすものがないので聞かない。どこまでも・岩がうごいた面・ちょい見せ・イベント面・ともだちの問題は今までどおり聞く
  ghClock = clock.on; pauseClock();
  $('ghSub').textContent = CUR?.endless ? 'ここまでの記録で おわりになるよ' : CUR?.daily ? 'あとで また ちょうせんできるよ' : 'いまの面は、さいしょからになるよ';
  $('goHomeAsk').hidden = false;
};
// クリア画面でも、上に見えている 家・音 のボタンは押せる（クリア画面の透明な所がかぶさっているので、押した場所で見分ける）
$('over').addEventListener('click', e => {
  if (e.target !== e.currentTarget) return;
  const hit = id => { const r = $(id).getBoundingClientRect(); return r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  if (hit('gSnd')) $('gSnd').click(); else if (hit('gHome')) { Snd.play('tap'); show('title'); }
});
const ghClose = () => { $('goHomeAsk').hidden = true; if (ghClock && !E.won(s)) startClock(); ghClock = false; };
$('ghNo').onclick = ghClose;
$('goHomeAsk').onclick = e => { if (e.target === e.currentTarget) ghClose(); }; // カードの外
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('goHomeAsk').hidden) ghClose(); });
$('ghYes').onclick = () => { $('goHomeAsk').hidden = true; ghClock = false; if (CUR?.endless && run) { endlessOver(); return; } show('title'); };
$('gmZk').onclick = () => { $('gMenu').hidden = true; openZukan('game'); };
$('quit').onclick = () => { if (!busy && CUR?.endless) endlessOver(); };
function drawLives() {
  const on = !!CUR?.endless && !!run;
  $('lives').hidden = !on; $('quit').hidden = !on; $('game').classList.toggle('endless', on);
  if (!on) return;
  $('lives').setAttribute('aria-label', `のこり${run.lives}`);
  $('lives').innerHTML = ['r', 'b', 'y'].map((c, i) => `<i class="lf${i >= run.lives ? ' lost' : ''}">${A.penguin(c)}</i>`).join('');
}
// ライフを1つへらす。0 になったら true（呼んだ側で結果画面へ）。
function loseLife() {
  if (!run || run.over || run.lives <= 0) return false;
  run.lives--;
  const lf = $('lives').children[run.lives];
  lf?.classList.add('lose'); setTimeout(() => lf?.classList.add('lost'), 600);
  boardEl.classList.remove('ouch'); void boardEl.offsetWidth; boardEl.classList.add('ouch'); setTimeout(() => boardEl.classList.remove('ouch'), 400);
  $('lives').setAttribute('aria-label', `のこり${run.lives}`);
  return run.lives === 0;
}
// P55 エンドレス・P53 デイリーで矢印・ワープが「はじめて」出た面だけ、帯でルールを1行（デザイン v36。両方なら矢印だけ。save.seen に1回ずつ記録）
// 本編の第9章・第10章で出会っていれば「はじめて」ではない
function endlessFirst(st) {
  const m = st.map.join(''), seen = { arrow: STAGES.slice(80, 90).some(starsOf), warp: STAGES.slice(90, 100).some(starsOf), ...(save.seen || {}) };
  if (/[\^v<>]/.test(m) && !seen.arrow) return { k: 'arrow', html: `<b class="fst">はじめて！</b>やじるしの氷にのると、<wbr>その向きに曲がるよ<span class="cks">${A.turn('^')}${A.turn('>')}</span>` };
  if (/[opq]/.test(m) && !seen.warp) return { k: 'warp', html: `<b class="fst">はじめて！</b>同じ色のあなは<wbr>つながってるよ<span class="cks">${A.warp('o')}${A.warp('o')}</span>` };
  return null;
}
function endlessTip(st) {
  const c = run?.course, b = c ? courseBest() : save.endless.best || 0, w = c ? 'きょうのさいこう' : 'さいこう';
  if (st.endless > 1) return `いま ${st.endless - 1}面つづけてクリア・${w} ${b}面`;
  return c ? `📅 きょうのコース：みんな同じ面だよ${b ? `・${w} ${b}面` : ''}` : `どこまでつづけられるかな？${b ? `${w} ${b}面` : ''}`;
}
// エンドレスの終わり: 結果画面を1回だけ
// エンドレスの記録だけ残して終わりにする（結果画面は出さない）。れんしゅう（P58）に移るときもこれを通す
function endlessSave() {
  run.over = true; queue = []; stopClock();
  const got = CUR.endless - (s && E.won(s) ? 0 : 1), best = got > run.best0, course = run.course; // 次の面を待っている間に おわったら、いまクリアした面も数える
  let first = false;
  if (course) {
    // P63 日付ごとの記録 save.courseLog {日付: その日のさいこう}（端末内だけ、30日分）。前の版の save.course も引きつぐ
    const log = save.courseLog ||= {};
    if (save.course?.d && save.course.best && !log[save.course.d]) log[save.course.d] = save.course.best;
    const todayBefore = log[course] || 0;
    first = !Object.keys(log).some(d => d !== course) && (save.courseMax || 0) <= todayBefore; // ほかの日に遊んだあとがない
    if (save.course?.d !== course) save.course = { d: course, best: 0 }; if (got > save.course.best) save.course.best = got; save.courseMax = Math.max(save.courseMax || 0, got);
    log[course] = Math.max(todayBefore, got);
    for (const d of Object.keys(log).sort().slice(0, -30)) delete log[d];
    persist();
  }
  else if (got > (save.endless.best || 0)) { save.endless.best = got; persist(); }
  setTimeout(checkBadges, 900);
  return { got, best, course, first, top: course ? save.course.best : save.endless.best };
}
function endlessOver() {
  if (!run || run.over) return;
  const { got, best, course, first, top } = endlessSave();
  const o = $('over');
  o.classList.remove('all'); o.classList.add('endless');
  o.querySelectorAll('.conf').forEach(c => c.remove());
  o.querySelector('h2').textContent = run.lives ? 'おつかれさま！' : 'ライフがなくなった！';
  $('eN').textContent = got;
  $('eNew').hidden = !best || !got;
  $('eNew').textContent = course ? 'きょうのさいこう！' : 'さいこう記録！';
  $('eBest').hidden = !$('eNew').hidden || !!course; $('eBest').textContent = `さいこう ${top}面`;
  $('eCmp').hidden = !course; // P63 きょうのコース: きのう → きょう と、これまでのさいこう
  if (course) { const y = save.courseLog?.[D.prevDay(course)];
    $('eCmp').innerHTML = `<span>${first ? 'きょうが はじめて！' : y != null ? `きのう ${y}面 → きょう <b>${top}面</b>` : `きょう <b>${top}面</b>`}</span><span>さいこう ${save.courseMax || top}面</span>`; }
  $('eCourse').hidden = !course; if (course) $('eCourse').innerHTML = `${A.calIcon(+course.slice(6))}きょうのコース ${D.label(course)}`;
  const go1 = VIA_LINK && !endlessOpen() && !!STAGES[0] && !starsOf(STAGES[0]); // P29 と同じ: まだ開いていない人がリンクから来たら1面へ
  for (const id of ['getb', 'oTicket', 'oVs', 'oStreak', 'oBest', 'oNx']) $(id).hidden = true;
  $('oRank').textContent = '';
  $('oNext').hidden = false; $('oNext').dataset.go1 = go1 ? '1' : '';
  $('oNext').textContent = go1 ? '1面からあそぶ' : 'もう一度'; $('oNext').classList.toggle('long', go1);
  $('oRetry').hidden = false; $('oRetry').textContent = 'もどる';
  $('oSel').hidden = true;
  $('oShare').hidden = false; $('oShare').textContent = Line.canShare() ? 'LINEでじまんする' : '結果をシェア';
  const text = course ? `🐧きょうのコース ${D.label(course)} ${got}面までいった！ おなじコースで勝負しよう` : `🐧どこまでもペンギン ${got}面までいった！${best && got ? ' さいこう記録！' : ''} 🏆さいこう${save.endless.best}面`;
  $('oShare').onclick = async () => {
    Mx.track('share', { kind: 'endless' });
    const r = await Line.shareAnywhere(text, course ? `?course=${course}` : '', course
      ? { image: 'endless', title: `きょうのコース ${got}面までいった！`, sub: `📅 ${D.label(course)} みんな同じ面`, rows: [['きろく', `${got}面`], ['きょうのさいこう', `${top}面`]] }
      : { image: 'endless', title: `どこまでもペンギン ${got}面までいった！`, sub: best && got ? 'さいこう記録！' : `さいこう ${save.endless.best}面`, rows: [['きろく', `${got}面`], ['さいこう', `${save.endless.best}面`]] });
    if (r === 'copied') { const t = $('oShare').textContent; $('oShare').textContent = 'コピーしたよ！'; setTimeout(() => { $('oShare').textContent = t; }, 1500); }
  };
  o.hidden = false;
  boardEl.querySelector('.hintmsg.nextwait')?.remove(); // 「つぎの面を よういしているよ…」を結果のうしろに残さない
  fitCard();
  for (const a of $('band').getAnimations()) a.finish();
  $('game').classList.add('won'); // 結果の後ろで押せない ≡ を見せない（次を始めると dropBoard が外す）
  $('game').classList.toggle('covered', $('game').getBoundingClientRect().bottom - o.querySelector('.card').offsetHeight < $('band').getBoundingClientRect().bottom + 6); // 低い画面: 結果カードが帯の字を半分かくさない
  Snd.play(best && got ? 'best' : 'clear'); Snd.duck(true);
}

// ---------- 章（10面ごと）と着せかえ ----------
const CHAPTERS = ['こおりのはら', 'ゆきやま', 'うみのきわ', 'ひびわれこおり', 'さかなのうみ', 'こどもペンギン', 'ごちゃまぜ', 'おやこでつるつる', 'くるくるこおり', 'ワープのあな',
  // 第11〜30章（デザイン v48 正式名。詩 CH_POEM の言葉からとった）
  'しずかなみずうみ', 'やじるしのうみ', 'ひびのトンネル', 'はねるさかな', 'くるくるワープ', 'いわのめいろ', 'うみべのワープ', 'われるやじるし', 'よにんでしゅっぱつ', 'ここまでぜんぶ',
  'ふかいあおいうみ', 'やじるしだらけ', 'ワープのちえくらべ', 'くるりんさかな', 'ふたつのワープ', 'みわたすかぎり', 'うずまきのうみ', 'われそうなみち', 'よにんのうみべ', 'みんなのおうち'];
const chapOf = i => Math.min(CHAPTERS.length, Math.floor(i / 10) + 1);
const setCh = n => { document.getElementById('app').dataset.ch = n; Snd.style(n); }; // 背景と BGM（P31）は章で変わる
// P38 計測で使う面の呼び名（マップや名前は送らない）
const mKind = st => st.daily ? 'daily' : st.endless ? 'endless' : st.ev ? 'event' : st.from ? 'friend' : st.moved ? 'moved' : st.id === 'custom' ? 'custom' : 'main';
const mSt = st => st.daily ? 'daily' : st.endless ? 'e' + st.endless : st.from ? 'friend' : st.id || 'custom';
const mPlay = () => CUR && s ? { st: mSt(CUR), kind: mKind(CUR), moves: s.moves, opt: s.opt, sec: Math.round(elapsed() / 1000), hints: hintCount } : {};
function mQuit() { if (CUR && s && !demo && !CUR.practice && !$('game').hidden && !E.won(s)) Mx.track('quit', mPlay()); }
const miss3 = c => STAGES.slice((c - 1) * 10, c * 10).filter((st, k) => unlocked((c - 1) * 10 + k) && starsOf(st) < 3).length; // P75 章の中で★3まだの面（遊べる面だけ）
const chapStars = c => STAGES.slice((c - 1) * 10, c * 10).reduce((a, st) => a + starsOf(st), 0);
// ---------- さかなコイン（P15）----------
// save.coins = { free, paid }。使うときは free から。paid は課金用の口だけ（いまは常に 0）。
const coinsNow = () => (save.coins.free || 0) + (save.coins.paid || 0);
function addCoins(n, why = '') { if (n > 0) { save.coins.free = (save.coins.free || 0) + n; persist(); drawCoins(true); Mx.track('coin', { n, why, src: 'free' }); } }
function spendCoins(n) {
  if (coinsNow() < n) return false;
  const f = Math.min(save.coins.free || 0, n); save.coins.free -= f; save.coins.paid = (save.coins.paid || 0) - (n - f);
  persist(); drawCoins(); return true;
}
function drawCoins(up) {
  for (const id of ['tCoin', 'sCoin', 'shCoin']) {
    const e = $(id); if (!e) continue;
    e.innerHTML = `${A.coin()}<b>${coinsNow()}</b>`;
    if (up) { e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); }
  }
  $('tCoin').hidden = !coinsNow() && !Object.keys(save.own).length;
}

// 着せかえ: マフラーは「こおりのはらで★20こ」、ほかはさかなコインと交換（P16）。つけられるのは1つ。
const WEARS = [
  { id: 'muffler', name: 'マフラー', need: () => chapStars(1) >= 20, how: '★20でゲット' },
  { id: 'hat', name: 'ニットぼう', price: 30 },
  { id: 'ribbon', name: 'リボン', price: 50 },
  { id: 'glasses', name: 'まるめがね', price: 80 },
  { id: 'santa', name: 'サンタぼうし', price: 120 },
  { id: 'cape', name: 'マント', price: 150 },
  { id: 'phones', name: 'ヘッドホン', price: 180 },
  { id: 'crown', name: 'おうかん', price: 200 },
  { id: 'helmet', name: 'うちゅうヘルメット', price: 200 }, // P50 第10章といっしょに（ビジネス係 200コイン）
  // P79 4章ごと（その章をクリアするとお店に出る）。ビジネス係 各150
  { id: 'sakana', name: 'さかなのぼうし', price: 150, after: 14 }, { id: 'korikan', name: 'こおりのかんむり', price: 150, after: 18 },
  { id: 'tanken', name: 'たんけんぼうし', price: 150, after: 22 }, { id: 'aurora', name: 'オーロラのマフラー', price: 150, after: 26 },
  { id: 'hachimaki', name: 'きんのはちまき', price: 150, after: 30 },
  { id: 'kaban', name: 'ゆうびんかばん', need: () => !!save.own.kaban, how: 'べつの日にあそびにくると、てがみといっしょにとどくよ' }, // P82 遊べばもらえる（買えない・期限なし）
  { id: 'yane', name: 'おうちぼうし', need: () => !!save.own.yane, how: 'ホーム画面のアイコンからひらくともらえるよ', hs: true }, // P80 遊べばもらえる（買えない）
  { id: 'antlers', name: 'トナカイのつの', need: () => !!save.own.antlers, how: 'クリスマスの5面を12/25までにクリアするともらえるよ', ev: 'xmas' }, // 限定（買えない）
  { id: 'mochi', name: 'おもちぼうし', need: () => !!save.own.mochi, how: 'おしょうがつの5面を1/7までにクリアするともらえるよ', ev: 'newyear' }, // P35 限定（買えない）
  { id: 'oni', name: 'おにのつの', need: () => !!save.own.oni, how: 'せつぶんの5面を2/3までにクリアするともらえるよ', ev: 'setsubun' }, // P51 遊べばもらえる（買えない）
  { id: 'choco', name: 'チョコリボン', need: () => !!save.own.choco, how: 'バレンタインの5面を2/14までにクリアするともらえるよ', ev: 'valentine' }, // P51
  { id: 'eboshi', name: 'えぼし', need: () => !!save.own.eboshi, how: 'ひなまつりの5面を3/3までにクリアするともらえるよ', ev: 'hina' }, // P56
  { id: 'usamimi', name: 'しろうさみみ', need: () => !!save.own.usamimi, how: 'ホワイトデーの5面を3/14までにクリアするともらえるよ', ev: 'white' }, // P56
].filter(w => A.hasWear(w.id)); // 絵がまだない着せかえは出さない
const TICKET_PRICE = 20, TICKET_DAY = 3; // ヒント券1枚 = さかなコイン20、交換は1日3枚まで（JST）
const tkToday = () => save.tkx?.d === D.jstDate() ? save.tkx.n : 0;
const owns = w => w.price ? !!save.own[w.id] : w.need();
// P25 週替わりの色違い（id は '品@色'）。買ったものはずっと持てる。値段はもとの品で決まる
const WPRICE = { muffler: 80, hat: 80, ribbon: 100, glasses: 120, santa: 130, cape: 130, phones: 130, crown: 150 };
const WNAMES = Object.fromEntries(WEARS.map(w => [w.id, w.name]));
const isVar = id => String(id).includes('@');
const ownsId = id => isVar(id) ? !!save.own[id] : !!WEARS.find(w => w.id === id && owns(w));
const wearLabel = id => isVar(id) ? A.wearName(id, WNAMES) : WEARS.find(w => w.id === id)?.name || '';
const WEEK = 7 * 864e5, WEEK0 = Date.UTC(2026, 11, 20, 15); // 2026-12-21(月) 0:00 JST
function weekNow(now = Date.now()) { // { n: 0..15, left: 月曜0:00 JST までの日数（当日を含めて切り上げ） }
  // 12/21 より前は1週目、12/21(月) 0:00 から2週目…（毎週月曜に切り替え）
  const k = Math.max(-1, Math.floor((now - WEEK0) / WEEK)), left = Math.ceil((WEEK0 + (k + 1) * WEEK - now) / 864e5);
  const q = params.get('week'); // 開発用 ?dev=1&week=N（1〜16）
  return { n: DEV && q ? ((+q - 1) % 16 + 16) % 16 : (k + 1) % 16, left };
}
// P24 おうちの見た目（色つきマット・マーク・屋根の色はどれも同じ）
// P79 第14・18・22・26・30章のあとに1軒ずつ（ビジネス係 各300）
const HOMES = [{ id: 'kamakura', name: 'かまくら', price: 300 }, { id: 'log', name: 'ログハウス', price: 400 }, { id: 'castle', name: 'おしろ', price: 500 }, { id: 'umi', name: 'うみのいえ', price: 300, after: 14 }, { id: 'koritou', name: 'こおりのとう', price: 300, after: 18 }, { id: 'tent', name: 'テント', price: 300, after: 22 }, { id: 'hoshi', name: 'ほしぞらのいえ', price: 300, after: 26 }, { id: 'toudai', name: 'とうだい', price: 300, after: 30 }];
const afterOk = w => !w.after || DEV || !!save.own[w.id] || !!STAGES[w.after * 10 - 1] && starsOf(STAGES[w.after * 10 - 1]) > 0; // P79 その章をクリアしたらお店に出る
const applyHome = () => { A.HOME.now = save.home && save.own[save.home] ? save.home : null; };
function applyWear() {
  applyHome();
  A.WEAR.now = save.wear && ownsId(save.wear) ? save.wear : null;
  $('hero').innerHTML = ['r', 'b', 'y', 'g'].map(c => `<div>${A.penguin(c)}</div>`).join('');
}
const wearOk = () => WEARS[0].need();
const penguinWith = (c, id) => { const keep = A.WEAR.now; A.WEAR.now = id; const h = A.penguin(c); A.WEAR.now = keep; return h; };
// ---------- ★で完成していくドット絵（js/pics.js。オーナー 2026-12-27）----------
const starSum = () => STAGES.reduce((a, x) => a + starsOf(x), 0);
// ホームのカード。前にホームで見たあとに増えた★のかけらは、ぽんぽんと埋まる動きで見せる（save.picSeen = 前に見た★の合計）
let picDrawn = -1;
function drawPicCard() {
  const c = $('picCard'), first = isFirst();
  c.classList.toggle('demo', first);
  if (first) {
    if (picDrawn === -2) return;
    picDrawn = -2;
    c.setAttribute('aria-label', 'あそぶ');
    c.innerHTML = `<span class="hd">${'#'.repeat(10).split('').map((_, k) => `<span class="cell${k === 4 || k === 6 ? ' rock' : ''}"${k === 8 ? ' data-c="g"' : ''}>${k === 4 || k === 6 ? '<i></i>' : k === 8 ? A.home('g') : ''}</span>`).join('')}<span class="hdp">${A.penguin('g')}</span></span>`;
    return;
  }
  c.removeAttribute('aria-label');
  const total = starSum(), P = Pic.PICS.length;
  if (total === picDrawn) return;
  picDrawn = total;
  const { i, have, done } = Pic.at(total), was = Pic.at(Math.min(save.picSeen ?? total, total)), all = i >= P, t = Pic.titleAt(done);
  const pic = all ? Pic.svg(P - 1) : Pic.svg(i, have, { from: was.i === i ? was.have : 0, next: true });
  $('picCard').innerHTML = `<span class="pf">${pic}</span><span class="pt">`
    + (t ? `<span class="ptitle ${t.tier}">${t.name}</span>` : `<small>${total ? `${i + 1}まいめの絵` : '★を あつめると'}</small>`)
    + (all ? '<b><span class="nw">絵が ぜんぶ</span> <span class="nw">かんせい！</span></b>' : total ? `<b><span class="nw">かんせいまで</span> <span class="nw">あと<em>★${Pic.PICS[i].need - have}</em></span></b>` : '<b><span class="nw">絵が</span> <span class="nw">できあがるよ</span></b>')
    + `<i class="pbar"><i style="width:${all ? 100 : Math.round(have * 100 / Pic.PICS[i].need)}%"></i></i>`
    + `<small class="pfoot"><span>★${total}/${STAGES.length * 3}</span><span>できた絵 ${done}/${P}</span></small></span>`;
  if (save.picSeen !== total) { save.picSeen = total; persist(); }
}
$('picCard').onclick = () => { if (isFirst()) $('play').click(); else show('badges'); };
// はじめての人はお手本をまねて指をすべらせる。すべらせても始める
let pcDown = null;
$('picCard').addEventListener('pointerdown', e => { pcDown = isFirst() ? { x: e.clientX, y: e.clientY } : null; });
addEventListener('pointerup', e => { const d = pcDown; pcDown = null; if (d && !$('title').hidden && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 12) $('play').click(); });
addEventListener('pointercancel', () => { pcDown = null; });
// クリア画面の1行: 増えた★で絵のかけらが埋まるようす。完成したらお祝い（10面をこえたら全画面の演出も。はじめのうちは「つぎへ」を止めない）
function drawOPic(up) {
  const total = starSum(), now = Pic.at(total), was = Pic.at(total - up), made = now.done > was.done;
  $('oPic').hidden = up <= 0;
  if (up <= 0) return;
  const i = was.i, p = Pic.PICS[i];
  $('oPic').classList.toggle('made', made);
  $('oPic').innerHTML = `<span class="pf">${Pic.svg(i, made ? p.need : now.have, { from: was.have, next: !made })}</span><span>${made ? `<b>「${p.name}」</b><br><span class="nw">の絵が かんせい！</span>` : `<small>${i + 1}まいめの絵</small><br><span class="nw">かんせいまで あと<b>★${p.need - now.have}</b></span>`}</span>`;
  if (!made || mainClear() <= 10) return;
  cfxQ.push({ pic: i, name: p.name, head: `${i + 1}まいめの絵が かんせい！` });
  const t = Pic.TITLES.find(t => t.n === now.done);
  if (t) cfxQ.push({ title: t, pic: i, icon: '🎨', tier: t.tier, name: t.name, head: `絵が ${t.n}まい！ あたらしい しょうごう` });
}
function drawTitleGoal() {
  const w = WEARS[0], ok = w.need();
  $('ward').hidden = !ok && !coinsNow() && !Object.keys(save.own).length; // ショップの入り口
  $('ward').innerHTML = A.wearIcon(A.WEAR.now || w.id);
  $('ward').classList.toggle('new', !!save.wearNew);
}
function toggleWear(id) { save.wear = A.WEAR.now === id ? null : id; save.wearNew = false; persist(); applyWear(); drawWear(); drawTitleGoal(); if (!$('shop').hidden) drawShop(); }
// ---------- P36 おしらせ ----------
// 中身はこの配列だけ（新しいものを上に足す）。date=出す日（JST）、to=この日まで出す（省略でずっと）、ev=イベント（?event= でも出す）。
// band=タイトルの帯に出す短い文（340pxで切れないのは13字くらいまで）、go=行き先（select / shop / イベントの key / なし）。
// 既読は save.newsRead、帯を×で閉じたものも既読にする。はじめての人（5面クリア前）には出さない。
const NEWS = [
  { id: 'n11', date: '20261227', to: '20270126', text: '★をあつめると、ドット絵が少しずつ できあがるようになったよ！ 絵をあつめて しょうごうを もらおう', band: '★で絵が できあがる！', go: 'badges' },
  { id: 'n9', date: '20270312', to: '20270314', ev: 'white', text: 'ペンギンのホワイトデーがはじまったよ！ とくべつな5面は3/14まで', band: 'ホワイトデーの5面が登場！', go: 'white' },
  { id: 'n10', date: '20270301', to: '20270303', ev: 'hina', text: 'ペンギンのひなまつりがはじまったよ！ とくべつな5面は3/3まで', band: 'ひなまつりの5面が登場！', go: 'hina' },
  { id: 'n6', date: '20270210', to: '20270214', ev: 'valentine', text: 'ペンギンのバレンタインがはじまったよ！ とくべつな5面は2/14まで', band: 'バレンタインの5面が登場！', go: 'valentine' },
  { id: 'n5', date: '20270201', to: '20270203', ev: 'setsubun', text: 'ペンギンのせつぶんがはじまったよ！ とくべつな5面は2/3まで', band: 'せつぶんの5面が登場！', go: 'setsubun' },
  { id: 'n4', date: '20261231', to: '20270107', ev: 'newyear', text: 'ペンギンのおしょうがつがはじまったよ！ とくべつな5面は1/7まで', band: 'おしょうがつの5面が登場！', go: 'newyear' },
  { id: 'n2', date: '20261220', to: '20261225', ev: 'xmas', text: 'ペンギンのクリスマスがはじまったよ！ とくべつな5面は12/25まで', band: 'クリスマスのとくべつ面！', go: 'xmas' },
  // 章が増えた知らせは30日で消す（to を付ける）
  { id: 'n3r', date: '20261231', to: '20270103', text: '「2026 ことしのペンギン」で1年をふりかえろう！ シェアもできるよ', band: 'ことしのペンギンを見よう', go: 'recap' },
  { id: 'n8', date: '20261220', to: '20270120', text: '第30章「みんなのおうち」まで、ぜんぶで300面になったよ！ 4章ごとに、きせかえに新しい品とおうちも出るよ', band: '第30章まで300面に！', go: 'select' },
];
const newsOpen = () => DEV || mainClear() >= 5; // P64 5面クリアから（きょうの1問と同時）
// 週替わりのおしらせは毎週月曜に自動で作る（その週の7日間だけ。12/21 からの週ごと）
const ymdOf = t => D.jstDate(t);
function weeklyNews() {
  const now = Date.now(), k = Math.floor((now - WEEK0) / WEEK);
  if (k < 0) return null;
  const from = WEEK0 + k * WEEK, ids = A.WEEKLY[(k + 1) % 16] || [];
  return { id: 'w' + k, date: ymdOf(from), to: ymdOf(from + 6 * 864e5), text: `こんしゅうの品：${ids.map(wearLabel).join('と')}`, band: 'こんしゅうの品が登場！', go: 'shop' };
}
const daysSince = ymd => (Date.parse(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T00:00:00+09:00`) <= Date.now() ? Math.floor((Date.now() - Date.parse(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T00:00:00+09:00`)) / 864e5) : 0);
const newsList = () => { const t = D.jstDate(); return [weeklyNews(), ...NEWS].filter(n => n && ((n.ev && params.get('event') === n.ev) || (n.date <= t && (!n.to || t <= n.to)))).sort((x, y) => y.date.localeCompare(x.date)); };
const newsUnread = () => newsList().filter(n => !save.newsRead?.[n.id]);
const readNews = ids => { save.newsRead = save.newsRead || {}; for (const id of ids) save.newsRead[id] = 1; persist(); };
const goLabel = g => EV[g] ? 'いく' : '見る';
function drawNews() {
  const open = newsOpen(), un = open ? newsUnread() : [];
  $('news').hidden = !open;
  $('news').querySelector('.dot').hidden = !un.length;
  // 帯は出た日から14日以内のものだけ（一覧には残す）。イベントのボタンがタイトルに出ている間は帯を出さず🔔の●だけ（同じものが2つ並ぶのと、小さい画面であふれるのを防ぐ）
  const b = !evNow() && un.find(n => daysSince(n.date) < 14 || (n.ev && params.get('event') === n.ev));
  $('nband').hidden = !b;
  if (b) { $('nband').dataset.id = b.id; $('nband').querySelector('span').textContent = b.band; $('nband').querySelector('b').textContent = b.go ? goLabel(b.go) : '見る'; }
}
function newsGo(g) {
  $('newsList').hidden = true;
  if (EV[g]) return startEvent(EV[g]);
  if (g === 'shop') { shopFrom = 'title'; return show('shop'); }
  if (g === 'select') return show('select');
  if (g === 'badges') return show('badges');
  if (g === 'recap') return $('recap').onclick();
}
$('news').onclick = () => {
  const list = newsList(), un = new Set(newsUnread().map(n => n.id));
  $('nlist').innerHTML = list.length ? '' : '<p class="nnone">おしらせはまだないよ</p>';
  for (const n of list) {
    const li = document.createElement('li'); if (un.has(n.id)) li.className = 'new';
    const tm = document.createElement('time'); tm.textContent = `${+n.date.slice(4, 6)}/${+n.date.slice(6)}`;
    const p = document.createElement('p'); p.textContent = n.text;
    li.append(tm, p);
    if (n.go && (!EV[n.go] || evOn(EV[n.go]))) { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = goLabel(n.go); bt.onclick = () => newsGo(n.go); li.append(bt); }
    $('nlist').append(li);
  }
  readNews(list.map(n => n.id)); drawNews();
  $('newsList').hidden = false;
};
$('newsClose').onclick = () => { $('newsList').hidden = true; };
$('nband').querySelector('.ngo').onclick = () => { const n = newsList().find(x => x.id === $('nband').dataset.id); if (!n) return; readNews([n.id]); drawNews(); if (n.go) newsGo(n.go); else $('news').onclick(); };
$('nband').querySelector('.nx').onclick = () => { readNews([$('nband').dataset.id]); drawNews(); };
$('ward').onclick = () => { save.wearNew = false; persist(); shopFrom = 'title'; show('shop'); };

// ---------- じっせき（P18）----------
// 20個（P44で8個追加、デザイン v30）。条件はいまのセーブから計算するので、前から遊んでいた人もさかのぼって達成になる。達成でコイン＋トースト。
const mainClear = () => STAGES.filter(st => starsOf(st) > 0).length;
const chapDone = c => { const ch = STAGES.slice((c - 1) * 10, c * 10); return ch.length === 10 && ch.every(st => starsOf(st)); };
const ownCount = () => WEARS.filter(owns).length + Object.keys(save.own).filter(k => isVar(k) && save.own[k]).length;
// ヒントなしのクリアは save.nohint で数える。この版より前にクリアしていた面は分からないので、
// 最初の1回だけ「クリア済みの面はヒントなし」として入れる（save.nohintMig）。
const noHintCount = () => STAGES.filter(st => starsOf(st) && save.nohint[st.id]).length;
function migrateNoHint() {
  if (save.nohintMig) return;
  for (const st of STAGES) if (starsOf(st)) save.nohint[st.id] = 1;
  save.nohintMig = 1; persist();
}
const BADGES = [
  { id: 'first', name: 'はじめてのおかえり', how: '1面をクリア', icon: '🏠', tier: 'bronze', coin: 10, ok: () => mainClear() >= 1 },
  { id: 'nohint10', name: 'じぶんの力で', how: 'ヒントなしで10面クリア', icon: '💡', tier: 'bronze', coin: 20, ok: () => noHintCount() >= 10 },
  { id: 'star30', name: '★あつめ名人', how: '★3を30面', icon: '⭐', tier: 'silver', coin: 50, ok: () => STAGES.filter(st => starsOf(st) === 3).length >= 30 },
  { id: 'ch1', name: 'こおりのはらマスター', how: '第1章をぜんぶクリア', icon: '🧊', tier: 'bronze', coin: 20, ok: () => chapDone(1) },
  { id: 'clear30', name: 'ぜんぶおうちへ', how: '30面クリア', icon: '🐧', tier: 'silver', coin: 30, ok: () => mainClear() >= 30 },
  { id: 'ch4', name: 'ひびにまけない', how: '第4章をぜんぶクリア', icon: '💥', tier: 'silver', coin: 30, ok: () => chapDone(4) },
  { id: 'fish5', name: 'さかなハンター', how: 'さかなコンプリートを5面', icon: '🐟', tier: 'silver', coin: 30, ok: () => Object.keys(save.fcomp).length >= 5 },
  { id: 'day3', name: '3日つづけた', how: 'きょうの1問を🔥3日', icon: '🔥', tier: 'bronze', coin: 20, ok: () => Math.max(save.streak.best || 0, streakNow()) >= 3 },
  { id: 'day7', name: '7日つづけた', how: 'きょうの1問を🔥7日', icon: '🔥', tier: 'silver', coin: 40, ok: () => Math.max(save.streak.best || 0, streakNow()) >= 7 },
  { id: 'day30', name: '30日つづけた', how: 'きょうの1問を🔥30日', icon: '🔥', tier: 'gold', coin: 50, ok: () => Math.max(save.streak.best || 0, streakNow()) >= 30 },
  { id: 'endless10', name: 'どこまでも10', how: 'どこまでもペンギンで10面', icon: '♾️', tier: 'silver', coin: 30, ok: () => (save.endless.best || 0) >= 10 },
  { id: 'wear3', name: 'おしゃれペンギン', how: 'きせかえを3つ持つ', icon: '🧣', tier: 'bronze', coin: 20, ok: () => ownCount() >= 3 },
  // P44 第2期の新要素ぶん（企画係の表、コインはビジネス係の上限: 一度きりの合計が常設品の50%以下 → 追加分80枚）。前のセーブもさかのぼって判定する
  { id: 'ch8', name: 'おやこでかえった', how: '第8章をぜんぶクリア', icon: '🐣', tier: 'silver', coin: 5, ok: () => chapDone(8) },
  { id: 'ch9', name: 'くるくるマスター', how: '第9章をぜんぶクリア', icon: '🌀', tier: 'silver', coin: 5, ok: () => chapDone(9) },
  { id: 'late3', name: 'とりかえし名人', how: 'すぎた日の1問を3問クリア', icon: '⏪', tier: 'bronze', coin: 5, ok: () => Object.values(save.daily).filter(d => d?.late && d.stars).length >= 3 },
  { id: 'course10', name: 'きょうのコース10', how: 'きょうのコースで10面', icon: '🏁', tier: 'silver', coin: 5, ok: () => Math.max(save.courseMax || 0, save.course?.best || 0) >= 10 },
  { id: 'xmas5', name: 'クリスマスのおくりもの', how: 'クリスマスの5面をクリア', icon: '🎁', tier: 'bronze', coin: 5, ok: () => Object.keys(save.xmas || {}).length >= 5 },
  { id: 'ny5', name: 'あけましておめでとう', how: '<span class="nw">おしょうがつの</span>5面をクリア', icon: '🎍', tier: 'bronze', coin: 5, ok: () => Object.keys(save.newyear || {}).length >= 5 },
  { id: 'all3', name: 'ぜんぶ★3', how: '本編をぜんぶ★3', icon: '👑', tier: 'gold', coin: 45, ok: () => STAGES.length >= 100 && STAGES.every(st => starsOf(st) === 3) },
  { id: 'home1', name: 'おうちもち', how: 'おうちの見た目を1つ持つ', icon: '🏡', tier: 'bronze', coin: 5, ok: () => HOMES.some(h => save.own[h.id]) },
];
let toastQ = [], toasting = false;
function checkBadges() {
  if (!STAGES.length) return;
  migrateNoHint();
  const got = BADGES.filter(b => !save.badges[b.id] && b.ok());
  for (const b of got) { save.badges[b.id] = 1; addCoins(b.coin, 'badge'); }
  if (got.length) persist();
  // 手に入れたときは .cfx の演出（デザイン v47、今のトーストの代わり）。3つ以上まとめてのとき（前から遊んでいた人など）は1枚にまとめる
  if (got.length >= 3) cfxQ.push({ icon: '🏅', tier: 'gold', name: `${got.length}こ まとめて`, coin: got.reduce((a, b) => a + b.coin, 0) });
  else cfxQ.push(...got);
  nextCfx();
}
// ---------- コレクションを手に入れたときの演出（デザイン v47 .cfx）。1つずつ出す ----------
const TIER = { bronze: 'ブロンズ', silver: 'シルバー', gold: 'ゴールド' };
// はじめのうちは「すべる→クリア→つぎへ」を止めない: 3面クリアまではためておき、10面まではクリア画面の中の1行で知らせる
let cfxQ = [], cfxOn = false;
function nextCfx() {
  if (cfxOn || !cfxQ.length) return;
  if ($('shop').hidden && mainClear() <= 10) {
    if (mainClear() < 3 || $('over').hidden) return;
    const got = cfxQ.splice(0), coin = got.reduce((a, b) => a + b.coin, 0);
    $('oBadge').innerHTML = `${got.length > 1 ? '🏅' : got[0].icon} <span>${got.length > 1 ? `コレクション ${got.length}こ ゲット！` : `「${esc(got[0].name)}」ゲット！`}</span>${A.coin()}<b>+${coin}</b>`;
    $('oBadge').hidden = false; Snd.play('star', 2); liftBoard();
    return;
  }
  if (document.querySelector('.coach') || !$('goHomeAsk').hidden || !$('homeAsk').hidden || !$('homeGift').hidden || !$('noteCard').hidden) return setTimeout(nextCfx, 600); // 説明の吹き出しや確認が出ている間は待つ
  if ($('over').hidden && $('shop').hidden) return; // 出すのはクリア画面（とショップで買ったとき）だけ。起動時にさかのぼって手に入れた分は、次のクリア画面で
  const b = cfxQ.shift(); cfxOn = true;
  const d = document.createElement('div'); d.className = 'cfx'; d.setAttribute('role', 'dialog');
  d.innerHTML = `<div class="cfx-in"><i class="cfx-ray"></i>${b.pic != null && !b.title ? `<div class="cfx-pic">${Pic.svg(b.pic)}</div>` : `<div class="cfx-md">${A.badge(b.icon, b.tier)}</div>`}
    <small class="cfx-h">${b.head || 'コレクション ゲット！'}</small><b class="cfx-n"></b>${TIER[b.tier] ? `<span class="cfx-t ${b.tier}">${TIER[b.tier]}</span>` : ''}${b.coin ? `<em>${A.coin()}+${b.coin}</em>` : '<em></em>'}
    <button type="button" class="cfx-ok">やったね！</button><button type="button" class="cfx-go">コレクションを見る</button></div>${'<i class="cf"></i>'.repeat(14)}`;
  setJa(d.querySelector('.cfx-n'), b.name);
  const close = () => { d.remove(); cfxOn = false; };
  d.querySelector('.cfx-ok').onclick = () => { close(); nextCfx(); };
  d.querySelector('.cfx-go').onclick = () => { close(); cfxQ = []; colTab = b.pic != null ? 'pic' : 'bdg'; show('badges'); };
  $('app').appendChild(d); Snd.play('best'); vib(30);
}
function nextToast() {
  if (toasting || !toastQ.length) return;
  const b = toastQ.shift(); toasting = true;
  const t = document.createElement('div');
  t.className = b.ny ? 'toast ny' : 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `${b.ny ? `<span class="tpo">${A.pochi()}</span>` : A.badge(b.icon, b.tier)}<p><small>${b.head || 'おしらせ'}</small><b></b></p>${b.coin ? `<em>${A.coin()}+${b.coin}</em>` : ''}`;
  t.querySelector('b').textContent = b.name;
  $('app').appendChild(t); Snd.play('best');
  setTimeout(() => { t.remove(); toasting = false; nextToast(); }, 3000);
}
// コレクション（もと「じっせき」。オーナー 12/20「もっとコレクションらしく」、デザイン v47）
// 2つのタブ: 「★で できる絵」（いつも最初）と「メダル」
let colTab = 'pic';
function drawCollection() {
  const pic = colTab === 'pic';
  $('tabPic').setAttribute('aria-selected', String(pic)); $('tabBdg').setAttribute('aria-selected', String(!pic));
  $('pgal').hidden = !pic; $('bgrid').hidden = pic;
  $('bdgL').textContent = pic ? '絵' : 'メダル';
  if (pic) drawGallery(); else drawBadges();
}
$('tabPic').onclick = () => { colTab = 'pic'; drawCollection(); };
$('tabBdg').onclick = () => { colTab = 'bdg'; drawCollection(); };
function drawGallery() {
  const total = starSum(), { i, have, done } = Pic.at(total), P = Pic.PICS, all = i >= P.length, seen = save.picGot || 0, now = Pic.titleAt(done), nt = Pic.nextTitle(done);
  $('bdgN').textContent = `${done}/${P.length}`;
  $('pgal').innerHTML = `<div class="pnow"><span class="pf">${all ? Pic.svg(P.length - 1) : Pic.svg(i, have, { next: true })}</span><div>`
    + (all ? '<small>★をぜんぶ あつめたよ</small><b>絵が ぜんぶ かんせい！</b>' : `<small>${i + 1}まいめ・<span class="nw">なんの絵かな？</span></small><b><span class="nw">かんせいまで</span> <span class="nw">あと<em>★${P[i].need - have}</em></span></b><i class="pbar"><i style="width:${Math.round(have * 100 / P[i].need)}%"></i></i><small>★1つで <span class="nw">1かけら うまるよ</span></small><button type="button" class="pgo">★を あつめにいく</button>`) + '</div></div>'
    + `<div class="ptrack"><p><small>いまの しょうごう</small><b>${now ? now.name : 'まだ ないよ'}</b><span>${nt ? `あと${nt.n - done}まいで「${nt.name}」` : 'さいごの しょうごうだよ！'}</span></p><ol>${Pic.TITLES.map(t => `<li class="${t.n <= done ? `got ${t.tier}` : ''}"><i>${t.n <= done ? '★' : t.n}</i><small>${t.n}まい</small></li>`).join('')}</ol></div>`
    + P.map((p, k) => k < done ? `<button type="button" class="pi got${k >= seen ? ' new' : ''}" data-p="${k}"><span class="pf">${Pic.svg(k)}</span><b>${p.name}</b><small>★${p.need}</small></button>`
      : k === i ? `<div class="pi now"><span class="pf">${Pic.svg(k, have)}</span><b>？？？</b><small>★${have}/${p.need}</small></div>`
      : `<div class="pi"><span class="pf">${Pic.svg(k, 0)}<i>？</i></span><b>？？？</b><small>★${p.need}</small></div>`).join('');
  if (seen !== done) { save.picGot = done; persist(); } // NEW は1回見たら消える
}
$('pgal').onclick = e => {
  if (e.target.closest('.pgo')) { // つぎの面へ。章が★待ちで止まっている・全部クリアしたときは、★3まだの面をえらべる画面へ
    const n = nextStage(); return n >= 0 ? start(n) : show('select');
  }
  const b = e.target.closest('.pi.got'); if (!b) return;
  const k = +b.dataset.p;
  noteCard({ title: Pic.PICS[k].name, art: `<span class="pf big">${Pic.svg(k)}</span>`, lead: `★${Pic.PICS[k].need}で|かんせいした絵`, yes: 'とじる' });
};
function drawBadges() {
  const n = BADGES.filter(b => save.badges[b.id]).length;
  $('bdgN').textContent = `${n}/${BADGES.length}`;
  const next = BADGES.find(b => !save.badges[b.id]);
  const seen = save.bseen ||= {};
  $('bgrid').innerHTML = `<div class="cshelf">${A.chest()}<div><b>ペンギンのたからもの</b><i class="cbar"><i style="width:${Math.round(n * 100 / BADGES.length)}%"></i></i><small>${next ? `つぎ：${next.how}` : 'ぜんぶ あつめたよ！'}</small></div></div>`
    + BADGES.map(b => { const g = !!save.badges[b.id]; return `<div class="bi${g ? ` got ${b.tier}` : ''}${g && !seen[b.id] ? ' new' : ''}"><span>${A.badge(b.icon, b.tier)}</span><b>${g ? b.name : '？？？'}</b><small>${b.how}</small><em>${A.coin()}${b.coin}</em></div>`; }).join('');
  let ch = false; for (const b of BADGES) if (save.badges[b.id] && !seen[b.id]) { seen[b.id] = 1; ch = true; } // NEW は1回見たら消える
  if (ch) persist();
}
$('bdgBtn').onclick = () => show('badges');
$('bdgBack').onclick = () => show('title');

// ---------- マップをつくって友だちに出題（P27）----------
// 30面クリアで解放。マップは URL の ?q= に入れて送る（行を '-' でつなぎ、岩 '#' は 'o'）。名前は本人が入れるニックネーム（10文字まで）。
const makeOpen = () => DEV || mainClear() >= 30;
const MINE_MAX = 3;
const qEncode = map => map.join('-').replace(/#/g, 'o');
function qDecode(q) {
  const rows = String(q || '').split('-').map(r => r.replace(/o/g, '#'));
  if (rows.length < 3 || rows.length > 8 || rows[0].length < 3 || rows[0].length > 8 || rows.some(r => r.length !== rows[0].length || !/^[.#rbygRBYG]+$/.test(r))) return null;
  return rows;
}
// 解けるか・最短何手か。出題できないときは理由つき
function edJudge(map) {
  const cols = ['r', 'b', 'y', 'g'], flat = map.join('');
  const pens = cols.filter(c => flat.includes(c.toUpperCase())), homes = cols.filter(c => flat.includes(c));
  if (!pens.length) return { ng: 'まだあそべないよ', why: 'ペンギンを置いてね' };
  if (pens.some(c => !homes.includes(c))) return { ng: 'まだあそべないよ', why: 'おうちがないペンギンがいるよ' };
  if (homes.some(c => !pens.includes(c))) return { ng: 'まだあそべないよ', why: 'ペンギンがいないおうちがあるよ' };
  const path = E.solveState(E.load({ map }), 300000);
  if (!path) return { ng: 'とけないよ', why: 'おうちに入れないペンギンがいるよ' };
  if (path.length <= 2) return { ng: 'かんたんすぎるよ', why: '最短3手以上にしてね', opt: path.length };
  if (path.length >= 20) return { ng: 'むずかしすぎるよ', why: '最短19手までにしてね', opt: path.length };
  return { opt: path.length };
}
const TOOLS = ['R', 'B', 'Y', 'G', '#', 'r', 'b', 'y', 'g', '.'];
let ed = null, edOk = null;
function edOpen() {
  setCh(1); // 章の色を持ち越さない
  if (!ed) ed = { g: (save.ed?.map || Array(6).fill('......')).map(r => [...r]), tool: 'R' };
  $('edName').value = save.nick || '';
  edDraw(); edMine();
}
function edMap() { return ed.g.map(r => r.join('')); }
function edDraw() {
  const n = ed.g.length, w = Math.min($('edArea').clientWidth || 320, 440) - 28;
  const c = Math.max(30, Math.min(56, Math.floor(w / n)));
  $('edBoard').style.setProperty('--cs', c + 'px');
  $('edGrid').style.gridTemplateColumns = `repeat(${n}, ${c}px)`;
  $('edGrid').innerHTML = ed.g.map((row, r) => row.map((t, j) => {
    const at = `data-r="${r}" data-j="${j}"`;
    if (t === '#') return `<div class="cell rock" ${at}><i></i></div>`;
    if (/[rbyg]/.test(t)) return `<div class="cell" data-c="${t}" ${at}>${A.home(t)}</div>`;
    if (/[RBYG]/.test(t)) return `<div class="cell epen" ${at}>${A.penguin(t.toLowerCase())}</div>`;
    return `<div class="cell" ${at}></div>`;
  }).join('')).join('');
  const flat = edMap().join('');
  $('pal').innerHTML = TOOLS.map(t => `<button type="button" class="tool${t === '.' ? ' erase' : ''}${/[RBYG]/.test(t) && flat.includes(t) ? ' used' : ''}" data-t="${t}" aria-pressed="${ed.tool === t}" aria-label="${t === '#' ? '岩' : t === '.' ? 'けす' : A.NAME[t.toLowerCase()] + (t === t.toUpperCase() ? 'のペンギン' : 'のおうち')}">${t === '#' ? '<i class="rk"></i>' : t === '.' ? '<span>けす</span>' : t === t.toUpperCase() ? A.penguin(t.toLowerCase()) : A.home(t)}</button>`).join('');
  for (const b of $('edSz').children) b.setAttribute('aria-pressed', +b.dataset.n === n);
  $('eChk').hidden = !edOk; $('edSend').disabled = !edOk || !!edOk.ng;
  if (edOk) { $('eChk').className = 'echk ' + (edOk.ng ? 'ng' : 'ok'); $('eChk').innerHTML = edOk.ng ? `${edOk.ng}<small></small>` : `とけた！最短<b>${edOk.opt}</b>手`; if (edOk.ng) $('eChk').querySelector('small').textContent = edOk.why; }
}
function edMine() {
  const mine = save.mine || [];
  $('edMine').hidden = !mine.length;
  $('edMine').innerHTML = `<small>つくった面</small>${mine.map((m, i) => `<button type="button" class="ghost sm" data-m="${i}">${i + 1}（${m.opt}手）</button>`).join('')}`;
}
function edPut(r, j, drag) {
  const t = ed.tool, cur = ed.g[r][j];
  if (drag && t !== '#' && t !== '.') return; // なぞって置けるのは岩とけすだけ
  if (cur === t) { if (drag) return; ed.g[r][j] = '.'; }
  else {
    if (t !== '#' && t !== '.') ed.g.forEach(row => row.forEach((x, k) => { if (x === t) row[k] = '.'; })); // ペンギンとおうちは1色1つ
    ed.g[r][j] = t;
  }
  edOk = null; save.ed = { map: edMap() }; persist();
  edDraw();
  const c = $('edGrid').children[r * ed.g.length + j]; c?.classList.add('tap');
}
let edDown = false;
$('edGrid').addEventListener('pointerdown', e => { const c = e.target.closest('.cell'); if (!c) return; edDown = true; edPut(+c.dataset.r, +c.dataset.j, false); });
$('edGrid').addEventListener('pointermove', e => {
  if (!edDown) return;
  const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('#edGrid .cell');
  if (c && ed.g[+c.dataset.r][+c.dataset.j] !== ed.tool) edPut(+c.dataset.r, +c.dataset.j, true);
});
addEventListener('pointerup', () => { edDown = false; });
$('pal').onclick = e => { const b = e.target.closest('.tool'); if (!b) return; ed.tool = b.dataset.t; edDraw(); };
$('edSz').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const n = +b.dataset.n; if (n === ed.g.length) return;
  ed.g = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, j) => ed.g[r]?.[j] ?? '.'));
  edOk = null; save.ed = { map: edMap() }; persist(); edDraw();
};
$('edMine').onclick = e => { const b = e.target.closest('button'); if (!b) return; ed.g = save.mine[+b.dataset.m].map.map(r => [...r]); edOk = null; edDraw(); };
$('edCheck').onclick = () => {
  $('eChk').hidden = false; $('eChk').className = 'echk'; $('eChk').textContent = 'しらべています…';
  setTimeout(() => { edOk = edJudge(edMap()); edDraw(); Snd.play(edOk.ng ? 'nope' : 'best'); }, 30);
};
$('edBack').onclick = () => show('title');
$('make').onclick = () => show('editor');
$('edSend').onclick = async () => {
  if (!edOk || edOk.ng) return;
  const name = $('edName').value.trim().slice(0, 10) || 'ともだち', map = edMap();
  save.nick = $('edName').value.trim().slice(0, 10);
  save.mine = [{ map, opt: edOk.opt }, ...(save.mine || []).filter(m => m.map.join() !== map.join())].slice(0, MINE_MAX);
  persist(); edMine();
  const n = (map.join('').match(/[RBYG]/g) || []).length;
  Mx.track('share', { kind: 'make' });
  const r = await Line.shareAnywhere(`🐧 PENGUIN SLIDE! ${name}さんの問題（最短${edOk.opt}手）\nとけるかな？`, `?q=${qEncode(map)}&by=${encodeURIComponent(name)}`, {
    image: 'stage', title: `${name}さんの問題`, sub: `最短${edOk.opt}手でとけるかな？`, button: 'ときにいく',
    rows: [['大きさ', `${map[0].length}×${map.length}`], ['ペンギン', `${n}わ`]],
  });
  if (r === 'copied') { $('edSend').textContent = 'コピーしたよ！'; setTimeout(() => { $('edSend').textContent = '出題する'; }, 1500); }
};
// 受け取った問題を遊ぶ
function friendStage() {
  const map = qDecode(params.get('q')); if (!map) return null;
  const st = { id: 'custom', name: '', map, from: (params.get('by') || '').slice(0, 10) || 'ともだち' };
  if (E.check(st).length) return null;
  const path = E.solveState(E.load(st), 300000); if (!path || path.length < 1) return null;
  return { ...st, opt: path.length };
}

// ---------- 着せかえショップ（P16）----------
let pvColor = 'b';
function drawShop() {
  $('pv').innerHTML = `<div>${A.penguin(pvColor)}</div><div class="pvc">${['r', 'b', 'y', 'g'].map(c => `<button type="button" data-c="${c}" style="background:${A.COL[c]}" aria-label="${A.NAME[c]}" aria-pressed="${c === pvColor}"></button>`).join('')}</div>`;
  const full = tkToday() >= TICKET_DAY, tk = !full && coinsNow() >= TICKET_PRICE;
  $('trow').className = 'trow' + (tk ? '' : ' lock');
  $('trow').innerHTML = `<span class="ti">${A.ticket()}</span><p><b>ヒント券</b><small>もっている <em>${save.tickets || 0}</em>まい</small><small>1日${TICKET_DAY}まいまで</small></p><button type="button" class="buy" data-tk="1"${tk ? '' : ' disabled'}>${full ? 'きょうはここまで' : A.coin() + TICKET_PRICE}</button>`;
  const card = (w, pic, kind = 'buy') => { // kind: buy=着せかえ / home=おうち
    const have = kind === 'home' ? !!save.own[w.id] : w.price ? !!save.own[w.id] : w.need();
    const on = kind === 'home' ? A.HOME.now === w.id : A.WEAR.now === w.id, can = w.price && coinsNow() >= w.price;
    const cls = on ? 'on' : have ? 'own' : w.price && !can ? 'lock' : '';
    const eq = kind === 'home' ? 'data-home' : 'data-eq';
    const btn = on ? `<button type="button" class="eq ghost" ${eq}="${w.id}">はずす</button>`
      : have ? `<button type="button" class="eq" ${eq}="${w.id}">つける</button>`
      : w.price ? `<button type="button" class="buy" data-buy="${w.id}"${can ? '' : ' disabled'}>${A.coin()}${w.price}</button>`
      : `<p class="note">${w.ev ? (evOn(EV[w.ev]) ? w.how : EV[w.ev].limited) : w.how}${w.id === 'muffler' ? `<br><small>こおりのはら ★${chapStars(1)}/20</small>` : ''}</p>${w.hs ? '<button type="button" class="eq" data-hs="1">おきかた</button>' : ''}`;
    return `<div class="item ${cls}${have ? ' got' : ''}"><div class="ip">${pic}</div><b>${w.name.replace("の", "の<wbr>").replace(/([ぁ-ん])([ァ-ヶ])/u, "$1<wbr>$2")}</b>${btn}</div>`;
  };
  const wk = weekNow(), weekIds = A.WEEKLY[wk.n].filter(id => A.hasWear(id));
  const vcard = id => card({ id, name: wearLabel(id), price: WPRICE[id.split('@')[0]] }, penguinWith('b', id));
  const weekly = weekIds.length ? `<div class="weekly"><p class="whead"><b>こんしゅうの品</b><span class="wleft${wk.left <= 1 ? ' last' : ''}">のこり<em>${wk.left}</em>日</span></p><div class="wrow">${weekIds.map(vcard).join('')}</div><p class="wnote">16週ごとにまた並ぶよ</p></div>` : '';
  const pastVars = Object.keys(save.own).filter(k => isVar(k) && save.own[k] && !weekIds.includes(k) && A.hasWear(k)); // 前の週に買った色違い
  $('items').innerHTML = weekly
    + WEARS.filter(w => afterOk(w) && (!w.hs || hsOn() || owns(w))).map(w => card(w, penguinWith('b', w.id))).join('') + pastVars.map(vcard).join('')
    + `<h3 class="shead">おうち</h3>` + HOMES.filter(afterOk).map(h => card(h, A.homeSample(h.id), 'home')).join('');
}
$('shop').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.c) { pvColor = b.dataset.c; drawShop(); return; }
  if (b.dataset.hs) { openHomeAsk('shop'); return; }
  if (b.dataset.eq) { toggleWear(b.dataset.eq); Snd.play('tap'); return; }
  if (b.dataset.home) { save.home = A.HOME.now === b.dataset.home ? null : b.dataset.home; persist(); applyHome(); Snd.play('tap'); drawShop(); return; }
  if (b.dataset.tk) {
    if (tkToday() >= TICKET_DAY || !spendCoins(TICKET_PRICE)) return;
    save.tkx = { d: D.jstDate(), n: tkToday() + 1 }; save.tickets = (save.tickets || 0) + 1; persist(); Mx.track('exchange', { item: 'ticket', price: TICKET_PRICE, type: 'ticket' });
    Snd.play('best'); drawShop(); $('trow').querySelector('em').classList.add('up'); return;
  }
  if (b.dataset.buy) {
    const id = b.dataset.buy, h = HOMES.find(x => x.id === id);
    const price = h ? h.price : isVar(id) ? (A.WEEKLY[weekNow().n].includes(id) ? WPRICE[id.split('@')[0]] : 0) : WEARS.find(x => x.id === id)?.price;
    if (!price || save.own[id] || !spendCoins(price)) return;
    save.own[id] = 1; persist(); setTimeout(checkBadges, 300); Mx.track('exchange', { item: id, price, type: h ? 'home' : isVar(id) ? 'weekly' : 'wear' });
    Snd.play('best'); vib(30);
    if (h) { save.home = id; persist(); applyHome(); drawShop(); } else toggleWear(id); // 買ったらそのままつける
  }
});
// クリア画面の「最短の手順を見る」→ 券がない →「きせかえへ」から来たとき（shopOver）だけ、「もどる」でもとのクリア画面へ（中身はそのまま出し直す。★やコインは足さない・音や演出もやり直さない）
$('shopBack').onclick = () => {
  const back = shopOver && shopOver === CUR && L >= 0 && s && E.won(s) && !demo; shopOver = null;
  if (!back) return show(shopFrom);
  show('game'); hud(); $('over').hidden = false; Snd.duck(true);
};
let shopFrom = 'title', shopOver = null; // shopOver: クリア画面から来たときの面
// P13 ステージ選択の上の目標帯: 「マフラーまで あと★n」とゲージ。届いたら「つける／はずす」
function drawWear() {
  const w = WEARS[0], have = chapStars(1), ok = w.need();
  $('wearbar').innerHTML = ok
    ? `<div class="goal got"><span class="gi">${A.wearIcon(A.WEAR.now || w.id)}</span><p><b>きせかえ</b>${A.WEAR.now ? `${wearLabel(A.WEAR.now)}をつけているよ` : '<span class="nw">さかなコインで</span><span class="nw">交換できるよ</span>'}</p><button type="button" class="gget${save.wearNew ? ' new' : ''}" data-shop="1">えらぶ</button></div>`
    : `<div class="goal"><span class="gi">${A.wearIcon(w.id)}</span><p><b>${w.name}</b>まで あと<em>★${20 - have}</em><br><small>こおりのはら（1〜10面）で★20</small></p><i class="gbar"><i style="width:${Math.round(have / 20 * 100)}%"></i></i></div>`;
}
$('wearbar').onclick = e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.shop) { shopFrom = 'select'; return show('shop'); }
  toggleWear(b.dataset.w);
};

// P54 「★3まだの面へ」: クリアしたけど★3でない面を、章の順に1つずつ開く（最後まで行ったら先頭へ）。ぜんぶ★3なら出さない
let go3Last = -1;
const go3List = () => { const g = gateAt(), c = g > 0 ? g / 10 : 0; return STAGES.map((st, i) => i).filter(i => starsOf(STAGES[i]) > 0 && starsOf(STAGES[i]) < 3 && (!c || chapOf(i) === c)); }; // 次の章が★で閉じている間は、その★になる章の面だけ
// 次の章が★で閉じているとき、★をふやしやすい面（その章で★3でない面のうち最短手数がいちばん少ない面。いまの面はあとまわし）。閉じていなければ -1
// 2回やって★3にならなかった面は、つぎの面にゆずる（同じ2つの面の往復にならないように）
const tries = i => save.miss?.[STAGES[i].id] || 0;
const gateGo = (skip = -1) => { const g = gateAt(); if (g < 0) return -1; const l = go3List().sort((a, b) => (a === skip) - (b === skip) || (tries(a) >> 1) - (tries(b) >> 1) || starsOf(STAGES[a]) - starsOf(STAGES[b]) || STAGES[a].opt - STAGES[b].opt); return l.length ? l[0] : -1; };
function drawGo3() {
  const list = go3List();
  $('s3go').hidden = !list.length;
  const g = gateAt(); if (list.length) $('s3n').textContent = g > 0 ? `第${g / 10 + 1}章まで あと★${chNeed(g / 10 + 1) - chapStars(g / 10)}` : `あと${list.length}面`;
}
$('s3go').onclick = () => {
  const list = go3List(); if (!list.length) return;
  const i = list.find(k => k > go3Last) ?? list[0];
  go3Last = i; Snd.play('tap'); c3 = gateAt() < 0; start(i); // 章が★で閉じている間は、章をひらく流れ（gateGo）のまま
};
// ---------- ★3チャレンジ（オーナー 2026-12-30）: 最短でクリアできなかった面だけを、ホームからまとめて遊ぶ ----------
// c3 = チャレンジ中。クリアの「つぎへ」が、つぎの「★3まだの面」へ進む。ホームやステージ選択に出たら終わり
let c3 = false;
const c3List = () => STAGES.map((st, i) => i).filter(i => starsOf(STAGES[i]) > 0 && starsOf(STAGES[i]) < 3);
const c3Next = i => { const l = c3List().filter(k => k !== i); return l.find(k => k > i) ?? l[0] ?? -1; }; // いまの面より先 → なければ最初にもどる。のこりがなければ -1
function drawC3() {
  const n = c3List().length;
  $('c3btn').hidden = !n;
  $('c3n').textContent = `あと${n}面`;
}
function openC3() {
  const l = c3List(); if (!l.length) return;
  $('c3Lead').innerHTML = `<span class="nw">最短の手数で 帰ると ★3つ！</span> <span class="nw">まだの面は あと<b>${l.length}</b>面</span>`;
  $('c3Grid').innerHTML = l.map(i => `<button type="button" data-i="${i}" aria-label="ステージ${i + 1} ★${starsOf(STAGES[i])}">${i + 1}<span>${'★'.repeat(starsOf(STAGES[i]))}<i>${'★'.repeat(3 - starsOf(STAGES[i]))}</i></span></button>`).join('');
  $('c3Go').textContent = `STAGE ${l[0] + 1} から じゅんばんに`;
  $('c3Sheet').hidden = false; $('c3Grid').scrollTop = 0;
}
const c3Start = i => { $('c3Sheet').hidden = true; c3 = true; start(i); };
$('c3btn').onclick = openC3;
$('c3Go').onclick = () => { const l = c3List(); if (l.length) c3Start(l[0]); };
$('c3Grid').onclick = e => { const b = e.target.closest('button'); if (b) c3Start(+b.dataset.i); };
$('c3Close').onclick = () => { $('c3Sheet').hidden = true; };
$('c3Sheet').onclick = e => { if (e.target === e.currentTarget) $('c3Sheet').hidden = true; };
function drawSelect() {
  drawGo3();
  const total = STAGES.reduce((a, st) => a + starsOf(st), 0);
  $('starTotal').textContent = String(total);
  const cur = STAGES.findIndex((st, i) => !starsOf(st) && unlocked(i)); // 黄色は「次に遊ぶ面」1つだけ
  drawWear();
  const nCh = chapOf(STAGES.length - 1), fcompOf = c => STAGES.slice((c - 1) * 10, c * 10).filter(st => save.fcomp[st.id]).length;
  $('ctabs').hidden = nCh < 2;
  $('ctabs').innerHTML = Array.from({ length: nCh }, (_, k) => k + 1).map(c => { const open = unlocked((c - 1) * 10);
    const hasFish = STAGES.slice((c - 1) * 10, c * 10).some(st => st.map.some(r => r.includes('f')));
    return open ? `<button type="button" class="ctab" data-ch="${c}"${c === selCh ? ' aria-current="true"' : ''} aria-label="第${c}章 ${CHAPTERS[c - 1]} ★${chapStars(c)}"><b>${c}</b><span>★${chapStars(c)}</span>${miss3(c) ? `<i class="c3" aria-label="★3まだ ${miss3(c)}面">${miss3(c)}</i>` : ''}${hasFish ? `<span class="cf">🐟${fcompOf(c)}</span>` : ''}</button>`
      : `<button type="button" class="ctab lock" data-ch="${c}" aria-disabled="true" aria-label="第${c}章 まだあそべない"><b>${c}</b>${gateAt() === (c - 1) * 10 ? `<span class="need">あと★${chNeed(c) - chapStars(c - 1)}</span>` : ''}</button>`; }).join('');
  requestAnimationFrame(() => { const c = $('ctabs'), t = c.querySelector('[aria-current]'); if (t) c.scrollLeft = t.getBoundingClientRect().left - c.getBoundingClientRect().left + c.scrollLeft - (c.clientWidth - t.offsetWidth) / 2; }); // 章タブの入れ物だけをスクロール（scrollIntoView は #app までずらす。CI係の指摘）
  $('stages').innerHTML = STAGES.map((st, i) => {
    if (nCh > 1 && chapOf(i) !== selCh) return '';
    const n = starsOf(st), open = unlocked(i);
    const cls = !open ? 'lock' : n ? 'clear' : i === cur ? 'cur' : '';
    const c = chapOf(i), head = i % 10 === 0 && STAGES.length > 10
      ? chapCard(c, chapStars(c), Math.min(10, STAGES.length - i) * 3, open, c > 1 ? chNeed(c) : 0) : ''; // P77 章のカード（絵と詩）
    const chal = open && n > 0 && n < 3 ? ' chal' : '';
    return head + `<button type="button" class="${cls}${chal}" data-i="${i}" ${open ? '' : 'disabled'} aria-label="ステージ${i + 1}${chal ? '（★3にちょうせん）' : ''}">
      ${open ? i + 1 : '🔒'}${open && save.fcomp[st.id] ? `<i class="fcm" aria-label="さかなコンプリート">${A.fish()}</i>` : ''}<span>${open && n ? '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>` : ''}</span></button>`;
  }).join('')
    // つぎの章がまだ開いていなければ、今の章の最後にその章のカード（カギつき）を見せる（章タブは押せないので、ここで絵と条件が見える）
    + (nCh > 1 && selCh < nCh && !unlocked(selCh * 10) ? chapCard(selCh + 1, 0, Math.min(10, STAGES.length - selCh * 10) * 3, false, chNeed(selCh + 1)) : '');
}
$('stages').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) start(+b.dataset.i); };

// ---------- game ----------
const boardEl = $('board'), grid = $('grid');
let pad = 14; // layout() で #board の padding を読みなおす
const PAD = 14; // 盤面のふち（雪のカベ／海）の太さ。css の #board の padding と合わせる
const L0 = () => L;
let L = 0, CUR = null, s = null, hist = [], els = new Map(), sel = null, busy = false, cs = 56;

const ARROW = { up: 0, right: 90, down: 180, left: 270 };
const arrows = {};
for (const d in ARROW) {
  const a = document.createElement('div');
  a.className = 'arw'; a.setAttribute('role', 'button'); a.setAttribute('aria-label', d);
  a.innerHTML = A.arrow(ARROW[d]);
  a.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (sel) go(sel, d); });
  boardEl.appendChild(a); arrows[d] = a;
}

// ---------- タイマー ----------
// ステージ開始の表示が消えた瞬間（または最初の操作）からクリアまで。アプリを裏に回している間は止める。
let clock = { on: false, t0: 0, acc: 0, raf: 0 };
const elapsed = () => clock.acc + (clock.on ? performance.now() - clock.t0 : 0);
function startClock() { if (clock.on) return; if (LAND.matches) { pausedByTurn = true; return; } clock.on = true; clock.t0 = performance.now(); tick(); }
function pauseClock() { if (!clock.on) return; clock.acc = elapsed(); clock.on = false; cancelAnimationFrame(clock.raf); }
function stopClock() { pauseClock(); }
function resetClock() { stopClock(); clock.acc = 0; $('tm').textContent = '0.0'; }
function tick() { const v = elapsed() / 1000, t = v < 60 ? v.toFixed(1) : `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`, grow = t.length !== $('tm').textContent.length; $('tm').textContent = t; if (grow) barFit(); if (clock.on) clock.raf = requestAnimationFrame(tick); }
let pausedByHide = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pausedByHide = clock.on; pauseClock(); }
  else if (pausedByHide) { pausedByHide = false; if (LAND.matches) pausedByTurn = true; else startClock(); }
});
// P34 横向き（高さ500px以下）の間は「たてにしてね」を出し（v19 #turn）、タイマーを止める
const LAND = matchMedia('(orientation: landscape) and (max-height: 500px)');
let pausedByTurn = false;
LAND.addEventListener('change', () => {
  if (LAND.matches) { if (clock.on) { pausedByTurn = true; pauseClock(); } }
  else if (pausedByTurn) { pausedByTurn = false; if (!$('game').hidden && s && !E.won(s)) startClock(); }
});

// ---------- ステージの帯と、はじめての人向けの案内 ----------
// 帯は盤面を覆わないので、表示中でもすぐ遊べる。タイマーは最初の1手から。
const EDGE_TIP = { sea: '🌊 カベなし、まわりは海！|すべりでるとドボン！（1手ムダに）' };
const EDGE_LINE = '<span class="sealine">🌊 まわりは海！<wbr>はしはドボン！</span>'; // ほかの案内が出る面でも、海のことは1行そえる
// 1〜7面は、操作を止めずに帯の1行で教える（6面は自分で「なるほど」と気づく面なので何も言わない）
const TUTORIAL = [
  'スワイプで すべらせて、|おうちに 帰してね！',
  'ペンギンをタップすると、動ける向きが出るよ',
  '同じ色のおうちでだけ止まるよ（ちがう色は通りぬける）',
  'まちがえたら「もどす」で1手もどれるよ',
  'こまったら💡ヒントを|おしてね',
  '',
];
// 帯の面の名前は必ず全部見せる。入りきらないときは「最速」の札を出さない（最速タイムはクリア画面に出る）。
// 札を省いても入りきらない（長い名前＋魚の数）ときは、379px 以下と同じように折り返す（.btop.wrap）
function fitBest() {
  const b = $('bBest'), n = $('bName'), top = n.parentElement, rg = document.createRange();
  // 1px でも入りきらないと「…」になる（2026-12-26: +1px のゆるみがあって「うみのおしょう…」が残っていた）。小数の幅でも見る
  const cut = () => { rg.selectNodeContents(n); return n.scrollWidth > n.clientWidth || rg.getBoundingClientRect().width > n.getBoundingClientRect().width + 0.05; };
  top.classList.remove('wrap');
  if (b.textContent) b.hidden = false;
  if (!cut()) return;
  if (b.textContent) { b.hidden = true; if (!cut()) return; b.hidden = false; }
  top.classList.add('wrap');
}
addEventListener('resize', fitBest);
function showIntro(st) {
  const L = st.practice ? st.pi : L0(); // P58 れんしゅうは、もとの面の案内を出す
  $('bSt').classList.toggle('bfrom', !!st.from);
  $('bSt').textContent = st.from ? `${st.from}さんの問題` : st.moved ? `${D.label(st.moved)}の面` : st.sneak ? 'おためし' : st.practice ? 'れんしゅう' : st.id === 'custom' ? 'おためし' : st.daily ? 'DAILY' : st.endless ? (run?.course ? 'COURSE' : 'ENDLESS') : st.ev ? `${EV[st.ev].tag} ${st.evn}/5` : `STAGE ${L + 1}`;
  $('bSt').classList.toggle('ja', !st.from && /[\u3040-\u30ff\u4e00-\u9fff]/.test($('bSt').textContent)); // R-2 日本語が入るときは和文の太字（Lilita One に日本語が無い）
  $('bName').textContent = st.name || '';
  const b = save.best[st.id];
  $('bBest').hidden = !b; $('bBest').textContent = b ? `最速 ${Rank.fmt(b)}` : '';
  fitBest(); requestAnimationFrame(fitBest);
  const ch = challengeFor(st);
  const kb = save.streak.best || 0;
  const iceTip = s.t.flat().some(t => t === 'x' || t === 'z') ? `🧊 ひびの氷は<wbr>2回通ると<wbr>穴になるよ<span class="cks">${[2, 1, 0].map(A.crack).join('')}</span>` : '';
  const fst = (st.endless || st.daily) && !ch ? endlessFirst(st) : null;
  if (fst) { save.seen = { ...(save.seen || {}), [fst.k]: 1 }; persist(); }
  const rule = (st.practice && st.k && ZK.find(z => z.k === st.k)?.text) || (fst ? fst.html : ch ? `🏁 ともだちの記録 ${ch.m}手・${Rank.fmt(ch.t)} に挑戦！` : L >= 0 && st.id !== 'custom' && TUTORIAL[L] || (L === 50 || (st.id === 'custom' && s.pens.some(p => p.kid)) ? KID_TIP : '') || (L === 40 ? FISH_TIP : L === 60 ? MIX_TIP : L === 70 || L === 71 ? KID8_TIP[L - 70] : L === 80 ? TURN_TIP() : L === 90 ? WARP_TIP() : '') || iceTip || (s.t.flat().includes('*') ? '❄ 雪の結晶に乗ると止まるよ' : '') || (s.sea ? EDGE_TIP.sea : st.daily && kb > 1 ? `🔥 さいこう記録 ${kb}日連続` : st.endless ? endlessTip(st)  : ''));
  $('bRule').classList.remove('alert');
  $('bRule').classList.toggle('first', !!fst);
  if (rule && (fst || rule === iceTip || rule === MIX_TIP || (L === 80 && rule === TURN_TIP()) || (L === 90 && rule === WARP_TIP()))) $('bRule').innerHTML = rule; else setJa($('bRule'), rule); // 氷の見本だけ絵を入れる
  $('bRule').classList.toggle('sea', s.sea && rule === EDGE_TIP.sea);
  if (s.sea && rule && rule !== EDGE_TIP.sea && !st.practice) $('bRule').insertAdjacentHTML('beforeend', EDGE_LINE);
  const band = $('band'); band.classList.remove('in'); void band.offsetWidth; band.classList.add('in');
  Snd.play('ready');
  setTimeout(pulseNests, 300);
  if (L === 0 && st.id !== 'custom' && !st.was && !starsOf(st)) goalTag();
  if (L === 0 && !save.tut && st.id !== 'custom') showFinger();
  if (s.pens.length >= 3 && Hints.left(st)) setTimeout(() => { if (CUR === st && !E.won(s)) look(true); }, 800); // 重い面は先に答えを用意しておく
}
// 1面だけ: 正解の最初の1手を指アイコンで見せる。最初の操作で消える。
let fingerEl = null;
function showFinger() {
  const m = E.solveState(s)?.[0];
  if (!m) return;
  const p = s.pens.find(q => q.id === m.id);
  fingerEl = document.createElement('div');
  fingerEl.className = 'finger'; fingerEl.innerHTML = A.finger();
  fingerEl.style.setProperty('--dx', DIR_V[m.dir][0]); fingerEl.style.setProperty('--dy', DIR_V[m.dir][1]);
  { const [dr, dc] = E.DIRS[m.dir], room = dr > 0 ? s.R - 1 - p.r : dr < 0 ? p.r : dc > 0 ? s.C - 1 - p.j : p.j; fingerEl.style.setProperty('--fl', Math.max(.6, Math.min(1.6, room - .2))); } // 盤の内側で動かす
  fingerEl.dataset.r = p.r; fingerEl.dataset.j = p.j;
  put(fingerEl, pos(p.r, p.j)); boardEl.appendChild(fingerEl);
  slideDemo(p, m.dir);
}
// 1面だけ: 指のお手本といっしょに、うすいペンギンが はしまで すべって止まるようすを くりかえし見せる（1マスずつではなく、ぶつかるまで止まらないことが、さわる前に目でわかるように）
let slideEl = null;
function slideDemo(p, dir) {
  slideEl?.remove();
  const m = E.slide(E.clone(s), p.id, dir); if (!m?.cells.length) return;
  const g = slideEl = document.createElement('div'), n = m.cells.length, [dx, dy] = DIR_V[dir], T = 2600, a = .2, b = a + (90 * n + 120) / T; // 指が動きはじめてから、すーっと
  g.className = 'pg otehon slide'; g.innerHTML = A.penguin(p.c); put(g, pos(p.r, p.j)); boardEl.appendChild(g);
  const at = k => `translate(${dx * k * 100}%,${dy * k * 100}%)`, hit = `${at(n)} scale(${dx ? .88 : 1.08},${dy ? .88 : 1.08})`; // .pg は1マスの大きさなので、% でマスの数になる（画面の大きさが変わってもずれない）
  g.animate([{ transform: at(0), opacity: 0 }, { transform: at(0), opacity: .55, offset: a, easing: 'cubic-bezier(.3,.1,.5,1)' }, { transform: at(n), opacity: .55, offset: b }, { transform: hit, opacity: .55, offset: b + .03 }, { transform: at(n), opacity: .55, offset: b + .07 }, { transform: at(n), opacity: .55, offset: .86 }, { transform: at(n), opacity: 0, offset: .95 }, { transform: at(n), opacity: 0 }], { duration: T, iterations: Infinity });
}
// 1面だけ: 目指す場所に「ゴール」の札を立てる（おうちに入るまで）
let goalEl = null;
function goalTag() {
  const c = grid.querySelector('.cell[data-c]'); if (!c) return;
  goalEl = document.createElement('div'); goalEl.className = 'goaltag'; goalEl.innerHTML = '<b>ゴール</b>';
  const k = [...grid.children].indexOf(c); goalEl.dataset.r = Math.floor(k / s.C); goalEl.dataset.j = k % s.C;
  c.classList.add('goal'); put(goalEl, pos(+goalEl.dataset.r, +goalEl.dataset.j)); boardEl.appendChild(goalEl);
}
function hideGoal() { goalEl?.remove(); goalEl = null; grid.querySelector('.cell.goal')?.classList.remove('goal'); }
// 海の面のお手本: 本物のペンギンの1羽が、うすい姿ではしから海へ落ちてみせる（はじめの3回だけ）。盤にさわったらすぐ消える。
const SEA_DEMO = 3;
let ghostEl = null;
function hideGhost() { ghostEl?.remove(); ghostEl = null; }
async function seaDemo(st) {
  if (window.__noTut || demo || (save.seaDemo || 0) >= SEA_DEMO && !SHOW) return;
  await wait(900);
  if (CUR !== st || s.moves || busy || sel || $('game').hidden) return;
  // いちばん長くすべって落ちる手（まっすぐ外へ出るもの）を見せる
  let best = null;
  for (const p of s.pens) for (const dir of Object.keys(DIR_V)) {
    if (p.kid || p.home) continue;
    const m = E.slide(E.clone(s), p.id, dir);
    if (!m?.fall || m.hole || m.cells.some(([r, j]) => r !== p.r && j !== p.j)) continue;
    if (!best || m.cells.length > best.cells.length) best = { p, dir, cells: m.cells };
  }
  if (!best) return;
  if (!SHOW) { save.seaDemo = (save.seaDemo || 0) + 1; persist(); }
  const { p, dir, cells } = best, [dx, dy] = DIR_V[dir], from = pos(p.r, p.j), last = cells.length ? pos(...cells[cells.length - 1]) : from;
  const off = { x: last.x + dx * cs * .8, y: last.y + dy * cs * .8 }, at = q => ({ left: q.x + 'px', top: q.y + 'px' });
  hideGhost();
  const g = ghostEl = document.createElement('div');
  g.className = 'pg otehon'; g.innerHTML = A.penguin(p.c); put(g, from); boardEl.appendChild(g);
  try {
    await g.animate([at(from), at(off)], { duration: 260 + 110 * cells.length, easing: 'ease-in', fill: 'forwards' }).finished;
    if (ghostEl !== g) return;
    put(g, off); splash(off); pop('ドボン！', { x: Math.max(cs, Math.min(boardEl.clientWidth - cs, off.x)), y: off.y }, 'bad');
    await g.animate([{ transform: 'none', opacity: .6 }, { transform: 'translateY(30%) scale(.3)', opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished;
  } catch { /* 途中で消した */ }
  if (ghostEl === g) hideGhost();
}
$('area').addEventListener('pointerdown', hideGhost, true);
function hideFinger() { fingerEl?.remove(); fingerEl = null; slideEl?.remove(); slideEl = null; }
// さわったら消す。まだ1手も動いていなければ、少しおいてまた見せる（タップしただけ・カベの向きにすべらせただけで、お手本がなくならないように）
let fingerT = 0;
$('area').addEventListener('pointerdown', () => {
  if (!fingerEl && !fingerT) return;
  hideFinger(); clearTimeout(fingerT); const st = CUR;
  fingerT = setTimeout(() => { fingerT = 0; if (CUR === st && L === 0 && s && !s.moves && !busy && !lastHint && !fingerEl && !$('game').hidden && $('over').hidden) showFinger(); }, 2200);
}, true);

// スタート直後に、各ペンギンと同じ色のおうちを一緒にぴょこっと動かして対応を見せる
function pulseNests() {
  const all = [...grid.querySelectorAll('.cell[data-c]'), ...els.values()];
  all.forEach(e => e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 420, delay: 80, easing: 'ease-out' }));
}

// i: 面番号。デイリーなど一覧にない面は stage を渡す（このとき L は -1）
// keep: 続きから戻った面が、新しい版で差しかわっていたとき。始めたときの盤面のまま最後まで遊べるようにする（was の印つき）
function start(i, stage, keep) {
  // P77 章のとびら: 第2章から、その章のはじめの面を初めて遊ぶときだけ
  if (!stage && !keep && i > 0 && i % 10 === 0 && !SHOW && !demo && !window.__noTut && STAGES[i] && !starsOf(STAGES[i]) && !save.door?.[chapOf(i)]) { (save.door ||= {})[chapOf(i)] = 1; persist(); stopDemo(); chapDoor(chapOf(i)).then(() => start(i)); return; } // 検査（__noTut）では出さない
  stopDemo(); visit.fresh = false;
  if (!stage && i === 9 && noteOk() && !save.note?.sneak && STAGES.length > 30 && !starsOf(STAGES[30])) loadPractice().catch(() => { }); // P84 ちょい見せの面を先に読んでおく（「つぎへ」ですぐカードが出るように）
  const st = stage || keep || STAGES[i];
  L = stage ? -1 : i; CUR = st; show('game');
  if (L >= 0) { save.lastCh = chapOf(L); save.lastSt = st.id; persist(); }
  setCh(L >= 0 ? chapOf(L) : st.ch || st.ev || save.lastCh || 1);
  if (st.daily || st.endless) Snd.style(st.daily ? 'daily' : 'endless');
  s = E.load(st);
  if (st.opt == null) st.opt = E.solve(st); // 開発中にoptを書いていないマップでも遊べるように
  s.opt = st.opt;
  hist = []; sel = null; busy = false; queue = []; undoQueued = resetQueued = false; hintQueued = false; Hints.reset(); paidKey = null; holeTold = false; moveLog = []; moveSeq = []; fork = null; stopFork?.(); ruleWas = null; dropBoard(); hintCount = 0; lastHint = null; newBoard(st); clearHint(); $('hb').classList.remove('glow'); $('ud').classList.remove('stuck');
  resetClock();
  $('over').hidden = true; $('over').classList.remove('endless');
  $('oRetry').textContent = 'もう一度'; $('oSel').hidden = false;
  $('hb').hidden = !!st.practice; // P58 れんしゅうはヒントなし（券を使わない）
  $('lvn').textContent = st.practice ? '練' : st.id === 'custom' ? '?' : st.moved ? '岩' : st.daily ? D.label(st.daily) : st.endless ? '∞' + st.endless : st.ev ? EV[st.ev].mark + st.evn : i + 1;
  setJa($('hint'), s.sea ? '🌊 はしにカベなし！|すべりでるとドボン！' : L === 0 && st.id !== 'custom' ? 'ぶつかるまで 止まらないよ' : L === 1 ? '目標の手数で 帰ると ★3つ！' : 'ペンギンをスワイプ。タップすると向きが出るよ');
  $('hint').classList.toggle('sea', s.sea);
  $('hint').style.visibility = !s.sea && L >= 2 ? 'hidden' : ''; // 3面からは、同じ操作の説明をくりかえさない（場所は残す）
  $('tm').parentElement.style.visibility = L >= 0 && L < 7 ? 'hidden' : ''; // 1〜7面はタイマーを見せない（せかされて見えるので。記録はとる）
  hideFinger(); hideGhost(); hideGoal();
  boardEl.classList.toggle('sea', s.sea);
  boardEl.classList.toggle('wall', !s.sea);
  grid.innerHTML = s.t.map(r => r.map(t => {
    const n = E.TILES[t].nest;
    if (E.TILES[t].arrow) return `<div class="cell turn" data-dir="${t}">${A.turn(t)}</div>`; // P43 矢印の氷
    if (E.TILES[t].warp) return `<div class="cell warp" data-w="${t}">${A.warp(t)}</div>`; // P50 ワープのあな
    return `<div class="cell${t === '#' ? ' rock' : t === '*' ? ' flake' : ''}"${n ? ` data-c="${n}"` : ''}>${t === '#' ? '<i></i>' : n ? A.home(t) : t === '*' ? A.snow() : ''}</div>`;
  }).join('')).join('');
  fishAll = s.fish.map(f => [...f]);
  for (const [r, j] of fishAll) { const c = cellEl(r, j); c.classList.add('fish'); c.innerHTML = A.fish(); }
  els.forEach(e => e.remove()); els.clear();
  for (const p of s.pens) {
    const e = document.createElement('div');
    e.className = p.kid ? 'pg kid' : 'pg'; e.innerHTML = A.penguin(p.c); e.dataset.c = p.c;
    e.setAttribute('role', 'button'); e.setAttribute('aria-label', A.NAME[p.c] + 'のペンギン');
    if (!p.kid) e.addEventListener('pointerdown', ev => down(ev, p.id));
    else e.addEventListener('pointerdown', ev => { ev.stopPropagation(); kidTap(p); }); // 子ペンギンは自分では動かない
    boardEl.appendChild(e); els.set(p.id, e);
  }
  layout(); hud(); markHomes(); paintIce();
  showIntro(st); if (s.sea) seaDemo(st); drawLives(); drawUndo(); saveResume(); pickLast();
  if (!st.practice) Mx.track('start', { st: mSt(st), kind: mKind(st), opt: s.opt });
}

function layout() {
  if (!s) return;
  const area = $('area');
  const w = area.clientWidth, h = area.clientHeight;
  pad = parseFloat(getComputedStyle(boardEl).paddingLeft) || PAD; // 外枠の太さ（v43 で 16px）。駒の位置もこれで合わせる
  cs = Math.max(22, Math.floor(Math.min((w - pad * 2) / s.C, (h - pad * 2 - 16) / s.R, 72))); // 低い画面（LINEの中 360×460）で7行でも下のボタンが出るよう、最小は22px
  document.documentElement.style.setProperty('--cs', cs + 'px');
  grid.style.gridTemplateColumns = `repeat(${s.C}, ${cs}px)`;
  place(); showArrows(); liftBoard(); drawSea();
  for (const e of [fingerEl, goalEl]) if (e) put(e, pos(+e.dataset.r, +e.dataset.j)); // 大きさが変わったら、指とゴールの札も合わせ直す
  if (slideEl) { const p = s.pens[0]; put(slideEl, pos(p.r, p.j)); }
}
// 海の面の絵（オーナー 2026-12-27 B案「はしが割れた流氷」）: 盤=割れた氷の板（.slab）、まわり=画面いっぱいの海と氷のかけら（#seaBg）。
// 線で囲むと「止まるカベ」に見えるので、枠は描かない。大きさが変わったときだけ描き直す。
let seaKey = '';
function drawSea() {
  if (!s.sea) { boardEl.querySelector('.slab')?.remove(); seaKey = ''; return; }
  const ar = $('app').getBoundingClientRect(), br = $('area').getBoundingClientRect(), W = boardEl.offsetWidth, H = boardEl.offsetHeight;
  if (!br.width || !W) return;
  const w = Math.round(ar.width), bx = br.left - ar.left + (br.width - W) / 2, by = br.top - ar.top + (br.height - H) / 2; // 盤は #area の真ん中（クリア画面で盤が動いていても、もとの場所で描く）
  const key = [w, Math.round(ar.height), Math.round(bx), Math.round(by), W, H].join();
  if (key === seaKey) return;
  seaKey = key;
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; // いつも同じ形に割れる
  const n1 = v => v.toFixed(1), poly = q => 'M' + q.map(p => p.map(n1).join(' ')).join('L') + 'Z';
  // 氷の板: 各辺を11に分けて、外へ内へでこぼこさせる
  const a = 8, x1 = W - a, y1 = H - a, pts = [];
  for (const [ax, ay, ex, ey, nx, ny] of [[a, a, x1, a, 0, -1], [x1, a, x1, y1, 1, 0], [x1, y1, a, y1, 0, 1], [a, y1, a, a, -1, 0]])
    for (let i = 0; i < 11; i++) { const k = (i + (i ? (rnd() - .5) * .5 : 0)) / 11, o = i ? (rnd() - .35) * 9 : -5; pts.push([ax + (ex - ax) * k + nx * o, ay + (ey - ay) * k + ny * o]); }
  const d = poly(pts);
  let slab = `<g transform="translate(0 15)" fill="none" stroke="#fff" stroke-linejoin="round"><path d="${d}" stroke-width="13" opacity=".28"/><path d="${d}" stroke-width="5" stroke-dasharray="26 9 12 14" stroke-linecap="round" opacity=".85"/></g>`;
  for (let k = 14; k > 0; k -= 2) slab += `<path d="${d}" transform="translate(0 ${k})" fill="${k > 8 ? '#3f97d6' : '#86cdf3'}"/>`; // 氷の厚み
  boardEl.querySelector('.slab')?.remove();
  boardEl.insertAdjacentHTML('beforeend', `<svg class="slab" width="${W}" height="${H}" aria-hidden="true">${slab}<path d="${d}" fill="#f7fcff"/></svg>`);
  // 海: 盤の少し上から画面の下まで
  const top = Math.max(0, by - 34), h = Math.ceil(ar.height - top);
  const wave = y => { let p = `M-52 ${y}`; for (let x = -52; x < w + 52; x += 52) p += 'q13 -7 26 0t26 0'; return p + `V${h}H-52Z`; };
  let sea = `<path d="${wave(8)}" fill="#fff" opacity=".9"/><path d="${wave(13)}" fill="#1b86e3"/><linearGradient id="seaG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1b86e3" stop-opacity="0"/><stop offset="1" stop-color="#062f77"/></linearGradient><rect y="24" width="${w}" height="${h}" fill="url(#seaG)"/>`;
  let rip = ''; for (let y = 34, k = 0; y < h; y += 26, k++) for (let x = (k % 2) * 34 - 10; x < w; x += 68) rip += `M${x} ${y}q7 -6 14 0t14 0`;
  sea += `<path d="${rip}" fill="none" stroke="#8fd0ff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>`;
  // はしから割れて流れていくかけら（場所は盤に対する割合。帯やボタンの後ろに回る）
  for (const [fx, fy, dx, dy, r, t] of [[0, .16, -4, 0, 7, 0], [0, .52, -6, 0, 5, 1], [0, .83, 0, 0, 8, .5], [1, .33, 4, 0, 8, 1], [1, .69, 5, 0, 5, 0], [1, .91, 2, 0, 7, 2], [.19, 0, 0, -11, 8, 0], [.28, 0, 0, -14, 4, 0], [.7, 0, 0, -11, 7, 1], [.25, 1, 0, 24, 9, 0], [.35, 1, 0, 30, 5, 0], [.77, 1, 0, 23, 8, 1], [.64, 1, 0, 30, 5, 1]]) {
    const x = bx + W * fx + dx, y = by - top + H * fy + dy;
    const c = poly([...Array(6)].map((_, i) => { const g = i / 6 * Math.PI * 2 + t; return [x + Math.cos(g) * r * (.75 + rnd() * .4), y + Math.sin(g) * r * .8 * (.75 + rnd() * .4)]; }));
    sea += `<path d="${c}" transform="translate(0 5)" fill="#5fb2e6"/><path d="${c}" fill="#f7fcff"/>`;
  }
  $('seaBg').style.top = top + 'px';
  $('seaBg').innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${sea}</svg>`;
}
let relay = false; // すべっている間に大きさが変わったら、止まってから合わせ直す
new ResizeObserver(() => { if (busy) relay = true; else layout(); }).observe($('area'));
const relayout = () => { if (relay) { relay = false; layout(); } };

const pos = (r, j) => ({ x: pad + cs * (j + .5), y: pad + cs * (r + .5) });
const put = (e, p) => { e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; };
const cellEl = (r, j) => grid.children[r * s.C + j];
function place() {
  for (const p of s.pens) {
    const e = els.get(p.id); put(e, pos(p.r, p.j));
    e.classList.toggle('home', p.home); e.classList.toggle('sel', sel === p.id);
    if (p.home) e.dataset.face = 'home'; else if (e.dataset.face === 'home') delete e.dataset.face; // P49 もどすでおうちから出たら、ふつうの顔に
  }
}
// P49 ペンギンの表情（デザイン v32）: ぶつかった・落ちたは0.4秒だけ。おうちに帰ったら付けたまま。
function face(e, f) {
  if (!e) return;
  clearTimeout(e._face); e.dataset.face = f;
  if (f !== 'home') e._face = setTimeout(() => { if (e.dataset.face === f) { if (e.classList.contains('home')) e.dataset.face = 'home'; else delete e.dataset.face; } }, 400);
}
// 割れる氷の見た目（x=ひび, z=割れそう, _=穴）を今の盤面に合わせる（戻すにも対応）
// 絵の段階 hp: x=2(ひび) z=1(割れそう) _=0(穴)。変わったマスには .hit を付けてぷるっとさせる。
const HP = { x: 2, z: 1, _: 0 };
let holeTold = false; // 「穴になった！」はひと挑戦に1回だけ
function paintIce() {
  if (!s.dyn) return;
  s.t.forEach((row, r) => row.forEach((t, j) => {
    if (!(t in HP)) return;
    const c = cellEl(r, j), hp = String(HP[t]);
    if (c.dataset.hp === hp) return;
    const hit = c.dataset.hp != null;
    if (hit && hp === '0' && !holeTold) { holeTold = true; $('bRule').classList.remove('sea'); $('bRule').classList.add('alert'); setJa($('bRule'), '🕳 穴になった！入ると落ちるよ'); $('band').animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 300 }); }
    c.classList.add('crack'); c.dataset.hp = hp; c.innerHTML = A.crack(HP[t]);
    if (hit) { c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); }
  }));
}
// 子ペンギン（第6章）: タップされたら親を小さく光らせて教える。クリアしたら親のおうちへぴょんと入る。
const MIX_TIP = '🌀 ごちゃまぜ！<wbr><span class="nw">海・ひびの氷・</span><wbr><span class="nw">さかなが全部出るよ</span>'; // 第7章のはじめ（語の途中で折り返さないように HTML で）
const FISH_TIP = '🐟 さかなの上をすべると取れるよ。ぜんぶ取るとコンプリート！'; // 第5章のはじめの面（並び順で出す）
const TURN_TIP = () => `🔄 やじるしの氷にのると、<wbr>その向きに曲がるよ<span class="cks">${A.turn('^')}${A.turn('>')}</span>`; // P43 第9章の81面（企画係の文、デザイン v26）
const WARP_TIP = () => `同じ色のあなはつながってるよ。<wbr>入ると反対から出てくるよ<span class="cks">${A.warp('o')}${A.warp('o')}</span>`; // P50 第10章の91面（企画係の文、デザイン v35）
const KID8_TIP = ['🐧 こどももひびをふむよ。親子で通ると1回で穴に！', '🕳 こどもが穴に落ちたら元の場所にもどるよ']; // P37 第8章の71・72面（企画係で確定）
const KID_TIP = 'こどもは親のうしろについてくるよ。ほかのペンギンにとって、こどもはカベになるよ。';
function kidTap(k) {
  if (busy) return;
  const pe = els.get(k.kid), ke = els.get(k.id); if (!pe) return;
  pe.classList.add('parent'); setTimeout(() => pe.classList.remove('parent'), 2000);
  ke.classList.remove('nope'); void ke.offsetWidth; ke.classList.add('nope'); setTimeout(() => ke.classList.remove('nope'), 400);
  const par = s.pens.find(p => p.id === k.kid); kidSay('親を動かしてね', par);
  Snd.play('tap');
}
function kidSay(text, at) { // ペンギンの上に小さな吹き出し（1つだけ）
  boardEl.querySelector('.kidmsg')?.remove();
  const m = document.createElement('div'); m.className = 'kidmsg'; m.textContent = text;
  put(m, pos(at.r, at.j)); boardEl.appendChild(m); setTimeout(() => m.remove(), 2000);
}
// 親が自分の子にぶつかって動けないとき: 子が首をふって「こどもがじゃま！」
function kidBlocks(id, dir) {
  const p = s.pens.find(q => q.id === id), [dr, dc] = E.DIRS[dir];
  const k = s.pens.find(q => q.kid === id && q.r === p.r + dr && q.j === p.j + dc); if (!k) return;
  const ke = els.get(k.id); ke.classList.remove('nope'); void ke.offsetWidth; ke.classList.add('nope'); setTimeout(() => ke.classList.remove('nope'), 400);
  kidSay('こどもがじゃま！', k);
}
async function kidsHome() {
  const jobs = [];
  for (const k of s.pens.filter(p => p.kid)) {
    const par = s.pens.find(p => p.id === k.kid), e = els.get(k.id);
    const a = pos(k.r, k.j), b = pos(par.r, par.j), mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - cs * .6 };
    jobs.push(e.animate([a, mid, b].map((p, i) => ({ left: p.x + 'px', top: p.y + 'px', transform: i === 2 ? 'scale(.4)' : 'none', opacity: i === 2 ? 0 : 1 })),
      { duration: 480, easing: 'ease-in-out', fill: 'forwards' }).finished);
  }
  if (jobs.length) { Snd.play('home'); await Promise.all(jobs); }
}
// 魚（P15）: 取ったら .got でぴょんと消える。戻す・最初からでは戻ってくる。
let fishAll = [];
const hasFish = (st, r, j) => st.fish.some(f => f[0] === r && f[1] === j);
function gotFish(r, j) {
  const c = cellEl(r, j);
  if (hasFish(s, r, j) || !c.classList.contains('fish') || c.classList.contains('got')) return;
  c.classList.add('got'); Snd.play('fish');
  setTimeout(() => { if (!hasFish(s, r, j) && c.classList.contains('got')) { c.classList.remove('fish', 'got'); c.innerHTML = ''; } }, 450);
}
function paintFish() {
  for (const [r, j] of fishAll) {
    const c = cellEl(r, j);
    if (hasFish(s, r, j)) { if (!c.classList.contains('fish') || c.classList.contains('got')) { c.classList.remove('got'); c.classList.add('fish'); c.innerHTML = A.fish(); } }
    else gotFish(r, j);
  }
}
const fishGot = () => s.fish0 - s.fish.length;
// おうちに帰ったペンギンのマスを「うまった」見た目にする（戻すにも対応）
function markHomes() {
  grid.querySelectorAll('.cell.done').forEach(c => c.classList.remove('done'));
  for (const p of s.pens) if (p.home) cellEl(p.r, p.j).classList.add('done');
}
// 手数の表（オーナー 2026-12-29）: 目標（最短）・いま・あと を大きくならべ、下に目標の数だけのメモリ。目標をこえたら「あと」が赤い「オーバー」に変わる
function drawGoal() {
  const g = $('mvs'), o = s.opt > 0 ? s.opt : 0, left = o - s.moves, over = !!o && left < 0;
  if (+$('mv').textContent !== s.moves) { g.classList.remove('tick'); void g.offsetWidth; g.classList.add('tick'); }
  $('mv').textContent = s.moves;
  $('op').textContent = o || '?';
  $('lfL').textContent = over ? 'オーバー' : 'あと';
  $('lf').textContent = o ? Math.abs(left) : '?';
  g.classList.toggle('excess', over);
  const p = $('mPips');
  if (p.children.length !== o) p.innerHTML = '<i></i>'.repeat(o);
  [...p.children].forEach((e, i) => e.classList.toggle('on', i < s.moves));
  // いま帰ったら★いくつか。最短をこえた瞬間に3つ目が落ち、「さいしょから」が光る（「もどす」で手数がもどれば★ももどる）
  const n = o ? E.stars(s.moves, o) : 0, m = $('mSt'), was = +m.dataset.n;
  m.hidden = !o || !!CUR?.endless || !!CUR?.practice;
  if (was !== n) { m.dataset.n = n; m.setAttribute('aria-label', `いま帰ると ★${n}`); [...m.children].forEach((e, i) => { e.classList.toggle('on', i < n); e.classList.toggle('drop', s.moves > 0 && i >= n && i < was); }); }
  $('rs').classList.toggle('glow', over && !m.hidden && !E.won(s));
}
function hud() {
  drawGoal();
  barFit();
  $('ud').disabled = !hist.length;
  $('bFish').hidden = !s.fish0;
  if (s.fish0) { $('bFish').innerHTML = `${A.fish()}<b>${fishGot()}</b>/${s.fish0}`; $('bFish').classList.toggle('all', !s.fish.length); }
  const st = CUR, free = st ? Hints.free(st) : 0, left = st ? Hints.left(st) : 0;
  $('hn').textContent = free ? free : left ? '🎟' + left : '0';
  $('hb').classList.toggle('zero', !left); $('hb').classList.toggle('ticket', !free && !!left);
}
let retryAt = 0; // クリア画面の「もう一度／わかれ道から」を押した時刻。低い画面では同じ場所に「さいしょから」が来るので、二度押しの2回目を0.4秒だけ受けつけない
const justRetried = () => performance.now() - retryAt < 400;
let resetQueued = false; // 動いている間に押された「さいしょから」は、動きが終わってからやる（「もどす」と同じ）
$('rs').onclick = () => {
  if (justWon() || justRetried()) return;
  if (busy) { if (!CUR?.endless && !E.won(s)) { resetQueued = true; queue = []; } return; }
  if (CUR?.endless && s.moves > 0) { if (loseLife()) return void setTimeout(endlessOver, 700); }
  const keep = elapsed(), was = keep > 0; start(L, L < 0 ? CUR : undefined, CUR?.was ? CUR : undefined); clock.acc = keep; if (was) startClock(); }; // 最初からでもタイムは続く
// 動いている間（おうちに入る演出など）に押された「戻す」は、終わってからやる
let undoQueued = false;
const UNDO_ENDLESS = 3; // エンドレスの「戻す」は1面3回まで（ライフ制が効くように）
const undoLeft = () => run && CUR?.endless ? Math.max(0, UNDO_ENDLESS - (run.undo?.[CUR.endless] || 0)) : Infinity;
function drawUndo() { $('ud').textContent = undoLeft() === Infinity ? 'もどす' : `もどす ${undoLeft()}`; }
$('ud').onclick = () => { if (justWon() || justRetried()) return; if (busy) { if (hist.length && undoLeft() > 0) { undoQueued = true; queue = []; } return; } if (!hist.length) return;
  if (undoLeft() <= 0) { Snd.play('nope'); hintMsg('この面はもうもどせないよ', true); setTimeout(() => boardEl.querySelector('.hintmsg.top')?.remove(), 2500); return; }
  if (CUR?.endless) { run.undo = run.undo || {}; run.undo[CUR.endless] = (run.undo[CUR.endless] || 0) + 1; drawUndo(); }
  clearHint(); s = hist.pop(); sel = null; moveLog.pop(); moveSeq.pop(); saveResume(); Snd.play('undo'); place(); markHomes(); paintIce(); paintFish(); hud(); showArrows(); afterMove(); };

// ---------- P34 リロードしても同じ盤面から再開 ----------
// LINE の中ではアプリが裏で再読み込みされることがあるので、遊んでいる面と手順をタブの中（sessionStorage）に残す。
// 本編・デイリー・クリスマスだけ。エンドレス・おためし・ともだちの問題（URL に載っている）は残さない。
// クリアしたとき・ほかの画面に出たときに消す。
const RESUME_KEY = key('penguin-slide-resume-v1');
function resumeRef(st) {
  if (!st || st.endless || st.from || st.practice || st.id === 'custom') return null;
  if (st.moved) return { moved: { map: st.map, opt: st.opt, edge: st.edge, ymd: st.moved } };
  if (st.daily) return { daily: st.daily, d0: st.day0 }; // d0: 面を開いた日（0時をまたいで戻っても引きつぐ）
  if (st.ev) return { ev: st.ev, evn: st.evn };
  return L >= 0 && st.id ? { st: st.id, v: st.v || 0 } : null;
}
function saveResume() {
  if (demo) return;
  const ref = resumeRef(CUR);
  try { if (ref && s && !E.won(s)) sessionStorage.setItem(RESUME_KEY, JSON.stringify({ ...ref, app: VERSION, b: CUR, moves: moveSeq, ms: Math.round(elapsed()), hu: Hints.used, hc: hintCount, hm: moveLog.map(m => m.hint ? 1 : 0) })); } catch { /* 保存できない環境では何もしない */ }
}
function clearResume() { try { sessionStorage.removeItem(RESUME_KEY); } catch { } }
addEventListener('pagehide', () => { if (!$('game').hidden) { saveResume(); nearQuit(); mQuit(); Mx.flush(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && !$('game').hidden) { saveResume(); nearQuit(); } });
// 手順をアニメなしで進めて、その盤面にする（つづきから・わかれ道から）。クリアの形になったら false
function replay(moves) {
  for (const [id, dir] of moves) {
    const before = E.clone(s), res = E.slide(s, id, dir);
    if (!res) break;
    hist.push(before); moveLog.push({ fall: !!res.fall, hint: false, by: res.by }); moveSeq.push([id, dir]);
    if (E.won(s)) return false;
  }
  holeTold = s.t.flat().includes('_');
  for (const [fr, fj] of fishAll) if (!hasFish(s, fr, fj)) { const c = cellEl(fr, fj); c.classList.remove('fish', 'got'); c.innerHTML = ''; }
  place(); markHomes(); paintIce(); hud(); pickLast(); showArrows();
  return true;
}
async function resumeGame() {
  let r = null;
  try { r = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null'); } catch { }
  if (!r || !Array.isArray(r.moves)) return false;
  let i = -1, st = null, keep;
  let kept = null; try { if (r.b?.map && r.b.opt > 0 && !E.check(r.b).length) kept = r.b; } catch { } // 始めたときの盤面
  try {
    if (r.st) { i = STAGES.findIndex(x => x.id === r.st); if (i < 0) return clearResume(), false;
      if (kept && kept.id === r.st && (r.app !== VERSION || kept.was)) { const b = STAGES[i], sig = x => JSON.stringify([x.map, x.opt, x.edge || '']); if (sig(b) !== sig(kept)) keep = { ...kept, was: 1 }; } // 途中で新しい版になり盤面や最短が変わった: 始めたときのまま続ける
      else if (!(DEV || unlocked(i)) || (r.v || 0) !== (STAGES[i].v || 0)) return clearResume(), false; }
    else if (r.moved) { st = movedStageOf(r.moved); if (E.check(st).length) return clearResume(), false; }
    else if (D.isYmd(r.daily) && r.daily <= D.jstDate()) { st = kept?.daily === r.daily ? { ...kept } : await dailyOf(r.daily); st.day0 = D.isYmd(r.d0) && r.d0 <= D.jstDate() ? r.d0 : D.jstDate(); }
    else if (EV[r.ev]) st = kept?.ev === r.ev && kept.evn === r.evn ? { ...kept } : (await loadEvent(EV[r.ev]))[r.evn - 1];
    else return clearResume(), false;
  } catch (e) { console.warn('[resume]', e); return false; }
  if (i < 0 && !st) return clearResume(), false;
  if (i >= 0) (save.door ||= {})[chapOf(i)] = 1; // 遊んでいた途中にもどるので、とびらは出さない（出すと start が早く戻り s が空のまま進む）
  start(i, st || undefined, keep);
  if (!replay(r.moves)) start(i, st || undefined, keep); // 念のため: クリア済みの形なら最初から
  // ヒントの使用（無料3回の残り・「じぶんの力で」・シェアの💡）も戻す
  Hints.used = r.hu || 0; hintCount = r.hc || 0;
  (r.hm || []).forEach((h, k) => { if (moveLog[k]) moveLog[k].hint = !!h; });
  hud(); hideFinger();
  clock.acc = r.ms || 0; tick();
  saveResume();
  if (r.moves.length) afterMove(); // つづきの盤面が行き止まりなら、もどってすぐ知らせる
  if (r.moves.length) { // v19 緑の帯で「つづきから」を知らせる（2秒）
    hintMsg('🔄 さっきのつづきから', true); const m = boardEl.querySelector('.hintmsg'); m.classList.add('resume');
    setTimeout(() => m.remove(), 2000);
  }
  return true;
}

// ---------- ヒント「次の一手」 ----------
// 回数の数え方はここ1か所。あとで「広告を見て+1」「ヒント券」に差し替えるときは Hints だけを変える。
// 無料ヒントは「挑戦ごとに3回」（もう一度・最初から・次の面で3回に戻る）。きょうの1問だけは「その日の1問につき3回」で、日付キーで保存。
// 4回目からは「ヒント券」(save.tickets) を1枚使う。券は章クリアで+3、きょうの1問で+1。
const Hints = {
  PER_STAGE: 3,
  used: 0, // 今の挑戦で使った無料ヒント（start() で 0 に戻す）
  usedOf(st) { return st.daily ? (save.daily[st.daily]?.hints || 0) : this.used; },
  free(st) { return Math.max(0, (st.endless ? 1 : this.PER_STAGE) - this.usedOf(st)); },
  left(st) { return this.free(st) + (st.endless ? 0 : save.tickets || 0); },
  use(st) {
    if (this.free(st)) { if (st.daily) { const d = (save.daily[st.daily] ||= {}); d.hints = (d.hints || 0) + 1; } else this.used++; }
    else if (save.tickets > 0) save.tickets--;
    else return false;
    persist();
    return true;
  },
  reset() { this.used = 0; },
  addTickets(n) { save.tickets = (save.tickets || 0) + n; persist(); hud(); }, // 広告視聴・購入などで券を足す口
};
const DIR_MARK = { up: '↑', right: '→', down: '↓', left: '←' };
const DIR_V = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
// 盤面のキー。ひびの氷がある面は、同じ並びでも割れ方で答えが変わるので氷のようすも入れる
const posKey = st => st.pens.map(p => p.r + ',' + p.j).join(';') + (st.dyn ? '|' + st.t.map(r => r.join('')).join('') : '');
function clearHint() {
  boardEl.classList.remove('hinting');
  boardEl.querySelectorAll('.hintme,.hint').forEach(e => e.classList.remove('hintme', 'hint'));
  boardEl.querySelectorAll('.hintmsg').forEach(e => e.remove());
}
// P23 日本語の折り返し: 文節（単語）のあいだにだけ改行の候補を入れる（CSS は word-break:keep-all）。
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
const esc = t => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function setJa(el, text) { // text の中の | はそこで折ってよい印（文節の区切りがかなだけで見つからないとき用）
  if (text.includes('|')) { el.innerHTML = text.split('|').map(t => { const d = document.createElement('span'); setJa(d, t); return d.innerHTML; }).join('<wbr>'); return; }
  if (!SEG) { el.textContent = text; return; }
  const parts = []; let cur = '';
  for (const { segment, isWordLike } of SEG.segment(text)) {
    // 助詞・記号などは前の語にくっつける
    if (cur && /[！。、？]$/.test(cur) && !/^[！。、？）」]/.test(segment)) { parts.push(cur); cur = ''; }
    if (cur && !(/ド$/.test(cur) && segment === 'ボン') && (isWordLike && /^[\p{Script=Han}\p{Script=Katakana}A-Za-z0-9🌊🧊❄🕳🏁🔥]/u.test(segment) || /^[「（]/.test(segment)) && !/[「（]$/.test(cur) && !(/[0-9]$/.test(cur) && /^\p{Script=Han}/u.test(segment))) { parts.push(cur); cur = ''; } // 数字のすぐ後ろの漢字（1問・3回・10面）と「ド／ボン」では折らない
    cur += segment;
  }
  if (cur) parts.push(cur);
  el.innerHTML = parts.map(esc).join('<wbr>');
}
function hintMsg(text, top = false) { // top: 盤の上に出す（下のボタンに重ねない）
  boardEl.querySelectorAll('.hintmsg').forEach(e => e.remove());
  const m = document.createElement('div'); m.className = 'hintmsg' + (top ? ' top' : ''); setJa(m, text); boardEl.appendChild(m);
}
// 探索は Worker で（使えない環境ではその場で計算）
let worker = null, wn = 0;
const waiting = new Map();
try {
  worker = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = e => { waiting.get(e.data.n)?.(e.data.stage ?? e.data.path); waiting.delete(e.data.n); };
  worker.onerror = () => { worker = null; waiting.forEach(f => f(undefined)); waiting.clear(); };
} catch (e) { worker = null; }
const plain = state => ({ ...state, pens: state.pens.map(p => ({ ...p })) });
// 急がない計算（わかれ道さがし・あしたの面づくり）は、ヒントを待たせないように使い捨ての Worker で。返り値の関数で途中でやめられる
function aside(msg, done) {
  let w; try { w = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' }); } catch { return () => {}; }
  w.onerror = () => w.terminate();
  w.onmessage = e => { w.terminate(); done(e.data.value); };
  w.postMessage({ n: 0, v: VERSION, ...msg });
  return () => w.terminate();
}
// 面づくり（どこまでもの次の面・きょうの1問の先作り）も使い捨ての Worker で。Worker が使えない環境ではその場で計算（calc）
function stageAside(msg, calc) {
  return new Promise(ok => {
    let w; try { w = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' }); } catch { return ok(calc()); }
    w.onerror = () => { w.terminate(); ok(calc()); };
    w.onmessage = e => { w.terminate(); ok(e.data.stage || calc()); };
    w.postMessage({ n: 0, v: VERSION, ...msg });
  });
}
// ---- 「まだ解けるか」と「次の一手」の調べもの（行き止まりの知らせ・ヒント）----
// 専用の Worker に頼む。[0] = まだ解けるか（手早い。E.probe）、[1] = ヒントの手順（最短。E.plan）。それぞれ1つずつ。
// 新しい調べものを頼むときに同じ係の前のが終わっていなければ、Worker ごと止めて作り直す（もう変わった盤面の計算を待たない。
// 広い面でつづけて動かしても、知らせとヒントが遅れない）。Worker が使えない端末では、その場で計算する
const jobs = [{ w: null, ok: null }, { w: null, ok: null }]; // w: null = まだ作っていない / false = 使えない。ok: 返事を待っている調べものの受け口
function dropJob(j) { if (!j.ok) return; j.w.terminate(); j.w = null; const f = j.ok; j.ok = null; f(null); } // null = とりやめ
function ask(state, exact) {
  const j = jobs[+exact], here = () => exact ? E.plan(state) : E.probe(state);
  dropJob(j);
  if (j.w === null) {
    try {
      const w = j.w = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = e => { if (j.w !== w) return; const f = j.ok; j.ok = null; f?.(e.data); };
      w.onerror = () => { if (j.w !== w) return; w.terminate(); j.w = false; const f = j.ok; j.ok = null; f?.({}); };
    } catch (e) { j.w = false; }
  }
  if (!j.w) return Promise.resolve(here());
  return new Promise(ok => { j.ok = ok; j.w.postMessage({ n: 0, v: VERSION, s: plain(state), ...(exact ? {} : { kind: 'probe' }) }); })
    .then(r => r && r.path === undefined ? here() : r); // 返事に path がない（版のちがう計算係・Worker がこわれた）: その場で計算
}
// known: いまの盤（面）で分かったこと。盤面のキー → null（もう解けない）／ { id, dir, best, tried }（解ける。その盤面からの一手）
//   best = 最短の道の一手。tried = 最短さがしが広すぎて終わらなかった（これ以上は調べない）
// 「さいしょから」でも同じ盤なら残す（行き止まりも次の一手も、盤面だけで決まるので）。盤が変わったら作り直す
let known = new Map(), knownSig = '', looking = [null, null]; // looking[0/1] = { k, p } いま調べている盤面と、その返事
function newBoard(st) {
  jobs.forEach(dropJob); looking = [null, null];
  const sig = JSON.stringify([st.map, st.edge || '']);
  if (sig !== knownSig) { known = new Map(); knownSig = sig; }
}
// いまの盤面を調べる。exact = ヒント用（最短の一手まで）。
// 返り値（Promise）: { id, dir, … } = 解ける（その一手）／ null = 行き止まり（または広すぎて分からない）／ undefined = 調べている間に盤面が変わって、とりやめた
function look(exact) {
  const mem = known, k = posKey(s), v = mem.get(k);
  if (v === null || (v && (!exact || v.best || v.tried))) return Promise.resolve(v);
  if (v === undefined && hist.length && mem.get(posKey(hist[hist.length - 1])) === null) { mem.set(k, null); return Promise.resolve(null); } // 行き止まりから先は、どう動いても行き止まり
  const i = +exact;
  if (looking[i]?.k === k) return looking[i].p;
  const from = E.clone(s);
  const p = ask(from, exact).then(r => {
    if (looking[i]?.p === p) looking[i] = null;
    if (!r) return undefined;
    if (!r.path) { if (r.path === null) mem.set(k, null); return null; } // false（広すぎて分からない）は覚えない。知らせは同じ「行き止まりかも」
    const t = E.clone(from);
    for (const m of r.path) { const kk = posKey(t), had = mem.get(kk); if (had === undefined || (had && r.best && !had.best)) mem.set(kk, { id: m.id, dir: m.dir, best: !!r.best }); E.slide(t, m.id, m.dir); }
    const me = mem.get(k);
    if (exact && me && !me.best) me.tried = true;
    return me;
  });
  looking[i] = { k, p };
  return p;
}
// 同じ盤面で何度押しても、払うのは1回だけ（盤面が変わるまでは同じ答えを出し直すだけ）
let paidKey = null;
let hintQueued = false; // すべっている間に押された💡は、動きが終わってから1回だけ出す
async function showHint() {
  if (busy && !E.won(s)) { hintQueued = true; return; }
  if (busy || E.won(s) || !$('over').hidden) return;
  const st = CUR, paid = paidKey === posKey(s);
  clearHint();
  if (!paid && !Hints.left(st)) {
    Mx.track('hint', { zero: true, st: mSt(st) });
    if (M.adsOn()) { $('adAsk').hidden = false; Mx.track('ad', { kind: 'rewarded', step: 'ask' }); return; } // 動画は、見るか聞いてから

    if (L >= 0 && !st.endless) { hintMsg('「さいしょから」で ヒントが|3回に もどるよ', true); const b = $('rs'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); setTimeout(() => { b.classList.remove('nudge'); boardEl.querySelector('.hintmsg.top')?.remove(); }, 3500); return; }
    hintMsg('ヒント券がないよ。章クリアやきょうの1問でもらえるよ', true); return;
  }
  const k = posKey(s), stage = L;
  $('hb').classList.add('thinking');
  const m = await look(true);
  if (!looking[1]) $('hb').classList.remove('thinking'); // べつの盤面のヒントをまだ考えているなら、そのまま
  if (m === undefined || stage !== L || posKey(s) !== k || busy || !$('over').hidden) return; // 考えている間に動かした
  if (!m) { stuck(); return; }
  unstick();
  if (!paid) { const fr = Hints.free(st) > 0; Hints.use(st); paidKey = k; hintCount++; hud(); saveResume(); Mx.track('hint', { free: fr, tickets: save.tickets || 0, st: mSt(st) }); }
  sel = m.id; showArrows(); lastHint = { k, id: m.id, dir: m.dir };
  const p = s.pens.find(q => q.id === m.id), a = arrows[m.dir];
  boardEl.classList.add('hinting');
  els.get(m.id).classList.add('hintme');
  a.classList.add('hint'); a.style.setProperty('--dx', DIR_V[m.dir][0]); a.style.setProperty('--dy', DIR_V[m.dir][1]);
  hintMsg(`${A.NAME[p.c]}を ${DIR_MARK[m.dir]} にすべらせよう`);
  Snd.play('ready');
}
$('hb').onclick = showHint;
$('adNo').onclick = () => { $('adAsk').hidden = true; Mx.track('ad', { kind: 'rewarded', step: 'cancel' }); };
$('adYes').onclick = async () => {
  $('adAsk').hidden = true;
  if (await M.showRewarded()) { Mx.track('ad', { kind: 'rewarded', step: 'shown' }); Hints.addTickets(1); hud(); hintMsg('ヒント券を1まいもらったよ！もう一度押してね'); }
};
// 今の盤面からはもう解けない: 「戻す」をぷるっと揺らして知らせる（ヒント回数は使わない）
// 文は帯に出す（盤のペンギンや下のボタンに重ねない）。解ける形にもどったら、帯を元の文にもどす
let ruleWas = null;
function stuck() {
  const b = $('bRule');
  if (!ruleWas) {
    ruleWas = { html: b.innerHTML, cls: b.className };
    b.className = 'brule first'; setJa(b, '行き止まりかも。|もどしてみよう');
    $('band').animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 300 });
  }
  const u = $('ud'); u.classList.add('stuck'); u.classList.remove('nudge'); void u.offsetWidth; u.classList.add('nudge');
  u.addEventListener('animationend', () => u.classList.remove('nudge'), { once: true });
}
function unstick() { if (!ruleWas) return; $('bRule').innerHTML = ruleWas.html; $('bRule').className = ruleWas.cls; ruleWas = null; }
// 1手ごとに、裏で「まだ解けるか」を調べ、解けなくなっていたらその場で知らせる。
// v1.9.0 から全部の面で（それまでは30面までで、31面からは最短+2手をこえるまで知らせず、行き止まりに気づかないまま進めてしまっていた）。
// 「どこまでも」だけは今までどおり、最短+3手をこえてから（ライフと「もどす3回」で遊ぶ面なので）。お手本の再生中は調べない
const watching = () => !demo && !E.won(s) && (CUR?.endless ? s.opt > 0 && s.moves > s.opt + 3 : s.moves > 0);
function afterMove() {
  const over = s.opt > 0 && s.moves > s.opt + (L >= 30 ? 1 : 3) && !E.won(s); // 手数が最短+3（第4章からは+1）をこえたら💡を軽く光らせる
  $('ud').classList.remove('stuck');
  $('hb').classList.toggle('glow', over && Hints.left(CUR) > 0);
  if (!watching()) { unstick(); return; }
  const k = posKey(s);
  look(false).then(m => { if (m === undefined || posKey(s) !== k || busy) return; if (m) unstick(); else stuck(); });
  if (over && Hints.left(CUR) > 0) look(true); // 💡が光っている間は、押されたらすぐ出せるように最短の一手も用意しておく
}

function showArrows() {
  const p = sel && s.pens.find(q => q.id === sel);
  for (const d in arrows) {
    const a = arrows[d];
    const t = p && !p.home && !busy && E.slide(E.clone(s), p.id, d);
    if (!t) { a.classList.remove('on'); continue; }
    const [dr, dc] = E.DIRS[d], q = pos(p.r, p.j);
    put(a, { x: q.x + dc * cs * .78, y: q.y + dr * cs * .78 }); a.classList.add('on');
    a.classList.toggle('danger', !!t.fall); // 海に落ちる方向は赤い矢印
  }
  els.forEach((e, id) => e.classList.toggle('sel', id === sel));
  // 選んだペンギンと同じ色のおうちを光らせる
  grid.querySelectorAll('.cell[data-c]').forEach(c => c.classList.toggle('want', !!p && !p.home && c.dataset.c === p.c && !c.classList.contains('done')));
}

// 動かせるペンギンが1匹だけなら、選ばなくても画面のどこからでもスワイプで動く
const lastPen = () => { const rest = s.pens.filter(p => !p.home && !p.kid); return rest.length === 1 ? rest[0] : null; };
function pickLast() { const p = s.pens.filter(q => !q.kid).length > 1 && lastPen(); if (p) sel = p.id; }

// swipe / tap
let drag = null;
function down(ev, id) {
  if (demo) return;
  const p = s.pens.find(q => q.id === id);
  if (p.home) { els.get(id).animate([{ transform: 'none' }, { transform: 'rotate(-8deg)' }, { transform: 'rotate(8deg)' }, { transform: 'none' }], { duration: 300 }); return; }
  ev.preventDefault(); ev.stopPropagation();
  drag = { id, x: ev.clientX, y: ev.clientY, done: false };
}
addEventListener('pointermove', ev => {
  if (!drag || drag.done) return;
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (Math.hypot(dx, dy) < 12) return; // 第5期: 少し動かしただけで進む（大きくスワイプして LINE が閉じるのを防ぐ）
  drag.done = true; // 指を離す前でも、一定距離動いたら即スタート（気持ちよさ優先）
  sel = drag.id;
  go(drag.id, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
});
addEventListener('pointerup', () => {
  if (!drag) return; const d = drag; drag = null;
  if (!d.done && d.board) { sel = null; clearHint(); showArrows(); return; } // 盤の空いた所をタップ: 選ぶのをやめる
  if (!d.done) { sel = sel === d.id ? null : d.id; if (sel) Snd.play('tap'); showArrows(); }
});
addEventListener('pointercancel', () => { drag = null; });
// 盤の空いた所・盤のまわりからのスワイプ: 選んでいるペンギン、なければ指のいちばん近く（1.3マス以内）のペンギンを動かす
$('game').addEventListener('pointerdown', e => {
  if (e.target.closest('.pg,.arw,button,a') || demo || !s || $('game').hidden) return;
  // 指の近く（1.3マス以内）にペンギンがいれば、その子。いなければ、選んでいる子
  let id = null, best = Infinity;
  for (const q of s.pens) { if (q.home || q.kid) continue; const el = els.get(q.id); if (!el) continue; const r = el.getBoundingClientRect(), dd = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); if (dd < best && dd < r.width * 1.3) { best = dd; id = q.id; } }
  id ??= sel && s.pens.find(q => q.id === sel && !q.home) ? sel : lastPen()?.id ?? null;
  if (!id) { if (e.target.closest('#board')) { sel = null; clearHint(); showArrows(); } return; }
  e.preventDefault(); drag = { id, x: e.clientX, y: e.clientY, done: false, board: true };
});
// 画面のスクロールやひっぱる動きを止める（LINE の中で下にスワイプすると、ミニアプリが小さくなってしまうため）。
// 本当にスクロールできる入れ物（中身がはみ出している .card・ステージのリスト・章タブなど）の中だけは止めない
const scrollable = el => { for (; el && el !== document.body; el = el.parentElement) { const cs = getComputedStyle(el); if ((/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) || (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1)) return true; } return false; };
document.addEventListener('touchmove', e => { if (e.cancelable && !scrollable(e.target)) e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => {
  const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
  if (m && sel && !$('game').hidden) { e.preventDefault(); go(sel, m); }
});

const vib = ms => { if (save.set?.vib === false) return; try { navigator.vibrate?.(ms); } catch (e) {} };
const wait = ms => new Promise(r => setTimeout(r, ms));

// 盤面の上にふわっと出る文字（「おかえり！」「ドボン！」）
function pop(text, p, cls) {
  const t = document.createElement('div');
  t.className = 'pop ' + (cls || ''); t.textContent = text; put(t, p);
  boardEl.appendChild(t);
  t.animate([{ transform: 'translate(-50%,-30%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-110%) scale(1.1)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-160%) scale(1)', opacity: 0 }],
    { duration: 1100, easing: 'ease-out' }).finished.then(() => t.remove());
}
// 色マークがはじける演出（直線移動のみ）
function burst(p, c) {
  for (let k = 0; k < 10; k++) {
    const d = document.createElement('div');
    d.className = 'spark'; d.innerHTML = A.markSvg(c, k % 2 ? A.COL[c] : '#fff'); put(d, p);
    boardEl.appendChild(d);
    const a = k / 10 * Math.PI * 2, r = cs * (0.8 + (k % 3) * 0.2);
    d.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px),calc(-50% + ${Math.sin(a) * r}px)) scale(1)`, opacity: 0 }],
      { duration: 600, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => d.remove());
  }
  const ring = document.createElement('div');
  ring.className = 'ring'; ring.style.borderColor = A.COL[c]; put(ring, p); boardEl.appendChild(ring);
  ring.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.8)', opacity: 0 }], { duration: 550, easing: 'ease-out' }).finished.then(() => ring.remove());
}

// 手の記録（P14 デイリーの絵文字シェア用）: 1手ごとに {fall, hint}。戻すで1つ消す。hist[i] がその手の前の盤面。
// シェアには手順（どのペンギンをどっちへ）は出さず、1手ごとの良し悪しだけを出す:
//   🟩 最短の残り手数が1へった手 / ⬜ へらなかった手 / 🟥 海や穴に落ちた手 / 💡 ヒントどおりに動かした手
let moveLog = [], moveSeq = [], hintCount = 0, lastHint = null;
function moveMarks() {
  const states = [...hist, s], memo = new Map();
  const dist = i => { if (!memo.has(i)) memo.set(i, E.solveState(states[i])?.length ?? Infinity); return memo.get(i); };
  return moveLog.map((m, i) => m.hint ? '💡' : m.fall ? '🟥' : dist(i) - dist(i + 1) === 1 ? '🟩' : '⬜');
}
// 10手ごとに改行、3行まで（それより長い分は「…」）
function markLines(marks) {
  const rows = [];
  for (let i = 0; i < marks.length && rows.length < 3; i += 10) rows.push(marks.slice(i, i + 10).join(''));
  if (marks.length > 30) rows[2] += '…';
  return rows.join('\n');
}
// 例: 🐧きょうの1問 12/18 ⭐⭐⭐ 9手（最短9手） 🔥3日 💡0 ／ 🟩🟩⬜🟩…
function dailyShareText(st, n) {
  return `🐧きょうの1問 ${D.label(st.daily)} ${'⭐'.repeat(n)} ${s.moves}手（最短${s.opt}手）${streakNow() ? ` 🔥${streakNow()}日` : ''} 💡${hintCount}\n${markLines(moveMarks())}`;
}

// アニメ中に来た操作は順番にためておき（10手まで）、終わったらすぐ次を実行。ためている間は演出を短くする。
let queue = [];
const sp = ms => Math.round(ms * (queue.length ? .4 : 1) * (save.set?.fast ? .6 : 1)); // P41 「はやい」は 0.6 倍
function flushQueue() { if (resetQueued) { resetQueued = undoQueued = hintQueued = false; return $('rs').onclick(); } if (undoQueued) { undoQueued = false; hintQueued = false; return $('ud').onclick(); } const q = queue.shift(); if (q && !E.won(s)) return go(q.id, q.dir); if (hintQueued) { hintQueued = false; if (!E.won(s)) showHint(); } }
async function go(id, dir, auto) {
  if (demo && !auto) return; // P46 再生中はさわれない
  if (busy) { if (queue.length < 10) queue.push({ id, dir }); return; }
  if (!clock.on && !E.won(s)) startClock(); // タイマーは最初の1手から
  hideFinger();
  const hinted = !!lastHint && lastHint.k === posKey(s) && lastHint.id === id && lastHint.dir === dir;
  clearHint();
  const before = E.clone(s), loops0 = E.LOOPS;
  const r = E.slide(s, id, dir);
  const e = els.get(id);
  const [dr, dc] = E.DIRS[dir];
  if (!r) {
    Snd.play('nope'); kidBlocks(id, dir); face(e, 'bump');
    if (E.LOOPS > loops0) grid.querySelectorAll('.cell.turn,.cell.warp').forEach(c => { c.classList.remove('loop'); void c.offsetWidth; c.classList.add('loop'); setTimeout(() => c.classList.remove('loop'), 450); }); // P43 ぐるぐる回る手: 矢印をぷるっ
    e.animate([{ transform: 'none' }, { transform: `translate(${dc * 6}px,${dr * 6}px)` }, { transform: 'none' }], { duration: 160 });
    return;
  }
  if (!save.tut && L === 0) { save.tut = 1; persist(); }
  hist.push(before); $('ud').disabled = false; moveLog.push({ fall: !!r.fall, hint: hinted, by: r.by }); moveSeq.push([id, dir]); saveResume(); busy = true; showArrows(); paintIce();
  if (watching()) look(false); // すべっている間に「まだ解けるか」を調べはじめる（止まったらすぐ知らせられるように。結果は afterMove で使う）
  const p0 = before.pens.find(q => q.id === id);
  const pts = [pos(p0.r, p0.j), ...r.cells.map(c => pos(...c))];
  Snd.play('slide', r.cells.length + (r.fall ? 1 : 0));
  for (const [fr, fj] of r.fish || []) { const k = r.cells.findIndex(c => c[0] === fr && c[1] === fj); setTimeout(() => { gotFish(fr, fj); hud(); }, sp(70 * (k + 1))); }
  r.cells.forEach(([cr, cj], k) => { if (E.TILES[before.t[cr][cj]]?.arrow || E.TILES[before.t[cr][cj]]?.warp) setTimeout(() => { const c = cellEl(cr, cj); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); }, sp(70 * (k + 1))); }); // P43 曲がった矢印をぽんと

  if (r.fall) {
    hud(); // 手数は落ちた瞬間に増やして見せる（戻すがすぐ押せるので）
    // 海に落ちる: はしの外まで滑って沈み、元の場所に泳いで戻る（1手はカウント）
    // 穴（割れた氷）に落ちるときは、その穴のマスで沈む
    const last = pts[pts.length - 1], off = r.hole ? last : { x: last.x + dc * cs * .9, y: last.y + dr * cs * .9 };
    await e.animate([...pts, ...(r.hole ? [] : [off])].map(p => ({ left: p.x + 'px', top: p.y + 'px' })),
      { duration: sp(70 * (r.cells.length + 1) + 90), easing: 'cubic-bezier(.3,.1,.5,1)' }).finished;
    put(e, off);
    Snd.play('fall'); vib([30, 30, 60]); face(e, 'fall');
    await e.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(30%) scale(.3)', opacity: 0 }], { duration: sp(320), easing: 'ease-in', fill: 'forwards' }).finished;
    splash(off); pop('ドボン！', off, 'bad');
    await wait(sp(250));
    put(e, pts[0]);
    await e.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: sp(300), easing: 'ease-out' }).finished;
    e.getAnimations().forEach(a => a.cancel());
    busy = false; hud(); showArrows(); relayout();
    if (CUR.endless && loseLife()) { queue = []; pop('🐧 -1', off, 'bad'); setTimeout(endlessOver, 700); return; }
    if (CUR.endless) pop('🐧 -1', pts[0], 'bad');
    afterMove(); flushQueue();
    return;
  }

  let kidDone = null;
  if (r.kid?.fall) { // P37 子ペンギンが穴に落ちる: 穴まで進んで沈み、元の場所にもどる（親はそのまま）
    const ke = els.get(r.kid.id), kpts = [pos(...r.kid.from), ...r.kid.path.map(c => pos(...c))], at = kpts[kpts.length - 1];
    kidDone = (async () => {
      await ke.animate(kpts.map(p => ({ left: p.x + 'px', top: p.y + 'px' })), { duration: sp(70 * kpts.length + 160), easing: 'cubic-bezier(.3,.1,.5,1)' }).finished;
      put(ke, at); Snd.play('fall'); vib([30, 30, 60]); face(ke, 'fall');
      await ke.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(30%) scale(.3)', opacity: 0 }], { duration: sp(320), easing: 'ease-in', fill: 'forwards' }).finished;
      splash(at); pop('ドボン！', at, 'bad');
      await wait(sp(400));
      put(ke, pos(...r.kid.from));
      await ke.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: sp(300), easing: 'ease-out' }).finished;
      ke.getAnimations().forEach(a => a.cancel());
    })();
  } else if (r.kid) { // 子ペンギン: 親のうしろを1マス遅れでついていく
    const ke = els.get(r.kid.id), kpts = [pos(...r.kid.from), ...pts.slice(0, -1)];
    kidDone = ke.animate(kpts.map(p => ({ left: p.x + 'px', top: p.y + 'px' })), { duration: sp(70 * r.cells.length + 160), easing: 'cubic-bezier(.3,.1,.5,1)' }).finished.then(() => put(ke, pos(...r.kid.to)));
  }
  const win = E.won(s) && !demo, found = win && isFound(); // はじめて最短を見つけた最後のひとすべりは、少しゆっくり見せる
  await e.animate(pts.map(p => ({ left: p.x + 'px', top: p.y + 'px' })),
    { duration: sp(70 * r.cells.length + 90) * (found ? 1.5 : 1), easing: 'cubic-bezier(.3,.1,.5,1)' }).finished;
  put(e, pts[pts.length - 1]);
  if (r.home) {
    hideGoal();
    const at = pts[pts.length - 1];
    hud(); // 「いま・あと」は、おうちに入った瞬間に進める
    e.classList.add('home'); face(e, 'home'); cellEl(...r.cells[r.cells.length - 1]).classList.add('done');
    Snd.play('home', Math.min(6, 2 * (s.pens.filter(q => q.home).length - 1))); vib(30); // 1匹帰るごとに音が上がる
    cellEl(...r.cells[r.cells.length - 1]).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 260 });
    burst(at, p0.c); pop('おかえり！', at);
    const hop = e.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-28%) scale(1.15)' }, { transform: 'translateY(0) scale(.95,1.05)' }, { transform: 'none' }],
      { duration: sp(420), easing: 'ease-out' }).finished;
    if (!win) await hop; // 最後の1匹は、待たずにみんなといっしょに跳ねる（クリア画面までを短く）
    sel = null;
    if (win) {
      if (found) { const ray = document.createElement('div'); ray.className = 'rays'; boardEl.before(ray); }
      await Promise.all(s.pens.filter(q => !q.kid && q.id !== id).map((q, k) => els.get(q.id).animate([{ transform: 'none' }, { transform: 'translateY(-34%) scale(1.08)' }, { transform: 'scale(1,.92)' }, { transform: 'none' }], { duration: 300, delay: k * 80, easing: 'ease-out' }).finished).concat(hop)); // みんなでぴょん
    } else { pickLast(); if (sel) els.get(sel).animate([{ transform: 'none' }, { transform: 'translateY(-18%)' }, { transform: 'none' }], { duration: 300 }); }
  } else {
    if (r.by != null) { // なかまがカベになって止めた
      Snd.play('kon');
      { const w = s.pens.find(q => q.id === r.by); pop('コン！', pos(w.r ? w.r - .5 : 1.35, w.j)); } // 「なかまを カベにする」ひらめきを、目でもわかるように
      els.get(r.by).animate([{ transform: 'none' }, { transform: `translate(${dc * 12}px,${dr * 12}px)` }, { transform: 'none' }], { duration: 220, delay: 40 });
    }
    if (goalEl) { pop('ピタッ！', { x: Math.max(cs * .9, Math.min(boardEl.clientWidth - cs * .9, pts[pts.length - 1].x)), y: Math.max(cs, pts[pts.length - 1].y) }); setJa($('bRule'), 'ぶつかるまで 止まらないよ。|おうちは どっち？'); } // 1面: 自分で動かして止まったところで、もう一度ことばでも
    Snd.play('bump'); vib(r.by != null ? [15, 40, 25] : 10); face(e, 'bump');
    const fc = cellEl(...r.cells[r.cells.length - 1]);
    if (fc.classList.contains('flake')) { fc.classList.remove('stop'); void fc.offsetWidth; fc.classList.add('stop'); }
    await e.animate([{ transform: 'none' }, { transform: `translate(${dc * 5}px,${dr * 5}px) scale(${dc ? .9 : 1.1},${dr ? .9 : 1.1})` }, { transform: 'none' }],
      { duration: sp(180) }).finished;
  }
  if (kidDone) await kidDone;
  busy = false; hud(); showArrows(); paintIce(); relayout();
  if (E.won(s)) { queue = []; end(); } else { afterMove(); flushQueue(); }
}

function splash(p) {
  for (let k = 0; k < 3; k++) {
    const w = document.createElement('div');
    w.className = 'ring water'; put(w, p); boardEl.appendChild(w);
    w.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: .9 }, { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }],
      { duration: 700, delay: k * 140, easing: 'ease-out', fill: 'backwards' }).finished.then(() => w.remove());
  }
}

let openTo = -1; // クリア画面の「つぎへ」の行き先を変える面（章がひらいた・★をあつめる）。-1 = ふつうに次の面
async function end() {
  if (demo) return demoEnd();
  stopClock(); clearResume();
  if (CUR?.practice) return practiceEnd();
  const found = isFound(); // ★を記録する前に見る
  Mx.track('clear', { ...mPlay(), stars: s.opt > 0 ? E.stars(s.moves, s.opt) : 3, ...(found ? { step: 'found' } : {}) });
  const ms = elapsed();
  $('tm').textContent = (ms / 1000).toFixed(1);
  const st = CUR, daily = !!st.daily, endless = !!st.endless;
  let earned = 0, gotWear = false, coins = 0; // もらったヒント券、着せかえ、さかなコイン
  const n = s.opt > 0 ? E.stars(s.moves, s.opt) : 3;
  const starsBefore = st.id && !st.daily && !st.endless ? starsOf(st) : 0;
  await kidsHome();
  if (endless) { // 途中の面では結果を出さずに次の面へ（記録は終わったときにまとめて）
    if (!run?.course && st.endless > (save.endless.best || 0)) { save.endless.best = st.endless; persist(); }
    Snd.play('clear'); vib([20, 40, 20]);
    const at = pos((s.R - 1) / 2, (s.C - 1) / 2);
    pop(st.endless % 5 ? `${st.endless}面クリア！` : `${st.endless}面クリア！ さかなコイン+5`, at);
    if (st.endless % 5 === 0) addCoins(5, 'endless'); // 5面ごとにさかなコイン+5
    await wait(1100);
    if (CUR === st && !run.over) startEndless(st.endless);
    return;
  }
  await wait(120);
  $('ost').innerHTML = [0, 1, 2].map(k => `<i class="${k < n ? 'on' : ''}">★</i>`).join('');
  const wall = found && moveLog.map(m => m.by).filter(x => x != null).pop(); // 決め手: 最後にカベになったペンギン
  $('opp').textContent = wall ? `💡 ${A.NAME[s.pens.find(p => p.id === wall).c]}が カベに なった！` : s.moves <= s.opt ? `最短の ${s.moves}手でクリア！` : `${s.moves}手でクリア（最短は ${s.opt}手）`;
  $('oTime').textContent = Rank.fmt(ms);
  const xmas = !!st.ev; // イベント面（クリスマス・お正月）
  const custom = st.id === 'custom' || endless || xmas || !!st.moved;
  const dsave = daily ? (save.daily[st.daily] ||= {}) : null; // デイリーは日付キーで別に保存（ステージ解放には影響しない）
  const prev = daily ? dsave.best : save.best[st.id];
  const isBest = !custom && (!prev || ms < prev);
  $('oBest').hidden = !isBest || !prev; // 初回は「自己ベスト！」を出さない
  $('oTime').parentElement.hidden = !prev && !challengeFor(st); // タイムは2回目から（はじめては「すべって解けた」だけを見せる）
  $('oStreak').hidden = !daily && !endless;
  if (daily) {
    const prevStars = dsave.stars || 0;
    if (n > prevStars) dsave.stars = n;
    if (isBest) dsave.best = Math.round(ms);
    // その日のうちに始めて0時を過ぎてからクリアした面（開いた日 day0 が面の日付と同じで、いまがその次の日）は「その日の分」として数える。
    // 0時を過ぎてから開いた前の日の分・2日以上たった分・もう新しい日の1問をクリアした後は、下の「過去の日」あつかい
    const late = st.day0 === st.daily && st.daily === D.prevDay(D.jstDate()) && !(save.streak.last > st.daily);
    if (st.daily === D.jstDate() || late) {
      if (save.streak.last !== st.daily) { earned += 1; coins += 10; } bumpStreak(st.daily);
      $('oStreak').innerHTML = `<b>🔥${streakNow()}日連続</b><small>${late ? `きょうの1問で🔥${streakNow() + 1}日目になるよ` : `あしたは🔥${streakNow() + 1}日目。あたらしい1問がとどくよ`}</small>`; // late: もう日付が変わっているので「あしたは」と言わない（320px でも1行の長さに）
      planMoved(st);
    } else { // P39 過去の日: 🔥は数えない。カレンダーの7日のうち、その日付をはじめてクリアしたときだけコイン+5（ヒント券はなし）
      if (!prevStars && inCal(st.daily)) { coins += 5; dsave.late = 1; } // P44 とりかえし名人で数える
      $('oStreak').innerHTML = `<b>${D.label(st.daily)}の1問 クリア！</b><small>${streakNow() ? `🔥${streakNow()}日連続はそのまま` : 'きょうの1問で🔥をはじめよう'}</small>`;
    }
    persist();
  } else if (!custom) {
    M.noteClear();
    const hadWear = wearOk();
    if (n > starsOf(st)) save.stars[st.id] = n;
    if (!st.was && s.moves > (save.mv?.[st.id] || 0)) (save.mv ||= {})[st.id] = s.moves; // P45 いちばん手こずった面（クリアしたときの最多手数）
    gotWear = !hadWear && wearOk();
    if (gotWear) save.wearNew = true;
    if (isBest && !st.was) save.best[st.id] = Math.round(ms); // 差しかわる前の盤面のタイムは、新しい盤面の記録にしない
    persist();
  }
  // 章（10面ごと）を全部クリアした最初の1回: ヒント券+3
  if (L >= 0 && !custom) {
    const c = Math.floor(L / 10), chap = STAGES.slice(c * 10, c * 10 + 10);
    if (chap.length === 10 && chap.every(x => starsOf(x)) && !save.chapAward[c]) { save.chapAward[c] = 1; earned += 3; chapterDone = true; }
  }
  if (L === 6 && !custom && STAGES[6] === st && tutOn('s7c') && !save.tut2?.gift) { earned += 1; Object.assign(save.tut2 ||= {}, { gift: 1, s7c: 1 }); } // P64 7面のクリアでヒント券1まい（1回だけ。ビジネス係）
  const gift7 = earned && L === 6; // すぐ上でもらった1まい: 使い道をひとこと
  if (earned) { save.tickets = (save.tickets || 0) + earned; persist(); }
  // さかなコイン: 魚は「その面でいちばん多く取れた数」を超えた分だけ（くり返しでは増えない）、全部取ったら初回だけ+3、はじめての★3で+5
  let comp = false;
  if (!custom && !daily) {
    if (s.fish0) {
      const got = fishGot(), prevF = save.fish[st.id] || 0;
      if (got > prevF) { coins += got - prevF; save.fish[st.id] = got; }
      comp = !s.fish.length;
      if (comp && !save.fcomp[st.id]) { save.fcomp[st.id] = 1; coins += 3; comp = 'new'; }
    }
    if (n === 3 && starsBefore < 3) coins += L >= 100 ? 2 : 5; // P79 101面からの初★3は+2（ビジネス係）
  }
  $('oFcomp').hidden = !comp;
  if (comp) $('oFcomp').innerHTML = `${A.fish()}コンプリート！${comp === 'new' ? `<span>${A.coin()}+3</span>` : ''}`;
  const early = !custom && !daily && L >= 0 && mainClear() < 5; // はじめの4面のクリア画面は「★・手数・絵・つぎへ」だけ。村のあかり・この章の★・コインは5面から（コインははじめから貯まっている）
  $('oCoin').hidden = !coins || early;
  if (coins) { $('oCoin').innerHTML = `${A.coin()}さかなコイン <b>+${coins}</b>`; addCoins(coins, mKind(st) === 'daily' ? 'daily' : 'clear'); }
  if (!custom && !daily && !hintCount) { save.nohint[st.id] = 1; persist(); }
  setTimeout(checkBadges, 900);
  // イベントの5面: ★を記録し、5面そろった最初の1回に限定の着せかえ
  if (xmas) {
    const ev = EV[st.ev], es = evSave(ev);
    if (n > (es[st.id] || 0)) es[st.id] = n;
    if (evDone(ev) >= 5 && !save.own[ev.wear]) { save.own[ev.wear] = 1; gotWear = ev.wear; }
    persist();
  }
  if (gotWear === true) gotWear = 'muffler';
  getWearId = gotWear || null;
  $('getb').hidden = !gotWear;
  if (gotWear) {
    const w = WEARS.find(x => x.id === gotWear);
    $('getb').querySelector('b').innerHTML = `${w ? w.name : ''}を<wbr>ゲット！`; // R-3 折れるなら「を」の後だけ（名前は WEARS の定数）
    $('getb').querySelector('.gp').innerHTML = penguinWith('r', gotWear);
  }
  $('oBadge').hidden = true;
  $('oTicket').hidden = !earned; $('oTicket').textContent = `🎟 ヒント券 +${earned}${gift7 ? '\u200b（💡が0になったら使えるよ）' : ''}`;
  const next = L >= 0 && L < STAGES.length - 1 && unlocked(L + 1);
  if (custom || daily || L < 0) c3 = false;
  const gate = !c3 && !custom && !daily && L >= 0 && L < STAGES.length - 1 && !next && chGate(L + 1) ? chNeed(chapOf(L) + 1) - chapStars(chapOf(L)) : 0; // P76 次の章まで あと★n
  if (L >= 0 && L < STAGES.length - 1 && (L + 1) % 10 === 0 && unlocked(L + 1)) (save.chOpen ||= {})[chapOf(L) + 1] = 1, persist(); // 開いた章は開いたまま
  $('oNext').hidden = !next;
  // 全面クリアした瞬間（最終面のクリアで全部そろったとき）: お祝いカード
  const total = STAGES.reduce((a, x) => a + starsOf(x), 0), all = !custom && !daily && !next && STAGES.every(x => starsOf(x));
  $('over').classList.toggle('all', all);
  $('over').querySelectorAll('.conf').forEach(c => c.remove());
  $('over').querySelector('h2').textContent = all ? 'ALL CLEAR!' : found ? '最短ルート 発見！' : n === 3 ? '最短でクリア！' : 'みんな 帰れた！';
  $('over').classList.toggle('found', found && !all);
  $('over').classList.toggle('s3', n === 3 && !all && !endless); // ★3は、★1・2とはっきりちがう金色のカード（PERFECT!）
  if (all) {
    $('aHero').innerHTML = ['r', 'b', 'y', 'g'].map(c => `<div>${A.penguin(c)}</div>`).join('');
    $('aTot').textContent = total; $('aMax').textContent = `/ ${STAGES.length * 3}`;
    const cs = ['r', 'b', 'y', 'g'];
    for (let k = 0; k < 12; k++) $('over').insertAdjacentHTML('beforeend', `<i class="conf" style="--x:${(k * 8.3 + 3) % 96}%;--d:${(k * .23) % 2.6}s">${A.markSvg(cs[k % 4])}</i>`);
  }
  const ns = nextStage();
  $('oNext').hidden = !next && !gate && !all && !daily && !endless && !xmas;
  $('oNext').textContent = all ? (endlessOpen() ? 'どこまでもペンギンへ' : '★をあつめなおす') : endless ? 'つぎの面へ' : daily ? (ns >= 0 ? `つづきの STAGE ${ns + 1} へ` : endlessOpen() ? 'どこまでもペンギンへ' : 'ステージをえらぶ') : 'つぎへ';
  // 次の章が★で閉じているとき: 「つぎへ」は★をふやしやすい面へ。いま足りたら「ひらいたよ！」と知らせて、「つぎへ」で新しい章へ
  openTo = -1;
  const c0 = L >= 0 ? chapOf(L) : 0, i1 = c0 * 10, opened = !custom && !daily && L >= 0 && !all && !!STAGES[i1] && !starsOf(STAGES[i1]) && starsOf(STAGES[i1 - 1]) > 0 && starsBefore > 0 && unlocked(i1) && chapStars(c0) - (starsOf(st) - starsBefore) < chNeed(c0 + 1) && chapStars(c0) >= chNeed(c0 + 1);
  if (opened) c3 = false; // 章がひらいたら、その章へ（チャレンジはホームからまたできる）
  const short = !c3 && !custom && !daily && L >= 0 && gateAt() === i1 && !(nextStage() >= 0 && nextStage() < i1) ? chNeed(c0 + 1) - chapStars(c0) : 0; // リンクで先の面を遊んだ人（まだの面が残っている）は、続きの面へ
  if (opened) { openTo = i1; (save.chOpen ||= {})[c0 + 1] = 1; persist(); $('oNext').hidden = false; $('oNext').textContent = `第${c0 + 1}章へ`; }
  else if (short) { openTo = gateGo(L); if (openTo >= 0) { $('oNext').hidden = false; $('oNext').textContent = `STAGE ${openTo + 1} で ★をふやす`; } else if (gate) $('oNext').textContent = '★をあつめる'; }
  else if (gate && ns >= 0 && ns < i1) { openTo = ns; $('oNext').textContent = `つづきの STAGE ${ns + 1} へ`; }
  const c3to = c3 ? c3Next(L) : -1, c3left = c3 ? c3List().length : 0;
  if (c3) { openTo = c3to; $('oNext').hidden = false; $('oNext').textContent = c3to >= 0 ? `つぎの ★3へ（あと${c3List().filter(k => k !== L).length}面）` : 'ホームへ'; }
  if (st.moved) { $('oNext').hidden = false; $('oNext').textContent = todayDone() ? (ns >= 0 ? `つづきの STAGE ${ns + 1} へ` : 'ステージをえらぶ') : 'きょうの1問へ'; }
  if (xmas) $('oNext').textContent = st.evn < 5 ? `つぎの面へ（${st.evn + 1}/5）` : 'ホームへ';
  $('oSel').textContent = daily || endless || xmas || st.moved ? 'もどる' : 'えらぶ';
  drawNextCh(opened ? c0 + 1 : !c3 && !custom && !daily && !all && !short && openTo < 0 && L >= 0 && (L % 10 === 9 || L === STAGES.length - 1) ? chapOf(L) + 1 : 0);
  if (opened) $('over').querySelector('.nextch small')?.replaceChildren(`第${c0 + 1}章が ひらいたよ！`);
  $('oNext').classList.toggle('long', daily || all || !!st.moved || openTo >= 0 || c3);
  // P29 シェアのリンクから来て、まだ1面をクリアしていない人には本編の1面をすすめる（もう一度・返信は小さく残る）
  const go1 = VIA_LINK && !endless && !xmas && L !== 0 && !!STAGES[0] && !starsOf(STAGES[0]);
  $('oNext').dataset.go1 = go1 ? '1' : '';
  if (go1) { $('oNext').hidden = false; $('oNext').textContent = '1面からあそぶ'; $('oNext').classList.add('long'); }
  $('oNx').hidden = !short && !(c3 && !c3left);
  if (c3 && !c3left) $('oNx').innerHTML = '<b>★3チャレンジ</b> <span class="nw">ぜんぶ たっせい！</span>';
  if (short) $('oNx').innerHTML = `<b>あと★${short}</b> で <span class="nw">第${c0 + 1}章「${CHAPTERS[c0]}」が</span> <span class="nw">ひらくよ</span>`;
  $('oRetry').hidden = endless; // エンドレスはやり直さず先へ
  // P26 ★3まであと何手か。「もう一度」を目立たせる（「次へ」は大きいまま）
  const d3 = !endless && s.opt > 0 && n < 3 ? s.moves - s.opt : 0;
  const d2 = d3 > 3 ? d3 - 3 : 0; // ★1のとき: ★2（最短+3手まで）まで あと何手か。遠い★3より先に、手のとどく目標を見せる（★2の条件は、ここと手数の表の★でしか分からない）
  $('o3').hidden = !d3;
  if (d2) $('o3').innerHTML = `<span class="nw">あと<b>${d2}</b>手 みじかくすると <i>★★</i></span>`;
  else if (d3) $('o3').innerHTML = `<span class="nw">あと<b>${d3}</b>手 みじかくできるよ</span>` + (starsOf(st) < 3 && !custom && !daily && L >= 0 ? `<span class="o3g"> → <i>★★★</i>${early ? '' : ` ${A.coin()}+${L >= 100 ? 2 : 5}`}</span>` : '');
  const tip3 = d3 && !custom && !daily && L >= 0 && !c3 && !short && !save.note?.c3; // はじめて★3を逃したとき1回だけ: 今やり直さなくても、あとでまとめてできる
  $('o3tip').hidden = !tip3; if (tip3) { (save.note ||= {}).c3 = 1; persist(); }
  $('oRetry').textContent = d3 && s.pens.filter(p => !p.kid).length > 1 ? '順番を変えて もう一度' : 'もう一度';
  const missed = d3 && L >= 0 && !custom && !st.was ? noteMiss(st, d3) : 0; // この面で最短を逃した回数
  if (n === 3 && save.near?.id === st.id) { delete save.near; persist(); }
  $('oWatch').hidden = missed < 2 || (!(save.tickets > 0) && !starsOf(STAGES[6])); // P46 最短の手順（ヒント券）は、わかれ道のヒントと同じく2回目から。はじめての人（券0で7面がまだ）には出さない＝押しても「ヒント券がないよ」で行き止まりになる
  $('oRetry').classList.toggle('push', !!d3);
  $('oShare').hidden = !(found && !st.moved && Line.canShare()) && !daily && !st.from; // 本編の挑戦状は、最短を見つけたうれしい瞬間だけ。デイリーと友だちの問題は LINE の外でも（共有シート／コピー）
  $('oShare').textContent = daily ? '結果をシェア（ネタバレなし）' : st.from ? 'クリアしたよ！と返信' : 'ともだちに挑戦状をおくる';
  const rk = $('oRank');
  rk.className = 'rrank'; rk.textContent = '';
  let shareRank = '';
  const ch = challengeFor(st);
  $('oVs').hidden = !ch;
  if (ch) {
    const win = s.moves < ch.m || (s.moves === ch.m && ms < ch.t);
    $('oVs').innerHTML = `<small>ともだち ${ch.m}手・${Rank.fmt(ch.t)}</small><b>${win ? 'あなたの勝ち！🎉' : s.moves === ch.m && Math.round(ms) === ch.t ? 'ひきわけ！' : 'おしい！もう一度？'}</b>`;
    $('oVs').classList.toggle('win', win);
  }
  const where = daily ? `きょうの1問（${D.label(st.daily)}）` : `ステージ${L + 1}`;
  $('oShare').onclick = async () => {
    Mx.track('share', { kind: mKind(st) });
    if (daily) {
      const marks = markLines(moveMarks()).split('\n');
      const r = await Line.shareAnywhere(dailyShareText(st, n), shareQuery(st, s.moves, ms), {
        image: 'daily', title: `きょうの1問 ${D.label(st.daily)}`, sub: `${'⭐'.repeat(n)} ${s.moves}手（最短${s.opt}手）${streakNow() ? ` 🔥${streakNow()}日` : ''}`,
        rows: [['1手ずつ', marks.join('\n')], ['ヒント', `💡${hintCount}`]],
      });
      if (r === 'copied') { $('oShare').textContent = 'コピーしたよ！'; setTimeout(() => { $('oShare').textContent = '結果をシェア（ネタバレなし）'; }, 1500); }
      return;
    }
    if (st.from) { // 出題してくれた友だちに「クリアしたよ」を返す
      const r = await Line.shareAnywhere(`🐧 ${st.from}さんの問題を${s.moves}手でクリアしたよ！ ${'★'.repeat(n)}`, `?q=${qEncode(st.map)}&by=${encodeURIComponent(st.from)}`, {
        image: 'stage', title: `${st.from}さんの問題をクリア！`, sub: `${'★'.repeat(n)}${'☆'.repeat(3 - n)}　${s.moves}手（最短${s.opt}手）`, button: 'いっしょにとく',
        rows: [['手数', `${s.moves}手（最短${s.opt}手）`], ['タイム', Rank.fmt(ms)]],
      });
      if (r === 'copied') { $('oShare').textContent = 'コピーしたよ！'; setTimeout(() => { $('oShare').textContent = 'クリアしたよ！と返信'; }, 1500); }
      return;
    }
    Line.shareResult(`🐧 PENGUIN SLIDE! ${where}を${s.moves}手・${Rank.fmt(ms)}でクリア ${'★'.repeat(n)}${shareRank}\nこの記録に挑戦してね！`, custom ? '' : shareQuery(st, s.moves, ms), {
      image: 'stage', title: `${where}を${s.moves}手でクリア！`, sub: `${'★'.repeat(n)}${'☆'.repeat(3 - n)}${shareRank}　この記録に挑戦してね！`,
      rows: [['手数', `${s.moves}手（最短${s.opt}手）`], ['タイム', Rank.fmt(ms)]],
    });
  };
  // P75→P86 本編はクリア画面に「この章の★」（全部の★/900 は遠すぎるので、近い目標に。増えた分を +n で見せる）
  const chSt = L >= 0 ? STAGES.slice((chapOf(L) - 1) * 10, chapOf(L) * 10) : [], totNow = chSt.reduce((a, x) => a + starsOf(x), 0), totMax = chSt.length * 3 || 1, totUp = custom || daily || st.practice ? 0 : starsOf(st) - starsBefore;
  $('oTot').hidden = custom || !!daily || !!st.practice || early;
  if (!$('oTot').hidden) $('oTot').innerHTML = `${village(chSt, st, !starsBefore)}<small>この章の★</small><b>${totNow}</b><small>/ ${totMax}</small><i class="tbar"><i style="width:${Math.round(totNow * 100 / totMax)}%"></i></i>${totUp > 0 ? `<span class="tplus">+${totUp}</span>` : ''}`; // デザイン v45
  drawOPic(totUp);
  $('over').hidden = false; $('over').querySelector('.card').scrollTop = 0; $('game').classList.add('won'); liftBoard();
  if (missed >= 2) findFork(st, ms);
  clearMain = !custom && !daily && L >= 0 ? st : null; askedOn = null; // 本編のクリア画面。P81 きょうの1問の案内は「つぎへ」を押したときに（dailyReady）
  if (clearMain) maybeAskHome(st); // P80
  setTimeout(checkBadges, 800); // クリア画面のカードが出て0.8秒後にコレクションの演出（v47）
  Snd.play(found ? 'found' : n === 3 ? 'clear' : 'soft'); Snd.duck(true);
  for (let k = 0; k < n; k++) setTimeout(() => { if (!$('over').hidden && CUR === st) Snd.play('star', k); }, 250 + 200 * k);
  if (isBest && prev) setTimeout(() => Snd.play('best'), 700);
  vib([20, 40, 20]);
  if (!custom && Rank.enabled()) {
    rk.textContent = 'みんなのタイムと比べています…'; rk.classList.add('wait');
    const res = await Rank.submit({ stage: st.id, ms, moves: s.moves, opt: s.opt });
    if ($('over').hidden) return;
    rk.classList.remove('wait');
    if (!res) { rk.textContent = ''; return; }
    shareRank = `（上位${res.top}%）`;
    rk.innerHTML = `<span class="top">上位 <b>${res.top}</b>% の速さ！</span>` +
      `<small>${res.total}人中 ${res.rank}位${res.dev != null ? ` ・ 偏差値 ${res.dev}` : ''}</small>`;
    rk.classList.add('in');
  }
}
// ---------- 最短を見つけたよろこび・順番を変えてもう一度・村のあかり（オーナー 2026-12-25）----------
// その面ではじめての★3か（ヒントなし・自分で見つけたとき）。本編・きょうの1問・イベント・岩が動いた面
const starsWas = st => st.moved ? 0 : st.daily ? save.daily[st.daily]?.stars || 0 : st.ev ? evSave(EV[st.ev])[st.id] || 0 : starsOf(st);
const isFound = () => !demo && !!CUR && s.opt > 0 && s.moves === s.opt && !hintCount && !CUR.practice && !CUR.endless && !CUR.from && CUR.id !== 'custom' && starsWas(CUR) < 3;

// 最短を逃した回数（save.miss）と「おしい面」（save.near）を残す
function noteMiss(st, d3) {
  const n = (save.miss ||= {})[st.id] = Math.min(99, (save.miss[st.id] || 0) + 1);
  if (starsOf(st) < 3) setNear(st, d3);
  persist();
  return n;
}
// 2回目からは、どの手で最短の道から外れたかだけを教える（続きの答えは見せない）。「わかれ道から」やり直せるのは1面に1回
let fork = null, stopFork = null; // fork = { i, moves, ms } わかれ道までの手順と、ここまでのタイム
function findFork(st, ms) {
  if (save.forked?.[st.id]) return;
  const me = s, moves = [...moveSeq], i = L;
  stopFork = aside({ kind: 'fork', s: plain(hist[0]), moves, opt: s.opt }, k => {
    if (k == null || s !== me || $('over').hidden) return;
    if (!k) $('o3').textContent = 'さいしょの1手を 変えてみよう';
    else {
      fork = { i, moves: moves.slice(0, k), ms };
      $('o3').innerHTML = `<b>${k + 1}</b>手目が わかれ道だったよ`; $('oRetry').textContent = 'わかれ道から もう一度';
    }
    liftBoard();
  });
}
function startFork() {
  const f = fork;
  (save.forked ||= {})[STAGES[f.i].id] = 1; persist();
  start(f.i); replay(f.moves); hideFinger();
  clock.acc = f.ms; tick(); saveResume(); // タイムは前の挑戦から続ける
  setJa($('bRule'), 'ここが わかれ道。|どっちへ すべる？');
}
// 章の10面を村の10軒に見立てる。クリアした面の家にあかりがつく
const village = (ch, st, first) => {
  const on = ch.filter(x => starsOf(x)).length;
  return `<span class="vil">${ch.map((x, i) => `<i class="${starsOf(x) ? 'on' : ''}${first && x === st ? ' now' : ''}">${A.home('rbyg'[i % 4])}</i>`).join('')}</span><small class="vilt">${on >= ch.length ? '村ぜんぶに あかりが ついた！' : ch.length - on <= 2 ? `あと${ch.length - on}面で 村ぜんぶに あかり！` : `村の あかり ${on}/${ch.length}`}</small>`;
};
// クリアカードが入りきらないと、下の行（ヒント券・コレクション）がボタンの段の下にもぐって文字が切れる（低い画面の章の最後の面など）。
// かざりから順に省く: fc1 = あかりの文・クリアタイム・予告の絵を小さく → fc2 = 村の10軒 → fc3 = 次の章の予告 → fc4 = 題字と★をつめる。ごほうびの行・★・手数は残す
const FC = ['fc1', 'fc2', 'fc3', 'fc4'];
function fitCard() {
  const c = $('over').querySelector('.card'), g = $('game');
  $('over').style.setProperty('--ctop', Math.round(g.querySelector('.bar').getBoundingClientRect().bottom - g.getBoundingClientRect().top) + 'px'); // 低い画面はカードを上のバーのすぐ下まで使う
  c.classList.remove(...FC, 'more');
  for (const k of FC) { if (c.scrollHeight <= c.clientHeight + 1) break; c.classList.add(k); }
  c.classList.toggle('more', c.scrollHeight > c.clientHeight + 1); // それでも入りきらないときは、ボタンの段の上をぼかして「下につづく」を見せる
}
// カードの中身があとから増えたとき（みんなのタイムの行など）も、はかり直す
let fitQ = 0;
new MutationObserver(() => { if (!$('over').hidden && !fitQ) fitQ = requestAnimationFrame(() => { fitQ = 0; if (boardEl.style.transform) liftBoard(); else fitCard(); }); }).observe($('over').querySelector('.card'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
// クリア画面は下から出る。盤はその上に縮めて、解けたようすを見せておく
function liftBoard() {
  if ($('over').hidden) return;
  fitCard();
  if (!s || !E.won(s)) return;
  for (const a of $('band').getAnimations()) a.finish(); // 帯が上から落ちてくる途中で測ると、盤が帯の文字にかぶる（?show=clear）
  const top = $('band').getBoundingClientRect().bottom + 8, room = $('game').getBoundingClientRect().bottom - $('over').querySelector('.card').offsetHeight - 8 - top;
  $('game').classList.toggle('covered', room < 0); // 低い画面: カードが帯にかかるときは、帯の文字が途中で切れて見えないように消す
  // 今の transform にさわらずに、もとの場所と高さを出す（続けて2回呼ばれても、縮む動きがとちゅうで飛ばない）
  const r = { top: boardEl.offsetParent.getBoundingClientRect().top + boardEl.offsetTop, height: boardEl.offsetHeight }, k = Math.min(1, room / r.height);
  boardEl.classList.toggle('tuck', k < .26); // 低い画面で小さくなりすぎるときは出さない
  boardEl.style.transform = `translateY(${top - r.top}px) scale(${Math.max(.26, k)})`;
}
function dropBoard() { boardEl.style.transform = ''; boardEl.classList.remove('tuck'); $('game').classList.remove('covered', 'won'); $('area').querySelector('.rays')?.remove(); }

// ---------- P47 章の終わりに次の章の予告（デザイン v28）----------
const NEXT_ART = { 2: () => A.penguin('b'), 3: () => A.penguin('g'), 4: () => A.crack(1), 5: () => A.fish(), 6: () => A.penguin('r'), 7: () => A.crack(2), 8: () => A.crack(1), 9: () => A.turn('>'), 10: () => A.warp('o') };
function drawNextCh(c) {
  $('over').querySelector('.nextch')?.remove();
  if (!c) return;
  const soon = c > CHAPTERS.length || c > Math.ceil(STAGES.length / 10);
  const html = soon
    ? `<div class="nextch soon"><span class="ncv"><span class="ncg">🛠</span></span><p><small>さいごの章 クリア！</small><b>つぎの章を おたのしみに！</b></p></div>`
    : `<div class="nextch" data-ch="${c}"><span class="ncv"><span class="ncg">${(NEXT_ART[c] || NEXT_ART[2])()}</span></span><p><small>つぎは 第${c}章</small><b>${CHAPTERS[c - 1]}！</b></p></div>`;
  $('over').querySelector('.res').insertAdjacentHTML('beforebegin', html);
}
// ---------- P46 クリア後に「最短の手順を見る」（ヒント券1枚、デザイン v28）----------
// 押したら確認してから券を1枚使い、その面を最初から最短手順で自動再生（1手0.6秒）。再生のクリアでは何ももらえない。
let demo = null;
$('oWatch').onclick = () => {
  const has = (save.tickets || 0) > 0;
  $('wAskT').textContent = has ? '最短の手順を見る？' : 'ヒント券がないよ';
  $('wAskP').innerHTML = has ? `ヒント券を1まい使うよ<br><small>もっている ${save.tickets}まい</small>` : 'さかなコインで交換できるよ<br><small>章クリアやきょうの1問でももらえるよ</small>';
  $('wYes').textContent = has ? '1まい使って見る' : 'きせかえへ';
  $('watchAsk').dataset.has = has ? '1' : '';
  $('watchAsk').hidden = false;
};
$('oWatch').querySelector('.tk1').innerHTML = A.ticket() + '1';
$('wNo').onclick = () => { $('watchAsk').hidden = true; };
$('wYes').onclick = async () => {
  $('watchAsk').hidden = true;
  if (!$('watchAsk').dataset.has) { shopFrom = 'title'; show('shop'); shopOver = CUR; return; } // 交換したら「もどる」でこのクリア画面にもどれる
  if (!(save.tickets > 0) || L < 0) return;
  const i = L;
  start(i);
  const path = E.solveState(s);
  if (!path) return;
  save.tickets--; persist(); hud();
  Mx.track('hint', { watch: true, tickets: save.tickets, st: mSt(CUR) });
  playDemo(i, path);
};
async function playDemo(i, path) {
  const me = demo = { i, n: path.length, k: 0 };
  $('game').classList.add('playing');
  const bar = document.createElement('div');
  bar.className = 'playbar'; bar.id = 'playBar';
  bar.innerHTML = '<span class="pdot"></span><b>さいせい中</b><em></em><button type="button" class="pstop">とめる</button>';
  bar.querySelector('.pstop').onclick = () => { if (demo === me) start(i); };
  boardEl.appendChild(bar);
  const em = bar.querySelector('em');
  await wait(900);
  for (const m of path) {
    if (demo !== me) return;
    em.textContent = `${me.k + 1}/${me.n}手`;
    sel = m.id; showArrows();
    await go(m.id, m.dir, true);
    me.k++;
    while (busy && demo === me) await wait(50);
    if (demo !== me || E.won(s)) return;
    await wait(600);
  }
}
async function demoEnd() {
  const me = demo;
  stopClock(); clearResume();
  await kidsHome();
  if (demo !== me) return;
  Snd.play('clear');
  const bar = $('playBar');
  if (bar) { bar.classList.add('done'); bar.querySelector('b').textContent = 'おわり！もう一度やってみよう'; }
  await wait(2000);
  if (demo === me && !$('game').hidden) start(me.i);
}
function stopDemo() { demo = null; $('game').classList.remove('playing'); $('playBar')?.remove(); }
let getWearId = null;
$('getb').querySelector('.gget').onclick = () => { if (getWearId && A.WEAR.now !== getWearId) toggleWear(getWearId); $('getb').hidden = true; els.forEach((e, id) => { e.innerHTML = A.penguin(s.pens.find(p => p.id === id).c); }); };
// ---------- P80 ホーム画面に置く（案内と特典。もと P12）----------
// 置いたかどうかはアプリから分からない（LIFF に調べる方法がない）ので、特典は「置いたアイコンからひらいたとき」に渡す。
// アイコンのURLには ?home=1 が付いている（js/line.js の addShortcut）。LINE のメニューから自分で置いたアイコンには印がないので、案内のボタンから置いてもらう。
// 特典: はじめて = おうちぼうし（ここだけの着せかえ）＋ヒント券3まい、毎日1回 = さかなコイン+3（tests/economy.mjs の「毎日」に入る）
// save.hs = { ask: 自動で案内を出した回数, at: 最後に出した時刻, tap: 「置く」を押した, got: はじめてアイコンからひらいた日, day: 最後にボーナスを渡した日 }
const ICON_COIN = 3, ICON_TICKET = 3;
const HMOCK = params.get('homemock') === '1' && (BETA || /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
const hsOn = () => HMOCK || (HOME_SHORTCUT && Line.canShortcut());
const hs = () => save.hs ||= {};
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
let hsFrom = '';
const hsGifts = got => `<li><i>${A.wearIcon('yane')}</i><b>おうちぼうし</b><small>${got ? 'もらったよ' : 'ここだけの品'}</small></li>`
  + `<li><i>${A.ticket()}</i><b>ヒント券 ${ICON_TICKET}まい</b><small>${got ? 'もらったよ' : 'はじめの1回'}</small></li>`
  + `<li><i>${A.coin()}</i><b>コイン +${ICON_COIN}</b><small>毎日1回</small></li>`;
// 文節（| の区切り）の途中では折らない
const hsJa = (el, text) => { el.innerHTML = text.split('|').map(x => `<span>${esc(x)}</span>`).join(''); };
function drawHomeAsk(state = 'ask') { // ask=案内 / wait=「置く」を押したあと / fail=ひらけなかった
  const got = !!save.hs?.got;
  $('hsT').textContent = state === 'wait' ? 'アイコンは置けた？' : state === 'fail' ? 'ひらけなかったみたい' : 'ホーム画面に置こう';
  hsJa($('hsP'), state === 'wait' ? 'ホーム画面の|ペンギンから|ひらくと、|プレゼントが|とどくよ！' : state === 'fail' ? 'LINEを|新しくしてから、|もう一度|ためしてみてね' : got ? 'アイコンから|ひらくと、|毎日コインが|もらえるよ' : '1タップで|すぐあそべる！|アイコンから|ひらくと|プレゼントも');
  $('hsGift').innerHTML = hsGifts(got);
  const steps = IOS ? ['下の「置く」をおすと、|ブラウザがひらくよ', '共有ボタンから|「ホーム画面に追加」を|えらんで「追加」', 'ホーム画面の|ペンギンから|あそびにきてね']
    : ['下の「置く」をおす', '出てきた画面で|「追加」をおす', 'ホーム画面の|ペンギンから|あそびにきてね'];
  $('hsStep').innerHTML = steps.map(() => '<li><p></p></li>').join('');
  $('hsStep').querySelectorAll('p').forEach((p, i) => hsJa(p, steps[i]));
  $('homeYes').textContent = state === 'ask' ? '置く' : 'もう一度';
  $('homeYes').classList.toggle('ghost', state === 'wait');
  $('homeNo').textContent = state === 'ask' && hsFrom === 'auto' ? 'あとで' : 'とじる';
  $('hsNote').textContent = hsFrom === 'auto' ? '⚙️せっていから いつでも置けるよ' : '';
  $('hsMock').hidden = !HMOCK || state !== 'wait';
}
function openHomeAsk(from) { hsFrom = from; drawHomeAsk(); $('homeAsk').hidden = false; Mx.track('home', { step: 'ask', from }); }
// 自動で出すのは2回まで。1回目 = 3面クリア（チュートリアルの1つ。とばした人は10面から）、2回目 = 10面クリアのあとで、前から1日以上たっているとき
async function maybeAskHome(st) {
  if (!hsOn() || SHOW || save.hs?.got || (save.hs?.ask || 0) >= 2) return;
  const n = mainClear(), h = save.hs || {};
  if (h.ask ? n < 10 || Date.now() - h.at < 864e5 : n < (save.tut2?.all ? 10 : 3)) return;
  await wait(1200);
  while (document.querySelector('.coach, .cfx') || cfxOn) await wait(400); // コレクションの演出と吹き出しが先
  if ($('over').hidden || CUR !== st || !$('homeAsk').hidden || !$('noteCard').hidden) return; // もう次へ進んでいたら、次のクリアで（おしらせカードの上にも重ねない）
  Object.assign(hs(), { ask: (h.ask || 0) + 1, at: Date.now() }); persist(); askedOn = st; // このクリア画面では、きょうの1問の案内（P81）をつづけて出さない
  openHomeAsk('auto');
}
$('homeYes').onclick = async () => {
  const b = $('homeYes'); if (b.disabled) return;
  b.disabled = true;
  const ok = HMOCK || await Line.addShortcut();
  b.disabled = false;
  Mx.track('home', { step: ok ? 'add' : 'fail', from: hsFrom });
  if (ok) { hs().tap = 1; persist(); }
  drawHomeAsk(ok ? 'wait' : 'fail');
};
$('homeNo').onclick = () => { $('homeAsk').hidden = true; };
$('setHome').onclick = () => { $('setSheet').hidden = true; openHomeAsk('settings'); };
$('hsMock').onclick = () => { const q = new URLSearchParams(location.search); q.set('home', '1'); location.search = q; };
// アイコンからひらいたとき（起動して LIFF の準備ができたら1回だけ呼ぶ）
async function homeIconOpen() {
  if (params.get('home') !== '1' || !hsOn() || SHOW) return;
  const t = D.jstDate(), h = hs(), first = !h.got;
  if (h.day === t) return; // きょうの分はもう渡した
  h.day = t;
  if (first) { h.got = t; save.own.yane = 1; save.wearNew = true; save.tickets = (save.tickets || 0) + ICON_TICKET; }
  persist(); addCoins(ICON_COIN, 'icon'); drawTitleGoal();
  Mx.track('home', { step: first ? 'first' : 'open' });
  if (!first) { toastQ.push({ icon: '🏠', tier: 'silver', head: 'アイコンから ただいま！', name: 'きょうのボーナス', coin: ICON_COIN }); setTimeout(nextToast, 500); return; }
  await wait(500);
  while (document.querySelector('.coach, .cfx, .chdoor') || !$('noteCard').hidden) await wait(400);
  openHomeGift();
}
function openHomeGift() {
  $('hgPen').innerHTML = penguinWith('b', 'yane'); $('hgList').innerHTML = hsGifts(false);
  $('homeGift').hidden = false; Snd.play('best'); vib(30);
}
const hgEnd = () => { $('homeGift').hidden = true; if (!$('title').hidden) tutTitle(); nextCfx(); };
$('hgWear').onclick = () => { if (A.WEAR.now !== 'yane') toggleWear('yane'); hgEnd(); };
$('hgClose').onclick = hgEnd;

// ---------- P81〜P84 また遊びたくなる流れ（オーナー 2026-12-24。企画 https://claude.ai/artifact/W2JaFEZa8s8uEFVmep5scY ）----------
// 初日のうちに「あしたの楽しみ」を1つ手わたし、べつの日に来た人を出迎える。どれも1人1回だけ。期限や連続の条件はつけない。
//   P81 5面クリアの画面の「つぎへ」で「きょうの1問」を案内       save.note.day
//   P82 封をした手紙（初日だけ、ホームにもどったとき）→ べつの日にひらくと「ゆうびんかばん」   save.mail = { at: 封の手紙を見せた日, got: ひらいた日 }
//   P83 べつの日に来たら「おかえり！」→ 手紙 → きょうの1問／つづきから
//   P84 第1章のおわりに、ひびの氷をちょい見せ（★・コインなし。stages/practice.json の k: 'sneak'）   save.note.sneak
const noteOk = () => !SHOW && !demo && !window.__noTut;
const noteBusy = () => cfxOn || !!document.querySelector('.upd') || tutBusy || !!document.querySelector('.coach, .cfx, .chdoor') || ['homeAsk', 'homeGift', 'noteCard', 'calSheet', 'newsList', 'setSheet', 'eMode', 'recapSheet'].some(id => !$(id).hidden);
let noteClose = null;
// カードを1枚出して、押したボタン 'yes' | 'no' | 'home' を返す（画面が変わって閉じたときは null）
function noteCard({ title, art = '', lead = '', body = '', yes, no = '', home = '' }) {
  return new Promise(done => {
    hsJa($('ncT'), title); $('ncArt').innerHTML = art; hsJa($('ncP'), lead); $('ncP').hidden = !lead; $('ncBody').innerHTML = body;
    const end = v => { noteClose = null; $('noteCard').hidden = true; done(v); };
    for (const [id, t, v] of [['ncYes', yes, 'yes'], ['ncNo', no, 'no'], ['ncHome', home, 'home']]) { $(id).textContent = t; $(id).hidden = !t; $(id).onclick = () => { Snd.play('tap'); end(v); }; }
    noteClose = () => end(null);
    $('noteCard').hidden = false; $('noteCard').querySelector('.card').scrollTop = 0; Snd.play('ready');
  });
}
const dailyEver = () => Object.values(save.daily).some(d => d.stars);
// 「おかえり！」は、アプリを開いた直後（まだどの面も始めていない）だけ。遊んでいる途中に0時をまたいだり、途中の面から再開してホームに戻っても出さず、次に開いたときに出す。
// LINE の中では閉じずに裏に残ることがあるので、30分以上はなれて日付が変わっていたら、開きなおしたとみなす。
let visit = { day: D.jstDate(), fresh: true }, awayAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { awayAt = Date.now(); return; }
  if (!awayAt || Date.now() - awayAt < 18e5 || visit.day === D.jstDate()) return;
  visit = { day: D.jstDate(), fresh: true };
  if (!$('title').hidden && noteOk() && (mailOpen() || backReady())) { drawTitle(); titleNotes(); }
});
const mailSeal = () => !save.mail && save.first === visit.day && mainClear() >= 5; // 封の手紙を見せる（はじめて遊んだ日だけ）
const mailOpen = () => { const t = visit.day; return visit.fresh && !save.mail?.got && !!save.first && save.first < t && (save.mail?.at || '') < t && (mainClear() > 0 || dailyEver()); };
async function sealCard() {
  save.mail = { at: D.jstDate() }; persist(); drawTag();
  await noteCard({ title: 'あしたの|おたのしみ', art: `${A.letter()}<span class="ncsil">${A.wearIcon('kaban')}</span>`, lead: 'ペンギンから|てがみが|とどいたよ。|あしたに|なったら|ひらけるよ！', body: '<small>いつ来ても だいじょうぶ。まってるね</small>', yes: 'たのしみ！' });
}
// P81 本編のクリア画面で「つぎへ」を押したとき（5〜9面クリアの間に1回だけ）。クリアのよろこびを先に見せるので、自動では出さない（10面のちょい見せと同じ型）
let clearMain = null, askedOn = null; // clearMain = いまのクリア画面の面（本編のときだけ）／askedOn = そのクリア画面でホーム画面の案内（P80）を出した面
const dailyReady = () => { const n = mainClear(); return !c3 && noteOk() && !!CUR && clearMain === CUR && !$('over').hidden && n >= 5 && n < 10 && !save.note?.day && !dailyEver() && askedOn !== CUR; };
async function dailyOffer() {
  const st = CUR;
  (save.note ||= {}).day = 1; save.dailyOpen = 1; (save.tut2 ||= {}).t5 = 1; persist(); // タイトルの同じお知らせは出さない
  const r = await noteCard({ title: 'きょうの1問が|ひらいたよ！', art: `<span class="nccal">${A.calIcon(+D.jstDate().slice(6))}</span>`, lead: '毎日1問だけの|とくべつな面。|あしたは|また|あたらしい1問に|なるよ', yes: 'つづきへ', no: 'きょうの1問を やってみる' }); // 目立つボタンは「つぎの面へ進む」ほう
  if (r === 'no') startDaily(); else if (r === 'yes' && !$('over').hidden && CUR === st) $('oNext').onclick();
}
// タイトルに来たとき: おかえり（手紙）→ きのうの面 → 封の手紙 → チュートリアルの吹き出し のどれか1つ
async function titleNotes() {
  if (noteOk() && (mailOpen() || backReady() || mailSeal())) {
    await wait(700);
    while (noteBusy() && !$('title').hidden) await wait(400);
    if ($('title').hidden) return;
    if (mailOpen()) return welcomeBack();
    if (backReady()) return backCard();
    if (mailSeal()) return sealCard();
  }
  return tutTitle();
}
async function welcomeBack() {
  // カードは1枚だけ（前は「ひらく」→手紙→きょうは なにする？ の3枚で、遊ぶまでが遠かった）。閉じたらホーム＝大きい「つづきから」
  save.mail = { ...(save.mail || {}), got: D.jstDate() }; save.own.kaban = 1; save.wearNew = true; persist(); drawTag(); drawTitleGoal(); drawCoins();
  setTimeout(() => { Snd.play('best'); vib(30); }, 200);
  const w = await noteCard({ title: 'おかえり！', body: '<p class="ncletter">また きてくれて ありがとう！<br>きみが おうちに おくってくれたから、<wbr>みんな ぽかぽか ねむれたよ。<br>きょうも いっしょに すべろうね。</p>' + `<div class="ncget">${penguinWith('b', 'kaban')}<b>ゆうびんかばんを<wbr>もらったよ！</b></div>`, yes: 'かばんを つける', no: 'あとで' });
  if (w === 'yes' && A.WEAR.now !== 'kaban') toggleWear('kaban');
  if (w !== null && movedDue()) return backCard('きょうは|なにする？'); // きのう予告した「岩が1つ うごくよ」の面だけは、つづけて見せる。おしい面は次に開いたときに
}
// ---------- きのうの面が、また遊びたくなる（オーナー 2026-12-25）。1日に1枚だけ ----------
//   きょうの1問をクリアすると、その面の岩を1つ動かした面を先に作っておく（save.moved）。できたときだけ「あした、岩が1つ うごくよ」と予告する
//   最短を逃した面・途中でやめた面は「おしい面」として1つだけ覚える（save.near = { id, day, k: あと何手（0 = 途中でやめた） }）
const todayDone = () => !!save.daily[D.jstDate()]?.stars;
const movedDue = () => save.moved && save.moved.ymd < visit.day ? save.moved : null;
const nearDue = () => {
  const n = save.near, i = n && n.day < visit.day ? STAGES.findIndex(st => st.id === n.id) : -1;
  return i >= 0 && unlocked(i) && starsOf(STAGES[i]) < 3 ? { ...n, i } : null;
};
const backReady = () => visit.fresh && save.back !== visit.day && !!save.first && save.first < visit.day && !!(movedDue() || nearDue());
function setNear(st, k) {
  const day = D.jstDate(), o = save.near;
  if (o?.day === day && o.k === 1 && k !== 1) return; // 「あと1手」の面があるうちは、そちらを残す
  save.near = { id: st.id, day, k };
}
function nearQuit() { // まだクリアしていない本編の面を、1手以上動かして離れた
  if (demo || !CUR || !s || L < 0 || STAGES[L] !== CUR || CUR.id === 'custom' || $('game').hidden || !s.moves || E.won(s) || starsOf(CUR)) return;
  setNear(CUR, 0); persist();
}
function planMoved(st) {
  const say = () => { if (CUR !== st || $('over').hidden || $('oStreak').querySelector('.pnext')) return; $('oStreak').insertAdjacentHTML('beforeend', '<small class="pnext">あした、この面の 岩が1つ うごくよ</small>'); liftBoard(); };
  if (save.moved?.ymd === st.daily) return void setTimeout(say, 400);
  aside({ kind: 'moved', stage: { map: st.map, edge: st.edge, daily: st.daily } }, v => { if (!v) return; save.moved = { ...v, ymd: st.daily }; persist(); say(); });
}
const movedStageOf = m => ({ id: 'moved', moved: m.ymd, name: '岩が うごいた！', map: m.map, opt: m.opt, ...(m.edge ? { edge: m.edge } : {}) });
async function backCard(title = 'おかえり！') {
  const mv = movedDue(), nr = mv ? null : nearDue(), ns = nextStage();
  save.back = visit.day; if (mv) delete save.moved; else delete save.near;
  persist();
  const when = (mv ? mv.ymd : nr.day) === D.prevDay(visit.day) ? 'きのう' : 'このまえ';
  const lead = mv ? `${when}の1問、|岩が1つ|うごいたよ${mv.opt >= 9 ? `|（最短${mv.opt}手）` : ''}` : nr.k ? `${when}の|おしい面。|${nr.k === 1 ? 'あと1手で|★3だったよ' : `あと${nr.k}手|みじかく|できるよ`}` : `${when}|とちゅうだった面。|つづきを|すべろう`;
  const go = ns >= 0 && ns !== nr?.i ? `つづきから STAGE ${ns + 1}` : '';
  Mx.track('back', { step: 'show', kind: mv ? 'moved' : 'near' });
  const r = await noteCard({ title, art: '', lead, body: A.miniMap(mv ? mv.map : STAGES[nr.i].map, mv?.to), yes: mv ? 'すべってみる' : nr.k ? 'もう一度 すべる' : `STAGE ${nr.i + 1} へ`, no: go, home: 'ホームへ' });
  Mx.track('back', { step: r || 'close', kind: mv ? 'moved' : 'near' });
  if (r === 'yes') start(mv ? -1 : nr.i, mv ? movedStageOf(mv) : undefined); else if (r === 'no') start(ns);
}
// タイトルのひとこと: 封の手紙があるあいだは、手紙のことを知らせる
const TAG = $('title').querySelector('.tag').textContent;
function drawTag() { $('title').querySelector('.tag').classList.toggle('mail', !!save.mail?.at && !save.mail.got); $('title').querySelector('.tag').textContent = save.mail?.at && !save.mail.got ? (save.mail.at < visit.day ? 'てがみが とどいているよ' : 'あした てがみが ひらけるよ') : TAG; }
// P84 ちょい見せ
const sneakReady = () => noteOk() && L === 9 && unlocked(10) && !!CUR && CUR === STAGES[9] && !c3 && !save.note?.sneak && STAGES.length > 30 && !starsOf(STAGES[30]);
const sneakNext = () => { L = 9; if (unlocked(10)) start(10); else show('select'); };
let nextBusy = false; // ちょい見せの面を読みこむ間は「つぎへ」を受けつけない（二度押しで先へ進まないように）
async function sneakOffer() {
  let pr = null;
  nextBusy = true;
  try { pr = (await loadPractice()).find(p => p.k === 'sneak'); } catch { /* 読めなかったら、そのまま次の面へ */ } finally { nextBusy = false; }
  if ($('over').hidden || !sneakReady()) return; // 待つ間にほかへ進んでいたら、つぎの機会に
  if (!pr) return sneakNext();
  (save.note ||= {}).sneak = 1; persist(); // 印は、カードを出す直前に付ける
  const r = await noteCard({ title: 'この先の氷、|のってみる？', art: `<span class="nctile">${A.crack(1)}</span>${A.penguin('g')}`, lead: 'ひびの氷は、|2回のると|われちゃうよ！|1面だけ|おためし', yes: 'すべってみる', no: 'つぎの面へ' });
  if (r === 'yes') start(-1, { ...pr, k: 'crack', id: 'practice', practice: true, sneak: true, ch: 4, pi: 30 });
  else if (r === 'no') sneakNext();
}
async function sneakEnd() {
  const r = await noteCard({ title: 'すべれたね！', art: `${A.penguin('g')}${A.penguin('b')}`, lead: 'ひびの氷は|31面から|本番だよ。|この先にも|あたらしい氷が|まってるよ', yes: unlocked(10) ? '第2章へ' : '★をあつめる' });
  if (r) sneakNext();
}

$('oRetry').onclick = () => {
  if ($('over').classList.contains('endless')) return show('title');
  Mx.track('again', { step: fork ? 'fork' : $('o3').hidden ? 'retry' : 'order', st: mSt(CUR) }); // やり直しがどう押されたか
  retryAt = performance.now();
  if (fork) startFork(); else start(L, L < 0 ? CUR : undefined);
};
// 新しい版が用意できていれば、「つぎへ」を押したときに切りかえてから、同じ行き先へ進む
$('oNext').onclick = () => {
  if (Up.busy()) return; // 切りかえを確かめている間の二度押しで、1面とばさないように
  const p = Up.ready() && nextPlan();
  if (p) Up.apply(p, () => !$('over').hidden).then(ok => { if (!ok && !$('over').hidden) goNext(); }); else goNext();
};
function nextPlan() { // 切りかえたあとの行き先。goNext と同じ順番。カードを出すときや、つづけて遊ぶ途中（どこまでも）では切りかえない
  const o = $('over').classList, main = i => i >= 0 ? { st: STAGES[i].id } : null;
  if (lineDone && o.contains('endless')) return run?.course ? { course: 1 } : { endless: 1 };
  if (!lineDone || nextBusy || noteBusy() || toasting || toastQ.length || sneakReady() || dailyReady() || $('oNext').dataset.go1 || o.contains('all') || CUR?.endless) return null;
  if (CUR?.moved && !todayDone()) return { today: 1 };
  if (CUR?.daily || CUR?.moved) return main(nextStage());
  if (CUR?.ev) return CUR.evn < 5 ? { ev: CUR.ev, k: CUR.evn } : { show: 'title' };
  if (c3) return openTo >= 0 ? { ...main(openTo), c3: 1 } : { show: 'title' };
  return L < 0 ? null : openTo >= 0 ? main(openTo) : unlocked(L + 1) ? main(L + 1) : { show: 'select' };
}
function goNext() {
  if (nextBusy || !$('noteCard').hidden) return; // 読みこみ中・おしらせカードが出ている間は受けつけない
  if (sneakReady()) return sneakOffer(); // P84 第1章のおわり: 先の仕掛けをちょい見せ
  if (dailyReady()) return dailyOffer(); // P81 5〜9面: きょうの1問の案内（クリア画面を見せたあと、「つぎへ」で）
  if (c3 && openTo < 0) return show('title'); // ★3チャレンジがぜんぶ終わった・のこりがこの面だけ
  if ($('oNext').dataset.go1) return start(0); // P29 リンクから来た人は1面へ
  if ($('over').classList.contains('endless')) return startEndless(0, run?.course ? D.jstDate() : null); // コースの「もう一度」はきょうのコース
  if ($('over').classList.contains('all')) return endlessOpen() ? (show('title'), openEMode()) : show('select');
  if (CUR?.endless) return startEndless(CUR.endless);
  if (CUR?.moved && !todayDone()) return void startDaily();
  if (CUR?.daily || CUR?.moved) { const ns = nextStage(); return ns >= 0 ? start(ns) : endlessOpen() ? (show('title'), openEMode()) : show('select'); }
  if (L >= 0 && openTo >= 0 && $('oNext').dataset.go1 !== '1') return start(openTo);
  if (CUR?.ev) return CUR.evn < 5 ? startEvent(EV[CUR.ev], CUR.evn) : show('title');
  if (L >= 0 && !unlocked(L + 1)) return show('select'); // P76 ★が足りない: 章の面をえらんで★をあつめる
  start(L + 1);
}
// 割り込み広告はステージ選択へ戻るこの1か所だけ（ADS オフの間は何もしない）
let chapterDone = false; // 章をクリアした直後（そのあと最初にステージ選択へ戻るときだけ true）
async function toSelectWithAd() {
  const ch = chapterDone; chapterDone = false;
  await M.maybeInterstitial({ cleared: STAGES.filter(x => starsOf(x)).length, firstDay: save.first === D.jstDate(), chapterDone: ch });
}
$('oSel').onclick = async () => {
  if (CUR?.daily || CUR?.endless || CUR?.ev || CUR?.moved || STAGES.length < 2) return show('title');
  await toSelectWithAd(); show('select');
};

// ---------- P48 ルールずかん（デザイン v31）----------
// マスごとに絵1枚＋ルール1〜2行。遊べる面（鍵の開いた面）に出てくるマスだけ見せ、まだのマスは「？」と「第n章で出会えるよ」。
const ZK = [
  { k: 'ice', name: 'こおり', text: 'ペンギンをスワイプ！ぶつかるまで止まらないよ', pic: () => `<div class="cell"><span class="pen">${A.penguin('b')}</span></div>`, has: () => true },
  { k: 'rock', name: 'いわ', text: 'ぶつかると止まるよ', pic: () => '<div class="cell rock"><i></i></div>', has: st => st.map.some(r => r.includes('#')) },
  { k: 'home', name: 'おうち', text: '同じ色のおうちでだけ止まるよ。ちがう色は通りぬける', pic: () => `<div class="cell" data-c="r">${A.home('r')}</div>`, has: () => true },
  { k: 'sea', name: 'うみ', text: 'はしに|カベなし。|すべりでると|ドボン！（1手ムダに）', pic: () => '<div class="cell"><span class="zsea"></span></div>', has: st => st.edge === 'sea' },
  { k: 'crack', name: 'ひびの氷', text: '2回通ると穴になるよ', pic: () => `<div class="cell crack">${A.crack(1)}</div>`, has: st => st.map.some(r => /[xz]/.test(r)) },
  { k: 'fish', name: 'さかな', text: '上をすべると取れるよ。ぜんぶ取るとコンプリート！', pic: () => `<div class="cell fish">${A.fish()}</div>`, has: st => st.map.some(r => r.includes('f')) },
  { k: 'kid', name: 'こども', text: '親の|うしろに|ついてくるよ。ほかのペンギンには|カベになるよ', pic: () => `<div class="cell"><span class="kid">${A.penguin('r')}</span></div>`, has: st => st.map.some(r => /[1-4]/.test(r)) },
  { k: 'turn', name: 'やじるしの氷', text: 'のると、その向きに曲がるよ', pic: () => `<div class="cell turn" data-dir=">">${A.turn('>')}</div>`, has: st => st.map.some(r => /[\^v<>]/.test(r)) },
  { k: 'warp', name: 'ワープのあな', text: '同じ色のあなはつながってるよ。入ると反対から出てくるよ', pic: () => `<div class="cell warp" data-w="o">${A.warp('o')}</div>`, has: st => st.map.some(r => /[opq]/.test(r)) },
  { k: 'snow', name: 'ゆきのけっしょう', text: 'のると止まるよ', pic: () => `<div class="cell flake">${A.snow()}</div>`, has: st => st.map.some(r => r.includes('*')), ev: true },
];
function zkMet(z) {
  if (z.ev) return Object.keys(save.xmas || {}).length > 0 || STAGES.some((st, i) => unlocked(i) && z.has(st));
  return STAGES.some((st, i) => unlocked(i) && z.has(st));
}
function zkWhere(z) {
  const i = STAGES.findIndex(st => z.has(st));
  return i >= 0 ? `第${chapOf(i)}章で出会えるよ` : 'イベントで出会えるよ';
}
let zkFrom = 'select', zkClock = false;
function openZukan(from) {
  zkFrom = from;
  const met = ZK.map(zkMet);
  $('zkN').textContent = `${met.filter(Boolean).length}/${ZK.length}`;
  $('zgrid').innerHTML = ZK.map((z, k) => met[k]
    ? `<div class="zk"><div class="zkp">${z.pic()}</div><b>${z.name}</b><p></p>${prIdx(z) >= 0 ? `<button type="button" class="ghost sm zkpr" data-k="${k}">れんしゅう</button>` : ''}</div>`
    : `<div class="zk no"><div class="zkp"><span class="zq">？</span></div><b>？？？</b><p>${zkWhere(z)}</p></div>`).join('');
  $('zgrid').querySelectorAll('.zk:not(.no) p').forEach((e, k) => setJa(e, ZK.filter((z, j) => met[j])[k].text));
  if (from === 'game') { $('game').hidden = true; $('zukan').hidden = false; } // ゲームは止めたまま裏に残す（show() を使うと遊んでいた面が終わってしまう）
  else show('zukan');
}
$('zkBack').onclick = () => {
  if (zkFrom === 'game') { $('zukan').hidden = true; $('game').hidden = false; menuBack(); return; }
  show(zkFrom);
};
$('zkSel').onclick = () => openZukan('select');
// P58 れんしゅう: そのマスがはじめて出る面を、★・コイン・じっせき・計測なしで遊ぶ。クリアしたらずかんへ戻る
const prIdx = z => z.ev ? -1 : STAGES.findIndex((st, i) => unlocked(i) && z.has(st)); // イベントだけのマス（ゆき）は出さない
let prFrom = 'select';
$('zgrid').onclick = e => {
  const b = e.target.closest('.zkpr'); if (!b) return;
  const i = prIdx(ZK[+b.dataset.k]); if (i < 0) return;
  if (zkFrom === 'game' && !CUR?.practice) prFrom = STAGES.length === 1 || CUR?.daily || CUR?.ev ? 'title' : 'select'; // ゲームの途中から来たときは、その面は終わりにする
  else if (zkFrom !== 'game') prFrom = zkFrom; // れんしゅう中にずかんから別のれんしゅうへ行ったときは、最初の戻り先のまま
  if (zkFrom === 'game' && CUR?.endless && run && !run.over) endlessSave(); // エンドレス・きょうのコースの記録を残してから
  Snd.play('tap');
  // P78 れんしゅう専用の小さな盤（stages/practice.json、データ係）。読めなければ今までどおり本編の面
  const k = ZK[+b.dataset.k].k, go = pr => start(-1, pr ? { ...pr, id: 'practice', practice: true, ch: chapOf(i), pi: i } : { ...STAGES[i], id: 'practice', practice: true, ch: chapOf(i), pi: i });
  loadPractice().then(list => go(list.find(p => p.k === k)), () => go(null));
};
let PRACTICE = null;
const loadPractice = () => PRACTICE ? Promise.resolve(PRACTICE) : fetch('stages/practice.json').then(r => r.json()).then(d => (PRACTICE = d.practice));
async function practiceEnd() {
  await kidsHome();
  Snd.play('clear'); vib([20, 40, 20]);
  pop('できた！', pos((s.R - 1) / 2, (s.C - 1) / 2));
  const st = CUR;
  await wait(1200);
  if (CUR !== st) return;
  if (st.sneak) return sneakEnd();
  openZukan(prFrom);
}
$('setZk').onclick = () => { $('setSheet').hidden = true; openZukan('title'); };
// P69 おためし（?fresh=1）: タイトルに印、せっていから最初からやり直せる（ふだんのセーブには触らない）
if (FRESH) { $('trial').hidden = false; $('setTrialRow').hidden = false; }
$('setTrial').onclick = () => { if (!FRESH) return; wiping = true; try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); };
$('setTut').onclick = () => { save.tut2 = save.tut2?.gift ? { gift: 1 } : {}; persist(); $('setTut').textContent = 'OK！'; setTimeout(() => { $('setTut').textContent = '見る'; }, 1200); }; // P64 チュートリアルをもう一度（券はもう配らない）


// ---------- P64 段階チュートリアル（タイトルのコーチマーク。デザイン係 v41）----------
// 面の中とクリア画面では止めない（1〜7面は帯の1行 TUTORIAL で教える）。吹き出しはタイトルにもどったときだけ。
// 進み具合は save.tut2 = { ステップ名: 1 }。「とばす」で { all: 1 }（せっていの「もういちど見る」で消える）。
// 前から遊んでいる人（本編10面以上クリア）には出さない。1面の指ガイド（save.tut）は今のまま。
// 指す場所が見つからないときは、そのステップは出さずに済みにする（止まらない）。
function coach({ at, text, sub = '', step = '', tap = false, doText = '', okToo = false, soft = false }) { // okToo: 押してもらう吹き出しにも OK を出す（押さずに閉じられる）。soft: 「とばす」を出さず、ほかの所を押せば閉じる
  return new Promise(done => {
    const els = (Array.isArray(at) ? at : [at]).filter(Boolean).slice(0, 2);
    const rs = els.map(e => { const r = e.getBoundingClientRect(), p = 8; return { x: r.left - p, y: r.top - p, w: r.width + p * 2, h: r.height + p * 2 }; });
    const W = innerWidth, H = innerHeight, o = document.createElement('div'); o.className = 'coach';
    o.innerHTML = `<svg class="cm-dim" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><mask id="cmMask"><rect width="${W}" height="${H}" fill="#fff"/>${rs.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="18" fill="#000"/>`).join('')}</mask></defs><rect class="fill" width="${W}" height="${H}" mask="url(#cmMask)"/></svg>`
      + rs.map(r => `<i class="cm-ring" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></i>`).join('')
      + `<div class="cm-box">${step ? `<span class="cm-step">${step}</span>` : ''}<p class="cm-t"></p>${tap ? `<p class="cm-do">${doText || 'おしてみよう'}</p>${okToo ? '<button type="button" class="cm-ok">OK</button>' : ''}` : '<button type="button" class="cm-ok">OK</button>'}${soft ? '' : '<button type="button" class="cm-skip">チュートリアルをとばす</button>'}</div>`;
    const t = o.querySelector('.cm-t'); setJa(t, text); if (sub) t.insertAdjacentHTML('beforeend', `<small>${esc(sub)}</small>`);
    document.body.appendChild(o);
    // 吹き出しの位置: 1つ目の場所が上半分なら下へ、下半分なら上へ。しっぽは場所の真ん中に向ける
    const box = o.querySelector('.cm-box'), r0 = rs[0] || { x: W / 2, y: H / 2, w: 0, h: 0 }, below = r0.y + r0.h / 2 < H / 2;
    box.classList.add(below ? 'down' : 'up');
    box.style[below ? 'top' : 'bottom'] = (below ? r0.y + r0.h + 16 : H - r0.y + 16) + 'px';
    let bx = box.getBoundingClientRect();
    if (bx.top < 8 || bx.bottom > H - 8) { box.style.bottom = ''; box.style.top = Math.max(8, Math.min(H - 8 - bx.height, bx.top)) + 'px'; bx = box.getBoundingClientRect(); } // 指す場所が大きいときも、吹き出しは画面の中に
    box.style.setProperty('--tail', Math.min(bx.width - 24, Math.max(24, r0.x + r0.w / 2 - bx.left)) + 'px');
    const end = v => { if (coachClose === close) coachClose = null; o.remove(); done(v); }, close = () => end({});
    coachClose = close;
    o.querySelector('.cm-skip')?.addEventListener('click', () => end({ skip: true }));
    o.querySelector('.cm-ok')?.addEventListener('click', () => end({}));
    if (tap) o.addEventListener('click', e => { const k = rs.findIndex(r => e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h); if (k >= 0) { end({}); els[k].click(); } else if (soft) end({}); });
    if (soft) addEventListener('resize', () => end({ moved: true }), { once: true }); // 画面の大きさが変わったら、場所をはかり直して出しなおす（firstGuide）
  });
}

const tutOn = k => !SHOW && !demo && !window.__noTut && !save.tut2?.all && !save.tut2?.[k];
const tutMark = k => { (save.tut2 ||= {})[k] = 1; persist(); };
const shown = e => !!e && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0;
let tutBusy = false;
async function tut(k, opts) {
  if (!tutOn(k) || tutBusy) return false;
  const at = (Array.isArray(opts.at) ? opts.at : [opts.at]).filter(shown);
  if (!at.length) { tutMark(k); return false; }
  tutMark(k); tutBusy = true;
  const r = await coach({ ...opts, at });
  tutBusy = false;
  Mx.track('tut', { step: k, skip: !!r.skip }); // P70 どの吹き出しまで見たか・どこでとばしたか（ステップ名だけ）
  if (r.skip) { save.tut2 = { ...(save.tut2 || {}), all: 1 }; persist(); return false; }
  return true;
}
// はじめてのホーム: 「あそぶ」を押す場所を教える（オーナー 2026-12-27）。吹き出しは画面に組みこみ（index.html の #wel と指の絵。#title.first のときだけ）。
// 画面を暗くしたり操作を止めたりしない＝開いた瞬間の明るい絵をそのまま見せる
let guided = false;
function firstGuide() { if (!guided && noteOk()) { guided = true; Mx.track('tut', { step: 't1', skip: false }); } }
// タイトルにもどったとき（5・8・9・10面のクリアのあと）。1回に1つだけ
async function tutTitle() {
  if (!mainClear() && !dailyEver()) return firstGuide();
  if (save.tut2?.all) return;
  await wait(700); if ($('title').hidden || tutBusy || !$('homeGift').hidden || !$('homeAsk').hidden || !$('noteCard').hidden) return;
  const done = i => !!STAGES[i] && starsOf(STAGES[i]) > 0;
  if (tutOn('pic')) return tut('pic', { at: $('picCard'), text: '★を|あつめるたびに、|絵が|できていくよ！', sub: 'なんの絵かな？' });
  if (done(4) && tutOn('t5')) (save.note ||= {}).day = 1; // ここで知らせるので、クリア画面の案内（P81）は出さない
  if (done(4) && tutOn('t5')) return tut('t5', { at: $('daily'), text: 'きょうの1問が|ひらいたよ！|毎日1問、|🔥つづけると|記録が|のびるよ', sub: 'ヒントは1日3回（やり直しでは戻らない）' }, 'title');
  if (done(7) && tutOn('t8')) return tut('t8', { at: $('ward'), text: '🐟コインが30たまると、きせかえと交換できるよ', sub: 'ヒント券とも交換できる', tap: true, doText: 'きせかえをおしてみよう', okToo: true }, 'title');
  if (done(8) && tutOn('t9')) return tut('t9', { at: [$('tSet'), $('bdgBtn')], text: '🏅コレクション・|⚙️せっていは|ここだよ。|📖ずかんは|せっていからも|開けるよ' }, 'title');
  if (done(9) && tutOn('t10')) return tut('t10', { at: $('pick'), text: STAGES.slice(0, 10).every(st => starsOf(st) > 2) ? '第1章クリア！|ここから|すきな面を|えらべるよ' : '第1章クリア！|前の面に|もどって|★3を|ねらえるよ' }, 'title'); // 第1章がぜんぶ★3の人に「★3をねらえるよ」とは言わない
}

// ==== デザイン係 v44 P77 章のカードと章のとびら: js/app.js に追記 ====
// 詩（1〜10章は企画係、11〜30章はデザイン係。ひらがな中心・2文・25字前後。章名が変わったら詩も合わせて直す）
const CH_POEM = {
  1: 'はじめての こおりの うえ。すべって、ぶつかって、おうちへ。', 2: 'ゆきの やまを こえたら、なかまが まってる。',
  3: 'うみの においが してきた。はしっこには きをつけて。', 4: 'ぴしっ、と こおりが ないた。ふむのは にかいまで。',
  5: 'きらきら さかなが およぐ うみ。ぜんぶ あつめられるかな。', 6: 'ちいさな あしあとが ついてくる。いっしょに かえろうね。',
  7: 'うみも ひびも さかなも。ぜんぶ まぜて、いざ！', 8: 'おやこで わたる、こわれそうな こおり。はなれないでね。',
  9: 'やじるしが ささやく。こっちへ まがって、くるりん。', 10: 'あなに とびこめば、べつの あなから ひょっこり。',
  11: 'しずかな みずうみに、ひびの こおり。そっと すべろう。', 12: 'うみの うえにも やじるし。まがった さきは、うみかも？',
  13: 'あなを くぐると、ひびの こおり。ふむ かずを かぞえてね。', 14: 'さかなが はねる、ひろい うみ。おちないように あつめよう。',
  15: 'まがって、とびこんで、また まがる。めが まわりそう！', 16: 'いわ、いわ、いわの めいろ。でぐちは きっと ある。',
  17: 'あなの でぐちは うみの そば。いきおいに ちゅうい。', 18: 'やじるしの さきに ひびの こおり。にどめは ないよ。',
  19: 'よにん そろって しゅっぱつ。ぶつかりあって、すすもう。', 20: 'うみ、ひび、やじるし、あな。ここまでの ぜんぶで いこう。',
  21: 'あおく ふかい うみの うえ。こおりは もう ぎりぎり。', 22: 'やじるしだらけの めいろ。どれに のるかが かぎだよ。',
  23: 'とびこむ たびに こおりが なく。あなと ひびの ちえくらべ。', 24: 'さかなを おって くるりん。まがる さきで きらり。',
  25: 'いろの ちがう ふたつの あな。どっちに はいる？', 26: 'みわたす かぎりの こおり。とおくの おうちまで ひとすべり。',
  27: 'うみが うずを まいて いる。まがって、とんで、おちないで。', 28: 'のれるのは いちどか にど。やじるしも われそう。',
  29: 'よにんで うみの きわへ。おしあわないで、ゆっくりね。', 30: 'さいごの こおりの むこうに、みんなの おうち。いこう！',
};
// 章の絵: その章の「新しいマス」を小さく2つまで＋ペンギン1羽。sea=波 crack=ひび turn=矢印 warp=ワープ fish=魚 kid=子 pens=4羽
const CH_ART = { 1: [], 2: ['pens'], 3: ['sea'], 4: ['crack'], 5: ['fish'], 6: ['kid'], 7: ['sea', 'crack'], 8: ['kid', 'crack'], 9: ['turn'], 10: ['warp'],
  11: ['sea', 'crack'], 12: ['sea', 'turn'], 13: ['crack', 'warp'], 14: ['sea', 'fish'], 15: ['turn', 'warp'], 16: [], 17: ['sea', 'warp'], 18: ['crack', 'turn'], 19: ['pens'], 20: ['turn', 'warp'],
  21: ['sea', 'crack'], 22: ['turn'], 23: ['warp', 'crack'], 24: ['turn', 'fish'], 25: ['warp', 'warp2'], 26: [], 27: ['sea', 'warp'], 28: ['crack', 'turn'], 29: ['sea', 'pens'], 30: ['warp', 'turn'] };
const CH_PEN = c => 'bgry'[(c - 1) % 4]; // 章ごとに表に出るペンギンの色を回す
const chTile = k => ({
  sea: `<span class="cc-t sea"></span>`, crack: `<span class="cc-t">${A.crack(1)}</span>`, turn: `<span class="cc-t">${A.turn('>')}</span>`,
  warp: `<span class="cc-t">${A.warp ? A.warp('o') : ''}</span>`, warp2: `<span class="cc-t">${A.warp ? A.warp('p') : ''}</span>`, fish: `<span class="cc-t">${A.fish()}</span>`,
  kid: `<span class="cc-t kid">${A.penguin('r')}</span>`, pens: `<span class="cc-t kid">${A.penguin('y')}</span>`,
}[k] || '');
const chArt = c => `<div class="cc-art"><span class="cc-p">${A.penguin(CH_PEN(c))}</span>${(CH_ART[c] || []).map(chTile).join('')}</div>`;
// 章のカード（ステージ選択の章タブの下、面のグリッドの上。今の h3.chap の代わり）。need = ひらくのに要る★（なければ 0）
function chapCard(c, stars, max, open = true, need = 0) {
  const pct = max ? Math.round(stars / max * 100) : 0;
  return `<section class="chcard${open ? '' : ' lock'}" data-ch="${c}">${chArt(c)}<div class="cc-tx"><small>第${c}章</small><b>${CHAPTERS[c - 1] || ''}</b><p>${esc(CH_POEM[c] || '')}</p>`
    + (open ? `<div class="cc-st"><i class="cc-bar"><i style="width:${pct}%"></i></i><span>★ ${stars}/${max}</span></div>`
            : `<div class="cc-st lockt">🔒 ${need && chapStars(c - 1) < need ? `<span class="nw">第${c - 1}章で ★${need}</span> <span class="nw">あつめよう</span> <span class="nw">（あと★${need - chapStars(c - 1)}）</span>` : `<span class="nw">第${c - 1}章を</span><span class="nw">クリアすると</span><span class="nw">開くよ</span>`}</div>`) + `</div></section>`;
}
// 章のとびら（その章を初めて開いたときだけ。save.door[c] = 1）。［はじめる］で閉じてその章の1面目へ
function chapDoor(c) {
  return new Promise(ok => {
    const d = document.createElement('div'); d.className = 'chdoor'; d.dataset.ch = c;
    d.innerHTML = `<div class="cd-in">${chArt(c)}<small>第${c}章</small><h2>${CHAPTERS[c - 1] || ''}</h2><p></p><button type="button" class="cd-go">はじめる</button></div>`;
    setJa(d.querySelector('p'), CH_POEM[c] || ''); $('app').appendChild(d);
    const t0 = performance.now(); // 「はじめる」はクリア画面の「つぎへ」と同じ場所。二度押しで絵を見ずに飛ばないよう、出てから0.4秒は押しても無視
    d.querySelector('.cd-go').onclick = () => { if (performance.now() - t0 < 400) return; d.remove(); ok(); };
  });
}

// ---------- 画面確認用 ?show=…（デザイン・テスト用。遊ぶ人には関係なし。セーブは書きかえない）----------
// 例: ?show=clear&n=10（10面を★2でクリアした画面）/ ?show=clear&n=5&stars=3 / ?show=watch&n=5 / ?show=recap
// 使える名前は SHOWS のキー。&n= は面の番号（1から）。
const SHOWS = {
  title: () => show('title'), select: () => show('select'), shop: () => { shopFrom = 'title'; show('shop'); }, badges: () => show('badges'),
  about: () => $('aboutBtn').onclick(), editor: () => show('editor'), settings: () => $('tSet').onclick(), cal: () => openCal(),
  emode: () => openEMode(), course: () => openEMode(true), recap: () => $('recap').onclick(), news: () => $('news').onclick(),
  zukan: () => openZukan('select'), menu: n => { start(n); $('gBack').onclick(); },
  game: n => start(n), clear: (n, stars) => showClear(n, stars), watch: n => showClear(n, 2).then(() => { start(n); playDemo(n, E.solveState(s)); }),
  homeask: () => { hsFrom = 'auto'; drawHomeAsk(); $('homeAsk').hidden = false; }, homewait: () => { hsFrom = 'auto'; drawHomeAsk('wait'); $('homeAsk').hidden = false; }, homegift: () => openHomeGift(),
  watchask: n => showClear(n, 2).then(() => $('oWatch').onclick()),
};
function showScreen(name) {
  const f = SHOWS[name];
  if (!f) { console.warn('[show] 使える名前:', Object.keys(SHOWS).join(', ')); return; }
  const n = Math.max(0, Math.min(STAGES.length - 1, (+params.get('n') || 10) - 1)), stars = +params.get('stars') || 2;
  return f(n, stars);
}
// 面を最初から解いてクリア画面を出す（★2はムダな1手を先に入れる）。アニメはしない。
async function showClear(i, stars) {
  start(i);
  if (stars < 3) {
    const k0 = E.solveState(s)?.length ?? 0, ok = [];
    for (const p of s.pens) for (const d of ['up', 'down', 'left', 'right']) { // 遠回りになる最初の1手（★2はいちばん小さい遠回り、★1は大きいほう）
      if (p.kid || p.home) continue;
      const t = E.clone(s), r = E.slide(t, p.id, d);
      const rest = r && !r.fall && !E.won(t) && E.solveState(t);
      if (rest && rest.length + 1 > k0) ok.push({ id: p.id, d, n: rest.length + 1 });
    }
    ok.sort((x, y) => stars === 1 ? y.n - x.n : x.n - y.n);
    if (ok[0]) E.slide(s, ok[0].id, ok[0].d);
  }
  for (const m of E.solveState(s) || []) E.slide(s, m.id, m.dir);
  place(); markHomes(); paintIce(); hud();
  if (E.won(s)) await end();
}

// ---------- boot ----------
// P42 2回目からの起動を速くする（sw.js）。最初の読み込みが終わってから登録する。?nosw で外せる。
function regSW() {
  const sw = navigator.serviceWorker;
  if (params.has('nosw')) { sw?.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); return; }
  if (SHOW) return;
  const go = () => setTimeout(() => Up.watch(updHost), 1500);
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
// ---------- 新しい版への切りかえ（js/update.js）。ホーム・ステージ選択で何も出ていないときか、クリア画面の「つぎへ」でだけ ----------
let touchAt = 0, lineDone = false;
for (const ev of ['pointerdown', 'pointermove', 'wheel']) addEventListener(ev, () => { touchAt = performance.now(); }, { capture: true, passive: true });
const updHost = {
  idle: () => lineDone && !document.hidden && (!$('title').hidden || !$('select').hidden) && performance.now() - touchAt > 1200
    && !noteBusy() && !toasting && !toastQ.length && !document.querySelector('.over:not([hidden])') && !['daily', 'endless'].some(id => $(id).classList.contains('wait')),
  plan: () => ({ show: $('select').hidden ? 'title' : 'select' }),
  // 記録が本当に端末に書けたかを読みなおして確かめる。書けない端末では切りかえない（読み込みなおすと消えてしまうため）
  save: () => { persist(); try { const j = JSON.stringify(save); if (localStorage.getItem(SAVE_KEY) !== j) return false; localStorage.setItem(BAK_KEY, j); return true; } catch (e) { return false; } },
  more: () => ({ cfx: cfxQ }), // まだ見せていないコレクションの演出も引きつぐ
  cover: on => {
    document.querySelector('.upd')?.remove(); if (!on) return;
    const d = document.createElement('div'); d.className = 'upd'; d.setAttribute('role', 'status');
    d.innerHTML = `<div class="upd-in"><div class="upd-p">${A.penguin('b')}</div><b>あたらしくするよ</b><p>ちょっとだけ まってね<br>きろくは そのままだよ</p></div>`;
    $('app').appendChild(d);
  },
  url: () => { // シェアのリンクなど、1回だけ使う印は外す（同じ面へまた飛んだりしないように）。ほかの印は残す
    const q = new URLSearchParams(params);
    for (const k of ['liff.state', 'q', 'by', 'st', 'daily', 'course', 'm', 't', 'v', 'home', 'copysave']) q.delete(k);
    return location.pathname + (String(q) && '?' + q) + location.hash;
  },
  warm: () => { loadPractice().catch(() => {}); }, // しまい場所がない端末では、あとで読むファイルを先に読んでおく
};
// 切りかえた直後: 行くはずだった面・画面へ
async function afterUpdate({ plan: p, same }) {
  if (Array.isArray(p.cfx)) cfxQ = p.cfx;
  try {
    if (p.st) { const i = STAGES.findIndex(x => x.id === p.st); if (i >= 0 && unlocked(i)) { c3 = !!p.c3; start(i); } }
    else if (p.today) await startDaily();
    else if (EV[p.ev]) await startEvent(EV[p.ev], p.k);
    else if (p.course || p.endless) await startEndless(0, p.course ? D.jstDate() : null);
    else if (p.show === 'select') show('select');
  } catch (e) { console.warn('[update]', e); }
  if (same) return;
  if (!$('game').hidden) { hintMsg('✨ あたらしくなったよ', true); const m = boardEl.querySelector('.hintmsg.top'); m?.classList.add('resume'); setTimeout(() => m?.remove(), 2000); }
  else { toastQ.push({ icon: '✨', tier: 'silver', head: 'アップデート', name: 'あたらしくなったよ！' }); setTimeout(nextToast, 500); }
}
// LIFF の読み込み（LINEのサーバー）を待たずに遊べるようにする。LIFF はシェアとバージョン表示にしか使わない。
const verText = line => `v${VERSION}${BETA ? ' / ベータ' : ''}${DEV ? ' / DEV' : ''}${FRESH ? ' / はじめから' : ''}${Mx.isTester() ? ' / テスト端末' : ''}${line?.ok ? (line.inClient ? ' / LINE' : ' / LIFF') : ''}`;
$('ver').textContent = verText();
$('app').addEventListener('scroll', () => { $('app').scrollLeft = 0; $('app').scrollTop = 0; }); // はみ出した背景の山のぶん、画面全体がずれることがあるのを止める
let loadFail = false;
let lineInfo;
const lineReady = Line.initLine().then(line => { lineInfo = line; $('ver').textContent = verText(line); }).finally(() => { lineDone = true; });
{ // バージョン表示を3秒以内に7回たたくと「テスト端末」の印を付け外し（この端末の記録を集計から外す。運営者の試し遊び用）。表示に「/ テスト端末」が出る
  let n = 0, tm = 0;
  $('ver').addEventListener('click', () => {
    clearTimeout(tm); tm = setTimeout(() => { n = 0; }, 3000);
    if (++n < 7) return;
    n = 0; Mx.toggleTester(); $('ver').textContent = verText(lineInfo);
  });
}
const updated = Up.booted(VERSION);
(async () => {
  try { STAGES = await loadStages(); }
  catch (e) { console.warn('[stages] load failed', e); loadFail = true; $('play').classList.remove('wait', 'early'); $('play').innerHTML = '<span id="playMain">もう一度 よみこむ</span>'; return; }
  Snd.bgm(true);
  if (!save.first) { save.first = D.jstDate(); persist(); }
  { // P38 起動: 初回起動から何日目・その日の初回起動か（最後に起動した日だけを保存。IDは保存しない）
    const t = D.jstDate(), ymd = v => Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8));
    const day = Math.round((ymd(t) - ymd(save.first)) / 864e5) + 1, firstToday = save.lastOpen !== t;
    if (firstToday) { save.lastOpen = t; persist(); }
    Mx.init({ v: VERSION, day, ...(FRESH ? { trial: true } : {}) }); /* おためし（?fresh=1）は集計から外せるように印だけ */ if (!updated || firstToday) Mx.track('launch', { /* 版の切りかえで開きなおした分は、起動の回数に数えない */  first_today: firstToday, cleared: mainClear(), coins: coinsNow() });
  }
  migrateBoards();
  applyWear(); setCh(save.lastCh || 1); drawTitleGoal(); drawCoins(); streakBrokeNotice();
  if (!save.chMig) { save.chOpen ||= {}; for (let c = 2; c <= chapOf(STAGES.length - 1); c++) if (starsOf(STAGES[(c - 1) * 10 - 1]) > 0) save.chOpen[c] = 1; save.chMig = 1; persist(); } // P76 前から開いていた章は開いたまま
  if (!save.tut2 && mainClear() >= 10) { save.tut2 = { all: 1 }; persist(); } // P64 前から遊んでいる人（10面以上クリア）にはチュートリアルを出さない
  if (!save.dailyOpen && (mainClear() >= 5 || Object.keys(save.daily).length)) { save.dailyOpen = 1; persist(); } // 前から遊んでいた人にはお知らせなしでそのまま出す
  drawTitle(); drawNews(); drawEvents(); drawRecap(); loadOpenEvents(); if (evNow()) setCh(evNow().key);
  otoshidama();
  lineReady.then(homeIconOpen); // P80 ホーム画面のアイコンからひらいた
  if (!VIA_LINK) setTimeout(checkBadges, 600); // 前から遊んでいた人のコレクションも、ここでさかのぼって達成（リンクから来たときは帯に重ねないよう、クリア時にまとめて）
  if (params.has('map')) start(0);
  else if (updated) await afterUpdate(updated);
  else if (!VIA_LINK && await resumeGame()) { /* P34 続きから */ }
  else if (params.get('q') && (fst = friendStage())) start(-1, fst);
  else if (params.get('course')) { if (params.get('course') === D.jstDate()) startEndless(0, D.jstDate()); else { show('title'); openEMode(!endlessOpen()); } } // P40 シェアからきょうのコースへ（日がかわっていたら選ぶシート。まだ開いていない人は「おわったよ」）
  else if (D.isYmd(params.get('daily')) && params.get('daily') <= D.jstDate()) { challenge = readChallenge(); startDaily(params.get('daily')); }
  else if (params.get('st')) {
    const i = STAGES.findIndex(st => st.id === params.get('st'));
    if (i >= 0) { challenge = readChallenge(); start(i); }
  }
  if ($("game").hidden && !VIA_LINK) titleNotes(); // P64 タイトルで出すコーチマーク・カード（起動したとき）。途中から再開したとき（読みこみを待つ面も）は出さないよう、再開のあとで決める
  if (SHOW) showScreen(SHOW);
  $('play').classList.remove('wait', 'early');
  if (window.__early && !SHOW && !$('title').hidden && !noteBusy()) $('play').click(); // 読みこみが終わる前に「あそぶ」が押されていた（index.html の小さなスクリプトが覚えておく）
  window.__early = 0;
  setTimeout(() => (window.requestIdleCallback || setTimeout)(dailyWarm), 1500); // きょうの1問の盤面を、ひまな時に先に作っておく
  regSW();
  window.PS = { E, STAGES, start, go, hud, save, get cur() { return CUR; }, get s() { return s; }, reset: () => { localStorage.removeItem(SAVE_KEY); location.reload(); }, cfxNow: () => checkBadges() }; // コンソールからいじる用（cfxNow: 検査でコレクションの演出をすぐ出して閉じる）
})();
