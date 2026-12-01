import { describe, expect, test } from "vitest";
import { parseAction } from "../rules/parse";
import { type Action, KIND, type SlotId } from "../rules/types";
import { type Card, type Kit, tapCard, tapSlot } from "./actions";
import { assistAim } from "./assist";
import { ACTION_BINDINGS, COMMANDS, HELD_BINDINGS } from "./bindings";
import { createPress, type PressTimers } from "./press";

/** One valid sample of every action type the rules accept. */
const SAMPLES: Action[] = [
  { type: "reload" },
  { type: "melee" },
  { type: "pickUp", loot: 1, slot: 0 },
  { type: "swap", a: 0, b: 1 },
  { type: "use", slot: 0 },
  { type: "drop", slot: 0 },
  { type: "hopOff" },
];

describe("bindings", () => {
  test("every action and held control has a keyboard or mouse binding and a touch binding", () => {
    for (const sample of SAMPLES) {
      expect(parseAction(sample)).toEqual(sample);
      const ids = ACTION_BINDINGS[sample.type];
      expect(ids.length, sample.type).toBeGreaterThan(0);
      for (const id of ids) {
        const b = COMMANDS[id];
        expect(b.keys.length + (b.mouse ? 1 : 0), id).toBeGreaterThan(0);
        expect(b.touch.length, id).toBeGreaterThan(0);
      }
    }
    for (const [name, b] of Object.entries(HELD_BINDINGS)) {
      expect(b.desktop.length, name).toBeGreaterThan(0);
      expect(b.touch.length, name).toBeGreaterThan(0);
    }
    expect(Object.keys(HELD_BINDINGS).sort()).toEqual(["aim", "fire", "x", "y"]);
  });

  test("no key is bound twice", () => {
    const seen = new Set<string>();
    for (const b of Object.values(COMMANDS)) {
      for (const k of b.keys) {
        expect(seen.has(k), k).toBe(false);
        seen.add(k);
      }
    }
  });
});

function fakeTimers() {
  let pending: { fn: () => void; at: number } | null = null;
  let now = 0;
  const timers: PressTimers = {
    set: (fn, ms) => {
      pending = { fn, at: now + ms };
      return pending;
    },
    clear: (h) => {
      if (pending === h) pending = null;
    },
  };
  return {
    timers,
    advance(ms: number) {
      now += ms;
      if (pending && pending.at <= now) {
        const p = pending;
        pending = null;
        p.fn();
      }
    },
  };
}

describe("tap or hold", () => {
  test("a hold opens Drop and never also uses the item", () => {
    const t = fakeTimers();
    const log: string[] = [];
    const press = createPress(
      { onTap: () => log.push("use"), onHold: () => log.push("drop") },
      { timers: t.timers },
    );
    press.down();
    t.advance(449);
    expect(log).toEqual([]);
    t.advance(1);
    expect(log).toEqual(["drop"]);
    press.up();
    expect(log).toEqual(["drop"]);
    // A quick tap afterwards still uses it.
    press.down();
    t.advance(100);
    press.up();
    expect(log).toEqual(["drop", "use"]);
    // A cancelled press does nothing.
    press.down();
    press.cancel();
    t.advance(1000);
    press.up();
    expect(log).toEqual(["drop", "use"]);
  });
});

const kit: Kit = {
  guns: [[0, 12], null],
  slot: 0,
  melee: KIND.flick,
  bag: true,
  items: [KIND.bandage, null, null, null],
};

describe("inventory taps", () => {
  test("tap a gun card, then a gun slot, picks it up into that slot", () => {
    const card: Card = { id: 42, kind: 3 };
    expect(tapCard(card)).toBeNull();
    expect(tapSlot(1, card, kit)).toEqual({ type: "pickUp", loot: 42, slot: 1 });
    expect(tapSlot(0, card, kit)).toEqual({ type: "pickUp", loot: 42, slot: 0 });
    // A gun does not go into the melee or bag slots.
    for (const s of [2, 3, 4] as SlotId[]) expect(tapSlot(s, card, kit)).toBeNull();
  });

  test("a bandage card goes into a bag slot only, and a no-slot card is taken at once", () => {
    expect(tapSlot(3, { id: 7, kind: KIND.bandage }, kit)).toEqual({
      type: "pickUp",
      loot: 7,
      slot: 3,
    });
    expect(tapSlot(0, { id: 7, kind: KIND.bandage }, kit)).toBeNull();
    expect(tapCard({ id: 9, kind: KIND.ammo })).toEqual({ type: "pickUp", loot: 9, slot: 0 });
  });

  test("tapping a bag item uses it; tapping a gun not in hand makes it active", () => {
    expect(tapSlot(3, null, kit)).toEqual({ type: "use", slot: 0 });
    expect(tapSlot(4, null, kit)).toBeNull();
    const two: Kit = {
      ...kit,
      guns: [
        [0, 12],
        [1, 30],
      ],
    };
    expect(tapSlot(1, null, two)).toEqual({ type: "swap", a: 1, b: 1 });
    expect(tapSlot(0, null, two)).toBeNull();
  });
});

describe("aim assist", () => {
  const from = { x: 0, y: 0 };
  const enemy = { x: 10, y: 1, alive: true }; // about 0.1 rad off straight ahead

  test("nudges toward a visible enemy within the small angle", () => {
    const seeing = { canSeeXY: () => true };
    const aimed = assistAim(0, from, [enemy], seeing);
    expect(aimed).toBeGreaterThan(0);
    expect(aimed).toBeLessThan(Math.atan2(1, 10));
  });

  test("ignores an enemy the viewer cannot see", () => {
    const blind = { canSeeXY: () => false };
    expect(assistAim(0, from, [enemy], blind)).toBe(0);
    expect(assistAim(0, from, [enemy], null)).toBe(0);
  });

  test("ignores an enemy outside the angle, a dead one and yourself", () => {
    const seeing = { canSeeXY: () => true };
    expect(assistAim(0, from, [{ x: 0, y: 10, alive: true }], seeing)).toBe(0);
    expect(assistAim(0, from, [{ ...enemy, alive: false }], seeing)).toBe(0);
    expect(assistAim(0, from, [{ ...enemy, self: true }], seeing)).toBe(0);
  });
});
