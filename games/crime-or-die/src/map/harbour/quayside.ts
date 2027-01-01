/** What more than one kind of terminal has: light, a gate, a train and ships at the quay. */
import { PATH, RAIL_GAP, SPORT, type SpotName } from "../types";
import type { Berth } from "./berth";

/** Light masts in a grid. */
export function masts(b: Berth, q0: number, q1: number, every = 62) {
  for (let s = every / 2; s < b.long; s += every) {
    for (let q = q0; q < q1; q += every) b.put("mast", s, q, "along", 1);
  }
}

/** The way in: a gate over the lanes, a queue of trucks, and the fence with its openings. */
export function gates(b: Berth, deep: number, count: number, queue = true) {
  const at: number[] = [];
  for (let k = 0; k < count; k++) {
    const s = (b.long * (k + 0.5)) / count;
    at.push(s);
    if (!b.put("gate", s, b.deep(s - 10, s + 10) - 7, "inland", 8)) continue;
    for (let i = 0; queue && i < 3; i++) {
      if (b.rng.next() < 0.6) b.put("truck", s - 4, deep - 24 - i * 14, "sea", 4);
    }
  }
  b.border(at);
}

/** Tracks at the back with wagons on them. Returns how deep they are. */
export function railway(b: Berth, deep: number, tracks: number, life: number): number {
  const wide = tracks * RAIL_GAP + 2;
  const q = deep - 16 - wide / 2;
  const [s0, s1] = [14, b.long - 14];
  b.ground(s0, s1, q - wide / 2, q + wide / 2, PATH.ballast);
  b.lines((s0 + s1) / 2, q, s1 - s0, wide - 2, SPORT.rails);
  for (let t = 0; t < tracks; t++) {
    const at = q + (t - (tracks - 1) / 2) * RAIL_GAP;
    let s = s0 + 12 + b.rng.range(0, 90);
    const loco = b.rng.next() < 0.4;
    if (loco) b.put("loco", s, at, "back", 1);
    if (loco) s += 18;
    for (; s < s1 - 12; s += 15.6) {
      if (b.rng.next() < 0.12 + 0.3 * (1 - Math.min(1, life))) s += b.rng.range(20, 90);
      if (s < s1 - 12) b.put("wagon", s, at, "along", 1);
    }
  }
  return wide + 16;
}

/** Ships against the quay, bow along it. */
export function moor(b: Berth, names: [SpotName, long: number, half: number][], life: number) {
  let s = 12;
  for (;;) {
    const [name, long, half] = names[b.rng.int(names.length)] as [SpotName, number, number];
    if (s + long > b.long) break;
    if (b.rng.next() < 0.7 * Math.min(1.2, life)) {
      const mid = s + long / 2;
      if (b.clear(s + 6, s + long - 6, -half * 2, -half)) {
        b.put(name, mid, -half - 2, b.rng.next() < 0.5 ? "along" : "back", 1);
      }
    }
    s += long + b.rng.range(12, 40);
  }
}
