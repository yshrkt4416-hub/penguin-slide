// PENGUIN SLIDE! クリアタイム集計（Google Apps Script）
// 使い方は gas/README.md。スプレッドシートの「拡張機能 > Apps Script」に、このファイルの中身を貼って公開する。
// シート "times" に 1プレイ1行で記録し、同じ人（uid）は自己ベストだけを順位計算に使う。

const SHEET = 'times';

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad json' }); }
  const stage = String(body.stage || ''), uid = String(body.uid || '').slice(0, 40);
  const ms = Math.round(Number(body.ms)), moves = Math.round(Number(body.moves));
  // ありえない値ははじく（ズル・壊れたデータ対策の最低限）
  if (!/^[a-z0-9_-]{1,24}$/i.test(stage) || !uid || !(ms >= 300 && ms <= 3600000) || !(moves >= 1 && moves <= 999) || ms < moves * 120) {
    return out({ ok: false, error: 'invalid' });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet();
    const last = sh.getLastRow();
    const rows = last > 1 ? sh.getRange(2, 2, last - 1, 3).getValues() : []; // stage, ms, uid ... 列 B〜D
    const best = {};
    rows.forEach(r => {
      if (String(r[0]) !== stage || String(r[2]) === uid) return;
      const k = String(r[2]), v = Number(r[1]);
      if (!(k in best) || v < best[k]) best[k] = v;
    });
    sh.appendRow([new Date(), stage, ms, uid, moves]);
    return out(stats(ms, Object.values(best)));
  } finally {
    lock.releaseLock();
  }
}

// 動作確認用: ブラウザでウェブアプリのURLを開くと件数が出る
function doGet() {
  return out({ ok: true, rows: Math.max(0, sheet().getLastRow() - 1) });
}

function stats(ms, others) {
  const total = others.length + 1;
  const rank = 1 + others.filter(x => x < ms).length;
  const top = Math.max(1, Math.ceil(rank / total * 100));
  let dev = null;
  if (total >= 5) {
    const xs = others.concat([ms]).map(Math.log);
    const mu = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mu) * (b - mu), 0) / xs.length) || 1;
    dev = Math.round(Math.min(90, Math.max(10, 50 + 10 * (mu - Math.log(ms)) / sd)));
  }
  return { ok: true, rank: rank, total: total, top: top, dev: dev };
}

function sheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['日時', 'ステージ', 'タイム(ms)', 'プレイヤーID', '手数']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
