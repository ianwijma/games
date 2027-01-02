import { describe, expect, test } from "vitest";
import { parseAction } from "../rules/parse";
import { type Action, KIND, type SlotId } from "../rules/types";
import {
  type Card,
  cardPress,
  commandAction,
  type Kit,
  koSlipText,
  ordinal,
  pruneRevealed,
  refusalText,
  slotHint,
  tapSlot,
} from "./actions";
import { assistAim } from "./assist";
import { ACTION_BINDINGS, COMMANDS, HELD_BINDINGS, helpLine, slotKey } from "./bindings";
import { createPress, type PressTimers } from "./press";

/** One valid sample of every action type the rules accept. */
const SAMPLES: Action[] = [
  { type: "reload" },
  { type: "melee" },
  { type: "pickUp", loot: 1, slot: 0 },
  { type: "swap", a: 0, b: 1 },
  { type: "use" },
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
  heals: 2,
};

describe("inventory taps", () => {
  test("tap a gun card, then a gun slot, picks it up into that slot", () => {
    const card: Card = { id: 42, kind: 3 };
    expect(tapSlot(1, card, kit)).toEqual({ type: "pickUp", loot: 42, slot: 1 });
    expect(tapSlot(0, card, kit)).toEqual({ type: "pickUp", loot: 42, slot: 0 });
    // A gun does not go into the melee or bandage slots.
    for (const s of [2, 3] as SlotId[]) expect(tapSlot(s, card, kit)).toBeNull();
  });

  test("a bandage card needs no slot", () => {
    expect(tapSlot(3, { id: 7, kind: KIND.bandage }, kit)).toBeNull();
  });

  test("tapping the bandage slot heals; tapping a gun not in hand makes it active", () => {
    expect(tapSlot(3, null, kit)).toEqual({ type: "use" });
    expect(commandAction("heal", kit, null)).toEqual({ type: "use" });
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

describe("looking at a card before taking it", () => {
  const gun: Card = { id: 42, kind: 3 };
  const both: Kit = {
    ...kit,
    guns: [
      [0, 12],
      [1, 30],
    ],
    slot: 1,
  };

  const seen = (...ids: number[]): Map<number, number> => new Map(ids.map((i) => [i, 1000]));
  const none = new Map<number, number>();
  const book: Card = { id: 5, kind: KIND.rulebook };
  const ammo: Card = { id: 9, kind: KIND.ammo };
  const bandage: Card = { id: 7, kind: KIND.bandage };

  test("the first press on any card flips it, it does not take it", () => {
    for (const c of [gun, book, ammo, bandage, { id: 11, kind: KIND.armour1 }]) {
      expect(cardPress(none, c, kit)).toEqual({ type: "select" });
    }
    // Another card flipped before: this one is only looked at.
    expect(cardPress(seen(7), gun, kit)).toEqual({ type: "select" });
  });

  test("the second press on a flipped gun or rulebook takes it into autoSlot", () => {
    expect(cardPress(seen(42), gun, kit)).toEqual({ type: "take", slot: 1 });
    expect(cardPress(seen(42), gun, { ...kit, guns: [null, [1, 30]] })).toEqual({
      type: "take",
      slot: 0,
    });
    expect(cardPress(seen(5), book, kit)).toEqual({ type: "take", slot: 2 });
  });

  test("the second press on a flipped ammo or bandage card takes it", () => {
    expect(cardPress(seen(9), ammo, kit)).toEqual({ type: "take", slot: 0 });
    expect(cardPress(seen(7), bandage, kit)).toEqual({ type: "take", slot: 0 });
  });

  test("with both gun slots full the second press swaps the gun in hand", () => {
    expect(cardPress(seen(42), gun, both)).toEqual({ type: "take", slot: 1 });
  });

  test("a flipped card stays flipped: any time later the press still takes it", () => {
    // There is no idle expiry: the revealed set is all that decides.
    expect(cardPress(seen(42), gun, kit)).toEqual({ type: "take", slot: 1 });
    expect(cardPress(new Map([[42, -1e9]]), gun, kit)).toEqual({ type: "take", slot: 1 });
  });

  test("revealed ids are pruned once the card is gone", () => {
    const revealed = seen(42, 9, 7);
    pruneRevealed(revealed, [
      [42, 3, 1, 1],
      [8, 0, 2, 2],
    ]);
    expect([...revealed.keys()]).toEqual([42]);
    pruneRevealed(revealed, []);
    expect(revealed.size).toBe(0);
  });

  test("a press on nothing deselects", () => {
    expect(cardPress(seen(42), null, kit)).toEqual({ type: "deselect" });
  });

  test("keys 1 and 2 put a flipped gun into that slot; without a card they pick the gun", () => {
    expect(commandAction("selectGun1", kit, null, gun)).toEqual({
      type: "pickUp",
      loot: 42,
      slot: 1,
    });
    expect(commandAction("selectGun0", both, null, gun)).toEqual({
      type: "pickUp",
      loot: 42,
      slot: 0,
    });
    // A flipped rulebook has no gun slot: the key keeps its usual meaning.
    expect(commandAction("selectGun0", both, null, { id: 5, kind: KIND.rulebook })).toEqual({
      type: "swap",
      a: 0,
      b: 0,
    });
    expect(commandAction("selectGun0", both, null)).toEqual({ type: "swap", a: 0, b: 0 });
    expect(commandAction("selectGun1", both, null)).toBeNull();
  });
});

describe("slot hints", () => {
  const full: Kit = {
    ...kit,
    guns: [
      [0, 12],
      [1, 30],
    ],
    slot: 1,
  };

  test("name the slot a card goes in", () => {
    expect(slotHint(3, kit)).toBe("Guns go in Gun 1 or Gun 2");
    expect(slotHint(KIND.rulebook, kit)).toBe("The rulebook goes in Melee");
    expect(slotHint(KIND.rulebook, full, true)).toBe("The rulebook goes in Melee");
  });

  test("with both gun slots full, say which gun a swap takes out", () => {
    expect(slotHint(3, full)).toBe("Click again to swap for your Popper");
    expect(slotHint(3, full, true)).toBe("Tap again to swap for your Popper");
    expect(slotHint(3, { ...full, slot: 0 }, true)).toBe("Tap again to swap for your Pea Pistol");
  });

  test("cards that need no slot have no hint", () => {
    expect(slotHint(KIND.ammo, kit)).toBeNull();
    expect(slotHint(KIND.bandage, kit)).toBeNull();
  });
});

describe("refusal text", () => {
  test("a refusal without a message gets a line for its action", () => {
    expect(refusalText({ type: "reload" }, undefined)).toEqual({
      text: "Nothing to reload",
      hint: true,
    });
    expect(refusalText({ type: "use" }, "").text).toBe("Cannot use a bandage now");
    expect(refusalText({ type: "pickUp", loot: 1, slot: 0 }, undefined).text).toBe(
      "Cannot take that card",
    );
  });

  test("advice is a hint, a plain failure is an error", () => {
    const pick: Action = { type: "pickUp", loot: 1, slot: 0 };
    expect(refusalText(pick, "Guns go in Gun 1 or Gun 2")).toEqual({
      text: "Guns go in Gun 1 or Gun 2",
      hint: true,
    });
    expect(refusalText(pick, "Too far away").hint).toBe(false);
    expect(refusalText(pick, "That card is gone").hint).toBe(false);
  });
});

describe("desktop key hints", () => {
  test("the hint line comes from the bindings table", () => {
    expect(helpLine()).toBe("E pick up · R reload · F melee · Q swap · G drop · H heal");
  });

  test("slots show their keys; melee has none", () => {
    expect(slotKey(0)).toBe("1");
    expect(slotKey(1)).toBe("2");
    expect(slotKey(2)).toBeUndefined();
    expect(slotKey(3)).toBe("H");
  });
});

describe("knock-out slip", () => {
  test("names the place and the player count", () => {
    expect(koSlipText(7, 12)).toBe("Knocked out · 7th of 12");
    expect(koSlipText(2, 4)).toBe("Knocked out · 2nd of 4");
  });

  test("ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
    ]);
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
