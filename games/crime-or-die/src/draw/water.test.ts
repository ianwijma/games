/** The drops round boats: which ones make them, on which side, and that a splash comes once. On paper, with nothing but a boat. */
import { expect, test } from "vitest";
import { afloat, type Float } from "../drive/boat";
import { vehicleOf } from "../drive/vehicles";
import type { Loose } from "../play/loose";
import type { Town } from "../play/town";
import { Solids } from "./solids";
import { Spray } from "./water";

/** Remembers where each drop is. */
class Spots extends Solids {
  readonly spots: { x: number; y: number }[] = [];
  override at(...given: Parameters<Solids["at"]>): this {
    this.spots.push({ x: given[0], y: given[1] });
    return super.at(...given);
  }
}
/** The middle of the screen. Not in the middle of the map, or nobody would see where that is counted from. */
const EYE = { x: 90, y: -60 };
/** One that sails to the right of the map, slowly enough to make no drops by itself. */
function boat(more: Partial<Loose> = {}, float: Partial<Float> = {}): Loose {
  const vehicle = vehicleOf("bobber");
  const { long, wide } = vehicle;
  const at = { ...EYE, dir: 0, vx: 2, vy: 0, spin: 0 };
  return { ...at, long, wide, vehicle, float: { ...afloat(), ...float }, ...more } as Loose;
}
/** Where the drops are after one picture more. */
function drawn(spray: Spray, loose: Loose[], passed = 0.01) {
  const s = new Spots();
  spray.draw(s, { loose } as unknown as Town, EYE, passed);
  return s.spots;
}

test("a boat that comes down splashes once, and not again in the next picture", () => {
  const [spray, own] = [new Spray(), boat({}, { hits: 1, hard: 2 })];
  const many = drawn(spray, [own]).length;
  expect(many).toBeGreaterThan(10);
  expect(drawn(spray, [own])).toHaveLength(many);
  // It comes down once more.
  if (own.float) own.float.hits++;
  expect(drawn(spray, [own]).length).toBeGreaterThan(many);
});

test("only a boat that somebody can see makes drops", () => {
  const splash = { hits: 1, hard: 2 };
  expect(drawn(new Spray(), [boat({ x: EYE.x + 74 }, splash)]).length).toBeGreaterThan(0);
  expect(drawn(new Spray(), [boat({ x: EYE.x + 76 }, splash)])).toEqual([]);
});

test("a car makes none, also when the water carries it", () => {
  const car = boat({ vehicle: vehicleOf("merrow") }, { hits: 1, hard: 2 });
  expect(drawn(new Spray(), [car])).toEqual([]);
});

test("in a turn most of them fly up on the outside", () => {
  /** How many come on each side of the bow, in so many pictures of a boat of its own. */
  const sides = (spin: number) => {
    const count = { left: 0, right: 0 };
    const spray = new Spray();
    let before = 0;
    for (let k = 0; k < 400; k++) {
      // Its engine is off, so all of them are from the bow. A second between two pictures, and the last ones are gone.
      drawn(spray, [], 1);
      const own = drawn(spray, [boat({ vx: 10, spin })], 1 / 60);
      before += own.length;
      for (const { y } of own) count[y < EYE.y ? "left" : "right"]++;
    }
    expect(before).toBeGreaterThan(50);
    return count;
  };
  // To the right on the map is down: a boat that turns that way has its outside on the left.
  const right = sides(0.5);
  expect(right.left).toBeGreaterThan(right.right * 3);
  const left = sides(-0.5);
  expect(left.right).toBeGreaterThan(left.left * 3);
});
