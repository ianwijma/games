/**
 * A blocked smelter says so (spec 3B, d299). Ore and coal come on one belt to the smelter's arm; the
 * coal slot is full, coal stands at the front of the belt and the ore behind it cannot come through.
 * The smelter stops, and now it says why.
 *
 * `shownStatus` is the one status the chunk picture and the opened machine use. It reads the world as
 * it is, moves nothing, and keeps one small memory in `world.area.jams` (not saved): a blocker must
 * have been there at every look for `TUNING.jamTicks` of the belts' own clock before the label shows,
 * and the label goes at the first look without it. Only a smelter that is `idle` or `nofuel` looks.
 */
import { frontAtEnd, readyOf } from "./beltflow";
import type { ItemId, Slot } from "./items";
import { KINDS, recordOf, sideTile } from "./kinds";
import { armWants, machineStatus, recipeIn, SLOT_OUT, slotFor, slotItem } from "./machine";
import { TUNING } from "./tuning";
import type { ArmState, BeltTile, Building, MachineState, MachineStatus, World } from "./types";
import { buildingAt, locate, type WorldView } from "./world";

/**
 * Looks further apart than this many belt ticks do not belong to one run: it starts again. A chunk
 * a guest holds is looked at every `SAVE_EVERY` (7) ticks, and the belts' clock runs up to
 * `cheatRateMax` times faster than that, so the gap is 30 ticks of a normal rate times the fastest
 * rate: at the cheat rate 10 two looks are 70 belt ticks apart and still belong together.
 */
export const LOOK_GAP = 30 * TUNING.cheatRateMax;
/** Belt ticks between two sweeps of the memory. */
const SWEEP_EVERY = 30;

/** The record of the building `b` of the state, by its kind. */
function recordAt(world: WorldView, b: Building): unknown {
  const { key, index } = locate(b.x, b.y);
  return recordOf(world.chunks[key], b.kind)?.[index];
}

/** The arms that face the smelter `b` (an arm's front tile is one of the smelter's tiles). */
function armsFacing(world: WorldView, b: Building): Building[] {
  const arms: Building[] = [];
  const size = KINDS[b.kind].size;
  for (let dy = -1; dy <= size; dy++) {
    for (let dx = -1; dx <= size; dx++) {
      const inX = dx >= 0 && dx < size;
      const inY = dy >= 0 && dy < size;
      // The ring around the footprint, without its corners.
      if (inX === inY) continue;
      const a = buildingAt(world, b.x + dx, b.y + dy);
      if (a?.kind !== "arm" || arms.includes(a)) continue;
      const front = sideTile(a, "front");
      if (buildingAt(world, front.x, front.y)?.id === b.id) arms.push(a);
    }
  }
  return arms;
}

/**
 * True when an arm with this `wants` would take something out of `source` now: what `takeOne` finds,
 * read without taking it.
 */
function offers(world: WorldView, source: Building, wants: (item: ItemId) => boolean): boolean {
  const info = KINDS[source.kind];
  const rec = recordAt(world, source);
  if (!rec) return false;
  if (info.piece) {
    const q = (rec as BeltTile).q;
    const front = q[0];
    if (!front || (source.kind === "belt" && !frontAtEnd(q))) return false;
    return wants(front[0]);
  }
  if (info.inventory) return (rec as Slot[]).some((s) => s !== null && wants(s.item));
  if (info.works) {
    const m = rec as MachineState;
    const item = slotItem(source, m, SLOT_OUT);
    return item !== null && m.out > 0 && wants(item);
  }
  return false;
}

/** The front item of a belt or splitter that stands (cannot go on by itself), or null. */
function standingFront(world: WorldView, source: Building): ItemId | null {
  if (!KINDS[source.kind].piece) return null;
  const front = (recordAt(world, source) as BeltTile | undefined)?.q[0];
  return front && front[1] >= readyOf(source.kind) ? front[0] : null;
}

/**
 * The item that blocks the smelter `b` (its status `base` is `idle` or `nofuel`), or null: an arm
 * faces it and the belt or splitter behind that arm stands on an item the smelter has no room for
 * (coal when it waits for input; the recipe's input when it lacks coal), and no arm that faces the
 * smelter holds an item or has one behind it that it may take.
 */
function blockerOf(
  world: WorldView,
  b: Building,
  m: MachineState,
  base: MachineStatus,
): ItemId | null {
  const recipe = recipeIn(m);
  let blocker: ItemId | null = null;
  for (const arm of armsFacing(world, b)) {
    if ((recordAt(world, arm) as ArmState | undefined)?.i !== undefined) return null;
    const back = sideTile(arm, "back");
    const source = buildingAt(world, back.x, back.y);
    if (!source) continue;
    if (offers(world, source, armWants(b, m, KINDS[source.kind].piece === true))) return null;
    const item = standingFront(world, source);
    if (item === null || slotFor(b, m, item) >= 0) continue;
    const fits =
      base === "idle" ? item === "coal" : recipe?.fed.some((f) => f.item === item) === true;
    if (fits) blocker ??= item;
  }
  return blocker;
}

/** The status a blocking item gives. */
const jamStatus = (item: ItemId): MachineStatus =>
  item === "coal" ? "muchcoal" : item === "stone" ? "muchstone" : "muchore";

/**
 * Forgets the looks nobody makes any more (a removed building, a smelter nobody sees): they would
 * start again anyway, so the memory stays as small as the jams being watched. Cheap when not due.
 */
export function sweepJams(world: World): void {
  const area = world.area;
  const now = world.beltTick;
  if (now >= area.jamSweep && now - area.jamSweep < SWEEP_EVERY) return;
  area.jamSweep = now;
  for (const [id, seen] of area.jams) if (now - seen.last > LOOK_GAP) area.jams.delete(id);
}

/**
 * What the picture of the machine `b` shows: `machineStatus`, except that a smelter blocked for
 * `TUNING.jamTicks` belt ticks says "too much" of what blocks it. A look is a call: the chunk
 * picture and the opened machine both make it and share the memory, so the label and the panel
 * agree. The clock is `world.beltTick`, which stands still while the belts do.
 */
export function shownStatus(world: World, b: Building, m: MachineState): MachineStatus {
  const base = machineStatus(b, m);
  const area = world.area;
  const now = world.beltTick;
  sweepJams(world);
  const looks = KINDS[b.kind].works?.makes === "smelter" && (base === "idle" || base === "nofuel");
  const item = looks ? blockerOf(world, b, m, base) : null;
  if (item === null) {
    area.jams.delete(b.id);
    return base;
  }
  let seen = area.jams.get(b.id);
  if (!seen || now - seen.last > LOOK_GAP || now < seen.last) {
    seen = { from: now, last: now };
    area.jams.set(b.id, seen);
  }
  seen.last = now;
  return now - seen.from >= TUNING.jamTicks ? jamStatus(item) : base;
}
