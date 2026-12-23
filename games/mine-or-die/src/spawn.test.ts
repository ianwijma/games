/**
 * Where a new player starts (3B, "Nobody is shut in", at joining): a spot with a free box, outside
 * a closed pocket of fewer than `shutInTiles`, and clear of the seated, in the order the spec names:
 * the 20 spots, rings with all three tests, rings without the seats test, rings with the box alone,
 * and last the spot of the next seat index. The steps are told apart on views that are only a
 * `blockedAt`; the three callers (`joinPlayer`, `assignCharacter`, `rejoinState`) on real worlds.
 */
import type { SaveContext } from "@games/game";
import { describe, expect, it } from "vitest";
import { GENERATOR_VERSION, pitCentre } from "./gen";
import { boxFree } from "./move";
import { saves } from "./saves";
import { captureOf } from "./saves.fixtures";
import { freeSpawn, joinPlayer, spawnOf } from "./seats";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import type { Head } from "./types";
import { closedPocket, type WorldView } from "./world";

const C = pitCentre(128);
const CTX: SaveContext = { gameVersion: 18, generatorVersion: GENERATOR_VERSION };

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const head = createRig(1).head;

/** A view of a map that is only `open`: the pit is blocked, and nothing else but what `open` shuts. */
const viewOf = (open: (x: number, y: number) => boolean): WorldView => ({
  seed: 1,
  settings: { side: 128, orePlenty: "normal" },
  chunks: {},
  blockedAt: (x, y) => (Math.abs(x - C) <= 1 && Math.abs(y - C) <= 1) || !open(x, y),
});

/** A state with these seated players, at these places. */
function seated(places: { x: number; y: number }[]): Pick<Head, "settings" | "seats" | "players"> {
  const seats = places.map((_, i) => `s${i}`);
  const players: Head["players"] = {};
  places.forEach((p, i) => {
    players[`s${i}`] = { x: p.x, y: p.y, face: 0, job: null, craft: [] };
  });
  return { settings: head.settings, seats, players };
}

/** The Chebyshev distance of a tile from the pit's middle tile. */
const ring = (x: number, y: number): number => Math.max(Math.abs(x - C), Math.abs(y - C));
const everywhere = () => true;

describe("freeSpawn: the 20 spots", () => {
  it("is the first spot when the map is open and nobody is seated", () => {
    expect(freeSpawn(seated([]), viewOf(everywhere))).toEqual(spawnOf(128, 0));
  });

  it("goes by the seats: the first spot nobody stands near", () => {
    const at = [spawnOf(128, 0), spawnOf(128, 1)];
    expect(freeSpawn(seated(at), viewOf(everywhere))).toEqual(spawnOf(128, 2));
  });

  it("skips a spot whose box is blocked", () => {
    // spot 0 stands on the edge of two tiles: either one blocked is enough
    const open = (x: number, y: number) => !(x === 62 && y === 64);
    expect(freeSpawn(seated([]), viewOf(open))).toEqual(spawnOf(128, 1));
  });

  it("skips a spot inside a closed pocket of fewer than 40 tiles, though its box is free", () => {
    const wall = new Set(["63,66", "65,66", "63,67", "65,67", "64,68"]);
    const open = (x: number, y: number) => !wall.has(`${x},${y}`);
    const view = viewOf(open);
    const spot = spawnOf(128, 3); // two tiles between the pit and the wall
    expect(boxFree(view, spot.x, spot.y)).toBe(true);
    expect(closedPocket(view, Math.floor(spot.x), Math.floor(spot.y))).not.toBeNull();
    const taken = [0, 1, 2].map((i) => spawnOf(128, i));
    expect(freeSpawn(seated(taken), view)).toEqual(spawnOf(128, 4));
  });
});

describe("freeSpawn: the rings", () => {
  /** Everything within `r` tiles of the pit's middle is shut: no one of the 20 spots is any good. */
  const shutWithin = (r: number) => (x: number, y: number) => ring(x, y) > r;

  it("takes the first tile middle on the rings, in a fixed order, when no spot is any good", () => {
    const at = freeSpawn(seated([]), viewOf(shutWithin(8)));
    expect(at).toEqual({ x: C - 9 + 0.5, y: C - 9 + 0.5, face: 0 });
    expect(ring(Math.floor(at.x), Math.floor(at.y))).toBe(9);
  });

  it("... that is clear of the seated", () => {
    const first = { x: C - 9 + 0.5, y: C - 9 + 0.5 };
    const at = freeSpawn(seated([first]), viewOf(shutWithin(8)));
    expect(at).toEqual({ x: C - 7 + 0.5, y: C - 9 + 0.5, face: 1 }); // two tiles on
  });

  it("... and not in a pocket: a closed 4 x 4 room on the near ring is passed by", () => {
    const room = (x: number, y: number) => x >= C - 9 && x <= C - 6 && y >= C - 9 && y <= C - 6;
    const open = (x: number, y: number) => room(x, y) || ring(x, y) >= 14;
    const at = freeSpawn(seated([]), viewOf(open));
    expect(ring(Math.floor(at.x), Math.floor(at.y))).toBe(14);
    expect(at).toEqual({ x: C - 14 + 0.5, y: C - 14 + 0.5, face: 0 });
  });

  it("... without the seats test when everything that is left is next to someone", () => {
    // A room of 6 x 8 = 48 open tiles, far out; six seated players stand about it, none farther than 1 tile from a tile of it
    const x0 = C + 16;
    const y0 = C - 16;
    const open = (x: number, y: number) => x >= x0 && x < x0 + 6 && y >= y0 && y < y0 + 8;
    const standing = [x0 + 1, x0 + 4].flatMap((x) =>
      [y0 + 1, y0 + 4, y0 + 7].map((y) => ({ x: x + 0.5, y: y + 0.5 })),
    );
    const view = viewOf(open);
    expect(closedPocket(view, x0, y0)).toBeNull(); // 48 tiles: room enough
    const at = freeSpawn(seated(standing), view);
    expect(at).toEqual({ x: x0 + 0.5, y: y0 + 0.5, face: 2 }); // the first tile of the room, though crowded
  });

  it("... with the box alone when the only open ground is a closed pocket", () => {
    const x0 = C + 16;
    const y0 = C - 16;
    const open = (x: number, y: number) => x >= x0 && x < x0 + 3 && y >= y0 && y < y0 + 3;
    const view = viewOf(open);
    expect(closedPocket(view, x0, y0)).not.toBeNull(); // 9 tiles: a pocket
    expect(freeSpawn(seated([]), view)).toEqual({ x: x0 + 0.5, y: y0 + 0.5, face: 2 });
  });

  it("... and when nothing is open at all, the spot of the next seat index, as before", () => {
    const view = viewOf(() => false);
    const taken = [0, 1, 2].map((i) => spawnOf(128, i));
    expect(freeSpawn(seated(taken), view)).toEqual(spawnOf(128, 3));
    expect(freeSpawn(seated([]), view)).toEqual(spawnOf(128, 0));
  });

  it("a pocket is a pocket by the tuned size", () => {
    expect(TUNING.shutInTiles).toBe(40);
    const view = viewOf((x, y) => x >= 80 && x < 87 && y >= 50 && y < 56); // 42 tiles
    expect(closedPocket(view, 80, 50)).toBeNull();
    const small = viewOf((x, y) => x >= 80 && x < 86 && y >= 50 && y < 56); // 36 tiles
    expect(closedPocket(small, 80, 50)?.size).toBe(36);
  });
});

describe("the three callers", () => {
  /** The tiles a spot's box touches. */
  const touched = (at: { x: number; y: number }) => {
    const out: { x: number; y: number }[] = [];
    for (const x of new Set([Math.floor(at.x - 0.3), Math.floor(at.x + 0.3)])) {
      for (const y of new Set([Math.floor(at.y - 0.3), Math.floor(at.y + 0.3)])) out.push({ x, y });
    }
    return out;
  };
  const blockSpot = (rig: Rig, at: { x: number; y: number }) => {
    const t = must(touched(at)[0]);
    rig.plant(t.x, t.y);
  };
  /** The walls of a two-tile pocket round spot 2, which stands between the pit and a tree wall. */
  const wallRound = (rig: Rig) => {
    for (const [x, y] of [
      [63, 61],
      [65, 61],
      [63, 62],
      [65, 62],
      [64, 60],
    ] as const) {
      rig.plant(x, y);
    }
  };

  it("joinPlayer: a blocked spot is passed by", () => {
    const rig = createRig(2);
    blockSpot(rig, spawnOf(128, 2));
    joinPlayer(rig.head, rig.world, { id: "late", name: "Lee" }, rig.ctx());
    expect(rig.head.players.late).toMatchObject({ x: spawnOf(128, 3).x, y: spawnOf(128, 3).y });
  });

  it("joinPlayer: a spot in a closed pocket is passed by", () => {
    const rig = createRig(2);
    wallRound(rig);
    joinPlayer(rig.head, rig.world, { id: "late", name: "Lee" }, rig.ctx());
    const at = must(rig.head.players.late);
    expect(at).toMatchObject({ x: spawnOf(128, 3).x, y: spawnOf(128, 3).y });
  });

  it("assignCharacter: a new character is not put in a blocked spot", () => {
    const rig = createRig(2);
    blockSpot(rig, spawnOf(128, 2));
    rig.act(0, { type: "assign", player: "p1", character: null });
    expect(rig.head.players.p1).toMatchObject({ x: spawnOf(128, 3).x, y: spawnOf(128, 3).y });
  });

  it("assignCharacter: nor in a closed pocket", () => {
    const rig = createRig(2);
    wallRound(rig);
    rig.act(0, { type: "assign", player: "p1", character: null });
    expect(rig.head.players.p1).toMatchObject({ x: spawnOf(128, 3).x, y: spawnOf(128, 3).y });
  });

  it("rejoinState: a world opened in a new room puts new characters on free ground", () => {
    const saved = createRig(1);
    blockSpot(saved, spawnOf(128, 0));
    blockSpot(saved, spawnOf(128, 1));
    wallRound(saved);
    const out = must(
      saves.rejoin?.(
        saves.fromSave(JSON.parse(JSON.stringify(captureOf(saved).world)), CTX),
        createRig(3).head,
        {
          ...CTX,
          mode: "continue",
          owner: "p0",
        },
      ),
    );
    const places = out.state.head.seats.map((id) => must(out.state.head.players[id]));
    expect(places).toHaveLength(3);
    const view: WorldView = { ...saved.world, seed: saved.head.seed };
    for (const p of places) {
      expect(boxFree(view, p.x, p.y)).toBe(true);
      expect(closedPocket(view, Math.floor(p.x), Math.floor(p.y))).toBeNull();
    }
    // spots 0 and 1 are blocked and spot 2 is in the pocket: the first start is spot 3
    expect(places[0]).toMatchObject({ x: spawnOf(128, 3).x, y: spawnOf(128, 3).y });
    expect(new Set(places.map((p) => `${p.x},${p.y}`)).size).toBe(3);
  });
});
