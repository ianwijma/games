/**
 * The decks that somebody can walk on (feedback 211 and 330): the container ship, the Tax Haven, the ferry and the barge. Each has a
 * plan in metres of its own: `a` along it to the bow, `b` to the right. The pictures in `features/ships/draw-hull.ts`,
 * `draw/yachts.ts` and `draw/rounds.ts` follow the same plans. How such a plan lies on the map: see `vessel.ts`. No screen.
 */
import { type Vehicle, vehicleOf } from "../drive/vehicles";

const { abs, atan2, hypot, max, min, sign, sqrt } = Math;

/** Something straight that stands on a deck. */
export interface Slab {
  a: number;
  b: number;
  long: number;
  wide: number;
  /** Which way it lies, in radians. */
  turn: number;
}
export interface Plan {
  long: number;
  wide: number;
  /** Metres from the water to what you stand on. */
  deck: number;
  /** Where that begins and ends, along the boat. */
  from: number;
  to: number;
  /** Half of how wide it is there. */
  half: (a: number) => number;
  /** Cabins and cargo. What stands on a container ship is another one for each: see `stacksOf`. */
  solid: readonly Slab[];
  /** What keeps you from falling off. */
  rails: readonly Slab[];
  /** Where somebody stands who takes the wheel. */
  helm: { a: number; b: number };
  /** Only here you get on. Null: anywhere along its side, because the deck is low. */
  ladder: { a: number; open: number } | null;
  /** Metres that something flat on the deck is higher than the rest of it: a helipad. For the picture only. */
  bump: (a: number, b: number) => number;
}

const box = (a0: number, a1: number, half: number, b = 0): Slab => ({
  ...{ a: (a0 + a1) / 2, b, long: a1 - a0, wide: half * 2, turn: 0 },
});
/** A railing round a deck, in so many straight pieces on every side. `in_`: metres from the edge. */
function railing({ from, to, half }: Pick<Plan, "from" | "to" | "half">, bends: number): Slab[] {
  const [thin, inside] = [0.16, 0.1];
  const out: Slab[] = [];
  // As long as its sides are straight one piece is enough.
  let straight = from;
  while (straight < to && abs(half(straight + 0.5) - half(from)) < 0.02) straight += 0.5;
  const bend = (_: unknown, k: number) => straight + ((to - straight) * k) / bends;
  const marks = [from, ...Array.from({ length: bends + 1 }, bend)];
  for (const side of [-1, 1]) {
    for (let k = 0; k + 1 < marks.length; k++) {
      const [p, q] = [marks[k] as number, marks[k + 1] as number];
      if (q - p < 0.1) continue;
      const [bp, bq] = [side * (half(p) - inside), side * (half(q) - inside)];
      const turn = atan2(bq - bp, q - p);
      const long = hypot(q - p, bq - bp) + 0.2;
      out.push({ a: (p + q) / 2, b: (bp + bq) / 2, long, wide: thin, turn });
    }
  }
  for (const end of [from + inside, to - inside]) {
    out.push({ a: end, b: 0, long: thin, wide: half(end) * 2, turn: 0 });
  }
  return out;
}
/** The hull of a yacht, as `sleek` draws it, and of a working boat, as `hull` does. */
const yacht = (long: number, wide: number) => (a: number) => {
  const [l, from] = [long / 2, long * 0.06];
  if (abs(a) > l) return 0;
  const t = max(0, (a - from) / (l - from));
  return (wide / 2) * (1 - t ** 2.1);
};
const working = (long: number, wide: number) => (a: number) => {
  const l = long / 2;
  if (abs(a) > l) return 0;
  const t = max(0, (a / l - 0.45) / 0.55);
  // Its bow is drawn in six steps, and nobody may stand outside of those.
  const step = min(1, t + min(t, 0.13));
  return (wide / 2) * sqrt(1 - step * step * 0.94);
};
/** What is different for each of them. */
type Own = Pick<Plan, "deck" | "from" | "to" | "half" | "solid" | "helm"> & { bump?: Plan["bump"] };
function planned(name: string, more: (long: number, wide: number) => Own): Plan {
  const { long, wide } = vehicleOf(name);
  const own = more(long, wide);
  return { long, wide, ladder: null, bump: () => 0, ...own, rails: railing(own, 6) };
}

const PLANS: Readonly<Record<string, Plan>> = {
  "tax-haven": planned("tax-haven", (long, wide) => ({
    ...{ deck: 3.66, from: -29, to: 25.5, half: yacht(long, wide) },
    // The cabins, and the pool: nobody swims in that.
    solid: [
      // A bit less wide than they look, or nobody gets past them.
      ...[box(-18.6, 9, wide / 2 - 1.35), box(9, 10.1, (wide / 2 - 1) * 0.72)],
      box(-26.4, -20.6, 2.4),
    ],
    helm: { a: 11.2, b: 0 },
    bump: (a, b) => (hypot(a - 17.6, b) < 3.7 ? 0.5 : max(0, a - 3.5) * 0.012),
  })),
  ferrywell: planned("ferrywell", (long, wide) => ({
    ...{ deck: 2.65, from: -16.8, to: 16.4, half: working(long, wide) },
    solid: [
      box(8, 13, 2.4),
      // The cars on it.
      ...[-15.6, -10.6, -5.6, -0.6].flatMap((a) => [
        box(a, a + 4, 0.9, -2.2),
        box(a, a + 4, 0.9, 2.2),
      ]),
    ],
    helm: { a: 13.9, b: 0 },
  })),
  "dead-weight": planned("dead-weight", (long, wide) => ({
    ...{ deck: 1.7, from: -18.8, to: 18.2, half: working(long, wide) },
    solid: [box(-17.6, -13, 2.6), box(-10.4, 13.2, 2)],
    helm: { a: -11.7, b: 0 },
  })),
};
/**
 * The ferry with a timetable (rows 493 to 496). Both ends are the same, and open: a gate closes them at sea. Three lanes for cars in the
 * middle, a strip for passengers along both sides behind a railing, and the wheelhouse on one of those, so it hides nobody.
 */
export const LANES = {
  /** The middle of each lane, half of how wide the three are together, and how far they go to both ends. */
  at: [-3.3, 0, 3.3],
  half: 5.1,
  end: 30,
  /** Metres of a place for one car, and how many there are in a lane. */
  place: 6.4,
  many: 9,
} as const;
/** The gate across one end of it: 1 is the end of the second landing. */
export const gateAt = (end: 1 | -1): Slab => ({
  ...{ a: end * 30.7, b: 0, long: 0.3, wide: 17, turn: 0 },
});
function ferryPlan(): Plan {
  const { long, wide } = vehicleOf("godmother");
  const [to, side, inside] = [long / 2, wide / 2 - 0.12, LANES.half + 0.1];
  const bar = (a0: number, a1: number, b: number): Slab => ({
    ...{ a: (a0 + a1) / 2, b, long: a1 - a0, wide: 0.16, turn: 0 },
  });
  // The way from the strips to the cars: in the middle, and at both ends.
  const inner = [-1, 1].flatMap((s) => [bar(-27, -3, s * inside), bar(3, 27, s * inside)]);
  return {
    ...{ long, wide, deck: 1.2, from: -to, to, ladder: null, bump: () => 0 },
    half: (a) => (abs(a) > to ? 0 : wide / 2),
    // The wheelhouse, and the benches back to back along the railing.
    solid: [
      box(-4, 4, 0.85, 7.55),
      ...[-22, -14, 10, 18].map((a) => box(a, a + 5, 0.35, 7.6)),
      ...[-22, -14, -5, 4, 12, 20].map((a) => box(a, a + 5, 0.35, -7.6)),
    ],
    rails: [bar(-to, to, -side), bar(-to, to, side), ...inner],
    helm: { a: 0, b: 6 },
  };
}
const FERRY = ferryPlan();

/** The deck of this one. Null: nobody walks on it. The container ship has its own: see `vessel.ts`. */
export const planOf = ({ name }: Pick<Vehicle, "name">): Plan | null =>
  name === "godmother" ? FERRY : (PLANS[name] ?? null);

/** Metres from its side that somebody can still step over to it, and how far inside they come down. */
const [STEPS_OVER, INSIDE] = [2.6, 0.62] as const;
/** The spot on its deck for who stands or swims there, in its own metres. Null: too far, or they are on it already. */
export function boards(plan: Plan, a: number, b: number): { a: number; b: number } | null {
  const { from, to, half } = plan;
  const side = sign(b) || 1;
  const at = min(to - 1.2, max(from + INSIDE, a));
  const wide = half(at);
  const off = hypot(a - min(to, max(from, a)), max(0, abs(b) - wide));
  if (off < 0.05 || off > STEPS_OVER) return null;
  return { a: at, b: side * min(abs(b), max(0, wide - INSIDE)) };
}
