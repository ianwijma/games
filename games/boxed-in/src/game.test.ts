import { createRandom, GameError, MAX_REJECTS, pack, unpack } from "@games/game";
import { MAX_SAVE_BYTES } from "@games/realtime";
import { realtimeCommitMessage, realtimeWireBytes } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { type Game, gameMaxHp, gameRules, gameTutorial } from "./client/accessors";
import { createViewer, FOV } from "./client/fov";
import { game } from "./game";
import { board } from "./rules/board";
import { ASSIST_TICKS } from "./rules/config";
import { dealDamage } from "./rules/damage";
import { testMap } from "./rules/map";
import { moveCircle } from "./rules/movement";
import { applyEventTo } from "./rules/sync";
import { type Config, type Controls, type Event, KIND, type State } from "./rules/types";
import { GUNS, RULES } from "./rules/weapons";
import { isFree, pointInPolygon } from "./rules/world";
import { buildLid, LID_CLOSED_TICK, LID_PHASES, LID_STAGES, lidAt } from "./rules/zone";
import { createRig } from "./testing";

const walk = (x: number, y: number, aim = 0): Controls => ({ x, y, aim, fire: false });
const fire = (aim = 0): Controls => ({ x: 0, y: 0, aim, fire: true });
function must<T>(v: T | undefined): T {
  if (v === undefined) throw new Error("missing");
  return v;
}
const player = (r: ReturnType<typeof createRig>, seat: number) => must(r.state.players[seat]);
const finalPoint = (r: ReturnType<typeof createRig>) => {
  const last = must(r.state.lid.r[r.state.lid.r.length - 1]);
  return [must(last[0]), must(last[1])] as const;
};
const kinds = (s: State) => s.players.map((p) => p.guns.map((g) => g?.[0] ?? null));

/** The smallest distance between any two tokens. */
function minGap(s: State): number {
  let m = Number.POSITIVE_INFINITY;
  for (let i = 0; i < s.players.length; i++)
    for (let j = i + 1; j < s.players.length; j++) {
      const a = must(s.players[i]);
      const b = must(s.players[j]);
      m = Math.min(m, Math.hypot(a.x - b.x, a.y - b.y));
    }
  return m;
}

function distToRect(x: number, y: number, w: { x: number; y: number; w: number; h: number }) {
  const cx = Math.max(w.x, Math.min(x, w.x + w.w));
  const cy = Math.max(w.y, Math.min(y, w.y + w.h));
  return Math.hypot(x - cx, y - cy);
}

describe("movement and commands (S1)", () => {
  it("slides along a wall face at full tangential speed", () => {
    // Wall x 20..30, y 20..24. Walking diagonally into its left face: x stays at 19.5, and y moves
    // 4 units/s * (1/sqrt 2) * 1 s = 2.83.
    const r = createRig(2);
    r.place(0, 19.5, 21);
    r.place(1, 50, 50);
    r.run(30, [walk(1, 1)]);
    expect(player(r, 0).x).toBeCloseTo(19.5, 2);
    expect(player(r, 0).y).toBeCloseTo(21 + 2.828, 1);
  });

  it("rounds a wall corner and never enters the wall", () => {
    const r = createRig(2);
    r.place(0, 19.5, 23.5);
    r.place(1, 50, 50);
    const wall = must(testMap.walls[0]);
    let minDist = 9;
    for (let i = 0; i < 90; i++) {
      r.step([walk(1, 1)]);
      minDist = Math.min(minDist, distToRect(player(r, 0).x, player(r, 0).y, wall));
    }
    expect(minDist).toBeGreaterThan(0.499);
    expect(player(r, 0).x).toBeGreaterThan(21);
    expect(player(r, 0).y).toBeGreaterThan(24);
  });

  it("stays inside the cut corner of the outline, and a long push does not tunnel", () => {
    const r = createRig(2);
    r.place(0, 50, 50);
    r.run(90, [walk(1, 1)]);
    expect(isFree(testMap, player(r, 0).x, player(r, 0).y)).toBe(true);
    expect(pointInPolygon(testMap.outline, player(r, 0).x, player(r, 0).y)).toBe(true);
    // A 6-unit shove straight at the 2-wide wall x 40..42 stops at its face.
    const [x] = moveCircle(testMap, 38, 20, 6, 0);
    expect(x).toBeCloseTo(39.5, 3);
  });

  it("validates untrusted controls and actions", () => {
    expect(game.parseControls?.({ x: Number.NaN, y: 0, aim: 0, fire: false })).toBeNull();
    expect(game.parseControls?.({ x: 3, y: 4, aim: 0, fire: true })).toMatchObject({ fire: true });
    const c = game.parseControls?.({ x: 3, y: 4, aim: 1, fire: false }) as Controls;
    expect(Math.hypot(c.x, c.y)).toBeCloseTo(1, 6);
    expect(game.parseAction?.({ type: "pickUp", loot: 7, slot: 1 })).toEqual({
      type: "pickUp",
      loot: 7,
      slot: 1,
    });
    for (const bad of [{ type: "nope" }, { type: "drop", slot: 9 }, { type: "swap", a: 0 }, 5]) {
      expect(() => game.parseAction?.(bad)).toThrow(GameError);
    }
  });
});

describe("guns (S2)", () => {
  // Shooter at x=30, target 5 units away at x=35, spread zero, both on y=50. The bullet starts
  // 0.6 from the shooter's centre and meets the target's edge when 0.6 + speed*age/30 >= 4.5, so
  // age >= 117/speed. A shot at tick T hits at tick T+age. Cooldowns are in ticks, first shot at 1.
  //   Pea Pistol  v40: age 3 -> first hit 4;  18 dmg, 6 hits; shots 1,9,..,41 -> KO 41+3 = 44
  //   Popper      v35: age 4 -> first hit 5;  11 dmg, 10 hits; shots 1,4,..,28 -> KO 28+4 = 32
  //   Scatter     v30: age 4 -> first hit 5;  8x9 = 72, 2 volleys; second at 1+27 = 28 -> KO 32
  //   Dart Rifle  v50: age 3 -> first hit 4;  16 dmg, 7 hits; shots 1,7,..,37 -> KO 40
  //   Longshot    v90: age 2 -> first hit 3;  70 dmg, 2 hits; shots 1, 1+38 = 39 -> KO 41
  const table: [string, number, number, number][] = [
    ["pea-pistol", 0, 4, 44],
    ["popper", 1, 5, 32],
    ["scatter", 2, 5, 32],
    ["dart-rifle", 3, 4, 40],
    ["longshot", 4, 3, 41],
  ];
  it.each(table)("%s: first hit and knock-out tick", (_name, kind, firstHit, ko) => {
    const r = createRig(2, { zeroSpread: true });
    r.place(0, 30, 50, 0);
    r.place(1, 35, 50);
    player(r, 0).guns[0] = [kind, 30];
    player(r, 0).ammo = 99;
    let hit = 0;
    let out = 0;
    for (let i = 0; i < 100 && !out; i++) {
      const events = r.step([fire()]);
      if (!hit && player(r, 1).hp < 100) hit = r.tick;
      if (events.some((e) => e.t === "ko" && e.seat === 1)) out = r.tick;
    }
    expect([hit, out]).toEqual([firstHit, ko]);
  });

  it("empties the magazine, reloads by itself while fire is held, and uses the shared reserve", () => {
    const r = createRig(2, { zeroSpread: true });
    r.place(0, 5, 55, 0);
    r.place(1, 55, 5);
    player(r, 0).guns[0] = [4, 2]; // two Longshot rounds left
    player(r, 0).ammo = 10;
    r.run(80, [fire()]); // shots at 1 and 39, then the empty magazine starts a reload
    expect(player(r, 0).guns[0]?.[1]).toBe(0);
    expect(player(r, 0).reloadAt).toBeGreaterThan(0);
    r.run(80, [walk(0, 0, 0)]);
    expect(player(r, 0).guns[0]?.[1]).toBe(4);
    expect(player(r, 0).ammo).toBe(6); // a full magazine of 4 came out of the reserve of 10
    expect(() => r.act(0, { type: "reload" })).toThrow(GameError); // full magazine
  });

  it('refuses a reload with nothing in the reserve: "No spare ammo"', () => {
    const r = createRig(2);
    r.place(0, 5, 55, 0);
    r.place(1, 55, 5);
    player(r, 0).guns[0] = [4, 1];
    player(r, 0).ammo = 0;
    expect(() => r.act(0, { type: "reload" })).toThrow("No spare ammo");
    player(r, 0).guns[0] = [4, 4]; // full magazine: a different refusal
    expect(() => r.act(0, { type: "reload" })).toThrow("Nothing to reload");
  });

  it("stops bullets at walls", () => {
    // The wall x 40..42, y 10..30 stands between the shooter and the target.
    const r = createRig(2, { zeroSpread: true });
    r.place(0, 30, 20, 0);
    r.place(1, 45, 20);
    player(r, 0).guns[0] = [3, 24];
    r.run(60, [fire()]);
    expect(player(r, 1).hp).toBe(100);
    expect(
      r.state.bullets.every((b) => b[0] + Math.cos(b[2]) * 10 < 41 || b[3] > r.tick - 40),
    ).toBe(true);
  });

  it("keeps at most 200 bullets in flight", () => {
    // Scatter fires 8 pellets a shot; 30 shots would be 240. Bullets are kept young so none expire.
    const s = createRig(2);
    s.place(0, 5, 5, 0);
    s.place(1, 55, 5);
    for (let i = 0; i < 30; i++) {
      player(s, 0).guns[0] = [2, 5];
      player(s, 0).nextFire = 0;
      s.step([fire(0.5)]);
      for (const b of s.state.bullets) b[3] = s.tick;
    }
    expect(s.state.bullets).toHaveLength(200);
  });
});

describe("melee (S3)", () => {
  // Flick: arc 1.75 rad (half 0.875), reach 1.2 (+0.5 target radius), 20 dmg, knock-back 0.8.
  const swingAt = (angle: number) => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 30 + Math.cos(angle), 50 + Math.sin(angle));
    r.act(0, { type: "melee" });
    return player(r, 1).hp;
  };

  it("hits inside the arc edge and misses just outside it", () => {
    expect(swingAt(0.87)).toBe(80);
    expect(swingAt(-0.87)).toBe(80);
    expect(swingAt(0.88)).toBe(100);
  });

  it("hits once per swing, and the cooldown refuses a second swing", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 31, 50);
    r.act(0, { type: "melee" });
    expect(player(r, 1).hp).toBe(80);
    r.place(1, 31, 50);
    expect(() => r.act(0, { type: "melee" })).toThrow(GameError);
    expect(player(r, 1).hp).toBe(80);
    r.run(12);
    r.place(1, 31, 50);
    r.act(0, { type: "melee" });
    expect(player(r, 1).hp).toBe(60);
  });

  it("knocks back by the table distance, and a wall stops it", () => {
    const open = createRig(2);
    open.place(0, 30, 50, 0);
    open.place(1, 31, 50);
    open.act(0, { type: "melee" });
    expect(player(open, 1).x).toBeCloseTo(31.8, 2);

    // Rulebook knock-back 3 against the wall face at x=40.
    const walled = createRig(2);
    walled.place(0, 38, 20, 0);
    walled.place(1, 39, 20);
    player(walled, 0).melee = KIND.rulebook;
    walled.act(0, { type: "melee" });
    expect(player(walled, 1).hp).toBe(55);
    expect(player(walled, 1).x).toBeCloseTo(39.5, 3);
  });

  it("does not hit through a wall", () => {
    // A thin wall between two tokens that are well inside reach and arc of each other.
    const thin = { x: 30.55, y: 48, w: 0.1, h: 4 };
    testMap.walls.push(thin);
    try {
      const r = createRig(2);
      r.place(0, 30, 50, 0);
      r.place(1, 31.2, 50);
      r.act(0, { type: "melee" });
      expect(player(r, 1).hp).toBe(100);
      expect(player(r, 1).x).toBeCloseTo(31.2, 3);
    } finally {
      testMap.walls.splice(testMap.walls.indexOf(thin), 1);
    }
  });
});

describe("loot and inventory (S5)", () => {
  it("picks up ammo, better armour and the bag by walking; the lower seat wins a clash", () => {
    const r = createRig(2);
    r.place(0, 30, 50);
    r.place(1, 30, 50);
    const armour = r.putLoot(KIND.armour2, 30.4, 50);
    r.putLoot(KIND.ammo, 30, 50.8);
    r.putLoot(KIND.diceBag, 45, 50);
    const events = r.step();
    expect(player(r, 0).armour).toBe(2);
    expect(player(r, 1).armour).toBe(0);
    expect(player(r, 0).ammo).toBe(30);
    expect(player(r, 1).ammo).toBe(0);
    expect(events).toContainEqual({ t: "take", id: armour, by: 0 });
    // Worse armour is left on the ground; the bag is taken.
    r.putLoot(KIND.armour1, 30, 50);
    r.place(1, 45, 50);
    r.step();
    expect(player(r, 0).armour).toBe(2);
    expect(r.state.loot.some((l) => l[1] === KIND.armour1)).toBe(true);
    expect(player(r, 1).bag).toBe(true);
  });

  it("swaps a held gun with a ground card in one step and puts the old one down there", () => {
    const r = createRig(2);
    r.place(0, 30, 50);
    r.place(1, 50, 50);
    player(r, 0).guns[0] = [0, 5];
    const card = r.putLoot(1, 31, 50, 30);
    const before = JSON.stringify(r.state);
    expect(() => r.act(0, { type: "pickUp", loot: card, slot: 2 })).toThrow(GameError);
    expect(() => r.act(1, { type: "pickUp", loot: card, slot: 0 })).toThrow(GameError); // too far
    expect(JSON.stringify(r.state)).toBe(before); // refusals change nothing
    // Accepted now, taken at the start of the next tick (S5: claims resolve together).
    r.act(0, { type: "pickUp", loot: card, slot: 0 });
    expect(player(r, 0).guns[0]).toEqual([0, 5]);
    const events = r.step();
    expect(player(r, 0).guns[0]).toEqual([1, 30]);
    const down = r.state.loot.find((l) => l[1] === 0);
    expect(down?.slice(2)).toEqual([31, 50, 5]);
    expect(r.state.loot).toHaveLength(1);
    expect(events.map((e) => e.t)).toEqual(["take", "spawn", "inv"]);
    // A second take of the same card is refused: it is gone.
    expect(() => r.act(0, { type: "pickUp", loot: card, slot: 0 })).toThrow(GameError);
  });

  it("two pick-ups of one card in one tick: the lower seat gets it, whoever asked first", () => {
    const r = createRig(3);
    r.place(0, 30, 50);
    r.place(1, 31, 50);
    r.place(2, 60, 60);
    const card = r.putLoot(1, 30.5, 50, 30);
    r.act(1, { type: "pickUp", loot: card, slot: 0 }); // both accepted at request time
    r.act(0, { type: "pickUp", loot: card, slot: 0 });
    r.step();
    expect(player(r, 0).guns[0]).toEqual([1, 30]);
    expect(player(r, 1).guns[0]).toBeNull();
    expect(r.state.loot).toHaveLength(0);
  });

  it("a dropped reserve keeps its size and gives that much on pickup", () => {
    for (const reserve of [1, 150]) {
      const r = createRig(3);
      r.place(0, 30, 50);
      r.place(1, 40, 50);
      r.place(2, 60, 60);
      player(r, 0).ammo = reserve;
      r.gone(0);
      r.step(); // a live leave is settled at the end of the next tick
      const card = r.state.loot.find((l) => l[1] === KIND.ammo);
      expect(card?.[4]).toBe(reserve);
      r.place(1, card?.[2] as number, card?.[3] as number);
      r.step();
      expect(player(r, 1).ammo).toBe(reserve);
    }
  });

  it("picks up a bandage by walking over it, and leaves it at the limit", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 50, 50);
    const p = player(r, 0);
    for (let i = 1; i <= 3; i++) {
      r.putLoot(KIND.bandage, 30, 50);
      r.step();
      expect(p.heals).toBe(i);
    }
    expect(r.state.loot).toHaveLength(0);
    // At the limit (3 without a bag) the card stays on the ground.
    r.putLoot(KIND.bandage, 30, 50);
    r.step();
    expect(p.heals).toBe(3);
    expect(r.state.loot).toHaveLength(1);
    // An explicit pick-up is refused too, but ignores the slot when there is room.
    const card = r.state.loot[0]?.[0] as number;
    expect(() => r.act(0, { type: "pickUp", loot: card, slot: 0 })).toThrow("Bandages are full");
    p.heals = 2;
    r.act(0, { type: "pickUp", loot: card, slot: 1 });
    r.step();
    expect(p.heals).toBe(3);
    expect(r.state.loot).toHaveLength(0);
  });

  it("the dice bag raises the bandage limit from 3 to 6", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 50, 50);
    const p = player(r, 0);
    p.bag = true;
    for (let i = 0; i < 8; i++) {
      r.putLoot(KIND.bandage, 30, 50);
      r.step();
    }
    expect(p.heals).toBe(6);
    expect(r.state.loot.filter((l) => l[1] === KIND.bandage)).toHaveLength(2);
  });

  it("refuses a heal at full health, without bandages and while reloading", () => {
    const r = createRig(2);
    const p = player(r, 0);
    expect(() => r.act(0, { type: "use" })).toThrow("Already at full health");
    p.hp = 50;
    expect(() => r.act(0, { type: "use" })).toThrow("No bandages");
    p.heals = 1;
    p.guns[0] = [0, 1];
    p.ammo = 30;
    r.act(0, { type: "reload" });
    expect(() => r.act(0, { type: "use" })).toThrow("Reloading");
    expect(p.healAt).toBe(0);
  });

  it("a heal takes 1.5 s, then gives 25 health and uses one bandage", () => {
    const r = createRig(2);
    const p = player(r, 0);
    p.hp = 50;
    p.heals = 2;
    r.act(0, { type: "use" });
    expect(p.healAt).toBeGreaterThan(0);
    expect(() => r.act(0, { type: "use" })).toThrow("Already healing");
    r.run(40, [walk(0, 0, 0)]);
    expect([p.hp, p.heals]).toEqual([50, 2]); // not yet
    r.run(10, [walk(0, 0, 0)]);
    expect([p.hp, p.heals, p.healAt]).toEqual([75, 1, 0]);
  });

  it("firing or swinging cancels the heal and keeps the bandage", () => {
    const r = createRig(2);
    r.place(0, 5, 55, 0);
    r.place(1, 55, 5);
    const p = player(r, 0);
    p.hp = 50;
    p.heals = 1;
    p.guns[0] = [0, 10];
    r.act(0, { type: "use" });
    r.run(10, [walk(0, 0, 0)]);
    r.step([fire()]);
    expect(p.healAt).toBe(0);
    r.run(60, [walk(0, 0, 0)]);
    expect([p.hp, p.heals]).toEqual([50, 1]);
    r.act(0, { type: "use" });
    r.act(0, { type: "melee" });
    expect(p.healAt).toBe(0);
    r.run(60, [walk(0, 0, 0)]);
    expect([p.hp, p.heals]).toEqual([50, 1]);
  });

  it("drops a bandage as a card, and a knock-out drops one card per bandage", () => {
    const r = createRig(3);
    r.place(0, 30, 50, 0);
    r.place(1, 50, 50);
    r.place(2, 60, 60);
    const p = player(r, 0);
    p.heals = 3;
    r.act(0, { type: "drop", slot: 3 });
    expect(p.heals).toBe(2);
    expect(r.state.loot.filter((l) => l[1] === KIND.bandage)).toHaveLength(1);
    r.gone(0);
    r.step();
    expect(r.state.loot.filter((l) => l[1] === KIND.bandage)).toHaveLength(3);
    expect(p.heals).toBe(0);
    expect(() => r.act(1, { type: "drop", slot: 3 })).toThrow(GameError); // none held
  });

  it("a bandage dropped at the map edge is not taken straight back", () => {
    const r = createRig(2);
    r.place(0, 0.5, 30, Math.PI); // facing left, into the edge
    r.place(1, 50, 50);
    const p = player(r, 0);
    p.heals = 3;
    r.act(0, { type: "drop", slot: 3 });
    expect(p.heals).toBe(2);
    const card = must(r.state.loot.find((l) => l[1] === KIND.bandage));
    expect(Math.hypot(card[2] - p.x, card[3] - p.y)).toBeGreaterThan(RULES.autoPickupRadius);
    r.step();
    expect(p.heals).toBe(2);
    expect(r.state.loot.filter((l) => l[1] === KIND.bandage)).toHaveLength(1);
  });

  it("a bandage dropped diagonally into the edge is measured where the card is stored", () => {
    const r = createRig(2);
    r.place(0, 0.5, 10.001, 2.363);
    r.place(1, 50, 50);
    const p = player(r, 0);
    p.heals = 3;
    r.act(0, { type: "drop", slot: 3 });
    r.step();
    expect(p.heals).toBe(2);
    expect(r.state.loot.filter((l) => l[1] === KIND.bandage)).toHaveLength(1);
  });

  it("drops guns, and swapping guns works", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 50, 50);
    const p = player(r, 0);
    p.guns = [
      [3, 24],
      [0, 12],
    ];
    r.act(0, { type: "drop", slot: 0 });
    expect(p.guns).toEqual([null, [0, 12]]);
    expect(p.slot).toBe(1); // the empty active slot moved to the other gun
    expect(r.state.loot.filter((l) => l[1] === 3)).toHaveLength(1);
    expect(() => r.act(0, { type: "swap", a: 1, b: 1 })).toThrow(GameError); // already in hand
    expect(() => r.act(0, { type: "swap", a: 0, b: 0 })).toThrow(GameError); // empty slot
    p.guns[0] = [3, 24];
    r.act(0, { type: "swap", a: 0, b: 0 }); // selects the gun slot
    expect(p.slot).toBe(0);
    expect(() => r.act(0, { type: "swap", a: 0, b: 3 })).toThrow(GameError);
    expect(() => r.act(0, { type: "drop", slot: 2 })).toThrow(GameError); // bare hands
  });

  it("keeps at most 400 cards: the oldest dropped card goes first", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 50, 50);
    for (let i = 0; i < 400; i++) r.putLoot(KIND.ammo, 5 + (i % 50), 5 + Math.floor(i / 50));
    r.state.firstDrop = r.state.nextLoot;
    const oldest = r.state.loot[0]?.[0] as number;
    player(r, 0).guns = [
      [0, 12],
      [1, 30],
    ];
    const first = r.act(0, { type: "drop", slot: 0 });
    expect(r.state.loot).toHaveLength(400);
    // No dropped card yet besides the new one: the oldest card on the board goes.
    expect(first).toContainEqual({ t: "take", id: oldest, by: -1 });
    const droppedId = r.state.nextLoot - 1;
    r.act(0, { type: "drop", slot: 1 });
    expect(r.state.loot).toHaveLength(400);
    expect(r.state.loot.some((l) => l[0] === droppedId)).toBe(false);
    expect(r.state.loot.some((l) => l[0] === oldest + 1)).toBe(true);
  });
});

describe("room settings", () => {
  const validate = game.validateConfig as (raw: unknown) => Config;
  const setupWith = (raw: unknown, players = 2, seed = 5) =>
    game.setup({
      players: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `n${i}` })),
      config: validate(raw),
      random: createRandom(seed),
      round: 1,
    });
  const asGame = (state: State) => ({ game: state }) as unknown as Game;

  it("validates each option, fills defaults and rejects junk", () => {
    expect(validate(undefined)).toEqual({
      map: "board",
      lid: "normal",
      dropIn: "glide",
      tutorial: false,
      health: 100,
      damage: "normal",
      start: "empty",
      loot: "normal",
      vision: "cone",
      radar: "off",
      bots: false,
      botLevel: "normal",
      dev: false,
    });
    expect(game.defaultConfig).toEqual(validate(undefined));
    const good: Partial<Record<keyof Config, unknown[]>> = {
      lid: ["off", "slow", "normal", "fast"],
      dropIn: ["glide", "ground"],
      tutorial: [true, false],
      health: [100, 150, 200],
      damage: ["low", "normal", "high"],
      start: ["empty", "armed"],
      loot: ["scarce", "normal", "plenty"],
      vision: ["cone", "full"],
      radar: ["off", "near", "all"],
    };
    for (const [key, values] of Object.entries(good))
      for (const v of values) expect(validate({ [key]: v })[key as keyof Config]).toBe(v);
    const junk = validate({
      lid: 3,
      dropIn: "fly",
      tutorial: "yes",
      health: 999,
      damage: "huge",
      start: 1,
      loot: null,
      vision: [],
      radar: "some",
    });
    expect(junk).toEqual(validate(undefined));
  });

  it("tutorial mode: 300 health and an extra slow lid, whatever else is chosen", () => {
    const s = setupWith({ tutorial: true, lid: "fast", health: 100 });
    expect(s.players.every((p) => p.hp === 300)).toBe(true);
    expect(s.lid.k).toBe(2.5);
    expect(s.lid.at).toBe(s.glideTicks + 90 * 30);
    expect(gameTutorial(asGame(s))).toBe(true);
    expect(gameMaxHp(asGame(s))).toBe(300);
    expect(gameTutorial(asGame(setupWith({})))).toBe(false);
    const off = setupWith({ tutorial: true, lid: "off" });
    expect(off.lid.off).toBeUndefined();
    expect(off.lid.r.length).toBeGreaterThan(0);
  });

  it("health: everyone starts at it and a bandage never heals past it", () => {
    for (const health of [100, 150, 200] as const) {
      const r = createRig(2, { config: { health } });
      expect(player(r, 0).hp).toBe(health);
      expect(gameMaxHp(asGame(r.state))).toBe(health);
    }
    const r = createRig(2, { config: { health: 150 } });
    const p = player(r, 0);
    p.heals = 2;
    p.hp = 140;
    r.act(0, { type: "use" });
    r.run(RULES.healTicks + 1);
    expect(p.hp).toBe(150);
    expect(p.heals).toBe(1);
    expect(() => r.act(0, { type: "use" })).toThrow("Already at full health");
    p.hp = 100;
    r.act(0, { type: "use" }); // below the new maximum: allowed
    // At 100 health the default round is full already.
    const d = createRig(2);
    expect(() => d.act(0, { type: "use" })).toThrow("Already at full health");
  });

  it("cards on the board: scarce < normal < plenty, within the 400 cap", () => {
    const n = (loot: string) => setupWith({ loot }).loot.length;
    const normal = n("normal");
    expect(normal).toBe(board.lootSpots.length);
    expect(n("scarce")).toBeLessThan(normal);
    expect(n("scarce")).toBeGreaterThan(normal * 0.4);
    expect(n("plenty")).toBeGreaterThan(normal);
    expect(n("plenty")).toBeLessThanOrEqual(400);
    for (let seed = 1; seed <= 10; seed++)
      expect(setupWith({ loot: "plenty" }, 2, seed).loot.length).toBeLessThanOrEqual(400);
  });

  it("plenty never passes the 400 cap, also where bonus cards crowd the last spots", () => {
    expect(setupWith({ loot: "plenty" }, 2, 16).loot.length).toBeLessThanOrEqual(400);
    for (let seed = 1; seed <= 100; seed++)
      expect(setupWith({ loot: "plenty" }, 2, seed).loot.length).toBeLessThanOrEqual(400);
  });

  it("start with a gun: the weakest gun, full, and one spare magazine", () => {
    const armed = setupWith({ start: "armed" });
    for (const p of armed.players) {
      expect(p.guns).toEqual([[0, GUNS[0]?.magazine], null]);
      expect(p.ammo).toBe(GUNS[0]?.magazine);
    }
    for (const p of setupWith({}).players) {
      expect(p.guns).toEqual([null, null]);
      expect(p.ammo).toBe(0);
    }
  });

  it("damage scales gun and melee hits, not the lid", () => {
    const hit = (damage: string, raw: number) => {
      const r = createRig(2, { config: { damage: damage as never } });
      return dealDamage(r.state, 1, raw, 0, 0);
    };
    expect(hit("normal", 20)).toBe(20);
    expect(hit("low", 20)).toBe(14);
    expect(hit("high", 20)).toBe(30);
    // A real flick (20 damage) through the rules.
    const r = createRig(2, { config: { damage: "high" } });
    r.place(0, 10, 10, 0);
    r.place(1, 11, 10, Math.PI);
    r.act(0, { type: "melee" });
    r.step();
    expect(player(r, 1).hp).toBe(70);
    // Lid damage is the same at any setting.
    const lidHp = (damage: string) => {
      const q = createRig(2, { config: { damage: damage as never }, map: "test" });
      const p = player(q, 0);
      const before = p.hp;
      q.place(0, 10, 10);
      q.state.lid.r = [[0, 0, 1, 1]];
      q.state.lid.at = 0;
      q.state.lid.pace = 20;
      q.run(300);
      return before - p.hp;
    };
    expect(lidHp("low")).toBeGreaterThan(0);
    expect(lidHp("low")).toBe(lidHp("high"));
  });

  it("drop-in on the ground: landed, on free spots, not stacked, lid grace from tick 0", () => {
    for (const mapId of ["test", "board"] as const) {
      for (let seed = 1; seed <= 50; seed++) {
        const s = setupWith({ dropIn: "ground", map: mapId }, 20, seed);
        const map = mapId === "board" ? board : testMap;
        expect(s.players.every((p) => !p.gliding && p.alive)).toBe(true);
        for (const p of s.players) {
          expect(pointInPolygon(map.outline, p.x, p.y)).toBe(true);
          expect(isFree(map, p.x, p.y)).toBe(true);
        }
        expect(minGap(s)).toBeGreaterThanOrEqual(1);
        expect(s.lid.at).toBe(30 * 30);
      }
    }
    // The same seed gives the same spots.
    const a = setupWith({ dropIn: "ground" }, 6, 9);
    const b = setupWith({ dropIn: "ground" }, 6, 9);
    expect(a.players.map((p) => [p.x, p.y])).toEqual(b.players.map((p) => [p.x, p.y]));
    // And the round just runs: nobody is gliding, so there is no landing.
    const r = createRig(4, { map: "board", config: { dropIn: "ground" }, gliding: true });
    const events = r.run(60);
    expect(events.some((e) => e.t === "land")).toBe(false);
    expect(r.state.players.every((p) => !p.gliding)).toBe(true);
  });

  it("lid off: it never closes, no lid events and no lid damage over a long round", () => {
    const r = createRig(3, { config: { lid: "off" } });
    expect(r.state.lid.off).toBe(true);
    expect(r.state.lid.r).toEqual([]);
    const events = r.run(30 * 60 * 12);
    expect(events.some((e) => e.t === "lid")).toBe(false);
    expect(r.state.lid.n).toBe(0);
    expect(r.state.players.every((p) => p.hp === 100 && p.alive)).toBe(true);
    expect(game.result(r.state)).toBeNull();
  });

  it("radar and vision: the round carries them for the client", () => {
    const s = setupWith({ radar: "all", vision: "full" });
    expect(gameRules(asGame(s)).radar).toBe("all");
    expect(gameRules(asGame(s)).vision).toBe("full");
    const d = setupWith({});
    expect(gameRules(asGame(d))).toMatchObject({ radar: "off", vision: "cone" });
    // A save without the field reads as the defaults.
    const old = { ...d, rules: undefined } as State;
    expect(gameRules(asGame(old))).toEqual({
      maxHp: 100,
      dmg: 1,
      tutorial: false,
      vision: "cone",
      radar: "off",
    });
    // Full view sees everything on screen, walls or not; the cone does not.
    const wall = testMap.walls[0];
    expect(wall).toBeDefined();
    const pos = { x: 10, y: 10 };
    const cone = createViewer(testMap, pos, 0, -1);
    const full = createViewer(testMap, pos, 0, -1, true);
    expect(cone.canSeeXY(0, 10)).toBe(false); // behind the viewer
    expect(full.canSeeXY(0, 10)).toBe(true);
    expect(full.canSeeXY(10 + FOV.fullRange + 5, 10)).toBe(false);
    expect(full.polygon).toEqual([]);
    // A tall phone screen shows about 26 tiles above and below the viewer: the bound follows it.
    const tall = createViewer(testMap, pos, 0, -1, true, { hw: 8.5, hh: 28 });
    expect(tall.canSeeXY(10, 10 + 26)).toBe(true);
    expect(tall.canSeeXY(10, 10 + 29)).toBe(false);
    // Off the side of the screen is not seen, so the map shows no dot for it.
    expect(tall.canSeeXY(10 + 8, 10)).toBe(true);
    expect(tall.canSeeXY(10 + 20, 10)).toBe(false);
  });
});

describe("the box lid (S6)", () => {
  it("fits in seven and a half minutes at normal speed", () => {
    expect(LID_CLOSED_TICK).toBeLessThanOrEqual(7.5 * 60 * 30);
    expect(LID_PHASES.map((p) => p.kind).slice(0, 2)).toEqual(["warn", "shrink"]);
  });

  it("validates the lid setting, defaulting to normal", () => {
    const validate = game.validateConfig as (raw: unknown) => { map: string; lid?: string };
    expect(validate({ map: "test" }).lid).toBe("normal");
    expect(validate({ lid: "slow" }).lid).toBe("slow");
    expect(validate({ lid: "fast" }).lid).toBe("fast");
    expect(validate({ lid: "normal" }).lid).toBe("normal");
    expect(validate({ lid: "instant" }).lid).toBe("normal");
    expect(validate({ lid: 3 }).lid).toBe("normal");
    expect(validate(null).lid).toBe("normal");
  });

  it("writes the time factor and start tick into the state, grace not scaled", () => {
    for (const [lid, k, graceS] of [
      ["slow", 1.4, 45],
      ["normal", 1, 30],
      ["fast", 0.65, 15],
    ] as const) {
      const s = game.setup({
        players: [
          { id: "p0", name: "a" },
          { id: "p1", name: "b" },
        ],
        config: { map: "test", lid },
        random: createRandom(5),
        round: 1,
      });
      expect(s.lid.k).toBe(k);
      expect(s.lid.at).toBe(s.glideTicks + graceS * 30);
    }
  });

  it("is phase 0 with no damage before it starts, and moves after", () => {
    const rects = [
      [0, 0, 100, 100],
      [10, 10, 60, 60],
    ];
    const at = 1000;
    for (const k of [0.65, 1, 1.4]) {
      for (const tick of [0, 500, at - 1, at]) {
        const now = lidAt(rects, tick, 1, k, at);
        expect(now.phase).toBe(0);
        expect(now.dps).toBe(0);
        expect(now.rect).toEqual([0, 0, 100, 100]);
      }
      const warnEnd = at + (LID_PHASES[0] as { end: number }).end * k;
      expect(lidAt(rects, warnEnd + 1, 1, k, at).phase).toBe(1);
    }
  });

  it("emits no lid event and deals no damage before the schedule starts", () => {
    const r = createRig(2);
    const at = r.state.lid.at;
    r.place(0, 1, 1);
    r.place(1, 59, 1);
    for (let i = 0; i < at; i++) {
      for (const e of r.step()) expect(e.t).not.toBe("lid");
    }
    expect(player(r, 0).hp).toBe(100);
    expect(player(r, 1).hp).toBe(100);
  });

  it("never closes faster than 0.6 of walking speed, and damage does not depend on the setting", () => {
    const walkSpeed = 4;
    const factors = { slow: 1.4, normal: 1 };
    for (let seed = 1; seed <= 20; seed++) {
      const rects = buildLid({ map: "board" }, createRandom(seed));
      for (const k of Object.values(factors)) {
        LID_STAGES.forEach((s, i) => {
          const a = must(rects[i]);
          const b = must(rects[i + 1]);
          const secs = s.shrink * k;
          const fastest = Math.max(...a.map((v, j) => Math.abs(must(b[j]) - v))) / secs;
          expect(fastest).toBeLessThanOrEqual(0.6 * walkSpeed);
        });
      }
    }
    const rects = buildLid({ map: "board" }, createRandom(3));
    for (const k of [0.65, 1, 1.4]) {
      LID_PHASES.forEach((ph, i) => {
        if (ph.kind === "closed") return;
        const mid = (ph.start + ph.end) / 2;
        expect(lidAt(rects, 100 + mid * k, 1, k, 100).phase).toBe(i);
        expect(lidAt(rects, 100 + mid * k, 1, k, 100).dps).toBe(ph.dps);
      });
    }
  });

  it("always opens the lid over the playable board (3000 seeds)", () => {
    // One expect at the end: 30,000 of them took a third of the test's time.
    const wrong: string[] = [];
    for (const id of ["board", "test"] as const) {
      const map = id === "board" ? board : testMap;
      for (let seed = 1; seed <= 3000; seed++) {
        const rects = buildLid({ map: id }, createRandom(seed));
        for (const rect of rects.slice(1)) {
          const cx = (must(rect[0]) + must(rect[2])) / 2;
          const cy = (must(rect[1]) + must(rect[3])) / 2;
          if (!isFree(map, cx, cy)) wrong.push(`${id} map, seed ${seed}: ${cx}, ${cy}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 30_000);

  it("test map, seed 2312: the last opening is not on a wall", () => {
    const rects = buildLid({ map: "test" }, createRandom(2312));
    for (const rect of rects.slice(1)) {
      const cx = (must(rect[0]) + must(rect[2])) / 2;
      const cy = (must(rect[1]) + must(rect[3])) / 2;
      expect(isFree(testMap, cx, cy)).toBe(true);
    }
  });

  it("runs the whole schedule: a token in the centre and one at the edge both take lethal damage", () => {
    const r = createRig(2);
    // Seat 0 sits exactly where the lid ends; seat 1 in the middle of the board, which the lid
    // leaves earlier. Both stand still. The lid closes completely, so both die.
    r.place(0, ...finalPoint(r));
    r.place(1, 30, 30);
    const lidEvents: number[] = [];
    for (let i = 0; i < 16_000 && (player(r, 0).hp > 0 || player(r, 1).hp > 0); i++) {
      for (const e of r.step()) if (e.t === "lid") lidEvents.push(e.stage);
    }
    expect(player(r, 0).hp).toBeLessThanOrEqual(0);
    expect(player(r, 1).hp).toBeLessThanOrEqual(0);
    expect(lidEvents).toEqual(LID_PHASES.slice(1).map((_, i) => i + 1));
    // 100 health at 25 a second is 120 ticks of closed lid.
    expect(r.tick).toBeLessThanOrEqual(r.state.lid.at + LID_CLOSED_TICK + 125);
    expect(game.result(r.state)).not.toBeNull();
  });

  it("two motionless players at the same spot: exactly one wins, by the tie-break", () => {
    const r = createRig(2);
    r.place(0, ...finalPoint(r));
    r.place(1, ...finalPoint(r));
    for (let i = 0; i < 16_000 && !game.result(r.state); i++) r.step();
    // They fall in the same tick with equal damage dealt: seat order decides.
    expect(game.result(r.state)).toMatchObject({ winner: "p0", placements: ["p0", "p1"] });
    expect(r.events.filter((e) => e.t === "ko")).toHaveLength(2);
  });
});

describe("drop-in (S7)", () => {
  it("lands everyone on the board, outside walls, with no input at all", () => {
    for (const [map, n, data] of [
      ["test", 8, testMap],
      ["board", 20, board],
    ] as const) {
      const r = createRig(n, { map, gliding: true });
      const landed: Event[] = [];
      for (let i = 0; i < r.state.glideTicks + 3; i++) landed.push(...r.step());
      expect(landed.filter((e) => e.t === "land")).toHaveLength(n);
      for (const p of r.state.players) {
        expect(p.gliding).toBe(false);
        expect(isFree(data, p.x, p.y)).toBe(true);
      }
      const spots = r.state.players.map((p) => `${p.x},${p.y}`);
      expect(new Set(spots).size).toBe(n); // no stacking
      expect(minGap(r.state)).toBeGreaterThanOrEqual(1.25); // no two tokens overlap
    }
  });

  it("tokens that hop off at the same spot, or land together at the end, stay apart and outside walls", () => {
    for (const [map, n, data] of [
      ["test", 8, testMap],
      ["board", 20, board],
    ] as const) {
      const r = createRig(n, { map, gliding: true });
      // Everyone hops off in the same tick, from card positions that are already spread.
      for (let seat = 0; seat < n; seat++) r.act(seat, { type: "hopOff" });
      expect(minGap(r.state)).toBeGreaterThanOrEqual(1.25);
      for (const p of r.state.players) expect(isFree(data, p.x, p.y)).toBe(true);
      // Same again with every card forced onto one point: the search spreads them out.
      const s = createRig(n, { map, gliding: true });
      for (const p of s.state.players) {
        p.x = 30;
        p.y = 30;
      }
      for (let seat = 0; seat < n; seat++) s.act(seat, { type: "hopOff" });
      expect(minGap(s.state)).toBeGreaterThanOrEqual(1.25);
      for (const p of s.state.players) expect(isFree(data, p.x, p.y)).toBe(true);
      // Deterministic: the same start lands the same way.
      const t = createRig(n, { map, gliding: true });
      for (const p of t.state.players) {
        p.x = 30;
        p.y = 30;
      }
      for (let seat = 0; seat < n; seat++) t.act(seat, { type: "hopOff" });
      expect(t.state.players.map((p) => [p.x, p.y])).toEqual(
        s.state.players.map((p) => [p.x, p.y]),
      );
    }
  });

  it("hop off lands you where you are; no shooting while gliding", () => {
    const r = createRig(3, { gliding: true });
    player(r, 0).guns[0] = [0, 12];
    r.run(20, [fire()]);
    expect(r.state.bullets).toHaveLength(0);
    expect(player(r, 0).guns[0]?.[1]).toBe(12);
    const where = { x: player(r, 1).x, y: player(r, 1).y };
    const events = r.act(1, { type: "hopOff" });
    expect(events).toMatchObject([{ t: "land", seat: 1 }]);
    expect(player(r, 1).gliding).toBe(false);
    expect(Math.hypot(player(r, 1).x - where.x, player(r, 1).y - where.y)).toBeLessThan(3);
    expect(player(r, 0).gliding).toBe(true);
    expect(() => r.act(1, { type: "hopOff" })).toThrow(GameError);
  });
});

describe("round flow (S8)", () => {
  it("a scripted round ends with one winner, placements and dropped loot", () => {
    const r = createRig(3, { zeroSpread: true });
    r.place(0, 30, 50, 0);
    r.place(1, 35, 50);
    r.place(2, 30, 55);
    player(r, 0).guns[0] = [4, 4];
    player(r, 1).guns[0] = [0, 12];
    for (let i = 0; i < 400 && !game.result(r.state); i++) {
      r.step([fire(player(r, 1).alive ? 0 : Math.PI / 2)]);
    }
    expect(game.result(r.state)).toMatchObject({ winner: "p0", placements: ["p0", "p2", "p1"] });
    expect(r.state.loot.some((l) => l[1] === 0)).toBe(true); // the Pea Pistol of the first KO
    expect(player(r, 1).guns).toEqual([null, null]);
    expect(game.spectate?.(r.state, "p1")).toEqual(["p0"]);
    expect(game.spectate?.(r.state, "p0")).toBeNull();
  });

  it("the last two falling in one tick: more damage dealt wins, then seat order", () => {
    const a = createRig(2);
    for (const p of a.state.players) p.hp = 0;
    player(a, 1).dealt = 30;
    a.step();
    expect(game.result(a.state)).toMatchObject({ winner: "p1", placements: ["p1", "p0"] });

    const b = createRig(2);
    for (const p of b.state.players) p.hp = 0;
    b.step();
    expect(game.result(b.state)).toMatchObject({ winner: "p0", placements: ["p0", "p1"] });
  });

  it("two finalists who both swing in one tick: both swings count, more damage dealt wins", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 30.6, 50, Math.PI); // close enough to stay in reach after the knock-back
    player(r, 0).hp = 15;
    player(r, 1).hp = 10;
    r.act(0, { type: "melee" }); // takes seat 1 to 0 health (10 dealt)
    r.act(1, { type: "melee" }); // still counts: takes seat 0 to below 0 (15 dealt)
    expect(r.state.over).toBe(false); // nothing is settled between ticks
    r.step();
    expect(r.state.over).toBe(true);
    expect(player(r, 1).place).toBe(1);
    expect(player(r, 0).place).toBe(2);
  });

  it("a stationary aim of exactly 0 (due east) turns the token", () => {
    const r = createRig(2);
    r.place(0, 30, 50, Math.PI / 2);
    r.place(1, 50, 50);
    r.step([walk(0, 0, 0)]);
    expect(player(r, 0).aim).toBe(0);
    r.place(0, 30, 50, Math.PI / 2);
    r.step(); // no sample at all: the old aim stays
    expect(player(r, 0).aim).toBeCloseTo(Math.PI / 2, 3);
  });

  it("playerGone knocks out once and keeps the earlier placement", () => {
    const r = createRig(3);
    // A live leave is queued and settled at the end of the next tick, like every knock-out.
    expect(r.gone(1)).toEqual([]);
    expect(r.gone(1)).toEqual([]);
    expect(r.step().filter((e) => e.t === "ko")).toEqual([{ t: "ko", seat: 1, place: 3 }]);
    expect(game.result(r.state)).toBeNull();
    expect(game.spectate?.(r.state, "p1")).toEqual(["p0", "p2"]);
    r.gone(2);
    r.step();
    expect(player(r, 1).place).toBe(3);
    expect(game.result(r.state)).toMatchObject({ winner: "p0", placements: ["p0", "p2", "p1"] });
    r.gone(0);
    expect(r.step()).toEqual([]); // the round is decided
  });

  it("a third player leaving between two same-tick swings does not decide which swing counts", () => {
    const outcome = (leaveFirst: boolean) => {
      const r = createRig(3);
      r.place(0, 30, 50, 0);
      r.place(1, 30.6, 50, Math.PI);
      r.place(2, 80, 80);
      player(r, 0).hp = 15;
      player(r, 1).hp = 10;
      if (leaveFirst) r.gone(2);
      r.act(0, { type: "melee" }); // takes seat 1 to 0 health (10 dealt)
      if (!leaveFirst) r.gone(2);
      r.act(1, { type: "melee" }); // still counts: takes seat 0 below 0 (15 dealt)
      expect(r.state.over).toBe(false);
      r.step();
      return game.result(r.state);
    };
    expect(outcome(true)).toMatchObject({ winner: "p1", placements: ["p1", "p0", "p2"] });
    expect(outcome(false)).toEqual(outcome(true));
  });

  it("two seats claiming one card: both are answered, the lower seat gets it, the other is told", () => {
    const r = createRig(2);
    r.place(0, 30, 50, 0);
    r.place(1, 30.2, 50, 0);
    const card = r.putLoot(KIND.rulebook, 30.1, 50);
    r.act(1, { type: "pickUp", loot: card, slot: 2 }); // registered ("accepted")
    r.act(0, { type: "pickUp", loot: card, slot: 2 });
    const events = r.step();
    expect(player(r, 0).melee).toBe(KIND.rulebook);
    expect(player(r, 1).melee).not.toBe(KIND.rulebook);
    expect(events).toContainEqual({ t: "claimLost", seat: 1, loot: card });
    expect(events.filter((e) => e.t === "claimLost")).toHaveLength(1);
  });

  it("a tapped trigger (a shot with fire released) fires once and still obeys cooldown and magazine", () => {
    const r = createRig(2, { zeroSpread: true });
    r.place(0, 30, 50, 0);
    r.place(1, 60, 80);
    player(r, 0).guns[0] = [1, 30];
    const shot = { x: 30, y: 50, aim: 0, from: 0, to: 0, frac: 0 };
    const tap = (): void => {
      r.step([{ x: 0, y: 0, aim: 0, fire: false }], [[shot]]);
    };
    tap();
    expect(player(r, 0).guns[0]?.[1]).toBe(29);
    tap(); // inside the cooldown: nothing
    expect(player(r, 0).guns[0]?.[1]).toBe(29);
    r.step();
    r.step();
    expect(player(r, 0).guns[0]?.[1]).toBe(29);
  });

  it("playersGone: the last two alive both missing, the list order decides nothing", () => {
    for (const order of [
      [0, 1],
      [1, 0],
    ] as const) {
      const r = createRig(2);
      player(r, 1).dealt = 30;
      const ids = order.map((seat) => `p${seat}`.padEnd(2, "x"));
      game.playersGone?.(r.state, r.scratch, ids, {
        tick: 0,
        random: createRandom(1),
        seats: ids,
        emit: (e) => r.events.push(e),
        owner: null,
        keep: () => {},
      });
      expect(game.result(r.state)).toMatchObject({ winner: "p1", placements: ["p1", "p0"] });
      expect(r.events.filter((e) => e.t === "ko")).toHaveLength(2);
    }
  });

  it("a dropped seat stands still and can be hit", () => {
    const r = createRig(2, { zeroSpread: true });
    r.place(0, 30, 50, 0);
    r.place(1, 35, 50);
    player(r, 0).guns[0] = [4, 4];
    r.disconnected.add(1);
    r.run(10, [fire(), walk(1, 0, 3)]);
    expect(player(r, 1).x).toBe(35);
    expect(player(r, 1).hp).toBe(30);
  });

  it("applying a round's events to a copy of the Start state gives the host's loot and inventories", () => {
    const r = createRig(3, { zeroSpread: true });
    r.place(0, 30, 50, 0);
    r.place(1, 35, 50);
    r.place(2, 55, 5);
    player(r, 1).bag = true;
    player(r, 1).heals = 1;
    player(r, 1).guns[0] = [1, 30];
    player(r, 0).guns[0] = [4, 4];
    r.putLoot(KIND.ammo, 30.3, 50);
    r.putLoot(KIND.armour3, 29.8, 50);
    const gun = r.putLoot(4, 31, 50, 4);
    r.putLoot(KIND.bandage, 55, 6);
    const start = structuredClone(r.state);
    const guest = structuredClone(start);
    // Host play: walk over cards, pick up, drop, use, shoot to a KO, then let the lid move.
    r.step();
    r.act(0, { type: "pickUp", loot: gun, slot: 1 });
    r.step(); // the claim is taken at the start of this tick
    r.act(0, { type: "drop", slot: 1 });
    player(r, 1).hp = 50;
    r.act(1, { type: "use" });
    for (let i = 0; i < 200 && player(r, 1).alive; i++) r.step([fire(), undefined, walk(0, 0)]);
    r.run(4500); // past the grace period and the first warning
    expect(r.events.some((e) => e.t === "lid")).toBe(true);
    for (const e of r.events) applyEventTo(guest, e);
    expect(guest.loot).toEqual(r.state.loot);
    expect(guest.nextLoot).toBe(r.state.nextLoot);
    expect(kinds(guest)).toEqual(kinds(r.state));
    const pick = (s: State) =>
      s.players.map((p) => [p.alive, p.place, p.armour, p.melee, p.bag, p.heals, p.healAt, p.slot]);
    expect(pick(guest)).toEqual(pick(r.state));
    expect([guest.lid.n, guest.over]).toEqual([r.state.lid.n, r.state.over]);
    expect(start.loot).not.toEqual(r.state.loot); // the copy really was the Start state
  });

  /** The largest allowed round: 20 seats, 200 bullets in flight, 400 cards, everything at its widest. */
  function biggestRound(idLength: number) {
    const r = createRig(20, { map: "board", idLength, keepLoot: false });
    const rnd = createRandom(99);
    const s = r.state;
    const rp = (max: number) => Math.round(rnd.next() * max * 1000) / 1000;
    for (const p of s.players) {
      Object.assign(p, {
        x: rp(240),
        y: rp(240),
        aim: -2.512,
        hp: 99.9667,
        armour: 3,
        guns: [
          [4, 4],
          [3, 24],
        ],
        slot: 1,
        melee: KIND.rulebook,
        bag: true,
        heals: 6,
        ammo: 150,
        reloadAt: 10_799,
        healAt: 10_799,
        nextFire: 10_799,
        nextMelee: 10_799,
        dealt: 1234.5678,
        place: 0,
        gliding: false,
      });
    }
    for (let i = 0; i < 200; i++) {
      s.bullets.push([rp(240), rp(240), -2.5123, 10_000 + i, 4, i % 20]);
    }
    for (let i = 0; i < 400; i++) {
      s.nextLoot++;
      s.loot.push([10_000 + i, i % 5, rp(240), rp(240), 24]);
    }
    const save = {
      f: 1,
      round: 123_456,
      tick: 10_799,
      rng: 4_294_967_295,
      seats: s.ids,
      game: s,
      batch: 99_999,
      acts: Object.fromEntries(
        s.ids.map((id) => [id, { n: 99_999, ok: false, error: "Too far away" }]),
      ),
    };
    return { save, state: s };
  }

  const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

  it("the biggest game (20 players, 200 bullets, 400 cards) saves under 32,000 bytes", () => {
    // 32-character ids: wider than the relay's (`p` + 10 symbols), so the round alone has room.
    const { save, state } = biggestRound(32);
    const snapBytes = size(
      game.snapshot(state, game.createScratch(state, { tick: 0, seats: state.ids })),
    );
    console.log(`biggest game: save ${size(save)} bytes, snapshot ${snapBytes} bytes`);
    expect(size(save)).toBeLessThan(32_000);
    expect(snapBytes).toBeLessThan(1_500);
  });

  it("the whole commit of the biggest game, session envelope included, fits the wire limit packed", async () => {
    // The relay's own id length; names at the 32-character limit; acks for every seat. A driver
    // commit carries no view entries: a changed roster is sent apart.
    const { save, state } = biggestRound(11);
    const players = state.ids.map((id, i) => ({
      id,
      name: `${"Player".padEnd(30, "x")}${String(i).padStart(2, "0")}`,
    }));
    const options = {
      players,
      config: { map: "board" },
      epoch: 99_999,
      seq: 9_999_999,
    };
    const message = realtimeCommitMessage(game, save as never, options) as { out: unknown[] };
    const raw = size(message);
    // The limit is on the frame as it goes on the wire: packed (deflate, base64).
    const wire = await realtimeWireBytes(game, save as never, options);
    console.log(
      `biggest game: commit ${raw} bytes raw, ${wire} on the wire (out ${size(message.out)})`,
    );
    expect(raw).toBeGreaterThan(size(save));
    expect(wire).toBeLessThan(raw);
    expect(wire).toBeLessThan(MAX_SAVE_BYTES);
  });

  it("the worst legal commit (20 names of 32 three-byte characters, MAX_REJECTS refusals per seat) fits the wire limit with margin", async () => {
    const { save, state } = biggestRound(11);
    const players = state.ids.map((id, i) => ({
      id,
      // 32 CJK characters: 96 bytes in UTF-8, so a name's string length understates its size.
      name: `${"漢".repeat(31)}${i % 2 === 0 ? "字" : "語"}`,
    }));
    expect(new TextEncoder().encode(players[0]?.name ?? "").length).toBe(96);
    const options = {
      players,
      config: { map: "board" },
      epoch: 99_999,
      seq: 9_999_999,
      rejects: MAX_REJECTS,
      // The longest refusal text any rule can give.
      rejectText: "Not possible right now",
    };
    const message = realtimeCommitMessage(game, save as never, options) as { out: unknown[] };
    const raw = size(message);
    const wire = await realtimeWireBytes(game, save as never, options);
    console.log(
      `worst legal commit: ${raw} bytes raw, ${wire} on the wire (out ${size(message.out)})`,
    );
    expect(message.out).toEqual([]);
    expect(wire).toBeLessThan(raw);
    expect(wire).toBeLessThan(MAX_SAVE_BYTES - 1_000);
  });

  it("packing the biggest save and a snapshot makes them smaller and loses nothing", async () => {
    const { save, state } = biggestRound(11);
    const snapshot = game.snapshot(state, game.createScratch(state, { tick: 0, seats: state.ids }));
    const runs = 20;
    const measure = async (name: string, value: unknown) => {
      const raw = size(value);
      const deflated = (
        await new Response(
          new Blob([JSON.stringify(value)])
            .stream()
            .pipeThrough(new CompressionStream("deflate-raw")),
        ).arrayBuffer()
      ).byteLength;
      const packed = await pack(value as never);
      const wire = size(packed);
      let t = performance.now();
      for (let i = 0; i < runs; i++) await pack(value as never);
      const packMs = (performance.now() - t) / runs;
      t = performance.now();
      for (let i = 0; i < runs; i++) await unpack(packed);
      const unpackMs = (performance.now() - t) / runs;
      // `PACK_MEASURE=1 npm test -w @games/boxed-in` prints the numbers.
      if (
        (globalThis as { process?: { env?: Record<string, string> } }).process?.env?.PACK_MEASURE
      ) {
        console.log(
          `${name}: raw ${raw} B, deflate ${deflated} B, packed ${wire} B, pack ${packMs.toFixed(2)} ms, unpack ${unpackMs.toFixed(2)} ms`,
        );
      }
      return { raw, wire, packed };
    };
    const big = await measure("Boxed In save, 20 seats", save);
    expect(big.wire).toBeLessThan(big.raw);
    expect(await unpack(big.packed)).toEqual(JSON.parse(JSON.stringify(save)));
    // A real snapshot is under the 1,024-character threshold and goes raw. A pair of them (the
    // second with every number moved) stands in for the 1,500-byte budget the codec would face.
    const real = await measure("Boxed In snapshot, 20 seats (real)", snapshot);
    expect(real.wire).toBe(real.raw);
    const moved = JSON.parse(JSON.stringify(snapshot), (_key, v) =>
      typeof v === "number" ? Math.round(v * 1.0137 * 1000) / 1000 : v,
    );
    const pair = await measure("Boxed In snapshot, pair (about 1,350 B)", [snapshot, moved]);
    expect(pair.wire).toBeLessThan(pair.raw);
  });

  it("is deterministic: the same seed and inputs give the same state", () => {
    const run = () => {
      const r = createRig(4, { keepLoot: true, gliding: true });
      for (let i = 0; i < 300; i++) r.step([walk(1, 0, 0.3), fire(1), walk(0, 1, 2)]);
      return JSON.stringify([r.state, r.events]);
    };
    expect(run()).toBe(run());
  });
});

describe("result stats: knock-outs, assists, survival time", () => {
  const stats = (r: ReturnType<typeof createRig>) => {
    return must(game.result(r.state)?.stats);
  };

  it("counts a knock-out for a lethal melee hit and for a lethal gun hit", () => {
    const m = createRig(3, { zeroSpread: true });
    m.step();
    m.place(0, 30, 50, 0);
    m.place(1, 30.6, 50, Math.PI);
    m.place(2, 80, 80);
    player(m, 1).hp = 15; // a flick does 20
    m.act(0, { type: "melee" });
    expect(player(m, 0).kos).toBe(1);
    expect(player(m, 1).koAt).toBeGreaterThan(0);
    m.step();
    expect(player(m, 0).kos).toBe(1); // settling does not count it twice
    expect(player(m, 1).alive).toBe(false);

    const g = createRig(3, { zeroSpread: true });
    g.place(0, 30, 50, 0);
    g.place(1, 35, 50);
    g.place(2, 80, 80);
    player(g, 0).guns[0] = [4, 4];
    player(g, 1).hp = 40; // gun 4 does 70
    for (let i = 0; i < 5 && player(g, 1).alive; i++) g.step([fire(0)]);
    expect(player(g, 0).kos).toBe(1);
    expect(player(g, 1).alive).toBe(false);
  });

  it("a hit that is not lethal is no knock-out, and a second hit on a dying seat is not either", () => {
    const r = createRig(3);
    r.step();
    player(r, 2).hp = 5;
    dealDamage(r.state, 1, 10, 0, r.tick);
    expect(player(r, 0).kos).toBe(0);
    dealDamage(r.state, 2, 100, 0, r.tick);
    dealDamage(r.state, 2, 100, 1, r.tick); // already at or below 0, not settled yet
    expect(player(r, 0).kos).toBe(1);
    expect(player(r, 1).kos).toBe(0);
    dealDamage(r.state, 0, 10, 0, r.tick); // self-damage records nothing
    expect(player(r, 0).hitBy).toEqual([]);
  });

  it("credits an assist inside the window, not after it, and never to the killer", () => {
    const r = createRig(4);
    r.step();
    const t = 1000;
    // Seat 2 hit seat 1 just inside the window, seat 3 just outside it, seat 0 hit and then killed.
    dealDamage(r.state, 1, 5, 2, t - ASSIST_TICKS);
    dealDamage(r.state, 1, 5, 3, t - ASSIST_TICKS - 1);
    dealDamage(r.state, 1, 5, 0, t - 10);
    dealDamage(r.state, 1, 500, 0, t);
    expect(player(r, 0).kos).toBe(1);
    expect(player(r, 0).assists).toBe(0);
    expect(player(r, 2).assists).toBe(1);
    expect(player(r, 3).assists).toBe(0);
    expect(player(r, 1).hitBy.length).toBeLessThanOrEqual(3); // pruned, one entry per attacker
  });

  it("a lid knock-out goes to the last damager in the window, others get assists", () => {
    const r = createRig(4);
    r.step();
    dealDamage(r.state, 1, 5, 3, r.tick);
    r.step();
    dealDamage(r.state, 1, 5, 2, r.tick); // the last hit
    player(r, 1).hp = 0; // the lid took the rest
    r.step();
    expect(player(r, 1).alive).toBe(false);
    expect(player(r, 1).koAt).toBe(r.tick);
    expect(player(r, 2).kos).toBe(1);
    expect(player(r, 2).assists).toBe(0);
    expect(player(r, 3).kos).toBe(0);
    expect(player(r, 3).assists).toBe(1);
    expect(player(r, 0).kos + player(r, 0).assists).toBe(0);

    // The same hit long ago: nobody gets the knock-out or an assist.
    const late = createRig(3);
    late.step();
    dealDamage(late.state, 1, 5, 2, late.tick);
    late.run(ASSIST_TICKS + 5);
    player(late, 1).hp = 0;
    late.step();
    expect(player(late, 2).assists).toBe(0);
    expect(late.state.players.reduce((s, p) => s + p.kos, 0)).toBe(0);
  });

  describe("a knock-out by the real lid step", () => {
    /** Seat 1 stands outside a closed lid with 1 health left; the others stay inside it. */
    function lidRig(seats = 4) {
      const r = createRig(seats, { map: "test" });
      r.step();
      for (let s = 0; s < seats; s++) r.place(s, s === 1 ? 20 : 1 + s, s === 1 ? 20 : 1 + s);
      r.state.lid.r = [[0, 0, 8, 8]];
      r.state.lid.at = 0;
      r.state.lid.pace = 20;
      return r;
    }
    /** Runs until the lid has taken seat 1 (`hp` was set so that it is a few ticks away). */
    function lidTakes(r: ReturnType<typeof lidRig>): void {
      player(r, 1).hp = 1;
      for (let i = 0; i < 300 && player(r, 1).alive; i++) r.step();
      expect(player(r, 1).alive).toBe(false);
      expect(player(r, 1).koAt).toBeGreaterThan(0);
    }
    const credits = (r: ReturnType<typeof lidRig>) =>
      r.state.players.map((p) => [p.kos, p.assists]);

    it("with one damager in the window: that seat gets the kill and nobody an assist", () => {
      const r = lidRig();
      dealDamage(r.state, 1, 5, 2, r.tick);
      lidTakes(r);
      expect(credits(r)).toEqual([
        [0, 0],
        [0, 0],
        [1, 0],
        [0, 0],
      ]);
    });

    it("with two damagers: the last hit gets the kill, the other an assist", () => {
      const r = lidRig();
      dealDamage(r.state, 1, 5, 3, r.tick);
      r.run(5);
      dealDamage(r.state, 1, 5, 2, r.tick);
      lidTakes(r);
      expect(credits(r)).toEqual([
        [0, 0],
        [0, 0],
        [1, 0],
        [0, 1],
      ]);
    });

    it("a seat that was never hit: no kill and no assists", () => {
      const r = lidRig();
      lidTakes(r);
      expect(credits(r)).toEqual([
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ]);
    });

    it("a damager outside the window gets nothing", () => {
      const r = lidRig();
      r.place(1, 4, 4); // safe inside the lid while the window runs out
      dealDamage(r.state, 1, 5, 2, r.tick);
      r.run(ASSIST_TICKS + 5);
      r.place(1, 20, 20);
      lidTakes(r);
      expect(credits(r)).toEqual([
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ]);
    });

    it("two hits on the same tick: the one recorded later wins (stable, from hit order)", () => {
      // `at >= newest` keeps the later entry of `hitBy`. Entries are in the order the hits were
      // dealt (a re-hit moves a seat to the end), and the rules deal hits in a fixed order each
      // tick, so the result is deterministic, but it favours whoever is processed last.
      const a = lidRig();
      dealDamage(a.state, 1, 5, 2, a.tick);
      dealDamage(a.state, 1, 5, 3, a.tick);
      lidTakes(a);
      expect(credits(a)).toEqual([
        [0, 0],
        [0, 0],
        [0, 1],
        [1, 0],
      ]);
      const b = lidRig();
      dealDamage(b.state, 1, 5, 3, b.tick);
      dealDamage(b.state, 1, 5, 2, b.tick);
      lidTakes(b);
      expect(credits(b)).toEqual([
        [0, 0],
        [0, 0],
        [1, 0],
        [0, 1],
      ]);
    });
  });

  it("a seat that leaves gets no assists paid for it", () => {
    const r = createRig(3);
    r.step();
    dealDamage(r.state, 1, 5, 2, r.tick);
    r.gone(1);
    r.step();
    expect(player(r, 1).alive).toBe(false);
    expect(player(r, 2).assists).toBe(0);
  });

  it("the result carries kos, assists, damage and survival ticks for every seat", () => {
    const r = createRig(3);
    for (const p of r.state.players) p.landedAt = 5; // survival counts from each seat's landing
    r.run(10);
    dealDamage(r.state, 2, 500, 0, r.tick + 1); // seat 0 knocks out seat 2 at tick 11
    r.step();
    expect(player(r, 2).koAt).toBe(11);
    r.run(9);
    player(r, 1).hp = 0; // the lid takes seat 1 at tick 21
    r.step();
    expect(r.state.over).toBe(true);
    const s = stats(r);
    expect(Object.keys(s).sort()).toEqual(["p0", "p1", "p2"]);
    expect(s.p0).toEqual({ kos: 1, assists: 0, dealt: 100, alive: 21 - 5 });
    expect(s.p1).toMatchObject({ kos: 0, alive: 21 - 5 });
    expect(s.p2).toMatchObject({ kos: 0, alive: 11 - 5 });
    expect(game.result(r.state)?.placements).toEqual(["p0", "p1", "p2"]);
  });

  it("survival counts from each seat's own landing: an early hop-off lives longer", () => {
    const r = createRig(3, { gliding: true });
    r.run(10);
    r.act(1, { type: "hopOff" });
    expect(player(r, 1).landedAt).toBe(r.tick);
    const hopped = player(r, 1).landedAt;
    expect(hopped).toBeGreaterThan(0);
    expect(hopped).toBeLessThan(r.state.glideTicks);
    r.state.over = true;
    r.state.endTick = 100;
    player(r, 0).landedAt = r.state.glideTicks;
    const s = stats(r);
    expect(s.p1?.alive).toBe(100 - hopped);
    expect(s.p0?.alive).toBe(Math.max(0, 100 - r.state.glideTicks));
    expect(s.p1?.alive).toBeGreaterThan(s.p0?.alive ?? 0);
  });

  it("a seat knocked out before it lands shows no survival time", () => {
    const r = createRig(3, { gliding: true });
    r.run(3);
    player(r, 2).hp = 0;
    r.step();
    expect(player(r, 2).alive).toBe(false);
    expect(player(r, 2).landedAt).toBeGreaterThan(0);
    r.state.over = true;
    r.state.endTick = 50;
    expect(stats(r).p2?.alive).toBe(player(r, 2).koAt - player(r, 2).landedAt);
    expect(stats(r).p2?.alive).toBe(0);
  });

  it("a ground start counts survival from tick 1", () => {
    const r = createRig(3, { config: { dropIn: "ground" } });
    for (const p of r.state.players) expect(p.landedAt).toBe(1);
    r.state.over = true;
    r.state.endTick = 40;
    expect(stats(r).p0?.alive).toBe(39);
  });

  it("bots get stats and their knock-outs count", () => {
    const r = createRig(2, { config: { bots: true } });
    r.step();
    const botSeat = 5;
    expect(r.state.players.length).toBeGreaterThan(botSeat + 1);
    dealDamage(r.state, 0, 500, botSeat, r.tick + 1);
    r.state.players.forEach((p, seat) => {
      if (seat !== botSeat && seat !== 0) p.hp = 0;
    });
    r.step();
    expect(r.state.over).toBe(true);
    const s = stats(r);
    const botId = must(r.state.ids[botSeat]);
    expect(s[botId]?.kos).toBe(1);
    expect(Object.keys(s)).toHaveLength(r.state.ids.length);
  });
});
