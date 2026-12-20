// PENGUIN SLIDE! 遊ばれ方の集計（P38）。gas/README.md の「遊ばれ方の集計」の手順で、タイム集計とは別のスプレッドシートに貼って公開する。
// アプリ（js/metrics.js）から {rows:[...]} がまとめて届く。1行=1イベント。個人を特定する情報は届かない（端末IDもない）。
const MSHEET = 'events';
const COLS = ['ev', 'sid', 't', 'v', 'day', 'first_today', 'st', 'kind', 'moves', 'opt', 'sec', 'hints', 'stars', 'n', 'why', 'src', 'from', 'item', 'price', 'type', 'free', 'tickets', 'zero', 'cleared', 'coins', 'step', 'chapter', 'skip', 'trial', 'tester'];

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return ContentService.createTextOutput('bad json'); }
  const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 50)
    .filter(r => r && /^[a-z_]{1,16}$/.test(String(r.ev)))
    .map(r => [new Date()].concat(COLS.map(k => { const v = r[k]; return typeof v === 'string' ? v.slice(0, 32) : typeof v === 'number' || typeof v === 'boolean' ? v : ''; })));
  if (!rows.length) return ContentService.createTextOutput('ok');
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = msheet();
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  } finally { lock.releaseLock(); }
  return ContentService.createTextOutput('ok');
}

// URL はアプリに書かれて誰でも見えるので、GET には集計の中身も件数も返さない（届いているかはシートで見る）。
function doGet() { return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON); }

function msheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(MSHEET);
  if (!sh) { sh = ss.insertSheet(MSHEET); sh.appendRow(['日時'].concat(COLS)); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < COLS.length + 1) sh.getRange(1, 1, 1, COLS.length + 1).setValues([['日時'].concat(COLS)]); // 列を足したときに見出しも足す
  return sh;
}

// ---------------------------------------------------------------------------
// KPI の集計（タブ「KPIサマリー」「日別KPI」）と、毎朝のメール。生の記録（events）はそのまま残す。
//  - setupKpi()        : 最初に1回だけ実行。除外設定・KPIタブを作り、毎朝9時（日本時間）のメールを予約する
//  - updateKpi()       : KPIタブを作り直す（毎朝自動。手で実行してもよい）
//  - sendDailyReport() : KPIタブを作り直し、きのうのKPIをメールで送る（送り先 = このスクリプトの持ち主だけ）
//
// 集計に入れないもの:
//  - おためし（trial）と、テスト端末の印（tester）が付いた記録
//  - タブ「除外設定」に書いた期間の記録（公開前のテストなど。行を足せば期間を増やせる）
//
// 人数の数え方（端末IDは持たない）:
//  - DAU（その日に来た人）= その日の初回起動の数。端末ごとに1日1回だけ first_today = true になる
//  - 新規 = 初めて遊んだ日（day = 1）の初回起動の数
//  - 翌日継続率 = きょう day = 2 で来た人 ÷ きのうの新規（7日継続率は day = 8 ÷ 7日前の新規）
const TZ = 'Asia/Tokyo';
const XSHEET = '除外設定', SSHEET = 'KPIサマリー', DSHEET = '日別KPI';
const BUTTONS = { play: 'あそぶ', daily: 'きょうの1問', pick: 'ステージをえらぶ', endless: 'どこまでもペンギン', make: 'マップをつくる',
  ward: 'きせかえ', news: 'おしらせ', tSet: 'せってい', bdgBtn: 'コレクション', aboutBtn: 'このアプリについて', recap: 'ことしのふりかえり',
  xmas: 'クリスマス', newyear: 'おしょうがつ', setsubun: 'せつぶん', valentine: 'バレンタイン', hina: 'ひなまつり', white: 'ホワイトデー' };

const ymd = d => Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
const shift = (d, k) => ymd(new Date(new Date(d + 'T12:00:00+09:00').getTime() + k * 864e5));
const yes = v => v === true || v === 'TRUE' || v === 'true';

function exclusions() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(XSHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().filter(r => r[0] instanceof Date && r[1] instanceof Date).map(r => [r[0].getTime(), r[1].getTime()]);
}

// events を日ごとに数える。返り値 { 'yyyy-MM-dd': {...} }
function countDays() {
  const sh = msheet(), n = sh.getLastRow() - 1, days = {};
  if (n <= 0) return days;
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], ix = k => head.indexOf(k);
  const I = { ev: ix('ev'), day: ix('day'), ft: ix('first_today'), st: ix('st'), item: ix('item'), cleared: ix('cleared'), trial: ix('trial'), tester: ix('tester') };
  const ex = exclusions();
  sh.getRange(2, 1, n, head.length).getValues().forEach(r => {
    if (!(r[0] instanceof Date) || yes(r[I.trial]) || (I.tester >= 0 && yes(r[I.tester]))) return;
    const t = r[0].getTime(); if (ex.some(e => t >= e[0] && t <= e[1])) return;
    const d = ymd(r[0]);
    const a = days[d] || (days[d] = { dau: 0, fresh: 0, d2: 0, d8: 0, sess: 0, start: 0, clear: 0, quit: 0, share: 0, hint: 0, shop: 0, prog: [], taps: {}, quits: {} });
    switch (r[I.ev]) {
      case 'launch':
        a.sess++;
        if (yes(r[I.ft])) {
          a.dau++; const day = Number(r[I.day]);
          if (day === 1) a.fresh++; else if (day === 2) a.d2++; else if (day === 8) a.d8++;
          a.prog.push(Number(r[I.cleared]) || 0);
        }
        break;
      case 'start': a.start++; break;
      case 'clear': a.clear++; break;
      case 'quit': { a.quit++; const s = String(r[I.st] || '?'); a.quits[s] = (a.quits[s] || 0) + 1; break; }
      case 'share': a.share++; break;
      case 'hint': a.hint++; break;
      case 'shop_open': a.shop++; break;
      case 'tap': { const b = String(r[I.item] || '?'); a.taps[b] = (a.taps[b] || 0) + 1; break; }
    }
  });
  return days;
}

// 期間（日付の配列）のKPIをまとめる。比率は分子・分母を足してから割る
function kpi(days, list) {
  const z = { dau: 0, fresh: 0, d2: 0, d8: 0, sess: 0, start: 0, clear: 0, quit: 0, share: 0, hint: 0, shop: 0, prog: [], taps: {}, quits: {}, base1: 0, base7: 0, n: list.length, active: 0 };
  list.forEach(d => {
    const a = days[d]; if (!a) return;
    z.active++;
    ['dau', 'fresh', 'd2', 'd8', 'sess', 'start', 'clear', 'quit', 'share', 'hint', 'shop'].forEach(k => { z[k] += a[k]; });
    z.prog = z.prog.concat(a.prog);
    Object.keys(a.taps).forEach(k => { z.taps[k] = (z.taps[k] || 0) + a.taps[k]; });
    Object.keys(a.quits).forEach(k => { z.quits[k] = (z.quits[k] || 0) + a.quits[k]; });
    z.base1 += (days[shift(d, -1)] || {}).fresh || 0;
    z.base7 += (days[shift(d, -7)] || {}).fresh || 0;
  });
  const p = z.prog.slice().sort((x, y) => x - y), div = (x, y) => y ? x / y : '';
  return Object.assign(z, {
    dauAvg: div(z.dau, z.n), repeat: z.dau - z.fresh, sessPer: div(z.sess, z.dau), r1: div(z.d2, z.base1), r7: div(z.d8, z.base7),
    clearRate: div(z.clear, z.start), clearPer: div(z.clear, z.dau), median: p.length ? p[Math.floor(p.length / 2)] : '', max: p.length ? p[p.length - 1] : '',
  });
}

// KPIの行の定義: [名前, 値の取り出し, 表示形式, 説明]
const ROWS = [
  ['DAU（来た人）', k => k.n > 1 ? k.dauAvg : k.dau, '#,##0.0', 'その日に1回以上開いた人。複数日は1日平均'],
  ['新規ユーザー', k => k.fresh, '#,##0', '初めて開いた人'],
  ['リピーター', k => k.repeat, '#,##0', '2日目以降の人（のべ）'],
  ['起動回数', k => k.sess, '#,##0', 'アプリを開いた回数'],
  ['1人あたり起動回数', k => k.sessPer, '0.0', '起動回数 ÷ 来た人'],
  ['翌日継続率', k => k.r1, '0.0%', '前日の新規のうち、次の日も来た割合'],
  ['7日継続率', k => k.r7, '0.0%', '7日前の新規のうち、その日に来た割合'],
  ['プレイ開始数', k => k.start, '#,##0', '面を始めた回数（本編・きょうの1問・イベントなど）'],
  ['クリア数', k => k.clear, '#,##0', '面をクリアした回数'],
  ['クリア率', k => k.clearRate, '0.0%', 'クリア数 ÷ プレイ開始数'],
  ['1人あたりクリア数', k => k.clearPer, '0.0', 'クリア数 ÷ 来た人'],
  ['途中でやめた数', k => k.quit, '#,##0', '面の途中でホームなどへ戻った回数'],
  ['進み具合（真ん中）', k => k.median, '0', '来た人のクリア済み本編面数の中央値'],
  ['進み具合（いちばん先）', k => k.max, '0', 'いちばん進んでいる人のクリア済み面数'],
  ['ヒント使用', k => k.hint, '#,##0', 'ヒントボタンを押した回数'],
  ['ショップ表示', k => k.shop, '#,##0', 'ショップを開いた回数'],
  ['シェア', k => k.share, '#,##0', 'シェアボタンを押した回数'],
];

function updateKpi() {
  const days = countDays(), today = ymd(new Date()), yest = shift(today, -1);
  const range = (end, n) => Array.from({ length: n }, (_, i) => shift(end, -i));
  const all = Object.keys(days).sort();
  const P = { today: kpi(days, [today]), yest: kpi(days, [yest]), prev: kpi(days, [shift(yest, -1)]), w: kpi(days, range(yest, 7)), m: kpi(days, range(yest, 30)), all: kpi(days, all) };
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // --- KPIサマリー
  const sh = ss.getSheetByName(SSHEET) || ss.insertSheet(SSHEET, 0);
  sh.clear(); sh.clearConditionalFormatRules();
  sh.getRange('A1').setValue('PENGUIN SLIDE  KPIサマリー').setFontSize(16).setFontWeight('bold');
  sh.getRange('A2').setValue(`更新: ${Utilities.formatDate(new Date(), TZ, 'yyyy/MM/dd HH:mm')}（毎朝9時に自動更新）　テスト端末・おためし・「除外設定」の期間は含みません`).setFontColor('#666666');
  const head = ['指標', `昨日 (${yest.slice(5)})`, '前日比', '直近7日', '直近30日', '累計', `今日 (${today.slice(5)}, 途中)`, '説明'];
  const body = ROWS.map(([name, f, , note]) => {
    const y = f(P.yest), pv = f(P.prev);
    const diff = typeof y === 'number' && typeof pv === 'number' && pv ? y / pv - 1 : '';
    return [name, y, diff, f(P.w), f(P.m), f(P.all), f(P.today), note];
  });
  sh.getRange(4, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff');
  sh.getRange(5, 1, body.length, head.length).setValues(body);
  ROWS.forEach(([, , fmt], i) => { sh.getRange(5 + i, 2, 1, 1).setNumberFormat(fmt); sh.getRange(5 + i, 4, 1, 4).setNumberFormat(fmt); });
  sh.getRange(5, 3, body.length, 1).setNumberFormat('+0%;-0%;0%');
  const dr = sh.getRange(5, 3, body.length, 1);
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0).setFontColor('#1a7f37').setRanges([dr]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0).setFontColor('#c62828').setRanges([dr]).build(),
  ]);
  sh.getRange(5, 1, body.length, 1).setFontWeight('bold');
  for (let i = 0; i < body.length; i += 2) sh.getRange(5 + i, 1, 1, head.length).setBackground('#f3f6fa');
  sh.getRange(5, 8, body.length, 1).setFontColor('#666666');

  // 下の表: ホームのボタン / 進み具合 / やめた面（直近7日）
  let r = 6 + body.length;
  const block = (title, cols, rows, fmts) => {
    sh.getRange(r, 1).setValue(title).setFontWeight('bold').setFontSize(12); r++;
    sh.getRange(r, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#dbe5f1'); r++;
    if (!rows.length) { sh.getRange(r, 1).setValue('（まだ記録がありません）').setFontColor('#999999'); r += 2; return; }
    sh.getRange(r, 1, rows.length, cols.length).setValues(rows);
    (fmts || []).forEach((f, i) => { if (f) sh.getRange(r, i + 1, rows.length, 1).setNumberFormat(f); });
    r += rows.length + 1;
  };
  const tapTotal = Object.values(P.w.taps).reduce((a, b) => a + b, 0);
  block('ホーム画面で押されたボタン（直近7日）', ['ボタン', '回数', '割合'],
    Object.keys(P.w.taps).sort((a, b) => P.w.taps[b] - P.w.taps[a]).map(k => [BUTTONS[k] || k, P.w.taps[k], P.w.taps[k] / tapTotal]), ['', '#,##0', '0.0%']);
  const bins = [['0面（まだクリアなし）', 0, 0], ['1〜10面', 1, 10], ['11〜30面', 11, 30], ['31〜50面', 31, 50], ['51〜100面', 51, 100], ['101〜200面', 101, 200], ['201〜300面', 201, 1e9]];
  const pw = P.w.prog;
  block('進み具合（直近7日に来た人、のべ）', ['クリア済みの本編面数', '人数', '割合'],
    pw.length ? bins.map(([l, lo, hi]) => { const c = pw.filter(v => v >= lo && v <= hi).length; return [l, c, c / pw.length]; }) : [], ['', '#,##0', '0.0%']);
  block('途中でやめた面 TOP10（直近7日）', ['面', '回数'],
    Object.keys(P.w.quits).sort((a, b) => P.w.quits[b] - P.w.quits[a]).slice(0, 10).map(k => [k, P.w.quits[k]]), ['', '#,##0']);
  sh.setFrozenRows(4);
  sh.setColumnWidth(1, 200); [2, 3, 4, 5, 6, 7].forEach(c => sh.setColumnWidth(c, 105)); sh.setColumnWidth(8, 360);
  sh.getRange(4, 2, body.length + 1, 6).setHorizontalAlignment('right');

  // --- 日別KPI（新しい日が上）
  const ds = ss.getSheetByName(DSHEET) || ss.insertSheet(DSHEET, 1);
  ds.clear();
  const dh = ['日付'].concat(ROWS.map(x => x[0]));
  const drows = all.slice().reverse().map(d => [d].concat(ROWS.map(([, f]) => f(kpi(days, [d])))));
  ds.getRange(1, 1, 1, dh.length).setValues([dh]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff').setWrap(true);
  if (drows.length) {
    ds.getRange(2, 1, drows.length, dh.length).setValues(drows);
    ROWS.forEach(([, , fmt], i) => ds.getRange(2, i + 2, drows.length, 1).setNumberFormat(fmt));
  }
  ds.setFrozenRows(1); ds.setFrozenColumns(1); ds.setColumnWidth(1, 100);
  for (let c = 2; c <= dh.length; c++) ds.setColumnWidth(c, 95);
  ds.setRowHeight(1, 48);

  // 並び: KPIサマリー → 日別KPI → 除外設定 → events（生データ）
  [SSHEET, DSHEET, XSHEET, MSHEET].forEach((n, i) => { const t = ss.getSheetByName(n); if (t) { ss.setActiveSheet(t); ss.moveActiveSheet(i + 1); } });
  ss.setActiveSheet(sh);
  return P;
}

function sendDailyReport() {
  const P = updateKpi(), y = shift(ymd(new Date()), -1);
  const to = Session.getEffectiveUser().getEmail(), url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  const show = (v, fmt) => v === '' || v === undefined ? '-' : fmt.indexOf('%') >= 0 ? (Math.round(v * 1000) / 10) + '%' : fmt.indexOf('.0') >= 0 ? String(Math.round(v * 10) / 10) : String(Math.round(v));
  const lines = [`PENGUIN SLIDE KPI（${y}）`, '', '指標：昨日（前日比）／直近7日／直近30日'];
  ROWS.forEach(([name, f, fmt]) => {
    const a = f(P.yest), b = f(P.prev);
    const diff = typeof a === 'number' && typeof b === 'number' && b ? `（${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)}%）` : '';
    lines.push(`・${name}：${show(a, fmt)}${diff}／${show(f(P.w), fmt)}／${show(f(P.m), fmt)}`);
  });
  const taps = Object.keys(P.w.taps).sort((a, b) => P.w.taps[b] - P.w.taps[a]).slice(0, 5).map(k => `${BUTTONS[k] || k} ${P.w.taps[k]}`);
  const quits = Object.keys(P.w.quits).sort((a, b) => P.w.quits[b] - P.w.quits[a]).slice(0, 5).map(k => `${k} ${P.w.quits[k]}`);
  lines.push('', `ホームで押されたボタン（直近7日）：${taps.join('、') || 'なし'}`, `途中でやめた面（直近7日）：${quits.join('、') || 'なし'}`);
  lines.push('', '※DAU・継続率などの直近7日/30日は1日平均や期間全体の割合です。テスト端末・おためし・除外設定の期間は含みません。', `集計表: ${url}`);
  MailApp.sendEmail(to, `PENGUIN SLIDE KPI ${y}：DAU ${show(P.yest.dau, '0')}人・新規 ${P.yest.fresh}人`, lines.join('\n'));
}

// 最初に1回だけ。cutoff より前（公開前のテスト）を除外に入れる
function setupKpi() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let xs = ss.getSheetByName(XSHEET);
  if (!xs) {
    xs = ss.insertSheet(XSHEET);
    xs.getRange(1, 1, 1, 3).setValues([['開始', '終了', 'メモ']]).setFontWeight('bold').setBackground('#dbe5f1');
    xs.getRange(2, 1, 1, 3).setValues([[new Date('2026-01-01T00:00:00+09:00'), new Date(), '公開前のテスト（加藤さん・Claude・ご家族）']]);
    xs.getRange('A:B').setNumberFormat('yyyy/MM/dd HH:mm');
    xs.setColumnWidth(1, 150); xs.setColumnWidth(2, 150); xs.setColumnWidth(3, 360); xs.setFrozenRows(1);
    xs.getRange('E1').setValue('この期間の記録はKPIに入りません。行を足すと除外する期間を増やせます（開始・終了は日時）。').setFontColor('#666666');
  }
  ['daily', 'シート1', 'Sheet1'].forEach(n => { const t = ss.getSheetByName(n); if (t && ss.getSheets().length > 1) ss.deleteSheet(t); });
  updateKpi();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendDailyReport').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendDailyReport').timeBased().everyDays(1).atHour(9).inTimezone(TZ).create();
}
