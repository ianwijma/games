/** The game on the whole runtime: lobby, relay, saves, and everybody who comes and goes. */
import type { RealtimeHandle } from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { type City, fromQuery, hashText, makeCity } from "../map/index";
import { NONE, numberOfArm, START } from "../play/arms";
import { shopId } from "../play/company";
import { DEALS, STOCK } from "../play/garage";
import { aimed, type Hit, type HitKind } from "../play/hitlist";
import { type Asked, cardsOf, dealOf, JOB_IDS, type JobId } from "../play/jobs";
import { noOwn, UPS } from "../play/upgrades";
import { AROUND, whichOf } from "../play/wanted";
import { across, densOf } from "../shops/den";
import { onMapOf } from "../shops/units";
import { seedOf } from "./cities";
import { hourAt, type LiveCity } from "./city";
import { type Config, tidyConfig } from "./config";
import { type Action, type Gone, game, type Head, lobbyOf, tomorrow } from "./game";
import { homesOf } from "./homes";
import type { Run } from "./run";
import type { Took } from "./saved";
import {
  type Controls,
  NEUTRAL,
  type Pose,
  parseControls,
  type Report,
  readNear,
  readSeats,
  type Snapshot,
  type TownEvent,
} from "./wire";

vi.setConfig({ testTimeout: 60_000 });

type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, TownEvent>;
type Handle = RealtimeHandle<Head, Controls, Action, Snapshot, TownEvent>;

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** The loose cars, without those that are parked somewhere because somebody wants them, or wants them gone. */
const looseIn = (live: LiveCity) =>
  live.town.loose.filter((c) => whichOf(c.from) < 0 && aimed(c.from) < 0);
/** The game, the city its worker made last, and the head as that worker has it. */
function tracked() {
  const made: LiveCity[] = [];
  const world = must(game.world);
  let last: Head | null = null;
  const own = {
    ...game,
    tick: (...now: Parameters<typeof game.tick>) => {
      last = now[0];
      game.tick(...now);
    },
    world: {
      ...world,
      create: (input: Parameters<typeof world.create>[0]) => {
        const city = world.create(input);
        made.push(city);
        return city;
      },
    },
  };
  const city = () => must(made[made.length - 1]);
  return { own: own as typeof game, city, head: () => must(last) };
}
async function open(players: number, more: Partial<Config> = {}) {
  const { own, city, head } = tracked();
  const t = (await createRealtimeTable(own, { players })) as Table;
  const config = tidyConfig({ map: "One island", seed: "h", ...more });
  await t.run(must(t.sessions[0]).configure(config));
  await t.start();
  await t.advance(400);
  return { t, city, head };
}
const idOf = (t: Table, i: number) => must(t.sessions[i]?.getSnapshot().me);
const pose = (x: number, y: number, more: Partial<Pose> = {}): Pose => {
  const still = { h: 0, z: 0, dir: 0, v: 0, shop: 0, burns: false, sprays: false, helmet: false };
  const vitals = { health: 100, armour: 0, left: 0, arm: 0, blows: 0, sound: 0 };
  return { x, y, state: "walk", ...still, ...vitals, ...more };
};
const says = (p: Pose, n = 1, r: Report[] = []): Controls => ({ ...NEUTRAL, p, n, r });

describe("the runtime", () => {
  test("everybody gets the map, its code, and what is close to them", async () => {
    const { t, city } = await open(3);
    for (let i = 0; i < 3; i++) {
      const head = must(t.game(i)).game;
      expect(head.map).toContain("seed=h");
      expect(head.code).toBe(city().city.code);
      const h = must(t.sessions[i]).attach() as Handle;
      await t.advance(300);
      const { near } = h.frame();
      expect(near.length).toBeGreaterThan(1);
      const read = readNear(near[0]?.d as string);
      const guest = must(city().guests.get(idOf(t, i)));
      expect(Math.hypot(read.x - guest.hero.x, read.y - guest.hero.y)).toBeLessThan(0.1);
      expect(read.money).toBe(250);
      h.detach();
    }
  });

  test("without a seed everybody still makes the city that the owner's worker made", async () => {
    const maps = new Set<string>();
    for (const players of [1, 2]) {
      const { own, city } = tracked();
      const t = (await createRealtimeTable(own, { players, seed: players })) as Table;
      const config = tidyConfig({ map: "One island" });
      await t.run(must(t.sessions[0]).configure(config));
      await t.start();
      await t.advance(400);
      const head = must(t.game(players - 1)).game;
      maps.add(head.map);
      expect(head.code).toBe(city().city.code);
      // As a page makes it: from the settings in the head.
      expect(makeCity(fromQuery(head.map).settings).code).toBe(head.code);
    }
    expect(maps.size, "another city every time").toBe(2);
  });

  test("where a guest walks and what they pay reaches the owner, once", async () => {
    const { t, city } = await open(2);
    const { x, y } = must(city().guests.get(idOf(t, 1))).hero;
    const h = must(t.sessions[0]).attach() as Handle;
    // The same report in every message, until the town says that it has it.
    t.setControls(1, says(pose(x + 2, y), 1, [["pay", 40]]));
    await t.advance(600);
    const seats = readSeats(must(h.frame().latest).snapshot.p);
    expect(seats[1]?.x).toBeCloseTo(x + 2, 1);
    expect(must(city().guests.get(idOf(t, 1))).money).toBe(210);
    expect(must(t.hostGame()).game.players[idOf(t, 1)]?.money).toBe(210);
  });

  test("who comes in later hears what is gone already", async () => {
    const { t, city } = await open(1);
    const { x, y } = city().home;
    for (let k = 0; k < 300; k++) city().town.stands.take(`thing:${k}`, x, y);
    await t.advance(300);
    const j = await t.addPlayer("Dana");
    await t.advance(300);
    expect(must(t.sessions[0]).letIn(idOf(t, j))).toBe(true);
    await t.advance(4000);
    const cache = must(t.sessions[j]).area?.get() as Gone;
    const known = new Set(cache.list.map(([name]) => name));
    expect(cache.whole).toBe(true);
    for (const [name] of city().log) expect(known.has(name), name).toBe(true);
    expect(must(t.game(j)).game.players[idOf(t, j)]?.name).toBe("Dana");
  });

  test("who roams free says where they come in, also who joins later, and not after a reload", async () => {
    const { t, city } = await open(2);
    const live = city();
    const asks = (i: number) => readNear(must(live.message(idOf(t, i)))).asks;
    expect([asks(0), asks(1)]).toEqual([true, true]);
    // Until then nobody sees them.
    expect(live.seen(idOf(t, 1))).toBeNull();
    const [spot] = homesOf(live.city);
    const { x, y } = must(spot);
    t.setControls(1, says(pose(x, y)));
    await t.advance(300);
    expect([asks(0), asks(1)]).toEqual([true, false]);
    expect(live.seen(idOf(t, 1))?.x).toBeCloseTo(x, 1);
    // Whoever left for real comes in again. Their page takes them there, so they are in no car.
    const bo = idOf(t, 1);
    live.leave(bo);
    expect(live.join(bo).asks).toBe(true);
    // The owner's page reloads: everybody is where they were.
    const world = must(game.world);
    const data = JSON.parse(JSON.stringify(world.toSave(must(t.hostGame()).game, live)));
    const saved = (mode: "recover" | "continue") => {
      const back = world.fromSave(data, {} as never);
      const { state } = must(world.rejoin)(back, must(t.hostGame()).game, { mode } as never);
      const own = world.create({ config: tidyConfig({}), seed: 5, save: state.world });
      // As the first tick of a round does.
      own.asks = true;
      return own.join(bo).asks;
    };
    expect(saved("recover")).toBe(false);
    expect(saved("continue"), "another Start").toBe(true);
  });

  test("what does not stand there cannot be broken", async () => {
    const { t, city } = await open(2);
    const { x, y } = must(city().guests.get(idOf(t, 1))).hero;
    const before = city().log.length;
    const made: Report[] = ["smash", "cart", "panel"].map(
      (kind, k) => [kind, `made:up:${k}`, 1, 1] as Report,
    );
    t.setControls(1, says(pose(x, y), 1, made));
    await t.advance(500);
    expect(must(city().guests.get(idOf(t, 1))).done).toBe(3);
    const names = city().log.map(([name]) => name);
    expect(names.slice(before).filter((n) => n.includes("made:up"))).toEqual([]);
  });

  test("who comes in while nothing is gone hears that too", async () => {
    const { t } = await open(2);
    await t.advance(1500);
    for (const i of [0, 1]) {
      const cache = must(t.sessions[i]).area?.get() as Gone;
      expect(cache.whole, `player ${i}`).toBe(true);
    }
  });

  test("the owner is away for a moment: the city waits, and goes on as it was", async () => {
    const { t, city } = await open(2);
    const before = city();
    await t.disconnect(0);
    await t.advance(1000);
    const { time } = before;
    await t.advance(5000);
    expect(before.time).toBe(time);
    expect(t.hostIndex()).toBe(-1);
    await t.reconnect(0);
    await t.advance(1500);
    expect(t.hostIndex()).toBe(0);
    expect(city()).toBe(before);
    expect(before.time).toBeGreaterThan(time);
    expect(before.time).toBeLessThan(time + 3);
  });

  test("only the owner puts friendly fire off, and everybody hears it", async () => {
    const { t, city } = await open(2);
    const [ann, bo] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    expect(city().town.friendlyFire).toBe(true);
    const answer = await t.run(must(bo).act({ type: "friendly", on: false }));
    expect(answer.outcome).toBe("refused");
    await t.advance(300);
    expect(city().town.friendlyFire).toBe(true);
    await t.run(must(ann).act({ type: "friendly", on: false }));
    await t.advance(500);
    expect(city().town.friendlyFire).toBe(false);
    for (const i of [0, 1]) expect(must(t.game(i)).game.friendly, `player ${i}`).toBe(false);
  });

  test("the owner says how long the others wait for them, and the save knows it (row 52)", async () => {
    const { t } = await open(2);
    const [ann, bo] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    const waits = () => [0, 1].map((i) => must(t.game(i)).game.wait);
    expect(waits()).toEqual([3, 3]);
    expect((await t.run(must(bo).act({ type: "wait", minutes: 10 }))).outcome).toBe("refused");
    await t.run(must(ann).act({ type: "wait", minutes: 10 }));
    await t.advance(500);
    expect(waits()).toEqual([10, 10]);
    const { ownerWaitMs } = game;
    expect(ownerWaitMs?.(must(game.defaultConfig), must(t.game(0)).game)).toBe(600_000);
    // In the lobby nobody said anything yet.
    expect(ownerWaitMs?.(must(game.defaultConfig), null)).toBe(180_000);
    // Any other number of minutes is not one of the choices.
    const odd = { type: "wait", minutes: 7 } as Action;
    expect((await t.run(must(ann).act(odd))).outcome).not.toBe("applied");
    // And putting friendly fire off changes nothing about it.
    await t.run(must(ann).act({ type: "friendly", on: false }));
    await t.advance(500);
    expect(waits()).toEqual([10, 10]);
  });

  test("the head stays small, also with eight players", async () => {
    const { t } = await open(8);
    await t.advance(1000);
    expect(JSON.stringify(t.savedGame()).length).toBeLessThan(6000);
  });
});

describe("the days and the quota", () => {
  const runOf = (t: Table, i = 0) => must(must(t.game(i)).game.run);
  /** They all say where the day has to begin, and it does. */
  const votes = async (t: Table, places: number[]) => {
    for (const [i, place] of places.entries()) {
      const h = must(t.sessions[i]).attach() as Handle;
      expect((await t.run(h.act({ type: "pick", place }))).outcome).toBe("accepted");
    }
    await t.advance(2600);
  };
  /** On their feet in the first safehouse: at the spot where the next day begins, or `a` and `b` metres into it. */
  const inDen = (city: City, a = 27, b = 6.4) => {
    const den = must(densOf(city)[0]);
    const [x, y] = onMapOf(den, across(den, a), b);
    return pose(x, y, { shop: shopId(hashText(den.key)), state: "inside" });
  };
  /** Everybody's device is in the city, so it is the first day, and they stand in the safehouse. */
  const wakes = async (players: number, more: Partial<Config> = {}) => {
    const own = await open(players, { mode: "quota", ...more });
    const { x, y } = own.city().home;
    for (let i = 0; i < players; i++) own.t.setControls(i, says(pose(x + i, y)));
    await own.t.advance(400);
    await votes(own.t, Array(players).fill(0));
    for (let i = 0; i < players; i++) own.t.setControls(i, says(inDen(own.city().city)));
    await own.t.advance(1500);
    return own;
  };
  /** The same, and then they go out, so the day begins. */
  const begun = async (players: number, more: Partial<Config> = {}) => {
    const own = await wakes(players, more);
    const { home } = own.city();
    for (let i = 0; i < players; i++) own.t.setControls(i, says(pose(home.x + i, home.y)));
    await own.t.advance(600);
    return own;
  };

  test("the day begins when the first one goes out of the safehouse, for everybody (P102)", async () => {
    const { t, city } = await wakes(2, { minutes: 5 });
    const live = city();
    const clock = () => hourAt(live.settings, live.time, must(t.game(1)).game.later);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 1, until: 0 });
    // A minute of shopping would be three hours of a day this short.
    await t.advance(60_000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", until: 0, line: [] });
    expect(clock()).toBeGreaterThan(7.9);
    expect(clock()).toBeLessThan(8.3);
    // At the table in there they can already pick a job.
    const { code, police } = must(t.game(1)).game;
    const id = must(cardsOf(code, 1, police !== "off")[0]);
    t.setControls(1, says(inDen(live.city, 19.9, 10.8)));
    await t.advance(300);
    const h = must(t.sessions[1]).attach() as Handle;
    const asks = async (what: Asked) => (await t.run(h.act({ type: "job", id, what }))).outcome;
    expect(await asks("join")).toBe("accepted");
    expect(await asks("leave")).toBe("accepted");
    expect(runOf(t, 0).until).toBe(0);
    // Only one of them goes, and the clock runs for both.
    t.setControls(0, says(pose(live.home.x, live.home.y)));
    await t.advance(800);
    for (const i of [0, 1]) {
      const left = runOf(t, i).until - live.time;
      expect(left).toBeGreaterThan(297);
      expect(left).toBeLessThan(300);
    }
    expect(clock()).toBeCloseTo(8, 0);
    // Back in, the day goes on.
    t.setControls(0, says(inDen(live.city)));
    await t.advance(3000);
    expect(runOf(t, 0).until - live.time).toBeLessThan(297);
  });

  test("a friend who is new on a later day has a pistol, and on the first day nobody has (row 135)", async () => {
    const { t, city, head } = await begun(1);
    const PISTOL = numberOfArm("pistol");
    const comes = async (name: string) => {
      const j = await t.addPlayer(name);
      await t.advance(300);
      expect(must(t.sessions[0]).letIn(idOf(t, j))).toBe(true);
      await t.advance(1500);
      return idOf(t, j);
    };
    const gearOf = (id: string) => must(city().guests.get(id)).gear;
    const dana = await comes("Dana");
    expect(gearOf(dana)).toEqual(START);
    must(head().run).day = 3;
    const eve = await comes("Eve");
    expect(gearOf(eve)[PISTOL]).toBe(48);
    const without = gearOf(eve).map((has, n) => (n === PISTOL ? NONE : has));
    expect(without).toEqual(START);
    // Whoever was here before comes back with what they had.
    city().leave(dana);
    expect(city().join(dana).gear).toEqual(START);
  });

  test("everybody hears of a job, and a save only keeps which ones there were", async () => {
    const { t, city } = await begun(2, { minutes: 5 });
    const [ann, bo] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    // Not every job is there every day. The same ones on every device.
    const { code, police } = must(t.game(1)).game;
    const cards = cardsOf(code, 1, police !== "off");
    const id = must(cards.find((o) => o !== "snow-day"));
    const wants = async (h: Handle | undefined, what: Asked, which: JobId = id) =>
      (await t.run(must(h).act({ type: "job", id: which, what }))).outcome;
    const jobs = (i: number) => must(t.game(i)).game.jobs;
    const other = must(JOB_IDS.find((o) => !cards.includes(o)));
    expect(await wants(bo, "join", other), "not today").toBe("refused");
    expect(await wants(bo, "go")).toBe("refused");
    // It begins at the table in a safehouse, or with somebody in the city. Not on the phone (row 402).
    expect(await wants(bo, "join"), "on the street").toBe("refused");
    const who = must(city().town.givers.find((g) => g.id === id));
    t.setControls(1, says(pose(who.x + 1, who.y)));
    await t.advance(300);
    expect(city().mayAsk(idOf(t, 1), id)).toBe(true);
    expect(city().mayAsk(idOf(t, 1), must(cards.find((o) => o !== id)))).toBe(false);
    t.setControls(1, says(inDen(city().city, 27, 6.4)));
    await t.advance(300);
    expect(await wants(bo, "join"), "somewhere else in there").toBe("refused");
    t.setControls(1, says(inDen(city().city, 19.9, 10.8)));
    await t.advance(300);
    expect(await wants(bo, "join")).toBe("accepted");
    await t.advance(400);
    expect(jobs(0)).toMatchObject({ now: { phase: "asks", crew: [idOf(t, 1)] }, done: [] });
    expect(await wants(ann, "join")).toBe("accepted");
    await t.advance(400);
    const { pay } = dealOf(id, runOf(t).quota, false, 2);
    const done = [id];
    for (const i of [0, 1]) expect(jobs(i)).toMatchObject({ now: { phase: "on", pay }, done });
    // The clock on the screen is that of the city.
    expect(must(jobs(1).now).until - city().time).toBeGreaterThan(700);
    const world = must(game.world);
    const data = JSON.parse(JSON.stringify(world.toSave(must(t.hostGame()).game, city())));
    const { head } = world.fromSave(data, {} as never) as unknown as { head: Head };
    // After a reload it is over, and they can do it again today (row 405).
    expect(head.jobs).toEqual({ now: null, rests: null, done: [], won: [] });
    // At the end of the day it is over, and what they did is on the screen for a moment.
    await t.advance(5 * 60_000);
    expect(runOf(t).phase).not.toBe("day");
    expect(jobs(1).now?.phase).toBe("over");
    await t.advance(10_000);
    expect(jobs(1).now).toBeNull();
    expect(await wants(bo, "join"), "at night").toBe("refused");
  });

  test("the team says where the day begins, and everybody wakes up there", async () => {
    const { t, city } = await open(2, { mode: "quota" });
    const live = city();
    const homes = homesOf(live.city);
    expect(homes.length).toBeGreaterThan(1);
    const { x, y } = live.home;
    for (const i of [0, 1]) t.setControls(i, says(pose(x + i, y)));
    await t.advance(400);
    // Everybody can see the city, so the clock of the vote runs.
    const { until } = runOf(t, 1);
    expect(until - live.time).toBeGreaterThan(14);
    const h = must(t.sessions[1]).attach() as Handle;
    expect((await t.run(h.act({ type: "pick", place: homes.length }))).outcome).toBe("refused");
    // As many for both, so the owner's vote counts.
    await votes(t, [1, 0]);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 1, place: 1 });
    const spot = must(homes[1]);
    expect(Math.hypot(live.home.x - spot.x, live.home.y - spot.y)).toBeLessThan(90);
    expect(Math.hypot(live.home.x - x, live.home.y - y)).toBeGreaterThan(100);
    // The pages wake up there by themselves: they know the place, and that the day began.
    expect(must(t.game(1)).game.home).toEqual(live.home);
    // After a load too, for whoever comes in later.
    const world = must(game.world);
    const data = JSON.parse(JSON.stringify(world.toSave(must(t.hostGame()).game, live)));
    const { world: save } = world.fromSave(data, {} as never);
    const again = world.create({ config: tidyConfig({}), seed: 5, save });
    expect(again.home).toEqual(live.home);
  });

  test("who roams free has none, and begins with something in their pocket", async () => {
    const { t, city } = await open(1);
    expect(must(t.game(0)).game.run).toBeNull();
    expect(must(city().guests.get(idOf(t, 0))).money).toBe(250);
    const meta = must(game.world).meta(must(t.hostGame()).game);
    expect(meta).toMatchObject({ day: 0, mode: "Free roam", money: 250 });
  });

  test("the first day begins in the morning, with nothing, and every page knows the quota", async () => {
    const { t, city } = await begun(2);
    for (const i of [0, 1]) {
      expect(runOf(t, i)).toMatchObject({ phase: "day", day: 1, quota: 6250, banked: 0 });
    }
    expect(must(city().guests.get(idOf(t, 0))).money).toBe(0);
    const { later } = must(t.game(1)).game;
    const { settings, time } = city();
    expect(hourAt(settings, time, later)).toBeCloseTo(8, 1);
    // A day is 15 hours, also in a preset where the clock stands still or runs slower.
    expect(hourAt(settings, runOf(t).until, later)).toBeCloseTo(23, 1);
  });

  test("cash counts once somebody brought it to a teller, and only in a bank", async () => {
    const { t, city } = await begun(2);
    const live = city();
    const guest = must(live.guests.get(idOf(t, 1)));
    guest.money = 1500;
    const { x, y } = live.home;
    t.setControls(1, says(pose(x, y), 1, [["bank"]]));
    await t.advance(400);
    expect(guest.money, "on the street").toBe(1500);
    const vault = must(live.city.islands[0]?.places.find((p) => p.kind === "bank"));
    const inside = pose(vault.x, vault.y, { shop: 77, state: "inside" });
    t.setControls(1, says(inside, 2));
    await t.advance(200);
    t.setControls(1, says(inside, 2, [["bank"], ["bank"]]));
    await t.advance(600);
    expect(guest.money).toBe(0);
    for (const i of [0, 1]) expect(runOf(t, i)).toMatchObject({ banked: 1500, wallet: 1500 });
    expect(guest.tally).toMatchObject({ banked: 1500, haul: 1500 });
  });

  test("once the quota is there, standing on NEXT DAY ends the day too (P108)", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    // Before that it means nothing, however long they stand there.
    for (const i of [0, 1]) t.setControls(i, says(inDen(live.city, 26 + i)));
    await t.advance(6000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", yes: [] });
    Object.assign(must(head().run), { banked: 9000, total: 9000 });
    t.setControls(1, says(inDen(live.city, 10, 14)));
    await t.advance(1500);
    expect(runOf(t, 1).yes).toEqual([]);
    await t.advance(3000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", yes: [ann] });
    // Whoever walks away again takes it back.
    t.setControls(0, says(inDen(live.city, 10, 13)));
    await t.advance(600);
    expect(runOf(t, 1).yes).toEqual([]);
    t.setControls(0, says(inDen(live.city)));
    // The other one says it on the phone, and does not have to be there.
    const b = must(t.sessions[1]).attach() as Handle;
    await t.run(b.act({ type: "ready", on: true }));
    await t.advance(1000);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", yes: [bo] });
    await t.advance(3500);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", day: 1 });
  });

  test("after a night everything is whole again, and everybody is back at the beginning", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    const before = live.town;
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    const { x, y } = live.home;
    live.town.stands.take("thing:1", x, y);
    const car = live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, x + 9, y, 0);
    live.town.board(must(live.guests.get(bo)), car);
    must(live.guests.get(bo)).hero.car = car;
    must(live.guests.get(bo)).money = 90;
    await t.advance(300);
    // The team has enough, and does not want to wait for the evening.
    Object.assign(must(head().run), { banked: 9000, total: 9000 });
    const [a, b] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    await t.run(must(a).act({ type: "ready", on: true }));
    await t.run(must(b).act({ type: "ready", on: true }));
    await t.advance(400);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", day: 1, yes: [] });
    expect(must(runOf(t, 1).report).rows.map((r) => r.lost)).toEqual([0, 90]);
    expect((await t.run(must(b).act({ type: "go" }))).outcome).toBe("refused");
    // Nobody is ready by saying so: they have to walk there, and stay for a moment.
    expect((await t.run(must(b).act({ type: "ready", on: true }))).outcome).toBe("refused");
    t.setControls(0, says(inDen(live.city)));
    t.setControls(1, says(inDen(live.city, 20, 12)));
    await t.advance(5000);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", yes: [ann], until: 0 });
    t.setControls(1, says(inDen(live.city)));
    await t.advance(1000);
    expect(runOf(t, 1)).toMatchObject({ phase: "night", yes: [ann, bo] });
    expect(runOf(t, 1).until - live.time).toBeGreaterThan(1);
    // The guns there are paid with what the team has.
    Object.assign(must(head().run), { wallet: 6500 });
    // So are the upgrades. Whoever taps twice does not get two of them.
    const buys = [
      ["spend", 3500],
      ["better", UPS.indexOf("vest"), 1],
      ["better", UPS.indexOf("cars"), 1],
      ["better", UPS.indexOf("cars"), 1],
    ] as Report[];
    t.setControls(1, says(inDen(live.city), 1, buys));
    // A car they already had stands inside for the night, and one is a wreck.
    const van = { name: "packhorse", colour: [9, 9, 9] as [number, number, number] };
    const [whole, wreck] = [
      { ...van, stands: "in" },
      { ...van, stands: "wreck" },
    ] as const;
    head().garage = [whole, wreck, null];
    await t.advance(400);
    expect(runOf(t, 0)).toMatchObject({ wallet: 500, total: 9000, ups: { cars: 1, jobs: 0 } });
    await t.advance(3000);
    // First they look at the city again.
    expect(runOf(t, 1)).toMatchObject({ phase: "wait", day: 2, quota: 7500, place: 0 });
    const h = must(t.sessions[1]).attach() as Handle;
    h.frame();
    await votes(t, [0, 0]);
    await t.advance(400);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 2, quota: 7500, total: 9000 });
    expect(live.town).not.toBe(before);
    // Cars of the team and wanted cars took the place of parked ones. Everybody hears that those are gone.
    const { since } = must(t.game(1)).game;
    const told = h.frame().events.flatMap(({ event: e, tick }) => {
      return e.k === "took" && tick >= since ? e.keys.filter((_, i) => i % 3 === 0) : [];
    });
    h.detach();
    expect(live.log.length).toBeGreaterThan(3);
    expect(told).toEqual(live.log.map(([name]) => name));
    // Only the car of the team stands there, close to where they begin. Not the wreck.
    expect(looseIn(live).map((c) => c.from)).toEqual(["own:0"]);
    const own = must(live.ownCar(0));
    expect(Math.hypot(own.x - live.home.x, own.y - live.home.y)).toBeLessThan(60);
    const { garage } = must(t.game(1)).game;
    expect(garage.map((o) => o?.stands)).toEqual(["out", "wreck", undefined]);
    expect(garage[0]?.at).toEqual([Math.round(own.x), Math.round(own.y)]);
    expect(live.town.stands.taken.has("thing:1")).toBe(false);
    for (const id of [ann, bo]) {
      expect(must(live.guests.get(id))).toMatchObject({ money: 0, health: 100 });
      expect(must(live.guests.get(id)).hero.car).toBeNull();
    }
    // What they bought stays, also in the new town.
    expect(must(live.guests.get(ann)).ups).toEqual(noOwn());
    expect(must(live.guests.get(bo)).ups).toEqual({ ...noOwn(), vest: 1 });
    expect(live.town.dealers.better).toBe(1);
    // The pages hear that nothing is gone any more.
    const cache = must(t.sessions[1]).area?.get() as Gone;
    expect(cache.whole).toBe(true);
    expect(cache.list.map(([name]) => name)).not.toContain("thing:1");
  });

  test("somebody wants a few cars every day: each pays once, and a wreck is hidden somewhere else", async () => {
    const { t, city } = await begun(2);
    const live = city();
    const list = (i = 0) => must(t.game(i)).game.wanted;
    expect(list(1)).toEqual(list(0));
    const { nr, cars } = list();
    expect(nr).toBe(1);
    expect(cars.length).toBeGreaterThanOrEqual(3);
    // One of each is parked in the circle that everybody sees, and not in its middle by rule.
    for (const [k, c] of cars.entries()) {
      const own = must(live.hidden(k));
      expect(own.vehicle.name).toBe(c.name);
      expect(own.colour).toEqual(c.colour);
      expect(Math.hypot(own.x - c.x, own.y - c.y)).toBeLessThan(AROUND);
      expect(c.area).not.toBe("");
    }
    // Bo sells the first one, and then another one of the same model.
    const bo = must(live.guests.get(idOf(t, 1)));
    const pad = must(live.town.dealers.all.find((p) => p.front === "den"));
    const [first, second] = cars;
    let nrs = 1;
    const sells = async (name: string) => {
      const car = live.town.free(vehicleOf(must(first).name), [9, 9, 9], 0.5, pad.x, pad.y, 0);
      expect(car.vehicle.name).toBe(name);
      live.town.board(bo, car);
      bo.hero.car = car;
      const before = bo.money;
      live.town.dealers.deals.length = 0;
      t.setControls(1, says(pose(pad.x, pad.y), nrs++, [["sell"]] as Report[]));
      await t.advance(300);
      return bo.money - before;
    };
    const { name, price } = must(first);
    expect(await sells(name)).toBe(price);
    expect(list(1).cars.map((c) => c.sold)).toEqual(cars.map((c) => c.name === name));
    expect(await sells(name)).toBeLessThan(price / 2);
    // The second one burns out before anybody finds it.
    must(live.hidden(1)).damage = 100;
    await t.advance(300);
    const now = must(live.hidden(1));
    expect(now.vehicle.name).toBe(must(second).name);
    const { x, y } = must(list(1).cars[1]);
    expect(Math.hypot(now.x - x, now.y - y)).toBeLessThan(AROUND);
    expect([x, y]).not.toEqual([must(second).x, must(second).y]);
  });

  test("everybody has three jobs of their own a day, and what becomes of them they hear at once", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    const list = (id: string, i = 1) => must(must(t.game(i)).game.hits[id]).hits;
    for (const id of [ann, bo]) {
      expect(list(id, 0)).toEqual(list(id, 1));
      expect(list(id).length).toBe(3);
      expect(new Set(list(id).map((h) => h.kind)).size).toBe(3);
      // Nobody has a gun yet.
      expect(list(id).map((h) => h.kind)).not.toContain("store");
    }
    const keys = [...list(ann), ...list(bo)].flatMap((h) => h.key ?? []);
    expect(new Set(keys).size).toBe(keys.length);
    // On the island where they begin the day, apart from the last one now and then.
    const isle = (x: number, y: number) => live.flow.finder.areaAt(x, y, true)?.island;
    for (const { kind, x, y } of [ann, bo].flatMap((id) => list(id).slice(0, 2))) {
      if (kind !== "escape") expect(isle(x, y)).toBe(isle(live.home.x, live.home.y));
    }

    // One of each kind for Bo, as the owner's device would make them.
    const v = must(live.guests.get(bo));
    let seed = 7;
    const dice = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    const made = (kind: HitKind) => {
      const known = Object.values(head().hits).flatMap((l) => [...l.hits]);
      return must(live.aims.again({ kind } as Hit, v, known, dice));
    };
    const h = must(t.sessions[1]).attach() as Handle;
    const news = () =>
      h.frame().events.flatMap(({ event: e }) => (e.k === "hit" && e.to === bo ? [e.what] : []));
    const gets = async (hit: Hit) => {
      head().hits[bo] = { nr: 1, hits: [hit] };
      await t.advance(200);
      news();
    };
    const now = () => must(list(bo)[0]);

    // A parcel: he stops there, and brings it to the other door.
    const parcel = made("parcel");
    const [tx, ty] = must(parcel.to);
    expect(Math.hypot(tx - parcel.x, ty - parcel.y)).toBeGreaterThan(400);
    expect(must(parcel.seconds)).toBeGreaterThan(60);
    await gets(parcel);
    const before = v.money;
    t.setControls(1, says(pose(parcel.x, parcel.y)));
    await t.advance(400);
    expect(now()).toMatchObject({ kind: "parcel", state: "on" });
    expect(now().until - live.time).toBeGreaterThan(must(parcel.seconds) - 2);
    t.setControls(1, says(pose(tx, ty)));
    await t.advance(400);
    expect(news()).toEqual(["on", "done"]);
    expect(now().state).toBe("done");
    expect(v.money - before).toBe(parcel.pays);
    expect(v.tally).toMatchObject({ hits: 1 });
    // Nobody else did anything.
    expect(list(ann).map((o) => o.state)).toEqual(["open", "open", "open"]);

    // What a coffee shop of the other kind sells: with the first police light he throws it away (L1).
    const leaves = made("supply");
    expect(leaves).toMatchObject({ kind: "supply", state: "open" });
    expect(leaves.seconds).toBeUndefined();
    await gets(leaves);
    t.setControls(1, says(pose(leaves.x, leaves.y)));
    await t.advance(400);
    expect(now().state).toBe("on");
    live.town.police.strength = "normal";
    live.town.police.accuse(v, 1);
    await t.advance(300);
    expect(news()).toEqual(["on", "heat"]);
    expect(now().state).toBe("open");
    live.town.police.strength = "off";
    await t.advance(300);

    // A car: Ann takes it to another street, and it is still his. Then he wrecks it.
    const wreck = made("wreck");
    await gets(wreck);
    const car = must(live.town.known.get(must(wreck.key)));
    expect(car.vehicle.name).toBe(wreck.name);
    expect(Math.hypot(car.x - wreck.x, car.y - wreck.y)).toBeLessThan(1);
    Object.assign(car, { x: car.x + 40 });
    await t.advance(300);
    expect(now().x).toBe(Math.round(car.x));
    Object.assign(car, { damage: 100, by: v });
    await t.advance(300);
    expect(news()).toEqual(["done"]);
    expect(v.tally.hits).toBe(2);

    // Ann wrecks the next one, so there is another one for him (row 135).
    const other = made("wreck");
    await gets(other);
    const second = must(live.town.known.get(must(other.key)));
    Object.assign(second, { damage: 100, by: live.guests.get(ann) });
    await t.advance(300);
    expect(news()).toEqual(["gone"]);
    expect(now()).toMatchObject({ kind: "wreck", state: "open" });
    expect(now().key).not.toBe(other.key);
    expect(v.tally.hits).toBe(2);

    // A shop: he has to empty most of the till himself.
    const store = made("store");
    expect(store.name).toBeTruthy();
    await gets(store);
    live.robbed.push({ by: v, key: must(store.key), most: true });
    await t.advance(300);
    expect(news()).toEqual(["done"]);
    const shut = made("store");
    await gets(shut);
    live.town.stands.take(`shut:${shut.key}`, shut.x, shut.y);
    await t.advance(300);
    expect(news()).toEqual(["gone"]);
    expect(now().key).not.toBe(shut.key);

    // Over the water: by boat, and nothing else.
    const boat = made("boat");
    expect(boat.kind).toBe("boat");
    const [px, py] = must(boat.to);
    await gets(boat);
    t.setControls(1, says(pose(boat.x, boat.y)));
    await t.advance(400);
    expect(now()).toMatchObject({ kind: "boat", state: "on" });
    t.setControls(1, says(pose(px, py)));
    await t.advance(400);
    expect(now().state).toBe("on");
    // The police bring him to a station: what he had with him lies at the pier again.
    v.jailed();
    await t.advance(300);
    expect(news()).toEqual(["on", "lost"]);
    expect(now()).toEqual(boat);
    h.detach();
  });

  test("a car somebody wants and a car of the team stay where they are, however far away everybody is", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)].map((id) => must(live.guests.get(id)));
    const { cars } = must(t.game(0)).game.wanted;
    // The one of the team stands a kilometre from both of them.
    head().garage = [{ name: "packhorse", colour: [9, 9, 9], stands: "out" }, null, null];
    live.sendsOut(0, must(head().garage[0]));
    const own = must(live.ownCar(0));
    const far = must(live.hidden(0));
    Object.assign(own, { x: far.x + 6, y: far.y + 6 });
    for (const v of [ann, bo]) {
      expect(Math.hypot(must(v).hero.x - far.x, must(v).hero.y - far.y)).toBeGreaterThan(260);
    }
    // Any other car that nobody looks at is gone after a while.
    const plain = live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, far.x + 12, far.y, 0);
    await t.advance(30_000);
    expect(live.town.loose).not.toContain(plain);
    expect(live.town.loose).toContain(far);
    expect(must(t.game(1)).game.wanted.cars).toEqual(cars);
    expect(live.ownCar(0)).toBe(own);
    expect(must(t.game(1)).game.garage[0]?.stands).toBe("out");
  });

  test("a car bought by day waits outside at once, and when it burns out it costs a repair", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    Object.assign(must(head().run), { wallet: 4000 });
    const [, bo] = [idOf(t, 0), idOf(t, 1)];
    must(live.guests.get(bo)).money = 50;
    const VAN = STOCK.findIndex((s) => s.name === "packhorse");
    const [BUY, , MEND] = [0, 1, 2];
    let nr = 0;
    t.setControls(1, says(inDen(live.city, 10, 4)));
    await t.advance(300);
    /** What Bo wants with the first place, twice: the second one comes too late. */
    const wants = async (deal: number, stock = 0) => {
      const twice = [0, 1].map(() => ["garage", 0, deal, stock]) as Report[];
      t.setControls(1, says(inDen(live.city, 10, 4), nr + 1, twice));
      nr += 2;
      await t.advance(400);
    };
    await wants(BUY, VAN);
    expect(runOf(t, 0).wallet).toBe(1000);
    expect(looseIn(live).map((c) => c.from)).toEqual(["own:0"]);
    const first = () => must(t.game(0)).game.garage[0];
    expect(first()).toMatchObject({ name: "packhorse", stands: "out" });
    // Nitro goes into the one that stands outside already. Tapped twice it is still only one step.
    const outside = must(live.ownCar(0));
    Object.assign(must(head().run), { wallet: 2500 });
    await wants(DEALS.indexOf("nitro"), 1);
    expect(runOf(t, 0).wallet).toBe(1000);
    expect(first()).toMatchObject({ stands: "out", tune: { nitro: 1, tyres: 0 } });
    expect(live.ownCar(0)).toBe(outside);
    expect(live.town.tuneOf(outside).nitro).toBe(1);
    outside.damage = 100;
    await t.advance(300);
    expect(first()?.stands).toBe("wreck");
    await wants(MEND);
    expect(first()?.tune?.nitro).toBe(1);
    expect(runOf(t, 0).wallet).toBe(400);
    // The burnt one is gone, and a new one stands there.
    expect(looseIn(live).map((c) => [c.from, c.damage])).toEqual([["own:0", 0]]);
    expect(must(live.guests.get(bo)).money).toBe(50);
    // There is not enough for another one.
    const other = says(inDen(live.city, 10, 8), nr + 1, [["garage", 1, BUY, VAN]] as Report[]);
    t.setControls(1, other);
    await t.advance(400);
    expect(must(t.game(0)).game.garage[1]).toBeNull();
  });

  test("at night the team gets all of its money back for what it just bought, once (row 135)", async () => {
    const { t, city, head } = await begun(2);
    const live = city();
    Object.assign(must(head().run), { phase: "night", since: live.time, wallet: 4000 });
    const VAN = STOCK.findIndex((s) => s.name === "packhorse");
    let nr = 0;
    const wants = async (what: (typeof DEALS)[number], stock = 0) => {
      const twice = [0, 1].map(() => ["garage", 0, DEALS.indexOf(what), stock]) as Report[];
      t.setControls(1, says(inDen(live.city, 10, 4), nr + 1, twice));
      nr += 2;
      await t.advance(400);
    };
    t.setControls(1, says(inDen(live.city, 10, 4)));
    await t.advance(300);
    const first = () => must(t.game(0)).game.garage[0];
    await wants("buy", VAN);
    expect(runOf(t, 0).wallet).toBe(1000);
    expect(first()).toMatchObject({ name: "packhorse", stands: "in", paid: 3000 });
    await wants("back");
    expect(first()).toBeNull();
    // Both of them tapped, and it is there once.
    expect(runOf(t, 0).wallet).toBe(4000);
    expect(runOf(t, 1).wallet).toBe(4000);
  });

  test("with Random they wake up in another city, that is made while they look at the report", async () => {
    const { t, city, head } = await begun(2, { random: true });
    const live = city();
    const { code } = live.city;
    expect(must(t.game(1)).game).toMatchObject({ code, dice: { seed: "h", nr: 1 } });
    const bo = idOf(t, 1);
    Object.assign(must(head().run), { banked: 9000, total: 9000 });
    const [a, b] = [0, 1].map((i) => must(t.sessions[i]).attach() as Handle);
    await t.run(must(a).act({ type: "ready", on: true }));
    await t.run(must(b).act({ type: "ready", on: true }));
    await t.advance(3000);
    const next = seedOf({ seed: "h", nr: 2 });
    for (const i of [0, 1]) {
      const { game: own } = must(t.game(i));
      expect(own.run).toMatchObject({ phase: "night", day: 1 });
      expect(own.dice).toEqual({ seed: "h", nr: 2 });
      expect(own.code).not.toBe(code);
      expect(own.home).toEqual(live.home);
      // As a page makes it.
      const { settings } = fromQuery(own.map);
      expect(settings.seed).toBe(next);
      expect(makeCity(settings).code).toBe(own.code);
    }
    expect(live.city.code).toBe(must(t.game(1)).game.code);
    // Their pages still say where they were in the city of yesterday. Here that is somewhere else.
    const { hero } = must(live.guests.get(bo));
    expect(Math.hypot(hero.x - live.home.x, hero.y - live.home.y)).toBeLessThan(8);
    for (const i of [0, 1]) t.setControls(i, { ...says(pose(hero.x + 2, hero.y)), city: 2 });
    await t.advance(400);
    expect(must(must(live.guests.get(bo)).pose).x).toBeCloseTo(hero.x, 1);
    for (const i of [0, 1]) t.setControls(i, { ...says(inDen(live.city)), city: 2 });
    await t.advance(4000);
    await votes(t, [1, 1]);
    expect(runOf(t, 1)).toMatchObject({ phase: "day", day: 2, total: 9000, place: 1 });
    const spot = must(homesOf(live.city)[1]);
    expect(Math.hypot(live.home.x - spot.x, live.home.y - spot.y)).toBeLessThan(90);
    expect(live.city.code, "the city of today stays").toBe(must(t.game(1)).game.code);
    expect(hourAt(live.settings, live.time, must(t.game(1)).game.later)).toBeCloseTo(8, 0);
  });

  test("nobody is ready before the next city is there", async () => {
    const dice = { seed: "h", nr: 1 };
    const night = { phase: "night", day: 1 } as Run;
    expect(tomorrow({ dice, run: night })).toEqual({ seed: "h", nr: 2 });
    // It is there, it is still day, or this world has only one city.
    expect(tomorrow({ dice: { ...dice, nr: 2 }, run: night })).toBeNull();
    expect(tomorrow({ dice, run: { ...night, phase: "day" } })).toBeNull();
    expect(tomorrow({ dice: null, run: night })).toBeNull();
    expect(tomorrow({ dice, run: null })).toBeNull();
    const { t, head } = await begun(1, { random: true });
    Object.assign(must(head().run), { phase: "night", since: 0 });
    const h = must(t.sessions[0]).attach() as Handle;
    expect((await t.run(h.act({ type: "ready", on: true }))).outcome).toBe("refused");
    expect((await t.run(h.act({ type: "go" }))).outcome).toBe("refused");
  });

  test("without the quota it ends, and there is no next day", async () => {
    const { t, city, head } = await begun(1);
    must(head().run).until = city().time + 0.5;
    await t.advance(1500);
    expect(runOf(t)).toMatchObject({ phase: "over", day: 1 });
    const h = must(t.sessions[0]).attach() as Handle;
    expect((await t.run(h.act({ type: "ready", on: true }))).outcome).toBe("refused");
    expect((await t.run(h.act({ type: "go" }))).outcome).toBe("refused");
  });

  test("whoever leaves in the middle of a day leaves their cash behind", async () => {
    const { t, city } = await begun(2);
    const id = idOf(t, 1);
    must(city().guests.get(id)).money = 800;
    must(t.sessions[1]).leave();
    await t.advance(500);
    expect(city().gone.get(id)?.money).toBe(0);
  });

  test("a save goes on in the middle of the day it was", async () => {
    const { t, city } = await begun(1);
    const world = must(game.world);
    must(city().guests.get(idOf(t, 0))).money = 333;
    await t.advance(5000);
    const { game: head } = must(t.hostGame());
    const data = JSON.parse(JSON.stringify(world.toSave(head, city())));
    const back = world.fromSave(data, {} as never);
    expect(back.head.run).toEqual(JSON.parse(JSON.stringify(head.run)));
    expect(back.head.later).toBe(head.later);
    expect(world.meta(back.head)).toMatchObject({ day: 1, mode: "Quota", money: 0 });
    const again = world.create({ config: tidyConfig({}), seed: 5, save: back.world });
    expect(again.join(idOf(t, 0)).money).toBe(333);
    expect(must(back.head.run).until - again.time).toBeCloseTo(runOf(t).until - city().time, 3);
  });
});

describe("a save", () => {
  test("comes back as the same city, with the money and what is gone", async () => {
    const { t, city } = await open(2);
    const world = must(game.world);
    const live = city();
    const [ann, bo] = [idOf(t, 0), idOf(t, 1)];
    const ups = { body: 2, vest: 0, aid: 1, bag: 1 };
    Object.assign(must(live.guests.get(bo)), { money: 777, ups });
    const lamp = must(must(live.guests.get(bo)).near.kerbs.find((k) => k.what === "loose"));
    live.town.stands.take(lamp.key, lamp.x, lamp.y);
    live.town.stands.gone("field:some:tractor", 5, 5);
    const bos = must(live.guests.get(bo));
    const car = live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, bos.hero.x, bos.hero.y, 1);
    live.town.board(bos, car);
    bos.hero.car = car;
    await t.advance(300);
    const head = must(t.hostGame()).game;
    const data = JSON.parse(JSON.stringify(world.toSave(head, live)));
    const ctx = { gameVersion: 1, generatorVersion: 9 } as never;
    const saved = world.fromSave(data, ctx);
    // Bo comes back on another seat, under the same name.
    const fresh: Head = {
      ...head,
      players: { a: must(head.players[ann]), b: must(head.players[bo]) },
    };
    const { state, refused } = must(world.rejoin)(saved, fresh, { ...(ctx as object) } as never);
    expect(refused).toEqual([]);
    const config = tidyConfig({ map: "Old town", seed: "something else" });
    const again = world.create({ config, seed: 5, save: state.world });
    expect(again.city.code).toBe(live.city.code);
    expect(again.time).toBeCloseTo(live.time, 5);
    const back = again.join("b");
    expect(back.money).toBe(777);
    expect(back.ups).toEqual(ups);
    // In the car they sat in, also on another seat.
    expect(back.hero.car?.id).toBe(car.id);
    expect(back.hero.car?.colour).toEqual([1, 2, 3]);
    expect(again.town.stands.taken.has(lamp.key)).toBe(true);
    // Also in the save after that one.
    const names = again.log.map(([name]) => name);
    for (const name of [lamp.key, "field:some:tractor"]) expect(names).toContain(name);
  });

  test("who roams free with Random begins in another city at every Start, and keeps the rest", async () => {
    const { t, city } = await open(1, { random: true });
    const world = must(game.world);
    const live = city();
    const ann = idOf(t, 0);
    const own = must(live.guests.get(ann));
    own.money = 777;
    const { x, y } = live.home;
    live.town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, x + 9, y, 1);
    live.town.stands.take("thing:1", x, y);
    await t.advance(300);
    const { game: head } = must(t.hostGame());
    const data = JSON.parse(JSON.stringify(world.toSave(head, live)));
    const next = seedOf({ seed: "h", nr: 2 });
    // The lobby shows the city they are about to go to.
    const shown = { mode: "roam", map: "One island", random: true, seed: next };
    expect(lobbyOf(data)).toMatchObject(shown);
    const back = (mode: "continue" | "recover") => {
      const saved = world.fromSave(data, {} as never);
      const { state } = must(world.rejoin)(saved, { ...head, start: 55 }, { mode } as never);
      const again = world.create({ config: tidyConfig({}), seed: 5, save: state.world });
      return { again, head: state.head };
    };
    const other = back("continue");
    expect(other.head.dice).toEqual({ seed: "h", nr: 2 });
    expect(other.again.city.code).not.toBe(live.city.code);
    expect(other.again.settings.seed).toBe(next);
    expect(fromQuery(other.head.map).settings.seed).toBe(next);
    // In the morning: the first tick puts the clock at the start.
    expect([other.again.time, other.head.start]).toEqual([-1, 55]);
    const { hero, money } = other.again.join(ann);
    expect(money).toBe(777);
    expect(Math.hypot(hero.x - other.again.home.x, hero.y - other.again.home.y)).toBeLessThan(8);
    expect([other.again.log, other.again.town.loose]).toEqual([[], []]);
    // After a reload in the middle of a round it is still the same one.
    const same = back("recover");
    expect(same.again.city.code).toBe(live.city.code);
    expect(same.head.dice).toEqual({ seed: "h", nr: 1 });
    expect(looseIn(same.again)).toHaveLength(1);
    // Those that somebody wants are where they were hidden.
    expect(same.again.town.loose.length).toBeGreaterThan(3);
  });

  test("the cities of a world with Random are always the same ones, and never one after itself", () => {
    const all = Array.from({ length: 40 }, (_, i) => seedOf({ seed: "dusk-4821", nr: i + 1 }));
    expect(all[0]).toBe("dusk-4821");
    expect(seedOf({ seed: "dusk-4821", nr: 7 })).toBe(all[6]);
    for (const seed of all) expect(seed).toMatch(/^[a-z]+-\d{4}$/);
    expect(new Set(all).size).toBe(all.length);
    expect(seedOf({ seed: "neon-1000", nr: 2 })).not.toBe(all[1]);
  });

  test("a save that was changed by hand is refused, not believed", () => {
    const world = must(game.world);
    const head = { map: "?seed=h", code: "ABCDEF", start: 1, players: {} };
    const good = { head, world: { time: 1, log: [] as Took[], kept: {} } };
    const ctx = {} as never;
    // Also one from before cars were in it.
    expect(world.fromSave(good as never, ctx).head.code).toBe("ABCDEF");
    // And from before friendly fire was a choice: then it was on. Nor was there Random.
    expect(world.fromSave(good as never, ctx).head).toMatchObject({ friendly: true, dice: null });
    const off = { ...good, head: { ...head, friendly: false } };
    expect(world.fromSave(off as never, ctx).head.friendly).toBe(false);
    const spot = { x: 1, y: 2, dir: 0, h: 0 };
    const state = { damage: 5, mends: 0, fuse: null, doused: false, trailer: null };
    const looks = { name: "merrow", colour: [1, 2, 3], dice: 0.5, from: "" };
    const car = { id: 3, ...looks, ...spot, ...state };
    const holds = (more: object) => ({ ...good, world: { ...good.world, ...more } });
    expect(() => world.fromSave(holds({ cars: [car] }) as never, ctx)).not.toThrow();
    for (const bad of [
      holds({ cars: {} }),
      holds({ cars: [null] }),
      holds({ cars: [{ ...car, id: 0 }] }),
      holds({ cars: [{ ...car, x: null }] }),
      holds({ cars: [{ ...car, damage: 900 }] }),
      holds({ cars: [{ ...car, fuse: "soon" }] }),
      // So far away that a step of one metre changes nothing: the town would look round there for ever.
      holds({ cars: [{ ...car, x: 1e300 }] }),
      holds({ kept: { a: { x: 1e300, y: 1, money: 2, car: 0 } } }),
      holds({ log: [["x", 1e300, 0]] }),
      holds({ time: 1e300 }),
      holds({ traffic: [[1]] }),
      holds({ yards: [[1, 2]] }),
      holds({ cars: [{ ...car, trailer: { kind: 4, dir: 0 } }] }),
      holds({ trailers: [{ id: 1.5, kind: "box", dice: 0, x: 0, y: 0, dir: 0 }] }),
      holds({ kept: { a: { x: 0, y: 1, money: 2, car: -1 } } }),
      holds({ kept: { a: { x: 0, y: 1, money: 2, ups: { body: 9 } } } }),
      null,
      [],
      { head },
      { ...good, head: { ...head, start: "soon" } },
      { ...good, head: { ...head, friendly: "maybe" } },
      { ...good, head: { ...head, dice: { seed: "h", nr: 0 } } },
      { ...good, head: { ...head, dice: { seed: 5, nr: 1 } } },
      { ...good, head: { ...head, dice: "random" } },
      { ...good, head: { ...head, players: { a: { name: 3 } } } },
      { ...good, world: { time: null, log: [], kept: {} } },
      { ...good, world: { time: 1, log: [["x"]], kept: {} } },
      { ...good, world: { time: 1, log: [], kept: { a: { x: "0", y: 1, money: 2 } } } },
    ]) {
      expect(() => world.fromSave(bad as never, ctx)).toThrow();
    }
  });
});

describe("what a page says", () => {
  test("is dropped when anything about it is wrong", () => {
    const good = says(pose(1, 2), 1, [
      ["pay", 5],
      ["in", "c:4"],
    ]);
    expect(parseControls(JSON.parse(JSON.stringify(good)))).toEqual(good);
    for (const bad of [
      null,
      "hello",
      { ...good, p: { ...good.p, x: Number.NaN } },
      { ...good, p: { ...good.p, x: 1e9 } },
      { ...good, p: { ...good.p, state: "ghost" } },
      { ...good, w: { ref: "c:1" } },
      { ...good, city: 1.5 },
      { ...good, city: "2" },
      { ...good, n: 0 },
      { ...good, see: [1] },
      { ...good, r: [["pay", -5]] },
      { ...good, r: [["pay", 5, 6]] },
      { ...good, r: [["toString"]] },
      { ...good, r: Array.from({ length: 61 }, () => ["drop"]) },
    ]) {
      expect(parseControls(bad)).toBeNull();
    }
  });
});
