/**
 * What a building holds, and taking it out (spec 1B feedback, items 3, 4 and 5). Every kind that can
 * hold items has an entry in `CONTENTS`; removing a building and the "Grab all items" option read it,
 * so a future machine gets both by adding an entry here.
 *
 * An entry lists what the building holds as units in a fixed order (a belt's items front first, a
 * mine's held ore, a chest's filled slots) and writes back how many of each unit is left.
 */
import { addItem, canTake } from "./inventory";
import { type Slot, type Stack, stackSize } from "./items";
import { heldUnits, runningStacks, setSlotCount } from "./machine";
import { TUNING } from "./tuning";
import type { BuildingKind, ChunkDelta } from "./types";
import { isTool, type Taker, wantsTool } from "./upgrades";

export interface Holds {
  /** The units the building holds, in order. */
  get(delta: ChunkDelta, index: number | string): Stack[];
  /** Writes back what is left of each unit `get` listed (0: gone), in the same order. */
  set(delta: ChunkDelta, index: number | string, left: readonly number[]): void;
  /** Items held outside the units, which only a removal hands over (a machine's running craft). */
  running?(delta: ChunkDelta, index: number | string): Stack[];
}

/** The items on a belt piece (a belt tile or a splitter), front first. */
const queueHolds = (map: "belt" | "split"): Holds => ({
  get: (delta, index) => (delta[map]?.[index]?.q ?? []).map(([item]) => ({ item, n: 1 })),
  set(delta, index, left) {
    const tile = delta[map]?.[index];
    if (tile) tile.q = tile.q.filter((_, i) => (left[i] ?? 0) > 0);
  },
});

const belt = queueHolds("belt");
const split = queueHolds("split");

/** The item an arm holds. */
const arm: Holds = {
  get(delta, index) {
    const held = delta.arm?.[index]?.i;
    return held ? [{ item: held, n: 1 }] : [];
  },
  set(delta, index, left) {
    const a = delta.arm?.[index];
    if (a?.i && (left[0] ?? 0) <= 0) delete a.i;
  },
};

const mine: Holds = {
  get(delta, index) {
    const held = delta.mine?.[index]?.held;
    return held ? [{ item: held, n: 1 }] : [];
  },
  set(delta, index, left) {
    const m = delta.mine?.[index];
    if (m?.held && (left[0] ?? 0) <= 0) m.held = null;
  },
};

const chest: Holds = {
  get: (delta, index) =>
    (delta.chest?.[index] ?? []).flatMap((s) => (s ? [{ item: s.item, n: s.n }] : [])),
  set(delta, index, left) {
    const slots = delta.chest?.[index];
    if (!slots) return;
    let u = 0;
    slots.forEach((s, i) => {
      if (!s) return;
      const n = left[u] ?? 0;
      u += 1;
      slots[i] = n > 0 ? { item: s.item, n } : null;
    });
  },
};

/**
 * A machine's slots: inputs, fuel, output (a slot with nothing is not listed). The inputs of the
 * craft in progress are `running`, not units: `grab` leaves the craft going.
 */
const machineHolds = (kind: BuildingKind): Holds => ({
  get: (delta, index) => {
    const m = delta.machine?.[index];
    return m ? heldUnits({ kind }, m).map(({ item, n }) => ({ item, n })) : [];
  },
  set(delta, index, left) {
    const m = delta.machine?.[index];
    if (!m) return;
    heldUnits({ kind }, m).forEach((u, i) => {
      setSlotCount(m, u.slot, left[i] ?? 0);
    });
  },
  running: (delta, index) => {
    const m = delta.machine?.[index];
    return m ? runningStacks(m) : [];
  },
});

/** The kinds that hold items. */
export const CONTENTS: Partial<Record<BuildingKind, Holds>> = {
  belt,
  splitter: split,
  mine,
  chest,
  arm,
  smelter: machineHolds("smelter"),
  "crafter-1": machineHolds("crafter-1"),
  "crafter-2": machineHolds("crafter-2"),
  "crafter-3": machineHolds("crafter-3"),
};

/**
 * The inputs of the craft a machine has in progress (they left its slots when it started). Only
 * `remove` reads them: `grab` never does, or the items would be there twice.
 */
export function runningOf(
  delta: ChunkDelta | undefined,
  kind: BuildingKind,
  index: number,
): Stack[] {
  return delta ? (CONTENTS[kind]?.running?.(delta, index) ?? []) : [];
}

/** What the building at `index` of `delta` holds (empty for a kind that holds nothing). */
export function contentsOf(
  delta: ChunkDelta | undefined,
  kind: BuildingKind,
  index: number,
): Stack[] {
  return delta ? (CONTENTS[kind]?.get(delta, index) ?? []) : [];
}

/** True when `inv` can take the building item and everything the building holds, all of it. */
export function canTakeAll(
  inv: readonly Slot[],
  kind: BuildingKind,
  contents: readonly Stack[],
): boolean {
  return canTake(inv, [{ item: kind, n: 1 }, ...contents]);
}

/**
 * Moves what fits of a building's contents into `inv`, in order; what does not fit stays in the
 * building. A tool the taker lacks becomes their upgrade and needs no room; one they have stays
 * where it is. Returns what moved.
 */
export function takeContents(
  delta: ChunkDelta,
  kind: BuildingKind,
  index: number,
  inv: Slot[],
  taker: Taker,
): Stack[] {
  const holds = CONTENTS[kind];
  if (!holds) return [];
  const units = holds.get(delta, index);
  const left: number[] = [];
  const moved: Stack[] = [];
  for (const u of units) {
    let rest: number;
    if (wantsTool(taker, u.item)) {
      taker.take(u.item);
      rest = u.n - 1;
    } else {
      rest = isTool(u.item) ? u.n : addItem(inv, u.item, u.n);
    }
    left.push(rest);
    if (rest < u.n) moved.push({ item: u.item, n: u.n - rest });
  }
  holds.set(delta, index, left);
  return moved;
}

/** An empty chest: `TUNING.chestSlots` empty slots. */
export const emptyChest = (): Slot[] => Array.from({ length: TUNING.chestSlots }, () => null);

/** Every slot holds a full stack: nothing more can go in. */
export const chestFull = (slots: readonly Slot[]): boolean =>
  slots.every((s) => s !== null && s.n >= stackSize(s.item));

/** Puts one item in a chest when it fits. */
export function putInChest(slots: Slot[], item: Stack["item"]): boolean {
  if (!canTake(slots, [{ item, n: 1 }])) return false;
  addItem(slots, item, 1);
  return true;
}
