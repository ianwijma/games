/**
 * TRY-OUT for task 12, never merged. Where to look: the gates, the themes that want water, and how far the main roads of a bare coast end
 * from those gates. `node try-field/run.mjs look`
 */
import { makeCity } from "../src/map/generate";
import { withQuays } from "../src/map/quays";
import { THEMES } from "../src/map/themes";
import { ROAD, SPOT, SPOT_STRIDE } from "../src/map/types";
import { SEEDS, SIZES, townOf } from "./towns";

const WATERY = THEMES.flatMap((t, i) =>
  ["lighthouse", "marina", "pier", "boat", "aquarium", "ferris"].some((w) => String(t.landmark).includes(w)) ? [i] : [],
);
console.log("themes with a landmark at the water:", WATERY.map((i) => `${THEMES[i]?.name} (${THEMES[i]?.landmark})`).join(", "));
const named = Object.entries(SPOT);
const nameOf = (kind: number) => named.find(([, k]) => k === kind)?.[0] ?? "?";
const all: number[] = [];
for (const size of SIZES) {
  for (const seed of SEEDS) {
    const [town] = makeCity(townOf(size, seed, "ring")).islands;
    const [bare] = makeCity(townOf(size, seed, "bare")).islands;
    if (!town?.field || !bare) throw new Error("no town");
    const gates = town.field.gates;
    // Where a main road of the bare coast meets its coast road.
    const { nodes, edges } = bare.roads;
    const roads = new Map<number, Set<number>>();
    for (let e = 0; e < edges.length; e += 3) {
      for (const k of [0, 1]) {
        const n = edges[e + k] as number;
        roads.set(n, (roads.get(n) ?? new Set()).add(edges[e + 2] as number));
      }
    }
    const ends = [...roads].flatMap(([n, kinds]) => {
      const isMain = kinds.has(ROAD.highway) || kinds.has(ROAD.boulevard);
      const [x, y] = [nodes[n * 2] as number, nodes[n * 2 + 1] as number];
      let edge = Infinity;
      for (let i = 0; i < bare.city.length; i += 2) {
        edge = Math.min(edge, Math.hypot((bare.city[i] as number) - x, (bare.city[i + 1] as number) - y));
      }
      return isMain && edge < 30 ? [[x, y] as const] : [];
    });
    const off = gates.map((g) => Math.round(Math.min(...ends.map(([x, y]) => Math.hypot(x - g.x, y - g.y)))));
    all.push(...off);
    const themes = town.districts.filter((d) => WATERY.includes(d.theme)).map((d) => `${d.name}: ${THEMES[d.theme]?.landmark} @${Math.round(d.x)},${Math.round(d.y)}`);
    const quayed = withQuays({ ...makeCity(townOf(size, seed, "ring")) }).islands[0];
    const boats: string[] = [];
    quayed?.spotKind.forEach((kind, i) => {
      if (/^(boat|lighthouse)$/.test(nameOf(kind)) && boats.length < 2)
        boats.push(`${nameOf(kind)} @${Math.round(quayed.spots[i * SPOT_STRIDE] as number)},${Math.round(quayed.spots[i * SPOT_STRIDE + 1] as number)}`);
    });
    console.log(size, seed, "gates", gates.map((g) => `${Math.round(g.x)},${Math.round(g.y)}`).join(" "), "| bare ends off by", off.join(" "), "|", themes.join("; "), "|", boats.join("; "));
  }
}
all.sort((a, b) => a - b);
console.log("bare coast: a main road ends so many metres from a gate. middle", all[all.length >> 1], "worst", all.at(-1), "of", all.length);
process.exit(0);
