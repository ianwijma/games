/** What is left of a building that nobody can walk into, when bites are out of it: what stands there, and who sees it. */
import { afterEach, describe, expect, test, vi } from "vitest";
import type { House } from "../../map/finder";
import { biteOf, blocksOf, holeOf } from "../bites";
import { askew, begin, city, codeOf, isSolid, onHouse, square } from "./teststands";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
afterEach(() => vi.restoreAllMocks());

const nameOf = (h: House, part: number, side: number, n: number) =>
  `bite:${h.island}:${h.index}:${part}:${side}:${n}`;
/** One of a single block, and one of more parts: both askew, without a shop, and no car park. */
const [PLAIN, PARTS] = (() => {
  const { stands, flow } = begin();
  const found: (House | undefined)[] = [undefined, undefined];
  for (const h of askew(flow)) {
    const parts = blocksOf(city, h);
    if (stands.unitsOf(h).length > 0 || stands.garages.of(h) || h.width < 8 || h.depth < 8)
      continue;
    if (parts.length === 1) found[0] ??= h;
    else if (parts.length > 1) found[1] ??= h;
    if (found[0] && found[1]) break;
  }
  return found as [House, House];
})();

describe("bites out of a building", () => {
  test("its parts are worked out once", () => {
    const { stands } = begin();
    expect(stands.blocksOf(PARTS)).toEqual(blocksOf(city, PARTS));
    expect(stands.blocksOf(PARTS)).toBe(stands.blocksOf(PARTS));
    expect(stands.blocksOf(PLAIN)).toEqual(blocksOf(city, PLAIN));
  });

  test.each([
    ["one block", PLAIN],
    ["more parts", PARTS],
  ])("of %s only the bite is gone, and the rest stands where it stood", (_, h) => {
    const { stands } = begin();
    const blocks = blocksOf(city, h);
    const part = blocks[0]?.part ?? 0;
    const names = [nameOf(h, part, 0, 0), nameOf(h, part, 1, 1)];
    const before = stands.wallsOf(h);
    for (const name of names) stands.take(name, h.x, h.y);
    const after = stands.wallsOf(h);
    const holes = names.map((name) => holeOf(blocks, name));
    let [gone, left] = [0, 0];
    for (let a = -h.width / 2 - 1; a < h.width / 2 + 1; a += 0.53) {
      for (let b = -h.depth / 2 - 1; b < h.depth / 2 + 1; b += 0.53) {
        const spot = onHouse(h, a, b);
        const inHole = holes.some((r) => r && a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1);
        const was = isSolid(before, spot);
        expect(isSolid(after, spot), `${a}, ${b}`).toBe(was && !inHole);
        if (was && inHole) gone++;
        if (was && !inHole) left++;
      }
    }
    expect(gone).toBeGreaterThan(20);
    expect(left).toBeGreaterThan(40);
    for (const w of after) expect(w).toMatchObject({ vx: 0, vy: 0, spin: 0, mass: 0 });
    for (const name of names) stands.bringBack(name, h.x, h.y);
    expect(codeOf(stands.wallsOf(h))).toEqual(codeOf(before));
  });

  test("who shows them gets those close by, the closest first", () => {
    const { stands, asks } = begin();
    const names = [nameOf(PLAIN, 0, 2, 0), nameOf(PLAIN, 0, 0, 1), nameOf(PLAIN, 0, 1, 0)];
    const part = blocksOf(city, PLAIN)[0]?.part ?? 0;
    const own = names.map((n) => n.replace(/^(bite:\d+:\d+):0/, `$1:${part}`));
    // Nothing is broken, so nobody looks for a house.
    expect(stands.bitesNear(PLAIN.x, PLAIN.y, 40)).toEqual([]);
    expect(asks).not.toHaveBeenCalled();
    for (const name of own) stands.take(name, PLAIN.x, PLAIN.y);
    const blocks = blocksOf(city, PLAIN);
    for (const [a, b] of [
      [0, -30],
      [0, 30],
      [30, 0],
      [-30, 0],
    ] as const) {
      const [x, y] = onHouse(PLAIN, a, b);
      const far = (o: { x: number; y: number }) => Math.hypot(o.x - x, o.y - y);
      const all = own.map((name) => biteOf(PLAIN, blocks, name) as { x: number; y: number });
      asks.mockClear();
      const seen = stands.bitesNear(x, y, 41);
      expect(seen).toEqual([...all].sort((p, q) => far(p) - far(q)));
      expect(asks.mock.calls).toEqual([square(x, y, 41)]);
      // The same ones in every picture: who draws them keeps what it made of each.
      expect(stands.bitesNear(x, y, 41)[0]).toBe(seen[0]);
    }
  });

  test("a name that fits nothing of this building is no bite", () => {
    const { stands } = begin();
    const before = codeOf(stands.wallsOf(PLAIN));
    stands.take(nameOf(PLAIN, 0, 0, 999), PLAIN.x, PLAIN.y);
    const asked = vi.spyOn(stands, "blocksOf");
    // That it is none is remembered too: nobody works it out again in the next picture.
    for (let k = 0; k < 3; k++) expect(stands.bitesNear(PLAIN.x, PLAIN.y, 20)).toEqual([]);
    expect(asked).toHaveBeenCalledTimes(1);
    const now = stands.wallsOf(PLAIN);
    expect(codeOf(now).count).toBe(before.count);
  });
});
