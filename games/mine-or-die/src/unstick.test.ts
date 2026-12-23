/**
 * Nobody stays stuck: a character whose box is not free (a ghost left it inside a wall) steps to
 * the nearest free tile that is no closed pocket, when a world is loaded, on `rejoin` and on the
 * let-in. A ghost stays where it is, and a character who stands well does not move at all.
 */
import { readdirSync, readFileSync } from "node:fs";
import { loadSave, type SaveContext } from "@games/game";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assignCharacter } from "./characters";
import { GENERATOR_VERSION } from "./gen";
import { boxFree, nearestFree } from "./move";
import { withoutTools } from "./notools";
import { saves, toSave } from "./saves";
import { leaveACharacter, saveGame } from "./saves.fixtures";
import { joinPlayer, leavePlayer } from "./seats";
import { createRig, type Rig } from "./testing";
import type { Head, WorldData } from "./types";
import { closedPocket, isBlocked, type WorldView } from "./world";

/** `off.on` switches the rule off, to compare a load with and without it. */
const off = vi.hoisted(() => ({ on: false }));
vi.mock("./unstick", async (original) => {
  const real = await original<typeof import("./unstick")>();
  return {
    unstick: (...args: Parameters<typeof real.unstick>) => {
      if (!off.on) real.unstick(...args);
    },
  };
});
afterEach(() => {
  off.on = false;
});

const CTX: SaveContext = { gameVersion: saveGame.version, generatorVersion: GENERATOR_VERSION };
const DEVICE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

/** The middle of the first tile of the world a body cannot stand on. */
function wallOf(rig: Rig): { x: number; y: number } {
  const side = rig.head.settings.side;
  for (let y = 1; y < side; y++) {
    for (let x = 1; x < side; x++) {
      if (isBlocked(rig.world, x, y)) return { x: x + 0.5, y: y + 0.5 };
    }
  }
  throw new Error("no wall in the world");
}

/** Puts seat p0 as a ghost inside a wall. */
function ghostInWall(rig: Rig): { x: number; y: number } {
  const wall = wallOf(rig);
  Object.assign(rig.head.players.p0 as object, { ghost: true, ...wall });
  return wall;
}

const load = (rig: Rig) =>
  saves.fromSave(JSON.parse(JSON.stringify(toSave(rig.head, rig.world))), CTX);
const viewOf = (data: unknown) => data as WorldData;

describe("a stuck character gets out", () => {
  it("after an import: rejoin drops the ghost and moves them out of the wall", () => {
    const rig = createRig(2, { seed: 7 });
    ghostInWall(rig);
    const current = structuredClone(rig.head) as Head;
    delete current.players.p0?.ghost;
    // The seat picked the saved character (a `fresh` one would get a new figure beside the pit).
    for (const play of Object.values(current.plays)) delete play.fresh;
    const out = saves.rejoin?.(load(rig), current, { ...CTX, mode: "continue", owner: "p0" });
    const p = out?.state.head.players.p0;
    if (!out || !p) throw new Error("no player");
    expect(p.ghost).toBeUndefined();
    expect(boxFree(viewOf(out.state.world), p.x, p.y)).toBe(true);
  });

  it("a ghost who left inside a wall and is let in later", () => {
    const rig = createRig(2, { seed: 7 });
    const id = "p2";
    rig.head.picks[id] = { c: null, device: DEVICE };
    joinPlayer(rig.head, rig.world, { id, name: "Dana" }, rig.ctx());
    Object.assign(rig.head.players[id] as object, { ghost: true, ...wallOf(rig) });
    const c = rig.head.plays[id]?.c as string;
    leavePlayer(rig.head, rig.world, id, rig.ctx());
    expect(boxFree(rig.world, rig.head.characters[c]!.x, rig.head.characters[c]!.y)).toBe(false);
    rig.head.picks[id] = { c, device: DEVICE };
    joinPlayer(rig.head, rig.world, { id, name: "Dana" }, rig.ctx());
    const p = rig.head.players[id];
    if (!p) throw new Error("no player");
    expect(boxFree(rig.world, p.x, p.y)).toBe(true);
  });

  it("a character a ghost left inside a wall, assigned to a seat by the owner", () => {
    const rig = createRig(2, { seed: 7 });
    leaveACharacter(rig, "p2", "Dana", DEVICE);
    const ch = Object.values(rig.head.characters)[0];
    if (!ch) throw new Error("no character");
    const wall = wallOf(rig);
    Object.assign(ch, wall);
    const at = nearestFree(rig.world, wall.x, wall.y);
    assignCharacter(
      rig.head,
      rig.world,
      { type: "assign", player: "p1", character: ch.id },
      () => {},
    );
    expect(rig.head.players.p1).toMatchObject(at as object);
  });

  it("on load: a stuck seat and a stuck offline character, a preview's ghost is left alone", () => {
    const rig = createRig(2, { seed: 7 });
    leaveACharacter(rig, "p2", "Dana", DEVICE);
    const wall = ghostInWall(rig);
    Object.assign(rig.head.players.p1 as object, wall);
    const ch = Object.values(rig.head.characters)[0];
    if (!ch) throw new Error("no character");
    Object.assign(ch, wall);
    const { head, world } = load(rig);
    expect(head.players.p0).toMatchObject({ ghost: true, ...wall });
    for (const q of [head.players.p1, head.characters[ch.id]]) {
      expect(boxFree(viewOf(world), q!.x, q!.y)).toBe(true);
    }
    // The release takes the cheat off, and the ghost steps out too.
    withoutTools(head, world as never);
    const p = head.players.p0;
    expect(boxFree(viewOf(world), p!.x, p!.y)).toBe(true);
  });

  it("never to a tile in a closed pocket", () => {
    // Walls up to x = 20, but for the tile the body is in the way to: one open tile, walled in.
    const world: WorldView = {
      seed: 1,
      settings: { side: 64, orePlenty: "normal" },
      chunks: {},
      blockedAt: (x, y) => x < 20 && !(x === 11 && y === 10),
    };
    expect(closedPocket(world, 11, 10)).not.toBeNull();
    const at = nearestFree(world, 10.5, 10.5);
    expect(at).toEqual({ x: 20.5, y: 10.5 });
  });
});

describe("who stands well does not move", () => {
  const dir = new URL("../test/saves/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

  it("the five stored saves load byte for byte as without the rule", () => {
    expect(files).toHaveLength(5);
    for (const file of files) {
      const text = readFileSync(new URL(file, dir), "utf8");
      const on = loadSave(saveGame, JSON.parse(text));
      off.on = true;
      const without = loadSave(saveGame, JSON.parse(text));
      off.on = false;
      expect(on.ok, file).toBe(true);
      expect(JSON.stringify(on), file).toBe(JSON.stringify(without));
    }
  });

  it("a world with offline characters standing well is unchanged", () => {
    const rig = createRig(2, { seed: 7 });
    leaveACharacter(rig, "p2", "Dana", DEVICE);
    leaveACharacter(rig, "p3", "Eli", DEVICE);
    const on = load(rig);
    off.on = true;
    expect(JSON.stringify(on)).toBe(JSON.stringify(load(rig)));
    expect(on.head.characters).toEqual(rig.head.characters);
  });
});
