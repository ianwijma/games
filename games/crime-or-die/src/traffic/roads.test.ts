import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { holds, type Poly, polyAt } from "../map/poly";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Lane, Turn } from "./lanes";
import type { Dot, Line } from "./line";
import { Roads } from "./roads";

vi.setConfig({ testTimeout: 60_000 });

const CELL = 60;
/** Tells whether a spot lies on a block, so not on a road. `deep`: at least so many metres. */
function landOf(city: City): (x: number, y: number) => boolean {
  const cells = new Map<string, Poly[]>();
  for (const { blocks } of city.islands) {
    for (let b = 0; b < blocks.kind.length; b++) {
      const p = polyAt(blocks, b);
      const [x0, x1] = [Math.min(...p.x), Math.max(...p.x)];
      const [y0, y1] = [Math.min(...p.y), Math.max(...p.y)];
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
        for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
          const list = cells.get(`${i},${j}`);
          if (list) list.push(p);
          else cells.set(`${i},${j}`, [p]);
        }
      }
    }
  }
  return (x, y) =>
    (cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []).some((p) =>
      holds(p, x, y),
    );
}

const spot: Dot = { x: 0, y: 0 };
/** How many metres of a line lie on a block. */
function onLand(line: Line, land: (x: number, y: number) => boolean): number {
  let much = 0;
  for (let s = 0; s < line.long; s += 2) {
    line.locate(s, spot);
    if (land(spot.x, spot.y)) much += 2;
  }
  return much;
}

test.each(["The default map", ...PRESETS.slice(1, 6).map((p) => p.name)])(
  "every lane and every turn lies on the road: %s",
  (name) => {
    const preset = PRESETS.find((p) => p.name === name);
    const city = makeCity({ ...defaults(), ...preset?.settings });
    const land = landOf(city);
    const roads = new Roads(city);
    const lanes: Lane[] = roads.stretches.flatMap((s) => [
      ...roads.lanesOf(s, 1),
      ...roads.lanesOf(s, -1),
    ]);
    expect(lanes.length).toBeGreaterThan(300);
    const turns: Turn[] = [];
    let [bad, all] = [0, 0];
    const worst: string[] = [];
    for (const lane of lanes) {
      const own = onLand(lane.line, land);
      all += lane.line.long;
      bad += own;
      if (own > 8) {
        const [x, y] = [lane.line.x[0]?.toFixed(), lane.line.y[0]?.toFixed()];
        worst.push(`lane ${own} m at ${x}, ${y}, class ${lane.stretch.road}`);
      }
      const ways = roads.turns(lane);
      expect(ways.length, `a way on at ${lane.line.x[0]}, ${lane.line.y[0]}`).toBeGreaterThan(0);
      turns.push(...ways);
    }
    let [off, long] = [0, 0];
    for (const t of turns) {
      const own = onLand(t.line, land);
      off += own;
      long += t.line.long;
      if (own > 6)
        worst.push(`turn ${own} m at ${t.line.x[0]?.toFixed()}, ${t.line.y[0]?.toFixed()}`);
    }
    expect(bad / all, `lanes on land: ${worst.slice(0, 9).join("; ")}`).toBeLessThan(0.004);
    expect(off / long, `turns on land: ${worst.slice(0, 9).join("; ")}`).toBeLessThan(0.01);
  },
);
