// CI: 面づくり（きょうの1問・どこまでもペンギン）の検査。node だけ・ブラウザ不要・1分以内。
// ① 12/26〜1/10 のきょうの1問が、v1.4.0 で配った盤面と同じ（配った盤面は1マスも変えない。ハッシュで比べる）
// ② どこまでも（コース 12/27・1/3 の 11〜40面目）: 1面の面づくりが CPU 1.5秒以内・解ける・最短が範囲内・同じ盤なし・矢印/ひびの面は3匹
// ③ 12/26 のコース（切り替え日 ENDLESS_LIGHT_FROM より前）は v1.4.0 と同じ条件（40面ぶん）・同じ盤面（1〜13面目。FULL=1 で40面ぜんぶ＝数分かかる）
// ④ 12/26〜1/10 の「岩が1つ うごいた面」（movedStage）: 作れた面は 解ける・opt 一致・きのうの最短手順では解けない・4〜10手・動くのは岩1つ。土曜 12/26 は作れる
//   node tests/gentime.mjs
import * as D from '../js/daily.js';
import * as E from '../js/engine.js';

let bad = 0;
const ng = m => { bad++; console.log('NG  ' + m); }, ok = m => console.log('OK  ' + m);
const hash = st => { let x = 0x811c9dc5; for (const c of st.map.join('/') + '|' + st.opt + '|' + (st.edge || '')) { x ^= c.codePointAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(36); };
const courseSeed = (ymd, k) => Math.floor(D.rngOf(+ymd * 131 + k * 7919 + 3)() * 1e9); // js/app.js の courseSeed と同じ
const cpu = f => { const c0 = process.cpuUsage(), v = f(), c = process.cpuUsage(c0); return [v, Math.round((c.user + c.system) / 1000)]; };

// ① きょうの1問（v1.4.0 = e9c1ae3 の dailyStage で作ったハッシュ）
const dailies = {};
const DAILY = {"20261226": "z4kgbh", "20261227": "85j9pt", "20261228": "1vpfkki", "20261229": "1x0by01", "20261230": "1347082", "20261231": "181emq", "20270101": "ptdy08", "20270102": "1s2d5ep", "20270103": "12nj436", "20270104": "176hl24", "20270105": "126p0n", "20270106": "1ugo6xd", "20270107": "z0wfem", "20270108": "lqar5", "20270109": "18k48on", "20270110": "1krswot"};
{
  let slow = 0, n = 0;
  for (const [ymd, want] of Object.entries(DAILY)) {
    const [st, ms] = cpu(() => D.dailyStage(ymd)); n++; slow = Math.max(slow, ms); dailies[ymd] = st;
    if (hash(st) !== want) ng(`きょうの1問 ${ymd}: 盤面が v1.4.0 とちがう（${hash(st)} ≠ ${want}）`);
    else if (E.solve(st) !== st.opt) ng(`きょうの1問 ${ymd}: opt ${st.opt} が合わない`);
  }
  ok(`きょうの1問 ${n}日ぶん: v1.4.0 と同じ盤面（いちばん重い日 CPU ${slow}ms）`);
}

// ③ 12/26 のコース（切り替え日より前）は今までのまま
const OLD_PARAMS = '[{"R":7,"C":6,"pens":3,"min":7,"max":9,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":7,"max":9,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":7,"max":9,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":7,"max":9,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":7,"max":9,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":8,"max":10,"sea":true,"crack":0},{"R":7,"C":6,"pens":3,"min":8,"max":10,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":8,"max":10,"sea":false,"crack":0},{"R":7,"C":6,"pens":3,"min":8,"max":10,"sea":true,"crack":0},{"R":7,"C":6,"pens":3,"min":8,"max":10,"sea":false,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":10,"max":12,"sea":true,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":10,"max":12,"sea":true,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":11,"max":13,"sea":true,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":true,"crack":0,"warps":1},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":12,"max":14,"sea":true,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":true,"crack":0,"warps":1},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":12,"max":14,"sea":true,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":true,"crack":0,"warps":1},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":12,"max":14,"sea":true,"crack":0},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":0,"arrows":2},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":true,"crack":0,"warps":1},{"R":6,"C":6,"pens":4,"min":9,"max":11,"sea":false,"crack":2}]';
const OLD_COURSE = ["1yom74k", "1w2ufpt", "1azwt50", "qqoszs", "l12pzj", "1io4s6q", "14712uo", "18iace0", "b380v7", "wjci5p", "e0hnbx", "1iipi4r", "30zyo4", "1e71ud6", "s82xwc", "121liwk", "1r7h5mz", "s7c6bf", "k3svh3", "1vg5vah", "y1l05e", "yxgbnk", "bx6nrb", "hrals7", "fscya3", "17pfk2f", "dydyu7", "olqa0t", "x6e340", "qotzxq", "16s4lp5", "1wzn79p", "lyclde", "1twrxz3", "bq8bc9", "xjjw1i", "1braril", "z3vfne", "1cetkgu", "v81fkt"];
{
  if (D.ENDLESS_LIGHT_FROM !== '20261227') ng(`ENDLESS_LIGHT_FROM が ${D.ENDLESS_LIGHT_FROM}（12/26 までのコースは変えない）`);
  const light = '20261226' >= D.ENDLESS_LIGHT_FROM;
  const now = JSON.stringify(Array.from({ length: 40 }, (_, k) => D.endlessParamsExt(k, light)));
  if (now !== OLD_PARAMS) ng('12/26 のコース: 面の条件が v1.4.0 とちがう'); else ok('12/26 のコース: 面の条件 40面ぶんが v1.4.0 と同じ');
  const upto = process.env.FULL ? 40 : 13; let same = 0;
  for (let k = 0; k < upto; k++) {
    const st = D.endlessStage(k, courseSeed('20261226', k), true, light);
    if (hash(st) === OLD_COURSE[k]) same++; else ng(`12/26 のコース ${k + 1}面目: 盤面が v1.4.0 とちがう（${hash(st)} ≠ ${OLD_COURSE[k]}）`);
  }
  ok(`12/26 のコース: 1〜${upto}面目のうち ${same}面が v1.4.0 と同じ盤面`);
}

// ② 切り替え日からのコース: 11〜40面目の面づくりが軽い
const LIMIT = 1500, LIMIT_OLD = 3000; // 矢印・ひびの面（3匹にした面）は 1.5秒。4匹の海・ワープの面は今までと同じ作り方（この機械で最大 0.9〜1.2秒）なので、遅い CI で落ちないよう 3秒
for (const ymd of ['20261227', '20270103']) {
  const seen = new Set(); let sum = 0, max = 0, maxK = 0, maxNew = 0, errs = 0;
  for (let k = 10; k < 40; k++) {
    const o = D.endlessParamsExt(k, ymd >= D.ENDLESS_LIGHT_FROM);
    const [st, ms] = cpu(() => D.endlessStage(k, courseSeed(ymd, k), true, ymd >= D.ENDLESS_LIGHT_FROM));
    sum += ms; if (ms > max) { max = ms; maxK = k; } if ((o.arrows || o.crack) && ms > maxNew) maxNew = ms;
    const e = [], pens = E.load(st).pens.filter(p => !p.kid).length;
    const lim = o.arrows || o.crack ? LIMIT : LIMIT_OLD;
    if (ms > lim) e.push(`面づくり CPU ${ms}ms > ${lim}ms`);
    if (E.check(st).length) e.push('盤面の形: ' + E.check(st).join(' '));
    if (E.solve(st) !== st.opt) e.push(`opt ${st.opt} が合わない（解き直し ${E.solve(st)}）`);
    if (st.opt < o.min || st.opt > o.max) e.push(`最短 ${st.opt} が範囲 ${o.min}〜${o.max} の外`);
    if (pens !== o.pens) e.push(`ペンギン ${pens}匹（条件は ${o.pens}匹）`);
    if ((o.arrows || o.crack) && o.pens !== 3) e.push('矢印・ひびの面が3匹でない');
    if ((o.arrows || o.crack) && (o.min < 9 || o.max > 11)) e.push(`矢印・ひびの面の最短の範囲 ${o.min}〜${o.max}（9〜11 のはず）`);
    if (seen.has(st.map.join('/'))) e.push('同じ盤面が前に出ている'); seen.add(st.map.join('/'));
    if (e.length) { errs++; ng(`コース ${ymd} ${k + 1}面目: ${e.join(' / ')}`); }
  }
  if (!errs) ok(`コース ${ymd} 11〜40面目: 解ける・最短は範囲内・同じ盤なし。面づくり CPU 合計 ${sum}ms・最大 ${max}ms（${maxK + 1}面目）・矢印/ひびの面の最大 ${maxNew}ms`);
}

// ④ 岩が1つ うごいた面（日曜は元の最短が12手以上で、5秒の時間切れまで探して作れないのがふつうなので、ここでは見ない）
{
  let made = 0, days = 0, alt = 0; const none = [];
  for (const [ymd, st] of Object.entries(dailies)) {
    if (D.weekday(ymd) === 0) continue;
    days++; const mv = D.movedStage(st), e = [];
    if (!mv) { none.push(D.label(ymd)); if (ymd === '20261226') ng('岩がうごいた面 12/26(土): 作れない（予備の候補で作れるはず）'); continue; }
    made++; if (mv.opt > D.MOVED_MAX) alt++;
    const path = E.solveState(E.load(st)), s = E.load(mv), diff = st.map.join('').split('').filter((c, i) => c !== mv.map.join('')[i]).length;
    if (E.check(mv).length) e.push('盤面の形');
    if (E.solve(mv) !== mv.opt) e.push(`opt ${mv.opt} が合わない`);
    if (path.every(m => E.slide(s, m.id, m.dir)) && E.won(s)) e.push('きのうの最短手順で解けてしまう');
    if (mv.opt < 4 || mv.opt > D.MOVED_ALT_MAX || mv.opt > Math.max(D.MOVED_MAX, st.opt)) e.push(`最短 ${mv.opt}手（4〜${D.MOVED_ALT_MAX}手で、9手以上は元の ${st.opt}手以下のはず）`);
    if (diff !== 2) e.push(`変わったマスが ${diff}（岩1つ＝2マスのはず）`);
    if (e.length) ng(`岩がうごいた面 ${ymd}: ${e.join(' / ')}`);
  }
  ok(`岩がうごいた面 12/26〜1/10（日曜をのぞく ${days}日）: ${made}日 作れた（うち9手以上の予備 ${alt}日）。作れない日: ${none.join('・') || 'なし'}`);
}

console.log(bad ? `\n${bad} 件の問題があります` : '\n面づくり OK');
process.exit(bad ? 1 : 0);
