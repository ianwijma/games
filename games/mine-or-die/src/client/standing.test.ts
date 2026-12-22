/**
 * `standing.ts` is the per-tile logic that used to sit inline in the frame loop, moved so the chunk
 * painter draws the same thing. The oracle below is that old loop body, copied; for every tile of the
 * map it must give the same sprite, the same screen point, the same size and the same sort keys.
 */
import { describe, expect, it } from "vitest";
import { H } from "../art/draw";
import type { Sprite, Sprites, TreeKind } from "../art/sprites";
import { type GroundSpec, type RockCapSpec, shadeOf, type WaterSpec } from "../art/terrain";
import type { OreKind } from "../art/things";
import { GROUND, MOUNTAIN, WATER } from "../gen";
import { GROW_TICKS } from "../tuning";
import type { WorldView } from "../world";
import { toScreen, type View } from "./geometry";
import { createTileEnv, flatSpriteAt, type StandingSink, standingAt } from "./standing";
import { createTileReader, type TileView } from "./terrain";

const ORE_KINDS: readonly OreKind[] = ["i", "c", "k", "s"];
const bucket3 = (h: number): number => (h < 1 / 3 ? 1 / 6 : h < 2 / 3 ? 0.5 : 5 / 6);
const bucket2 = (h: number): number => (h < 0.5 ? 0.25 : 0.75);

function fakeSprites(): Sprites {
  const made = new Map<string, Sprite>();
  const sprite = (name: string, args: unknown[]): Sprite => {
    const key = `${name}:${args.map((a) => JSON.stringify(a)).join(":")}`;
    let s = made.get(key);
    if (!s) {
      const canvas = {} as HTMLCanvasElement;
      s = { canvas, w: 10, h: 10, ax: 5, ay: 8, scale: 1, solid: () => true };
      made.set(key, s);
    }
    return s;
  };
  return new Proxy({} as Sprites, {
    get:
      (_t, name) =>
      (...args: unknown[]) =>
        sprite(String(name), args),
  });
}

interface Drawn {
  kind: string;
  k: number;
  pri: number;
  x: number;
  sprite: Sprite | null;
  sx: number;
  sy: number;
  zs: number;
  tall: boolean;
  tx: number;
  ty: number;
}

const world: WorldView = { seed: 7, settings: { side: 128, orePlenty: "normal" }, chunks: {} };
const view: View = { x: 60.3, y: 61.7, zoom: 1.37, w: 900, h: 700 };

describe("what a tile draws", () => {
  it("is what the frame loop drew before it was shared", () => {
    const reader = createTileReader();
    reader.begin(world);
    const sprites = fakeSprites();
    const env = createTileEnv(reader, sprites);
    const tile: TileView = { ground: GROUND, ore: 0, tree: false, stump: false, young: 0 };
    const groundSpec: GroundSpec = {
      kind: "l",
      shade: 0,
      blot: false,
      bankS: false,
      bankE: false,
      speck: 0,
    };
    const waterSpec: WaterSpec = { shallow: false, variant: 0 };
    const capSpec: RockCapSpec = { level: 1, peak: 0, ax: 0, ay: 0, shade: 0 };
    const z = view.zoom;
    const kinds = new Set<string>();

    for (let y = -2; y < 130; y++) {
      for (let x = -2; x < 130; x++) {
        const covered = (x * 7 + y * 3) % 5 === 0;

        // The old loop body.
        const old: Drawn[] = [];
        let oldFlat: Sprite | null = null;
        const add = (
          kind: string,
          k: number,
          pri: number,
          ox: number,
          sprite: Sprite | null,
          at: { x: number; y: number },
          zs: number,
          tall: boolean,
          tx: number,
          ty: number,
        ) => old.push({ kind, k, pri, x: ox, sprite, sx: at.x, sy: at.y, zs, tall, tx, ty });
        reader.tile(x, y, tile);
        const g = tile.ground;
        if (g === MOUNTAIN) {
          const top = reader.top(x, y);
          const level = reader.level(x, y);
          const shade = bucket3(H(x, y, 3));
          const faceS = top - reader.top(x, y + 1);
          const faceE = top - reader.top(x + 1, y);
          if (faceS > 0) {
            const at = toScreen(view, x, y, top - faceS);
            add("rock", x + y, 0, x, sprites.rockFace("S", faceS, shade), at, z, true, x, y);
          }
          if (faceE > 0) {
            const at = toScreen(view, x, y, top - faceE);
            add("rock", x + y, 0, x, sprites.rockFace("E", faceE, shade), at, z, true, x, y);
          }
          capSpec.level = level;
          capSpec.peak = bucket3(H(x, y, 42));
          capSpec.ax = bucket2(H(x, y, 43));
          capSpec.ay = bucket2(H(x, y, 44));
          capSpec.shade = shade;
          const cap = sprites.rockCap(capSpec);
          add("rock", x + y, 0, x, cap, toScreen(view, x, y, top), z, true, x, y);
        } else {
          const hh = H(x, y, 3);
          if (g === WATER) {
            waterSpec.shallow =
              reader.ground(x - 1, y) === GROUND ||
              reader.ground(x + 1, y) === GROUND ||
              reader.ground(x, y - 1) === GROUND ||
              reader.ground(x, y + 1) === GROUND;
            waterSpec.variant = hh <= 0.5 ? 0 : hh < 0.6 ? 1 : 2;
            oldFlat = sprites.water(waterSpec);
          } else {
            const kind = tile.ore > 0 ? (ORE_KINDS[tile.ore - 1] as OreKind) : "l";
            groundSpec.kind = kind;
            groundSpec.shade = shadeOf(hh);
            groundSpec.blot = hh > 0.82;
            groundSpec.bankS = reader.ground(x, y + 1) === WATER;
            groundSpec.bankE = reader.ground(x + 1, y) === WATER;
            groundSpec.speck = Math.floor(H(x, y, 19) * 4);
            oldFlat = sprites.ground(groundSpec);
            if (!covered) {
              if (tile.ore > 0 && H(x, y, 11) < 0.5) {
                const jx = (H(x, y, 12) - 0.5) * 0.5;
                const jy = (H(x, y, 13) - 0.5) * 0.5;
                const at = toScreen(view, x + 0.5 + jx, y + 0.5 + jy);
                at.y += 4 * z;
                const ore = sprites.ore(kind as OreKind);
                add("ore", x + y + 0.5 + jx + jy, 1, x, ore, at, z, false, x, y);
              } else if (tile.tree || tile.stump) {
                const jx = (H(x, y, 6) - 0.5) * 0.6;
                const jy = (H(x, y, 7) - 0.5) * 0.6;
                const at = toScreen(view, x + 0.5 + jx, y + 0.5 + jy);
                const k = x + y + 1 + jx + jy;
                if (tile.stump) {
                  add("stump", k, 1, x, sprites.stump(), at, z, false, x, y);
                } else {
                  const th = H(x, y, 10);
                  const leaf = `leaf${Math.min(3, Math.floor(th * 11))}` as TreeKind;
                  const kindOf: TreeKind = th > 0.7 ? "pine" : th > 0.35 ? "pine-small" : leaf;
                  const size = 0.85 + H(x, y, 9) * 0.35;
                  add("tree", k, 1, x, sprites.tree(kindOf), at, z * size, true, x, y);
                }
              }
            }
          }
        }

        // The shared logic.
        reader.tile(x, y, tile);
        const flat = flatSpriteAt(env, x, y, tile);
        const got: Drawn[] = [];
        const sink: StandingSink = (kind, k, pri, ox, sprite, wx, wy, wz, zr, tall, tx, ty) => {
          const at = toScreen(view, wx, wy, wz);
          got.push({ kind, k, pri, x: ox, sprite, sx: at.x, sy: at.y, zs: z * zr, tall, tx, ty });
        };
        standingAt(env, x, y, tile, covered, sink);

        expect(flat).toBe(oldFlat);
        expect(got).toEqual(old);
        for (const d of got) kinds.add(d.kind);
      }
    }
    // The map has ore, rock and trees (a stump only where a tree was cut: the next test), so the
    // comparison went through every branch.
    expect([...kinds].sort()).toEqual(["ore", "rock", "tree"]);
  });

  it("gives a stump where a tree was cut, and nothing on a covered ground tile", () => {
    const reader = createTileReader();
    const env = createTileEnv(reader, fakeSprites());
    // Find a tree.
    const w: WorldView = { ...world, chunks: {} };
    reader.begin(w);
    const tile: TileView = { ground: GROUND, ore: 0, tree: false, stump: false, young: 0 };
    let found: { x: number; y: number } | null = null;
    for (let y = 0; y < 128 && !found; y++) {
      for (let x = 0; x < 128 && !found; x++) {
        reader.tile(x, y, tile);
        if (tile.tree) found = { x, y };
      }
    }
    expect(found).not.toBeNull();
    const at = found as { x: number; y: number };
    const kinds = (covered: boolean): string[] => {
      const out: string[] = [];
      reader.tile(at.x, at.y, tile);
      standingAt(env, at.x, at.y, tile, covered, (kind) => out.push(kind));
      return out;
    };
    expect(kinds(false)).toEqual(["tree"]);
    expect(kinds(true)).toEqual([]);
    const key = `${Math.floor(at.x / 16)},${Math.floor(at.y / 16)}`;
    const index = (at.y % 16) * 16 + (at.x % 16);
    const cut: WorldView = { ...world, chunks: { [key]: { trees: { [index]: 0 } } } };
    reader.begin(cut);
    expect(kinds(false)).toEqual(["stump"]);
  });
});

describe("a young tree", () => {
  const env = createTileEnv(createTileReader(), fakeSprites());
  const tileOf = (young: 0 | 1 | 2): TileView => ({
    ground: GROUND,
    ore: 0,
    tree: young === 0,
    stump: false,
    young,
  });
  /** What a tile hands the sink: the one standing thing, with the sprite's own name from the proxy. */
  const standing = (x: number, y: number, young: 0 | 1 | 2) => {
    const out: {
      kind: string;
      k: number;
      pri: number;
      sprite: Sprite;
      wx: number;
      wy: number;
      wz: number;
      zr: number;
      tall: boolean;
    }[] = [];
    standingAt(env, x, y, tileOf(young), false, (kind, k, pri, _x, sprite, wx, wy, wz, zr, tall) =>
      out.push({ kind, k, pri, sprite, wx, wy, wz, zr, tall }),
    );
    return out;
  };
  const sprites = env.sprites;

  it("draws each stage of each kind, by the same kind test as the full tree", () => {
    const seen = new Set<string>();
    for (let x = 0; x < 40; x++) {
      const kind = H(x, 5, 10) > 0.35 ? "pine" : "leaf";
      for (const stage of [1, 2] as const) {
        const [d, ...rest] = standing(x, 5, stage);
        expect(rest).toEqual([]);
        expect(d?.sprite).toBe(sprites.youngTree(kind, stage));
        seen.add(`${kind}:${stage}`);
      }
    }
    expect([...seen].sort()).toEqual(["leaf:1", "leaf:2", "pine:1", "pine:2"]);
  });

  it("stands where the full tree stands, sorts like it, is tall, a tree to pick, and has no size factor", () => {
    for (let x = 0; x < 40; x++) {
      const [full] = standing(x, 9, 0);
      for (const stage of [1, 2] as const) {
        const [young] = standing(x, 9, stage);
        expect(young).toMatchObject({
          kind: "tree",
          k: full?.k,
          pri: full?.pri,
          wx: full?.wx,
          wy: full?.wy,
          wz: 0,
          zr: 1,
          tall: true,
        });
      }
      expect(full?.zr).not.toBe(1);
    }
  });

  it("is read by the reader as its stage and not as a tree: the job's tile keeps to full trees", () => {
    const reader = createTileReader();
    const key = "4,4";
    const index = 5 * 16 + 5;
    const read = (
      trees: Record<string, 0 | 1 | 2 | 3>,
      grow?: Record<string, number>,
    ): TileView => {
      reader.begin({ ...world, chunks: { [key]: { trees, ...(grow && { grow }) } } });
      return reader.tile(4 * 16 + 5, 4 * 16 + 5, tileOf(0));
    };
    expect(read({ [index]: 2 }, { [index]: GROW_TICKS })).toMatchObject({ tree: false, young: 1 });
    expect(read({ [index]: 2 }, { [index]: GROW_TICKS / 2 })).toMatchObject({
      tree: false,
      young: 2,
    });
    expect(read({ [index]: 3 })).toMatchObject({ tree: false, stump: false, young: 2 });
    expect(read({ [index]: 1 })).toMatchObject({ tree: true, young: 0 });
    expect(read({ [index]: 0 })).toMatchObject({ tree: false, stump: true, young: 0 });
  });

  it("is not drawn under a building, and a stump is still a stump", () => {
    const covered: string[] = [];
    standingAt(env, 3, 3, tileOf(1), true, (kind) => covered.push(kind));
    expect(covered).toEqual([]);
    const stump: string[] = [];
    standingAt(env, 3, 3, { ...tileOf(0), tree: false, stump: true }, false, (kind) =>
      stump.push(kind),
    );
    expect(stump).toEqual(["stump"]);
  });
});
