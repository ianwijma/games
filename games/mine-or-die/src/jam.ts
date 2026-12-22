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
import { layoutOf } from "./factory";
import type { ItemId, Slot } from "./items";
import { KINDS, recordOf, sideTile } from "./kinds";
import { armWants, machineStatus, recipeIn, SLOT_OUT, slotFor, slotItem } from "./machine";
import { TUNING } from "./tuning";
import type { ArmState, BeltTile, Building, MachineState, MachineStatus, World } from "./types";
import { buildingAt, locate, type WorldView } from "./world";

/**
 * Looks further apart than this many host ticks (`world.area.ticks`, one a tick at every cheat rate)
 * do not belong to one run: it starts again, so someone coming back to a chunk does not see the
 * label at once. A chunk a guest holds is looked at every `SAVE_EVERY` (7) host ticks.
 */
export const LOOK_GAP = 60;
/**
 * Host ticks a look without the blocker changes nothing after the blocker was last seen (a chunk is
 * looked at every 7): one or two missed looks do not end the label.
 */
export const MISS_TICKS = 10;
/** Host ticks between two sweeps of the memory. */
const SWEEP_EVERY = LOOK_GAP;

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
function blockerOf(world: World, b: Building, m: MachineState, base: MachineStatus): ItemId | null {
  const recipe = recipeIn(m);
  const found: { item: ItemId; source: Building }[] = [];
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
    if (fits) found.push({ item, source });
  }
  if (found.length === 0) return null;
  // Only now, with conditions 1 to 3 holding: is what the smelter misses stuck behind a blocker?
  const missing = missingItems(m, base);
  for (const { item, source } of found) {
    if (stuckBehind(world, source, missing)) return item;
  }
  return null;
}

/** What the smelter lacks: the inputs below one craft's need (idle), or coal (no fuel). */
function missingItems(m: MachineState, base: MachineStatus): ItemId[] {
  if (base === "nofuel") return ["coal"];
  const recipe = recipeIn(m);
  return recipe ? recipe.fed.filter((f, i) => (m.in[i] ?? 0) < f.n).map((f) => f.item) : [];
}

/** The most belt pieces the search for a missing item looks at. */
const SEARCH_PIECES = 64;

/**
 * True when one of the `missing` items lies on the belt piece `source` or on a piece upstream of it
 * (the pieces that feed it, and what feeds those, at most `SEARCH_PIECES`), so it is stuck behind
 * the blocker. A splitter counts, and the search goes on past it, only when its own front item
 * stands: otherwise its items may leave another way. Reads the kept layout, changes nothing.
 */
function stuckBehind(world: World, source: Building, missing: readonly ItemId[]): boolean {
  if (missing.length === 0) return false;
  const layout = layoutOf(world);
  const start = layout.pieceAt.get(source.y * world.settings.side + source.x);
  if (start === undefined) return false;
  const seen = new Set<number>([start]);
  const queue = [start];
  for (let h = 0; h < queue.length; h++) {
    const link = layout.graph.links[queue[h] as number];
    if (!link) continue;
    const q = link.tile.q;
    if (link.kind === "splitter" && !((q[0]?.[1] ?? -1) >= link.ready)) continue;
    if (q.some(([item]) => missing.includes(item))) return true;
    for (const f of link.feeders) {
      if (!f || seen.has(f.from)) continue;
      if (seen.size >= SEARCH_PIECES) return false;
      seen.add(f.from);
      queue.push(f.from);
    }
  }
  return false;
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
  const now = area.ticks;
  if (now >= area.jamSweep && now - area.jamSweep < SWEEP_EVERY) return;
  area.jamSweep = now;
  for (const [id, jam] of area.jams) if (now - jam.seen > LOOK_GAP) area.jams.delete(id);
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
  const belt = world.beltTick;
  const host = area.ticks;
  sweepJams(world);
  const looks = KINDS[b.kind].works?.makes === "smelter" && (base === "idle" || base === "nofuel");
  const item = looks ? blockerOf(world, b, m, base) : null;
  let jam = area.jams.get(b.id);
  if (item === null) {
    // A look without the blocker, the smelter still waiting: what was shown stays for a moment, so a
    // splitter's front item that moves for a few ticks does not make the label flicker. `seen` stays.
    if (looks && jam && host >= jam.seen && host - jam.seen <= MISS_TICKS) {
      return belt - jam.from >= TUNING.jamTicks ? jamStatus(jam.item) : base;
    }
    area.jams.delete(b.id);
    return base;
  }
  if (!jam || host - jam.seen > LOOK_GAP || host < jam.seen) {
    jam = { from: belt, seen: host, item };
    area.jams.set(b.id, jam);
  }
  jam.seen = host;
  jam.item = item;
  return belt - jam.from >= TUNING.jamTicks ? jamStatus(item) : base;
}
