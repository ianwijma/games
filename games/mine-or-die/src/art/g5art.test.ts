/**
 * The art of gate G5: the axe, the pickaxe, the root-sack sapling and the fenced young tree. Every
 * drawing draws, stays inside its picture's box, and the looks differ from each other.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "./draw";
import { drawItem } from "./icons";
import { drawConifer, drawLeafy } from "./things";
import { drawAxe, drawPickaxe, drawSapling } from "./tools";
import { drawYoungTree, type YoungKind, type YoungStage } from "./youngtree";

interface Drawn {
  log: string;
  /** Px the drawing reaches above, below, left and right of the origin (negative: it stays clear). */
  top: number;
  bottom: number;
  left: number;
  right: number;
}

type Matrix = [number, number, number, number, number, number];

/** The numbers of an SVG path made of absolute M, L, Q, V, H and Z, as points. */
function pathPoints(data: string): [number, number][] {
  const out: [number, number][] = [];
  let x = 0;
  let y = 0;
  for (const part of data.match(/[MLQVHZ][^MLQVHZ]*/g) ?? []) {
    const n = (part.slice(1).match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const cmd = part[0];
    if (cmd === "V") {
      y = n[0] as number;
      out.push([x, y]);
    } else if (cmd === "H") {
      x = n[0] as number;
      out.push([x, y]);
    } else if (cmd !== "Z") {
      for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i] as number, n[i + 1] as number]);
      x = n[n.length - 2] as number;
      y = n[n.length - 1] as number;
    }
  }
  return out;
}

/** A canvas context that records every call and how far the drawing reaches, transforms followed. */
function recorded(draw: (c: Ctx) => void): Drawn {
  const log: string[] = [];
  const out = {
    top: Number.NEGATIVE_INFINITY,
    bottom: Number.NEGATIVE_INFINITY,
    left: Number.NEGATIVE_INFINITY,
    right: Number.NEGATIVE_INFINITY,
  };
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  const stack: Matrix[] = [];
  const reach = (px: number, py: number): void => {
    const x = m[0] * px + m[2] * py + m[4];
    const y = m[1] * px + m[3] * py + m[5];
    out.top = Math.max(out.top, -y);
    out.bottom = Math.max(out.bottom, y);
    out.left = Math.max(out.left, -x);
    out.right = Math.max(out.right, x);
  };
  const turn = (x: number, y: number, rx: number, ry: number, rot: number): void => {
    const [cs, sn] = [Math.cos(rot), Math.sin(rot)];
    for (const [dx, dy] of [
      [rx, 0],
      [-rx, 0],
      [0, ry],
      [0, -ry],
    ] as const) {
      reach(x + dx * cs - dy * sn, y + dx * sn + dy * cs);
    }
  };
  const call =
    (key: string): ((...a: unknown[]) => unknown) =>
    (...a) => {
      log.push(
        `${key}(${a.map((v) => (typeof v === "number" ? v.toFixed(2) : typeof v === "object" ? String((v as { d?: string }).d) : "")).join(",")})`,
      );
      const n = a as number[];
      const [x = 0, y = 0] = n;
      if (key === "save") stack.push([...m]);
      else if (key === "restore") m = stack.pop() ?? m;
      else if (key === "translate") {
        m = [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
      } else if (key === "rotate") {
        const [cs, sn] = [Math.cos(x), Math.sin(x)];
        m = [
          m[0] * cs + m[2] * sn,
          m[1] * cs + m[3] * sn,
          -m[0] * sn + m[2] * cs,
          -m[1] * sn + m[3] * cs,
          m[4],
          m[5],
        ];
      } else if (key === "scale") {
        const sy = n[1] ?? x;
        m = [m[0] * x, m[1] * x, m[2] * sy, m[3] * sy, m[4], m[5]];
      } else if (key === "moveTo" || key === "lineTo") reach(x, y);
      else if (key === "arc") turn(x, y, n[2] as number, n[2] as number, 0);
      else if (key === "ellipse") turn(x, y, n[2] as number, n[3] as number, n[4] as number);
      else if (key === "quadraticCurveTo") {
        reach(x, y);
        reach(n[2] as number, n[3] as number);
      } else if (key === "arcTo") {
        reach(x, y);
        reach(n[2] as number, n[3] as number);
      } else if ((key === "fill" || key === "stroke") && typeof a[0] === "object") {
        for (const [px, py] of pathPoints((a[0] as { d: string }).d)) reach(px, py);
      }
      if (key.startsWith("create")) return { addColorStop: call("addColorStop") };
      return undefined;
    };
  const c = new Proxy(
    {},
    {
      get: (_t, key) => call(String(key)),
      set: (_t, key, value) => {
        log.push(`${String(key)}=${String(value)}`);
        return true;
      },
    },
  ) as unknown as Ctx;
  draw(c);
  return { log: log.join("\n"), ...out };
}

beforeEach(() =>
  vi.stubGlobal(
    "Path2D",
    class {
      constructor(readonly d: string) {}
    },
  ),
);
afterEach(() => vi.unstubAllGlobals());

/** Room for half a stroke beyond a coordinate (the outline is 1.8 wide). */
const INK = 1;

describe("tool and sapling icons", () => {
  // The icon picture is 48 units with the item's base at (24, 40), as `iconUrl` paints it.
  const ICON = { w: 48, h: 48, ax: 24, ay: 40 };
  const icons: [string, (c: Ctx) => void][] = [
    ["axe", drawAxe],
    ["pickaxe", drawPickaxe],
    ["sapling", drawSapling],
  ];

  it("each draws something and stays inside the icon box, ink included", () => {
    for (const [name, draw] of icons) {
      const d = recorded(draw);
      expect(d.log.length, name).toBeGreaterThan(300);
      expect(d.top + INK, name).toBeLessThanOrEqual(ICON.ay);
      expect(d.bottom + INK, name).toBeLessThanOrEqual(ICON.h - ICON.ay);
      expect(d.left + INK, name).toBeLessThanOrEqual(ICON.ax);
      expect(d.right + INK, name).toBeLessThanOrEqual(ICON.w - ICON.ax);
    }
  });

  it("the axe, the pickaxe and the sapling all look different", () => {
    const logs = icons.map(([, draw]) => recorded(draw).log);
    expect(new Set(logs).size).toBe(3);
  });

  it("the sapling item is drawn by drawItem", () => {
    expect(recorded((c) => drawItem(c, "sapling")).log).toBe(recorded(drawSapling).log);
  });
});

describe("young tree art", () => {
  // The sprite box of `Sprites.youngTree`: a tree's, 52 x 66 with the foot at (24, 54).
  const BOX = { w: 52, h: 66, ax: 24, ay: 54 };
  const KINDS: YoungKind[] = ["pine", "leaf"];
  const STAGES: YoungStage[] = [1, 2];

  it("every kind and stage draws, inside the box with its fence and shadow", () => {
    for (const kind of KINDS) {
      for (const stage of STAGES) {
        const d = recorded((c) => drawYoungTree(c, kind, stage));
        const name = `${kind} ${stage}`;
        expect(d.log.length, name).toBeGreaterThan(300);
        expect(d.top + INK, name).toBeLessThanOrEqual(BOX.ay);
        expect(d.bottom + INK, name).toBeLessThanOrEqual(BOX.h - BOX.ay);
        expect(d.left + INK, name).toBeLessThanOrEqual(BOX.ax);
        expect(d.right + INK, name).toBeLessThanOrEqual(BOX.w - BOX.ax);
      }
    }
  });

  it("the two stages and the two kinds all differ, and a later stage stands taller", () => {
    const logs = new Set<string>();
    for (const kind of KINDS) {
      for (const stage of STAGES) logs.add(recorded((c) => drawYoungTree(c, kind, stage)).log);
      const sprout = recorded((c) => drawYoungTree(c, kind, 1));
      const young = recorded((c) => drawYoungTree(c, kind, 2));
      expect(young.top).toBeGreaterThan(sprout.top);
    }
    expect(logs.size).toBe(4);
  });

  it("stage two stays under 70% of its own smallest full tree, and the sprout well under stage two", () => {
    // The smallest full tree is drawn at 0.85 (client/standing.ts). A conifer's own tree is the tall
    // or the small pine, a leafy one is any of the four crowns.
    const SMALLEST = 0.85;
    const fulls: Record<YoungKind, ((c: Ctx) => void)[]> = {
      pine: [(c) => drawConifer(c, true), (c) => drawConifer(c, false)],
      leaf: [0, 1, 2, 3].map((seed) => (c: Ctx) => drawLeafy(c, seed)),
    };
    for (const kind of KINDS) {
      const sprout = recorded((c) => drawYoungTree(c, kind, 1)).top;
      const two = recorded((c) => drawYoungTree(c, kind, 2)).top;
      for (const full of fulls[kind]) {
        expect(two / (recorded(full).top * SMALLEST), kind).toBeLessThan(0.7);
      }
      expect(sprout / two, kind).toBeLessThan(0.75);
    }
  });

  it("stands on the mound inside a fence: the foot is at the origin", () => {
    const d = recorded((c) => drawYoungTree(c, "pine", 2));
    // The fence's front post and the mound's shadow reach a little below the foot, never far.
    expect(d.bottom).toBeGreaterThan(5);
    expect(d.bottom).toBeLessThan(12);
  });
});
