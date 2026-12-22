/**
 * The belts' own clock (2C, "Belts on guests"): the page times the owner's belts with the belt tick
 * (`WorldData.beltTick`), which goes up only when the factory really moves its belts, never with the
 * page's own clock or the world's ticks. One comparison (`beltprobe.ts`: the page's items against the
 * host's, tile by tile and kind by kind, within the tolerance) is driven through every way the two
 * clocks used to part, each with a guest that stays and with one that disconnects in the middle of it:
 *
 * - the owner's page is hidden for 60 s (the world does not tick, the page's clock does);
 * - the owner reloads after 5 minutes and the world comes back from an older save (another stream);
 * - the day ends, and the world waits for "Go on" (ticks go on, belts stand);
 * - the cheat rate is 0 (paused) or fast;
 * - Back to lobby and a new run (another world, its belt ticks start again).
 *
 * While the belts stand the owner sends nothing at all.
 */
import { describe, expect, it } from "vitest";
import { build, type Factory, mulberry32 } from "./beltfactory";
import {
  idle,
  newRig,
  type Probe,
  probe,
  reconnect,
  reloadWorld,
  report,
  run,
  saveOf,
  swapRig,
  traffic,
} from "./beltprobe";

/** A running factory with a page that follows it, compared once it has settled. */
function boot(seed = 3): { p: Probe; f: Factory } {
  const rig = newRig();
  const f = build(rig, mulberry32(seed));
  const p = probe(rig, 64, 72, f.groups);
  run(p, 100, { after: 60 });
  same(p, "before anything happens");
  return { p, f };
}

/** The one comparison: nothing differed (and the list starts over). */
function same(p: Probe, what: string): void {
  expect(p.bad, `${what}: ${report(p)}`).toEqual([]);
  p.bad.length = 0;
}

/** How far past the host's belt tick the page may draw (it cannot know of a stop before it is told). */
const SLACK = 6;

const BOTH = [false, true] as const;

describe("the page's belts keep the host's clock", () => {
  it.each(BOTH)("the owner's page is hidden for 60 s (guest disconnected: %s)", (drop) => {
    const { p } = boot();
    idle(p, 600);
    same(p, "hidden, first half");
    if (drop) reconnect(p);
    idle(p, 600, { compare: !drop });
    if (!drop) expect(p.sim.shownTick()).toBeLessThanOrEqual(p.rig.world.beltTick + SLACK);
    same(p, "hidden, second half");
    run(p, 200, { after: 60 });
    same(p, "after it was shown again");
    expect(p.sim.shownTick()).toBeLessThanOrEqual(p.rig.world.beltTick + SLACK);
  });

  describe("the owner reloads after 5 minutes and the world is the save's", {
    timeout: 120_000,
  }, () => {
    const variants = [
      { cache: "keep", reset: false },
      { cache: "keep", reset: true },
      { cache: "new", reset: true },
    ] as const;
    for (const v of variants) {
      for (const drop of BOTH) {
        it(`cache ${v.cache}, board reset ${v.reset}, guest disconnected: ${drop}`, () => {
          const { p } = boot(7);
          run(p, 6000, { after: 1e9 });
          const saved = saveOf(p.rig);
          // A minute of play after the save is lost with the reload.
          run(p, 1200, { after: 1e9 });
          expect(p.rig.world.beltTick).toBeGreaterThan(saved.data.beltTick + 1000);
          reloadWorld(p, saved, v);
          if (drop) reconnect(p);
          run(p, 300, { after: 150 });
          same(p, "after the reload");
          expect(p.sim.shownTick()).toBeLessThanOrEqual(p.rig.world.beltTick + SLACK);
          // The clock goes on from the save: no lower than it was then.
          expect(p.rig.world.beltTick).toBeGreaterThanOrEqual(saved.data.beltTick);
        });
      }
    }
  });

  describe("the belts stand while ticks go on", () => {
    const stands: [string, (p: Probe) => void, (p: Probe) => void][] = [
      [
        "the day has ended",
        (p) => {
          p.rig.head.phase = "shift";
        },
        (p) => {
          p.rig.head.phase = "day";
        },
      ],
      [
        "the world waits for Go on",
        (p) => {
          p.rig.head.waiting = true;
        },
        (p) => {
          delete p.rig.head.waiting;
        },
      ],
      [
        "the cheat rate is 0",
        (p) => {
          p.rig.head.rate = 0;
        },
        (p) => {
          delete p.rig.head.rate;
        },
      ],
    ];
    for (const [name, stop, go] of stands) {
      for (const drop of BOTH) {
        it(`${name} (guest disconnected: ${drop}): the page is the host's and the owner says nothing`, () => {
          const { p } = boot();
          const before = p.rig.world.beltTick;
          stop(p);
          run(p, 100, { after: 40 });
          same(p, "just stopped");
          if (drop) {
            reconnect(p);
            run(p, 100, { after: 60 });
            same(p, "reconnected while it stands");
          }
          traffic(p);
          run(p, 400, { after: 0 });
          same(p, "standing");
          expect(traffic(p)).toBe(0);
          // The belts' clock did not move (no more than the stop's last tick or two).
          expect(p.rig.world.beltTick).toBeLessThanOrEqual(before + 110);
          go(p);
          run(p, 200, { after: 60 });
          same(p, "going on");
        });
      }
    }
  });

  describe("the cheat rate is fast", () => {
    for (const drop of BOTH) {
      it(`3 times the speed (guest disconnected: ${drop})`, () => {
        const { p } = boot();
        p.rig.head.rate = 3;
        // A save tick every 2 host ticks is 6 belt ticks: inside the page's tolerance.
        run(p, 200, { every: 2, after: 100 });
        same(p, "fast");
        if (drop) {
          reconnect(p);
          run(p, 100, { every: 2, after: 60 });
          same(p, "fast, reconnected");
        }
        // The owner's belt tick went up three times as fast as the host's.
        const bt = p.rig.world.beltTick;
        const hostTick = p.rig.world.area.ticks;
        run(p, 100, { every: 2 });
        expect(p.rig.world.beltTick - bt).toBe(3 * (p.rig.world.area.ticks - hostTick));
        p.rig.head.rate = 1;
        run(p, 200, { after: 60 });
        same(p, "back to normal");
      });
    }
  });

  describe("Back to lobby and a new run: another world, its belt ticks start again", {
    timeout: 60_000,
  }, () => {
    const variants = [
      { cache: "keep", reset: false },
      { cache: "keep", reset: true },
      { cache: "new", reset: true },
    ] as const;
    for (const v of variants) {
      for (const drop of BOTH) {
        it(`cache ${v.cache}, board reset ${v.reset}, guest disconnected: ${drop}`, () => {
          const { p } = boot(5);
          run(p, 2000, { after: 1e9 });
          const old = p.rig.world.beltTick;
          expect(old).toBeGreaterThan(1500);
          const rig = newRig();
          const f = build(rig, mulberry32(9));
          rig.place(0, 64, 72);
          swapRig(p, rig, v);
          p.groups = f.groups;
          if (drop) reconnect(p);
          run(p, 300, { after: 150 });
          same(p, "the new run");
          expect(p.rig.world.beltTick).toBeLessThan(old);
          expect(p.sim.shownTick()).toBeLessThanOrEqual(p.rig.world.beltTick + SLACK);
        });
      }
    }
  });
});
