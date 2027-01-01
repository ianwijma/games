/**
 * Who buys boats, on the town alone: what of its piers, its water and its cranes counts for where they are. The sea is made by hand: see
 * `play/town/testsea.ts`. Along a quay on paper: `rules-docks.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { start } from "../../play/town/testsea";
import { docksIn } from "./rules-docks";

vi.setConfig({ testTimeout: 60_000 });
const near6 = (n: number) => expect.closeTo(n, 6);

/** One boat at a quay of which the edge is 2.5 metres from it. `dry`: which part of that quay is there, in metres along it. */
function atQuay(dry: (along: number) => boolean = () => true) {
  const sea = start();
  const { town, flow, ground, moored, thing } = sea;
  const k = thing(500, 0, { key: "moor:x:1", what: "car" });
  moored.push(k);
  const [nx, ny] = [Math.cos(1.1), Math.sin(1.1)];
  /** So many metres along the quay from the boat, and so many towards the land. */
  const spot = (along: number, deep: number) => ({
    ...{ x: k.x - ny * along + nx * deep, y: k.y + nx * along + ny * deep },
  });
  const isWet = (x: number, y: number) => {
    const [ex, ey] = [x - k.x, y - k.y];
    return ex * nx + ey * ny < 2.5 || !dry(ey * nx - ex * ny);
  };
  Object.assign(ground, { wet: isWet });
  vi.spyOn(ground, "at").mockImplementation((x, y) => ({ water: isWet(x, y), grip: 1, drag: 0 }));
  const berth = vi.spyOn(town, "berth").mockReturnValue(spot(0, 2));
  const clear = vi.spyOn(flow.works, "isClear").mockReturnValue(true);
  return { sea, k, spot, nx, ny, berth, clear };
}
const closeTo = ({ x, y }: { x: number; y: number }) => ({ x: near6(x), y: near6(y) });

test("who buys boats lies along the pier, and stands three metres from its edge", () => {
  const { sea, k, spot, nx, ny, berth, clear } = atQuay();
  // Eight metres from the boat that lies there. A usual boat has its side 1.2 metres from its middle, and 1.5 further it is dry.
  expect(docksIn(sea.town)).toEqual([
    { ...closeTo(spot(8, 0)), dx: near6(nx), dy: near6(ny), foot: closeTo(spot(8, 5.7)) },
  ]);
  expect(berth).toHaveBeenCalledWith(k);
  expect(clear.mock.calls.every(([, , far]) => far === 6)).toBe(true);
  // Not where a crane is at work.
  clear.mockImplementation((x, y) => Math.hypot(x - spot(8, 0).x, y - spot(8, 0).y) > 1);
  expect(docksIn(sea.town)).toMatchObject([closeTo(spot(-8, 0))]);
  clear.mockReturnValue(false);
  expect(docksIn(sea.town)).toEqual([]);
});

test("the edge is looked for along the whole of a usual boat, and without one nobody buys there", () => {
  // Only a quarter of its length from its middle there is a quay.
  const { sea, spot } = atQuay((along) => Math.abs(Math.abs(along - 8) - 1.9) < 0.3);
  const [dock] = docksIn(sea.town);
  expect(dock).toMatchObject(closeTo(spot(8, 0)));
  const foot = [6.25, 9.75].map((along) => spot(along, 5.7));
  const { x, y } = dock?.foot ?? { x: 0, y: 0 };
  expect(Math.min(...foot.map((p) => Math.hypot(p.x - x, p.y - y)))).toBeLessThan(1e-6);
  expect(docksIn(atQuay(() => false).sea.town)).toEqual([]);
});
