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

function doGet() { return ContentService.createTextOutput(JSON.stringify({ ok: true, rows: Math.max(0, msheet().getLastRow() - 1) })).setMimeType(ContentService.MimeType.JSON); }

function msheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(MSHEET);
  if (!sh) { sh = ss.insertSheet(MSHEET); sh.appendRow(['日時'].concat(COLS)); sh.setFrozenRows(1); }
  return sh;
}
