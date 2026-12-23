/**
 * Test lines for the blocked smelter (`jam.ts`), put into a rig without any check. A row is
 *
 *   belt x - 3 -> belt x - 2 -> arm x - 1 -> smelter x (2 x 2, rows y and y + 1)
 *
 * all turned east. The belt tile before the arm holds `front` (front first, the first one standing at
 * the end of the tile), the tile behind it is full of `back` (none: empty), so nothing on the belts
 * can move while the arm takes nothing. A second row (`y + 1`) feeds the smelter's other row.
 */
import type { ItemId } from "../items";
import type { Rig } from "../testing";
import type { Building, MachineState } from "../types";

export interface JamLine {
  smelter: Building;
  m: MachineState;
}

/** One row of belts and an arm at row `y` that face a smelter at x. */
export function addRow(rig: Rig, x: number, y: number, front: ItemId[], back: ItemId | null): void {
  rig.put("belt", x - 3, y, 0);
  rig.put("belt", x - 2, y, 0);
  rig.put("arm", x - 1, y, 0);
  rig.fill(
    x - 2,
    y,
    front.map((item) => [item, 1]),
  );
  rig.fill(x - 3, y, back === null ? [] : [[back, 4]]);
}

/** The smelter at (x, y) with `patch` in its record and one row of belts and an arm at row y. */
export function jamLine(
  rig: Rig,
  x: number,
  y: number,
  patch: Partial<MachineState>,
  front: ItemId[],
  back: ItemId | null,
): JamLine {
  const smelter = rig.put("smelter", x, y, 0);
  const m = rig.machineAt(x, y) as MachineState;
  Object.assign(m, structuredClone(patch));
  addRow(rig, x, y, front, back);
  return { smelter, m };
}

/** What the line holds of every item, counted by hand: belts, arm, slots, the craft in hand. */
export function itemsIn(rig: Rig, x: number, y: number, m: MachineState): Record<string, number> {
  const count: Record<string, number> = {};
  const add = (item: string | undefined | null, n = 1): void => {
    if (item) count[item] = (count[item] ?? 0) + n;
  };
  for (const row of [y, y + 1]) {
    for (const at of [x - 3, x - 2]) for (const [item] of rig.beltAt(at, row)?.q ?? []) add(item);
    add(rig.armAt(x - 1, row)?.i);
  }
  add("coal", m.f ?? 0);
  return count;
}
