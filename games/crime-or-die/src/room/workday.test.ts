/** What there is to do in a day on the whole runtime, and what a save keeps. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import type { Hit, HitKind } from "../features/hitlist/types";
import { cardsOf, dealOf, JOB_IDS } from "../features/jobs/rules-list";
import type { Asked, JobId } from "../features/jobs/types";
import { seedFrom } from "../level/seeds";
import { fromQuery } from "../map/link";
import { NONE, numberOfArm, START } from "../people/arms";
import { DEALS, STOCK } from "../play/garage";
import { AROUND } from "../play/wished";
import { seedOf } from "./cities";
import { tidyConfig } from "./config";
import { game, lobbyOf } from "./game";
import type { Head } from "./head";
import type { Took } from "./saved";
import {
  begun,
  type Handle,
  idOf,
  inDen,
  looseIn,
  must,
  open,
  pose,
  runOf,
  says,
} from "./testtable";
import type { Report } from "./wire";

vi.setConfig({ testTimeout: 60_000 });

// With another seed a saved world with Random goes on in other cities, and nothing else would tell.
test("the seeds of a world with Random never change", () => {
  const next = [2, 3, 4].map((nr) => seedOf({ seed: "dusk-4821", nr }));
  expect(next).toEqual(["saddle-6923", "thunder-6840", "thunder-9547"]);
  let calls = 0;
  const seeds = Array.from({ length: 18 }, (_, k) =>
    seedFrom(() => {
      calls++;
      return (k + 0.5) / 18;
    }),
  );
  expect(seeds.join(" ")).toBe(
    "dusk-1250 neon-1750 brick-2250 harbour-2750 copper-3250 velvet-3750 static-4250 thunder-4750 paper-5250 " +
      "cobalt-5750 cherry-6250 gravel-6750 lantern-7250 magnet-7750 pepper-8250 rocket-8750 saddle-9250 tunnel-9750",
  );
  expect(calls).toBe(2 * seeds.length);
});

describe("the days and the quota", () => {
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
    const who = must(city().town.systems.jobs.givers.find((g) => g.id === id));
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
    const pad = must(live.town.systems.dealers.all.find((p) => p.front === "den"));
    const [first, second] = cars;
    let nrs = 1;
    const sells = async (name: string) => {
      const car = live.town.free(vehicleOf(must(first).name), [9, 9, 9], 0.5, pad.x, pad.y, 0);
      expect(car.vehicle.name).toBe(name);
      live.town.board(bo, car);
      bo.hero.car = car;
      const before = bo.money;
      live.town.systems.dealers.deals.length = 0;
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
