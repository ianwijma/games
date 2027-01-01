/**
 * What is drawn where a pier broke, box by box: the posts that still stand, ragged ends, boards that float, and the parts that floated away
 * whole. Nothing is drawn here: it only says what would be. `rafts.json` has every box of a few small moments. The holes in the ground below
 * it are up to `piers.ts`, and `frames.test.ts` has all of it in a real city.
 */
import { describe, expect, test } from "vitest";
import { pinsIn } from "../map/testpins";
import { along, deck, paperPier } from "../play/testrafts";
import type { World } from "../play/world";
import { NAMED } from "./drawers";
import type { Life } from "./life";
import type { Street } from "./part";

const pinned = pinsIn(new URL("./rafts.json", import.meta.url));
type Pier = ReturnType<typeof paperPier>;
const WIDE = { x0: 0, y0: 0, x1: 200, y1: 200 };

/** Every call of one line in the list of drawers, to a tenth of a millimetre. */
function drawn(line: "rafts" | "stumps", pier: Pier, { view = WIDE, clock = 2.3 } = {}) {
  const said: string[] = [];
  const text = (v: unknown): string =>
    Array.isArray(v) ? v.map(text).join(",") : String(Math.round(Number(v) * 1e4) / 1e4 + 0);
  const says =
    (what: string) =>
    (...given: unknown[]) => {
      said.push([what, ...given.map(text)].join(" "));
      return solids;
    };
  const solids = { at: says("at"), box: says("box"), round: says("round") };
  const { rafts, planks } = pier;
  const town = { rafts, ground: { torn: planks.holes.size > 0 ? planks : null } };
  const life = { solids } as unknown as Life;
  const at = { life, world: { town } as unknown as World, view, clock };
  NAMED[line].street(at as unknown as Street);
  return said;
}
const starts = (all: readonly string[], what: string) => all.filter((l) => l.startsWith(what));
/** These pieces are gone. */
function breaks(pier: Pier, ...which: number[]) {
  for (const k of which) pier.planks.tell(pier.all[k]?.key ?? "", true);
  return pier;
}

describe("a part that floats", () => {
  test("has its boards across, and a beam along every side where it ends", () => {
    const pier = paperPier();
    pier.rafts.launch(pier.all);
    pinned("as it came loose", drawn("rafts", pier));
    // Six pieces. Only of the sides where nothing hangs on.
    expect(starts(drawn("rafts", pier), "box")).toHaveLength(6 + 14);
  });
  test("is turned as it floats, and has more ends when a piece is gone", () => {
    const pier = paperPier();
    const raft = pier.rafts.launch(pier.all);
    raft.place({ x: 70, y: 90, dir: 1.1 });
    pier.rafts.loses(pier.all[3]?.key ?? "");
    pinned("in two parts", drawn("rafts", pier));
  });
  test("is there as soon as its edge is on the screen, and six metres before that", () => {
    const pier = paperPier([["1:1", deck(0, 0, 9, 3, true)]]);
    const raft = pier.rafts.launch(pier.all);
    const far = raft.far + 6;
    const view = { x0: 100, y0: 100, x1: 140, y1: 130 };
    const seen = (x: number, y: number) => {
      raft.place({ x, y, dir: 0 });
      return drawn("rafts", pier, { view }).length > 0;
    };
    const edge = (at: (off: number) => [number, number]) =>
      [0.01, -0.01].map((o) => seen(...at(o)));
    expect(edge((o) => [100 - far + o, 110])).toEqual([true, false]);
    expect(edge((o) => [140 + far - o, 110])).toEqual([true, false]);
    expect(edge((o) => [120, 100 - far + o])).toEqual([true, false]);
    expect(edge((o) => [120, 130 + far - o])).toEqual([true, false]);
    // One that nobody sees does not hide the next one.
    raft.place({ x: -900, y: 0, dir: 0 });
    pier.rafts.launch(pier.all, { x: 120, y: 110, dir: 0 });
    expect(starts(drawn("rafts", pier, { view }), "at")).toHaveLength(3);
    raft.place({ x: 120, y: -900, dir: 0 });
    expect(starts(drawn("rafts", pier, { view }), "at")).toHaveLength(3);
  });
});

describe("where a piece is gone", () => {
  test("two posts stand, what is whole beside it has ragged ends, and three boards float", () => {
    const pier = breaks(paperPier(), 1);
    pinned("one is gone", drawn("stumps", pier));
    // Only the boards are somewhere else by then.
    const [now, later] = [2.3, 61].map((clock) => drawn("stumps", pier, { clock }));
    expect(later?.slice(0, -6)).toEqual(now?.slice(0, -6));
    pinned("a while later", later?.slice(-6));
  });
  test("two beside each other have no ends between them", () => {
    pinned("the corner is gone", drawn("stumps", breaks(paperPier(), 3, 4)));
  });
  test("of a narrow one there are never less than three ends, and of a wide one more", () => {
    /** Both pieces beside the middle one. */
    const ends = (wide: number) => {
      const pier = breaks(paperPier([["1:1", deck(50, 50, 59, 50 + wide, true)]]), 1);
      return starts(drawn("stumps", pier), "box").length - 3;
    };
    expect([1, 2, 3, 4.4].map(ends)).toEqual([6, 6, 8, 12]);
  });
  test("what floated away whole only leaves its posts", () => {
    const pier = breaks(paperPier(), 1, 2);
    pier.rafts.floated.add(pier.all[1]?.key ?? "");
    const all = drawn("stumps", pier);
    const [x = 0, y = 0] = along(4.5, 1.5);
    const near = (v: number) => String(Math.round(v * 1e4) / 1e4);
    expect(all[0]).toBe(`at ${near(x)} ${near(y)} ${near(Math.cos(0.4))} ${near(Math.sin(0.4))}`);
    // Four of each, and then the next piece begins.
    expect(all.slice(1, 5).every((l) => l.startsWith("round"))).toBe(true);
    expect(all[5]?.startsWith("at")).toBe(true);
    expect(starts(all, "round")).toHaveLength(8);
    expect(starts(all, "box").length).toBeGreaterThan(3);
  });
  test("nothing is there while all piers are whole, or the hole is far from the screen", () => {
    expect(drawn("stumps", paperPier())).toEqual([]);
    const view = { x0: 300, y0: 0, x1: 400, y1: 200 };
    expect(drawn("stumps", breaks(paperPier(), 1), { view })).toEqual([]);
  });
});
