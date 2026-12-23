/** Every item has an icon, and the ten new ones of step 3 each look their own. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ITEM_IDS } from "../items";
import type { Ctx } from "./draw";
import { drawItem } from "./icons";
import { MACHINE_ICON_IDS } from "./machineicons";

/** What an icon drew: every call and every colour it was set to paint with. */
function drawn(draw: (c: Ctx) => void): string {
  const log: string[] = [];
  const c = new Proxy(
    {},
    {
      get: (_t, key) => {
        const name = String(key);
        return (...a: unknown[]) => {
          log.push(
            `${name}(${a.map((v) => (typeof v === "number" ? v.toFixed(1) : "")).join(",")})`,
          );
          return name.startsWith("create") ? { addColorStop: () => undefined } : undefined;
        };
      },
      set: (_t, key, value) => {
        log.push(`${String(key)}=${typeof value === "function" ? "" : String(value)}`);
        return true;
      },
    },
  ) as unknown as Ctx;
  draw(c);
  return log.join("\n");
}

beforeEach(() => vi.stubGlobal("Path2D", class {}));
afterEach(() => vi.unstubAllGlobals());

describe("item icons", () => {
  it("every item draws something, and no two items draw the same", () => {
    const seen = new Set<string>();
    for (const item of ITEM_IDS) {
      const log = drawn((c) => drawItem(c, item));
      expect(log.length, item).toBeGreaterThan(30);
      seen.add(log);
    }
    expect(seen.size).toBe(ITEM_IDS.length);
  });

  it("the ten new icons are the ten new items of 3A, in the list before the two tools", () => {
    expect(MACHINE_ICON_IDS).toHaveLength(10);
    expect([...MACHINE_ICON_IDS]).toEqual(ITEM_IDS.slice(-12, -2));
  });
});
