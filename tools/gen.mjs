// ステージの自動生成（本体は js/gen.js）。
//   node tools/gen.mjs <seed> <R> <C> <ペンギン数> <最短の下限> <最短の上限> [sea] [岩の割合=0.18]
// 条件に合う盤面を1つ見つけたら JSON で出力する。stages.json へ入れたあと `npm run stages` で再確認する。
import { generate } from '../js/gen.js';
export * from '../js/gen.js';

if (import.meta.url === `file://${process.argv[1]}`) {
  const [seed, R, C, pens, min, max, sea, rock] = process.argv.slice(2);
  const st = generate(+seed, { R: +R, C: +C, pens: +pens, min: +min, max: +max, sea: sea === 'sea', rock: rock ? +rock : 0.18 });
  console.log(JSON.stringify(st));
}
