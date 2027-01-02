/**
 * TRY-OUT for task 12, never merged. How awkward may the gates be? Random ones, from neat to hopeless, and for each kind how many towns are still
 * good. `node try-field/run.mjs gates [towns for each kind]`
 */
import { inspect } from "../cli/inspect";
import { makeCity } from "../src/map/generate";
import { hash, hashText, Rng } from "../src/map/num";
import { ROAD } from "../src/map/types";
import { scoreMap } from "../src/score/score";
import { townOf } from "./towns";

const SIZE = 5.5;
const [, , many = "20"] = process.argv;
/** How far from the middle, as a part of the size, and how many degrees to the next gate at least. */
const KINDS: [name: string, near: number, far: number, apart: number][] = [
  ["neat: 0.41 to 0.50 of the size, 60 degrees apart", 0.41, 0.5, 60],
  ["wider: 0.35 to 0.55, 45 degrees apart", 0.35, 0.55, 45],
  ["close together: 0.41 to 0.50, 20 to 30 degrees apart", 0.41, 0.5, 20],
  ["very close: 0.41 to 0.50, 8 to 15 degrees apart", 0.41, 0.5, 8],
  ["uneven: 0.25 to 0.65, 45 degrees apart", 0.25, 0.65, 45],
  ["wild: 0.15 to 0.80, 30 degrees apart", 0.15, 0.8, 30],
];

for (const [name, near, far, apart] of KINDS) {
  const bad = { off: 0, road: 0, lost: 0, mistakes: 0, threw: 0, airport: 0 };
  let [worst, score, lostGates, all, good] = [0, 0, 0, 0, 0];
  const says = new Map<string, number>();
  for (let k = 0; k < Number(many); k++) {
    const rng = new Rng(hash(hashText(name), k, 1, 1), 0);
    let angle = rng.range(0, 360);
    const gates: string[] = [];
    const count = 3 + rng.int(3);
    for (let g = 0; g < count; g++) {
      const d = SIZE * 1000 * rng.range(near, far);
      const a = (angle / 180) * Math.PI;
      gates.push([Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d), g === 0 ? ROAD.highway : ROAD.boulevard].join());
      angle += apart * rng.range(1, 1.5);
    }
    const settings = { ...townOf(SIZE, `gates-${k}`, "ring"), "town-gates": gates.join(";") };
    try {
      const city = makeCity(settings);
      const [town] = city.islands;
      const { nodes, edges } = town?.roads ?? { nodes: [], edges: [] };
      // At a gate a main road has to come out, and not only the road all round.
      const main = new Set<number>();
      for (let e = 0; e < edges.length; e += 3) {
        if ((edges[e + 2] as number) < ROAD.avenue) main.add(edges[e] as number).add(edges[e + 1] as number);
      }
      let [off, missing] = [0, 0];
      for (const g of town?.field?.gates ?? []) {
        all++;
        off = Math.max(off, g.off);
        const close = [...main].some((n) => Math.hypot((nodes[n * 2] as number) - g.x, (nodes[n * 2 + 1] as number) - g.y) < 100);
        if (!close) missing++;
      }
      worst = Math.max(worst, off);
      lostGates += missing;
      if (off <= 2 && missing === 0) good++;
      if (off > 2) bad.off++;
      if (missing > 0) bad.road++;
      const s = scoreMap(city, settings);
      score += s.total / Number(many);
      const lost = s.checks.filter((c) => c.must && c.score < 1);
      for (const c of lost) says.set(c.name, (says.get(c.name) ?? 0) + 1);
      if (lost.some((c) => !/zone/i.test(c.name))) bad.lost++;
      if (lost.some((c) => /airport/.test(c.found))) bad.airport++;
      const wrong = inspect(city).filter((f) => !/empty/.test(f.what));
      for (const f of wrong) says.set(f.what, (says.get(f.what) ?? 0) + 1);
      if (wrong.length > 0) bad.mistakes++;
    } catch (error) {
      bad.threw++;
      says.set(String(error).slice(0, 80), 1);
    }
  }
  console.log(`${name}\n   ${JSON.stringify({ towns: Number(many), good, ...bad, gates: all, gatesWithoutMainRoad: lostGates, worstOff: +worst.toFixed(1), score: Math.round(score) })}\n   ${[...says].map(([w, n]) => `${n}x ${w}`).join("; ")}`);
}
process.exit(0);
