/** A forest in the picture, and the opening over whoever is under it: see `viewleaves.ts`. */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import { type KnownLand, landsOf } from "../map/lands";
import { defaults } from "../map/settings";
import { PLAIN } from "../play/testspot";
import type { Other } from "./other";
import { type Picture, Studio } from "./testview";
import { friend } from "./testworlds";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

let studio: Studio;
let jungle: KnownLand;
beforeAll(() => {
  const small = { "island-count": 1, "hub-size": 2.5 };
  studio = new Studio(makeCity({ ...defaults(), ...PLAIN, ...small, seed: "h" }));
  const { city } = studio.view;
  if (!city) throw new Error("There is no city");
  jungle = landsOf(city).join(jungleBy(city), jungleMaker);
});
afterAll(() => studio.close());
const STILL = { "show-cars": false, "time-of-day": 13 };

/** A spot with this on the ground, as close to there as it gets. */
function spot(soil: string, x: number, y: number): { x: number; y: number } {
  const { middle } = jungle.land;
  for (let r = 0; r < 300; r += 2) {
    for (let a = 0; a < 6.28; a += 0.3) {
      const at = { x: middle.x + x + Math.cos(a) * r, y: middle.y + y + Math.sin(a) * r };
      if (jungle.soil(at.x, at.y) === soil) return at;
    }
  }
  throw new Error(`There is no ${soil}`);
}
const told = ({ calls }: Picture) => calls.join(" ");

describe("the leaves of a jungle", () => {
  test("are not in the picture of a city", () => {
    studio.forgets();
    studio.over(0, 0, 200, STILL);
    studio.run(0.1);
    expect(told(studio.shoot())).not.toContain("LEAF");
  });

  test("open up over whoever plays, 8 metres round them, and over the others that are close", () => {
    studio.forgets();
    const at = spot("jungle", 30, 40);
    studio.play(at.x, at.y, STILL);
    studio.run(0.5);
    const { view } = studio;
    const alone = told(studio.shoot(20));
    expect(alone).toContain("LEAF, no blend");
    expect(alone).toMatch(/uOpens=1;/);
    expect(alone).toMatch(/uOpen\[0\]=[^;]* 8;/);
    const by = (x: number, more = {}) => friend(1, at.x + x, at.y, more);
    const opens = (others: Other[]) => {
      view.others = others;
      const own = told(studio.shoot(20))
        .match(/uOpens=(\d+);/g)
        ?.at(-1);
      view.others = [];
      return own;
    };
    // One beside them, one far off the screen, and one in a shop.
    expect(opens([by(3), by(900), by(2, { shop: 7, state: "inside" })])).toBe("uOpens=2;");
    expect(opens(Array.from({ length: 12 }, (_, k) => by(k / 2)))).toBe("uOpens=8;");
  });

  test("have no opening for who only looks at the map", () => {
    studio.forgets();
    const at = spot("jungle", 30, 40);
    studio.over(at.x, at.y, 60, STILL);
    studio.run(0.2);
    expect(told(studio.shoot())).toMatch(/uOpens=0;/);
  });

  test("come before the words on shops and after all that stands on the ground", () => {
    studio.forgets();
    const at = spot("dense", -40, 30);
    studio.play(at.x, at.y, STILL);
    studio.run(0.5);
    const lines = studio.shoot(20).calls;
    const leaves = lines.findIndex((l) => l.startsWith("LEAF, no blend"));
    const shades = lines.findIndex((l) => l.startsWith("LEAF, blend DST_COLOR"));
    expect(shades).toBeGreaterThan(0);
    expect(leaves).toBeGreaterThan(shades);
    const solids = lines.findIndex((l) => l.startsWith("SOLID, no blend"));
    expect(solids).toBeGreaterThan(0);
    expect(leaves).toBeGreaterThan(solids);
  });

  test("leave the pictures of the city's small things where those look for them", () => {
    const { city } = studio.view;
    if (!city) throw new Error("There is no city");
    // No world has this: the same jungle right on top of the city, so both are in one picture.
    const over = { ...jungle.land, key: "over the city", middle: { x: 0, y: 0 } };
    const { all } = landsOf(city);
    landsOf(city).join(over, jungleMaker);
    try {
      studio.forgets();
      studio.over(0, 0, 90, STILL);
      studio.run(0.5);
      const text = told(studio.shoot());
      const [leaves] = text.match(/uLeaves=[^;]*;/) ?? [];
      const sheets = [...text.matchAll(/uSheet=([^;]*);/g)].map(([, is]) => is);
      expect(leaves).toContain("512 x 256");
      expect(text).toContain("SPRITE, no blend");
      expect(sheets.length).toBeGreaterThan(0);
      for (const sheet of sheets) expect(sheet).toContain("drawn");
    } finally {
      all.splice(
        all.findIndex((k) => k.land.key === over.key),
        1,
      );
    }
  });

  test("come back after the graphics card was lost", () => {
    studio.forgets();
    const at = spot("jungle", 30, 40);
    const look = () => {
      studio.forgets();
      studio.over(at.x, at.y, 60, STILL);
      studio.run(0.2);
      return told(studio.shoot());
    };
    const before = look();
    studio.card.lose();
    studio.view.revive();
    expect(studio.view.kit.leaf).toBe(null);
    expect(look()).toBe(before);
  });
});
