// さかなコインの収支（共通スクリプト）— データ・レベルデザイン係。第3期からこのファイルが正本（共有フォルダの data/coins.mjs はここからコピー）
// CI: node tests/data/coins.mjs --repo . --check … ビジネス係の基準（business/coin-economy.md）を外れたら fail
//   ① 一度きり ÷ 常設（着せかえ＋おうち）が 35〜50%   ② 毎日（きょうの1問×7日）÷ 週替わり1週の平均 が 30〜50%
// 値はリポジトリの js/app.js・js/art.js・stages/stages.json から読む。値付けを変えたら再実行するだけ。
//   node data/coins.mjs --repo <リポジトリ> [--days 28] [--stages-per-day 3] [--star3 0.5] [--fish 0.7] [--fcomp 0.3] [--nohint 0.6] [--endless 0] [--md]
//   --star3  初クリア時に★3を取る割合（残りはあとで取り直さない、控えめ想定）
//   --fish   魚を取る割合（1面のうち取れる魚の割合）  --fcomp 魚コンプ（+3）になる割合
//   --nohint ヒントなしでクリアする割合  --endless 1日にエンドレスで進む面数（5面ごと+5）
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1]; };
const repo = resolve(arg('--repo', process.env.PENGUIN_REPO || '.'));
const P = { days: +arg('--days', 28), perDay: +arg('--stages-per-day', 3), star3: +arg('--star3', 0.5), fish: +arg('--fish', 0.7), fcomp: +arg('--fcomp', 0.3), nohint: +arg('--nohint', 0.6), endless: +arg('--endless', 0) };
const md = argv.includes('--md'), asJson = argv.includes('--json');

const app = readFileSync(resolve(repo, 'js/app.js'), 'utf8');
const art = readFileSync(resolve(repo, 'js/art.js'), 'utf8');
const stages = JSON.parse(readFileSync(resolve(repo, 'stages/stages.json'), 'utf8')).stages;

// ---- コードから値を読む ----
const num = re => { const m = app.match(re); if (!m) throw new Error('app.js から読めない: ' + re); return +m[1]; };
const wears = [...app.matchAll(/\{ id: '(\w+)', name: '([^']+)', price: (\d+)(?:, after: \d+)? \}/g)].map(m => ({ id: m[1], name: m[2], price: +m[3] }));
const homes = [...app.match(/const HOMES = \[(.*?)\];/)[1].matchAll(/name: '([^']+)', price: (\d+)/g)].map(m => ({ name: m[1], price: +m[2] }));
const shopWears = wears.filter(w => !homes.some(h => h.name === w.name));
const WPRICE = Object.fromEntries([...app.match(/const WPRICE = \{(.*?)\};/)[1].matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2]]));
const WEEKLY = [...art.match(/export const WEEKLY = \[([\s\S]*?)\];/)[1].matchAll(/\[([^\]]*)\]/g)].map(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]));
const TICKET_PRICE = num(/TICKET_PRICE = (\d+)/), TICKET_DAY = num(/TICKET_DAY = (\d+)/);
const badges = [...app.matchAll(/\{ id: '(\w+)', name: '([^']+)', how: '([^']+)'.*?coin: (\d+)/g)].map(m => ({ id: m[1], name: m[2], coin: +m[4] }));
const dailyCoin = num(/earned \+= 1; coins \+= (\d+);/);
const iconCoin = num(/const ICON_COIN = (\d+)/); // P80 ホーム画面のアイコンからひらくと毎日1回
// P79 初★3: 100面までは star3Coin、101面からは star3Coin2（app.js の「coins += L >= 100 ? a : b」）
const s3m = app.match(/n === 3 && starsBefore < 3\) coins \+= (?:L >= (\d+) \? (\d+) : )?(\d+)/);
if (!s3m) throw new Error('app.js から読めない: 初★3のコイン');
const star3From = s3m[1] ? +s3m[1] : Infinity, star3Coin2 = s3m[1] ? +s3m[2] : +s3m[3], star3Coin = +s3m[3];
const star3At = i => i >= star3From ? star3Coin2 : star3Coin; // i = 面の番号（0から）
const fcompCoin = num(/save\.fcomp\[st\.id\] = 1; coins \+= (\d+)/);
const endlessCoin = num(/if \(st\.endless % 5 === 0\) addCoins\((\d+)[^)]*\)/);
const fishOf = st => st.map.join('').split('f').length - 1;
const fishTotal = stages.reduce((a, st) => a + fishOf(st), 0), fishStages = stages.filter(fishOf).length;
// デイリー/エンドレスは js/gen.js の generate() で作る。generate は 'f' を置かないので魚は0。さらに app.js は daily で魚コインを数えない。
const genHasFish = /'f'/.test(readFileSync(resolve(repo, 'js/gen.js'), 'utf8'));
const dailyFishPaid = !/if \(!custom && !daily\) \{\s*if \(s\.fish0\)/.test(app);

// ---- 収支 ----
const once = [
  ['じっせき' + badges.length + '種', badges.reduce((a, b) => a + b.coin, 0)],
  [star3From < stages.length ? `初★3（+${star3Coin} × ${star3From}面、+${star3Coin2} × ${stages.length - star3From}面）` : `初★3（+${star3Coin} × ${stages.length}面）`, stages.reduce((a, _, i) => a + star3At(i), 0)],
  [`魚（${fishTotal}匹 × 1）`, fishTotal],
  [`魚コンプ（+${fcompCoin} × ${fishStages}面）`, fcompCoin * fishStages],
];
const onceSum = once.reduce((a, x) => a + x[1], 0);
const wearSum = shopWears.reduce((a, w) => a + w.price, 0), homeSum = homes.reduce((a, h) => a + h.price, 0);
const weekCost = WEEKLY.map(w => w.reduce((a, id) => a + (WPRICE[id.split('@')[0]] || 0), 0));

if (asJson) {
  const weekAvg = weekCost.reduce((a, b) => a + b, 0) / weekCost.length;
  console.log(JSON.stringify({ once: onceSum, onceParts: Object.fromEntries(once), wear: wearSum, home: homeSum, permanent: wearSum + homeSum, weekAvg, dailyWeek: (dailyCoin + iconCoin) * 7, dailyCoin, badges: badges.length, stages: stages.length }));
  process.exit(0);
}

// ---- 新規の人のシミュレーション（毎日 デイリー1問 + 本編 perDay 面、1日目から） ----
// 期待値で回す（乱数なし）。じっせきは条件を満たした日に入る。
function simulate(buyOrder) {
  let coins = 0, cleared = 0, star3 = 0, nohint = 0, fcomp = 0, streak = 0, endless = 0, owned = 0;
  const got = new Set(), log = [], buys = [];
  const chStars = () => { let s = 0; for (let i = 0; i < Math.min(cleared, 10); i++) s += P.star3 * 3 + (1 - P.star3) * 2; return s; }; // ★3でなければ★2と仮定
  const queue = [...buyOrder];
  for (let day = 1; day <= P.days; day++) {
    let today = 0;
    streak++; today += dailyCoin;
    for (let k = 0; k < P.perDay && cleared < stages.length; k++) {
      const st = stages[cleared++];
      today += star3At(cleared) * P.star3; star3 += P.star3;
      const f = fishOf(st); today += f * P.fish; if (f) { today += fcompCoin * P.fcomp; fcomp += P.fcomp; }
      nohint += P.nohint;
    }
    endless += P.endless; today += Math.floor(endless / 5) * endlessCoin - Math.floor((endless - P.endless) / 5) * endlessCoin;
    const cond = { first: cleared >= 1, nohint10: nohint >= 10, star30: star3 >= 30, ch1: cleared >= 10, clear30: cleared >= 30, ch4: cleared >= 40, fish5: fcomp >= 5, day3: streak >= 3, day7: streak >= 7, day30: streak >= 30, endless10: endless >= 10, wear3: owned + (chStars() >= 20 ? 1 : 0) >= 3 };
    for (const b of badges) if (!got.has(b.id) && cond[b.id]) { got.add(b.id); today += b.coin; }
    coins += today;
    while (queue.length && coins >= queue[0].price) { const it = queue.shift(); coins -= it.price; owned++; buys.push({ day, ...it }); }
    log.push({ day, today: Math.round(today), coins: Math.round(coins), cleared });
  }
  return { buys, log };
}
const cheapest = [...shopWears].sort((a, b) => a.price - b.price)[0];
const A = simulate([cheapest, homes[0]]);           // 最初の着せかえを買ってから、おうちのために貯める
const B = simulate([homes[0]]);                       // 何も買わずにおうちを目指す
const dayOf = (r, name) => r.buys.find(b => b.name === name)?.day ?? `${P.days}日では買えない`;

const out = [];
const p = s => out.push(s);
p(`前提: 毎日デイリー1問＋本編${P.perDay}面（1面から順に）、初クリアで★3を取る割合${P.star3 * 100}%、魚${P.fish * 100}%取る、魚コンプ${P.fcomp * 100}%、ヒントなし${P.nohint * 100}%、エンドレス1日${P.endless}面`);
p('');
p('| 項目 | 値 |'); p('|---|---|');
for (const [k, v] of once) p(`| 一度きり: ${k} | ${v} |`);
p(`| 一度きり 計 | **${onceSum}** |`);
p(`| 毎日: きょうの1問 | +${dailyCoin}/日（+ヒント券1枚） |`);
p(`| 毎日: ホーム画面のアイコンからひらく | +${iconCoin}/日（置いた人だけ） |`);
p(`| 毎日: エンドレス | 5面ごと+${endlessCoin} |`);
p(`| 常設の着せかえ ${shopWears.length}種 | ${wearSum}（${shopWears.map(w => w.name + w.price).join('・')}） |`);
p(`| おうち ${homes.length}種 | ${homeSum}（${homes.map(h => h.name + h.price).join('・')}） |`);
p(`| 週替わり（${WEEKLY.length}週で1周） | ${weekCost.join(' / ')}（平均 ${Math.round(weekCost.reduce((a, b) => a + b, 0) / weekCost.length)}/週） |`);
p(`| ヒント券 | ${TICKET_PRICE}/枚、1日${TICKET_DAY}枚まで |`);
p(`| デイリーの魚 | ${genHasFish ? '盤面に出る' : '出ない（gen.js は魚を置かない）'}・${dailyFishPaid ? '魚コインあり' : 'デイリーでは魚コインを数えない'} → 1日平均 0匹 |`);
const extra = app.split('\n').filter(l => /addCoins\(\d+[^)]*\)/.test(l) && !/st\.endless % 5/.test(l)).map(l => l.trim().slice(0, 90));
if (extra.length) p(`| 表に入れていない収入（期間限定など） | ${extra.join(' ／ ').replace(/\|/g, '¦')} |`);
p('');
p(`- 最初の着せかえ（${cheapest.name}${cheapest.price}）が買える日: **${dayOf(A, cheapest.name)}日目**`);
p(`- ${homes[0].name}（${homes[0].price}）: 先に${cheapest.name}を買った場合 **${dayOf(A, homes[0].name)}日目**、何も買わずに貯めた場合 **${dayOf(B, homes[0].name)}日目**`);
p('');
p('| 日 | その日の収入 | 手持ち(着せかえ→おうち) | 本編クリア |'); p('|---|---|---|---|');
for (const r of A.log.filter(r => r.day <= 7 || r.day % 7 === 0)) p(`| ${r.day} | ${r.today} | ${r.coins} | ${r.cleared} |`);
if (argv.includes('--check')) {
  const weekAvg = weekCost.reduce((a, b) => a + b, 0) / weekCost.length;
  const r1 = onceSum / (wearSum + homeSum), r2 = dailyCoin * 7 / weekAvg;
  const pc = r => (r * 100).toFixed(1) + '%';
  const ok1 = r1 >= 0.35 && r1 <= 0.50, ok2 = r2 >= 0.30 && r2 <= 0.50;
  console.log(`${ok1 ? 'OK ' : 'NG '} ① 一度きり ÷ 常設 = ${onceSum} / ${wearSum + homeSum} = ${pc(r1)}（35〜50%）`);
  console.log(`${ok2 ? 'OK ' : 'NG '} ② 毎日 ÷ 週替わり = ${dailyCoin}×7 / ${Math.round(weekAvg)} = ${pc(r2)}（30〜50%）`);
  if (!ok1 || !ok2) { console.log('値付けや報酬を変えたら business/coin-economy.md（正本）の「いまの値」も同じPRで直してください。'); process.exit(1); }
} else console.log(md ? out.join('\n') : out.join('\n').replace(/\*\*/g, ''));
