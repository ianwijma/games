import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { mooringsOf } from "../map/moorings";
import { Rng } from "../map/num";
import { holds, type Poly, polyAt } from "../map/poly";
import { PRESETS } from "../map/presets";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import { PATH } from "../map/types";
import { Decks } from "./decks";
import { BOATS, closerTo, distanceTo, Rounds as Real, type Rounder, shoreOf } from "./rounds";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity(defaults());
const finder = new Finder(city);
class Rounds extends Real {
  constructor(of: typeof city) {
    super(of, finder, new Decks(of));
  }
}
/** As on another device: all rounds of one city share what was worked out, and a copy of the city begins from nothing. */
const elsewhere = () => new Rounds({ ...city });
const FAR = 1e5;
const all = (rounds: Rounds, now: number) => rounds.at(now, -FAR, -FAR, FAR, FAR);
const shores = city.islands.map(({ shore }): Poly => {
  const p: Poly = { x: [], y: [], tag: [] };
  for (let i = 0; i < shore.length; i += 2) {
    p.x.push(shore[i] as number);
    p.y.push(shore[i + 1] as number);
  }
  return p;
});

test("how far a shore is and which one is the closest: the same as from all spots of all shores", () => {
  const twelve = makeCity({
    ...defaults(),
    ...PRESETS.find((p) => p.name === "Twelve islands")?.settings,
  });
  for (const of of [city, twelve]) {
    const coasts = of.islands.map((i) => shoreOf(i.shore));
    const rng = new Rng(7, 1);
    const said = { yes: 0, no: 0 };
    for (const own of coasts) {
      const others = coasts.filter((o) => o !== own);
      const [quick, away] = [closerTo(own, others), distanceTo(own.points)];
      const [x0, y0, x1, y1] = own.box;
      for (let k = 0; k < 400; k++) {
        const [x, y] = [rng.range(x0 - 250, x1 + 250), rng.range(y0 - 250, y1 + 250)];
        const far = (s: typeof own) =>
          Math.sqrt(Math.min(...s.points.map(([px, py]) => (px - x) ** 2 + (py - y) ** 2)));
        expect(away(x, y), `${x}, ${y}`).toBe(far(own));
        // So many metres closer than to any other one: `OWN` there.
        const plain = others.every((o) => far(o) > far(own) + 18);
        expect(quick(x, y), `${x}, ${y}`).toBe(plain);
        said[plain ? "yes" : "no"]++;
      }
    }
    expect(said.yes).toBeGreaterThan(300);
    expect(said.no).toBeGreaterThan(300);
  }
});

describe("tractors and boats", () => {
  test("there are some of both, always on the same spot at the same moment", () => {
    const rounds = new Rounds(city);
    const seen = all(rounds, 500);
    expect(seen.filter((r) => r.tractor).length).toBeGreaterThan(5);
    expect(seen.filter((r) => r.boat).length).toBeGreaterThan(30);
    expect(all(elsewhere(), 500)).toEqual(seen);
  });

  test("they go on without a jump", () => {
    const rounds = new Rounds(city);
    let before = new Map(all(rounds, 0).map((r) => [r.id, r]));
    for (let t = 0.5; t < 240; t += 0.5) {
      const now = new Map(all(rounds, t).map((r) => [r.id, r]));
      for (const [id, r] of now) {
        const old = before.get(id);
        if (!old) throw new Error(`${id} came out of nowhere`);
        expect(Math.hypot(r.x - old.x, r.y - old.y), `${id} after ${t} s`).toBeLessThan(
          r.v * 0.5 + 0.5,
        );
      }
      before = now;
    }
  });

  test("tractors stay in their field, and sea boats off the land", () => {
    const rounds = new Rounds(city);
    let [ashore, count] = [0, 0];
    for (let t = 0; t < 4000; t += 97) {
      for (const r of all(rounds, t)) {
        const land = shores.some((s) => holds(s, r.x, r.y));
        if (r.tractor) expect(land, r.id).toBe(true);
        else if (r.boat !== "barge") {
          count++;
          if (land) ashore++;
        }
      }
    }
    // Only those on a river have land round them.
    expect(ashore / count).toBeLessThan(0.3);
  });

  /** A boat with the corners of its hull, and two more on each side of it. */
  const hullOf = (r: Rounder) => {
    const { long, wide } = BOATS[r.boat ?? "tug"];
    const spots = [-0.5, -0.17, 0.17, 0.5].flatMap((i) =>
      [-0.5, 0.5].map((j): [number, number] => [
        r.x + r.dx * i * long - r.dy * j * wide,
        r.y + r.dy * i * long + r.dx * j * wide,
      ]),
    );
    const covers = ([x, y]: [number, number]) => {
      const [ex, ey] = [x - r.x, y - r.y];
      const [a, b] = [Math.abs(ex * r.dx + ey * r.dy), Math.abs(ey * r.dx - ex * r.dy)];
      return a < long / 2 && b < wide / 2;
    };
    return { r, long, spots, covers };
  };

  // The harbours of the default city, islands so close that nobody can sail round them, and a city with rivers and marshes.
  test.each(["Dusk City", "City and county", "Keys and marsh"])(
    "in %s nobody sails through a pier, a wall, a quay, a moored boat or each other (feedback 327 and 328)",
    (name) => {
      const { settings } = PRESETS.find((p) => p.name === name) ?? { settings: {} };
      const own = withQuays(makeCity({ ...defaults(), ...settings }));
      const rounds = new Real(own, new Finder(own), new Decks(own));
      // What stands in the water, by squares of 60 metres.
      const cells = new Map<string, Poly[]>();
      const cell = (v: number) => Math.floor(v / 60);
      const rivers: Poly[] = [];
      for (const { paths } of own.islands) {
        paths.kind.forEach((kind, i) => {
          if (kind === PATH.river) rivers.push(polyAt(paths, i));
          if (![PATH.planks, PATH.rock, PATH.quay, PATH.taxi].some((k) => k === kind)) return;
          const poly = polyAt(paths, i);
          for (let a = cell(Math.min(...poly.x)); a <= cell(Math.max(...poly.x)); a++) {
            for (let b = cell(Math.min(...poly.y)); b <= cell(Math.max(...poly.y)); b++) {
              cells.set(`${a},${b}`, [...(cells.get(`${a},${b}`) ?? []), poly]);
            }
          }
        });
      }
      // A river lies on top of the quay it was dug through.
      const isRiver = (x: number, y: number) => rivers.some((p) => holds(p, x, y));
      const moored = mooringsOf(own);
      let boats = 0;
      const hits = new Set<string>();
      for (let t = 0; t < 5000; t += 71) {
        const hulls = rounds.at(t, -FAR, -FAR, FAR, FAR).flatMap((r) => (r.boat ? hullOf(r) : []));
        boats = hulls.length;
        for (const h of hulls) {
          const { id } = h.r;
          for (const [x, y] of h.spots) {
            const on = cells.get(`${cell(x)},${cell(y)}`)?.some((p) => holds(p, x, y));
            if (on && !isRiver(x, y)) hits.add(`${id} on something at ${x | 0},${y | 0}`);
          }
          const near = moored.filter((m) => Math.hypot(m.x - h.r.x, m.y - h.r.y) < h.long / 2 + 2);
          if (near.some((m) => h.covers([m.x, m.y]))) hits.add(`${id} on a moored boat`);
          for (const o of hulls) {
            if (o === h || Math.hypot(o.r.x - h.r.x, o.r.y - h.r.y) > (h.long + o.long) / 2) {
              continue;
            }
            if (o.spots.some(h.covers)) hits.add(`${id} through ${o.r.id}`);
          }
        }
      }
      expect([...hits]).toEqual([]);
      // And the sea is not empty because of that.
      expect(boats).toBeGreaterThan(100);
    },
  );

  test("a boat gets the same way and the same moment on every device, whatever is worked out first", () => {
    const [one, two] = [elsewhere(), elsewhere()];
    for (const _ of one.work());
    // The other one begins where somebody looks: at the last island.
    const { shore } = city.islands[city.islands.length - 1] as (typeof city.islands)[0];
    const [x, y] = [shore[0] as number, shore[1] as number];
    two.at(0, x - 50, y - 50, x + 50, y + 50);
    const by = (rounds: Rounds) => all(rounds, 777).sort((a, b) => a.id.localeCompare(b.id));
    expect(by(two)).toEqual(by(one));
  });

  test("a tractor that was taken is gone, and what it pulled is still there", () => {
    const rounds = new Rounds(city);
    const r = all(rounds, 10).find((o) => o.tractor);
    if (!r) throw new Error("no tractor");
    rounds.take(r);
    expect(all(rounds, 20).some((o) => o.id === r.id)).toBe(false);
    expect(rounds.left).toEqual([r]);
  });

  test("what was taken in one town is still there in another town of the same city", () => {
    const [one, two] = [new Rounds(city), new Rounds(city)];
    const r = all(one, 10).find((o) => o.tractor);
    if (!r) throw new Error("no tractor");
    one.take(r);
    expect(all(two, 10).some((o) => o.id === r.id)).toBe(true);
    expect(two.left).toEqual([]);
    // Nor does a town that begins later know of it.
    expect(all(new Rounds(city), 10).some((o) => o.id === r.id)).toBe(true);
  });

  test("a town can go on while another one of the same city is halfway working it out", () => {
    const copy = { ...city };
    const [one, two] = [new Rounds(copy), new Rounds(copy)];
    const work = one.work();
    for (let k = 0; k < 40; k++) work.next();
    const seen = all(two, 500);
    for (const _ of work);
    const by = (list: Rounder[]) => list.sort((a, b) => a.id.localeCompare(b.id));
    expect(by(all(one, 500))).toEqual(by(seen));
    expect(by(all(elsewhere(), 500))).toEqual(by(seen));
  });
});
