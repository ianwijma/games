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
import { dropLands } from "./viewlands";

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

  test("go out of the next picture where whoever plays cuts them, and nothing is made again for that", () => {
    studio.forgets();
    const at = spot("dense", -40, 30);
    const { town } = studio.play(at.x, at.y, STILL);
    studio.run(0.5);
    const { gl, shores } = studio.view;
    const known = new Set(shores.seen.flatMap((p) => [p.leaves.mesh, p.shades.mesh]));
    /** What is written over in the leaves on the card, for one picture. */
    const written = () => {
      const buffers = new Set([...known].map(({ buffer }) => buffer));
      const sub = vi.spyOn(gl, "bufferSubData");
      const bind = vi.spyOn(gl, "bindBuffer");
      studio.shoot();
      const many = sub.mock.invocationCallOrder.filter((when) => {
        const before = bind.mock.invocationCallOrder.filter((b) => b < when).length;
        return buffers.has(bind.mock.calls[before - 1]?.[1] as WebGLBuffer);
      }).length;
      sub.mockRestore();
      bind.mockRestore();
      return many;
    };
    expect(written()).toBe(0);
    expect(town.paths.cut(at.x, at.y, 4)).toBe(true);
    expect(written()).toBeGreaterThan(0);
    expect(written()).toBe(0);
    for (const p of shores.seen) expect(known.has(p.leaves.mesh)).toBe(true);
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

  test("come with pieces as big as the height asks for, and never with very many", () => {
    const { view } = studio;
    const { x, y } = jungle.land.middle;
    const found: number[] = [];
    for (const height of [25, 60, 200, 400, 800, 1600, 3200, 6400, 17_000]) {
      studio.forgets();
      studio.over(x, y, height, STILL);
      studio.run(0.1);
      const { seen } = view.shores;
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.length, `from ${height} m`).toBeLessThan(60);
      const levels = new Set(seen.map((p) => p.level));
      expect(levels.size, `from ${height} m`).toBe(1);
      found.push(...levels);
      // What is whole does not need the look from far away under it.
      const far = view.shores.lands.get(jungle.land.key)?.far;
      expect(seen.includes(far?.part as never)).toBe(height === 17_000);
    }
    // The further away, the less sharp.
    expect(found).toEqual([...found].sort((a, b) => a - b));
    expect(found[0]).toBe(0);
    expect(new Set(found).size).toBeGreaterThan(4);
  });

  test("are never missing while the pieces come in: under those lies what there is already, and the whole land", () => {
    const { view } = studio;
    const { x, y } = jungle.land.middle;
    studio.forgets();
    // Not what the test before this left behind.
    dropLands(view);
    studio.over(x, y, 800, STILL);
    studio.run(0.1);
    const before = view.shores.seen[0]?.level as number;
    // As somebody who plays: a few pieces in every picture, and not all at once.
    const { spare } = view;
    view.spare = 0;
    try {
      view.camera.height = 200;
      studio.run(1 / 60);
      const { seen } = view.shores;
      const own = Math.min(...seen.map((p) => p.level));
      expect(own).toBeLessThan(before);
      expect(seen[0]).toBe(view.shores.lands.get(jungle.land.key)?.far?.part);
      // The sharpest lies on top, so it comes last.
      expect(seen.at(-1)?.level).toBe(own);
      expect(seen.some((p) => p.level === before)).toBe(true);
      // A moment later the pixels are bigger too, as always from that low. Then all of it is there, in one level and without the rest.
      studio.run(1.5);
      const levels = new Set(view.shores.seen.map((p) => p.level));
      expect(levels.size).toBe(1);
      expect([...levels][0]).toBeLessThan(before);
    } finally {
      view.spare = spare;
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
