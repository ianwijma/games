/**
 * TRY-OUT for task 12, never merged. How long a town takes in a helper that stays: the map maker, what comes after it, and the longest step in
 * between. The ways in turns, so the machine treats them the same. `node try-field/run.mjs time [times]`
 */
import { generate, makeCity } from "../src/map/generate";
import { withQuays } from "../src/map/quays";
import { Roads } from "../src/traffic/roads";
import { SEEDS, SIZES, townOf } from "./towns";

const [, , times = "5"] = process.argv;
const ways = ["coast", "ring", "open"];
for (const way of [...ways, ...ways]) makeCity(townOf(5.5, "warm", way));
for (const size of SIZES) {
  const all = new Map(ways.map((w) => [w, { make: [] as number[], step: [] as number[], after: [] as number[] }]));
  for (const seed of SEEDS) {
    const best = new Map(ways.map((w) => [w, { make: Infinity, step: Infinity, after: Infinity }]));
    for (let k = 0; k < Number(times); k++) {
      for (const way of ways) {
        const own = best.get(way) as { make: number; step: number; after: number };
        const settings = townOf(size, seed, way);
        const start = performance.now();
        let [last, long] = [start, 0];
        for (const _ of generate(settings)) {
          const now = performance.now();
          [last, long] = [now, Math.max(long, now - last)];
        }
        own.make = Math.min(own.make, performance.now() - start);
        own.step = Math.min(own.step, long);
        const city = makeCity(settings);
        const then = performance.now();
        new Roads(withQuays(city));
        own.after = Math.min(own.after, performance.now() - then);
      }
    }
    for (const way of ways) {
      const [sum, own] = [all.get(way), best.get(way)];
      if (!sum || !own) continue;
      sum.make.push(own.make);
      sum.step.push(own.step);
      sum.after.push(own.after);
    }
  }
  const mean = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
  for (const [way, { make, step, after }] of all) {
    const worst = Math.round(Math.max(...make));
    console.log(`${size} km  ${way.padEnd(5)}  make ${mean(make)} ms, slowest ${worst}  |  longest step ${mean(step)}  |  harbours and roads after it ${mean(after)}`);
  }
}
process.exit(0);
