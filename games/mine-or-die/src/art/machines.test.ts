/**
 * The smelter and crafter art: a body per kind and turn and small overlays for what moves. Each
 * drawing fits its box in `BOXES`, and the pieces sit where the renderer puts them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx } from "./draw";
import {
  BOXES,
  beaconFoot,
  CRAFTER_HEIGHT,
  type CrafterTier,
  chimneyTop,
  crafterWindowBox,
  drawBeacon,
  drawCrafterBody,
  drawCrafterShadow,
  drawCrafterWindow,
  drawGantry,
  drawSmelterBody,
  drawSmelterFire,
  drawSmelterShadow,
  drawSmoke,
  type Frame2D,
  GANTRY_SWEEP,
  GANTRY_XS,
  gantryAt,
  SMELTER_HEIGHT,
  SMELTER_TOP,
  SMOKE_FRAMES,
} from "./machines";

const num = (a: unknown): string => (typeof a === "number" ? a.toFixed(2) : "");

interface Drawn {
  log: string;
  /** Px the drawing reaches above, below, left and right of the origin (a negative number: it stays clear on that side). */
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A canvas context that records every call and how far the drawing reaches (translations followed). */
function recorded(draw: (c: Ctx) => void): Drawn {
  const log: string[] = [];
  const out = {
    top: Number.NEGATIVE_INFINITY,
    bottom: Number.NEGATIVE_INFINITY,
    left: Number.NEGATIVE_INFINITY,
    right: Number.NEGATIVE_INFINITY,
  };
  let tx = 0;
  let ty = 0;
  const reach = (x0: number, y0: number, rx = 0, ry = rx): void => {
    const x = x0 + tx;
    const y = y0 + ty;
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
      if (key === "translate") {
        tx += x;
        ty += y;
      } else if (key === "moveTo" || key === "lineTo") reach(x, y);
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

/** The drawing lies inside the picture's box: what the box has above, below, left and right of the anchor. */
function fits(d: Drawn, box: Frame2D): void {
  expect(d.top).toBeLessThanOrEqual(box.ay);
  expect(d.bottom).toBeLessThanOrEqual(box.h - box.ay);
  expect(d.left).toBeLessThanOrEqual(box.ax);
  expect(d.right).toBeLessThanOrEqual(box.w - box.ax);
}

describe("smelter art", () => {
  it("the body and the fire fit their box and the footprint, in every turn", () => {
    for (const rot of ROTS) {
      for (const draw of [drawSmelterBody, drawSmelterFire]) {
        const d = recorded((c) => draw(c, rot));
        expect(d.log.length).toBeGreaterThan(50);
        fits(d, BOXES.smelterBody);
        // a 2 x 2 footprint: 52 px wide each way from its north corner, 52 px deep
        expect(d.bottom).toBeLessThanOrEqual(52 + INK);
        expect(d.left).toBeLessThanOrEqual(52 + INK);
        expect(d.right).toBeLessThanOrEqual(52 + INK);
      }
    }
  });

  it("the body is tight under the exported height, which the smoke only adds to", () => {
    const tops = ROTS.map((rot) => recorded((c) => drawSmelterBody(c, rot)).top);
    expect(Math.max(...tops)).toBeGreaterThan(SMELTER_TOP);
    // the chimney top is 64 px up, 1.33 tiles (17 px) down the screen from the corner at the nearest turn
    expect(Math.max(...tops)).toBeLessThan(SMELTER_HEIGHT - 60);
  });

  it("looks different in every turn, and burning differs from the body", () => {
    const seen = new Set(ROTS.map((rot) => recorded((c) => drawSmelterBody(c, rot)).log));
    expect(seen.size).toBe(4);
    for (const rot of ROTS) {
      expect(recorded((c) => drawSmelterFire(c, rot)).log).not.toBe(
        recorded((c) => drawSmelterBody(c, rot)).log,
      );
    }
  });

  it("the shadow fits its box, and its chimney part turns with the building", () => {
    const shadows = ROTS.map((rot) => recorded((c) => drawSmelterShadow(c, rot)));
    for (const d of shadows) fits(d, BOXES.smelterShadow);
    expect(new Set(shadows.map((d) => d.log)).size).toBe(4);
    // turn 0 is the approved one
    expect(recorded((c) => drawSmelterShadow(c)).log).toBe(shadows[0]?.log);
  });

  it("the firelight box holds the glow: centre (0, 30), radius 64.5, squashed to half", () => {
    const b = BOXES.smelterGlow;
    expect(b.ax).toBeGreaterThanOrEqual(65);
    expect(b.w - b.ax).toBeGreaterThanOrEqual(65);
    expect(b.ay).toBeGreaterThanOrEqual(-(30 - 32.25));
    expect(b.h - b.ay).toBeGreaterThanOrEqual(30 + 32.25);
  });

  it("smoke frame 0 is the approved four puffs, the loop closes, and it all fits its box", () => {
    const first = recorded((c) => drawSmoke(c, 0)).log;
    for (const puff of [
      "arc(2.00,-9.00,6.00,0.00,6.28)",
      "arc(8.00,-22.00,8.50,0.00,6.28)",
      "arc(5.00,-38.00,11.00,0.00,6.28)",
      "arc(12.00,-56.00,13.00,0.00,6.28)",
    ]) {
      expect(first).toContain(puff);
    }
    expect(recorded((c) => drawSmoke(c, SMOKE_FRAMES)).log).toBe(first);
    const logs = new Set<string>();
    for (let f = 0; f < SMOKE_FRAMES; f++) {
      const d = recorded((c) => drawSmoke(c, f));
      fits(d, BOXES.smoke);
      logs.add(d.log);
    }
    expect(logs.size).toBe(SMOKE_FRAMES);
  });

  it("the smoke over the chimney's top stays under the exported height, in every turn", () => {
    // The chimney top is 64 px over the ground and (dx + dy) x 13 px down the screen; the smoke
    // reaches the box's top above it.
    for (const rot of ROTS) {
      const t = chimneyTop(rot);
      const top = (t.dx + t.dy) * 13 - t.z - BOXES.smoke.ay;
      expect(top).toBeGreaterThanOrEqual(-SMELTER_HEIGHT);
    }
    // the nearest turn: 1.33 x 13 - 64 - 84 = -130.7 px, no more than 2 px over the height
    expect(SMELTER_HEIGHT).toBeLessThanOrEqual(131);
    expect(SMELTER_HEIGHT).toBeGreaterThanOrEqual(129);
  });

  it("puts the chimney top where the art does, in every turn", () => {
    // turn 0: the stack stands at tile (0.33, 1); each turn maps (x, y) to (2 - y, x)
    const at = ROTS.map((rot) => chimneyTop(rot));
    expect(at.map((p) => [p.dx.toFixed(2), p.dy.toFixed(2)])).toEqual([
      ["0.33", "1.00"],
      ["1.00", "0.33"],
      ["1.67", "1.00"],
      ["1.00", "1.67"],
    ]);
    for (const p of at) expect(p.z).toBe(64);
  });
});

describe("crafter art", () => {
  it("every body fits its box and the footprint, in every turn and tier", () => {
    for (const rot of ROTS) {
      for (const tier of TIERS) {
        const d = recorded((c) => drawCrafterBody(c, rot, tier));
        expect(d.log.length).toBeGreaterThan(100);
        fits(d, BOXES.crafterBody);
        // a 3 x 3 footprint: 78 px wide each way from its north corner, 78 px deep
        expect(d.bottom).toBeLessThanOrEqual(78 + INK);
        expect(d.left).toBeLessThanOrEqual(78 + INK);
        expect(d.right).toBeLessThanOrEqual(78 + INK);
      }
    }
  });

  it("the body without gantries stays under the whole drawing's height", () => {
    const tops = ROTS.flatMap((rot) =>
      TIERS.map((tier) => recorded((c) => drawCrafterBody(c, rot, tier)).top),
    );
    expect(Math.max(...tops)).toBeLessThan(CRAFTER_HEIGHT);
  });

  it("looks different in every tier and every turn", () => {
    const seen = new Set<string>();
    for (const rot of ROTS) {
      for (const tier of TIERS) seen.add(recorded((c) => drawCrafterBody(c, rot, tier)).log);
    }
    expect(seen.size).toBe(12);
  });

  it("one gantry fits its box in every turn and state, and works in another colour", () => {
    for (const rot of ROTS) {
      const idle = recorded((c) => drawGantry(c, rot, false));
      const working = recorded((c) => drawGantry(c, rot, true));
      fits(idle, BOXES.gantry);
      fits(working, BOXES.gantry);
      expect(working.log).not.toBe(idle.log);
    }
  });

  it("the gantries and the lamp, put at their anchors, stay under the exported height", () => {
    // ground point of each anchor in px (P), the roof 30 up, plus how far its picture reaches up
    for (const rot of ROTS) {
      for (const tier of TIERS) {
        for (const x of GANTRY_XS[tier]) {
          for (const s of [-GANTRY_SWEEP, 0, GANTRY_SWEEP]) {
            const g = gantryAt(rot, x + s);
            const up = recorded((c) => drawGantry(c, rot, true)).top;
            expect((g.dx + g.dy) * 13 - g.z - up).toBeGreaterThanOrEqual(-CRAFTER_HEIGHT - INK);
          }
        }
      }
      const lamp = beaconFoot(rot);
      const up = recorded((c) => drawBeacon(c, true)).top;
      expect((lamp.dx + lamp.dy) * 13 - lamp.z - up).toBeGreaterThanOrEqual(-CRAFTER_HEIGHT - INK);
    }
  });

  it("puts the gantries and the lamp where the art does, in every turn", () => {
    // tier I's gantry across (1.4, 1.5); a turn maps (x, y) to (3 - y, x)
    const at = ROTS.map((rot) => gantryAt(rot, 1.4));
    expect(at.map((p) => [p.dx.toFixed(2), p.dy.toFixed(2)])).toEqual([
      ["1.40", "1.50"],
      ["1.50", "1.40"],
      ["1.60", "1.50"],
      ["1.50", "1.60"],
    ]);
    // the lamp at (2.7, 0.3)
    expect(
      ROTS.map((rot) => [beaconFoot(rot).dx.toFixed(1), beaconFoot(rot).dy.toFixed(1)]),
    ).toEqual([
      ["2.7", "0.3"],
      ["2.7", "2.7"],
      ["0.3", "2.7"],
      ["0.3", "0.3"],
    ]);
  });

  it("the lit window is drawn only where the front faces the camera, inside its box", () => {
    for (const rot of ROTS) {
      const d = recorded((c) => drawCrafterWindow(c, rot));
      if (rot > 1) {
        expect(d.log).toBe("");
      } else {
        expect(d.log.length).toBeGreaterThan(20);
        fits(d, crafterWindowBox(rot));
      }
    }
  });

  it("the lamp fits its box, lit and dark, and the shadow fits its box", () => {
    for (const lit of [false, true])
      fits(
        recorded((c) => drawBeacon(c, lit)),
        BOXES.beacon,
      );
    expect(recorded((c) => drawBeacon(c, true)).log).not.toBe(
      recorded((c) => drawBeacon(c, false)).log,
    );
    fits(
      recorded((c) => drawCrafterShadow(c)),
      BOXES.crafterShadow,
    );
  });
});
