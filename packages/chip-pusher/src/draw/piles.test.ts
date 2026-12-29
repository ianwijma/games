import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { type Facts, type Kit, loadEngine } from "../engine";
import { createMotion, PLACE } from "../motion";
import { turned } from "./look";
import { allPiles, PACK, pilePlaces } from "./piles";

const kit: Kit = {
  dispensers: ["left", "right"],
  prizes: [{ width: 4, long: 5, height: 0.8, weight: 14 }],
};
const open = async () => {
  const engine = await loadEngine(
    new Uint8Array(readFileSync(new URL("../engine.wasm", import.meta.url))),
  );
  return engine.open({ seed: 1, chips: [], kit });
};

it("stands a pile where the engine takes a piece from, beside the table", async () => {
  for (const [i, side] of (["left", "right"] as const).entries()) {
    for (const kind of ["card", 0] as const) {
      const table = await open();
      table.dispense({ from: side, kind, tag: 5, faceDown: true });
      const motion = createMotion();
      motion.keep(table);
      const { cards, prizes } = motion.between(1);
      const goes = (kind === "card" ? cards : prizes[0])?.data.subarray(0, PLACE) as Float32Array;
      const at = table.facts.dispensers[i] as Facts["dispensers"][number];
      const pile = pilePlaces(table.facts, at, { kind, count: 3, faceDown: true, tag: 9 });
      const thick = kind === "card" ? table.facts.card.height : 0.8;
      // The first of the pile stands right behind the one that goes.
      const far = Math.hypot(...[0, 1, 2].map((k) => (pile[k] as number) - (goes[k] as number)));
      expect(far).toBeGreaterThan(thick);
      expect(far).toBeLessThan(thick * 1.4 + 0.1);
      // And as steep: what is up for one is up for the other.
      const up = (q: ArrayLike<number>) => {
        const [x, y, z, w] = [3, 4, 5, 6].map((k) => q[k] as number) as [
          number,
          number,
          number,
          number,
        ];
        return [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
      };
      for (const [k, v] of up(goes).entries()) expect(up(pile)[k]).toBeCloseTo(v, 3);
      expect(pile[PLACE - 1]).toBe(9);
      for (let k = 0; k < pile.length; k += PLACE) {
        expect(Math.abs(pile[k] as number)).toBeGreaterThan(table.facts.halfWidth);
      }
    }
  }
});

it("puts the piles of one kind together, and leaves out an empty one", async () => {
  const { facts } = await open();
  expect(allPiles(facts, () => PACK).get("card")).toHaveLength(2 * PACK.count * PLACE);
  const mixed = allPiles(facts, ({ side }) => (side === "left" ? { kind: 0, count: 4 } : null));
  expect([...mixed.keys()]).toEqual([0]);
  expect(mixed.get(0)).toHaveLength(4 * PLACE);
});

it("turns a box back and to the left", () => {
  const at = [0, 2, 3] as const;
  const close = (p: readonly number[], q: readonly number[]) => {
    for (const [k, v] of p.entries()) expect(v).toBeCloseTo(q[k] as number);
  };
  // A quarter back: what stood up lies to the back, and its front looks up.
  close(turned([5, 4, 3], { at, back: Math.PI / 2 }), [5, 2, 1]);
  close(turned([0, 0, 1], { at, back: Math.PI / 2 }, true), [0, 1, 0]);
  close(turned([0, 4, 3], { at, left: Math.PI / 2 }), [-2, 2, 3]);
  close(turned([1, 0, 0], { at, left: Math.PI / 2 }, true), [0, 1, 0]);
});
