/** For the tests of what flies for a while, `rules*.test.ts`: somebody who throws and shoots from the middle of a street of paper. */
import { expect } from "vitest";
import { type ArmId, numberOfArm } from "../../people/arms";
import { POOL, type Pool } from "../../play/flying";
import type { Guest } from "../../play/guest";
import type { Nearby } from "../../play/nearby";
import { paperStreet } from "../../play/testshells";
import { Shells } from "./rules";


export const near = (n: number) => expect.closeTo(n, 6);
export const EAST = { x: 0, y: 0, h: 0, dir: 0 };

/** A street with nothing in it, and somebody who throws and shoots from the middle of it. */
export function start() {
  const on = paperStreet();
  const shells = new Shells(on.town);
  Object.assign(on.town.systems, { shells });
  const ann = on.guest("ann", 0, 0);
  const sends = (
    id: ArmId,
    { by = ann as Guest | null, from = {}, far = 12, shop = 0, around = ann.near as Nearby } = {},
  ) => {
    shells.launch(by, numberOfArm(id), { ...EAST, ...from }, far, around, shop);
    const shell = shells.all.at(-1);
    if (!shell) throw new Error(`${id} does not fly`);
    return shell;
  };
  const steps = (many: number) => {
    for (let k = 0; k < many; k++) shells.step();
  };
  /** Until nothing flies any more. How many steps that took. */
  const lands = () => {
    let many = 0;
    for (; shells.all.length > 0 && many < 1000; many++) shells.step();
    return many;
  };
  const pool = (more: Partial<Pool> = {}): Pool => {
    const own = { x: 0, y: 0, h: 0, left: 5, by: ann as Guest | null, shop: 0, wide: POOL };
    shells.pools.push({ ...own, ...more });
    return shells.pools.at(-1) as Pool;
  };
  return { ...on, shells, ann, sends, steps, lands, pool };
}
export type On = ReturnType<typeof start>;
