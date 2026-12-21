/**
 * One label stack for every building (d211): "Full" and "No valid output" one above the other, the
 * arm and splitter are drawn from their own pictures, and an arm's held item is in its hand.
 */
import { describe, expect, it } from "vitest";
import { NO_OUTPUT } from "../arm";
import type { Sprite, Sprites } from "../art/sprites";
import { pitCentre } from "../gen";
import { createRig } from "../testing";
import type { State } from "../types";
import { locate } from "../world";
import { BeltSim } from "./beltsim";
import { LABEL_COLOURS, stackRows } from "./marks";
import { createRenderer, type Extras, NO_EXTRAS } from "./render";

const C = pitCentre(128);
const X = C + 5;
const Y = C + 6;
const view = { x: X, y: Y, zoom: 1, w: 390, h: 700 };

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

const pictures = (over: Partial<Extras["pictures"]>): Extras["pictures"] => ({
  belts: new BeltSim(),
  mines: new Map(),
  ores: new Map(),
  chests: new Map(),
  arms: new Map(),
  ...over,
});

describe("label stacks", () => {
  it("rows count from the bottom: the last label sits lowest, next to the building", () => {
    const rows = stackRows(["Full", NO_OUTPUT]);
    expect(rows.map((r) => [r.text, r.row])).toEqual([
      ["Full", 1],
      [NO_OUTPUT, 0],
    ]);
    expect(stackRows([NO_OUTPUT]).map((r) => r.row)).toEqual([0]);
    expect(stackRows([])).toEqual([]);
  });

  it("each label has its own colour, and an unknown one is plain", () => {
    expect(new Set(Object.values(LABEL_COLOURS)).size).toBe(Object.keys(LABEL_COLOURS).length);
    expect(stackRows(["Something else"])[0]?.colour).toBe("#f2efe6");
  });

  it("a full mine with nothing to take its ore says Full and No valid output", () => {
    const rig = createRig(1);
    rig.put("mine", X, Y, 0);
    const at = locate(X, Y);
    const mines = new Map([[`${at.key}:${at.index}`, "waiting" as const]]);
    const { texts } = frameOf(rig.state, { ...NO_EXTRAS, pictures: pictures({ mines }) });
    expect(texts).toContain("Full");
    expect(texts).toContain(NO_OUTPUT);
  });

  it("a mine whose output tile is a belt says only Full", () => {
    const rig = createRig(1);
    rig.put("mine", X, Y, 0);
    rig.put("belt", X + 2, Y, 0);
    const at = locate(X, Y);
    const mines = new Map([[`${at.key}:${at.index}`, "waiting" as const]]);
    const { texts } = frameOf(rig.state, { ...NO_EXTRAS, pictures: pictures({ mines }) });
    expect(texts).toContain("Full");
    expect(texts).not.toContain(NO_OUTPUT);
  });

  it("an arm with nothing in front of it says No valid output", () => {
    const rig = createRig(1);
    rig.put("arm", X, Y, 0);
    expect(frameOf(rig.state, NO_EXTRAS).texts).toContain(NO_OUTPUT);
    rig.put("chest", X + 1, Y, 0);
    expect(frameOf(rig.state, NO_EXTRAS).texts).not.toContain(NO_OUTPUT);
  });
});

describe("new pieces in the frame", () => {
  it("draws a splitter and an arm from their own sprites", () => {
    const rig = createRig(1);
    rig.put("splitter", X, Y, 0);
    rig.put("arm", X + 4, Y, 2);
    const { sprites } = frameOf(rig.state, NO_EXTRAS);
    expect(sprites).toContain("splitter");
    expect(sprites).toContain("arm");
    expect(sprites).not.toContain("combiner");
  });

  it("draws a splitter ghost from the splitter's sprite", () => {
    const rig = createRig(1);
    const ghosts = [
      { kind: "splitter" as const, x: X, y: Y, rot: 3 as const, from: null, ok: true },
    ];
    expect(frameOf(rig.state, { ...NO_EXTRAS, ghosts }).sprites).toContain("splitter");
  });

  it("puts the item an arm holds in its hand", () => {
    const rig = createRig(1);
    rig.put("arm", X, Y, 0);
    const at = locate(X, Y);
    const arms = new Map([
      [`${at.key}:${at.index}`, { item: "coal" as const, p: 1 as const, at: 0 }],
    ]);
    expect(frameOf(rig.state, { ...NO_EXTRAS, pictures: pictures({ arms }) }).sprites).toContain(
      "heldItem",
    );
    expect(frameOf(rig.state, NO_EXTRAS).sprites).not.toContain("heldItem");
  });

  it("draws an arm ghost from the arm's own sprite", () => {
    const rig = createRig(1);
    const ghosts = [{ kind: "arm" as const, x: X, y: Y, rot: 0 as const, from: null, ok: true }];
    expect(frameOf(rig.state, { ...NO_EXTRAS, ghosts }).sprites).toContain("arm");
  });
});
