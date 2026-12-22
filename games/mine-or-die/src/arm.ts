/**
 * The arm and what it takes from and puts into (spec 1C "Arm and inventory intake", d207, d208).
 *
 * Two generic rules say what a neighbouring building offers and takes, so a future machine with an
 * inventory gets both for free:
 *  - `takeOne(state, x, y)`: one item out of the building covering a tile: a belt's front item (only
 *    when it may move on), a splitter's front item (any time), or the first filled stack of a
 *    building with an inventory (the chest now). A mine, an arm, the pit or open ground gives nothing.
 *  - `putOne(state, x, y, item, fx, fy)`: one item into the building covering a tile, coming from the
 *    tile (fx, fy): any building with an inventory that has room, or a belt piece through one of its
 *    input sides. The pit, an arm, a mine and open ground take nothing.
 *
 * An arm's cycle (`delta.arm`): idle at the back (phase 0), grabs one item and swings out for
 * `armSwingTicks` (1), waits at the front until the target takes the item (2), drops it and swings
 * back empty for `armSwingTicks` (3). At best one item per `2 * armSwingTicks`.
 */
import { canEnterKind, enter, frontAtEnd } from "./beltflow";
import { putInChest } from "./contents";
import type { ItemId, Slot } from "./items";
import { inPort, KINDS, outSource, outTile, recordOf, sideTile } from "./kinds";
import {
  armWants,
  machineOf,
  SLOT_OUT,
  setSlotCount,
  slotCount,
  slotFor,
  slotItem,
} from "./machine";
import { TUNING } from "./tuning";
import type { ArmState, BeltTile, Building, MachineState } from "./types";
import { buildingAt, locate, type WorldView } from "./world";

/**
 * One item out of the building covering (x, y), or null. `wants` (an arm facing a machine) limits
 * it to an item the machine takes now: a belt piece gives only its front item, a chest the first
 * stack that is wanted, a machine its output.
 */
export function takeOne(
  world: WorldView,
  x: number,
  y: number,
  wants?: (item: ItemId) => boolean,
): ItemId | null {
  const b = buildingAt(world, x, y);
  if (!b) return null;
  const info = KINDS[b.kind];
  const { key, index } = locate(b.x, b.y);
  const rec = recordOf(world.chunks[key], b.kind)?.[index];
  if (!rec) return null;
  if (info.piece) {
    const q = (rec as BeltTile).q;
    if (q.length === 0) return null;
    if (b.kind === "belt" && !frontAtEnd(q)) return null;
    if (wants && !wants((q[0] as [ItemId, number])[0])) return null;
    return (q.shift() as [ItemId, number])[0];
  }
  if (info.inventory) {
    const slots = rec as Slot[];
    const at = slots.findIndex((s) => s !== null && (!wants || wants(s.item)));
    const slot = slots[at];
    if (!slot) return null;
    slots[at] = slot.n > 1 ? { item: slot.item, n: slot.n - 1 } : null;
    return slot.item;
  }
  if (info.works) {
    // Only the output slot: the inputs and the fuel are never taken out by an arm.
    const m = rec as MachineState;
    const item = slotItem(b, m, SLOT_OUT);
    if (item === null || m.out <= 0 || (wants && !wants(item))) return null;
    m.out -= 1;
    return item;
  }
  return null;
}

/** What `putOne` did: took the item, was full (an inventory without room), or cannot take it at all. */
export type PutResult = "ok" | "full" | "no";

/** One item into the building covering (x, y), from the tile (fx, fy). */
export function putOne(
  world: WorldView,
  x: number,
  y: number,
  item: ItemId,
  fx: number,
  fy: number,
): PutResult {
  const b = buildingAt(world, x, y);
  if (!b) return "no";
  const info = KINDS[b.kind];
  const { key, index } = locate(b.x, b.y);
  const rec = recordOf(world.chunks[key], b.kind)?.[index];
  if (!rec) return "no";
  if (info.piece) {
    if (inPort(b, fx, fy) < 0) return "no";
    const q = (rec as BeltTile).q;
    if (!canEnterKind(q, b.kind)) return "full";
    enter(q, item);
    return "ok";
  }
  if (info.inventory) return putInChest(rec as Slot[], item) ? "ok" : "full";
  if (info.works) {
    // The first input or fuel slot that takes it, with room up to a full stack.
    const m = rec as MachineState;
    const slot = slotFor(b, m, item);
    if (slot < 0) return "no";
    setSlotCount(m, slot, slotCount(m, slot) + 1);
    return "ok";
  }
  return "no";
}

/**
 * True when the building's output tile holds something that could ever take what it puts out: a
 * belt piece through an input side, a building with an inventory, or (an arm only) a machine. One
 * derived rule, read the same by the host and the page from the buildings on the map. Buildings
 * without an output of their own (belts, chests, machines) are always valid.
 */
export function outputValid(world: WorldView, b: Building): boolean {
  const info = KINDS[b.kind];
  if (!info.pushes) return true;
  return info.outs.some((_, port) => {
    const to = outTile(b, port);
    const from = outSource(b, port);
    const target = buildingAt(world, to.x, to.y);
    if (!target) return false;
    const t = KINDS[target.kind];
    if (t.inventory) return true;
    if (t.works) return b.kind === "arm";
    return t.piece === true && inPort(target, from.x, from.y) >= 0;
  });
}

/** The "No valid output" label text. */
export const NO_OUTPUT = "No valid output";

/**
 * The belt piece an arm waiting at the front offers its item to, with the input port it comes in
 * by, or null (the arm holds, or its target is not a belt piece).
 */
export function armOffer(
  world: WorldView,
  b: Building,
  arm: ArmState,
): { target: Building; port: number } | null {
  if (arm.p !== 2 || arm.i === undefined) return null;
  const front = sideTile(b, "front");
  const target = buildingAt(world, front.x, front.y);
  if (!target || !KINDS[target.kind].piece) return null;
  const port = inPort(target, b.x, b.y);
  return port < 0 ? null : { target, port };
}

/**
 * What an arm facing a machine takes up: only an item the machine takes now (see `armWants`; a belt
 * piece behind it fills the slots further than a chest or a machine does). Undefined in front of
 * anything else: the arm then grabs whatever is there, as in 1C.
 */
function wantedAhead(
  world: WorldView,
  front: { x: number; y: number },
  back: { x: number; y: number },
): ((item: ItemId) => boolean) | undefined {
  const target = buildingAt(world, front.x, front.y);
  const m = target ? machineOf(world, target) : undefined;
  if (!target || !m) return undefined;
  const source = buildingAt(world, back.x, back.y);
  return armWants(target, m, source !== undefined && KINDS[source.kind].piece === true);
}

/** One arm's tick. Returns the id of a chest that refused the item, or null. */
export function stepArm(world: WorldView, b: Building, arm: ArmState): { refused: string | null } {
  const state = world;
  const swing = TUNING.armSwingTicks;
  const here = { x: b.x, y: b.y };
  const front = sideTile(b, "front");
  const back = sideTile(b, "back");
  let refused: string | null = null;
  // An item lost under it (a grab, a removal in reach) leaves the arm idle.
  if (arm.i === undefined && (arm.p === 1 || arm.p === 2)) {
    arm.p = 0;
    arm.t = 0;
  }
  if (arm.p === 3) {
    arm.t += 1;
    if (arm.t >= swing) {
      arm.p = 0;
      arm.t = 0;
    }
  }
  if (arm.p === 0) {
    if (arm.i === undefined) {
      const item = takeOne(state, back.x, back.y, wantedAhead(state, front, back));
      if (item !== null) {
        arm.i = item;
        arm.p = 1;
        arm.t = 0;
      }
    } else {
      arm.p = 1;
      arm.t = 0;
    }
    return { refused };
  }
  if (arm.p === 1) {
    arm.t += 1;
    if (arm.t >= swing) {
      arm.p = 2;
      arm.t = 0;
    }
  }
  // A belt piece in front takes the item by pulling it (`armOffer`), taking its turn among the
  // piece's feeders; anything else (an inventory) is put into straight away.
  const ahead = buildingAt(state, front.x, front.y);
  if (arm.p === 2 && arm.i !== undefined && !(ahead && KINDS[ahead.kind].piece)) {
    const put = putOne(state, front.x, front.y, arm.i, here.x, here.y);
    if (put === "ok") {
      delete arm.i;
      arm.p = 3;
      arm.t = 0;
    } else if (put === "full") {
      const target = buildingAt(state, front.x, front.y);
      if (target?.kind === "chest") {
        const at = locate(target.x, target.y);
        refused = `${at.key}:${at.index}`;
      }
    }
  }
  return { refused };
}
