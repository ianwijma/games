/**
 * The harbour: straight quays with a terminal behind each of them. No two neighbours are the same:
 * containers, coal, oil, ships full of cars, old piers with sheds, a fish harbour, a shipyard.
 * Sizes come from docs/crime-or-die/research/18-harbours.md, about two thirds of the real ones.
 */
import type { Extras, Point } from "./extras";
import { Berth } from "./harbour/berth";
import { bulk, containers, newCars, oil, oldPiers, sheds } from "./harbour/cargo";
import { cruise, fish, scrapyard, shipyard } from "./harbour/ships";
import { clamp, type Rng } from "./num";
import { numberOf, type Settings } from "./settings";
import { type Land, roadsTaken, type Taken } from "./taken";
import {
  type Bridge,
  type Coast,
  PARKING,
  PATH,
  SHORE,
  SPORT,
  SPOT,
  type SpotName,
  type Water,
} from "./types";

type Build = (b: Berth, deep: number, life: number) => void;
interface Terminal {
  name: string;
  /** How often, and the shortest quay and least depth it needs. */
  often: number;
  long: number;
  deep: number;
  build: Build;
}

const TERMINALS: Terminal[] = [
  { name: "containers", often: 26, long: 260, deep: 110, build: containers },
  { name: "piers", often: 18, long: 200, deep: 110, build: oldPiers },
  { name: "sheds", often: 12, long: 140, deep: 70, build: sheds },
  { name: "bulk", often: 13, long: 200, deep: 90, build: bulk },
  { name: "oil", often: 13, long: 170, deep: 90, build: oil },
  { name: "cars", often: 10, long: 200, deep: 90, build: newCars },
  { name: "fish", often: 9, long: 150, deep: 80, build: fish },
  { name: "shipyard", often: 9, long: 190, deep: 120, build: shipyard },
  { name: "scrap", often: 8, long: 120, deep: 70, build: scrapyard },
  { name: "cruise", often: 6, long: 260, deep: 80, build: cruise },
];

export function layHarbour(
  out: Extras,
  settings: Settings,
  coast: Coast,
  bridges: Bridge[],
  waters: Water[],
  land: Land,
  rng: Rng,
) {
  const life = numberOf(settings, "harbour-life") / 100;
  if (life === 0 || coast.quays.length === 0) return;
  const taken = roadsTaken(bridges, coast, waters);
  const berths = coast.quays.map((q) => new Berth(out, coast, q, rng, taken, land));
  const kinds: (Terminal | null)[] = berths.map(() => null);
  const used = new Map<string, number>();
  const give = (i: number, t: Terminal) => {
    kinds[i] = t;
    used.set(t.name, (used.get(t.name) ?? 0) + 1);
  };
  // The longest quay is always for containers: that is what makes it a port.
  const order = [...berths.keys()].sort(
    (a, b) => (berths[b] as Berth).long - (berths[a] as Berth).long || a - b,
  );
  const first = order[0] as number;
  const main = TERMINALS[0] as Terminal;
  if ((berths[first] as Berth).long > main.long && (berths[first] as Berth).deep() > main.deep) {
    give(first, main);
  }
  for (const i of order) {
    if (kinds[i]) continue;
    const b = berths[i] as Berth;
    const deep = b.deep();
    const weights = TERMINALS.map((t) => {
      if (b.long < t.long || deep < t.deep) return 0;
      if (kinds[i - 1] === t || kinds[i + 1] === t) return 0;
      return t.often / (1 + 2.5 * (used.get(t.name) ?? 0));
    });
    let roll = rng.next() * weights.reduce((s, w) => s + w, 0);
    for (let k = 0; k < TERMINALS.length; k++) {
      roll -= weights[k] as number;
      if (roll < 0) {
        give(i, TERMINALS[k] as Terminal);
        break;
      }
    }
  }
  breakwaters(out, coast, taken, land, rng);
  berths.forEach((b, i) => {
    const t = kinds[i];
    for (let s = 11; s < b.long - 5; s += 22) b.put("bollard", s, 1.4, "along", 0.5);
    const deep = b.deep();
    if (t) t.build(b, deep, life);
    else b.border([b.long / 2], false);
    corners(b, t ? deep : 6, life);
    const quay = coast.quays[i] as [number, number];
    for (const [k, way] of [
      [0, -1],
      [1, 1],
    ] as const) {
      const n = coast.shoreKind.length;
      const next = coast.shoreKind[((quay[k] as number) + way + n) % n];
      if (next !== SHORE.quay) b.end(k === 0, next !== SHORE.marsh);
    }
    // Now and then a ship waits out in the bay.
    if (b.long > 300 && rng.next() < 0.4 * life) {
      const [s, q] = [b.long * rng.range(0.3, 0.7), -rng.range(170, 330)];
      const name = (["ship", "tanker", "ferry"] as const)[rng.int(3)] as SpotName;
      if (b.clear(s - 60, s + 60, q - 40, q + 40)) b.put(name, s, q, "along", 1);
    }
  });
}

/**
 * A terminal is a rectangle and the port is not. What is left over at the back and in the corners
 * gets empty containers, parked trucks, a car park or some grass. Cells next to each other share one
 * use, so it never becomes a patchwork.
 */
function corners(b: Berth, deep: number, life: number) {
  const { rng } = b;
  const cell = 36;
  const [across, down] = [Math.ceil((b.long + 720) / cell), Math.ceil(700 / cell)];
  const spot = (i: number, j: number): Point => [(i + 0.5) * cell - 360, (j + 0.5) * cell + 4];
  const open = Array.from({ length: across * down }, (_, k) => {
    const [s, q] = spot(k % across, Math.floor(k / across));
    const inside = s > -cell / 2 && s < b.long + cell / 2 && q < deep + cell / 2;
    return !inside && b.free(s, q, cell * 0.62);
  });
  const free = (i: number, j: number) => i < across && j < down && open[j * across + i] === true;
  let last = -1;
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      if (!free(i, j)) continue;
      // As wide as it goes, and a second row when that is free over the same width.
      const most = 3 + rng.int(4);
      let wide = 1;
      while (wide < most && free(i + wide, j)) wide++;
      let tall = 1;
      while (
        tall < 2 &&
        Array.from({ length: wide }, (_, k) => free(i + k, j + tall)).every(Boolean)
      )
        tall++;
      for (let y = j; y < j + tall; y++) open.fill(false, y * across + i, y * across + i + wide);
      const [s0, q0] = spot(i, j).map((v) => v - cell / 2) as Point;
      const area = [s0 + 1, s0 + wide * cell - 1, q0 + 1, q0 + tall * cell - 1] as const;
      const single = wide * tall === 1;
      const roll = rng.next();
      let use = roll < 0.24 ? 0 : roll < 0.4 ? 1 : roll < 0.58 ? 2 : roll < 0.9 ? 3 : 4;
      if (use === last || single) use = single ? 3 : (use + 3) % 5;
      last = use;
      leftover(b, use, area, life);
    }
  }
}

/** One thing to do with a piece of port that no terminal needs. */
function leftover(
  b: Berth,
  use: number,
  [s0, s1, q0, q1]: readonly [number, number, number, number],
  life: number,
) {
  const { rng } = b;
  if (use < 3) b.ground(s0, s1, q0, q1, PATH.lot);
  if (use === 0) {
    // Empty containers, in blocks with room to drive between them.
    for (let q = q0 + 5; q < q1 - 3; q += Math.round((q - q0 - 5) / 2.8) % 5 === 3 ? 9 : 2.8) {
      for (let s = s0 + 9; s < s1 - 7; s += 13.2) {
        if (rng.next() < 0.72 * life) b.put("container", s, q, "along", 1);
      }
    }
  } else if (use === 1) {
    for (let q = q0 + 9; q < q1 - 6; q += 18) {
      for (let s = s0 + 5; s < s1 - 4; s += 5.4) {
        if (rng.next() < 0.62) b.put("truck", s, q, rng.next() < 0.5 ? "sea" : "inland", 1);
      }
    }
  } else if (use === 2) {
    const places = Math.floor((s1 - s0 - 4) / PARKING.wide);
    const rows = Math.floor((q1 - q0 - 1) / PARKING.row);
    const [mid, long] = [(s0 + s1) / 2, places * PARKING.wide];
    const top = (q0 + q1 - rows * PARKING.row) / 2;
    b.lines(mid, (q0 + q1) / 2, long, rows * PARKING.row, SPORT.parking);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < places; k++) {
        for (const side of [2.5, 13.5]) {
          if (rng.next() > 0.45) continue;
          b.put("car", mid - long / 2 + (k + 0.5) * PARKING.wide, top + r * 16 + side, "inland", 1);
        }
      }
    }
  } else {
    if (use === 3) b.green(s0, s1, q0, q1);
    const many = ((s1 - s0) * (q1 - q0)) / 200;
    for (let k = 0; k < many; k++) {
      const name: SpotName =
        use === 3
          ? rng.next() < 0.6
            ? "tree"
            : "bush"
          : ((["pallet", "barrel", "spool", "pipes", "tyres"] as const)[rng.int(5)] as SpotName);
      b.put(name, rng.range(s0 + 3, s1 - 3), rng.range(q0 + 3, q1 - 3), "along", 2.5);
    }
  }
}

/** Two arms of rock that keep the waves out, with a light at each end. */
function breakwaters(out: Extras, coast: Coast, taken: Taken, land: Land, rng: Rng) {
  const n = coast.shoreKind.length;
  const isQuay = (i: number) => coast.shoreKind[(i + n) % n] === SHORE.quay;
  const at = (i: number): Point => [
    coast.shore[((i + n) % n) * 2] as number,
    coast.shore[((i + n) % n) * 2 + 1] as number,
  ];
  for (let i = 0; i < n; i++) {
    for (const way of [1, -1]) {
      // The first point of the harbour, coming from this side.
      if (!isQuay(i) || isQuay(i - way)) continue;
      const [x, y] = at(i - way * 2);
      let across = 0;
      while (across < n && isQuay(i + way * across)) across++;
      const [ex, ey] = at(i + way * (across - 1));
      const mouth = Math.sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y));
      // A small harbour has no room for them.
      if (mouth < 700) continue;
      const long = clamp(mouth * rng.range(0.2, 0.3), 90, 420);
      // Out to sea first, then round towards the other arm.
      const far = Math.sqrt((x - coast.x) * (x - coast.x) + (y - coast.y) * (y - coast.y)) || 1;
      const [ox, oy] = [(x - coast.x) / far, (y - coast.y) / far];
      const [mx, my] = [(ex - x) / (mouth || 1), (ey - y) / (mouth || 1)];
      const line: Point[] = [];
      let [px, py] = [x - ox * 10, y - oy * 10];
      for (let d = 0; d <= long; d += 12) {
        if (!taken.free(px, py, 34) || (d > 40 && land.at(px, py))) break;
        line.push([px, py]);
        const turnIn = Math.min(1, d / long) * 0.85;
        const [vx, vy] = [ox * (1 - turnIn) + mx * turnIn, oy * (1 - turnIn) + my * turnIn];
        const v = Math.sqrt(vx * vx + vy * vy) || 1;
        px += (vx / v) * 12 + rng.range(-1, 1);
        py += (vy / v) * 12 + rng.range(-1, 1);
      }
      if (line.length < 6) continue;
      for (const [bx, by] of line) taken.add(bx, by, 12);
      out.stroke(line, false, 6.5, PATH.rock);
      out.stroke(line, false, 1.8, PATH.quay);
      const [tx, ty] = line[line.length - 1] as Point;
      out.spot(SPOT.beacon, tx, ty);
    }
  }
}
