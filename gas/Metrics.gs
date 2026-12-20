// PENGUIN SLIDE! 遊ばれ方の集計（P38）。gas/README.md の「遊ばれ方の集計」の手順で、タイム集計とは別のスプレッドシートに貼って公開する。
// アプリ（js/metrics.js）から {rows:[...]} がまとめて届く。1行=1イベント。個人を特定する情報は届かない（端末IDもない）。
const MSHEET = 'events';
const COLS = ['ev', 'sid', 't', 'v', 'day', 'first_today', 'st', 'kind', 'moves', 'opt', 'sec', 'hints', 'stars', 'n', 'why', 'src', 'from', 'item', 'price', 'type', 'free', 'tickets', 'zero', 'cleared', 'coins', 'step', 'chapter', 'skip', 'trial'];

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
  return sh;
}

// ---------------------------------------------------------------------------
// 日ごとのまとめ（シート daily）と、毎朝のメール。
//  - summarize()        : events シートから日ごとのまとめを作り直して daily シートに書く（手で実行してもよい）
//  - sendDailyReport()  : まとめを作り直し、きのうの数字をメールで送る（送り先 = このスクリプトの持ち主）
//  - setupDailyReport() : 毎朝 9時（日本時間）に sendDailyReport が動くようにする。最初に1回だけ手で実行する
//
// 端末IDは持たない作りなので、「人数」は次のように数える:
//  - その日の訪問者数 = その日の初回起動（first_today = true）の数。端末ごとに1日1回だけ true になる
//  - 新しい人       = 初回起動の日（day = 1）の初回起動の数
//  - 翌日も来た率   = 今日 day = 2 で来た人 ÷ きのうの新しい人（7日後も同じ考え方で day = 8）
// おためし（trial = true）の起動・操作は数えない。
const TZ = 'Asia/Tokyo';
const DSHEET = 'daily';
const DCOLS = ['日付', '訪問者数', '新しい人', '起動回数', '1人あたり起動', '翌日も来た率', '7日後も来た率', '面を始めた数', 'クリア数', '途中でやめた数',
  '進み 0面', '1〜10面', '11〜50面', '51〜100面', '101〜200面', '201面〜', '進みの真ん中', 'ホームで押されたボタン（多い順）', 'やめた面（多い順）'];

function summarize() {
  const sh = msheet(), n = sh.getLastRow() - 1;
  const days = {};
  if (n > 0) {
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const ix = k => head.indexOf(k);
    const I = { ev: ix('ev'), day: ix('day'), ft: ix('first_today'), st: ix('st'), item: ix('item'), cleared: ix('cleared'), trial: ix('trial') };
    const yes = v => v === true || v === 'TRUE' || v === 'true';
    sh.getRange(2, 1, n, head.length).getValues().forEach(r => {
      if (!(r[0] instanceof Date) || yes(r[I.trial])) return;
      const d = Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd');
      const a = days[d] || (days[d] = { users: 0, fresh: 0, d2: 0, d8: 0, launch: 0, start: 0, clear: 0, quit: 0, prog: [], taps: {}, quits: {} });
      const ev = r[I.ev];
      if (ev === 'launch') {
        a.launch++;
        if (yes(r[I.ft])) {
          a.users++;
          const day = Number(r[I.day]);
          if (day === 1) a.fresh++; else if (day === 2) a.d2++; else if (day === 8) a.d8++;
          a.prog.push(Number(r[I.cleared]) || 0);
        }
      } else if (ev === 'start') a.start++;
      else if (ev === 'clear') a.clear++;
      else if (ev === 'quit') { a.quit++; const s = String(r[I.st] || '?'); a.quits[s] = (a.quits[s] || 0) + 1; }
      else if (ev === 'tap') { const b = String(r[I.item] || '?'); a.taps[b] = (a.taps[b] || 0) + 1; }
    });
  }
  const keys = Object.keys(days).sort();
  const prev = (d, k) => Utilities.formatDate(new Date(new Date(d + 'T12:00:00+09:00').getTime() - k * 864e5), TZ, 'yyyy-MM-dd');
  const rate = (x, base) => base ? Math.round(x / base * 1000) / 10 + '%' : '';
  const top = (o, k) => Object.keys(o).sort((p, q) => o[q] - o[p]).slice(0, k).map(x => x + ':' + o[x]).join(' ');
  const rows = keys.map(d => {
    const a = days[d], p = a.prog.slice().sort((x, y) => x - y);
    const cnt = (lo, hi) => p.filter(v => v >= lo && v <= hi).length;
    return [d, a.users, a.fresh, a.launch, a.users ? Math.round(a.launch / a.users * 10) / 10 : '',
      rate(a.d2, (days[prev(d, 1)] || {}).fresh), rate(a.d8, (days[prev(d, 7)] || {}).fresh),
      a.start, a.clear, a.quit, cnt(0, 0), cnt(1, 10), cnt(11, 50), cnt(51, 100), cnt(101, 200), cnt(201, 1e9),
      p.length ? p[Math.floor(p.length / 2)] : '', top(a.taps, 8), top(a.quits, 5)];
  });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ds = ss.getSheetByName(DSHEET) || ss.insertSheet(DSHEET);
  ds.clearContents();
  ds.getRange(1, 1, 1, DCOLS.length).setValues([DCOLS]); ds.setFrozenRows(1);
  if (rows.length) ds.getRange(2, 1, rows.length, DCOLS.length).setValues(rows);
  return rows;
}

function sendDailyReport() {
  const rows = summarize();
  const y = Utilities.formatDate(new Date(Date.now() - 864e5), TZ, 'yyyy-MM-dd');
  const r = rows.find(x => x[0] === y);
  const to = Session.getEffectiveUser().getEmail();
  const url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  if (!r) { MailApp.sendEmail(to, `PENGUIN SLIDE 利用状況 ${y}`, `${y} は起動がありませんでした。\n\n集計表: ${url}`); return; }
  const lines = DCOLS.map((k, i) => `${k}: ${r[i] === '' ? '-' : r[i]}`);
  const week = rows.slice(-7), sum = i => week.reduce((s, x) => s + (Number(x[i]) || 0), 0);
  lines.push('', `直近7日: 訪問者 のべ${sum(1)}（1日平均 ${Math.round(sum(1) / week.length * 10) / 10}）/ 新しい人 ${sum(2)} / クリア ${sum(8)}`);
  lines.push('', `集計表: ${url}`);
  MailApp.sendEmail(to, `PENGUIN SLIDE 利用状況 ${y}（訪問者 ${r[1]}人）`, lines.join('\n'));
}

function setupDailyReport() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendDailyReport').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendDailyReport').timeBased().everyDays(1).atHour(9).inTimezone(TZ).create();
}
