import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { DRIVE } from "../map/transit/drive";
import type { City } from "../map/types";
import { Rides } from "./rides";
import { baysOf, busSide } from "./routes";

vi.setConfig({ testTimeout: 60_000 });

/** Half the width of a bus. */
const HALF = 1.275;

test("nothing ever jumps: it speeds up, brakes, and drives round at the end of the line", () => {
  const map = makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro" });
  const kinds = new Set<string>();
  for (const { transit } of map.islands) {
    for (const line of transit.lines) {
      for (const end of line.ends) kinds.add(`${line.system} ${end.kind}`);
      const rides = new Rides();
      rides.add({ ...transit, lines: [line] }, map.terrain);
      const id = { service: 0, number: 0 };
      const { speed, gain } = DRIVE[line.system];
      const step = 0.2;
      let last = rides.where(id, 0);
      /** How fast it was. Not known when it just came into sight. */
      let before: number | null = null;
      let [stood, most] = [0, 0];
      /** The hardest pull there was, and where. */
      let hard = { pull: 0, where: "" };
      for (let t = step; t < 2400; t += step) {
        const now = rides.where(id, t);
        // In the middle of the sea one goes out of sight, and the next one comes the other way.
        const [sx, sy] = line.path.slice(-2) as unknown as [number, number];
        const atSea = line.to && now && Math.hypot(now.x - sx, now.y - sy) < 30;
        if (!now || !last || atSea) {
          [last, before] = [now, null];
          continue;
        }
        const pace = Math.hypot(now.x - last.x, now.y - last.y) / step;
        // A bus takes real street corners, which looks like braking when you measure in a straight line.
        const pull = line.system === "bus" ? 0 : Math.abs(pace - (before ?? pace)) / step;
        if (pull > hard.pull) hard = { pull, where: `${now.x.toFixed()}, ${now.y.toFixed()}` };
        if (pace < 0.01) stood++;
        most = Math.max(most, pace);
        [last, before] = [now, pace];
      }
      // A bend can be a bit longer on the outside.
      expect(most, `${line.system} ${line.name}: metres per second`).toBeLessThan(speed + 0.5);
      expect(hard.pull, `${line.system} ${line.name} at ${hard.where}: pull`).toBeLessThan(
        // Halfway the sea two lines meet that can lie a hand's width apart.
        line.to === undefined ? gain * 1.6 + 1.2 : 20,
      );
      expect(stood, `${line.system} ${line.name} stops`).toBeGreaterThan(20);
      expect(most, `${line.system} ${line.name} gets going`).toBeGreaterThan(speed * 0.6);
    }
  }
  expect([...kinds].sort()).toEqual([
    "bus road",
    "express loop",
    "express switch",
    "metro loop",
    "metro sea",
    "train sea",
    "train switch",
    "tram switch",
  ]);
});

test("a train through the sea drives on to the next island, and comes back", () => {
  const map = makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro" });
  const rides = Rides.of(map);
  const lines = map.islands.flatMap((i) => i.transit.lines.map((line) => ({ line, name: i.name })));
  let seen = 0;
  lines.forEach(({ line, name }, service) => {
    if (line.ends[1].kind !== "sea") return;
    seen++;
    const there = lines.findIndex(
      (o) => o.name === line.to && o.line.to === name && o.line.system === line.system,
    );
    const [run, back] = [service, there].map((n) => {
      const { island, index } = placeOf(map, n);
      return rides.run(island, index, 1);
    });
    expect(run?.round).toBe(back?.round);
    const round = run?.round as number;
    const count = Math.round(round / (run?.every as number));
    const step = 0.5;
    let last = rides.where({ service, number: 0 }, 0);
    for (let t = step; t < round; t += step) {
      const now = rides.where({ service, number: 0 }, t);
      if (!now || !last) throw new Error(`${line.name} to ${line.to} is gone after ${t} seconds`);
      const jump = Math.hypot(now.x - last.x, now.y - last.y);
      const most = DRIVE[line.system].speed * step + 2;
      expect(jump, `${name} to ${line.to} after ${t} s`).toBeLessThan(most);
      last = now;
    }
    // From both sides it is the same train.
    for (let number = 0; number < count; number++) {
      const [a, b] = [service, there].map((n) => rides.where({ service: n, number }, 777));
      expect(a).toEqual(b);
    }
  });
  expect(seen).toBeGreaterThan(1);
});

/** Which island and which line the `n`th of everything that drives is. */
function placeOf(map: City, n: number): { island: number; index: number } {
  let [island, index] = [0, n];
  while (index >= (map.islands[island]?.transit.lines.length ?? Infinity)) {
    index -= map.islands[island]?.transit.lines.length ?? 0;
    island++;
  }
  return { island, index };
}

test("a bus to another island drives over the bridge, without a jump, and comes back", () => {
  const city = makeCity(defaults());
  const rides = Rides.of(city);
  const lines = city.islands.flatMap(({ transit: t }, i) => t.lines.map((line) => ({ line, i })));
  let seen = 0;
  lines.forEach(({ line, i }, service) => {
    if (line.system !== "bus" || line.to === undefined) return;
    const o = city.islands.findIndex((island) => island.name === line.to);
    const id = { service, number: 0 };
    const [visits, step] = [new Set<string>(), 0.2];
    const near = (n: number, p: { x: number; y: number }) =>
      (city.islands[n] as City["islands"][0]).transit.stops.some(
        (s) => s.system === "bus" && Math.hypot(s.x - p.x, s.y - p.y) < 16,
      );
    let last = rides.where(id, 0);
    let [most, turned] = [0, 0];
    for (let t = step; t < 3000; t += step) {
      const now = rides.where(id, t);
      if (!now || !last) throw new Error(`It is gone at ${t}`);
      most = Math.max(most, Math.hypot(now.x - last.x, now.y - last.y) / step);
      if (now.dx * last.dx + now.dy * last.dy < 0.6) turned++;
      if (rides.stands(id, t)) for (const n of [i, o]) if (near(n, now)) visits.add(String(n));
      last = now;
    }
    seen++;
    expect(most, `${line.to}: metres per second`).toBeLessThan(DRIVE.bus.speed * 1.4);
    // Only where it really turns round, at both ends of the line.
    expect(turned, `${line.to}: sharp corners`).toBeLessThan(40);
    expect([...visits].sort(), line.to).toEqual([String(i), String(o)].sort());
  });
  expect(seen).toBeGreaterThan(1);
});

test("the front says where it goes next, from the moment it stands still", () => {
  const city = makeCity(defaults());
  const rides = Rides.of(city);
  let [seen, ends, seas] = [0, 0, 0];
  const services = city.islands.flatMap((i) => i.transit.lines).length;
  for (let service = 0; service < services; service++) {
    const id = { service, number: 0 };
    for (let now = 0; now < 1500; now += 0.7) {
      const s = rides.stands(id, now);
      const at = s && rides.where(id, now);
      if (!s || !at) continue;
      const { transit } = city.islands[s.island] as City["islands"][0];
      const line = transit.lines[s.line] as (typeof transit.lines)[0];
      const stops = line.stops.map((n) => transit.stops[n] as (typeof transit.stops)[0]);
      const far = (p: { x: number; y: number }) => Math.hypot(p.x - at.x, p.y - at.y);
      const here = stops.reduce((p, q) => (far(p) <= far(q) ? p : q));
      const next = rides.ahead(id, now, 60).find((a) => a.name !== here.name)?.name ?? "";
      const to = stops.findIndex((o) => o.name === next);
      const what = `${line.system} ${line.name} at ${here.name}, next ${next}`;
      seen++;
      if (to < 0) {
        // Not on this island, so it goes through the sea.
        seas++;
        expect(s.towards, what).toBe(line.to);
        continue;
      }
      const back = to < stops.indexOf(here);
      const last = stops[back ? 0 : stops.length - 1]?.name;
      if (stops.indexOf(here) === stops.length - 1) ends++;
      expect(s.towards, what).toBe(back ? last : (line.to ?? last));
    }
  }
  expect(seen).toBeGreaterThan(2000);
  expect(ends).toBeGreaterThan(20);
  expect(seas).toBeGreaterThan(5);
});

test("the board at the last stop before the water has what goes to the other island", () => {
  const city = makeCity(defaults());
  const rides = Rides.of(city);
  const kinds = new Set<string>();
  city.islands.forEach(({ transit }, i) => {
    transit.lines.forEach((line, l) => {
      if (line.to === undefined) return;
      kinds.add(line.system);
      const last = line.stops[line.stops.length - 1] as number;
      const [there] = rides.departures(i, [last], 0).filter((d) => d.towards === line.to);
      const over = city.islands.find((o) => o.name === line.to)?.transit;
      const other = over?.lines.find((o) => o.system === line.system && o.to === transitName(i));
      const first = over?.stops[other?.stops[other.stops.length - 1] ?? -1]?.name;
      expect(rides.crosses(i, l), `${line.system} to ${line.to}`).toBe(first !== undefined);
      expect(there?.via[0], `${line.system} to ${line.to}`).toBe(first);
    });
  });
  expect([...kinds]).toEqual(expect.arrayContaining(["bus"]));
  expect(kinds.size).toBeGreaterThan(1);

  function transitName(i: number) {
    return city.islands[i]?.name;
  }
});

test("a bus stands along the kerb at its stop, and drives in its lane everywhere else", () => {
  let seen = 0;
  for (const { transit } of makeCity(defaults()).islands) {
    for (const line of transit.lines) {
      if (line.system !== "bus") continue;
      const bays = baysOf(transit, line);
      for (const bay of bays) {
        seen++;
        const kerb = bay.off + 1.75;
        const gap = (d: number) => kerb - busSide(line, bays, bay.at + d, bay.side) - HALF;
        // Nose and tail as well, so it does not stand at an angle.
        for (const d of [-4, 0, 4]) {
          expect(gap(d), `${line.name}: from the bus to the kerb`).toBeCloseTo(0.475, 2);
        }
        // On its way in it never comes over the pavement.
        const lane = (d: number) => busSide(line, [], bay.at + d, bay.side);
        for (let d = -20; d <= 20; d += 2) {
          // Where the road is wider than at the stop, its kerb lies further out as well.
          if (lane(d) > lane(0) + 0.05) continue;
          expect(gap(d), `${line.name}: ${d} m from the stop`).toBeGreaterThan(0.3);
        }
        // The buses the other way do not care.
        const other = bays.filter((b) => b.side !== bay.side);
        expect(busSide(line, other, bay.at, bay.side)).toBe(busSide(line, [], bay.at, bay.side));
      }
    }
  }
  expect(seen).toBeGreaterThan(100);
});
