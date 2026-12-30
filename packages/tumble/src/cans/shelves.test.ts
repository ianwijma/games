import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type Engine, loadEngine } from "../engine";
import { PROOFS } from "./proofs";
import { layoutOf, PLACES, SHELVES } from "./shelves";
import { createStall, type Stall } from "./stall";

let engine: Engine;
beforeAll(async () => {
  const file = new URL("../engine.wasm", import.meta.url);
  engine = await loadEngine(new Uint8Array(readFileSync(file)));
});
/** Until nothing falls any more. As in the script that found the proofs. */
function settle(stall: Stall) {
  for (let n = 0; n < 240; n++) {
    stall.step();
    if (stall.left === 0 || (n > 40 && stall.calm)) return;
  }
}

describe("the shelves", () => {
  it("are thirty, ten in every place, each with a name of its own", () => {
    expect(PLACES.map((place) => place.shelves.length)).toEqual([10, 10, 10]);
    expect(new Set(SHELVES.map(({ name }) => name)).size).toBe(SHELVES.length);
    expect(PROOFS).toHaveLength(SHELVES.length);
  });

  it.each(SHELVES.map((shelf, n) => [shelf.name, shelf, n] as const))(
    "%s: stands by itself, and can be cleared for three stars",
    (_, shelf, n) => {
      const waits = createStall(engine, layoutOf(shelf));
      const cans = waits.left;
      for (let k = 0; k < 180; k++) waits.step();
      expect(waits.left).toBe(cans);

      const throws = PROOFS[n] ?? [];
      expect(throws.length).toBeLessThanOrEqual(shelf.best);
      const stall = createStall(engine, layoutOf(shelf));
      for (const to of throws) {
        stall.throwBall("leather", to);
        settle(stall);
      }
      expect(stall.left).toBe(0);
    },
  );
});
