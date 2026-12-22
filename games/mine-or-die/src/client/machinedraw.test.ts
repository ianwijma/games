/**
 * Smelters and crafters on the world canvas (3A): what a frame draws for each kind, idle and
 * working, in what order against players and neighbours, where it is culled, how the loops stand
 * still, the labels, the ghost, and what the sprite cache holds.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOXES, CRAFTER_HEIGHT, SMELTER_HEIGHT, SMOKE_FRAMES } from "../art/machines";
import { createSprites, type Sprite, type Sprites, spriteStats } from "../art/sprites";
import { pitCentre } from "../gen";
import { createRig, type Rig } from "../testing";
import type { BuildingKind, MachineStatus, Rot } from "../types";
import { locate, type WorldView } from "../world";
import { BeltRuns } from "./beltruns";
import type { View } from "./geometry";
import {
  CRAFTER_REACH,
  createRenderer,
  type Extras,
  type GhostDraw,
  machineLook,
  NO_EXTRAS,
  type ScenePlayer,
  SMELTER_REACH,
} from "./render";
import { pictureKey } from "./scene";

const C = pitCentre(128);
const X = C + 10;
const Y = C + 10;

interface Put {
  /** The sprite's name and the arguments it was asked for. */
  key: string;
  name: string;
  x: number;
  y: number;
}

/** What a frame did: sprites in drawing order, texts, and the paint values set on the context. */
interface Drawn {
  puts: Put[];
  texts: { text: string; x: number; y: number }[];
  sets: [string, unknown][];
  path: [string, number, number][];
  names: string[];
}

/** The size of each machine sprite is the art's own, so what is drawn over what reaches as in the game. */
const SIZES: Record<string, { w: number; h: number; ax: number; ay: number }> = {
  smelter: BOXES.smelterBody,
  smelterFire: BOXES.smelterBody,
  smelterShadow: BOXES.smelterShadow,
  smelterGlow: BOXES.smelterGlow,
  smoke: BOXES.smoke,
  crafter: BOXES.crafterBody,
  crafterShadow: BOXES.crafterShadow,
  gantry: BOXES.gantry,
  beacon: BOXES.beacon,
};

function frame(
  world: WorldView,
  view: View,
  extras: Extras = NO_EXTRAS,
  players: ScenePlayer[] = [],
): Drawn {
  const out: Drawn = { puts: [], texts: [], sets: [], path: [], names: [] };
  const keys = new WeakMap<object, string>();
  const made = new Map<string, Sprite>();
  const fake = new Proxy({} as Sprites, {
    get: (_t, name) => {
      const n = String(name);
      return (...args: unknown[]) => {
        const key = `${n}:${args.join(":")}`;
        let s = made.get(key);
        if (!s) {
          const canvas = {} as HTMLCanvasElement;
          keys.set(canvas, key);
          const size = SIZES[n] ?? { w: 40, h: 60, ax: 20, ay: 50 };
          s = { canvas, ...size, scale: 1, solid: () => false } as Sprite;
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
        if (name === "drawImage") {
          return (image: object, x: number, y: number) => {
            const key = keys.get(image);
            if (key) out.puts.push({ key, name: key.split(":")[0] as string, x, y });
          };
        }
        if (name === "fillText") {
          return (text: string, x: number, y: number) => out.texts.push({ text, x, y });
        }
        if (name === "measureText") return () => ({ width: 10 });
        if (name === "moveTo" || name === "lineTo") {
          return (x: number, y: number) => out.path.push([String(name), x, y]);
        }
        return () => undefined;
      },
      set: (_t, name, value) => {
        out.sets.push([String(name), value]);
        return true;
      },
    },
  );
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  });
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
  createRenderer(canvas, fake).draw(world, view, players, 1000, extras);
  out.names = out.puts.map((p) => p.name);
  return out;
}

afterEach(() => vi.unstubAllGlobals());

const pictures = (machines?: Map<string, MachineStatus>): Extras["pictures"] => ({
  belts: new BeltRuns(),
  mines: new Map(),
  ores: new Map(),
  chests: new Map(),
  arms: new Map(),
  machines,
});
const said = (x: number, y: number, s: MachineStatus): Extras["pictures"] => {
  const at = locate(x, y);
  return pictures(new Map([[pictureKey(at.key, at.index), s]]));
};
const withPictures = (p: Extras["pictures"], clock?: Extras["clock"]): Extras => ({
  ...NO_EXTRAS,
  pictures: p,
  clock,
});

/** The view centred on the middle of a machine `size` tiles wide at (X, Y). */
const centred = (size: number, zoom = 1): View => ({
  x: X + size / 2,
  y: Y + size / 2,
  zoom,
  w: 400,
  h: 700,
});

const count = (d: Drawn, name: string): number => d.names.filter((n) => n === name).length;

function rigWith(kind: BuildingKind, rot: Rot = 0): Rig {
  const rig = createRig(1);
  rig.put(kind, X, Y, rot);
  return rig;
}

describe("the smelter on the canvas", () => {
  it("idle: its shadow then its body, and nothing of its fire", () => {
    const rig = rigWith("smelter");
    const d = frame(rig.state, centred(2), withPictures(said(X, Y, "idle")));
    expect(d.names.filter((n) => /^smelter|^smoke/.test(n))).toEqual(["smelterShadow", "smelter"]);
  });

  it("burning: shadow, firelight, body, fire over it, then the smoke on its chimney", () => {
    const rig = rigWith("smelter");
    const d = frame(rig.state, centred(2), withPictures(said(X, Y, "working")));
    expect(d.names.filter((n) => /^smelter|^smoke/.test(n))).toEqual([
      "smelterShadow",
      "smelterGlow",
      "smelter",
      "smelterFire",
      "smoke",
    ]);
  });

  it("the shadow and the body are asked for the machine's turn", () => {
    for (const rot of [0, 1, 2, 3] as const) {
      const d = frame(rigWith("smelter", rot).state, centred(2));
      expect(d.puts.find((p) => p.name === "smelter")?.key).toBe(`smelter:${rot}`);
      expect(d.puts.find((p) => p.name === "smelterShadow")?.key).toBe(`smelterShadow:${rot}`);
    }
  });
});

describe("the crafter on the canvas", () => {
  it("one gantry, two or three by tier, and one lamp, over one body", () => {
    for (const [kind, gantries] of [
      ["crafter-1", 1],
      ["crafter-2", 2],
      ["crafter-3", 3],
    ] as const) {
      const d = frame(rigWith(kind).state, centred(3), withPictures(said(X, Y, "idle")));
      expect(count(d, "gantry")).toBe(gantries);
      expect(count(d, "beacon")).toBe(1);
      expect(count(d, "crafter")).toBe(1);
      expect(count(d, "crafterShadow")).toBe(1);
      expect(count(d, "crafterWindow")).toBe(0);
      expect(d.puts.find((p) => p.name === "crafter")?.key).toBe(`crafter:${gantries}:0`);
    }
  });

  it("working: the same pieces in their lit look, and the lit window over the body", () => {
    const d = frame(rigWith("crafter-2").state, centred(3), withPictures(said(X, Y, "working")));
    expect(d.puts.filter((p) => p.name === "gantry").map((p) => p.key)).toEqual([
      "gantry:0:true",
      "gantry:0:true",
    ]);
    expect(d.puts.find((p) => p.name === "beacon")?.key).toBe("beacon:true");
    expect(d.names.indexOf("crafterWindow")).toBeGreaterThan(d.names.indexOf("crafter"));
  });

  it("every gantry and the lamp are drawn after the body, the far gantry first", () => {
    const d = frame(rigWith("crafter-3").state, centred(3), withPictures(said(X, Y, "idle")));
    const body = d.names.indexOf("crafter");
    const gantries = d.puts.filter((p) => p.name === "gantry");
    for (const g of gantries) expect(d.puts.indexOf(g)).toBeGreaterThan(body);
    // turn 0: the gantries stand at x = 0.62, 1.4 and 2.18 along +x: down the screen each step
    expect(gantries.map((g) => Math.round(g.y))).toEqual(
      [...gantries.map((g) => Math.round(g.y))].sort((a, b) => a - b),
    );
    // the lamp last of the machine's pieces, whatever it is drawn among
    const lamp = d.names.indexOf("beacon");
    expect(lamp).toBeGreaterThan(Math.max(...gantries.map((g) => d.puts.indexOf(g))));
  });
});

describe("where the picture gets its status", () => {
  it("is what the stream said when it said something, else the world's record, else no recipe", () => {
    const rig = rigWith("smelter");
    const at = rig.state.chunks[locate(X, Y).key];
    const b = at?.b?.[locate(X, Y).index];
    if (!b) throw new Error("no smelter");
    // no recipe in the record
    expect(machineLook(rig.state, b, pictures())).toBe("norecipe");
    // a recipe, its input and a coal: the record says it works
    const m = rig.machineAt(X, Y);
    if (!m) throw new Error("no record");
    Object.assign(m, { r: "iron-plate", in: [1], f: 1 });
    expect(machineLook(rig.state, b, pictures())).toBe("working");
    // the stream's word wins
    expect(machineLook(rig.state, b, said(X, Y, "full"))).toBe("full");
    // a machine the world has no record of
    delete rig.state.chunks[locate(X, Y).key]?.machine;
    expect(machineLook(rig.state, b, pictures())).toBe("norecipe");
  });

  it("changes the picture when the status changes: the fire and smoke come and go", () => {
    const rig = rigWith("smelter");
    const m = rig.machineAt(X, Y);
    if (!m) throw new Error("no record");
    const view = centred(2);
    const draws = (): boolean => frame(rig.state, view).names.includes("smelterFire");
    expect(draws()).toBe(false);
    Object.assign(m, { r: "iron-plate", in: [1], f: 1 });
    expect(draws()).toBe(true);
    m.f = 0;
    delete m.f;
    expect(draws()).toBe(false); // waiting for no coal: standing still
  });
});

describe("labels over a machine", () => {
  const texts = (kind: BuildingKind, size: number, s: MachineStatus): string[] =>
    frame(rigWith(kind).state, centred(size), withPictures(said(X, Y, s))).texts.map((t) => t.text);

  it("says No recipe, No coal and Full, and nothing while it waits for input or works", () => {
    for (const [kind, size] of [
      ["smelter", 2],
      ["crafter-1", 3],
    ] as const) {
      expect(texts(kind, size, "norecipe")).toEqual(["No recipe"]);
      expect(texts(kind, size, "nofuel")).toEqual(["No coal"]);
      expect(texts(kind, size, "full")).toEqual(["Full"]);
      expect(texts(kind, size, "idle")).toEqual([]);
      expect(texts(kind, size, "working")).toEqual([]);
    }
  });

  it("sits over the middle of the machine, above its tallest part", () => {
    // The view's middle is the machine's middle, (200, 350) on screen at zoom 1, on the ground.
    // The label's centre is `lift` px up, and its text one px lower. A pill is 20 px high.
    const crafter = frame(rigWith("crafter-1").state, centred(3), withPictures(said(X, Y, "full")));
    expect(crafter.texts).toEqual([{ text: "Full", x: 200, y: 350 - 66 + 1 }]);
    // its lowest edge, 56 px up, clears the beam on the gantry (30 + 16 + 5 = 51 px up)
    expect(66 - 10).toBeGreaterThan(51);
    const smelter = frame(rigWith("smelter").state, centred(2), withPictures(said(X, Y, "nofuel")));
    expect(smelter.texts).toEqual([{ text: "No coal", x: 200, y: 350 - 80 + 1 }]);
    // its lowest edge, 70 px up, clears the chimney (64 px)
    expect(80 - 10).toBeGreaterThan(64);
  });
});

describe("depth order round a 3 x 3 and beside it", () => {
  /** A crafter at (X, Y) has the depth key X + Y + 3: whatever has a smaller key is drawn before it. */
  const order = (
    put: (rig: Rig) => void,
    players: ScenePlayer[],
    name: string,
    other: string,
  ): "before" | "after" => {
    const rig = rigWith("crafter-1");
    put(rig);
    const d = frame(rig.state, centred(3), NO_EXTRAS, players);
    const a = d.names.indexOf(other);
    const b = d.names.indexOf(name);
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(-1);
    return a < b ? "before" : "after";
  };
  const figure = (x: number, y: number): ScenePlayer => ({
    seat: 0,
    x,
    y,
    face: 0,
    working: false,
    job: 0,
    progress: 0,
    colour: "#e04040",
  });

  it("a player is behind it on its two far sides and in front of it on its two near sides", () => {
    const at = (x: number, y: number) => order(() => {}, [figure(x, y)], "crafter", "figure");
    // far sides: the north (y = Y - 1) and west (x = X - 1) rows, keys X + Y + 0 to + 2
    for (let i = 0; i < 3; i++) {
      expect(at(X + i + 0.5, Y - 0.5)).toBe("before"); // key X + Y + i
      expect(at(X - 0.5, Y + i + 0.5)).toBe("before");
    }
    // near sides: the east (x = X + 3) and south (y = Y + 3) rows, keys X + Y + 4 to + 6
    for (let i = 0; i < 3; i++) {
      expect(at(X + 3.5, Y + i + 0.5)).toBe("after"); // key X + Y + 4 + i
      expect(at(X + i + 0.5, Y + 3.5)).toBe("after");
    }
  });

  it("the four corner tiles: the two on the far sides' ends are behind, the two near ones in front", () => {
    const at = (x: number, y: number) => order(() => {}, [figure(x, y)], "crafter", "figure");
    expect(at(X - 0.5, Y - 0.5)).toBe("before"); // key X + Y
    expect(at(X + 3.5, Y + 3.5)).toBe("after"); // key X + Y + 7
    // key X + Y + 3 exactly, level with the crafter: the one further along x is drawn after it
    expect(at(X + 3.5, Y - 0.5)).toBe("after");
    expect(at(X - 0.5, Y + 3.5)).toBe("before");
  });

  it("an arm, a chest, a mine and a smelter next to it sort by the same key", () => {
    const rel = (kind: BuildingKind, x: number, y: number, name: string) =>
      order((rig) => rig.put(kind, x, y, 0), [], "crafter", name);
    // an arm and a chest have key x + y + 1; a 2 x 2 has x + y + 2
    expect(rel("arm", X + 3, Y + 1, "arm")).toBe("after"); // X + Y + 5
    expect(rel("arm", X + 1, Y - 1, "arm")).toBe("before"); // X + Y + 1
    expect(rel("chest", X - 1, Y + 1, "chest")).toBe("before"); // X + Y + 1
    expect(rel("chest", X + 1, Y + 3, "chest")).toBe("after"); // X + Y + 5
    expect(rel("mine", X + 3, Y + 1, "mine")).toBe("after"); // X + Y + 6
    expect(rel("mine", X + 1, Y - 2, "mine")).toBe("before"); // X + Y + 1
    expect(rel("smelter", X - 2, Y + 1, "smelter")).toBe("before"); // X + Y + 1
    expect(rel("smelter", X + 1, Y + 3, "smelter")).toBe("after"); // X + Y + 6
  });

  it("a belt beside it lies on the ground, under the machine and its shadow", () => {
    const d = frame(
      (() => {
        const rig = rigWith("crafter-1");
        rig.put("belt", X + 3, Y + 1, 0);
        rig.put("belt", X + 1, Y - 1, 0);
        return rig.state;
      })(),
      centred(3),
    );
    expect(d.names.filter((n) => n === "beltBase")).toHaveLength(2);
    expect(d.names.lastIndexOf("beltTop")).toBeLessThan(d.names.indexOf("crafter"));
  });

  it("the smelter's own key is x + y + 2", () => {
    const rig = rigWith("smelter");
    // a player at key X + Y + 2 - 0.1 is behind it, one at + 2.1 in front: along the diagonal
    const d = (p: ScenePlayer) => frame(rig.state, centred(2), NO_EXTRAS, [p]).names;
    const behind = d(figure(X + 0.95, Y + 0.95));
    const front = d(figure(X + 1.05, Y + 1.05));
    expect(behind.indexOf("figure")).toBeLessThan(behind.indexOf("smelter"));
    expect(front.indexOf("figure")).toBeGreaterThan(front.indexOf("smelter"));
  });
});

describe("culling margins", () => {
  /** A machine whose anchor lands at screen offset (a, s): `a` px / 26 across and `s` px / 13 down from the middle. */
  const at = (kind: BuildingKind, ax: number, ay: number): boolean => {
    // The view's middle (200, 350); the anchor lies (ax - 200) / 26 across and (ay - 350) / 13 along.
    const across = (ax - 200) / 26;
    const along = (ay - 350) / 13;
    const rig = rigWith(kind);
    const view: View = {
      x: X - (along + across) / 2,
      y: Y - (along - across) / 2,
      zoom: 1,
      w: 400,
      h: 700,
    };
    const d = frame(rig.state, view);
    return d.names.includes(KIND_BODY[kind] as string);
  };
  const KIND_BODY: Partial<Record<BuildingKind, string>> = {
    smelter: "smelter",
    "crafter-1": "crafter",
  };

  it("a 3 x 3 is drawn while any of it can show, and not after: sideways, above and below", () => {
    // 110 px to each side (its shadow), 100 px above the screen's top (its body and shadow reach down), 49 px below the bottom
    expect(CRAFTER_REACH).toEqual({ side: 110, up: CRAFTER_HEIGHT + 4, down: 100 });
    expect(at("crafter-1", -91, 350)).toBe(true);
    expect(at("crafter-1", -117, 350)).toBe(false);
    expect(at("crafter-1", 491, 350)).toBe(true);
    expect(at("crafter-1", 517, 350)).toBe(false);
    expect(at("crafter-1", 200, -91)).toBe(true);
    expect(at("crafter-1", 200, -117)).toBe(false);
    expect(at("crafter-1", 200, 700 + 39)).toBe(true);
    expect(at("crafter-1", 200, 700 + 65)).toBe(false);
  });

  it("a smelter reaches further up: its smoke shows from below the bottom edge", () => {
    expect(SMELTER_REACH).toEqual({ side: 115, up: SMELTER_HEIGHT, down: 100 });
    expect(at("smelter", -91, 350)).toBe(true);
    expect(at("smelter", -117, 350)).toBe(false);
    expect(at("smelter", 200, -91)).toBe(true);
    expect(at("smelter", 200, -117)).toBe(false);
    expect(at("smelter", 200, 700 + 117)).toBe(true);
    expect(at("smelter", 200, 700 + 143)).toBe(false);
  });
});

describe("the loops run on the world clock and stand still outside a running day", () => {
  const slide = (clock: Extras["clock"]): number[] =>
    frame(rigWith("crafter-3").state, centred(3), withPictures(said(X, Y, "working"), clock))
      .puts.filter((p) => p.name === "gantry")
      .map((p) => p.x);
  const smoke = (clock: Extras["clock"]): string | undefined =>
    frame(
      rigWith("smelter").state,
      centred(2),
      withPictures(said(X, Y, "working"), clock),
    ).puts.find((p) => p.name === "smoke")?.key;

  it("the gantries slide while it works, and the same ticks give the same picture", () => {
    expect(slide({ tick: 0, rate: 1 })).not.toEqual(slide({ tick: 15, rate: 1 }));
    expect(slide({ tick: 7, rate: 1 })).toEqual(slide({ tick: 7, rate: 1 }));
    // a whole loop (60 ticks) later it is back
    const a = slide({ tick: 3, rate: 1 }).map((x) => Math.round(x * 100));
    expect(slide({ tick: 63, rate: 1 }).map((x) => Math.round(x * 100))).toEqual(a);
  });

  it("the smoke plays its frames, 12 in 48 ticks", () => {
    expect(smoke({ tick: 0, rate: 1 })).not.toBe(smoke({ tick: 8, rate: 1 }));
    expect(smoke({ tick: 5, rate: 1 })).toBe(smoke({ tick: 53, rate: 1 }));
    expect(SMOKE_FRAMES).toBe(12);
  });

  it("outside a running day the clock's rate is 0: nothing moves, whatever the tick", () => {
    expect(slide({ tick: 100, rate: 0 })).toEqual(slide({ tick: 9000, rate: 0 }));
    expect(smoke({ tick: 100, rate: 0 })).toBe(smoke({ tick: 9000, rate: 0 }));
    // no clock at all is the same as the start
    expect(slide(undefined)).toEqual(slide({ tick: 0, rate: 0 }));
  });

  it("a machine that does not work does not move: its gantries stay where they were drawn", () => {
    const idle = (tick: number): number[] =>
      frame(
        rigWith("crafter-3").state,
        centred(3),
        withPictures(said(X, Y, "idle"), { tick, rate: 1 }),
      )
        .puts.filter((p) => p.name === "gantry")
        .map((p) => p.x);
    expect(idle(0)).toEqual(idle(15));
  });

  it("a cheat rate runs the loops faster", () => {
    expect(slide({ tick: 6, rate: 10 })).toEqual(slide({ tick: 60, rate: 1 }));
  });
});

describe("the placing ghost", () => {
  const ghost = (kind: BuildingKind, ok: boolean | null, rot: Rot = 0): GhostDraw => ({
    kind,
    x: X,
    y: Y,
    rot,
    from: null,
    ok,
  });
  const view = centred(3);

  it("is the building's picture at half clear over its nine tiles", () => {
    const d = frame(createRig(1).state, view, {
      ...NO_EXTRAS,
      ghosts: [ghost("crafter-3", true, 2)],
    });
    expect(d.puts.filter((p) => p.name === "crafter").map((p) => p.key)).toEqual(["crafter:3:2"]);
    // half clear while it is put on, solid again after
    const i = d.sets.findIndex(([k, v]) => k === "globalAlpha" && v === 0.5);
    expect(i).toBeGreaterThan(-1);
    expect(d.sets.slice(i + 1).some(([k, v]) => k === "globalAlpha" && v === 1)).toBe(true);
    // the tiles under it: the diamond round (X..X+3, Y..Y+3), from the view's middle (200, 350)
    expect(d.path.slice(0, 4)).toEqual([
      ["moveTo", 200, 311],
      ["lineTo", 278, 350],
      ["lineTo", 200, 389],
      ["lineTo", 122, 350],
    ]);
  });

  it("is tinted red when refused, green when it can be built", () => {
    const fills = (ok: boolean): unknown[] =>
      frame(createRig(1).state, view, { ...NO_EXTRAS, ghosts: [ghost("crafter-1", ok)] })
        .sets.filter(([k]) => k === "fillStyle")
        .map(([, v]) => v);
    expect(fills(false)).toContain("rgba(255, 72, 60, 0.6)");
    expect(fills(false)).not.toContain("rgba(90, 220, 130, 0.55)");
    expect(fills(true)).toContain("rgba(90, 220, 130, 0.55)");
  });

  it("a smelter ghost is the smelter's body", () => {
    const d = frame(createRig(1).state, centred(2), {
      ...NO_EXTRAS,
      ghosts: [ghost("smelter", true, 1)],
    });
    expect(d.puts.filter((p) => p.name === "smelter").map((p) => p.key)).toEqual(["smelter:1"]);
  });
});

describe("what the sprite cache holds", () => {
  /** A canvas that is only a size, with a context that takes every call. */
  function stubCanvas(): void {
    const ctx = new Proxy(
      {},
      {
        get: (_t, name) =>
          String(name).startsWith("create")
            ? () => ({ addColorStop: () => undefined })
            : () => undefined,
        set: () => true,
      },
    );
    vi.stubGlobal("Path2D", class {});
    vi.stubGlobal("document", {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    });
  }
  const made = () => ({ n: spriteStats.made, bytes: spriteStats.bytes });
  const since = (from: { n: number; bytes: number }) => ({
    n: spriteStats.made - from.n,
    bytes: spriteStats.bytes - from.bytes,
  });

  it("a crafter costs one body for every state; the lit look is a few small pictures over it", () => {
    stubCanvas();
    // 2 x on a 2x screen at zoom 2: 4 bitmap px per px (the cap)
    const s = createSprites(2);
    expect(s.scale).toBe(4);
    const start = made();
    // Idle: shadow (190 x 100 at 2x: 380 x 200), body (164 x 116 at 4x: 656 x 464), a gantry
    // (84 x 70: 336 x 280) and a lamp (32 x 36: 128 x 144).
    for (const sprite of [
      s.crafterShadow(),
      s.crafter(2, 0),
      s.gantry(0, false),
      s.beacon(false),
    ]) {
      expect(sprite).not.toBeNull();
    }
    expect(since(start)).toEqual({
      n: 4,
      bytes: (380 * 200 + 656 * 464 + 336 * 280 + 128 * 144) * 4,
    });
    // The body alone is 1,217,536 bytes: 1.2 MB, where a whole frame of it was to be drawn for every state.
    expect(656 * 464 * 4).toBe(1_217_536);
    // Working adds a lit gantry, a lit lamp and the window (80 x 56: 320 x 224); no second body.
    const idle = made();
    for (const sprite of [s.crafter(2, 0), s.gantry(0, true), s.beacon(true), s.crafterWindow(0)]) {
      expect(sprite).not.toBeNull();
    }
    expect(since(idle)).toEqual({ n: 3, bytes: (336 * 280 + 128 * 144 + 320 * 224) * 4 });
    // Asking again makes nothing.
    const all = made();
    s.crafter(2, 0);
    s.gantry(0, true);
    s.crafterWindow(0);
    expect(since(all)).toEqual({ n: 0, bytes: 0 });
    // A turn the front faces away from has no window.
    expect(s.crafterWindow(2)).toBeNull();
    expect(since(all).n).toBe(0);
  });

  it("another turn adds a body and the turn's own small pictures, never the shadow again", () => {
    stubCanvas();
    const s = createSprites(2);
    s.crafterShadow();
    s.crafter(1, 0);
    s.gantry(0, false);
    const start = made();
    s.crafterShadow();
    s.crafter(1, 1);
    s.gantry(1, false);
    expect(since(start)).toEqual({ n: 2, bytes: (656 * 464 + 336 * 280) * 4 });
  });

  it("a smelter: a body and a fire per turn, the shadow and the glow at half the pixels, twelve small smoke frames", () => {
    stubCanvas();
    const s = createSprites(2);
    const start = made();
    // body and fire: 112 x 124 at 4x = 448 x 496; shadow 176 x 100 at 2x = 352 x 200;
    // glow 140 x 70 at 2x = 280 x 140; a smoke frame 48 x 90 at 2x = 96 x 180
    s.smelter(0);
    s.smelterFire(0);
    s.smelterShadow(0);
    s.smelterGlow();
    for (let f = 0; f < SMOKE_FRAMES; f++) s.smoke(f);
    expect(since(start)).toEqual({
      n: 4 + SMOKE_FRAMES,
      bytes: (448 * 496 * 2 + 352 * 200 + 280 * 140 + 12 * 96 * 180) * 4,
    });
    // the smoke loop closes: a frame past the end is the first
    expect(s.smoke(SMOKE_FRAMES)).toBe(s.smoke(0));
    expect(448 * 496 * 4).toBe(888_832);
  });

  it("a phone at 1x keeps the same count at a quarter of the pixels", () => {
    stubCanvas();
    const s = createSprites(1);
    // zoom 2 at 1x is 2 bitmap px per px
    expect(s.scale).toBe(2);
    const start = made();
    s.crafter(3, 0);
    expect(since(start)).toEqual({ n: 1, bytes: 328 * 232 * 4 });
  });
});
