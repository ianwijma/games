import { describe, expect, it } from "vitest";
import { THING_SIZE, type ThingName } from "../shops/kinds";
import { drawThing } from "./shopthings";
import { Solids } from "./solids";

/** Remembers how far boxes reach, and whether anything has a size or a colour that is no number. */
class Measured extends Solids {
  long = 0;
  deep = 0;
  sound = true;
  boxes = 0;
  private note(a: number, b: number, rest: readonly number[]) {
    this.boxes++;
    this.long = Math.max(this.long, Math.abs(a));
    this.deep = Math.max(this.deep, Math.abs(b));
    if (![a, b, ...rest].every(Number.isFinite)) this.sound = false;
  }
  override box(...args: Parameters<Solids["box"]>) {
    const [[a0, a1], [b0, b1], z, colour] = args;
    this.note(Math.max(Math.abs(a0), Math.abs(a1)), Math.max(Math.abs(b0), Math.abs(b1)), [
      ...z,
      ...colour,
    ]);
    super.box(...args);
  }
  override round(...args: Parameters<Solids["round"]>) {
    const [a, b, r, z, colour] = args;
    this.note(Math.abs(a) + r, Math.abs(b) + r, [...z, ...colour]);
    super.round(...args);
  }
  override beam(...args: Parameters<Solids["beam"]>) {
    const [from, to, thick, colour] = args;
    for (const [a, b, z] of [from, to]) this.note(Math.abs(a), Math.abs(b), [z, thick, ...colour]);
    super.beam(...args);
  }
}

describe("things in shops", () => {
  const names = Object.keys(THING_SIZE) as ThingName[];
  it("draws every one of them at any moment, close to its own place on the floor", () => {
    const far: string[] = [];
    for (const name of names) {
      const [long, deep] = THING_SIZE[name];
      for (let k = 0; k < 12; k++) {
        const o = new Measured();
        const tones = [
          [200, 60, 60],
          [60, 60, 200],
          [60, 160, 60],
        ] as const;
        drawThing(name, o, [long, deep], (k * 0.618 + 0.13) % 1, tones, undefined, k * 7.7);
        expect(o.sound, `${name} has only numbers`).toBe(true);
        expect(o.boxes, `${name} is there`).toBeGreaterThan(0);
        // A stool or somebody's arm may stick out, not more.
        if (o.long > long / 2 + 0.45 || o.deep > deep / 2 + 0.45) {
          far.push(`${name} ${o.long.toFixed(2)} x ${o.deep.toFixed(2)}`);
        }
      }
    }
    expect([...new Set(far)]).toEqual([]);
  });
});
