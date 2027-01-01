/** The kit itself: a scene is the same twice, nothing that changes stays hidden, and only the door knows the game. */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, test, vi } from "vitest";
import { ALL } from "./all";
import { compare, compareAll, fieldsOf, fromLines, isFine, tell, toLines } from "./compare";
import * as door from "./door";
import { EXAMPLE } from "./example";
import { INDOORS } from "./indoors";
import { cityOf, EMPTY, type Film, PLAIN, play, type Scene, Stage, twice } from "./kit";
import { LAW } from "./law";
import { Line, printOf, together, unused } from "./print";
import { ROAD } from "./road";
import { Round } from "./round";
import type { Plain } from "./snap";
import { WATER } from "./water";

vi.setConfig({ testTimeout: 60_000 });

/** In the city of the example, and warm: most of what is tested here has nothing to do with that. */
const WALK: Scene = {
  name: "example/walk",
  players: 1,
  warm: true,
  world: { ...PLAIN, ...EMPTY },
  play(on) {
    on.wish(0, { toward: 0, push: 0.6 });
    on.run(1.5);
    on.sure("further down the road", on.me(0).hero.x > on.spot.x + 2);
  },
};
interface Travelled {
  deliveries: { step: number; events: { k: string }[] }[];
}
type Read = Record<string, Record<string, unknown>> & { step: number };
const read = ({ prints }: Film) => prints.map((p) => JSON.parse(p) as Read);
const heardBy = (id: string, print?: Read) => print?.hears?.[id] as Travelled;
const film = (...prints: Plain[]): Film => ({
  scene: "a/b",
  prints: prints.map((s, k) => JSON.stringify({ step: (k + 1) * 60, s })),
});

describe("a scene", () => {
  test("gives the same fingerprints again, also in another order", () => {
    expect(twice([EXAMPLE, WALK]).map(tell)).toEqual([
      expect.stringMatching(/^example\/crash: the same/),
      "example/walk: the same, 3 fingerprints",
    ]);
  });

  test("keeps what is in the town, who plays, and what every page hears, says and shows", () => {
    const own = play(EXAMPLE);
    expect(own.failed).toBeUndefined();
    const all = read(own);
    const last = all.at(-1) as Read;
    expect(Object.keys(last)).toEqual([
      ...["step", "city", "save", "town", "guests", "host"],
      ...["players", "says", "hears", "sees", "pages"],
    ]);
    for (const town of [last.town, last.sees?.p1] as Record<string, Record<string, object[]>>[]) {
      for (const what of ["cars", "traffic", "walkers"]) {
        expect(town.things?.[what]?.[0], what).toMatchObject({ x: expect.any(Number) });
      }
    }
    expect(last.players?.p1).toMatchObject({ actions: expect.arrayContaining(["Get out"]) });
    const events = all.flatMap((p) => heardBy("p0", p).deliveries.flatMap((d) => d.events));
    expect(events.map((e) => e.k)).toContain("gain");
  });

  test("in which something does not happen says so, and keeps what it has until then", () => {
    const own = play({
      ...WALK,
      play(on) {
        on.run(1);
        on.does(0, "Fly away");
      },
    });
    expect(own.failed).toMatch(/^After 2\.0 seconds this is not so: player 0 can do "Fly away"/);
    expect(own.prints).toHaveLength(2);
  });

  test("goes on with what the first page hears after it loads again", () => {
    const own = play({
      ...WALK,
      players: 2,
      play(on) {
        on.reload();
        on.run(1);
      },
    });
    expect(own.failed).toBeUndefined();
    for (const id of ["p0", "p1"]) {
      expect(heardBy(id, read(own)[1]).deliveries.length, id).toBeGreaterThan(5);
    }
  });
});

describe("a connection that breaks", () => {
  /** The guest drives, and nothing of the whole game runs round it. */
  const drives = (then: (on: Stage) => void): Scene => ({
    ...{ name: "example/breaks", players: 2, warm: true, world: { ...PLAIN, ...EMPTY } },
    play(on) {
      const { x, y } = on.spot;
      door.withoutBuses(on.town);
      const car = on.car("merrow", x + 6, y);
      on.put(1, x + 6, y - car.wide / 2 - 0.6);
      on.run(0.4);
      on.does(1, `Steal ${car.vehicle.label}`);
      on.wish(1, { gas: 1 });
      on.run(1);
      on.sure("the guest drives", on.guest(1).hero.car === car && door.speedOf(car) > 3);
      then(on);
    },
  });

  test("of a guest who loads again: the town has nothing of them from the first moment on", () => {
    const own = play(
      drives((on) => {
        const { hero } = on.guest(1);
        const old = on.page(1);
        door.guestReloads(on.room, 1, 2);
        expect(on.guest(1).silent).toBeGreaterThan(1.9);
        expect(hero.car && door.speedOf(hero.car)).toBe(0);
        expect(on.page(1)).not.toBe(old);
        expect(on.page(1).world).toBeNull();
        on.until("they are back", 1, () => on.page(1).world !== null);
        expect(on.guest(1).silent).toBeLessThan(0.1);
      }),
    );
    expect(own.failed).toBeUndefined();
  });

  test("of the owner: the city waits, and goes on also when a scene stops halfway", () => {
    const own = play(
      drives((on) => {
        const { live } = on.room;
        const { time } = live;
        const stops = () => {
          throw new Error("halfway");
        };
        expect(() => door.ownerAway(on.room, 1, stops)).toThrow("halfway");
        expect(Object.hasOwn(on.room, "tick")).toBe(false);
        door.ownerAway(on.room, 1);
        expect([live.time, on.room.live]).toEqual([time, live]);
        expect(on.room.pages.map((p) => p.mirror.epoch)).toEqual([1, 1]);
        on.run(0.5);
        expect(live.time).toBeGreaterThan(time + 0.4);
      }),
    );
    expect(own.failed).toBeUndefined();
  });

  test("of a guest who is only gone for a moment needs a Round, or their car drives on", () => {
    const loses = (more: (on: Stage) => void) =>
      play(
        drives((on) => {
          more(on);
          on.room.lose(on.page(1), 2, () => {
            expect(on.guest(1).silent).toBeGreaterThan(0.9);
            expect(door.speedOf(on.guest(1).hero.car as door.Loose)).toBe(0);
          });
        }),
      );
    expect(loses(() => {}).failed).toBe("A connection only breaks in a scene with a Round");
    expect(loses((on) => new Round(on, door, "roam")).failed).toBeUndefined();
  });

  test("of the owner cannot be played as that of a guest", () => {
    const own = play(drives((on) => door.guestReloads(on.room, 0, 1)));
    expect(own.failed).toContain("Player 0 is no guest");
  });
});

describe("the weather of a page", () => {
  type Feels = typeof door.feels;
  /** Two players in this weather, and how the road holds for each of them in every picture: 1 is a dry road. `step`: which picture. */
  function under(weather: string) {
    const felt: { who: object; step: number; grip: number }[] = [];
    let step = 0;
    const feels: Feels = (world, sky) => {
      door.feels(world, sky);
      felt.push({ who: world, step, grip: world.town.grip });
    };
    const world = { ...WALK.world, weather };
    const on = new Stage({ ...WALK, players: 2, world }, { ...door, feels });
    /** After every step: how the road holds in the town. */
    const town: number[] = [];
    /** The step in which a page heard of another weather. */
    const heard: Record<string, number> = {};
    for (const page of on.room.pages) {
      const hears = page.hears;
      page.hears = (...given) => {
        if (given[4].some((e) => e.k === "mood")) heard[page.id] = step;
        hears(...given);
      };
    }
    const begin = felt.splice(0);
    const runs = (steps: number) =>
      on.run(steps * door.STEP, () => {
        town.push(on.town.grip);
        step++;
      });
    const gripsOf = (n: number, all = felt) => all.filter(({ who }) => who === on.me(n));
    return { on, begin, town, heard, runs, gripsOf };
  }
  const SNOW = 0.65;

  test("is clear in the first picture, and that of the picture before in every other one", () => {
    const { begin, gripsOf } = under("snow");
    for (const n of [0, 1]) {
      const [first, ...others] = gripsOf(n, begin);
      expect(first?.grip, `player ${n}`).toBe(1);
      expect(others.length).toBeGreaterThan(30);
      for (const { grip } of others) expect(grip).toBeCloseTo(SNOW, 5);
    }
  });

  test("changes one picture after the page heard of it, and for a guest later than in the town", () => {
    const { on, town, heard, runs, gripsOf } = under("clear");
    runs(5);
    on.weather("snow");
    runs(30);
    const snows = town.findIndex((grip) => grip < 1);
    const [host, guest] = [0, 1].map((n) => {
      const own = gripsOf(n);
      const first = own.find(({ grip }) => grip < 1);
      const at = heard[`p${n}`] as number;
      // Still dry in the picture in which they hear of it, and in no other one after that.
      expect(own.find(({ step }) => step === at)?.grip, `player ${n}`).toBe(1);
      expect(first?.step, `player ${n}`).toBe(at + 1);
      return first?.step as number;
    }) as [number, number];
    expect(snows).toBeGreaterThanOrEqual(5);
    expect(host).toBeGreaterThan(snows);
    expect(guest).toBeGreaterThan(host);
    // It ends in the same way.
    on.weather(null);
    runs(30);
    expect([0, 1].map((n) => gripsOf(n).at(-1)?.grip)).toEqual([1, 1]);
  });

  test("is that of the town again after a break, also when the page heard nothing of the change", () => {
    const { on, runs, gripsOf } = under("clear");
    const { head } = new Round(on, door, "roam");
    on.room.lose(on.page(1), 0.5, () => {
      head.sky = "snow";
    });
    expect(gripsOf(1).at(-1)?.grip).toBe(1);
    runs(3);
    expect(gripsOf(1).at(-1)?.grip).toBeCloseTo(SNOW, 5);
  });
});

describe("a fingerprint", () => {
  /** A street with traffic, a wreck that burns, and somebody the police look for. */
  function busy() {
    const on = new Stage({ ...EXAMPLE, players: 1, warm: true }, door);
    on.room.live.police = "normal";
    const wreck = on.car("mulligan", on.spot.x + 20, on.spot.y);
    Object.assign(wreck, { damage: 100, fuse: 0.05 });
    on.town.police.accuse(on.guest(0), 2);
    on.run(1);
    return on;
  }
  const look = (on: Stage) => printOf(on.room, 0, new Map());

  test("has all that the town and the pages hold, to the last bit, and changes nothing itself", () => {
    const on = busy();
    const { live } = on.room;
    const { town } = live;
    const before = look(on);
    expect([...fieldsOf(before, look(on))]).toEqual([]);
    // Neither the save nor a message has any of these, or not all of it.
    const hidden: [field: string, of: object | undefined][] = [
      ["town.fires.0.left", town.systems.fire.all[0]],
      ["town.things.cars.0.idle", town.loose[0]],
      ["town.things.walkers.3.rests", town.flow.people.walkers[3]],
      ["sees.p0.things.cars.0.spin", on.me(0).town.loose[0]],
      ["town.grip", town],
      ["town.flow.hour", town.flow],
      ["town.sea.size", town.sea],
      ["town.police.thrown", town.police],
      ["town.police.beats.turn", town.police.beats],
      ["town.casinos.secret", town.systems.casinos],
      ["town.callers.turn", town.systems.callers],
      ["guests.p0.idle", on.guest(0)],
      ["host.ticks", live],
      ["players.p0.fight.rests", on.me(0).fight],
      // It moved to a system of the page, and has its old name: see `MOVED` in `shape.ts`.
      ["sees.p0.doubts", on.page(0).mirror.systems.docks],
      ["pages.p0.played", on.page(0)],
    ];
    for (const [field, of] of hidden) {
      const [own, name] = [of as Record<string, number>, field.split(".").at(-1) as string];
      const was = own[name] as number;
      expect(was, field).toBeTypeOf("number");
      own[name] = was + 1e-9;
      expect([...fieldsOf(before, look(on))].map((f) => f.field)).toEqual([field]);
      own[name] = was;
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  /** What they hold today has its old name there, by `MOVED`. So a piece itself only shows when somebody adds something to it. */
  test("has whatever somebody adds to a piece of a page", () => {
    const on = busy();
    const { mirror } = on.page(0);
    const isPiece = (v: unknown): v is Record<string, unknown> =>
      typeof v === "object" && v !== null && "page" in v && v.page === mirror;
    const pieces = Object.entries(mirror).filter(([, v]) => isPiece(v));
    // In `room/mirror/`. One that becomes a system of the page goes out of this list.
    expect(pieces.map(([name]) => name).sort()).toEqual(["street", "traffic"]);
    const before = look(on);
    for (const [name, piece] of pieces) {
      piece.added = 1;
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen, name).toEqual([expect.stringMatching(`^sees\\.p0\\.${name}\\b`)]);
      Reflect.deleteProperty(piece, "added");
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  /** The finds were a piece of a page. With their old name from before, `MOVED` shows all of the system, and not only what it has today. */
  test("has whatever somebody adds to a system that has its old name there", () => {
    const on = busy();
    const before = look(on);
    for (const [{ systems }, field] of [
      [on.town, "town"],
      [on.page(0).mirror, "sees.p0"],
    ] as const) {
      const own = systems.finds as unknown as Record<string, unknown>;
      own.added = 1;
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen).toEqual([`${field}.supplies.added`]);
      Reflect.deleteProperty(own, "added");
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("has whatever somebody adds to a system that keeps nothing today", () => {
    const on = busy();
    const before = look(on);
    const page = on.page(0).mirror;
    for (const [systems, field] of [
      [on.town.systems, "town"],
      [page.systems, "sees.p0"],
    ] as const) {
      for (const name of ["docks", "helicopters"] as const) {
        const own = systems[name] as unknown as Record<string, unknown>;
        own.added = 1;
        const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
        expect(seen, name).toEqual([expect.stringMatching(new RegExp(`^${field}\\.systems\\b`))]);
        Reflect.deleteProperty(own, "added");
      }
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("and to the army, that has nothing but the police", () => {
    const on = busy();
    const before = look(on);
    for (const [town, field] of [
      [on.town, "town"],
      [on.page(0).mirror, "sees.p0"],
    ] as const) {
      const army = town.police.army as unknown as Record<string, unknown>;
      expect(Object.keys(army)).toEqual(["police"]);
      army.added = 1;
      const seen = [...fieldsOf(before, look(on))].map((f) => f.field);
      expect(seen).toEqual([expect.stringMatching(new RegExp(`^${field}\\.police\\.army\\b`))]);
      Reflect.deleteProperty(army, "added");
    }
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("is also taken at the very end, when something happens after the last whole second", () => {
    const own = play({
      ...WALK,
      players: 2,
      play(on) {
        new Round(on, door, "roam");
        on.run(1);
        // They hear of everything again when their connection is back, and no time passes after that.
        on.room.lose(on.page(1), 1);
      },
    });
    const all = read(own);
    expect(all.map((p) => p.step)).toEqual([60, 120, 180, 180]);
    expect(heardBy("p1", all[3]).deliveries).toMatchObject([{ step: 180 }]);
    // Without it nobody would see that this message is another one.
    const last = (own.prints[3] as string).replace(/"moment":/, '"moment":1');
    const other = { ...own, prints: [...own.prints.slice(0, -1), last] };
    expect(compare(own, other)).toMatchObject({
      ...{ says: "differs", second: 3 },
      first: { field: "hears.p1.deliveries.0.moment" },
    });
  });

  test("knows in which message something came, and when", () => {
    const event = { k: "fled", shop: 1, x: 2, y: 3 } as const;
    const travels = (first: number, second: number, inFirst: boolean) => {
      const line = new Line();
      line.hears([first, 5, 6], null, "", inFirst ? [event] : []);
      line.hears([second, 5.1, 6.1], null, "", inFirst ? [] : [event]);
      return line.take().hears;
    };
    const one = travels(1, 2, true);
    expect([...fieldsOf(one, travels(1, 2, true))]).toEqual([]);
    expect([...fieldsOf(one, travels(1, 2, false))].map((f) => f.field)).toEqual([
      "deliveries.0.events.0",
      "deliveries.1.events.0",
    ]);
    expect([...fieldsOf(one, travels(1, 3, true))]).toHaveLength(1);
  });

  test("has what broke in a shop and its people did not notice yet, whoever looked at it", () => {
    const on = busy();
    const me = on.me(0);
    const { stands } = me.town;
    const [shop] = me.shops.values();
    if (!shop) throw new Error("No shop at the spot");
    // From now on whatever breaks is news in there.
    shop.news();
    const before = look(on);
    const changed = () => [...fieldsOf(before, look(on))].map((f) => [f.field, f.is]);
    // Whether somebody drove into it before decides if they call the police now.
    const { broken } = me.holes as unknown as { broken: WeakSet<object> };
    broken.add(shop);
    expect(changed()).toEqual([[`players.p0.broken.inside ${shop.unit.key}`, true]]);
    broken.delete(shop);

    const [piece] = stands.roomIn(shop.unit).pieces;
    if (!piece) throw new Error("Nothing in there can break");
    stands.taken.add(piece.key);
    const now = look(on);
    const news = { field: expect.stringMatching(/^players\.p0\.shops\.\d+\.1\.news\.0$/) };
    const all = [...fieldsOf(before, now)];
    expect(all).toContainEqual({ ...news, was: undefined, is: `@piece ${piece.key}` });
    // Somebody looks at the floor. That sorts out what is broken, but nobody in there heard of it.
    expect(shop.scorched).toEqual([]);
    expect([...fieldsOf(now, look(on))]).toEqual([]);
    expect(shop.news()).toEqual([piece]);
    expect([...fieldsOf(now, look(on))]).toMatchObject([news]);
  });

  test("has how far they are with a station, and every way out of it in their order", () => {
    const on = new Stage({ ...WALK, warm: false }, door);
    const me = on.me(0);
    const [found] = on.city.islands.flatMap(({ transit }, n) =>
      transit.stations.map((s) => ({ island: n, s })),
    );
    if (!found || !me.travels) throw new Error("No station in this city");
    const { island, s } = found;
    const walk = me.travels.walkOf(island, s.stop);
    const floor = s.floors.findIndex((f) => f.kind === "platform");
    const { x, y, at } = walk.onPlatform(s, floor, s.x, s.y);
    Object.assign(me.hero, { x, y });
    me.travels.now = { kind: "station", island, stop: s.stop, walk, at };
    interface Seen {
      ready: boolean;
      exits: { spot: number; way: string }[];
      plan: { done: number; spots: number; ready: boolean };
      people: object[];
    }
    const hall = () => {
      const players = look(on).players as unknown as Record<string, { halls: Seen[] }>;
      return players.p0?.halls[0];
    };
    on.run(0.1);
    const first = hall();
    expect(first).toMatchObject({ ready: false, exits: [], plan: { ready: false }, people: [] });
    on.run(0.1);
    expect(hall()?.plan.done).toBeGreaterThan(first?.plan.done ?? 0);
    on.until("all of it known", 6, () => hall()?.ready === true);
    expect(hall()?.exits.length).toBeGreaterThan(1);
    expect(hall()?.people.length).toBeGreaterThan(0);

    const before = look(on);
    const changed = () => [...fieldsOf(before, look(on))].map((f) => f.field);
    type Inner = { exits: { way: Int32Array }[]; plan: { spots: { next: number[] }[] } };
    const { exits, plan } = me.halls[0] as unknown as Inner;
    // One spot from where they go another way.
    const [out] = exits;
    if (!out) throw new Error("No way out");
    const was = out.way[5] as number;
    out.way[5] = was + 1;
    expect(changed()).toEqual(["players.p0.halls.0.exits.0.way"]);
    out.way[5] = was;
    // The same exits, in another order.
    exits.reverse();
    expect(changed()).toContain("players.p0.halls.0.exits.0.spot");
    exits.reverse();
    plan.spots[9]?.next.reverse();
    expect(changed()).toEqual(["players.p0.halls.0.plan.ways"]);
  });

  test("has what only looks like a memo: when a lorry can come, the ramps, the decks and the roads", () => {
    const on = busy();
    const { town } = on;
    const { flow } = town;
    const before = look(on);
    const changed = () => [...fieldsOf(before, look(on))].map((f) => f.field);
    const inner = (o: object) => o as unknown as Record<string, unknown[]>;
    const { yards } = flow.freight as unknown as { yards: Map<string, { next: number }> };
    yards.set("a gate", { next: 7 });
    expect(changed()).toEqual(["town.flow.freight.busy.a gate"]);
    yards.delete("a gate");
    for (const [field, of, name] of [
      ["town.flow.near.0", flow, "near"],
      ["town.flow.people.near.0", flow.people, "near"],
    ] as const) {
      const list = inner(of)[name] as unknown[];
      list.reverse();
      expect(changed()).toContain(field);
      list.reverse();
    }
    const { ramps } = town.floors;
    town.floors.ramps = [
      ...ramps,
      { x: 1, y: 2, dx: 1, dy: 0, a0: 0, a1: 1, z0: 0, z1: 1 } as never,
    ];
    expect(changed()).toEqual([`town.floors.ramps.${ramps.length}`]);
    town.floors.ramps = ramps;
    const { floating } = town.stands;
    town.stands.floating = [...floating, { x: 1 } as never];
    expect(changed()).toEqual([`town.stands.floating.${floating.length}`]);
    town.stands.floating = floating;
    expect(changed()).toEqual([]);
    // With a hole in a pier it counts who asked already where the docks and the water are, and before that it does not.
    const { holes } = town.ground.planks;
    expect(changed()).toEqual([]);
    holes.set("pier:0:1", {} as never);
    expect(changed().sort()).toEqual([
      ...["host.aims.water", "town.ground.holes.0", "town.piers", "town.police.cutters.sailing"],
    ]);
    holes.clear();
    expect(changed()).toEqual([]);
  });

  test("does not hide one of two things that have the same name", () => {
    expect(together({ a: 1 }, { b: 2 })).toEqual({ a: 1, b: 2 });
    expect(() => together({ cars: [] }, { cars: 2 })).toThrow("two things that are called cars");
  });

  test("is the same when somebody asks for something sooner, so a memo is filled already", () => {
    const on = busy();
    const met = vi.spyOn(door.SHAPE, "without");
    const before = look(on);
    const all = new Set(met.mock.calls.map(([o]) => o));
    met.mockRestore();
    let asked = 0;
    for (const o of all) {
      for (let p = Object.getPrototypeOf(o); p !== null; p = Object.getPrototypeOf(p)) {
        if (p === Object.prototype) break;
        for (const [name, own] of Object.entries(Object.getOwnPropertyDescriptors(p))) {
          // The end of a car that only a page shows is nowhere: it has no road.
          if (!own.get || name === "end") continue;
          own.get.call(o);
          asked++;
        }
      }
    }
    expect(asked).toBeGreaterThan(500);
    for (const { sea } of [on.town, on.me(0).town]) expect(sea.shelter.at(9, 9)).toBeGreaterThan(0);
    expect([...fieldsOf(before, look(on))]).toEqual([]);
  });

  test("has what moved in the code under its old name, and a rule that finds nothing is reported", () => {
    const on = busy();
    const rules = door.MOVED.town as Record<string, string>;
    const SECRET = "systems.casinos.secret";
    const town = { [SECRET]: "hush", "gone.long": "x" };
    const own = { town, guest: {}, host: {}, player: {} };
    rules[SECRET] = "hush";
    const print = look(on) as Record<string, Record<string, Record<string, unknown>>>;
    delete rules[SECRET];
    for (const town of [print.town, print.sees?.p0]) {
      expect(town).toHaveProperty("hush", 0);
      expect(town?.casinos).not.toHaveProperty("secret");
    }
    expect(unused(own)).toEqual(["town: gone.long"]);
    // Also not over something that the door works out, that is left out, or that only the fingerprint has.
    for (const to of ["piers", "piers.extra", "trains.extra", "police.extra", "things.extra"]) {
      rules[SECRET] = to;
      expect(() => look(on), to).toThrow(/is taken by something else|two things that are called/);
      delete rules[SECRET];
    }
    expect(() => look(on)).not.toThrow();
  });
});

describe("a difference", () => {
  test("has the first moment and the first field, and says how many more there are", () => {
    const [was, is] = [
      film({ x: 1, y: [2, 3] }, { x: 1, y: [2, 3] }),
      film({ x: 1, y: [2, 3] }, { x: 1, y: [4, 5] }),
    ];
    const verdict = compare(was, is);
    const first = { field: "s.y.0", was: 2, is: 4 };
    expect(verdict).toEqual({ scene: "a/b", says: "differs", second: 2, first, more: 1 });
    expect(tell(verdict)).toBe(
      "a/b: DIFFERENT after 2 seconds, at s.y.0\n  was 2\n  is  4\n  and 1 more fields at that moment",
    );
    expect(compare(was, was)).toMatchObject({ says: "same", prints: 2 });
  });

  test("is also something that is not there, another kind of thing, or a scene that takes longer", () => {
    const all = (was: Plain, is: Plain) => [...fieldsOf(was, is)];
    expect(all({ a: 1 }, { a: 1, b: null })).toEqual([{ field: "b", was: undefined, is: null }]);
    expect(all({ a: [] }, { a: {} })).toHaveLength(1);
    expect(all([1, 2], [1])).toEqual([{ field: "1", was: 2, is: undefined }]);
    expect(compare(film(1), film(1, 1))).toMatchObject({ says: "differs", second: 2 });
    // The order of the names in the source is no difference.
    const [a, b] = ['{"x":1,"y":2}', '{"y":2,"x":1}'].map((p) => ({ scene: "a/b", prints: [p] }));
    expect(compare(a as Film, b as Film).says).toBe("same");
  });

  test("a scene is new only when it asked the door of the base for something that is not there", () => {
    const { hashText: _, ...smaller } = door;
    const asks: Scene = {
      ...WALK,
      play(_on, { hashText }) {
        hashText("a");
      },
    };
    const [base, head] = [play(asks, smaller), play(asks)];
    expect(base).toMatchObject({ lacks: "hashText", failed: "The door has no hashText" });
    expect(compareAll([base], [head])).toEqual([
      { scene: WALK.name, says: "new", lacks: "hashText" },
    ]);
    // The door of the base is smaller here too, but that is not why it stops.
    const stops = play({ ...WALK, play: (on) => on.sure("a fire", false) }, smaller);
    const [verdict] = compareAll([stops], [play(WALK)]);
    expect(verdict).toMatchObject({ says: "broken", side: "base" });
    expect(verdict && isFine(verdict)).toBe(false);
    expect(compareAll([head], [base])).toMatchObject([{ says: "broken", side: "head" }]);
  });

  test("a scene that one side did not play is missing, and not fine", () => {
    for (const [base, head, side] of [
      [[], [film(1)], "base"],
      [[film(1)], [], "head"],
    ] as const) {
      const all = compareAll(base, head);
      expect(all).toEqual([{ scene: "a/b", says: "missing", side }]);
      expect(all.every(isFine)).toBe(false);
    }
  });

  test("a film is the same after it was a file", () => {
    for (const own of [film(1, "a\nb"), { scene: "a/b", prints: [], failed: "no", lacks: "x" }]) {
      expect(fromLines(toLines(own))).toEqual(own);
    }
  });
});

test("the hour, the weather, the traffic and the people change nothing about the map", () => {
  const moment = { traffic: 3, walkers: 5, "time-of-day": 2, "day-length": 9 };
  const sky = { weather: "rain", "weather-strength": 40 };
  const own = door.makeCity({ ...door.defaults(), ...PLAIN, ...moment, ...sky });
  expect(own.code).toBe(cityOf(PLAIN).code);
});

describe("what the game works out for a city, where somebody comes", () => {
  interface Seen {
    rounds: { pending: number[][]; actors: { id: string }[] };
    works: { pending: string[] };
  }
  const flowOf = (on: Stage) => {
    const { town } = printOf(on.room, 0, new Map()) as unknown as { town: { flow: Seen } };
    return town.flow;
  };
  const begins = (warm: boolean) => new Stage({ ...WALK, warm }, door);

  test("is not there yet when a scene begins, as in a session, and comes in its own order", () => {
    const on = begins(false);
    expect(on.city).not.toBe(cityOf(PLAIN));
    expect(on.city.code).toBe(cityOf(PLAIN).code);
    const first = flowOf(on);
    // Only the islands round them are done.
    expect(first.rounds.pending.length).toBeGreaterThan(0);
    expect(first.rounds.pending.length).toBeLessThan(on.city.islands.length);
    expect(first.works.pending.length).toBeGreaterThan(0);
    // Whoever looks further gets more of them, behind those that were there.
    on.town.flow.rounds.at(0, -1e5, -1e5, 1e5, 1e5);
    const { pending, actors } = flowOf(on).rounds;
    expect(pending).toEqual([]);
    expect(actors.length).toBeGreaterThan(first.rounds.actors.length);
    expect(actors.slice(0, first.rounds.actors.length)).toEqual(first.rounds.actors);
    // The next scene knows nothing of that.
    expect(flowOf(begins(false))).toEqual(first);

    // In a warm city all of them are there, in another order.
    const warm = flowOf(begins(true)).rounds;
    expect(warm.pending).toEqual([]);
    const ids = (all: { id: string }[]) => all.map((a) => a.id);
    expect(ids(warm.actors).sort()).toEqual(ids(actors).sort());
    expect(ids(warm.actors)).not.toEqual(ids(actors));
  });

  test("says which boat and which field differ, and not that its fields were written in another order", () => {
    const on = begins(true);
    const { flow } = on.town;
    const before = printOf(on.room, 0, new Map());
    // The host and the page have the same ones, so a difference is there twice.
    const changed = () => {
      const now = printOf(on.room, 0, new Map());
      return [...fieldsOf(before, now)].map((f) => f.field).filter((f) => f.startsWith("town."));
    };
    type Made = Record<string, unknown>;
    const turned = (o: Made): Made => Object.fromEntries(Object.entries(o).reverse());
    const { actors } = flow.rounds as unknown as { actors: Made[] };
    const machines = flow.works.machines as unknown as Made[];
    for (const list of [actors, machines]) {
      const was = [...list];
      list.splice(0, list.length, ...was.map(turned));
      expect(Object.keys(list[3] as Made)).toEqual(Object.keys(was[3] as Made).reverse());
      expect(changed()).toEqual([]);
      list.splice(0, list.length, ...was);
    }
    const [boat, machine] = [actors[3] as Made, machines[3] as Made];
    const [start, phase] = [boat.start as number, machine.phase as number];
    boat.start = start + 1e-9;
    expect(changed()).toEqual(["town.flow.rounds.actors.3.start"]);
    boat.start = start;
    machine.phase = phase + 1e-9;
    expect(changed()).toEqual(["town.flow.works.machines"]);
    machine.phase = phase;
    // The order in which they were made still counts.
    machines.reverse();
    expect(changed()).toEqual(["town.flow.works.machines"]);
    machines.reverse();
    expect(changed()).toEqual([]);
  });

  test("is in the fingerprint, so a game that does it at another moment is another one", () => {
    const [cold, warm] = [false, true].map((w) => play({ ...WALK, warm: w }));
    const verdict = compare(cold as Film, warm as Film);
    expect(verdict).toMatchObject({ says: "differs", second: 1 });
    expect(tell(verdict)).toMatch(/at town\.flow\.rounds\./);
  });
});

describe("the files", () => {
  const root = import.meta.dirname;
  /** What the door is: the same list that the programs have who play another commit. Out of the text, because that is no TypeScript. */
  const [, list = ""] =
    /const DOOR = \[(.*)\]/.exec(readFileSync(join(root, "doorfiles.mjs"), "utf8")) ?? [];
  const DOOR = [...list.matchAll(/"([^"]+)"/g)].map(([, file = ""]) => file);
  const files = readdirSync(root, { recursive: true, encoding: "utf8" })
    // The same pattern is in `LOOKS` of scripts/tests-to-run.mjs, or a pull request does not run this test.
    .filter((f) => /\.tsx?$/.test(f))
    .map((file) => ({ file, text: readFileSync(join(root, file), "utf8") }));
  /** What a file takes from others. `type`: only the types, so nothing of it runs. */
  const takes = ({ file, text }: { file: string; text: string }) => {
    const out: { file: string; to: string; type: boolean }[] = [];
    const adds = (path: ts.Node | undefined, type: boolean) => {
      if (!path || !ts.isStringLiteral(path)) return;
      const near = path.text.startsWith(".");
      const to = near ? relative(root, join(root, dirname(file), path.text)) : path.text;
      out.push({ file, to, type });
    };
    const visit = (n: ts.Node) => {
      if (ts.isImportDeclaration(n)) {
        adds(n.moduleSpecifier, n.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword);
      }
      if (ts.isExportDeclaration(n)) adds(n.moduleSpecifier, n.isTypeOnly);
      if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument))
        adds(n.argument.literal, true);
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
        adds(n.arguments[0], false);
      }
      ts.forEachChild(n, visit);
    };
    visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
    return out;
  };
  /** Everything outside of this folder is the game, also a package. */
  const fromTheGame = (given: { file: string; text: string }) =>
    takes(given).filter(({ file, to }) => {
      if (DOOR.includes(file)) return false;
      if (file.endsWith(".test.ts") && /^(node:|vitest$|typescript$)/.test(to)) return false;
      return !files.some((f) => [`${to}.ts`, `${to}/index.ts`].includes(f.file));
    });
  const isScene = /^(example\.ts$|(road|water|law|indoors)\/)/;
  const runsTheDoor = (given: { file: string; text: string }) =>
    takes(given).filter(({ file, to, type }) => isScene.test(file) && to === "door" && !type);

  /** Who takes something from a part of the door, past the door itself. The door of another commit may not have that part. */
  const pastTheDoor = (given: { file: string; text: string }) =>
    takes(given).filter(
      ({ file, to }) => !DOOR.includes(file) && DOOR.slice(1).includes(`${to}.ts`),
    );

  test("nobody goes past the door, to one of its parts", () => {
    expect(DOOR.slice(0, 2)).toEqual(["door.ts", "shape.ts"]);
    expect(files.flatMap(pastTheDoor)).toEqual([]);
    const line = (file: string) => ({ file, text: 'import type { SHAPE } from "./shape";' });
    expect([pastTheDoor(line("kit.ts")).length, pastTheDoor(line("door.ts"))]).toEqual([1, []]);
  });

  /**
   * What the door takes from this folder that is no part of it. Another commit gets that from the pull request, so a rule in there counts for
   * both sides, and whatever it hides is hidden on both. Only the walk itself may be one: `snap.ts` goes through everything that it is given, and
   * decides nothing.
   */
  const besideTheDoor = (given: { file: string; text: string }) =>
    takes(given).filter(({ file, to }) => {
      const isHere = !to.startsWith("..") && !to.startsWith("@") && !to.startsWith("node:");
      return DOOR.includes(file) && isHere && to !== "snap" && !DOOR.includes(`${to}.ts`);
    });

  test("the door takes nothing from this folder but its own parts and the walk", () => {
    expect(files.flatMap(besideTheDoor)).toEqual([]);
    for (const line of [
      'import { MORE } from "./hidden";',
      'import type { More } from "./hidden";',
      'export * from "./hidden";',
      'import more from "./hidden.json";',
      'import { MORE } from "./snap/hidden";',
      'const { MORE } = await import("./road/hidden");',
    ]) {
      expect(besideTheDoor({ file: "shape.ts", text: line }), line).toHaveLength(1);
      expect(besideTheDoor({ file: "kit.ts", text: line }), line).toEqual([]);
    }
  });

  test("only the door imports the game", () => {
    expect(files.flatMap(fromTheGame)).toEqual([]);
    // And this would find it, in any way to write it.
    for (const line of [
      'import { Town } from "../../play/town";',
      'import type { Town } from "../../play/town";',
      'export * from "../../play/town";',
      'import "../../play/town";',
      'const all = await import("../../play/town");',
      'type Town = import("../../play/town").Town;',
      'import { race } from "@games/race";',
    ]) {
      expect(fromTheGame({ file: "road/crash.ts", text: line }), line).toHaveLength(1);
    }
  });

  test("a scene asks the door that it is given, and imports only types from it", () => {
    expect(files.flatMap(runsTheDoor)).toEqual([]);
    const line = (what: string) => ({ file: "road/crash.ts", text: `${what} from "../door";` });
    expect(runsTheDoor(line("import { speedOf }"))).toHaveLength(1);
    expect(runsTheDoor(line("import type { Loose }"))).toEqual([]);
  });

  test("every scene has a name of its own, that begins with its list", () => {
    const names = ALL.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    const lists = { road: ROAD, water: WATER, law: LAW, indoors: INDOORS };
    for (const [list, all] of Object.entries(lists)) {
      for (const { name } of all) expect(name.startsWith(`${list}/`), name).toBe(true);
    }
  });
});
