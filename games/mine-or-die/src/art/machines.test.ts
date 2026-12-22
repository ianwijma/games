/** The smelter and crafter art draws every rotation, tier and state, inside its exported height. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "./draw";
import {
  CRAFTER_HEIGHT,
  type CrafterTier,
  drawCrafter,
  drawCrafterShadow,
  drawSmelter,
  drawSmelterShadow,
  SMELTER_HEIGHT,
  SMELTER_TOP,
} from "./machines";

const num = (a: unknown): string => (typeof a === "number" ? a.toFixed(2) : "");

interface Drawn {
  log: string;
  /** The highest point drawn, px above the building's north corner (a positive number). */
  top: number;
  /** The lowest and the sideways reach of the drawing. */
  bottom: number;
  left: number;
  right: number;
}

/** A canvas context that records every call and how far the drawing reaches. */
function recorded(draw: (c: Ctx) => void): Drawn {
  const log: string[] = [];
  const out = { top: 0, bottom: 0, left: 0, right: 0 };
  const reach = (x: number, y: number, rx = 0, ry = rx): void => {
    out.top = Math.max(out.top, -(y - ry));
    out.bottom = Math.max(out.bottom, y + ry);
    out.left = Math.max(out.left, -(x - rx));
    out.right = Math.max(out.right, x + rx);
  };
  const call =
    (key: string): ((...a: unknown[]) => unknown) =>
    (...a) => {
      log.push(`${key}(${a.map(num).join(",")})`);
      const [x = 0, y = 0, r = 0, s = 0] = a as number[];
      if (key === "moveTo" || key === "lineTo") reach(x, y);
      else if (key === "arc") reach(x, y, r);
      else if (key === "ellipse") reach(x, y, r, s);
      else if (key === "quadraticCurveTo") reach(r, s);
      // a gradient is an object with its own calls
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

beforeEach(() => vi.stubGlobal("Path2D", class {}));
afterEach(() => vi.unstubAllGlobals());

const ROTS = [0, 1, 2, 3];
const TIERS: CrafterTier[] = [1, 2, 3];
/** Room for a stroke's half width beyond a coordinate. */
const INK = 2;

describe("smelter art", () => {
  it("draws in every rotation and state, inside its height and footprint", () => {
    for (const rot of ROTS) {
      for (const burning of [false, true]) {
        const d = recorded((c) => drawSmelter(c, rot, burning));
        expect(d.log.length).toBeGreaterThan(100);
        expect(d.top).toBeLessThanOrEqual(SMELTER_HEIGHT);
        // a 2 x 2 footprint: 52 px wide each way from its north corner, 52 px deep
        expect(d.bottom).toBeLessThanOrEqual(52 + INK);
        expect(d.left).toBeLessThanOrEqual(52 + INK);
        expect(d.right).toBeLessThanOrEqual(52 + INK);
      }
    }
  });

  it("looks different burning and idle, and in every rotation", () => {
    const seen = new Set<string>();
    for (const rot of ROTS) {
      const idle = recorded((c) => drawSmelter(c, rot, false)).log;
      const burning = recorded((c) => drawSmelter(c, rot, true)).log;
      expect(burning).not.toBe(idle);
      seen.add(idle);
    }
    expect(seen.size).toBe(4);
  });

  it("only the burning smelter reaches the full height, with its smoke", () => {
    const tops = (burning: boolean): number[] =>
      ROTS.map((rot) => recorded((c) => drawSmelter(c, rot, burning)).top);
    for (const [i, t] of tops(true).entries()) expect(t).toBeGreaterThan(tops(false)[i] ?? 0);
    // the height is tight: the tallest rotation comes within a few px of it
    expect(Math.max(...tops(true))).toBeGreaterThan(SMELTER_HEIGHT - 2);
    expect(Math.max(...tops(false))).toBeGreaterThan(SMELTER_TOP);
  });

  it("casts a shadow, and a glow only while it burns", () => {
    const idle = recorded((c) => drawSmelterShadow(c, false)).log;
    const burning = recorded((c) => drawSmelterShadow(c, true)).log;
    expect(idle.length).toBeGreaterThan(0);
    expect(burning).not.toBe(idle);
  });
});

describe("crafter art", () => {
  it("draws every rotation, tier and state, inside its height and footprint", () => {
    for (const rot of ROTS) {
      for (const tier of TIERS) {
        for (const working of [false, true]) {
          const d = recorded((c) => drawCrafter(c, rot, tier, working));
          expect(d.log.length).toBeGreaterThan(100);
          expect(d.top).toBeLessThanOrEqual(CRAFTER_HEIGHT);
          // a 3 x 3 footprint: 78 px wide each way from its north corner, 78 px deep
          expect(d.bottom).toBeLessThanOrEqual(78 + INK);
          expect(d.left).toBeLessThanOrEqual(78 + INK);
          expect(d.right).toBeLessThanOrEqual(78 + INK);
        }
      }
    }
  });

  it("has a tight height, above the body top", () => {
    const tops = ROTS.flatMap((rot) =>
      TIERS.map((tier) => recorded((c) => drawCrafter(c, rot, tier, true)).top),
    );
    expect(Math.max(...tops)).toBeGreaterThan(CRAFTER_HEIGHT - 2);
  });

  it("looks different working and idle, in every rotation and tier", () => {
    for (const rot of ROTS) {
      for (const tier of TIERS) {
        const idle = recorded((c) => drawCrafter(c, rot, tier, false)).log;
        const working = recorded((c) => drawCrafter(c, rot, tier, true)).log;
        expect(working).not.toBe(idle);
      }
    }
  });

  it("looks different in every tier and every rotation", () => {
    const seen = new Set<string>();
    for (const rot of ROTS) {
      for (const tier of TIERS) seen.add(recorded((c) => drawCrafter(c, rot, tier, false)).log);
    }
    expect(seen.size).toBe(12);
  });

  it("casts a shadow", () => {
    expect(recorded((c) => drawCrafterShadow(c)).log.length).toBeGreaterThan(0);
  });
});
