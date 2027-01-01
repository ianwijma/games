/** The name of every stop, and the letter of every exit with where it leads. */
import type { Point } from "../extras";
import { atan2, Rng, TAU } from "../num";
import type { District, Kerbside, System, TransitStop } from "../types";
import type { Input } from "./input";

/** Which way one spot lies from another: "North". y runs south. */
function compass(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "East" : "West";
  return dy > 0 ? "South" : "North";
}

/** What a stop is named after when its district has one already. */
const STREETS =
  "Road Gate Cross Lane Square Bridge Row Street Corner Green Market Hill Walk Place Mill Steps Yard Chapel Arcade Fork".split(
    " ",
  );
/** Metres between two stops where you still call it changing at the same place. */
const CHANGE = 130;

/**
 * Gives every stop a name, and every exit a letter and where it leads. A station is named after its
 * district. A tram or a bus in front of it has the same name, so you know that you can change there.
 */
export function nameStops(
  stops: TransitStop[],
  kerbs: Kerbside[],
  { districts, blockDistrict, plan, middle, station, seed }: Input,
  airport: Point | null,
) {
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  const rng = new Rng(seed, 92, plan.index);
  const own = stops.map((s, n): District | null => {
    // The district on its pavement, or else the closest one.
    for (const k of kerbs) {
      if (k.stop !== n) continue;
      const found = districts[blockDistrict[k.block] as number];
      if (found) return found;
    }
    let [best, least]: [District | null, number] = [null, Infinity];
    for (const d of districts) if (apart(d, s) < least) [best, least] = [d, apart(d, s)];
    return best;
  });
  stops.forEach((s, n) => {
    s.zone = own[n]?.zone ?? 0;
    s.dice = rng.next();
  });
  const used = new Set<string>();
  /** The stops that got a name of their own. Only those pass it on, or it would wander off. */
  const first: TransitStop[] = [];
  /** The name of the district, or else a street in it: "Rowan Crescent", then "Rowan Gate". */
  const give = (s: TransitStop, base: string) => {
    const trait = base.split(" ").slice(0, -1).join(" ");
    const start = Math.floor(s.dice * STREETS.length);
    let name = base;
    for (let k = 0; used.has(name); k++) {
      const word = STREETS[(start + k) % STREETS.length] as string;
      const round = Math.floor(k / STREETS.length);
      name = `${trait || base} ${word}${round > 0 ? ` ${round + 1}` : ""}`;
    }
    used.add(name);
    s.name = name;
    first.push(s);
  };
  const special: { at: { x: number; y: number }; name: string; reach: number; bus: boolean }[] = [
    { at: { x: middle[0], y: middle[1] }, name: `${plan.name} Central`, reach: 420, bus: false },
  ];
  if (airport) {
    special.push({ at: { x: airport[0], y: airport[1] }, name: "Airport", reach: 700, bus: false });
  }
  if (station) {
    special.push({
      at: { x: station[0], y: station[1] },
      name: "Bus station",
      reach: 170,
      bus: true,
    });
  }
  const order: System[] = ["metro", "express", "tram", "bus", "train"];
  for (const { at, name, reach, bus } of special) {
    for (const system of bus ? (["bus"] as const) : order) {
      const near = stops.filter((s) => s.system === system && apart(s, at) < reach);
      if (near.length === 0) continue;
      const best = near.reduce((a, b) => (apart(a, at) <= apart(b, at) ? a : b));
      if (best.name === "") give(best, name);
      break;
    }
  }
  for (const system of order) {
    const todo = [...stops.keys()]
      .filter((n) => stops[n]?.system === system && stops[n]?.name === "")
      .sort((a, b) => {
        const off = (n: number) =>
          apart(own[n] ?? (stops[n] as TransitStop), stops[n] as TransitStop);
        return off(a) - off(b) || a - b;
      });
    for (const n of todo) {
      const s = stops[n] as TransitStop;
      const known = first.find((o) => o.system !== system && apart(o, s) < CHANGE);
      if (known) {
        s.name = known.name;
        continue;
      }
      give(s, own[n]?.name ?? plan.name);
    }
  }
  // Exits in the order of the clock. A is the one in the north-west, as in many cities.
  stops.forEach((s, n) => {
    if (s.system === "tram" || s.system === "bus") return;
    const turnOf = (k: Kerbside) => {
      const a = atan2(k.x - s.x, s.y - k.y) + TAU / 4;
      return a < 0 ? a + TAU : a;
    };
    const exits = kerbs.filter((k) => k.stop === n).sort((a, b) => turnOf(a) - turnOf(b));
    const leads = exits.map((k) => {
      const d = districts[blockDistrict[k.block] as number];
      return d && d !== own[n] ? d.name : `${compass(s, k)} side`;
    });
    exits.forEach((k, i) => {
      const where = leads[i] as string;
      const same = exits.filter((_, o) => leads[o] === where);
      const mean = (at: (o: Kerbside) => number) =>
        same.reduce((sum, o) => sum + at(o), 0) / same.length;
      const middleOf = { x: mean((o) => o.x), y: mean((o) => o.y) };
      k.exit = "ABCDEFGH"[i] ?? "";
      if (same.length === 1) {
        k.leads = where;
        return;
      }
      // More than one to the same district: seen from the spot between them.
      const way = compass(middleOf, k).toLowerCase();
      const [dx, dy] = [Math.abs(k.x - middleOf.x), Math.abs(k.y - middleOf.y)];
      const corner = `${k.y < middleOf.y ? "north" : "south"}-${k.x < middleOf.x ? "west" : "east"}`;
      const words = dx * 2 < dy || dy * 2 < dx ? [way, corner] : [corner, way];
      const free = [...words, `${way} 2`, `${way} 3`].map((w) => `${where}, ${w}`);
      k.leads = free.find((w) => exits.every((o) => o.leads !== w)) ?? where;
    });
  });
}
