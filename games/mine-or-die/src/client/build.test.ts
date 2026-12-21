/**
 * Building with the ghost, as plain functions (spec 1B, "Laying belts", d164): the line a drag
 * makes, its corner, the cut at the belts carried, the slots a confirm draws from, the red tiles
 * (the same answer as the rules), a belt's turn on screen, and the touch order's new rows.
 */
import { describe, expect, it } from "vitest";
import { GROUND, pitCentre } from "../gen";
import { M } from "../messages";
import { createRig } from "../testing";
import type { Rot } from "../types";
import { isPit, tileAt } from "../world";
import {
  buildingKind,
  carried,
  chosenOre,
  dirOf,
  dragGhost,
  follow,
  frontOf,
  ghostTiles,
  grabGhost,
  holdKind,
  IDLE,
  linePath,
  lineTiles,
  moveTo,
  oreOptions,
  pickOre,
  placeProblem,
  planSlots,
  turn,
  unpin,
} from "./builder";
import { createGestures, type GestureHost, TAP_MS } from "./gestures";
import { beltFrom, buildingsIn } from "./scene";

const slot = (item: "belt" | "mine" | "wood", n: number) => ({ item, n });

describe("laying belts (d164)", () => {
  it("a drag of 5 tiles is a line of 5 belts pointing the way the finger went", () => {
    const { path } = linePath({ x: 10, y: 10 }, { x: 14, y: 10 });
    expect(path).toHaveLength(5);
    const belts = lineTiles(path, 0);
    expect(belts.map((b) => b.rot)).toEqual([0, 0, 0, 0, 0]);
    const back = lineTiles(linePath({ x: 10, y: 10 }, { x: 10, y: 6 }).path, 0);
    expect(back.map((b) => b.rot)).toEqual([3, 3, 3, 3, 3]);
  });

  it("the line runs along the axis the finger went furthest on", () => {
    expect(linePath({ x: 0, y: 0 }, { x: 3, y: 1 }).axis).toBe("x");
    expect(linePath({ x: 0, y: 0 }, { x: 1, y: 3 }).axis).toBe("y");
  });

  it("a finger off the axis by a whole tile adds one corner, and the corner belt turns", () => {
    const { path } = linePath({ x: 10, y: 10 }, { x: 13, y: 12 });
    expect(path).toEqual([
      { x: 10, y: 10 },
      { x: 11, y: 10 },
      { x: 12, y: 10 },
      { x: 13, y: 10 },
      { x: 13, y: 11 },
      { x: 13, y: 12 },
    ]);
    const belts = lineTiles(path, 0);
    // Along +x until the corner tile, which turns to +y; then along +y.
    expect(belts.map((b) => b.rot)).toEqual([0, 0, 0, 1, 1, 1]);
    // The corner is fed from the +x belt before it: the art's `from` is that direction.
    expect(belts[3]).toMatchObject({ x: 13, y: 10, rot: 1, from: 0 });
    // A straight belt has no turn.
    expect(belts[1]?.from).toBeNull();
  });

  it("moving back onto the first axis drops the corner", () => {
    let s = holdKind(IDLE, "belt");
    s = grabGhost({ ...s, origin: { x: 10, y: 10 } }, { x: 10, y: 10 }, false);
    s = dragGhost(s, { x: 13, y: 12 }, 99);
    expect(s.path).toHaveLength(6);
    s = dragGhost(s, { x: 13, y: 10 }, 99);
    expect(s.path).toHaveLength(4);
    expect(new Set(s.path?.map((t) => t.y))).toEqual(new Set([10]));
  });

  it("with 3 belts carried the line stops at 3", () => {
    let s = holdKind(IDLE, "belt");
    s = grabGhost({ ...s, origin: { x: 5, y: 5 } }, { x: 5, y: 5 }, false);
    s = dragGhost(s, { x: 12, y: 5 }, 3);
    expect(s.path).toEqual([
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 7, y: 5 },
    ]);
  });

  it("a finger starts the line at the ghost, a mouse where it went down", () => {
    const s = { ...holdKind(IDLE, "belt"), origin: { x: 20, y: 20 } };
    expect(grabGhost(s, { x: 21, y: 22 }, false).grab?.start).toEqual({ x: 20, y: 20 });
    expect(grabGhost(s, { x: 21, y: 22 }, true).grab?.start).toEqual({ x: 21, y: 22 });
    // The finger is not on the start tile: the line goes by how far it travels, not where it is.
    const g = dragGhost(grabGhost(s, { x: 21, y: 22 }, false), { x: 24, y: 22 }, 99);
    expect(g.path?.at(-1)).toEqual({ x: 23, y: 20 });
  });

  it("the turn button turns a single ghost and does nothing to a line", () => {
    let s = holdKind(IDLE, "belt");
    s = turn(s);
    expect(s.rot).toBe(1);
    s = grabGhost({ ...s, origin: { x: 0, y: 0 } }, { x: 0, y: 0 }, false);
    s = dropped(dragGhost(s, { x: 4, y: 0 }, 99));
    expect(s.path).toHaveLength(5);
    expect(turn(s)).toBe(s);
  });

  it("2 belts in the held slot 3 and 2 in slot 1: a line of 4 names slots 3, 3, 1, 1", () => {
    const inv = [null, slot("belt", 2), null, slot("belt", 2), null, slot("wood", 5)];
    expect(planSlots(inv, "belt", 3, 4)).toEqual([3, 3, 1, 1]);
    expect(planSlots(inv, "belt", null, 3)).toEqual([1, 1, 3]);
    // Fewer carried than asked: only what there is.
    expect(planSlots(inv, "belt", 3, 9)).toHaveLength(4);
    expect(carried(inv, "belt")).toBe(4);
  });
});

function dropped<T extends { grab: unknown }>(s: T): T {
  return { ...s, grab: null };
}

describe("the ghost", () => {
  it("follows the player until it is placed, and a held building is the only thing that shows it", () => {
    expect(buildingKind("belt")).toBe("belt");
    expect(buildingKind("wood")).toBeNull();
    let s = holdKind(IDLE, "belt");
    s = follow(s, 10.5, 10.5, 0);
    expect(s.origin).toEqual(frontOf("belt", 10.5, 10.5, 0));
    expect(s.rot).toBe(0);
    s = moveTo(s, { x: 3, y: 4 });
    expect(follow(s, 30.5, 30.5, 1).origin).toEqual({ x: 3, y: 4 });
    expect(unpin(s).pinned).toBe(false);
    expect(follow(unpin(s), 30.5, 30.5, 1).origin).not.toEqual({ x: 3, y: 4 });
  });

  it("a ghost the player turned keeps its turn while it follows", () => {
    let s = turn(holdKind(IDLE, "belt"));
    s = follow(s, 10.5, 10.5, 2);
    expect(s.rot).toBe(1);
  });

  it("a mine's corner is set so its edge is two tiles ahead on every side", () => {
    for (const face of [0, 1, 2, 3] as const) {
      const at = frontOf("mine", 10.5, 10.5, face);
      const xs = [at.x, at.x + 1];
      const ys = [at.y, at.y + 1];
      const dx = [1, 0, -1, 0][face] as number;
      const dy = [0, 1, 0, -1][face] as number;
      // The tile 2 ahead of the player's tile is inside the footprint.
      expect(xs).toContain(10 + 2 * dx);
      expect(ys).toContain(10 + 2 * dy);
    }
  });

  it("dirOf names a neighbour's direction", () => {
    expect(dirOf({ x: 1, y: 1 }, { x: 2, y: 1 })).toBe(0);
    expect(dirOf({ x: 1, y: 1 }, { x: 1, y: 0 })).toBe(3);
    expect(dirOf({ x: 1, y: 1 }, { x: 3, y: 1 })).toBeNull();
  });
});

describe("red ghosts say what the rules say", () => {
  const rig = createRig(1);
  const player = rig.state.players[rig.ids[0] as string] as { x: number; y: number };
  const problem = (kind: "belt" | "mine", x: number, y: number) =>
    placeProblem(rig.state, kind, x, y, player, []);

  it("is red on the pit, on a building, out of reach and on a mine with no ore, green on free ground", () => {
    const free = rig.find(
      (t, x, y) =>
        t.ground === GROUND &&
        !t.tree &&
        t.ore === null &&
        !isPit(rig.state, x, y) &&
        Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y) < 4,
    );
    expect(free).not.toBeNull();
    const f = free as { x: number; y: number };
    expect(problem("belt", f.x, f.y)).toBeNull();
    expect(problem("belt", 64, 64)).toBe(M.cannotBuildThere); // the pit
    expect(problem("belt", f.x + 40, f.y)).toBe(M.tooFar);
    const bare = rig.find((_t, x, y) =>
      [0, 1].every((dx) =>
        [0, 1].every((dy) => {
          const t = tileAt(rig.state, x + dx, y + dy);
          return (
            t.ground === GROUND &&
            !t.tree &&
            t.ore === null &&
            !isPit(rig.state, x + dx, y + dy) &&
            Math.hypot(x + dx + 0.5 - player.x, y + dy + 0.5 - player.y) < 5
          );
        }),
      ),
    ) as { x: number; y: number };
    expect(problem("mine", bare.x, bare.y)).toBe(M.needsOre);
    rig.put("belt", f.x, f.y, 0);
    expect(problem("belt", f.x, f.y)).toBeNull(); // a belt onto a belt turns it (d219)
    rig.put("chest", f.x + 1, f.y, 0);
    expect(problem("belt", f.x + 1, f.y)).toBe(M.cannotBuildThere);
  });

  it("agrees with the rules' own refusals for the same tiles", () => {
    const r = createRig(1, { seed: 77 });
    const me = r.state.players[r.ids[0] as string] as { x: number; y: number };
    let checked = 0;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = Math.floor(me.x) + dx;
        const y = Math.floor(me.y) + dy;
        const client = placeProblem(r.state, "belt", x, y, me, []);
        let rules: string | null = null;
        r.give(0, "belt", 1);
        try {
          r.act(0, { type: "place", slot: 0, item: "belt", x, y, rot: 0 });
        } catch (e) {
          rules = (e as Error).message;
        }
        expect(client, `tile ${x},${y}`).toBe(rules);
        checked++;
      }
    }
    expect(checked).toBe(81);
  });

  it("colours a whole line tile by tile", () => {
    let s = holdKind(IDLE, "belt");
    s = grabGhost({ ...s, origin: { x: 60, y: 64 } }, { x: 60, y: 64 }, false);
    s = dragGhost(s, { x: 65, y: 64 }, 99);
    const tiles = ghostTiles(s, (_k, x) => (x >= 63 && x <= 65 ? M.cannotBuildThere : null));
    expect(tiles.map((t) => t.ok)).toEqual([true, true, true, false, false, false]);
  });
});

describe("what a belt looks like", () => {
  it("is straight with a belt behind it or nothing, and turns toward a side feeder", () => {
    const rig = createRig(1);
    const { x, y } = { x: 20, y: 20 };
    const mid = rig.put("belt", x, y, 0);
    expect(beltFrom(rig.state, mid)).toBeNull();
    rig.put("belt", x - 1, y, 0); // straight behind
    expect(beltFrom(rig.state, mid)).toBeNull();

    const rig2 = createRig(1);
    const corner = rig2.put("belt", x, y, 0);
    rig2.put("belt", x, y - 1, 1 as Rot); // above it, pointing +y into it: a side feeder
    expect(beltFrom(rig2.state, corner)).toBe(1);

    const rig3 = createRig(1);
    const c3 = rig3.put("belt", x, y, 0);
    rig3.put("belt", x, y + 1, 3 as Rot); // below it, pointing -y into it
    expect(beltFrom(rig3.state, c3)).toBe(3);
    // A belt facing back at it does not feed it.
    const rig4 = createRig(1);
    const c4 = rig4.put("belt", x, y, 0);
    rig4.put("belt", x + 1, y, 2 as Rot);
    expect(beltFrom(rig4.state, c4)).toBeNull();
  });

  it("lists the buildings of a box of tiles", () => {
    const rig = createRig(1);
    rig.put("belt", 20, 20, 0);
    rig.put("belt", 40, 40, 0);
    expect(buildingsIn(rig.state, 0, 0, 30, 30).map((b) => b.x)).toEqual([20]);
    expect(buildingsIn(rig.state, 0, 0, 64, 64)).toHaveLength(2);
  });
});

describe("touch order, rows 3 and 5 (1B)", () => {
  interface Calls {
    ghost: string[];
    holds: [number, number][];
    taps: [number, number, boolean | undefined][];
    sticks: number;
  }
  function make() {
    const calls: Calls = { ghost: [], holds: [], taps: [], sticks: 0 };
    const host: GestureHost = {
      stick: () => {
        calls.sticks++;
      },
      tap: (x, y, mouse) => calls.taps.push([x, y, mouse]),
      pinch: () => {},
      ghost: (phase, x, y) => calls.ghost.push(`${phase}:${x},${y}`),
      hold: (x, y) => calls.holds.push([x, y]),
    };
    return { calls, g: createGestures(host) };
  }
  const finger = (id: number, x: number, y: number, extra: object = {}) => ({
    id,
    x,
    y,
    t: 0,
    zone: true,
    control: false,
    ...extra,
  });

  it("3: a touch that starts on the ghost drags it and never steers or taps", () => {
    const { calls, g } = make();
    g.down(finger(1, 200, 600, { ghost: true }));
    g.move(1, 260, 640);
    g.up(1, 260, 640, 100);
    expect(calls.ghost).toEqual(["start:200,600", "move:260,640", "end:260,640"]);
    expect(calls.sticks).toBe(0);
    expect(calls.taps).toEqual([]);
  });

  it("3: a second finger ends a ghost drag without a tap", () => {
    const { calls, g } = make();
    g.down(finger(1, 200, 300, { ghost: true }));
    g.down(finger(2, 260, 300));
    expect(calls.ghost.at(-1)).toBe("end:200,300");
    g.up(1, 200, 300, 50);
    g.up(2, 260, 300, 50);
    expect(calls.taps).toEqual([]);
  });

  it("3: a mouse click on the ghost is a click, a mouse drag is not", () => {
    const { calls, g } = make();
    g.down(finger(1, 100, 100, { ghost: true, mouse: true }));
    g.up(1, 100, 100, 80);
    expect(calls.taps).toEqual([[100, 100, true]]);
    g.down(finger(2, 100, 100, { ghost: true, mouse: true }));
    g.move(2, 160, 100);
    g.up(2, 160, 100, 80);
    expect(calls.taps).toHaveLength(1);
  });

  it("5: a still hold on a building asks to remove it, once, and the lift is no tap", () => {
    const { calls, g } = make();
    g.down(finger(1, 150, 250, { building: true, zone: false }));
    g.hold(1);
    expect(calls.holds).toEqual([[150, 250]]);
    g.up(1, 150, 250, TAP_MS + 10);
    expect(calls.taps).toEqual([]);
  });

  it("5: a thumb resting on a belt in the stick zone is no hold, and can still steer", () => {
    const { calls, g } = make();
    g.down(finger(1, 150, 600, { building: true, zone: true }));
    g.hold(1);
    expect(calls.holds).toEqual([]);
    g.move(1, 200, 600);
    expect(calls.sticks).toBe(1);
    g.up(1, 200, 600, TAP_MS + 100);
    expect(calls.holds).toEqual([]);
    expect(calls.taps).toEqual([]);
  });

  it("5: a touch that moved, lifted or began elsewhere is not a hold", () => {
    const { calls, g } = make();
    g.down(finger(1, 150, 250, { building: true }));
    g.move(1, 190, 250);
    g.hold(1);
    g.up(1, 190, 250, 600);
    g.down(finger(2, 10, 10));
    g.hold(2);
    g.up(2, 10, 10, 600);
    expect(calls.holds).toEqual([]);
  });
});

describe("the chest ghost and the ore of a mine ghost (1B feedback)", () => {
  it("a chest is a building item held like a belt: one tile, two ahead, dragged as one", () => {
    expect(buildingKind("chest")).toBe("chest");
    expect(frontOf("chest", 10.5, 10.5, 0)).toEqual(frontOf("belt", 10.5, 10.5, 0));
    let s = holdKind(IDLE, "chest");
    s = grabGhost({ ...s, origin: { x: 10, y: 10 } }, { x: 10, y: 10 }, false);
    s = dragGhost(s, { x: 14, y: 11 }, 9);
    expect(s.path).toBeNull(); // never a line
    expect(s.origin).toEqual({ x: 14, y: 11 });
  });

  it("a chest is built on bare ground like a belt, with no ore needed, and not out of reach", () => {
    const rig = createRig(1);
    const at = { x: 50, y: 50 };
    const tile = tileAt(rig.state, at.x, at.y);
    expect(tile.ore).toBeNull();
    const me = { x: 50.5, y: 52.5 };
    expect(placeProblem(rig.state, "chest", at.x, at.y, me, [])).toBeNull();
    expect(placeProblem(rig.state, "chest", at.x, at.y, { x: 5, y: 5 }, [])).toBe(M.tooFar);
    const c = pitCentre(rig.state.settings.side);
    expect(placeProblem(rig.state, "chest", c, c, { x: c, y: c + 3 }, [])).toBe(M.cannotBuildThere);
  });

  // Seed 1, tile (50, 46): three iron ore tiles and one coal tile under the 2 x 2.
  const mixed = () => {
    const rig = createRig(1, { seed: 1 });
    const s = { ...holdKind(IDLE, "mine"), origin: { x: 50, y: 46 } };
    return { world: rig.state, s };
  };

  it("lists the kinds under the ghost with their tile counts, and takes the biggest by default", () => {
    const { world, s } = mixed();
    expect(oreOptions(world, s)).toEqual([
      { item: "iron-ore", n: 3 },
      { item: "coal", n: 1 },
    ]);
    expect(chosenOre(world, s)).toBe("iron-ore");
  });

  it("a picked ore is kept while it is under the ghost, and dropped when it is not", () => {
    const { world, s } = mixed();
    const coal = pickOre(s, "coal");
    expect(chosenOre(world, coal)).toBe("coal");
    expect(pickOre(coal, "coal")).toBe(coal); // nothing changes
    // Moved to (100, 42): two copper ore tiles and two stone. Coal is not there: the default
    // stands, and a tie goes to the kind that comes first.
    const moved = { ...coal, origin: { x: 100, y: 42 } };
    expect(chosenOre(world, moved)).toBe("copper-ore");
    // Back over the first spot it is picked again.
    expect(chosenOre(world, { ...moved, origin: { x: 50, y: 46 } })).toBe("coal");
  });

  it("only a mine has ore: a belt or a chest ghost lists none, and holding another building forgets the pick", () => {
    const { world, s } = mixed();
    const belt = { ...holdKind(IDLE, "belt"), origin: s.origin };
    expect(oreOptions(world, belt)).toEqual([]);
    expect(chosenOre(world, belt)).toBeNull();
    expect(pickOre(belt, "coal")).toBe(belt);
    expect(holdKind(pickOre(s, "coal"), "belt").ore).toBeNull();
    expect(holdKind(pickOre(s, "coal"), "mine").ore).toBe("coal"); // the same building: kept
  });
});
