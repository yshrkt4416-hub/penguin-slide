// CI 9: さかなコインの収支の基準（第3期）。ビジネス係の基準（project files business/coin-economy.md が正本）:
//   一度きりの収入 ÷ 常設品（着せかえ＋おうち）が 35〜50%
//   毎日の収入（きょうの1問×7日）÷ 週替わり（平均/週）が 30〜50%
// 値は tests/data/coins.mjs が js/app.js・js/art.js・stages から読む。面・じっせき・値段・報酬を変えて外れたら赤。
// 外れたら: ビジネス係に知らせて、常設品を足す／報酬を減らす などで基準に戻す（基準そのものを変えるのはビジネス係）。
//   node tests/economy.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RULES = [
  { name: '一度きり ÷ 常設', num: d => d.once, den: d => d.permanent, min: 0.35, max: 0.50 },
  { name: '毎日 ÷ 週替わり', num: d => d.dailyWeek, den: d => d.weekAvg, min: 0.30, max: 0.50 },
];
const d = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./data/coins.mjs', import.meta.url)), '--repo', ROOT, '--json'], { encoding: 'utf8' }));
console.log(`面 ${d.stages}・じっせき ${d.badges}種 / 一度きり ${d.once}（${Object.entries(d.onceParts).map(([k, v]) => `${k} ${v}`).join('、')}）/ 常設 ${d.permanent}（着せかえ ${d.wear}・おうち ${d.home}）/ 毎日 ${d.dailyWeek}/週 / 週替わり 平均 ${Math.round(d.weekAvg)}/週`);
let bad = 0;
for (const r of RULES) {
  const v = r.num(d) / r.den(d), ok = v >= r.min && v <= r.max;
  if (!ok) bad++;
  const room = r.max * r.den(d) - r.num(d);
  console.log(`${ok ? 'OK' : 'NG'}  ${r.name} = ${r.num(d)} / ${Math.round(r.den(d))} = ${(v * 100).toFixed(1)}%（基準 ${r.min * 100}〜${r.max * 100}%${ok ? `、上限まであと ${Math.floor(room)}枚` : ''}）`);
}
process.exit(bad ? 1 : 0);
