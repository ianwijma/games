/** The harbours that are added to a finished city (row 468): there is always room for them, and nothing of the old city changes. */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { colourOf, vehicleOf } from "../drive/vehicles";
import { Ground } from "../play/ground";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { codeOf } from "./code";
import { makeCity } from "./generate";
import { mooringsOf } from "./moorings";
import { hashText } from "./num";
import { PRESETS } from "./presets";
import {
  ferriesOf,
  harboursOf,
  isBuiltOver,
  piersOf,
  quaysOf,
  withoutQuays,
  withQuays,
} from "./quays";
import { SIZES } from "./quays/builder";
import { isCrossed } from "./quays/ferries";
import type { Quay } from "./quays/kinds";
import { defaults } from "./settings";
import { type City, isShorePath, PATH, SPOT, SPOT_STRIDE } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

let raw: City;
let city: City;
let ground: Ground;
beforeAll(() => {
  raw = makeCity(defaults());
  city = withQuays(raw);
  ground = new Ground(new Flow(city, Rides.of(city).street()));
});
const quay = (kind: Quay["kind"]) => quaysOf(city).find((q) => q.kind === kind) as Quay;

describe("a city with its harbours", () => {
  test("has one of every kind, far enough apart", () => {
    const all = quaysOf(city);
    expect(all.map((q) => q.kind).sort()).toEqual(["boats", "race", "yachts"]);
    for (const a of all) {
      for (const b of all) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(250);
      }
    }
  });

  test("cities of every shape have room for them, with a map code that stays the same", () => {
    const names = ["Old town", "Tower jungle", "Three river banks"];
    for (const { name, settings } of PRESETS.filter((p) => names.includes(p.name))) {
      const one = makeCity({ ...defaults(), ...settings });
      const own = withQuays(one);
      expect(quaysOf(own).length, name).toBe(3);
      expect(own.code, name).toBe(one.code);
      expect(codeOf(one), name).toBe(one.code);
    }
  });

  test("what was there keeps its number, and the city from the map maker is not touched", () => {
    for (const [n, before] of raw.islands.entries()) {
      const after = city.islands[n] as City["islands"][0];
      expect(before.later).toBeUndefined();
      expect(after.spotKind.subarray(0, before.spotKind.length)).toEqual(before.spotKind);
      expect(after.spots.subarray(0, before.spots.length)).toEqual(before.spots);
      expect(after.paths.xy.subarray(0, before.paths.xy.length)).toEqual(before.paths.xy);
      expect(after.shorePaths).toBe(before.shorePaths);
      if (!after.later) continue;
      expect(after.later.paths).toBe(before.paths.kind.length);
      expect(after.later.spots).toBe(before.spotKind.length);
      expect(isShorePath(after, after.later.paths)).toBe(true);
      expect(after.paths.start.length).toBe(after.paths.kind.length + 1);
      expect(after.paths.start.at(-1)).toBe(after.paths.tag.length);
    }
  });

  test("the same city always gets the same ones, and never twice", () => {
    expect(withQuays(raw)).toBe(city);
    expect(withQuays(city)).toBe(city);
    const again = withQuays(makeCity(defaults()));
    expect(again).not.toBe(city);
    expect(quaysOf(again)).toEqual(quaysOf(city));
    // And back: a level file holds the city without them (issue 558).
    expect(withoutQuays(city)).toBe(raw);
    expect(withoutQuays(raw)).toBe(raw);
    expect(quaysOf(raw)).toEqual([]);
  });

  test("a copy of the city in another thread gets the same ones without making them, when they are sent along", () => {
    const sent = structuredClone({ city: raw, harbours: harboursOf(city) });
    const own = withQuays(sent.city, sent.harbours ?? undefined);
    expect(own).toEqual(city);
    for (const of of [quaysOf, piersOf, ferriesOf]) expect(of(own)).toEqual(of(city));
    // They are the ones that were sent, and it is as good as a city that made its own.
    expect(harboursOf(own)).toBe(sent.harbours);
    expect(withQuays(sent.city)).toBe(own);
    expect(withoutQuays(own)).toBe(sent.city);
    expect(harboursOf(raw)).toBe(null);
  });

  test("harbours of another city are not used", () => {
    const other = { ...structuredClone(raw), code: "OTHER1" };
    const sent = harboursOf(city) ?? undefined;
    const own = harboursOf(withQuays(other, sent));
    expect(own).not.toBe(sent);
    expect(own?.code).toBe("OTHER1");
  });

  // The code of a city knows nothing of them, so they have pins of their own. Cities that people have already get another harbour too
  // when one of these changes. So look first whether you meant to, and only then write the new number here.
  test("all that is in them is as it was: harbours, small piers and ferries", () => {
    const codeFor = (all: unknown) => hashText(JSON.stringify(all));
    expect({
      quays: codeFor(quaysOf(city)),
      piers: codeFor(piersOf(city)),
      ferries: codeFor(ferriesOf(city)),
      // And the whole city with what they put on its islands. Its code leaves the airfields out.
      whole: codeOf(city),
      airfields: codeFor(city.islands.map((i) => i.airfields)),
    }).toEqual({
      ...{ quays: 903772189, piers: 3723751063, ferries: 503346542 },
      ...{ whole: "3EC32U", airfields: 1837438679 },
    });
  });

  test("two ferries keep 110 metres between their ways at sea", () => {
    const way = (y: number): [number, number][] => [
      [0, y],
      [300, y],
    ];
    expect(isCrossed(way(0), way(109))).toBe(true);
    expect(isCrossed(way(0), way(111))).toBe(false);
  });

  test("the sizes a harbour is planned with are those of the boats", () => {
    for (const [name, [long, wide]] of Object.entries(SIZES)) {
      const v = vehicleOf(name);
      expect([v.long, v.wide], name).toEqual([long, wide]);
    }
  });

  test("boats of all sizes lie side by side, and hardly any two of them look the same (feedback 298 and 300)", () => {
    const lie = mooringsOf(city);
    let [pairs, twins, sizes] = [0, 0, 0];
    lie.forEach((a, n) => {
      const b = lie[n + 1];
      if (!b || Math.hypot(a.x - b.x, a.y - b.y) > 7 || a.dx * b.dx + a.dy * b.dy < 0.9) return;
      pairs++;
      if (a.name !== b.name) sizes++;
      const paint = ({ name, dice }: typeof a) => colourOf(vehicleOf(name), (dice * 613 * 7) % 1);
      if (a.name === b.name && paint(a) === paint(b)) twins++;
    });
    expect(pairs).toBeGreaterThan(80);
    expect(twins).toBe(0);
    expect(sizes / pairs).toBeGreaterThan(0.8);
  });

  test("the biggest yacht lies in two of them (feedback 301)", () => {
    const has = (q: Quay) => q.berths.some((b) => b.name === "tax-haven");
    expect(has(quay("boats"))).toBe(true);
    expect(has(quay("yachts"))).toBe(true);
    expect(has(quay("race"))).toBe(false);
  });

  test("small piers lie all along the coast, each with three or four boats of another size (feedback 309)", () => {
    const piers = piersOf(city);
    expect(piers.length).toBeGreaterThan(12);
    for (const p of piers) {
      expect(p.berths.length).toBeGreaterThanOrEqual(3);
      expect(p.berths.length).toBeLessThanOrEqual(4);
      expect(new Set(p.berths.map((b) => b.name)).size).toBeGreaterThanOrEqual(3);
      for (const o of [...piers, ...quaysOf(city)]) {
        if (o !== p) expect(Math.hypot(o.x - p.x, o.y - p.y)).toBeGreaterThan(200);
      }
    }
    const raw2 = withQuays(makeCity(defaults()));
    expect(piersOf(raw2)).toEqual(piers);
  });

  test("every boat lies in the water, beside something you can stand on, and none of them in another one", () => {
    const small = piersOf(city).map((p) => ({ kind: `pier ${p.key}`, berths: p.berths }));
    for (const q of [...quaysOf(city), ...small]) {
      const shapes = q.berths.map((b) => ({ ...b, v: vehicleOf(b.name) }));
      for (const [n, { name, x, y, dx, dy, v }] of shapes.entries()) {
        const at = (a: number, b: number) => [x + dx * a - dy * b, y + dy * a + dx * b] as const;
        const ends = [-0.46, -0.2, 0, 0.2, 0.46].flatMap((a) =>
          [-0.44, 0.44].map((b) => at(a * v.long, b * v.wide)),
        );
        const floats = ends.every(([px, py]) => ground.wet(px, py));
        expect(floats, `${q.kind} ${n} ${name}`).toBe(true);
        // Within a step of its side or of its stern, or of the boat beside it that is.
        const edge = [-0.5, -0.3, 0, 0.3, 0.5].flatMap((a) => [
          at(a * v.long, v.wide / 2 + 1.6),
          at(a * v.long, -v.wide / 2 - 1.6),
        ]);
        const steps = [...edge, at(-v.long / 2 - 1.6, 0), at(v.long / 2 + 1.6, 0)];
        const second = name === "reel-deal" && n > 0;
        if (!second) {
          const dry = steps.some(([px, py]) => !ground.wet(px, py));
          expect(dry, `${q.kind} ${n} ${name}`).toBe(true);
        }
        for (const o of shapes.slice(n + 1)) {
          const [ex, ey] = [o.x - x, o.y - y];
          const [along, across] = [Math.abs(ex * dx + ey * dy), Math.abs(ey * dx - ex * dy)];
          const turned = Math.abs(dx * o.dx + dy * o.dy) < 0.5;
          const [ol, ow] = turned ? [o.v.wide, o.v.long] : [o.v.long, o.v.wide];
          const apart = along >= (v.long + ol) / 2 - 0.05 || across >= (v.wide + ow) / 2 - 0.05;
          expect(apart, `${q.kind}: ${name} ${n} and ${o.name}`).toBe(true);
        }
      }
    }
  });

  test("you can drive in from the road, over ground that nothing of the old shore stands on", () => {
    for (const q of quaysOf(city)) {
      const [x, y] = q.gate;
      for (let d = -8; d < 20; d += 1) {
        expect(ground.at(x + q.dx * d, y + q.dy * d).water, `${q.kind} at ${d}`).toBe(false);
      }
      const { spots, spotKind, later } = city.islands[q.island] as City["islands"][0];
      let hidden = 0;
      for (let s = 0; s < spotKind.length; s++) {
        const [ex, ey] = [
          (spots[s * SPOT_STRIDE] as number) - x,
          (spots[s * SPOT_STRIDE + 1] as number) - y,
        ];
        const [out, side] = [ex * q.dx + ey * q.dy, Math.abs(ey * q.dx - ex * q.dy)];
        if (out < 0 || out > 12 || side > 3.4 || s >= (later?.spots ?? 0)) continue;
        expect(isBuiltOver(city, q.island, s), `${q.kind}: ${spotKind[s]}`).toBe(true);
        hidden++;
      }
      expect(hidden).toBeGreaterThanOrEqual(0);
      // What is new stays, wherever it stands.
      expect(isBuiltOver(city, q.island, later?.spots ?? 0)).toBe(false);
    }
  });

  test("the way in is wide enough for the biggest boat that lies there", () => {
    const q = quay("boats");
    const { spots, spotKind, later } = city.islands[q.island] as City["islands"][0];
    const ends: (readonly [number, number])[] = [];
    for (let s = later?.spots ?? 0; s < spotKind.length; s++) {
      const [x, y] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
      if (spotKind[s] === SPOT.beacon && Math.hypot(x - q.x, y - q.y) < 100) ends.push([x, y]);
    }
    expect(ends.length).toBe(2);
    const [[ax, ay], [bx, by]] = ends as [[number, number], [number, number]];
    expect(Math.hypot(bx - ax, by - ay)).toBeGreaterThan(28);
    for (let t = 0.15; t < 0.86; t += 0.05) {
      expect(ground.wet(ax + (bx - ax) * t, ay + (by - ay) * t)).toBe(true);
    }
  });

  test("the lap lies in open water all round, about 1.2 kilometres long", () => {
    const { lap } = quay("race");
    let long = 0;
    lap.forEach(([ax, ay], n) => {
      const [bx, by] = lap[(n + 1) % lap.length] as [number, number];
      long += Math.hypot(bx - ax, by - ay);
      for (let t = 0; t <= 1; t += 0.05) {
        expect(ground.wet(ax + (bx - ax) * t, ay + (by - ay) * t), `buoy ${n}, ${t}`).toBe(true);
      }
    });
    expect(long).toBeGreaterThan(1000);
    expect(long).toBeLessThan(1600);
  });

  test("its pontoons stand as firm on the quay as on land, so one hole never takes all of them", () => {
    const { planks } = ground;
    const { islands } = city;
    const own = [...planks.all].filter((p) => {
      const [, island, path] = p.key.split(":").map(Number) as [number, number, number];
      return path >= (islands[island]?.later?.paths ?? Infinity);
    });
    expect(own.length).toBeGreaterThan(200);
    expect(own.some((p) => planks.isAshore(p))).toBe(true);
    // From everywhere you can walk back to where it hangs on the quay.
    for (const p of own) {
      const seen = new Set([p]);
      for (const o of seen) for (const next of o.joins) seen.add(next);
      const firm = [...seen].some((o) => planks.isAshore(o));
      expect(firm, p.key).toBe(true);
    }
  });

  test("the names of the boats are all different, so what somebody took is never another one", () => {
    const all = mooringsOf(city);
    expect(new Set(all.map((m) => m.key)).size).toBe(all.length);
    const names = new Set(all.map((m) => m.name));
    for (const name of ["reel-deal", "ferrywell", "pushover", "patrol-boat", "knot-guilty"]) {
      expect(names.has(name), name).toBe(true);
    }
    for (const name of ["tunnel-vision", "sea-ya", "shallow-grave", "jet-lag"]) {
      expect(names.has(name), name).toBe(true);
    }
    expect(PATH.quay).toBe(19);
  });
});
