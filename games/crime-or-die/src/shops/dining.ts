/**
 * Tables in places where you eat, the way real ones have them: see research 42. A burger place has booths
 * along the walls and plain tables in tidy rows. Fine dining has few tables with linen, far apart. Where you
 * mostly take it with you there is a bar at the window and a table or two. This comes after everything else
 * in the shop, so the tables take the floor that is left, and never the way to the till.
 */
import type { Rng } from "../map/index";
import type { Fixture, ShopKind, ThingName } from "./kinds";
import { THING_SIZE } from "./kinds";
import type { Grid, Stand, Turn } from "./layout";

export interface Dining {
  /** In the middle of the room, and along the walls. */
  table: ThingName;
  wall?: ThingName;
  /** Which part of the places for a table has one. */
  full: number;
  /** Half metres between two tables: across the room, and from the door to the back. */
  gap: readonly [number, number];
  /** A bar at the window for who eats alone. */
  window?: boolean;
  /** No more than so many tables. */
  most?: number;
}
const STYLES = {
  /** You take it with you. */
  away: { table: "cafe", full: 0.8, gap: [2, 1], window: true, most: 4 },
  /** Trays, booths, bright light. */
  fast: { table: "cafe", wall: "booth", full: 0.9, gap: [2, 1], window: true },
  /** An ordinary place with a waiter. */
  casual: { table: "cafe", wall: "cafe", full: 0.88, gap: [2, 1] },
  /** Linen and candles, close together. */
  cosy: { table: "linen", wall: "linen", full: 0.85, gap: [2, 1] },
  /** Room between the tables: that is what you pay for. */
  fine: { table: "linen", full: 0.92, gap: [4, 3] },
  /** Long tables you share. */
  hall: { table: "longtable", full: 1, gap: [2, 2] },
  /** A fire in every table. */
  grill: { table: "grilltable", wall: "grilltable", full: 0.88, gap: [2, 1] },
} as const satisfies Record<string, Dining>;
export type DiningStyle = keyof typeof STYLES;

const BY_STYLE: Record<DiningStyle, string> = {
  away:
    "bakery hotbread dreggs cinnabonded duckindonuts icecream baskinrobbery bubbletea spuds deli " +
    "pies fleebo coffee jointaccount highcourt potluck banhmi milkbar wokrobbers",
  fast:
    "burger mcfelon burglarking chicken crimefried seoul tacocell chipilfer wraps shankway pancakes " +
    "diner wafflehouse threat salads periperi charcoal oportunist",
  casual:
    "cafe starcrooks brunch greasy pizza pizzaheist dominoffs pizzeria noodles pandaescapes wagamugger " +
    "pho laksa fishchips kebab dumplings curry naan taqueria taverna sushi thai hummus nasi roti " +
    "beanframed roasts buffet smokehouse shellfish broiler vandal",
  cosy: "pasta injera fondue",
  fine: "menace",
  hall: "",
  grill: "grilling",
};
const known = new Map<string, DiningStyle>(
  (Object.entries(BY_STYLE) as [DiningStyle, string][]).flatMap(([style, ids]) =>
    ids
      .split(" ")
      .filter(Boolean)
      .map((id) => [id, style] as const),
  ),
);
/** How its tables stand, or null for a shop without a dining room, or with one of its own making. */
export const diningOf = (kind: Pick<ShopKind, "id" | "dining">): Dining | null => {
  const style = kind.dining ?? known.get(kind.id);
  return style ? STYLES[style] : null;
};
/** Metres: the kitchen and the room behind it are small, or there is no floor left for the tables. */
export const KITCHEN = { staff: 1.8, oven: 3.5, back: 2.5 } as const;
/** With a dining room a shop is deeper than one where you only stand in line. */
export function withDining(kind: ShopKind): ShopKind {
  const plan = kind.belt ? null : diningOf(kind);
  if (!plan || plan.most) return kind;
  const [least, most] = kind.deep;
  return { ...kind, deep: [Math.max(11, least), Math.max(17, most) + 3] };
}
/** These are tables: with a dining room the list of the shop does not put them down as well. */
export const DINING_TABLES = new Set<ThingName>(["cafe", "linen", "grilltable", "booth"]);

/** Where people sit at a table, from its middle, with the table before them. */
const SEATS: Partial<Record<ThingName, readonly (readonly [a: number, b: number])[]>> = {
  cafe: [
    [0, -0.68],
    [0, 0.68],
  ],
  linen: [
    [0.81, 0.25],
    [-0.25, 0.81],
    [-0.81, -0.25],
    [0.25, -0.81],
  ],
  booth: [
    [-0.7, -0.4],
    [-0.7, 0.4],
    [0.7, -0.4],
    [0.7, 0.4],
  ],
  grilltable: [
    [-0.35, -0.75],
    [0.35, -0.75],
    [-0.35, 0.75],
    [0.35, 0.75],
  ],
  longtable: [
    [-1.4, -0.55],
    [-0.5, -0.55],
    [0.5, -0.55],
    [1.4, -0.55],
    [-1.4, 0.55],
    [-0.5, 0.55],
    [0.5, 0.55],
    [1.4, 0.55],
  ],
};

interface Maker {
  grid: Grid;
  rng: Rng;
  try(
    f: Fixture,
    i: number,
    j: number,
    turn: Turn,
    clear: { front: number; round: number },
  ): boolean;
}
const CELL = 0.5;
/** What a cell says that is kept free to walk: see `layout.ts`. */
const WAY = 2;
/** The strip inside the door, in cells, and how much of the seats is taken, and by how many at most. */
const [ENTRY, TAKEN, MOST] = [2, 0.4, 26];

/** Puts the tables on the floor between the window and row `end`. Gives back who sits at them. */
export function dine(f: Maker, plan: Dining, end: number): Stand[] {
  const { grid, rng } = f;
  const guests: Stand[] = [];
  let tables = 0;
  const most = plan.most ?? 99;
  const put = (
    thing: ThingName,
    i: number,
    j: number,
    turn: Turn,
    front: number,
    round: number,
  ) => {
    if (tables >= most || rng.next() > plan.full) return false;
    if (!f.try({ thing, rule: "island" }, i, j, turn, { front, round })) return false;
    tables++;
    const [long, deep] = THING_SIZE[thing];
    const [w, d] = turn % 2 === 0 ? [long, deep] : [deep, long];
    const [a, b] = [grid.a0 + i * CELL + w / 2, grid.b0 + j * CELL + d / 2];
    for (const [p, q] of SEATS[thing] ?? []) {
      if (guests.length >= MOST || rng.next() > TAKEN) continue;
      const [x, y] = turn % 2 === 0 ? [p, q] : [q, p];
      const far = Math.hypot(x, y) || 1;
      // Not with their back in the way to the till: two of those, and nobody gets through.
      const [ba, bb] = [a + x + (x / far) * 0.6, b + y + (y / far) * 0.6];
      if (grid.at(grid.col(ba), grid.row(bb)) === WAY) continue;
      guests.push({ a: a + x, b: b + y, da: -x / far, db: -y / far });
    }
    return true;
  };
  const cells = (t: ThingName, turn: Turn): [number, number] => {
    const [long, deep] = THING_SIZE[t];
    const [n, m] = [Math.round(long / CELL), Math.round(deep / CELL)];
    return turn % 2 === 0 ? [n, m] : [m, n];
  };

  if (plan.window) {
    // Low enough to look out over, with the stools on the side of the room.
    const [n, m] = cells("highbar", 2);
    let bars = 0;
    for (let i = 1; i + n < grid.cols && bars < 2; i++) {
      if (f.try({ thing: "highbar", rule: "wall" }, i, 0, 2, { front: 1, round: 0 })) {
        bars++;
        i += n;
      }
    }
    if (m > ENTRY + 2) return guests;
  }
  let [i0, i1] = [1, grid.cols - 1];
  if (plan.wall && grid.cols > 16) {
    // A booth is open to the room at its short side, so it stands along the wall as it is.
    const [n, m] = cells(plan.wall, 0);
    for (const i of [0, grid.cols - n]) {
      for (let j = ENTRY + 1; j + m <= end; ) j += put(plan.wall, i, j, 0, 0, 0) ? m : 1;
    }
    [i0, i1] = [n + 2, grid.cols - n - 2];
  }
  // Long tables point at the counter, so the line runs between them.
  const turn: Turn = plan.table === "longtable" ? 1 : 0;
  const [n, m] = cells(plan.table, turn);
  const [across, along] = plan.gap;
  const count = Math.max(1, Math.floor((i1 - i0 + across) / (n + across)));
  const left = i0 + Math.max(0, Math.floor((i1 - i0 - (count * (n + across) - across)) / 2));
  // Row after row. Where the way to the till crosses, a table moves up beside it.
  for (let j = ENTRY + 1; j + m <= end; ) {
    let any = false;
    for (let i = left; i + n <= i1; ) {
      const free = grid.all(i, j, i + n, j + m, (c) => c === 0);
      // A place that stays empty is still a place: nothing else moves into it.
      if (free && put(plan.table, i, j, turn, 0, Math.min(2, along))) any = true;
      i += free ? n + across : 1;
    }
    j += any ? m + along : 1;
  }
  return guests;
}
