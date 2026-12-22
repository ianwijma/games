/**
 * A chest is drawn as one picture with a shadow on the ground, says "Full" over itself when the
 * host said so, and a mine ghost wears the name of the ore it will take (1B feedback, items 4 and 11).
 */
import { describe, expect, it } from "vitest";
import type { Sprite, Sprites } from "../art/sprites";
import { pitCentre } from "../gen";
import { createRig } from "../testing";
import type { State } from "../types";
import { locate } from "../world";
import { BeltRuns } from "./beltruns";
import { createRenderer, type Extras, type GhostDraw, NO_EXTRAS } from "./render";

const C = pitCentre(128);
const X = C + 5;
const Y = C + 6;
const view = { x: X, y: Y, zoom: 1, w: 390, h: 700 };

/** What a frame drew: the sprites by name, and every text. */
function frameOf(world: State, extras: Extras): { sprites: string[]; texts: string[] } {
  const sprites: string[] = [];
  const texts: string[] = [];
  const names = new WeakMap<object, string>();
  const made = new Map<string, Sprite>();
  const fake = new Proxy({} as Sprites, {
    get: (_t, name) => {
      const n = String(name);
      return (...args: unknown[]) => {
        const key = `${n}:${args.join(":")}`;
        let s = made.get(key);
        if (!s) {
          const canvas = {} as HTMLCanvasElement;
          names.set(canvas, n);
          s = { canvas, w: 10, h: 10, ax: 0, ay: 0, scale: 1, solid: () => false } as Sprite;
          made.set(key, s);
        }
        return s;
      };
    },
  });
  const ctx = new Proxy(
    {},
    {
      get: (_t, name) => {
        if (name === "drawImage") return (image: object) => sprites.push(names.get(image) ?? "");
        if (name === "fillText") return (text: string) => texts.push(text);
        if (name === "measureText") return () => ({ width: 10 });
        return () => undefined;
      },
      set: () => true,
    },
  );
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
  createRenderer(canvas, fake).draw(world, view, [], 1000, extras);
  return { sprites, texts };
}

const pictures = (chests: Map<string, boolean>): Extras["pictures"] => ({
  belts: new BeltRuns(),
  mines: new Map(),
  ores: new Map(),
  chests,
  arms: new Map(),
});

describe("chest drawing", () => {
  it("draws the chest and its shadow, and no Full badge while the host has not said so", () => {
    const rig = createRig(1);
    rig.put("chest", X, Y, 0);
    const { sprites, texts } = frameOf(rig.state, {
      ...NO_EXTRAS,
      pictures: pictures(new Map()),
    });
    expect(sprites.filter((s) => s === "chest")).toHaveLength(1);
    expect(sprites.filter((s) => s === "chestShadow")).toHaveLength(1);
    expect(texts).not.toContain("Full");
  });

  it("says Full over a chest the host said is full, and not over another", () => {
    const rig = createRig(1);
    rig.put("chest", X, Y, 0);
    rig.put("chest", X + 2, Y, 0);
    const at = locate(X, Y);
    const full = new Map([[`${at.key}:${at.index}`, true]]);
    const { texts } = frameOf(rig.state, { ...NO_EXTRAS, pictures: pictures(full) });
    expect(texts.filter((t) => t === "Full")).toHaveLength(1);
    const none = new Map([[`${at.key}:${at.index}`, false]]);
    expect(frameOf(rig.state, { ...NO_EXTRAS, pictures: pictures(none) }).texts).not.toContain(
      "Full",
    );
  });

  it("a chest ghost is the chest, and a mine ghost wears the ore's name", () => {
    const rig = createRig(1);
    const ghost = (g: Partial<GhostDraw>): GhostDraw => ({
      kind: "chest",
      x: X,
      y: Y,
      rot: 0,
      from: null,
      ok: true,
      ...g,
    });
    const chest = frameOf(rig.state, { ...NO_EXTRAS, ghosts: [ghost({})] });
    expect(chest.sprites).toContain("chest");
    const mine = frameOf(rig.state, {
      ...NO_EXTRAS,
      ghosts: [ghost({ kind: "mine", ore: { item: "coal", name: "Coal" } })],
    });
    expect(mine.sprites).toContain("mine");
    expect(mine.texts).toContain("Coal");
    expect(mine.sprites).toContain("beltItem"); // its icon
  });
});
