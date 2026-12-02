import { describe, expect, it } from "vitest";
import { KIND } from "../rules/types";
import { COMMANDS, MOVE_KEYS } from "./bindings";
import {
  buildObs,
  CARD_REACH,
  type CoachEvent,
  completedBy,
  createCoach,
  DONE_MS,
  FOE_NEAR,
  MIN_SHOW_MS,
  type Obs,
  type ObsInput,
  pickTip,
  TIPS,
  tipKey,
  WALK_TILES,
  WASD_TEXT,
} from "./coach";

const input = (patch: Partial<ObsInput> = {}): ObsInput => ({
  tick: 0,
  out: false,
  alive: true,
  x: 10,
  y: 10,
  hp: 100,
  maxHp: 100,
  gliding: false,
  healing: false,
  gunInHand: false,
  mag: null,
  ammo: null,
  gunsHeld: 0,
  heals: 0,
  loot: [],
  tokens: [],
  ownSeat: 0,
  lid: null,
  lidStage: 0,
  ...patch,
});
const obsOf = (patch: Partial<ObsInput> = {}, prev: Obs | null = null): Obs =>
  buildObs(input(patch), prev);
const none = new Set<string>();
const tipId = (o: Obs, done: Set<string> = none): string | null => pickTip(o, done)?.id ?? null;
const tip = (id: string) => TIPS.find((t) => t.id === id) as (typeof TIPS)[number];
const ev = (...t: CoachEvent["t"][]): CoachEvent[] => t.map((x) => ({ t: x }));

describe("copy", () => {
  it("takes key names from the bindings table", () => {
    expect(tip("heal").desktop).toBe("You're hurt. Press H to heal.");
    expect(tip("reload").desktop).toBe("Empty! Press R to reload.");
    expect(tip("glide").desktop).toBe("You ride in on a card. Press Space to land.");
    expect(tip("swap").desktop).toBe("Press Q to switch guns.");
    expect(tip("melee").desktop).toBe("Close up? Right click or F to swing.");
    expect(tip("card").desktop).toBe("Click the card or press E to flip it, again to take it.");
    expect(COMMANDS.hopOff.keys[0]).toBe("Space");
  });
  it("names only movement keys that exist", () => {
    for (const k of WASD_TEXT.split(" ")) {
      expect(MOVE_KEYS.some(([c]) => c === `Key${k}`)).toBe(true);
    }
  });
  it("has unique ids", () => {
    expect(new Set(TIPS.map((t) => t.id)).size).toBe(TIPS.length);
  });
});

describe("buildObs", () => {
  it("flags knocked out and spectating as out, not playing", () => {
    const o = obsOf({ out: true });
    expect(o.out).toBe(true);
    expect(o.playing).toBe(false);
    expect(obsOf({ alive: false }).playing).toBe(false);
  });
  it("measures hurt against the round's maximum health", () => {
    expect(obsOf({ hp: 60 }).hurt).toBe(true);
    expect(obsOf({ hp: 61 }).hurt).toBe(false);
    expect(obsOf({ hp: 180, maxHp: 300 }).hurt).toBe(true);
    expect(obsOf({ hp: 200, maxHp: 300 }).hurt).toBe(false);
  });
  it("adds up distance walked, skips the glide and jumps", () => {
    let o = obsOf({ x: 0, y: 0, gliding: true });
    o = obsOf({ x: 20, y: 0, gliding: true }, o);
    expect(o.walked).toBe(0);
    o = obsOf({ x: 20, y: 0 }, o);
    o = obsOf({ x: 21, y: 0 }, o);
    o = obsOf({ x: 21, y: 2 }, o);
    expect(o.walked).toBe(3);
    o = obsOf({ x: 60, y: 60 }, o);
    expect(o.walked).toBe(3);
  });
  it("sees a gun or rulebook card in reach, never ammo or a far card", () => {
    expect(obsOf({ loot: [[1, 0, 11, 10]] }).cardNear).toBe(true);
    expect(obsOf({ loot: [[1, 6, 10, 10]] }).cardNear).toBe(true);
    expect(obsOf({ loot: [[1, 7, 10, 10]] }).cardNear).toBe(false);
    expect(obsOf({ loot: [[1, 0, 10 + CARD_REACH + 0.2, 10]] }).cardNear).toBe(false);
  });
  it("sees another living token close, not yourself or a knocked-out one", () => {
    const t = (seat: number, x: number, alive = true) => ({ seat, x, y: 10, alive });
    expect(obsOf({ tokens: [t(0, 10), t(1, 10 + FOE_NEAR - 0.1)] }).foeNear).toBe(true);
    expect(obsOf({ tokens: [t(0, 10)] }).foeNear).toBe(false);
    expect(obsOf({ tokens: [t(1, 11, false)] }).foeNear).toBe(false);
    expect(obsOf({ tokens: [t(1, 10 + FOE_NEAR + 1)] }).foeNear).toBe(false);
  });
  it("sees the lid hurting only outside the opening", () => {
    const rect: [number, number, number, number] = [0, 0, 5, 5];
    const lid = { kind: "shrink" as const, damaging: true, rect };
    expect(obsOf({ lid, x: 8, y: 8 }).outsideHurt).toBe(true);
    expect(obsOf({ lid, x: 2, y: 2 }).outsideHurt).toBe(false);
    expect(obsOf({ lid: { ...lid, damaging: false }, x: 8, y: 8 }).outsideHurt).toBe(false);
    expect(obsOf({ lid, x: 8, y: 8, gliding: true }).outsideHurt).toBe(false);
  });
  it("sees the lid warning", () => {
    const rect: [number, number, number, number] = [0, 0, 5, 5];
    expect(obsOf({ lid: { kind: "warn", damaging: false, rect } }).lidWarn).toBe(true);
    expect(obsOf({ lid: { kind: "shrink", damaging: true, rect } }).lidWarn).toBe(false);
  });
  it("sees an empty magazine only with a gun in hand", () => {
    expect(obsOf({ gunInHand: true, mag: 0, ammo: 30 })).toMatchObject({
      magEmpty: true,
      hasAmmo: true,
    });
    expect(obsOf({ gunInHand: false, mag: 0 }).magEmpty).toBe(false);
    expect(obsOf({ gunInHand: true, mag: null }).magEmpty).toBe(false);
  });
});

describe("pickTip: priority and conditions", () => {
  it("shows nothing when nothing applies", () => {
    expect(tipId(obsOf({ gunsHeld: 0, hp: 100 }, obsOf({ x: 0 })))).toBe("walk");
    const walked = { ...obsOf({ gunsHeld: 0 }), walked: 5 };
    expect(tipId(walked)).toBeNull();
  });
  it("out beats everything", () => {
    const o = obsOf({ out: true, alive: false, hp: 10 });
    expect(tipId(o)).toBe("out");
  });
  it("shows no play tips to a player who is out", () => {
    const o = obsOf({ out: true, gunsHeld: 2, hp: 10, heals: 1 });
    expect(pickTip(o, new Set(["out"]))).toBeNull();
  });
  it("outside the lid beats gliding-free tips below it", () => {
    const lid = {
      kind: "shrink" as const,
      damaging: true,
      rect: [0, 0, 5, 5] as [number, number, number, number],
    };
    const o = obsOf({ lid, x: 8, y: 8, hp: 10, heals: 1, gunsHeld: 2 });
    expect(tipId(o)).toBe("outside");
  });
  it("gliding", () => {
    expect(tipId(obsOf({ gliding: true }))).toBe("glide");
  });
  it("hurt with a bandage says heal, hurt without says walk over one", () => {
    expect(tipId(obsOf({ hp: 50, heals: 1, gunsHeld: 1 }))).toBe("heal");
    expect(tipId(obsOf({ hp: 50, heals: 0, gunsHeld: 0 }))).toBe("walk");
    const walked = { ...obsOf({ hp: 50, heals: 0 }), walked: 5 };
    expect(tipId(walked)).toBe("noBandage");
    expect(tipId(obsOf({ hp: 50, heals: 1, healing: true, gunsHeld: 1 }))).toBe("aim");
  });
  it("empty magazine: reload with spare ammo, say so without", () => {
    const base = { gunInHand: true, gunsHeld: 1, mag: 0 };
    expect(tipId(obsOf({ ...base, ammo: 20 }))).toBe("reload");
    expect(tipId(obsOf({ ...base, ammo: 0 }))).toBe("noAmmo");
    expect(tipId(obsOf({ ...base, ammo: null }))).toBe("aim");
  });
  it("a card in reach comes before melee, aim and swap", () => {
    const o = obsOf({
      loot: [[1, 0, 10, 10]],
      gunsHeld: 2,
      tokens: [{ seat: 1, x: 11, y: 10, alive: true }],
    });
    expect(tipId(o)).toBe("card");
  });
  it("melee, then aim, then swap, then walk", () => {
    const foe = [{ seat: 1, x: 11, y: 10, alive: true }];
    expect(tipId(obsOf({ tokens: foe, gunsHeld: 2 }))).toBe("melee");
    expect(tipId(obsOf({ gunsHeld: 2 }))).toBe("aim");
    const fired = new Set(["aim"]);
    expect(tipId(obsOf({ gunsHeld: 2 }), fired)).toBe("swap");
    expect(tipId(obsOf({ gunsHeld: 1 }), fired)).toBeNull();
    expect(tipId(obsOf({ gunsHeld: 0 }))).toBe("walk");
  });
  it("walk stops once the player has walked enough", () => {
    expect(tip("walk").when({ ...obsOf(), walked: WALK_TILES })).toBe(false);
  });
  it("lid warning shows once per stage", () => {
    const lid = {
      kind: "warn" as const,
      damaging: false,
      rect: [0, 0, 5, 5] as [number, number, number, number],
    };
    const walked = { ...obsOf({ lid, lidStage: 2 }), walked: 9 };
    expect(tipId(walked)).toBe("lidWarn");
    expect(tipId(walked, new Set(["lidWarn#2"]))).toBeNull();
    expect(tipId({ ...walked, lidStage: 3 }, new Set(["lidWarn#2"]))).toBe("lidWarn");
  });
});

describe("completedBy", () => {
  const o = (patch: Partial<ObsInput> = {}) => obsOf(patch);
  const done = (prev: Obs, next: Obs, ...events: CoachEvent["t"][]) =>
    completedBy(prev, next, ev(...events));

  it("gliding is done on landing", () => {
    expect(done(o({ gliding: true }), o())).toContain("glide");
    expect(done(o({ gliding: true }), o({ gliding: true }))).not.toContain("glide");
  });
  it("heal is done when a heal completes with more health", () => {
    expect(done(o({ healing: true, hp: 50 }), o({ hp: 75 }))).toContain("heal");
    expect(done(o({ healing: true, hp: 50 }), o({ hp: 50 }))).not.toContain("heal");
  });
  it("reload, melee, fire and swap are done on their event", () => {
    expect(done(o(), o(), "reload")).toContain("reload");
    expect(done(o(), o(), "melee")).toContain("melee");
    expect(done(o(), o(), "fire")).toContain("aim");
    expect(done(o(), o(), "swap")).toContain("swap");
    expect(done(o(), o())).toEqual([]);
  });
  it("a card is done when taken from within reach", () => {
    const near = o({ loot: [[1, 0, 10, 10]] });
    const take = (kind?: number): CoachEvent[] => [{ t: "take", kind }];
    const doneWith = (p: Obs, e: CoachEvent[]) => completedBy(p, o(), e);
    expect(doneWith(near, take(0))).toContain("card");
    expect(doneWith(near, take(KIND.rulebook))).toContain("card");
    expect(doneWith(o(), take(0))).not.toContain("card");
  });
  it("walking over ammo or a bandage next to a gun does not finish the card tip", () => {
    const near = o({ loot: [[1, 0, 10, 10]] });
    const doneWith = (e: CoachEvent[]) => completedBy(near, o(), e);
    expect(doneWith([{ t: "take", kind: KIND.ammo }])).not.toContain("card");
    expect(doneWith([{ t: "take", kind: KIND.bandage }])).not.toContain("card");
    expect(doneWith([{ t: "take" }])).not.toContain("card");
  });
  it("walk is done after three tiles", () => {
    expect(done(o(), { ...o(), walked: WALK_TILES })).toContain("walk");
    expect(done(o(), { ...o(), walked: 1 })).not.toContain("walk");
  });
  it("leaving the lid is done for that stage only", () => {
    const lid = {
      kind: "shrink" as const,
      damaging: true,
      rect: [0, 0, 5, 5] as [number, number, number, number],
    };
    const outside = o({ lid, x: 8, y: 8, lidStage: 4 });
    expect(done(outside, o({ lid, x: 2, y: 2, lidStage: 4 }))).toContain("outside#4");
  });
  it("keys carry the scope", () => {
    expect(tipKey(tip("outside"), o({ lidStage: 7 }))).toBe("outside#7");
    expect(tipKey(tip("glide"), o())).toBe("glide");
  });
});

describe("createCoach", () => {
  const rect: [number, number, number, number] = [0, 0, 5, 5];
  it("does not show a completed tip again in the same round, and does after a reset", () => {
    const c = createCoach();
    expect(c.update(input({ gunsHeld: 1 }), [], 0)?.tip.id).toBe("aim");
    // fires: done, tick shows, then it goes and nothing else applies
    const v = c.update(input({ gunsHeld: 1 }), ev("fire"), 100);
    expect(v?.tip.id).toBe("aim");
    expect(v?.done).toBe(true);
    expect(c.update(input({ gunsHeld: 1 }), [], 100 + MIN_SHOW_MS + DONE_MS)).toBeNull();
    expect(c.update(input({ gunsHeld: 1 }), [], 20000)).toBeNull();
    c.reset();
    expect(c.update(input({ gunsHeld: 1 }), [], 30000)?.tip.id).toBe("aim");
  });
  it("keeps a tip at least the minimum time even when it stops applying", () => {
    const c = createCoach();
    expect(c.update(input({ hp: 40, heals: 1, gunsHeld: 0 }), [], 0)?.tip.id).toBe("heal");
    // healed up a moment later: tip stays, then goes
    const v = c.update(input({ hp: 100, heals: 0, gunsHeld: 0 }), [], 500);
    expect(v?.tip.id).toBe("heal");
    const w = c.update(input({ hp: 100, heals: 0, gunsHeld: 0 }), [], MIN_SHOW_MS + 1);
    expect(w?.tip.id).toBe("walk");
  });
  it("does not flicker between tips inside the minimum time", () => {
    const c = createCoach();
    expect(c.update(input({ gunsHeld: 0 }), [], 0)?.tip.id).toBe("walk");
    // a more urgent tip appears; the walk tip holds until its time is up
    expect(c.update(input({ gliding: true }), [], 800)?.tip.id).toBe("walk");
    expect(c.update(input({ gliding: true }), [], MIN_SHOW_MS + 10)?.tip.id).toBe("glide");
  });
  it("counts what the player did even when its tip was not shown", () => {
    const c = createCoach();
    c.update(input({ gliding: true }), [], 0);
    // lands: glide done; then holds the tick
    const v = c.update(input(), [], 100);
    expect(v?.tip.id).toBe("glide");
    expect(v?.done).toBe(true);
    c.update(input({ gunsHeld: 1 }), ev("fire"), 200);
    const later = c.update(input({ gunsHeld: 1 }), [], 200 + MIN_SHOW_MS + DONE_MS + 10);
    expect(later).toBeNull();
  });
  it("tips without an action count as done after their time", () => {
    const c = createCoach();
    const lid = { kind: "warn" as const, damaging: false, rect };
    const base = { lid, lidStage: 1, gunsHeld: 1 };
    c.update(input({ ...base, gunsHeld: 1 }), [], 0);
    expect(c.update(input(base), ev("fire"), 10)?.tip.id).toBe("aim");
    expect(c.update(input(base), [], 20 + MIN_SHOW_MS + DONE_MS)?.tip.id).toBe("lidWarn");
    expect(c.update(input(base), [], 20 + MIN_SHOW_MS + DONE_MS + 6001)).toBeNull();
    expect(c.update(input(base), [], 40000)).toBeNull();
    // the next stage warns again
    expect(c.update(input({ ...base, lidStage: 2 }), [], 41000)?.tip.id).toBe("lidWarn");
  });
  it("shows nothing without input (no seat, round over)", () => {
    const c = createCoach();
    expect(c.update(null, [], 0)).toBeNull();
  });
});
