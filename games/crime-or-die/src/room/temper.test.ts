/** What people do when you hurt them: run, stare, or fight back with what they have. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind, Look } from "../people/look";
import { BRAWLS, dares, type Temper, type Tool, temperOf, toolOf } from "../people/temper";
import { testSpot } from "../play/testspot";
import type { Walker } from "../traffic/walker";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Hardly anybody on the street. With nobody at all the people do not even move.
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
/** An explosion that pays, and that nobody is close to. */
const BANG = { wrecks: 1, pushes: 2, spreads: false, pays: 350 };
const kindOf = (name: string) => FOLK.find((k) => k.name === name) as Kind;
/** Somebody of this kind who has this temper, and fights with this. `fears`: but not against that. */
function sort(name: string, temper: Temper, tool: Tool | null = null, fears?: number): Look {
  for (let k = 0; k < 256; k++) {
    const look = { ...lookOf(kindOf(name), 7919), dice: k / 255 };
    if (fears !== undefined && dares(look, fears)) continue;
    if (temperOf(look) === temper && (tool === null || toolOf(look) === tool)) return look;
  }
  throw new Error(`Nobody like that: ${name}, ${temper}, ${tool}`);
}
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  put(0, 0);
  // The other one looks on from a bit further away.
  put(1, -8);
  room.run(0.5);
});
function put(n: number, x: number) {
  const still = { y: HERE.y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, ...still });
}
function bystander(look: Look, x = 1): Walker {
  const w = room.live.flow.people.join(HERE.x + x, HERE.y, look, 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y });
  room.run(0.4);
  return w;
}
/** One punch. */
function punch() {
  (pages[0] as Page).wish = { fire: true, aim: 0 };
  room.run(0.14);
  (pages[0] as Page).wish = {};
  room.run(0.1);
}
const far = (w: Walker) => Math.hypot(w.x - at(0).hero.x, w.y - at(0).hero.y);

describe("who does what", () => {
  const all = (name: string) =>
    Array.from({ length: 256 }, (_, k) => ({ kind: kindOf(name), dice: k / 255 }));
  const part = (list: ReturnType<typeof all>, temper: Temper) =>
    list.filter((l) => temperOf(l) === temper).length / list.length;

  test("most people run, some stare and some fight", () => {
    const walkers = all("walker");
    expect(part(walkers, "runs")).toBeGreaterThan(0.45);
    expect(part(walkers, "fights")).toBeGreaterThan(0.18);
    expect(part(walkers, "fights")).toBeLessThan(0.36);
    expect(part(walkers, "stares")).toBeGreaterThan(0.12);
    const fists = walkers.filter((l) => toolOf(l) === "fists").length / walkers.length;
    const guns = walkers.filter((l) => ["pistol", "shotgun"].includes(toolOf(l))).length;
    expect(fists).toBeGreaterThan(0.65);
    expect(guns / walkers.length).toBeLessThan(0.07);
    expect(guns).toBeGreaterThan(0);
  });

  test("somebody blind nearly always swings the cane, and nobody fights from a wheelchair", () => {
    const blind = all("cane");
    expect(part(blind, "fights")).toBeGreaterThan(0.75);
    expect(blind.every((l) => toolOf(l) === "cane")).toBe(true);
    expect(part(all("wheelchair"), "runs")).toBe(1);
    expect(BRAWLS.cane.hurts).toBeLessThan(BRAWLS.fists.hurts);
  });

  test("they weigh what you hold against what they have", () => {
    const fighters = [...all("walker"), ...all("office"), ...all("phone")].filter(
      (l) => temperOf(l) === "fights",
    );
    const brave = (tools: Tool[], threat: number) => {
      const own = fighters.filter((l) => tools.includes(toolOf(l)));
      return own.filter((l) => dares(l, threat)).length / own.length;
    };
    // As good as yours, or better: the odds stay as they were.
    expect(brave(["fists"], 0)).toBe(1);
    expect(brave(["bat", "knife"], 1)).toBe(1);
    expect(brave(["pistol", "shotgun"], 2)).toBe(1);
    // Fists against a bat, a bat against a gun, and fists against a gun.
    expect(brave(["fists"], 1)).toBeGreaterThan(0.1);
    expect(brave(["fists"], 1)).toBeLessThan(0.5);
    expect(brave(["bat", "knife"], 2)).toBeLessThan(0.6);
    expect(brave(["fists"], 2)).toBeLessThan(0.15);
    // Nobody blind sees what it is.
    expect(all("cane").every((l) => dares(l, 2))).toBe(true);
  });

  test("the throw survives the wire, so every page knows the same", () => {
    for (let k = 0; k < 400; k++) {
      const look = { kind: kindOf("walker"), dice: k / 400 };
      const heard = { ...look, dice: Math.round(look.dice * 255) / 255 };
      expect(temperOf(heard)).toBe(temperOf(look));
      expect(toolOf(heard)).toBe(toolOf(look));
    }
  });
});

describe("after a punch", () => {
  test("one runs away", () => {
    const w = bystander(sort("walker", "runs"));
    punch();
    room.run(1.5);
    expect(far(w)).toBeGreaterThan(3);
    expect(at(0).vitals.health).toBe(FULL);
  });

  test("one stands there and stares at you, and then goes on", () => {
    const w = bystander(sort("walker", "stares"));
    punch();
    room.run(1.6);
    expect(w.state).toBe("stand");
    expect(far(w)).toBeLessThan(2.2);
    // Also when you walk round them.
    Object.assign(at(0).hero, { x: w.x, y: w.y + 2 });
    room.run(0.5);
    expect(w.dy).toBeGreaterThan(0.8);
    room.run(6);
    expect(w.foe).toBeNull();
    expect(["walk", "back", "wait", "cross"]).toContain(w.state);
    expect(at(0).vitals.health).toBe(FULL);
  });

  test("one hits back, and everybody sees it", () => {
    const w = bystander(sort("walker", "fights", "fists"));
    punch();
    let blows = 0;
    const other = () => at(1).flow.people.walkers.find((o) => o.state === "fight");
    room.run(3, () => {
      blows = Math.max(blows, other()?.swings ?? 0);
    });
    expect(w.state).toBe("fight");
    expect(at(0).vitals.health).toBeLessThan(FULL - BRAWLS.fists.hurts);
    expect(at(1).vitals.health).toBe(FULL);
    const seen = other();
    expect(seen && toolOf(seen.look)).toBe("fists");
    expect(blows).toBeGreaterThan(1);
  });

  test("they come after you, and give up when you are gone", () => {
    const w = bystander(sort("walker", "fights", "fists"));
    punch();
    room.run(0.8);
    put(0, -7);
    room.run(1.5);
    expect(w.state).toBe("fight");
    expect(far(w)).toBeLessThan(5);
    put(0, -40);
    room.run(0.6);
    expect(w.state).not.toBe("fight");
    expect(w.foe).toBeNull();
  });

  test("you take out a gun: somebody with only their fists thinks again, and runs", () => {
    const w = bystander(sort("walker", "fights", "fists", 2));
    punch();
    room.run(0.8);
    expect(w.state).toBe("fight");
    at(0).fight.wear(ARMS.map((a) => (a.gun ? (a.id === "pistol" ? 48 : NONE) : 0)));
    at(0).fight.take(numberOfArm("pistol"));
    room.run(0.7);
    expect(w.state).not.toBe("fight");
    room.run(1);
    expect(far(w)).toBeGreaterThan(3);
  });

  test("nobody goes on hitting who lies there", () => {
    const w = bystander(sort("walker", "fights", "bat"));
    punch();
    room.run(0.8);
    expect(w.state).toBe("fight");
    const { money } = room.live.guests.get("p0") ?? {};
    at(0).hurt(300);
    room.run(0.8);
    expect(at(0).vitals.condition).toBe("down");
    expect(w.state).not.toBe("fight");
    // Somebody can still help them up, so the cash stays with them.
    expect(room.live.guests.get("p0")?.money).toBe(money);
    expect(room.live.town.systems.finds.all.some((d) => d.what === "cash")).toBe(false);
  });

  test("knocked out with fists they get up, and some come back at you", () => {
    const w = bystander(sort("walker", "fights", "fists"));
    (pages[0] as Page).wish = { fire: true, aim: 0 };
    room.run(1.1);
    (pages[0] as Page).wish = {};
    expect(["fly", "lie"]).toContain(w.state);
    put(0, 0);
    let fought = false;
    room.run(5.5, () => {
      fought ||= w.state === "fight";
    });
    expect(fought).toBe(true);
  });

  /** Hits them with bare fists until they go down. */
  const floors = (w: Walker) => {
    for (let k = 0; k < 8 && !["fly", "lie"].includes(w.state); k++) {
      const { x, y } = w;
      Object.assign(at(0).hero, { x: x - 1, y, dx: 1, dy: 0, v: 0, down: 0, z: 0, vz: 0 });
      punch();
      room.run(0.15);
    }
    expect(["fly", "lie"]).toContain(w.state);
  };
  test("the second time in a row they stay down until an ambulance comes", () => {
    const w = bystander(sort("walker", "stares"));
    floors(w);
    room.run(0.5);
    expect(w.hurt).toBe(false);
    room.run(5);
    expect(w.state).not.toBe("lie");
    floors(w);
    room.run(6);
    expect(w.hurt).toBe(true);
    expect(w.state).toBe("lie");
    // Everybody sees that they do not get up.
    const seen = at(1).flow.people.walkers.find((o) => Math.hypot(o.x - w.x, o.y - w.y) < 1);
    expect(seen?.hurt).toBe(true);
  });

  test("whoever was left alone for a while can take it again", () => {
    const w = bystander(sort("walker", "stares"));
    floors(w);
    room.run(6);
    w.floored -= 60;
    floors(w);
    room.run(0.5);
    expect(w.hurt).toBe(false);
  });

  for (const [name, many] of [
    ["dog", 1],
    ["dogs", 5],
  ] as const) {
    test(`the first blow, and ${many === 1 ? "the dog runs" : "all five dogs run"} away`, () => {
      const w = bystander(sort(name, "runs"));
      const watches = () => at(1).flow.people.walkers.find((o) => o.look.kind.name === name);
      expect(watches()?.look.item).toBe(name);
      const from = { x: w.x, y: w.y };
      punch();
      room.run(0.3);
      expect(w.look.item).toBe("none");
      for (const n of [0, 1]) {
        const { all } = at(n).town.strays;
        expect(all.length, `player ${n}`).toBe(many);
      }
      room.run(3);
      const runs = at(1).town.strays.all.map((d) => Math.hypot(d.x - from.x, d.y - from.y));
      expect(Math.max(...runs)).toBeGreaterThan(9);
      // Nobody sees them in the hands of their owner any more, and they are not let go a second time.
      expect(watches()?.look.item).toBe("none");
      Object.assign(at(0).hero, { x: w.x - 1, y: w.y, dx: 1, dy: 0, v: 0 });
      punch();
      room.run(0.3);
      expect(at(0).town.strays.all.length).toBe(many);
      room.run(8);
      expect(at(0).town.strays.all.length).toBe(0);
    });
  }

  test("nobody earns anything while they lie there themselves", () => {
    const { live } = room;
    const own = live.guests.get("p0");
    if (!own) throw new Error("Nobody plays");
    live.town.earn(own, 100, HERE.x, HERE.y);
    expect(own.money).toBeGreaterThan(0);
    const before = own.money;
    at(0).hurt(300);
    room.run(0.5);
    expect(at(0).vitals.condition).toBe("down");
    live.town.burst({ x: HERE.x + 30, y: HERE.y, h: 0 }, BANG, own, null);
    live.town.earn(own, 100, HERE.x, HERE.y);
    expect(own.money).toBe(before);
  });
});

describe("with something in their hands", () => {
  test("the cane hurts whoever is beside them, but they do not know where you are", () => {
    const w = bystander(sort("cane", "fights"));
    punch();
    // For a moment they only find out that somebody hit them.
    for (let t = 0; t < 2 && w.state !== "fight"; t += 0.1) room.run(0.1);
    expect(w.state).toBe("fight");
    const from = { x: w.x, y: w.y };
    const ways = new Set<string>();
    room.run(3, () => {
      if (w.state === "fight") ways.add(`${w.dx.toFixed(2)} ${w.dy.toFixed(2)}`);
      // You stay right beside them all that time.
      Object.assign(at(0).hero, { x: w.x + 0.8, y: w.y, v: 0 });
    });
    expect(at(0).vitals.health).toBeLessThanOrEqual(FULL - 2 * BRAWLS.cane.hurts);
    expect(at(0).vitals.health).toBeGreaterThan(FULL - 25);
    // Straight on, whatever you do. Only a wall turns them round.
    expect(ways.size).toBeLessThan(4);
    expect(Math.hypot(w.x - from.x, w.y - from.y)).toBeGreaterThan(4);
    // A few metres away you are safe from them, however long it takes.
    const { health } = at(0).vitals;
    room.run(3, () => {
      Object.assign(at(0).hero, { x: w.x - w.dx * 4, y: w.y - w.dy * 4, v: 0 });
    });
    expect(at(0).vitals.health).toBeGreaterThanOrEqual(health);
  });

  test("somebody with a pistol shoots back from where they stand, and you see it", () => {
    const w = bystander(sort("walker", "fights", "pistol"), 7);
    at(0).fight.wear(ARMS.map((a) => (a.gun ? (a.id === "pistol" ? 48 : NONE) : 0)));
    at(0).fight.take(numberOfArm("pistol"));
    room.run(0.3);
    (pages[0] as Page).wish = { fire: true, aim: 0 };
    room.run(0.05);
    (pages[0] as Page).wish = {};
    room.run(0.3);
    expect(w.foe).not.toBeNull();
    let shots = 0;
    room.run(7, () => {
      shots = Math.max(shots, at(1).fight.traces.length);
    });
    expect(shots).toBeGreaterThan(1);
    expect(at(0).vitals.health).toBeLessThan(FULL);
    // They did not walk up to you for that.
    expect(far(w)).toBeGreaterThan(4);
  });
});
