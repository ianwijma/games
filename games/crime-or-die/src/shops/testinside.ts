/**
 * A shop of paper, for the tests of who is in one: a floor plan that a test makes up, so somebody can stand exactly so many metres from
 * what happens. **Only the plan is made up.** Who is in there, the grid they walk on, the walls they look past and the dice are those of
 * the game.
 *
 * It is long, because a shot is heard from 70 metres. The front is at `b: 0` and the clock stands still, so no customer comes or goes by
 * themselves: see `NOW`.
 */
import { FOLK, lookOf } from "../people/folk";
import type { Look } from "../people/look";
import { SOLID } from "./cells";
import { type Pose, Round } from "./duty";
import { Grid } from "./grid";
import { Inside } from "./inside";
import type { JobName } from "./jobs";
import type { ShopKind } from "./kind";
import type { Duty, Foe, Person } from "./person";
import type { Halls, Room } from "./room";
import type { Crew } from "./roomparts";
import type { Placed, Point, Rect, Side, Stand } from "./spots";
import type { Unit } from "./unit";
import { busyAt, PLACES, visitAt } from "./visits";

export const [WIDE, DEEP] = [90, 16];
/** Where the back room begins, the middle of the door to it, and the middle of the front door. */
export const [SPLIT, INNER, DOOR] = [12.3, 4, 20];
/** One step, as a number without a rest: so many of them are exactly a second. */
export const STEP = 1 / 16;
export const HOUR = 14;
const SEED = 77;

export interface Plan {
  /** How many customers walk round, and how many work at a till. */
  guests?: number;
  staff?: number;
  /** Guards of a casino. */
  guards?: number;
  /** A building with a hall, as a bank is: no back room, and guards of a bank. */
  hall?: { guards?: number; posts?: number; crew?: Crew[]; more?: Partial<Halls> };
  /** It is a hospital: who works there gets away from a gun too. */
  hospital?: boolean;
  /** Walls in the middle of it. And what stands there, as a shelf: nobody walks through it, and everybody looks over it. */
  walls?: Side[];
  shelves?: Rect[];
  /** Things that can break. The grid does not know them. */
  things?: Placed[];
  /** What is broken in the city, by name. */
  taken?: Set<string>;
}
/** From the front to the back at so many metres from the left. Nobody gets past it. */
export const across = (a: number, glass?: string): Side => ({
  ...{ a0: a, a1: a + 0.3, b0: 0, b1: DEEP },
  ...(glass !== undefined && { glass }),
});
/** Something that stands there, two metres long and one deep. */
export const thing = (what: Placed["thing"], a: number, b: number): Placed => ({
  ...{ thing: what, turn: 0, high: 1, dice: 0, tone: undefined, behind: false },
  ...{ a0: a - 1, a1: a + 1, b0: b - 0.5, b1: b + 0.5 },
});
/** The four walls of a small closet round a spot. */
export const closet = ({ a, b }: Point): Side[] => [
  { a0: a - 1.5, a1: a + 1.5, b0: b - 1.5, b1: b - 1.2 },
  { a0: a - 1.5, a1: a + 1.5, b0: b + 1.2, b1: b + 1.5 },
  { a0: a - 1.5, a1: a - 1.2, b0: b - 1.5, b1: b + 1.5 },
  { a0: a + 1.2, a1: a + 1.5, b0: b - 1.5, b1: b + 1.5 },
];

const spot = (a: number, b: number): Stand => ({ a, b, da: 0, db: 1 });
const SPOTS = [spot(10, 3.3), spot(30, 8.3), spot(60, 3.3), spot(80, 8.3)];

function kindOf({ guests = 0, staff = 0 }: Plan): ShopKind {
  const many = Math.max(0, (guests - 0.5) / PLACES);
  return {
    ...{ id: "paper", goods: [], guests: [many, many], staff: [staff, staff] },
    colours: [
      [200, 60, 50],
      [250, 250, 250],
    ],
  } as unknown as ShopKind;
}

function roomOf(kind: ShopKind, plan: Plan): Room {
  const { hall, staff = 0, guards = 0, walls = [], shelves = [], things = [] } = plan;
  const split = hall ? DEEP : SPLIT;
  const grid = new Grid(WIDE, DEEP);
  const outer: Side[] = [
    { a0: 0, a1: DOOR - 1, b0: 0, b1: 0.3, glass: "0" },
    { a0: DOOR + 1, a1: WIDE, b0: 0, b1: 0.3 },
    { a0: 0, a1: 0.3, b0: 0, b1: DEEP },
    { a0: WIDE - 0.3, a1: WIDE, b0: 0, b1: DEEP },
    { a0: 0, a1: WIDE, b0: DEEP - 0.3, b1: DEEP },
  ];
  const back: Side[] = hall
    ? []
    : [
        { a0: 0, a1: INNER - 0.75, b0: split, b1: split + 0.3 },
        { a0: INNER + 0.75, a1: WIDE, b0: split, b1: split + 0.3 },
      ];
  for (const r of [...back, ...walls, ...shelves]) {
    const [i0, j0] = [grid.col(r.a0 + 0.01), grid.row(r.b0 + 0.01)];
    grid.fill(i0, j0, grid.col(r.a1 - 0.01) + 1, grid.row(r.b1 - 0.01) + 1, SOLID);
  }
  const posts = (many: number, b: number) => Array.from({ length: many }, (_, k) => spot(2 + k, b));
  const tills = posts(staff, 10.3).map((serve) => {
    const { a, b } = serve;
    const box: Rect = { a0: a - 0.4, a1: a + 0.4, b0: b - 1, b1: b - 0.5 };
    return { ...box, serve, pay: { a, b: b - 1.5, da: 0, db: 1 } };
  });
  return {
    ...{ kind, wide: WIDE, deep: DEEP, door: DOOR, half: 1, split, inner: INNER, grid, tills },
    ...{ walls: [...outer, ...back, ...walls], counters: [], things, spots: SPOTS },
    tables: { rugs: [], dealers: [], players: [], guards: posts(guards, 2.3) },
    ...(hall && {
      halls: {
        ...{ stalls: [], lifts: [], dark: [], things: [], outer: 5, crew: hall.crew ?? [] },
        exits: [{ a: DOOR, b: 0, da: 0, db: -1, half: 1 }],
        ...{ guards: posts(hall.guards ?? 0, 4.3), posts: posts(hall.posts ?? 0, 6.3) },
        ...hall.more,
      },
    }),
  } as Room;
}

const clocks = new WeakMap<Inside, number>();
/** A moment at which there is somebody at every place for a customer. It stays that moment. */
function nowOf({ unit, people }: Inside): number {
  const busy = busyAt(unit.kind, HOUR);
  const slots = people.flatMap(({ place }) => (place ? [place.slot] : []));
  for (let t = 1000; t < 1e6; t += 10) {
    if (slots.every((slot) => visitAt(unit.seed, slot, t, busy).here)) return t;
  }
  throw new Error("They are never all there");
}

/** Opens it, with everybody in there where the plan puts them. */
export function paperShop(plan: Plan = {}): Inside {
  const kind = kindOf(plan);
  const at = { x: 100, y: 200, ux: 0.6, uy: -0.8, wide: WIDE, deep: DEEP, seed: SEED };
  const mall = plan.hospital && { level: 0, civic: { site: { what: "hospital" } } };
  const unit = { key: "0:1", kind, ...at, ...(mall && { mall }) } as unknown as Unit;
  const s = new Inside(unit, roomOf(kind, plan), plan.taken);
  clocks.set(s, nowOf(s));
  run(s, STEP);
  return s;
}
export const nowIn = (s: Inside): number => clocks.get(s) as number;
/** Lets it run for so many seconds, step by step. `hero`: where whoever plays is. */
export function run(s: Inside, seconds: number, each?: (t: number) => void, hero?: Point) {
  const many = Math.round(seconds / STEP);
  for (let k = 1; k <= many; k++) {
    s.step(STEP, hero ?? null, nowIn(s), HOUR);
    each?.(k * STEP);
  }
}

// --- Who is there ---

const PLAIN = FOLK.filter((k) => k.item === "none" && !k.runs && k.group === 1 && !k.rain);
/** Somebody who is like that. */
export function lookLike(isSo: (look: Look) => boolean, kinds = PLAIN): Look {
  for (let k = 0; k < 20_000; k++) {
    const look = lookOf(kinds[k % kinds.length] as (typeof kinds)[number], k * 7919);
    if (isSo(look)) return look;
  }
  throw new Error("Nobody is like that");
}
export const CANE = FOLK.filter((k) => k.name === "cane");

/** Puts them on that spot, where they stay by themselves. Who works there belongs there from now on. */
export function put(p: Person, a: number, b: number, look = p.look): Person {
  const goal = spot(a, b);
  Object.assign(p, { ...goal, goal, look, path: [], wait: 1e9, v: 0, steps: 0, rush: 0 });
  if (p.post) p.post = goal;
  return p;
}
/**
 * Somebody who works there, or only waits, and always stands on that spot. `from`: where they come in. Without hours they are always
 * there, and with `[]` only when somebody calls them.
 */
export function works(
  job: JobName,
  a: number,
  b: number,
  more: Partial<Crew> & { pose?: Pose } = {},
): Crew {
  const { pose = "stand", ...own } = more;
  const stop = { ...spot(a, b), pose, secs: 50 };
  const look = lookLike(() => true);
  const way = (_: Point, to: Point) => [to];
  const round = new Round([stop], way, 0);
  return {
    ...{ who: job, works: true, round, when: undefined, stares: null },
    ...{ from: { a: DOOR, b: 0 }, look: () => look, ...own },
  };
}
export type Worker = Person & { duty: Duty };
/** Those of one sort, in the order of the shop. */
export const who = {
  guests: (s: Inside) => s.people.filter((p) => p.place),
  staff: (s: Inside) => s.people.filter((p) => p.post && !p.guard),
  guards: (s: Inside) => s.people.filter((p) => p.guard),
  crew: (s: Inside) => s.people.filter((p): p is Worker => p.duty !== undefined),
};

/** Somebody who plays. A test moves them, and gives them something else in their hands. */
export const foe = (at: Point | null, threat = 0): Foe & { at: Point | null; threat: number } => {
  const own = { at, threat, mine: true, spot: () => own.at };
  return own;
};
/** Goes on with their day. */
export const isCalm = (p: Person): boolean =>
  !p.nerve && !p.scare && p.rush === 0 && p.hides === undefined && !p.exit;
