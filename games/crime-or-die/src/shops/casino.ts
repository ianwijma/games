/**
 * The floor of a casino, the way real ones are laid out: see research 41. Slots in short banks come first,
 * behind them the tables stand in pits: two rows with their backs to each other and the dealers in between.
 * A big one has a round bar in the middle, a poker corner and a salon for high stakes. The rest of the shop
 * is made in `layout.ts`: the cage at the back, slots along the walls, and the way to all of it.
 */
import type { Rng } from "../map/index";
import type { Fixture, Rgb, ThingName } from "./kinds";
import { THING_SIZE } from "./kinds";
import type { Grid, Rect, Stand, Turn } from "./layout";

export interface CasinoFloor {
  /** What the pits are filled with. One that is in here twice comes twice as often. */
  tables: readonly ThingName[];
  /** Of these there is at least one, when there is room for it (feedback 332). */
  every?: readonly ThingName[];
  machine: ThingName;
  /** What else stands between the pits, when there is room for it. */
  also: readonly ("bar" | "poker" | "salon" | "ring" | "race")[];
  /** The carpet below a pit, and below the salon. */
  rug: Rgb;
}
export interface Rug extends Rect {
  colour: Rgb;
}
/** What the plan adds to a room besides the things. */
export interface Tables {
  rugs: Rug[];
  /** Behind every table that is open, and who plays at it. */
  dealers: Stand[];
  players: Stand[];
  /** Who guards the place: see `nerves.ts`. */
  guards?: Stand[];
}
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
const CLEAR = { front: 0, round: 0 };
/** In cells of half a metre: how deep a pit and a bank of slots are, and the way between two of them. */
const [PIT, BANK, AISLE] = [12, 6, 4];
/** So wide is a pit with a table of every game in it, and below this one they do not fit in there at all. */
const [FULL, SHORT] = [25, 22];
/** The strip at the door, and before the cage, where nothing stands. */
const [ENTRY, CAGE] = [5, 4];
const SALON: Rgb = [70, 34, 92];
/** How many tables are open. */
const OPEN = 0.8;

const cells = (t: ThingName): [number, number] => {
  const [long, deep] = THING_SIZE[t];
  return [Math.round(long / CELL), Math.round(deep / CELL)];
};

/** From so many square metres on a casino has a second guard, and two more before the cage. */
const [TWO_GUARDS, FOUR_GUARDS] = [130, 420];
/**
 * Where the guards of a casino stand (decision 562): on both sides of the door, and in a big one also before the cage, where they
 * see the whole floor. `half`: half the door. `end`: the row where the cage begins.
 */
export function guardPosts(grid: Grid, door: number, half: number, end: number): Stand[] {
  const floor = grid.cols * end * CELL * CELL;
  const isFree = (i: number, j: number) => grid.all(i - 1, j - 1, i + 2, j + 2, (c) => c !== 1);
  /** The first free spot in this row, looking from one column on, the way of `step`. */
  const find = (i: number, j: number, step: number): number | null => {
    for (let k = 0; k < grid.cols; k++) if (isFree(i + step * k, j)) return i + step * k;
    return null;
  };
  const out: Stand[] = [];
  const stand = (i: number | null, j: number, db: 1 | -1) => {
    if (i !== null) out.push({ a: grid.a(i), b: grid.b(j), da: 0, db });
  };
  stand(find(grid.col(door + half + 0.8), 1, 1), 1, 1);
  if (floor > TWO_GUARDS) stand(find(grid.col(door - half - 0.8), 1, -1), 1, 1);
  if (floor > FOUR_GUARDS) {
    const middle = Math.floor(grid.cols / 2);
    stand(find(middle + 5, end - 2, 1), end - 2, -1);
    stand(find(middle - 5, end - 2, -1), end - 2, -1);
  }
  return out;
}

/** Furnishes the floor from the door, so many metres along the street, to row `end`, where the cage begins. */
export function casinoFloor(f: Maker, plan: CasinoFloor, door: number, end: number): Tables {
  const { grid, rng } = f;
  const out: Tables = { rugs: [], dealers: [], players: [] };
  const a = (i: number) => grid.a0 + i * CELL;
  const b = (j: number) => grid.b0 + j * CELL;
  /** How many there are of each so far. */
  const there = new Map<ThingName, number>();
  const put = (thing: ThingName, i: number, j: number, turn: Turn) => {
    const stands = f.try({ thing, rule: "island" }, i, j, turn, CLEAR);
    if (stands) there.set(thing, (there.get(thing) ?? 0) + 1);
    return stands;
  };
  // Along both walls stand slots, with room to walk.
  const every = plan.every ?? [];
  const narrow = grid.cols < (every.length > 0 ? 38 : 30);
  const side = narrow ? 5 : 7;
  const [i0, i1] = [side, grid.cols - side];
  // One pit of such a narrow house has no room for every game. There a row of tables stands before it instead of slots.
  const short = every.length > 0 && i1 - i0 < SHORT;
  if (narrow && every.length > 0) {
    // Both ways along the pit take the place of the money wheel. So it stands beside the window, away from the door.
    const left = grid.col(door) > grid.cols / 2;
    const [, m] = cells("moneywheel");
    put("moneywheel", left ? 0 : grid.cols - m, 0, left ? 1 : 3);
  }

  /** A row of tables. `up`: the players sit on the side of the street. Gives back how wide it became. */
  const row = (tables: readonly ThingName[], i: number, j: number, up: boolean) => {
    let at = i;
    for (const t of tables) {
      const [n, m] = cells(t);
      if (put(t, at, up ? j + 4 - m : j, up ? 0 : 2) && rng.next() < OPEN) {
        const way = up ? 1 : -1;
        out.dealers.push({ a: a(at + n / 2), b: b(up ? j + 4 : j) + way * 0.35, da: 0, db: -way });
        const seats = [0.2, 0.42, 0.62, 0.82].filter(() => rng.next() < 0.55);
        const edge = b(up ? j + 4 - m : j + m) + way * 0.3;
        for (const s of seats) out.players.push({ a: a(at + n * s), b: edge, da: 0, db: way });
      }
      at += n + 1;
    }
  };
  /**
   * As many tables as fit in so many cells. First those of `every` that are not there yet, nor in the row `beside` it. Then a
   * second one of each, and after that what this house is known for.
   */
  const fill = (
    from: readonly ThingName[],
    room: number,
    every: readonly ThingName[],
    beside: readonly ThingName[] = [],
  ): ThingName[] => {
    const list: ThingName[] = [];
    let left = room + 1;
    for (let k = 0; k < 12; k++) {
      const fit = (t: ThingName) => cells(t)[0] + 1 <= left;
      const many = (t: ThingName) =>
        (there.get(t) ?? 0) + [...beside, ...list].filter((o) => o === t).length;
      const due = [1, 2].map((least) => every.filter((t) => fit(t) && many(t) < least));
      // One table more in a narrow house takes the wall from the slots: then the way to the till fills the aisle beside it.
      const some = short ? due.slice(0, 1) : [...due, from.filter(fit)];
      const fits = some.find((list) => list.length > 0);
      if (!fits) break;
      // In a short row they go in the order of the list, because that is how all of them fit.
      const next = fits === due[0] && room < FULL ? 0 : rng.int(fits.length);
      const t = fits[next] as ThingName;
      list.push(t);
      left -= cells(t)[0] + 1;
    }
    return list;
  };
  const longOf = (list: readonly ThingName[]) =>
    list.reduce((sum, t) => sum + cells(t)[0] + 1, 0) - 1;
  const pit = (
    i: number,
    j: number,
    room: number,
    from: readonly ThingName[],
    rug: Rgb,
    must = every,
  ) => {
    // The ropes stand at both ends. In a narrow house they stand on the way along it.
    const long = must.length > 0 && room < FULL ? room : room - 2;
    const near = fill(from, long, must);
    const far = fill(from, long, must, near);
    const wide = Math.max(longOf(near), longOf(far));
    const start = i + Math.floor((room - wide) / 2);
    out.rugs.push({
      a0: a(start) - 0.5,
      a1: a(start + wide) + 0.5,
      b0: b(j) - 0.4,
      b1: b(j + PIT) + 0.4,
      colour: rug,
    });
    row(near, start + Math.floor((wide - longOf(near)) / 2), j, true);
    row(far, start + Math.floor((wide - longOf(far)) / 2), j + 8, false);
    // The boss watches from the middle. A rope closes both ends.
    put("podium", start + Math.floor(wide / 2) - 1, j + 5, 0);
    out.dealers.push({ a: a(start + Math.floor(wide / 2) + 2), b: b(j + 6), da: 0, db: -1 });
    put("pitrope", start - 1, j + 4, 1);
    put("pitrope", start + wide, j + 4, 3);
  };
  const poker = (i: number, j: number, wide: number) => {
    const [n] = cells("poker");
    const across = Math.max(1, Math.floor((wide + 2) / (n + 2)));
    const start = i + Math.floor((wide - (across * (n + 2) - 2)) / 2);
    for (let k = 0; k < across; k++) {
      for (const down of [0, 8]) {
        const at = start + k * (n + 2);
        if (!put("poker", at, j + down, down ? 2 : 0) || rng.next() > OPEN) continue;
        const [mid, high] = [at + n / 2, j + down + 2];
        out.dealers.push({ a: a(mid), b: b(high) + 0.95, da: 0, db: -1 });
        for (const s of [-1.35, 1.35]) {
          if (rng.next() < 0.75)
            out.players.push({ a: a(mid) + s, b: b(high), da: -Math.sign(s), db: 0 });
        }
        for (const s of [-0.7, 0, 0.7]) {
          if (rng.next() < 0.6) out.players.push({ a: a(mid) + s, b: b(high) - 0.8, da: 0, db: 1 });
        }
      }
    }
  };
  /** Banks next to each other: two rows back to back, never more than six long. */
  const banks = (from: number, to: number, j: number) => {
    const [n, m] = cells(plan.machine);
    const count = Math.max(1, Math.round((to - from + AISLE) / (5 * n + AISLE)));
    const each = Math.min(6, Math.floor(((to - from + AISLE) / count - AISLE) / n));
    if (each < 2) return;
    const wide = count * (each * n + AISLE) - AISLE;
    let i = from + Math.floor((to - from - wide) / 2);
    for (let k = 0; k < count; k++, i += each * n + AISLE) {
      for (let q = 0; q < each; q++) {
        put(plan.machine, i + q * n, j, 0);
        put(plan.machine, i + q * n, j + m, 2);
      }
    }
  };

  // From the door to the back: slots, tables, slots, tables. What is left over makes the aisles wider.
  const room = end - CAGE - ENTRY;
  const bands: ("banks" | "tables" | "pit")[] = [];
  let left = room + AISLE;
  const add = (band: "banks" | "tables" | "pit", deep: number) => {
    if (left < deep + AISLE) return false;
    left -= deep + AISLE;
    bands.push(band);
    return true;
  };
  if (!add("pit", PIT)) {
    // Too shallow for a pit: one row of tables, with the dealers at the back.
    row(fill(plan.tables, i1 - i0, every), i0, ENTRY + 1, true);
    return out;
  }
  if (add(short ? "tables" : "banks", BANK)) bands.reverse();
  while (
    !short &&
    add(
      bands[bands.length - 1] === "pit" ? "banks" : "pit",
      bands[bands.length - 1] === "pit" ? BANK : PIT,
    )
  );
  const more = Math.min(2, Math.floor(left / Math.max(1, bands.length)));

  const also = [...plan.also];
  let j = ENTRY;
  for (const band of bands) {
    if (band === "banks") {
      banks(i0, i1, j);
      j += BANK + AISLE + more;
      continue;
    }
    if (band === "tables") {
      const list = fill(plan.tables, i1 - i0, every);
      const wide = longOf(list);
      const start = i0 + Math.floor((i1 - i0 - wide) / 2);
      out.rugs.push({
        ...{ a0: a(start) - 0.5, a1: a(start + wide) + 0.5 },
        ...{ b0: b(j) - 0.4, b1: b(j + BANK) + 0.4, colour: plan.rug },
      });
      row(list, start, j, true);
      j += BANK + AISLE + more;
      continue;
    }
    // A pit has up to about six tables on each side. Beside it there is room for something else.
    let i = i0;
    let first = true;
    while (i1 - i >= 11) {
      const rest = i1 - i;
      const what = first ? undefined : also.shift();
      first = false;
      if (what === "bar" && rest >= 12) {
        const at = rest < 16 ? i + Math.floor((rest - 12) / 2) : i;
        put("roundbar", at, j, 0);
        out.dealers.push({ a: a(at + 6), b: b(j + 6) - 1.3, da: 0, db: -1 });
        i += 12 + AISLE;
      } else if (what === "poker" && rest >= 16) {
        const wide = Math.min(rest, 25);
        poker(i, j, wide);
        i += wide + AISLE;
      } else if (what === "salon" && rest >= 11) {
        const wide = Math.min(rest, 20);
        // For high stakes, so no dice.
        pit(i, j, wide, ["baccarat", "blackjack"], SALON, []);
        i += wide + AISLE;
      } else if (what === "race" && rest >= 10) {
        // With room before it for everybody who only wants to shout.
        put("horserace", i, j + 4, 0);
        i += 10 + AISLE;
      } else if (what === "ring" && rest >= 8) {
        for (const down of [0, 4]) if (put("slotring", i, j + down, 0)) break;
        i += 8 + AISLE;
      } else {
        // Leave room for the bar when that is still to come.
        const next = also[0] ? 16 : 0;
        const least = every.every((t) => there.has(t)) ? 14 : FULL;
        const wide = rest - next >= least ? Math.min(rest - next, 34) : rest;
        // Poker gets a corner of its own, when that is still to come. With one pit it may not get that far.
        const corner = also.includes("poker") && bands.filter((o) => o === "pit").length > 1;
        const must = every.filter((t) => t !== "poker" || !corner);
        pit(i, j, wide, plan.tables, plan.rug, must);
        i += wide + AISLE;
      }
    }
    j += PIT + AISLE + more;
  }
  return out;
}
