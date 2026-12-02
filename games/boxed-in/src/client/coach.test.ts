import { describe, expect, it } from "vitest";
import { MOVE_KEYS } from "./bindings";
import {
  advance,
  type CoachEvent,
  type CoachState,
  copyOf,
  INITIAL,
  isEnd,
  LID_HOLD_S,
  type Obs,
  STEPS,
  type StepId,
  stepOf,
  TOTAL,
  WALK_TILES,
  WASD_TEXT,
} from "./coach";

const base: Obs = {
  tick: 0,
  x: 10,
  y: 10,
  gliding: false,
  hp: 100,
  hasGun: false,
  heals: 0,
  healing: false,
  dummyAlive: true,
  lidMoving: false,
  inOpening: false,
};
const obs = (patch: Partial<Obs> = {}): Obs => ({ ...base, ...patch });
const act = (type: string, ok = true): CoachEvent => ({ t: "act", type, ok });
const at = (id: StepId, patch: Partial<CoachState> = {}): CoachState => ({
  index: STEPS.findIndex((s) => s.id === id),
  anchor: { x: 10, y: 10 },
  inside: 0,
  ...patch,
});
const ids = (id: StepId) => STEPS.findIndex((s) => s.id === id);

describe("coach steps", () => {
  it("lists the nine steps and the goodbye, in order", () => {
    expect(STEPS.map((s) => s.id)).toEqual([
      "land",
      "walk",
      "card",
      "shoot",
      "reload",
      "swap",
      "heal",
      "melee",
      "lid",
      "end",
    ]);
    expect(TOTAL).toBe(9);
  });

  it("reads key names from the bindings", () => {
    expect(WASD_TEXT).toBe("W A S D");
    for (const code of ["KeyW", "KeyA", "KeyS", "KeyD"]) {
      expect(MOVE_KEYS.some(([c]) => c === code)).toBe(true);
    }
    const desktop = (id: StepId) => STEPS[ids(id)]?.desktop;
    expect(desktop("land")).toBe("You ride in on a card. Press Space to land.");
    expect(desktop("walk")).toBe("Walk with W A S D.");
    expect(desktop("reload")).toContain("Press R to reload");
    expect(desktop("swap")).toContain("Press Q to swap");
    expect(desktop("heal")).toContain("press H");
    expect(desktop("melee")).toBe("Close up? Right click or F to swing.");
    expect(desktop("card")).toContain("press E to flip it");
  });

  it("picks touch or desktop copy, and keeps every line short", () => {
    expect(copyOf(INITIAL, true)).toBe("You ride in on a card. Tap Hop off to land.");
    expect(copyOf(INITIAL, false)).toBe("You ride in on a card. Press Space to land.");
    for (const s of STEPS) {
      // Two lines on a 360 px phone at 16 px is about 80 characters.
      expect(s.touch.length).toBeLessThanOrEqual(80);
      expect(s.desktop.length).toBeLessThanOrEqual(80);
    }
  });

  it("land: done when gliding turns false", () => {
    const step = STEPS[ids("land")];
    expect(step?.done(obs({ gliding: true }), obs({ gliding: true }), [], INITIAL)).toBe(false);
    expect(step?.done(obs({ gliding: true }), obs({ gliding: false }), [], INITIAL)).toBe(true);
  });

  it("walk: done after WALK_TILES from where the step began", () => {
    const step = STEPS[ids("walk")];
    const mem = at("walk");
    expect(step?.done(base, obs({ x: 10 + WALK_TILES - 0.5 }), [], mem)).toBe(false);
    expect(step?.done(base, obs({ x: 10, y: 10 + WALK_TILES }), [], mem)).toBe(true);
    // No anchor: measured from the previous sample.
    expect(step?.done(base, obs({ x: 14 }), [], at("walk", { anchor: null }))).toBe(true);
  });

  it("card: done when a gun slot is filled", () => {
    const step = STEPS[ids("card")];
    expect(step?.done(base, base, [], INITIAL)).toBe(false);
    expect(step?.done(base, obs({ hasGun: true }), [], INITIAL)).toBe(true);
  });

  it("shoot: done when the dummy is knocked out", () => {
    const step = STEPS[ids("shoot")];
    expect(step?.done(base, base, [], INITIAL)).toBe(false);
    expect(step?.done(base, obs({ dummyAlive: false }), [], INITIAL)).toBe(true);
    // Already down before the step: not a knock-out now.
    expect(step?.done(obs({ dummyAlive: false }), obs({ dummyAlive: false }), [], INITIAL)).toBe(
      false,
    );
  });

  it("reload, swap, melee: done on an accepted action of that type only", () => {
    for (const [id, type] of [
      ["reload", "reload"],
      ["swap", "swap"],
      ["melee", "melee"],
    ] as const) {
      const step = STEPS[ids(id)];
      expect(step?.done(base, base, [], INITIAL)).toBe(false);
      expect(step?.done(base, base, [act(type, false)], INITIAL)).toBe(false);
      expect(step?.done(base, base, [act("drop")], INITIAL)).toBe(false);
      expect(step?.done(base, base, [{ t: "lid", stage: 1 }], INITIAL)).toBe(false);
      expect(step?.done(base, base, [act(type)], INITIAL)).toBe(true);
    }
  });

  it("heal: done when a heal finished and health went up", () => {
    const step = STEPS[ids("heal")];
    const healing = obs({ hp: 50, healing: true, heals: 1 });
    expect(step?.done(healing, healing, [], INITIAL)).toBe(false);
    // Cancelled: no more healing, no more health.
    expect(step?.done(healing, obs({ hp: 50, healing: false, heals: 1 }), [], INITIAL)).toBe(false);
    expect(step?.done(healing, obs({ hp: 75, healing: false, heals: 0 }), [], INITIAL)).toBe(true);
  });

  it("lid: done after LID_HOLD_S inside the opening with the lid moving", () => {
    const step = STEPS[ids("lid")];
    const need = LID_HOLD_S * 30;
    expect(step?.done(base, base, [], at("lid", { inside: need - 1 }))).toBe(false);
    expect(step?.done(base, base, [], at("lid", { inside: need }))).toBe(true);
  });
});

describe("coach reducer", () => {
  it("stays put and returns the same state when nothing happened", () => {
    const state = at("walk");
    expect(advance(state, base, base, [])).toBe(state);
  });

  it("moves one step at a time, in order, and remembers where each step began", () => {
    let s = INITIAL;
    expect(stepOf(s).id).toBe("land");
    s = advance(s, obs({ gliding: true }), obs({ x: 3, y: 4 }), []);
    expect(stepOf(s).id).toBe("walk");
    expect(s.anchor).toEqual({ x: 3, y: 4 });
    // A second condition met on the same tick does not skip ahead.
    s = advance(s, obs({ x: 3, y: 4 }), obs({ x: 9, y: 4, hasGun: true }), []);
    expect(stepOf(s).id).toBe("card");
    s = advance(s, obs(), obs({ hasGun: true }), []);
    expect(stepOf(s).id).toBe("shoot");
    s = advance(s, obs(), obs({ dummyAlive: false }), []);
    expect(stepOf(s).id).toBe("reload");
    s = advance(s, obs(), obs(), [act("reload")]);
    expect(stepOf(s).id).toBe("swap");
    s = advance(s, obs(), obs(), [act("swap")]);
    expect(stepOf(s).id).toBe("heal");
    s = advance(s, obs({ healing: true, hp: 50 }), obs({ hp: 75 }), []);
    expect(stepOf(s).id).toBe("melee");
    s = advance(s, obs(), obs(), [act("melee")]);
    expect(stepOf(s).id).toBe("lid");
    expect(isEnd(s)).toBe(false);
  });

  it("counts ticks inside the opening, and a step outside resets the count", () => {
    let s = at("lid");
    const inside = obs({ lidMoving: true, inOpening: true });
    for (let i = 0; i < 10; i++) s = advance(s, inside, inside, []);
    expect(s.inside).toBe(10);
    s = advance(s, inside, obs({ lidMoving: true, inOpening: false }), []);
    expect(s.inside).toBe(0);
    // Inside while the lid only warns does not count.
    s = advance(s, inside, obs({ lidMoving: false, inOpening: true }), []);
    expect(s.inside).toBe(0);
  });

  it("finishes the lid step after 3 s inside and then stays at the end", () => {
    let s = at("lid");
    const inside = obs({ lidMoving: true, inOpening: true });
    for (let i = 0; i < LID_HOLD_S * 30 - 1; i++) s = advance(s, inside, inside, []);
    expect(stepOf(s).id).toBe("lid");
    s = advance(s, inside, inside, []);
    expect(stepOf(s).id).toBe("end");
    expect(isEnd(s)).toBe(true);
    expect(copyOf(s, true)).toBe("Last token standing wins. Good luck!");
    // Nothing moves the goodbye on.
    expect(advance(s, base, obs({ gliding: true }), [act("reload")])).toBe(s);
  });

  it("ignores accepted actions that belong to other steps", () => {
    const s = at("reload");
    expect(advance(s, base, base, [act("melee"), act("swap")])).toBe(s);
  });
});
