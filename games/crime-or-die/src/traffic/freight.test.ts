import { describe, expect, it, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Flow } from "./flow";

vi.setConfig({ testTimeout: 110_000 });
const city = makeCity({ ...defaults(), "more-centres": "none", railway: false });

/** Two and a half minutes at every gate. How often a lorry came out again, and who stood still longest. */
function watch(lorries: boolean) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 45, hour: 14 });
  if (!lorries) flow.freight.step = () => {};
  const gates = flow.works.machines.filter((m) => m.what === "gate");
  expect(gates.length).toBeGreaterThan(10);
  const out = new Set<object>();
  const open = new Set<string>();
  let [still, now] = [0, 100];
  for (const g of gates) {
    const [x, y] = [g.x + g.dx * 20, g.y + g.dy * 20];
    const view = { x0: x - 45, y0: y - 45, x1: x + 45, y1: y + 45 };
    now += 100;
    for (let t = 0; t < 150; t += 0.1) {
      now += 0.1;
      flow.advance(now, view);
      for (const v of flow.freight.visits) {
        const { gate } = v.yard;
        if (v.left !== null && v.left > 0) {
          // It is loaded inside, not on the street.
          expect((gate.x - v.b.x) * gate.dx + (gate.y - v.b.y) * gate.dy).toBeGreaterThan(10);
          expect(flow.works.isClear(v.b.x, v.b.y, 1.2, gate)).toBe(true);
        }
        if (v.gone) {
          out.add(v);
          open.add(gate.key);
        }
      }
      for (const b of flow.bodies) if (b.car) still = Math.max(still, b.still);
    }
  }
  return { tours: out.size, open: open.size, still };
}

describe("lorries at the gates of the harbour", () => {
  it("turn in, are loaded, and drive on, without holding up the street", () => {
    const [plain, own] = [watch(false), watch(true)];
    expect(plain.tours).toBe(0);
    expect(own.open).toBeGreaterThan(3);
    expect(own.tours).toBeGreaterThan(6);
    // Somebody always waits long somewhere. The lorries hardly make that worse.
    expect(own.still).toBeLessThan(plain.still + 40);
  });
});
