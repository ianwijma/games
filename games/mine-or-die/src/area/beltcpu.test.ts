/**
 * What the owner's belt news cost, for 20 seats that look at the same factory (2C, "Belts on
 * guests"): the milliseconds of one save tick for all seats on a dense view (about 2,800 belts, four
 * items on each, in every seat's view). The real runs of a chunk are made once a stamp and shared;
 * each seat's own net is stepped and compared on its own (about 45% and 35% of the time). The numbers
 * are printed with `BELT_CPU=1`; the test fails only on a clear regression.
 */
import { describe, expect, it } from "vitest";
import { build, mulberry32 } from "../client/beltfactory";
import { createRig } from "../testing";
import { area } from "./host";
import { VIEW_DESKTOP } from "./link";
import type { Json } from "./wire";

const SEATS = 20;

function setup() {
  const rig = createRig(SEATS, { seed: 5, config: { side: 128 } });
  // The factory's lines, and many more beside them (a belt every other row, 80 long), every belt
  // full of mixed items: a dense view, where every seat looks at the same few thousand belts.
  build(rig, mulberry32(3));
  for (let y = 30; y <= 100; y += 2) {
    if (y >= 66 && y <= 76) continue;
    for (let x = 20; x <= 100; x++) {
      rig.put("belt", x, y, y % 4 === 0 ? 0 : 2);
      rig.fill(x, y, [
        ["iron-ore", 1],
        ["coal", 1],
        ["copper-ore", 1],
        ["coal", 1],
      ]);
    }
  }
  for (let i = 0; i < rig.ids.length; i++) rig.place(i, 60 + (i % 5), 70 + Math.floor(i / 5));
  return rig;
}

/** One save tick for every seat: what a seat is sent, in bytes. */
function saveTick(rig: ReturnType<typeof setup>): { ms: number; bytes: number } {
  rig.world.area.stamp += 1;
  const from = performance.now();
  let bytes = 0;
  for (const id of rig.ids) {
    const sent = area(rig.world, rig.head, id, VIEW_DESKTOP, 1e9) as Json[];
    for (const p of sent) if ((p as { k?: string }).k === "bl") bytes += JSON.stringify(p).length;
  }
  return { ms: performance.now() - from, bytes };
}

describe("the owner's belt news for 20 seats", () => {
  it("costs a few milliseconds a save tick for a dense view", { timeout: 60_000 }, () => {
    const rig = setup();
    // The first looks send every chunk and every run to every seat.
    for (let i = 0; i < 6; i++) {
      rig.run(7);
      saveTick(rig);
    }
    const times: number[] = [];
    let bytes = 0;
    for (let i = 0; i < 60; i++) {
      rig.run(7);
      const r = saveTick(rig);
      times.push(r.ms);
      bytes += r.bytes;
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)] as number;
    const p90 = times[Math.floor(times.length * 0.9)] as number;
    if (process.env.BELT_CPU) {
      console.log(
        `belt cpu, ${SEATS} seats: median ${median.toFixed(2)} ms, p90 ${p90.toFixed(2)} ms per save tick, ${Math.round(bytes / 60)} bytes of belt pieces per save tick`,
      );
    }
    expect(median).toBeLessThan(100);
  });
});
