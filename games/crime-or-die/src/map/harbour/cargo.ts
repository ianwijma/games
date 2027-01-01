/** The terminals for goods, one function for each. `TERMINALS` in `map/harbour.ts` says which comes where. */
import { clamp } from "../num";
import { PATH, SPORT, type SpotName, STACK } from "../types";
import type { Berth } from "./berth";
import { gates, masts, moor, railway } from "./quayside";

export function containers(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(6, long - 6, 0, deep, PATH.lot);
  b.ground(4, long - 4, 0, 34, PATH.quay);
  b.lines(long / 2, 17, long - 10, 32, SPORT.apron);
  moor(b, [["ship", 106, 9]], life * 1.2);
  // Cranes work in pairs on one ship.
  for (let s = rng.range(30, 60); s < long - 30; s += rng.range(66, 100)) {
    b.put("gantry", s, 12, "sea", 12);
    if (rng.next() < 0.75 && s + 28 < long - 24) b.put("gantry", s + 28, 12, "sea", 12);
  }
  const back = deep > 150 ? railway(b, deep, deep > 230 ? 6 : 4, life) : 14;
  const [q0, q1] = [42, deep - back - 12];
  const crosswise = rng.next() < 0.6;
  // Blocks of six rows with a lane for trucks between them.
  const block = 6 * 2.7;
  if (crosswise) {
    for (let s = 14; s + block < long - 10; s += block + 9) stack(b, s, q0, 6, q1 - q0, true, life);
  } else {
    for (let q = q0; q + block < q1; q += block + 9) stack(b, 14, q, 6, long - 28, false, life);
  }
  masts(b, 38, q1 + 6, 70);
  gates(b, deep, Math.max(1, Math.round(long / 300)));
  for (let i = 0; i < 6; i++) {
    if (rng.next() < life) b.put("truck", rng.range(20, long - 20), rng.range(22, 32), "along", 3);
  }
}

/** Rows of containers, end to end. `length` metres long, inland or along the quay. */
function stack(
  b: Berth,
  s0: number,
  q0: number,
  rows: number,
  length: number,
  inland: boolean,
  life: number,
) {
  const bays = Math.floor(length / STACK.long);
  const full = b.rng.range(0.45, 0.98) * Math.min(1, 0.35 + life * 0.65);
  let [wanted, put] = [0, 0];
  for (let k = 0; k < bays; k++) {
    // A gap to cross over every now and then.
    if (k % 7 === 6) continue;
    for (let r = 0; r < rows; r++) {
      if (b.rng.next() > full) continue;
      const [along, across] = [(k + 0.5) * STACK.long, (r + 0.5) * STACK.wide];
      wanted++;
      if (
        inland
          ? b.put("container", s0 + across, q0 + along, "inland", 1)
          : b.put("container", s0 + along, q0 + across, "along", 1)
      )
        put++;
    }
  }
  if (bays === 0 || put < wanted * 0.8) return;
  const [long, wide] = [bays * STACK.long, rows * STACK.wide];
  if (inland) b.lines(s0 + wide / 2, q0 + long / 2, long, wide, SPORT.stacks, "inland");
  else b.lines(s0 + long / 2, q0 + wide / 2, long, wide, SPORT.stacks);
}

/** Basins between old piers, with long sheds on them. */
export function oldPiers(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  const reach = Math.min(deep - 48, rng.range(90, 170));
  const count = clamp(Math.round((long - 40) / rng.range(104, 130)), 1, 6);
  const pitch = (long - 30) / count;
  const slip = clamp(pitch * 0.5, 38, 70);
  for (let k = 0; k < count; k++) {
    const mid = 15 + (k + 0.5) * pitch;
    if (!b.clear(mid - slip / 2, mid + slip / 2, 2, reach)) continue;
    b.basin(mid - slip / 2, mid + slip / 2, reach);
    for (const side of [-1, 1]) {
      const s = mid + side * (slip / 2 - 6);
      let q = 6;
      while (q < reach - 14) {
        const roll = rng.next();
        const [name, size] = (
          roll < 0.4 ? ["barge", 44] : roll < 0.7 ? ["trawler", 26] : ["tug", 22]
        ) as [SpotName, number];
        if (q + size > reach - 6) break;
        if (rng.next() < 0.62 * life)
          b.put(name, s, q + size / 2, rng.next() < 0.5 ? "inland" : "sea", 1);
        q += size + rng.range(4, 16);
      }
    }
  }
  // On the piers themselves: a shed, and goods along both sides.
  for (let k = 0; k <= count; k++) {
    const s = 15 + k * pitch;
    const half = (pitch - slip) / 2;
    if (k > 0 && k < count) {
      for (let q = 34; q + 30 < reach + 8; q += 66) b.put("hall", s, q, "inland", 11);
    }
    for (let i = 0; i < 9 * life; i++) {
      const name = (["pallet", "crate", "barrel", "spool", "crate"] as const)[
        rng.int(5)
      ] as SpotName;
      b.put(name, s + (rng.next() < 0.5 ? -1 : 1) * (half - 3), rng.range(4, reach), "along", 1.2);
    }
  }
  for (let s = 40; s < long - 30; s += 72) {
    if (rng.next() < 0.75) b.put("hall", s, reach + 22, "along", 12);
  }
  masts(b, reach + 4, deep, 80);
  gates(b, deep, Math.max(1, Math.round(long / 260)));
}

/** Long sheds along the quay, with trucks at their doors. */
export function sheds(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.quay);
  b.lines(long / 2, 8, long - 12, 9, SPORT.rails);
  moor(
    b,
    [
      ["barge", 44, 5],
      ["ship", 106, 9],
      ["trawler", 28, 4],
    ],
    life,
  );
  for (let q = 32; q + 16 < deep - 8; q += 58) {
    for (let s = 46; s + 32 < long; s += 68) {
      if (rng.next() < 0.12 || !b.put("hall", s, q, "along", 13)) continue;
      for (let d = -24; d <= 24; d += 8) {
        if (rng.next() < 0.35 * life) b.put("truck", s + d, q + 20, "sea", 2);
      }
    }
    for (let i = 0; i < 14 * life; i++) {
      const name = (["pallet", "crate", "barrel", "spool"] as const)[rng.int(4)] as SpotName;
      b.put(name, rng.range(8, long - 8), q - 14 + rng.range(-3, 2), "along", 1.2);
    }
  }
  masts(b, 20, deep, 90);
  gates(b, deep, 1, false);
}

/** Heaps of coal, ore and gravel in strips, with conveyors and a train. */
export function bulk(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  const kinds: [SpotName, number][] = [
    ["coal", PATH.coal],
    ["ore", PATH.ore],
    ["gravel", PATH.soil],
  ];
  b.ground(4, long - 4, 0, deep, PATH.dirt);
  b.ground(4, long - 4, 0, 30, PATH.quay);
  moor(
    b,
    [
      ["tanker", 126, 10],
      ["barge", 44, 5],
    ],
    life * 1.2,
  );
  b.put("gantry", long * 0.32, 12, "sea", 12);
  b.put("gantry", long * 0.68, 12, "sea", 12);
  const back = deep > 122 ? railway(b, deep, 3, life) : 12;
  let k = rng.int(3);
  for (let q = 48; q + 16 < deep - back; q += 42) {
    const [name, dust] = kinds[k++ % 3] as [SpotName, number];
    b.ground(14, long - 14, q - 15, q + 15, dust);
    for (let s = 32; s < long - 26; s += 33) if (rng.next() < 0.86) b.put(name, s, q, "along", 14);
    for (let s = 44; s < long - 44; s += 78) b.put("conveyor", s, q + 20, "along", 2);
  }
  gates(b, deep, 1);
}

/** Round tanks inside low walls, and a jetty with a tanker at its head. */
export function oil(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.lot);
  const mid = long * rng.range(0.4, 0.6);
  const reach = 46;
  if (b.clear(mid - 66, mid + 66, -reach - 30, -4)) {
    b.pier(mid - 4, mid + 4, reach, PATH.quay);
    b.out.deck(
      [
        b.at(mid - 46, -reach - 9),
        b.at(mid + 46, -reach - 9),
        b.at(mid + 46, -reach),
        b.at(mid - 46, -reach),
      ],
      PATH.quay,
    );
    if (rng.next() < life) b.put("tanker", mid, -reach - 21, "along", 1);
    for (const s of [-40, 40]) b.put("mast", mid + s, -reach - 4, "along", 1);
  }
  const cell = 40;
  for (let q = 14; q + cell < deep - 10; q += cell) {
    for (let s = 12; s + cell < long - 8; s += cell) {
      const [cs, cq] = [s + cell / 2, q + cell / 2];
      if (!b.free(cs, cq, 17)) continue;
      const roll = rng.next();
      if (roll < 0.08) continue;
      b.ground(s + 1, s + cell - 1, q + 1, q + cell - 1, PATH.soil);
      b.out.stroke(
        [
          b.at(s + 1, q + 1),
          b.at(s + cell - 1, q + 1),
          b.at(s + cell - 1, q + cell - 1),
          b.at(s + 1, q + cell - 1),
        ],
        true,
        0.6,
        PATH.quay,
      );
      if (roll < 0.62) b.put("bigtank", cs, cq, "along", 15);
      else
        for (const u of [-9, 9]) for (const v of [-9, 9]) b.put("tank", cs + u, cq + v, "along", 6);
    }
  }
  for (let s = 20; s < long - 20; s += 13) if (rng.next() < 0.5) b.put("pipes", s, 9, "along", 2);
  masts(b, 11, deep, 80);
  gates(b, deep, 1);
}

/** A sea of new cars and the ship that brings them. */
export function newCars(b: Berth, deep: number, life: number) {
  const { rng, long } = b;
  b.ground(4, long - 4, 0, deep, PATH.lot);
  moor(b, [["ferry", 122, 12]], life * 1.3);
  const tint = rng.range(0.55, 0.95) * Math.min(1, life);
  for (let q = 30; q + 6 < deep - 14; q += 6.4) {
    // Lanes to drive through, one after every four rows.
    if (Math.round((q - 30) / 6.4) % 5 === 4) continue;
    for (let s = 16; s + 9 < long - 12; s += 17) {
      if (Math.floor(s / 17) % 6 === 5) continue;
      if (rng.next() < tint) b.put("newcars", s + 8, q + 3, "along", 3);
    }
  }
  masts(b, 26, deep, 66);
  gates(b, deep, 1);
}
