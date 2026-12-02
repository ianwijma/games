import { describe, expect, it } from "vitest";
import { TICK_RATE } from "../rules/types";
import { newSeatRow, readRow } from "./accessors";
import { advance, type CoachState, INITIAL, isEnd, stepOf } from "./coach";
import { createPractice, observe, type Practice, practiceLid } from "./practice";

/** A fake clock the test moves by hand. */
function make(): { p: Practice; clock: { t: number } } {
  const clock = { t: 1000 };
  const p = createPractice({ now: () => clock.t });
  return { p, clock };
}

/** The coach wired to the engine the way Practice.tsx does it. */
function coached(p: Practice): { coach(): CoachState } {
  let coach = INITIAL;
  p.onTick((prev, next, events) => {
    const was = coach;
    coach = advance(was, prev, next, events);
    if (coach.index !== was.index) p.enter(stepOf(coach).id);
  });
  return { coach: () => coach };
}

const me = (p: Practice) => p.state.players[0] as (typeof p.state.players)[number];
const dummy = (p: Practice) => p.state.players[1] as (typeof p.state.players)[number];

describe("practice engine", () => {
  it("starts on a card with a first frame the Board can draw", () => {
    const { p } = make();
    const frame = p.handle.frame();
    expect(frame.restored).toBe(true);
    expect(frame.latest?.snapshot.p).toHaveLength(2);
    expect(frame.shown).not.toBeNull();
    expect(frame.game?.game).toBe(p.state);
    expect(frame.predicted).toBeNull();
    expect(p.handle.frame().restored).toBe(false);
    const view = p.view();
    expect(view.seat).toBe(0);
    expect(view.inputEnabled).toBe(true);
    expect(view.result).toBeNull();
    expect(view.game?.game.players[0]?.gliding).toBe(true);
  });

  it("steps the real rules and produces snapshots every other tick", () => {
    const { p, clock } = make();
    p.step(1);
    expect(p.handle.frame().latest?.tick).toBe(0);
    clock.t += 34;
    p.step(1);
    expect(p.handle.frame().latest?.tick).toBe(2);
    expect(p.observe().tick).toBe(2);
    // Held controls move the token once it has landed.
    p.handle.act({ type: "hopOff" });
    const x0 = me(p).x;
    p.handle.setControls({ x: 1, y: 0, aim: 0, fire: false });
    p.step(30);
    expect(me(p).x).toBeGreaterThan(x0 + 3);
    expect(p.handle.frame().predicted?.x).toBeCloseTo(me(p).x, 5);
    const row = newSeatRow();
    expect(readRow(p.handle.frame().latest?.snapshot ?? { p: [], b: [], m: [] }, 0, row)).toBe(
      true,
    );
  });

  it("answers act() like the real thing: accepted or refused with the rules' message", async () => {
    const { p } = make();
    // Not landed yet: reload and melee are refused.
    expect(await p.handle.act({ type: "reload" })).toEqual({
      outcome: "refused",
      message: "Hop off first",
    });
    expect((await p.handle.act({ type: "melee" })).outcome).toBe("refused");
    expect(await p.handle.act({ type: "hopOff" })).toEqual({ outcome: "accepted" });
    expect(p.state.players[0]?.gliding).toBe(false);
    expect(await p.handle.act({ type: "hopOff" })).toEqual({
      outcome: "refused",
      message: "You are not gliding",
    });
    expect((await p.handle.act({ type: "melee" })).outcome).toBe("accepted");
    // Bad input is refused, not thrown.
    expect((await p.handle.act({ type: "nope" } as never)).outcome).toBe("refused");
  });

  it("tells the view listeners when the kit or the ground changes", async () => {
    const { p } = make();
    let calls = 0;
    p.subscribe(() => calls++);
    const before = p.view();
    p.enter("card");
    expect(calls).toBe(1);
    expect(p.view()).not.toBe(before);
    expect(p.view().game?.game.loot).toHaveLength(1);
    // The view is a copy: the live state moving on does not change it.
    await p.handle.act({ type: "hopOff" });
    expect(p.view().game?.game.players[0]?.gliding).toBe(false);
  });

  it("never knocks you out and never ends the round", () => {
    const { p } = make();
    p.handle.act({ type: "hopOff" });
    me(p).hp = 1;
    p.step(2);
    expect(me(p).alive).toBe(true);
    expect(me(p).hp).toBeGreaterThanOrEqual(20);
    // The dummy goes down: no win event, the round is not over.
    p.enter("shoot");
    dummy(p).hp = 0;
    p.step(1);
    expect(dummy(p).alive).toBe(false);
    expect(p.state.over).toBe(false);
    const events = p.handle.frame().events.map((e) => e.event.t);
    expect(events).toContain("ko");
    expect(events).not.toContain("win");
  });

  it("brings the dummy back for the melee step", () => {
    const { p } = make();
    p.handle.act({ type: "hopOff" });
    dummy(p).alive = false;
    p.enter("melee");
    expect(dummy(p).alive).toBe(true);
    expect(dummy(p).hp).toBe(100);
    expect(Math.hypot(dummy(p).x - me(p).x, dummy(p).y - me(p).y)).toBeLessThan(3);
  });

  it("stops its timer on stop()", () => {
    const { p, clock } = make();
    p.start();
    p.stop();
    clock.t += 1000;
    expect(p.observe().tick).toBe(0);
  });

  it("builds a lid whose opening a token can be inside", () => {
    const rects = practiceLid(30, 30, 60, 60);
    expect(rects).toHaveLength(6);
    expect(rects[1]).toEqual([22, 22, 38, 38]);
    // The last opening keeps a size, so a slow player can always get inside.
    expect(rects[5]).toEqual([28.25, 28.25, 31.75, 31.75]);
  });

  it("a whole practice: the coach goes from landing to the goodbye", async () => {
    const { p, clock } = make();
    const run = coached(p);
    const tick = (n = 1) => {
      for (let i = 0; i < n; i++) {
        clock.t += 33;
        p.step(1);
      }
    };
    const id = () => stepOf(run.coach()).id;
    const putNextToLoot = () => {
      const l = p.state.loot[p.state.loot.length - 1];
      expect(l).toBeDefined();
      me(p).x = (l?.[2] ?? 0) - 0.8;
      me(p).y = l?.[3] ?? 0;
      return l?.[0] ?? 0;
    };

    expect(id()).toBe("land");
    await p.handle.act({ type: "hopOff" });
    tick();
    expect(id()).toBe("walk");

    p.handle.setControls({ x: 1, y: 0, aim: 0, fire: false });
    tick(TICK_RATE);
    p.handle.setControls({ x: 0, y: 0, aim: 0, fire: false });
    expect(id()).toBe("card");
    expect(p.state.loot).toHaveLength(1);

    const gun = putNextToLoot();
    expect((await p.handle.act({ type: "pickUp", loot: gun, slot: 0 })).outcome).toBe("accepted");
    tick(2);
    expect(id()).toBe("shoot");
    expect(dummy(p).alive).toBe(true);
    expect(dummy(p).gliding).toBe(false);

    const aim = Math.atan2(dummy(p).y - me(p).y, dummy(p).x - me(p).x);
    p.handle.setControls({ x: 0, y: 0, aim, fire: true });
    for (let i = 0; i < 6 * TICK_RATE && id() === "shoot"; i++) tick();
    p.handle.setControls({ x: 0, y: 0, aim, fire: false });
    expect(dummy(p).alive).toBe(false);
    expect(id()).toBe("reload");
    // The step made sure there is something to reload.
    const gunNow = me(p).guns[me(p).slot];
    expect(me(p).ammo).toBeGreaterThanOrEqual(30);
    expect(gunNow?.[1]).toBeLessThanOrEqual(4);
    expect((await p.handle.act({ type: "reload" })).outcome).toBe("accepted");
    tick();
    expect(id()).toBe("swap");

    const second = putNextToLoot();
    await p.handle.act({ type: "pickUp", loot: second, slot: 1 });
    tick(2);
    expect(me(p).guns[1]).not.toBeNull();
    expect((await p.handle.act({ type: "swap", a: 0, b: 1 })).outcome).toBe("accepted");
    tick();
    expect(id()).toBe("heal");
    expect(me(p).hp).toBeLessThanOrEqual(50);

    putNextToLoot();
    tick(2);
    expect(me(p).heals).toBe(1);
    expect((await p.handle.act({ type: "use" })).outcome).toBe("accepted");
    tick(2 * TICK_RATE);
    expect(me(p).hp).toBeGreaterThan(50);
    expect(id()).toBe("melee");

    expect((await p.handle.act({ type: "melee" })).outcome).toBe("accepted");
    tick();
    expect(id()).toBe("lid");
    expect(p.state.lid.r.length).toBeGreaterThan(0);

    // Stand in the opening. About 6 s of warning, then 3 s inside with the lid moving.
    const open = p.state.lid.r[1] as number[];
    const cx = ((open[0] ?? 0) + (open[2] ?? 0)) / 2;
    const cy = ((open[1] ?? 0) + (open[3] ?? 0)) / 2;
    let ticks = 0;
    while (id() === "lid" && ticks < 20 * TICK_RATE) {
      me(p).x = cx;
      me(p).y = cy;
      tick();
      ticks++;
    }
    expect(isEnd(run.coach())).toBe(true);
    expect(ticks).toBeGreaterThan(8 * TICK_RATE);
    expect(ticks).toBeLessThan(12 * TICK_RATE);
    // The lid is gone again.
    expect(p.state.lid.r).toEqual([]);
    expect(observe(p.state, p.observe().tick).lidMoving).toBe(false);
  });

  it("outside the opening while the lid moves does not count", () => {
    const { p } = make();
    p.handle.act({ type: "hopOff" });
    p.enter("lid");
    me(p).x = 1;
    me(p).y = 1;
    p.step(8 * TICK_RATE);
    const o = p.observe();
    expect(o.lidMoving).toBe(true);
    expect(o.inOpening).toBe(false);
    // And it hurts, but never below the floor.
    expect(me(p).hp).toBeLessThan(100);
    expect(me(p).alive).toBe(true);
  });
});
