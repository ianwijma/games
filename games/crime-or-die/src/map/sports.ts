/**
 * A sports park is one plan, not loose fields. A main path runs through it with a square where the
 * paths cross: clubhouse, tables, something to eat. The fields lie in rows along that path, all
 * square to it, close together. Courts of one kind share one fence. Baseball fields turn their home
 * plates to the square, so four of them make a wheel. A loop goes round the park and joins the
 * gates. Measured parks: docs/crime-or-die/research/21-sports-parks-and-shops.md.
 */
import { blob, circle, type Extras, type Point, pointsOf, rounded } from "./extras";
import { clamp, type Rng } from "./num";
import { type Box, extent, holder, inset, type Poly, tightBox } from "./poly";
import { PARKING, PATH, SPORT, SPOT, type SpotName } from "./types";

/** One sport: how many parks in a hundred have it, and how many fields such a park has. */
export interface SportRule {
  parks: number;
  least: number;
  most: number;
}

export interface SportRules {
  football: SportRule;
  baseball: SportRule;
  basketball: SportRule;
  tennis: SportRule;
  /** The part of the park that stays grass and trees, 0 to 1. */
  grass: number;
  /** How many parks in a hundred have one, when there is room. */
  track: number;
  playground: number;
  skatepark: number;
}

/** A placed rectangle, with the main path at v = 0 and the square at u = 0. */
interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Something that takes a rectangle of the park. */
interface Item {
  /** Along the main path and away from it, in metres. */
  wide: number;
  deep: number;
  /** May it lie the other way round? */
  turns?: boolean;
  /** Rather far from the square than close to it. */
  far?: boolean;
  build: (plan: Plan, r: Rect, turned: boolean) => void;
}

/** From the main path to the first row, and between two things in a row. */
const FRONT = 5;
const GAP = 7;

interface Placed {
  item: Item;
  r: Rect;
  turned: boolean;
}

/** The park in its own directions: `u` along the main path, `v` across it. */
class Plan {
  readonly placed: Placed[] = [];
  constructor(
    readonly out: Extras,
    readonly land: Poly,
    readonly room: Poly,
    readonly box: Box,
    /** Where the square lies, in the directions of `box`. */
    readonly cu: number,
    readonly cv: number,
    /** Half the length of the square. */
    readonly square: number,
    readonly rng: Rng,
    /** Whether a spot lies on `land`, and whether in `room`. */
    readonly isLand: (x: number, y: number) => boolean,
    readonly isRoom: (x: number, y: number) => boolean,
  ) {}

  at(u: number, v: number): Point {
    const { ux, uy } = this.box;
    const [a, b] = [u + this.cu, v + this.cv];
    return [a * ux - b * uy, a * uy + b * ux];
  }

  /** A direction: 0 along the path, 1 across it, 2 and 3 the other way round. */
  way(turn: number): Point {
    const { ux, uy } = this.box;
    const [dx, dy] = turn % 2 === 0 ? [ux, uy] : [-uy, ux];
    return turn > 1 ? [-dx, -dy] : [dx, dy];
  }

  put(name: SpotName, u: number, v: number, turn = 0) {
    const [x, y] = this.at(u, v);
    if (this.isLand(x, y)) this.out.spot(SPOT[name], x, y, ...this.way(turn));
  }

  ground(r: Rect, kind: number) {
    this.out.path(
      [this.at(r.u0, r.v0), this.at(r.u1, r.v0), this.at(r.u1, r.v1), this.at(r.u0, r.v1)],
      kind,
    );
  }

  line(from: Point, to: Point, half: number, kind: number) {
    this.out.stroke([this.at(...from), this.at(...to)], false, half, kind);
  }

  lines(u: number, v: number, turn: number, wide: number, deep: number, sport: number) {
    this.out.field(...this.at(u, v), ...this.way(turn), wide, deep, sport);
  }

  free(u: number, v: number, room: number): boolean {
    return !this.placed.some(
      ({ r }) => u > r.u0 - room && u < r.u1 + room && v > r.v0 - room && v < r.v1 + room,
    );
  }

  private fits(r: Rect): boolean {
    for (const { r: p } of this.placed) {
      const near =
        r.u0 < p.u1 + GAP - 0.1 &&
        r.u1 > p.u0 - GAP + 0.1 &&
        r.v0 < p.v1 + GAP - 0.1 &&
        r.v1 > p.v0 - GAP + 0.1;
      if (near) return false;
    }
    for (const a of [0, 1, 0.5]) {
      for (const b of [0, 1, 0.5]) {
        const p = this.at(r.u0 + (r.u1 - r.u0) * a, r.v0 + (r.v1 - r.v0) * b);
        if (!this.isRoom(...p)) return false;
      }
    }
    return true;
  }

  /** Too far from everything else to belong to it. */
  private lonely(r: Rect): boolean {
    return (
      this.placed.length > 0 &&
      this.placed.every(
        ({ r: p }) =>
          Math.max(r.u0 - p.u1, p.u0 - r.u1, r.v0 - p.v1, p.v0 - r.v1) > 2 * this.square + 14,
      )
    );
  }

  /** Finds the best rectangle for an item: against the path, or behind what is already there. */
  place(item: Item): boolean {
    let best: Placed | null = null;
    let bestScore = Infinity;
    for (const turned of item.turns ? [false, true] : [false]) {
      const [w, d] = turned ? [item.deep, item.wide] : [item.wide, item.deep];
      for (const side of [1, -1]) {
        const rows = [FRONT];
        for (const { r } of this.placed) {
          const far = side > 0 ? r.v1 : -r.v0;
          if (far > 0 && !rows.includes(far + GAP)) rows.push(far + GAP);
        }
        for (const v of rows) {
          const [v0, v1] = side > 0 ? [v, v + d] : [-v - d, -v];
          for (const way of [1, -1]) {
            // Beside the square, or behind it against the path that crosses.
            const first = v < this.square + 8 ? this.square + 2 : FRONT;
            const end = way > 0 ? this.box.u1 - this.cu : this.cu - this.box.u0;
            const steps = Math.floor((end - first - w) / 4);
            const even = (v - FRONT) * 1.4 + this.load(way, side) * 0.16;
            for (let k = 0; k <= steps; k++) {
              const u = first + (item.far ? steps - k : k) * 4;
              const score = (item.far ? -u : u) + even;
              // Every next step is worse.
              if (score >= bestScore) break;
              const [u0, u1] = way > 0 ? [u, u + w] : [-u - w, -u];
              const r = { u0, u1, v0, v1 };
              if (!this.fits(r) || (!item.far && this.lonely(r))) continue;
              best = { item, r, turned };
              bestScore = score;
              break;
            }
          }
        }
      }
    }
    if (best) this.placed.push(best);
    return best !== null;
  }

  /** Metres of field that lie in a quarter already, so the park gets filled evenly. */
  private load(way: number, side: number): number {
    return this.placed.reduce(
      (n, { r }) => (r.u0 * way > 0 && r.v0 * side > 0 ? n + (r.u1 - r.u0) : n),
      0,
    );
  }
}

const middleOf = (r: Rect): Point => [(r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2];
/** 1 when the thing lies on the side of a growing `v`, so the main path is at its low side. */
const sideOf = (r: Rect): number => (r.v0 > 0 ? 1 : -1);

/** Behind the line on the side of the path a main field has seats, this deep. */
const SEATS = 7;

const football = (size: Point, main: boolean, seats = main): Item => ({
  wide: size[0] + 7,
  deep: size[1] + 7 + (seats ? SEATS : 0),
  turns: !seats,
  build: (p, all, turned) => {
    const r = { ...all };
    if (seats && all.v0 > 0) r.v0 += SEATS;
    else if (seats) r.v1 -= SEATS;
    const [u, v] = middleOf(r);
    const [l, w] = size;
    if (seats) p.ground(all, PATH.paved);
    p.ground(r, PATH.pitch);
    p.lines(u, v, turned ? 1 : 0, l, w, SPORT.football);
    for (const s of [-1, 1]) {
      const end = (s * l) / 2;
      // A goal opens towards the field.
      if (turned) p.put("goal", u, v + end, s > 0 ? 3 : 1);
      else p.put("goal", u + end, v, s > 0 ? 2 : 0);
      for (const t of [-1, 1]) {
        const corner = [(r.u1 - r.u0) / 2 - 0.6, (r.v1 - r.v0) / 2 - 0.6] as const;
        p.put(main ? "mast" : "lamp", u + s * corner[0], v + t * corner[1]);
      }
    }
    if (turned) {
      const near = u > 0 ? r.u0 : r.u1;
      const s = u > 0 ? 1 : -1;
      for (const t of [-14, 14]) p.put("dugout", near + s * 1.6, v + t, s > 0 ? 3 : 1);
      return;
    }
    // Benches for both teams, and seats for the first field, on the side of the path.
    const s = sideOf(r);
    const near = s > 0 ? r.v0 : r.v1;
    for (const t of [-9, 9]) p.put("dugout", u + t, near + s * 1.6, s > 0 ? 0 : 2);
    if (seats) for (const t of [-1, 1]) p.put("stand", u + t * l * 0.32, near, s > 0 ? 0 : 2);
  },
});

/** A football field inside a running track, with a stand along the straight. */
const athletics: Item = {
  wide: 180,
  deep: 100,
  build: (p, r) => {
    const [u, v] = middleOf(r);
    // Two half circles with straights between them, mown all the way.
    p.out.path(
      circle(0, 0, 47, 24).map(([a, b]) => p.at(u + a + (a > 0 ? 43 : -43), v + b)),
      PATH.pitch,
    );
    p.lines(u, v, 0, 100, 60, SPORT.football);
    p.lines(u, v, 0, 176, 92, SPORT.track);
    for (const s of [-1, 1]) {
      p.put("goal", u + s * 50, v, s > 0 ? 2 : 0);
      for (const t of [-1, 1]) p.put("mast", u + s * 62, v + t * 48.5);
    }
    const s = sideOf(r);
    const near = s > 0 ? r.v0 : r.v1;
    for (let k = -1; k <= 1; k++) p.put("stand", u + k * 26, near + s * 2.4, s > 0 ? 0 : 2);
    p.put("scoreboard", u - 86, v - s * 42, 3);
  },
};

const baseball = (size: number): Item => ({
  wide: size,
  deep: size,
  build: (p, r) => {
    const [u, v] = middleOf(r);
    p.ground(r, PATH.pitch);
    // Home plate lies in the corner nearest to the square.
    const [right, up] = [r.u0 > 0, r.v0 > 0];
    const turn = right ? (up ? 0 : 3) : up ? 1 : 2;
    p.lines(u, v, turn, size, size, SPORT.baseball);
    const [hu, hv] = [right ? r.u0 : r.u1, up ? r.v0 : r.v1];
    const [du, dv] = [right ? 1 : -1, up ? 1 : -1];
    // A high fence behind the batter, benches along both lines, lights round the field.
    p.line([hu + du * 0.5, hv + dv * 15], [hu + du * 0.5, hv + dv * 0.5], 0.25, PATH.fence);
    p.line([hu + du * 0.5, hv + dv * 0.5], [hu + du * 15, hv + dv * 0.5], 0.25, PATH.fence);
    p.put("dugout", hu + du * 24, hv + dv * 2, dv > 0 ? 0 : 2);
    p.put("dugout", hu + du * 2, hv + dv * 24, du > 0 ? 3 : 1);
    p.put("scoreboard", hu + du * (size - 14), hv + dv * (size - 14), 0);
    for (const [a, b] of [
      [0.05, 0.42],
      [0.42, 0.05],
      [0.96, 0.36],
      [0.36, 0.96],
    ] as const) {
      p.put("mast", hu + du * size * a, hv + dv * size * b);
    }
  },
});

/** What a court of each sport needs, with the space round it, and the size of its lines. */
const COURTS = {
  basketball: { cell: [17, 31], lines: [28, 15], sport: SPORT.basketball, ground: PATH.court },
  tennis: { cell: [17, 36], lines: [34, 16], sport: SPORT.tennis, ground: PATH.pitch },
} as const;

/** Courts side by side, in one or two rows, inside one fence. */
function bank(kind: keyof typeof COURTS, count: number): Item {
  const { cell, lines, sport, ground } = COURTS[kind];
  const down = count > 5 || (count === 4 && kind === "basketball") ? 2 : 1;
  const across = Math.ceil(count / down);
  return {
    wide: across * cell[0] + 3,
    deep: down * cell[1] + 2,
    turns: true,
    build: (p, r, turned) => {
      p.ground(r, ground);
      const [u, v] = middleOf(r);
      for (let i = 0; i < count; i++) {
        const a = ((i % across) - (across - 1) / 2) * cell[0];
        const b = (Math.floor(i / across) - (down - 1) / 2) * cell[1];
        const [cu, cv] = turned ? [u + b, v + a] : [u + a, v + b];
        p.lines(cu, cv, turned ? 0 : 1, lines[0], lines[1], sport);
      }
      surround(p, r);
    },
  };
}

/** A fence with an opening on the side of the path, lamps on the corners and a bench. */
function surround(p: Plan, r: Rect) {
  const s = sideOf(r);
  const [near, far] = s > 0 ? [r.v0, r.v1] : [r.v1, r.v0];
  const [u, v] = middleOf(r);
  p.line([r.u0, near], [u - 2, near], 0.2, PATH.fence);
  p.line([u + 2, near], [r.u1, near], 0.2, PATH.fence);
  p.line([r.u0, far], [r.u1, far], 0.2, PATH.fence);
  p.line([r.u0, near], [r.u0, far], 0.2, PATH.fence);
  p.line([r.u1, near], [r.u1, far], 0.2, PATH.fence);
  for (const a of [r.u0, r.u1]) for (const b of [r.v0, v, r.v1]) p.put("lamp", a, b);
  for (const t of [5, 8]) p.put("bench", u + t, near - s * 1.3);
}

const playground: Item = {
  wide: 26,
  deep: 20,
  turns: true,
  build: (p, r) => {
    p.ground(r, PATH.rubber);
    const [u, v] = middleOf(r);
    p.ground({ u0: r.u0 + 1.5, u1: u - 2, v0: v + 1, v1: r.v1 - 1.5 }, PATH.sand);
    p.put("playset", u + 6, v - 4);
    p.put("playset", u - 5, v - 4, 1);
    p.put("trampoline", u + 5, v + 5);
    for (const s of [-1, 1]) p.put("bench", s > 0 ? r.u1 + 1.4 : r.u0 - 1.4, v, 1);
  },
};

const skatepark: Item = {
  wide: 32,
  deep: 20,
  build: (p, r) => {
    p.ground(r, PATH.quay);
    p.put("skatepark", ...middleOf(r));
    for (const s of [-1, 1]) p.put("lamp", s > 0 ? r.u1 : r.u0, r.v0);
  },
};

/** Water with benches round it, somewhere quiet. */
const pond: Item = {
  wide: 74,
  deep: 52,
  turns: true,
  far: true,
  build: (p, r) => {
    const [u, v] = middleOf(r);
    const [w, d] = [r.u1 - r.u0, r.v1 - r.v0];
    const shore = blob(0, 0, 1, p.rng).map(([a, b]): Point => [a * w * 0.42, b * d * 0.42]);
    const ring = (grow: number) => shore.map(([a, b]) => p.at(u + a * grow, v + b * grow));
    p.out.path(ring(1.12), PATH.sand);
    p.out.path(ring(1), PATH.water);
    for (let i = 0; i < shore.length; i += 9) {
      const [a, b] = shore[i] as Point;
      p.put("bench", u + a * 1.22, v + b * 1.22, Math.abs(a) > Math.abs(b) ? 1 : 0);
    }
  },
};

/** Tables on the grass and a place for a fire. */
const picnic: Item = {
  wide: 34,
  deep: 26,
  turns: true,
  build: (p, r) => {
    const [u, v] = middleOf(r);
    p.out.path(blob(...p.at(u, v), 14, p.rng), PATH.clearing);
    p.put("fire", u, v);
    for (const [a, b] of circle(0, 0, 9, 7)) {
      p.put("table", u + a, v + b);
      if (p.rng.next() < 0.5) p.put("parasol", u + a, v + b);
    }
  },
};

const parking = (places: number, rows: number): Item => ({
  wide: places * PARKING.wide + 6,
  deep: rows * PARKING.row + 3,
  far: true,
  build: (p, r) => {
    p.ground(r, PATH.lot);
    const [u, v] = middleOf(r);
    const [w, d] = [places * PARKING.wide, rows * PARKING.row];
    p.lines(u, v, 0, w, d, SPORT.parking);
    for (let k = 0; k < rows; k++) {
      for (let i = 0; i < places; i++) {
        for (const b of [PARKING.place / 2, PARKING.row - PARKING.place / 2]) {
          if (p.rng.next() > 0.5) continue;
          p.put("car", u - w / 2 + (i + 0.5) * PARKING.wide, v - d / 2 + k * PARKING.row + b, 1);
        }
      }
    }
    // A lane to the edge of the park, where the street is.
    const s = u > 0 ? 1 : -1;
    const from = s > 0 ? r.u1 : r.u0;
    for (let k = 1; k < 30; k++) {
      if (p.isLand(...p.at(from + s * k * 4, v))) continue;
      p.line([from - s, v], [from + s * k * 4, v], 2.8, PATH.lot);
      break;
    }
  },
});

/** How far a straight line from the square runs before it leaves the park. */
function reach(p: Plan, du: number, dv: number): number {
  let far = 0;
  while (far < 4000 && p.isLand(...p.at(du * (far + 4), dv * (far + 4)))) far += 4;
  return far + 3;
}

const FULL: Point = [104, 68];
const SMALL: Point = [66, 44];

/** What the park wants to have, the most important first, with a smaller one for when it won't fit. */
function wishes(size: number, urban: boolean, rules: SportRules, rng: Rng): Item[][] {
  const hectares = size / 10_000;
  // Per sport: what the neighbourhood likes, and how many a hectare can carry.
  const sports = (
    [
      [rules.football, 1, 0.6],
      [rules.baseball, urban ? 0.4 : 1.3, 0.5],
      [rules.basketball, urban ? 1.4 : 0.8, 2],
      [rules.tennis, 1, 1.5],
    ] as const
  ).map(([rule, taste, perHectare]) => {
    // The most is a limit, so it wins from a least that is higher.
    const { most } = rule;
    const least = Math.min(rule.least, most);
    // A throw within the range. A small park gets fewer, but never fewer than the least.
    const wanted = least + rng.int(most - least + 1);
    const count = Math.max(least, Math.min(wanted, Math.ceil(hectares * perHectare)));
    const chance = most === 0 ? 0 : rule.parks < 100 ? rule.parks * taste : 100;
    // Above 0: this park has it. The lower, the further from having it.
    return { count, luck: chance === 0 ? -Infinity : chance - rng.next() * 100 };
  });
  // At least one, and the bigger the park, the more kinds: those that only just missed it.
  const kinds = clamp(Math.ceil(hectares / 4), 1, 3);
  const order = [...sports].sort((a, b) => b.luck - a.luck);
  const [kicks, throws, hoops, nets] = sports.map((s) =>
    s.luck > 0 || (s.luck > -Infinity && order.indexOf(s) < kinds) ? s.count : 0,
  ) as [number, number, number, number];
  const banks = (kind: keyof typeof COURTS, n: number): Item[][] => {
    const out: Item[][] = [];
    for (let left = n; left > 0; left -= 12) {
      const most = Math.min(left, 12);
      out.push([most, Math.ceil(most / 2), 1].map((k) => bank(kind, k)));
    }
    return out;
  };
  const [big, half] = [hectares > 2.4, hectares > 5];
  const track = hectares > 7 && kicks > 0 && rng.next() * 100 < rules.track;
  const diamond = hectares > 3 ? 92 : 62;
  const lists: Item[][][] = [
    Array.from({ length: kicks }, (_, k) => {
      const full = k === 0 ? big : half;
      const [field, main] = [full ? FULL : SMALL, k === 0 && size > 9000];
      const list = [football(field, main), football(field, main, false), football(SMALL, false)];
      return k === 0 && track ? [athletics, ...list] : list;
    }),
    Array.from({ length: throws }, () => [baseball(diamond), baseball(62)]),
    banks("basketball", hoops),
    banks("tennis", nets),
  ];
  // One of each first, so no sport takes all the room.
  const first = urban ? [2, 0, 3, 1] : rng.next() < 0.5 ? [0, 1, 2, 3] : [1, 0, 3, 2];
  const out: Item[][] = [];
  for (let k = 0; lists.some((l) => l.length > k); k++) {
    for (const i of first) {
      const item = lists[i]?.[k];
      if (item) out.push(item);
    }
  }
  return out;
}

/** Lays out a sports park. False when not even one field fits. */
export function laySports(
  out: Extras,
  land: Poly,
  size: number,
  urban: boolean,
  rules: SportRules,
  half: number,
  rng: Rng,
): boolean {
  const wanted = wishes(size, urban, rules, rng);
  if (wanted.length === 0) return false;
  const hectares = size / 10_000;
  const big = size > 9000;
  const room = inset(land, () => (big ? 11 : 3));
  if (room.x.length < 3) return false;
  const tight = tightBox(land);
  // The main path runs the long way.
  const long = tight.u1 - tight.u0 >= tight.v1 - tight.v0;
  const box = long ? tight : extent(land, -tight.uy, tight.ux);
  const radius = big ? clamp(5 + hectares * 1.6, 7, 14) : 0;

  // The same two for every try below.
  const [isLand, isRoom] = [holder(land), holder(room)];
  /** Tries a place for the square and fills the park round it. */
  const attempt = (a: number, b: number): { plan: Plan; score: number } | null => {
    const [cu, cv] = [box.u0 + (box.u1 - box.u0) * a, box.v0 + (box.v1 - box.v0) * b];
    const square = big ? radius + 3 : -FRONT;
    const plan = new Plan(out, land, room, box, cu, cv, square, rng, isLand, isRoom);
    if (!plan.isRoom(...plan.at(0, 0))) return null;
    let used = 0;
    let score = -(Math.abs(a - 0.5) + Math.abs(b - 0.5)) * 0.4;
    wanted.forEach((sizes, i) => {
      if (used > size * (1 - rules.grass) && i > 1) return;
      const k = sizes.findIndex((item) => plan.place(item));
      if (k < 0) return;
      const { r } = plan.placed[plan.placed.length - 1] as Placed;
      used += (r.u1 - r.u0) * (r.v1 - r.v0);
      score += 1 / (1 + k * 0.4) + (i === 0 ? 1 : 0);
    });
    return plan.placed.length > 0 ? { plan, score } : null;
  };
  let best: { plan: Plan; score: number } | null = null;
  for (const b of [0.5, 0.36, 0.64, 0.2, 0.8]) {
    for (const a of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const now = attempt(a, b);
      if (now && (!best || now.score > best.score)) best = now;
    }
  }
  if (!best) return false;
  const p = best.plan;
  const paving = urban ? PATH.paved : PATH.dirt;

  if (big) {
    if (rng.next() * 100 < rules.playground) p.place(playground);
    if (hectares > 2 && rng.next() * 100 < rules.skatepark) p.place(skatepark);
    if (hectares > 2) p.place(parking(hectares > 5 ? 18 : 12, hectares > 8 ? 2 : 1));
    if (hectares > 5) p.place(pond);
    if (hectares > 3.5) p.place(picnic);
    const loop = rounded(pointsOf(inset(land, () => 6)), 22);
    if (loop.length > 10) {
      out.stroke(loop, true, half, paving);
      out.along(loop, true, urban ? 32 : 55, half + 0.9, SPOT.lamp);
      out.along(loop, true, urban ? 60 : 95, half + 1.2, SPOT.bench, 0.3);
    }
    connect(p, half, paving);
    square(p, radius, urban);
  } else {
    // A small park: one path along the front of what is there.
    for (const s of [-1, 1]) p.line([0, 0], [s * reach(p, s, 0), 0], half, paving);
    for (const s of [-1, 1]) p.put("bench", s * 7, -2.6);
    connect(p, half, paving);
  }
  for (const { item, r, turned } of p.placed) item.build(p, r, turned);
  return true;
}

/** The square where the paths meet: a clubhouse with tables, and something to eat. */
function square(p: Plan, r: number, urban: boolean) {
  const { out, rng } = p;
  out.path(circle(...p.at(0, 0), r, 20), PATH.paved);
  p.put(urban ? "fountain" : "tree", 0, 0);
  // Beside the path that crosses, where nothing lies yet.
  const spots = [1, -1].flatMap((s) => [1, -1].map((t): Point => [s * (r + 6), t * (r + 5)]));
  const house = spots.find(
    ([u, v]) =>
      p.free(u, v, 11) && [-11, 11].every((d) => p.isRoom(...p.at(u + d, v + (v > 0 ? 6 : -6)))),
  );
  const side = house && house[1] < 0 ? -1 : 1;
  if (house) {
    const [u, v] = house;
    p.ground({ u0: u - 11, u1: u + 11, v0: v - 6.5, v1: v + 6.5 }, PATH.paved);
    p.put("clubhouse", u, v, side > 0 ? 0 : 2);
  }
  for (let k = 0; k < 5; k++) {
    const u = ((k - 2) / 2.5) * r * 0.8;
    const v = side * r * (0.5 + (k % 2) * 0.16);
    p.put("table", u, v);
    if (rng.next() < 0.6) p.put("parasol", u, v);
  }
  p.put("icecream", -r * 0.6, -side * r * 0.5);
  for (const s of [-1, 1]) {
    p.put("bench", s * r * 0.62, -side * r * 0.5, 1);
    p.put("lamp", s * (r - 1), side * 3.6);
  }
}

/** The main paths, a short one to everything, and rows of trees behind and between them. */
function connect(p: Plan, half: number, paving: number) {
  const big = p.square > 0;
  const { rng } = p;
  if (big) {
    for (const [du, dv, wide] of [
      [1, 0, 2.6],
      [-1, 0, 2.6],
      [0, 1, 1.8],
      [0, -1, 1.8],
    ] as const) {
      const far = reach(p, du, dv);
      p.line([0, 0], [du * far, dv * far], wide, PATH.paved);
      for (let d = 26; d < far - 6; d += 24) {
        p.put("lamp", du * d + dv * 3.3, dv * d + du * 3.3, du === 0 ? 1 : 0);
        if (dv === 0 && rng.next() < 0.5) p.put("bench", du * (d + 9), 3.6);
      }
    }
  }
  const row = (u: number, v: number) => {
    if (p.free(u, v, 2) && p.isRoom(...p.at(u, v))) p.put("tree", u, v);
  };
  for (const { r } of p.placed) {
    const s = sideOf(r);
    const near = s > 0 ? r.v0 : -r.v1;
    const far = s > 0 ? r.v1 : r.v0;
    const [u] = middleOf(r);
    // A thing in a second row gets a path along its front, to the path that crosses.
    if (near > FRONT + 1) {
      const v = s * (near - GAP / 2);
      p.line([0, v], [u, v], half * 0.7, paving);
      p.line([u, v], [u, s * (near + 0.4)], half * 0.7, paving);
    } else p.line([u, 0], [u, s * (FRONT + 0.4)], half * 0.8, big ? PATH.paved : paving);
    // Trees that keep the balls in.
    for (let a = r.u0 + 4; a < r.u1 - 2; a += 9.5) row(a, far + s * 3.4);
    const edge = r.u0 > 0 ? r.u1 + 3.5 : r.u0 - 3.5;
    for (let b = r.v0 + 5; b < r.v1 - 3; b += 9.5) if (Math.abs(b) > FRONT + 2) row(edge, b);
  }
}
