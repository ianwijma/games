/** Whether a boat can get from one spot to another, for a job by boat (row 133). */
import { describe, expect, test } from "vitest";
import { Sailing } from "./sailing";

/** An island of 400 by 400 metres in the middle of the sea, with a lake of 100 by 100 in it. */
const sea = (x: number, y: number) => {
  const far = Math.max(Math.abs(x), Math.abs(y));
  return far > 200 || far < 50;
};

describe("a way over the water", () => {
  test("is straight on where nothing is in the way", () => {
    const long = new Sailing(sea).between([-300, -300], [300, -300], 2000);
    expect(long).toBeGreaterThan(590);
    expect(long).toBeLessThan(620);
  });

  test("goes round an island, and that is longer", () => {
    const long = new Sailing(sea).between([-216, 0], [216, 0], 2000);
    expect(long).toBeGreaterThan(740);
    expect(long).toBeLessThan(900);
    expect(new Sailing(sea).between([-216, 0], [216, 0], 600), "too far").toBeNull();
  });

  test("does not go into a lake, nor out of it", () => {
    const own = new Sailing(sea);
    expect(own.between([-300, 0], [0, 0], 5000)).toBeNull();
    expect(own.between([0, 0], [-300, 0], 5000)).toBeNull();
    expect(own.between([-30, 0], [30, 0], 5000)).toBeGreaterThan(50);
  });

  test("a boat that lies half on land still counts, and one in the middle of it does not", () => {
    const own = new Sailing(sea);
    expect(own.between([-198, 0], [-198, 100], 900)).not.toBeNull();
    expect(own.between([-120, 0], [-300, 0], 900)).toBeNull();
  });

  test("the second time it looks nowhere again", () => {
    let looks = 0;
    const own = new Sailing((x, y) => {
      looks++;
      return sea(x, y);
    });
    const first = own.between([-216, 0], [216, 0], 2000);
    const before = looks;
    expect(own.between([-216, 0], [216, 0], 2000)).toBe(first);
    expect(looks).toBe(before);
  });
});
