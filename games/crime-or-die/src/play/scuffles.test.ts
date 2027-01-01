/**
 * What it costs whoever plays when somebody in a shop hits back or shoots (decisions 561 to 563). The shop is one of paper with the people
 * of the game, see `shops/testinside.ts`, and the player only writes down what they get. Who hits, and when, is in
 * `shops/trouble-after.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { hash, unit } from "../map/num";
import { BRAWLS, type Tool } from "../people/temper";
import { lookFor } from "../shops/jobs";
import type { Person } from "../shops/person";
import { paperShop, put, who } from "../shops/testinside";
import { chanceOf } from "./law";
import { Scuffles } from "./scuffles";
import type { World } from "./world";

const [A, B] = [50, 6.3];
/** Somebody who plays, in a shop with a customer and a guard, and who of them hits. They stand on the map at a slant. */
function fight(
  tool: Tool,
  off: readonly [da: number, db: number],
  by: "guest" | "guard" = "guest",
) {
  const s = paperShop({ guests: 1, guards: 1 });
  const p = put(who[by === "guest" ? "guests" : "guards"](s)[0] as Person, A, B);
  const [x, y] = s.toMap(A + off[0], B + off[1]);
  const said = { noise: [] as unknown[], beaten: [] as unknown[][], seen: [] as unknown[][] };
  const me = {
    hero: { x, y, h: 1.5, v: 0 },
    vitals: { condition: "up" },
    mess: { noise: (...what: unknown[]) => said.noise.push(what) },
    fight: {
      beaten: (...what: unknown[]) => said.beaten.push(what),
      seen: (...what: unknown[]) => said.seen.push(what),
    },
  };
  const foe = { mine: true, threat: 0, spot: () => null };
  const nerve = {
    does: "fights",
    left: 9,
    at: null,
    foe,
    tool,
    rests: 0,
    swung: 0,
    again: 0,
    side: 1,
  };
  Object.assign(p, { nerve });
  const scuffles = new Scuffles(me as unknown as World);
  const hits = (many = 1) => {
    for (let k = 0; k < many; k++) s.nerves.blows.push(p);
    scuffles.step(s);
  };
  return { s, p, me, said, foe, hits, far: Math.hypot(...off) };
}
/** Which way that is on the map: the front runs along (0.6, -0.8), and inwards is (0.8, 0.6). */
const onMap = ([da, db]: readonly [number, number]) => {
  const long = Math.hypot(da, db);
  return [(da * 0.6 + db * 0.8) / long, (-da * 0.8 + db * 0.6) / long] as const;
};
const close = (v: number) => expect.closeTo(v, 9);

describe("a blow", () => {
  test("hurts as much as that weapon does, and pushes them away", () => {
    for (const [tool, noise] of [
      ["fists", "punch"],
      ["bat", "whack"],
      ["knife", "punch"],
    ] as const) {
      const off = [0.6, -1.1] as const;
      const { me, said, hits, s } = fight(tool, off);
      hits();
      const { hurts, push } = BRAWLS[tool];
      const [c, d] = onMap(off);
      expect(said.beaten, tool).toEqual([[hurts, close(c * push), close(d * push), "street"]]);
      expect(said.noise, tool).toEqual([[noise, me.hero.x, me.hero.y]]);
      expect([said.seen, s.nerves.blows], tool).toEqual([[], []]);
    }
  });
  test("of a guard is less, because they know when to stop", () => {
    const { said, hits } = fight("bat", [1, 0], "guard");
    hits();
    expect(said.beaten[0]?.[0]).toBe(BRAWLS.bat.hurts * 0.75);
    expect(said.beaten[0]?.[3]).toBe("guard");
  });
  test("says who it was", () => {
    const { said, hits, p } = fight("fists", [1, 0]);
    p.look = lookFor("officer", 1);
    hits();
    expect(said.beaten[0]?.[3]).toBe("police");
  });
  test("from who stands on the same spot pushes nobody", () => {
    const { said, hits } = fight("fists", [0, 0]);
    hits();
    expect(said.beaten[0]?.slice(1, 3).map((v) => Math.abs(v as number))).toEqual([0, 0]);
  });
  test("each one counts, and only once", () => {
    const { said, hits } = fight("fists", [1, 0]);
    hits(3);
    expect(said.beaten).toHaveLength(3);
    hits(0);
    expect(said.beaten).toHaveLength(3);
  });
  test("is not for them when it is about a friend, they are not up, or it is over already", () => {
    const friend = fight("fists", [1, 0]);
    friend.foe.mine = false;
    friend.hits();
    const lies = fight("fists", [1, 0]);
    lies.me.vitals.condition = "out";
    lies.hits();
    const over = fight("fists", [1, 0]);
    over.p.nerve = undefined;
    over.hits();
    const nobody = fight("fists", [1, 0]);
    Object.assign(nobody.p.nerve as object, { foe: null });
    nobody.hits();
    for (const { said, s } of [friend, lies, over, nobody]) {
      expect(said).toEqual({ noise: [], beaten: [], seen: [] });
      // But it is done with.
      expect(s.nerves.blows).toEqual([]);
    }
  });
});

describe("a shot", () => {
  /** Shot number so much, as the rule has it: whether it hits, and how far beside them it goes otherwise. */
  const dice = (n: number) => [0, 1].map((k) => unit(hash(n, k, 29, 97))) as [number, number];
  test("hits as often as that gun does from there, and misses on either side", () => {
    for (const [tool, number, by, skill] of [
      ["pistol", "pistol", "guest", 1],
      ["shotgun", "shotgun", "guest", 1],
      ["pistol", "pistol", "guard", 1.15],
    ] as const) {
      // Not along a street of the map, or one of both directions is nothing.
      const off = [4, 3] as const;
      const { s, p, me, said, hits, far } = fight(tool, off, by);
      const { aims = 0, hurts, push } = BRAWLS[tool];
      hits(40);
      const [c, d] = onMap(off);
      const straight = Math.atan2(d, c);
      const [x, y] = s.toMap(p.a, p.b);
      const sides = new Set<number>();
      let landed = 0;
      for (let n = 0; n < 40; n++) {
        const [a, b] = dice(n);
        const lands = a < chanceOf(aims * skill, far, 0, false);
        const beside = lands ? 0 : (b < 0.5 ? -1 : 1) * Math.atan2(0.8 + b * 1.8, far);
        sides.add(Math.sign(beside));
        const dir = straight + beside;
        const [from] = said.seen[n] as [{ x: number; y: number; h: number; dir: number }];
        const which = `shot ${n} with a ${tool} of a ${by}`;
        expect(Math.cos(from.dir - dir), which).toBeCloseTo(1, 9);
        expect([from.x, from.y, from.h], which).toEqual([
          ...[close(x + Math.cos(dir) * 0.6), close(y + Math.sin(dir) * 0.6), me.hero.h],
        ]);
        if (!lands) continue;
        const how = by === "guard" ? "guard" : "street";
        expect(said.beaten[landed], which).toEqual([hurts, close(c * push), close(d * push), how]);
        landed++;
      }
      const all = `a ${tool} of a ${by}`;
      expect(said.beaten, all).toHaveLength(landed);
      expect([...sides].sort(), all).toEqual([-1, 0, 1]);
      expect(new Set(said.seen.map(([, arm]) => arm)), all).toEqual(new Set([numberOf(number)]));
      expect(said.noise, all).toEqual([]);
    }
  });
  test("is harder on who runs", () => {
    /** How many of 200 shots hit who goes that fast on foot. */
    const landed = (v: number) => {
      const { me, said, hits, far } = fight("pistol", [3, 4]);
      me.hero.v = v;
      hits(200);
      const all = Array.from({ length: 200 }, (_, n) => dice(n)[0]);
      const least = chanceOf(BRAWLS.pistol.aims ?? 0, far, v, false);
      expect(said.beaten).toHaveLength(all.filter((a) => a < least).length);
      return said.beaten.length;
    };
    expect(landed(6)).toBeLessThan(landed(3));
    expect(landed(3)).toBeLessThan(landed(0));
  });
  test("from closer than two metres goes no further beside them than from two", () => {
    const { said, hits } = fight("pistol", [1, 0]);
    hits(40);
    const [c, d] = onMap([1, 0]);
    const off = said.seen.map(([from]) =>
      Math.acos(Math.min(1, dot(from as { dir: number }, c, d))),
    );
    const missed = off.filter((v) => v > 1e-3);
    expect(missed.length).toBeGreaterThan(5);
    expect(Math.max(...missed)).toBeLessThan(Math.atan2(2.6, 2));
    expect(Math.min(...missed)).toBeGreaterThan(Math.atan2(0.8, 2));
  });
  test("is heard by everybody in there", () => {
    const { s, p, hits } = fight("pistol", [3, 4]);
    const panic = vi.spyOn(s, "panic");
    hits();
    expect(panic.mock.calls).toEqual([[p, "shot"]]);
  });
});
const dot = ({ dir }: { dir: number }, c: number, d: number) =>
  Math.cos(dir) * c + Math.sin(dir) * d;
/** Which number a weapon has on the wire: written out, because that may never change. */
const numberOf = (arm: "pistol" | "shotgun"): number => ({ pistol: 2, shotgun: 4 })[arm];
