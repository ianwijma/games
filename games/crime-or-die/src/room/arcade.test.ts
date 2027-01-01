/** Playing in an arcade in a real room: what falls out is really yours, for you and not for a friend. */
import { beforeEach, expect, test, vi } from "vitest";
import { GOAL } from "../casino/bonk";
import type { BonkView } from "../casino/bonkview";
import { PLAY as DRIVE, endsWith, PRICE, RECORD } from "../casino/brakes";
import type { BrakesView } from "../casino/brakesview";
import { GOAL as ENOUGH } from "../casino/cans";
import type { CansView } from "../casino/cansview";
import { CLAWS, type Claw, type ClawView, OUT, PLAY, TAKES } from "../casino/claw";
import type { GameName } from "../casino/games";
import { PRIZES, prizeOf } from "../casino/prizes";
import { DROP, outOf, WON, WORTH } from "../casino/pusher";
import type { PusherView } from "../casino/pusherview";
import { type Place, placesOf } from "../casino/seats";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { NONE, numberOfArm } from "../people/arms";
import { actionsOf, wanted } from "../play/actions";
import { GROUPS, groupOf, ownIn } from "../play/groups";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import { stuffKey } from "../shops/pieces";
import type { Room } from "../shops/room";
import { sortOf } from "../shops/sorts";
import type { Stand } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const has = (u: Unit, game: GameName) => placesOf(roomOf(u)).some((p) => p.game === game);
const arcades = [...new Finder(city).everyHouse()]
  .flatMap((h) => unitsOf(city, h))
  .filter((u) => sortOf(u) === "Arcade");
/** The machine for this game with the most room around it, and how much that is: so nobody means the one beside it. */
function roomiest(inside: Room, game: GameName): { place: Place | undefined; far: number } {
  const all = placesOf(inside);
  let [place, far] = [undefined as Place | undefined, -1];
  for (const own of all.filter((p) => p.game === game)) {
    const at = own.stools[0] as Stand;
    const others = all.filter((p) => p !== own).flatMap((p) => p.stools);
    const next = Math.min(...others.map((s) => Math.hypot(s.a - at.a, s.b - at.b)));
    if (next > far) [place, far] = [own, next];
  }
  return { place, far };
}
/** The arcade where the machine for this game stands most on its own. */
const aloneIn = (game: GameName) =>
  arcades.map((u) => ({ u, far: roomiest(roomOf(u), game).far })).sort((p, q) => q.far - p.far)[0]
    ?.u as Unit;
/** One with a claw machine and a coin pusher, and those with a road, a hammer and tin cans. */
const TOYS = arcades.find((u) => has(u, "claw") && has(u, "pusher")) as Unit;
const [ROADS, HAMMERS, CANS] = [aloneIn("brakes"), aloneIn("bonk"), aloneIn("cans")];

/** Where they are now. */
let HALL: Unit;
let room: TestRoom;
let a: Page;
let b: Page;
let shop: Inside;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
function goes(p: Page, at: { a: number; b: number }) {
  const [x, y] = onMapOf(HALL, at.a, at.b);
  Object.assign(p.me.hero, { x, y, ...still });
  p.me.inside = p.me.shops.get(HALL.key) as Inside;
}
const placeOf = (game: GameName) => {
  const place = placesOf(shop.room).find((p) => p.game === game);
  if (!place) throw new Error(`No ${game}`);
  return place;
};
function sits(p: Page, game: GameName, place = placeOf(game)) {
  const at = place.stools[0] as Stand;
  goes(p, { a: at.a - at.da * 0.6, b: at.b - at.db * 0.6 });
  room.run(0.3);
}
const claw = (p: Page) => p.me.table as ClawView | null;
/** The machine itself, on the owner's device. */
const real = (game: GameName) => {
  const { casinos } = room.live.town.systems as unknown as {
    casinos: { games: Map<string, unknown> };
  };
  return casinos.games.get(`${HALL.key}#${placeOf(game).n}`);
};
/** What lies in it, by its name. All of it, or only the first few. */
function filledWith(id: (typeof PRIZES)[number]["id"], many = Number.POSITIVE_INFINITY) {
  const machine = [...(real("claw") as { machines: Map<number, unknown> }).machines.values()][0];
  const { lies } = machine as { lies: [number, number][] };
  for (const l of lies.slice(0, many)) l[1] = PRIZES.findIndex((p) => p.id === id);
}
/** They play once, and their page sees so many of the things fall in the hole. */
function wins(p: Page, many = 1) {
  expect(p.me.bet(PLAY, CLAWS.shady.price)).toBe(true);
  room.run(TAKES);
  const { lies = [] } = claw(p) ?? {};
  for (const [nr] of lies.slice(0, many)) p.me.bet(OUT + nr, 0);
  room.run(0.6);
  expect(claw(p)?.got).toHaveLength(many);
}
function arrive(hall: Unit) {
  HALL = hall;
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(HALL, HALL.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1.5);
  shop = a.me.shops.get(HALL.key) as Inside;
  for (const p of [a, b]) visitor(p).money = 5000;
  room.run(0.5);
}
beforeEach(() => arrive(TOYS));

test("beside a claw machine the button says so, and grenades that fall out are yours", () => {
  sits(a, "claw");
  expect(wanted(actionsOf(a.me))?.label).toBe("Play: claw machine");
  expect(a.me.play()).toBe(true);
  room.run(0.5);
  expect(claw(a)).toMatchObject({ game: "claw", round: 0, out: 0, got: [] });
  filledWith("grenades");
  const grenade = numberOfArm("grenade");
  expect(a.me.gear[grenade] ?? NONE).toBeLessThan(1);
  wins(a);
  const [prize = 0, sold] = claw(a)?.got[0] ?? [];
  expect(prizeOf(prize).id).toBe("grenades");
  expect(sold).toBe(false);
  expect(a.me.gear[grenade]).toBeGreaterThan(0);
  expect(b.me.gear[grenade] ?? NONE).toBeLessThan(1);
});

test("a bear that ticks is yours too, and it lies with what you throw", () => {
  sits(a, "claw");
  a.me.play();
  room.run(0.5);
  filledWith("teddy");
  const teddy = numberOfArm("teddy");
  wins(a);
  room.run(0.5);
  expect(a.me.gear[teddy]).toBe(1);
  const group = groupOf(teddy);
  expect(GROUPS[group]?.id).toBe("throw");
  expect(ownIn(group, a.me.gear)).toEqual([teddy]);
});

test("a toy is money at once, and so is what you cannot carry", () => {
  sits(a, "claw");
  a.me.play();
  room.run(0.5);
  for (const id of ["bear", "vest"] as const) {
    filledWith(id);
    if (id === "vest") a.me.vitals.armour = 100;
    room.run(0.5);
    const had = visitor(a).money;
    wins(a);
    const { pays } = PRIZES.find((p) => p.id === id) as { pays: number };
    expect(claw(a)?.got[0]?.[1], id).toBe(true);
    expect(visitor(a).money, id).toBe(had - CLAWS.shady.price + pays);
  }
});

test("two things at once: one is yours, and the other is money", () => {
  sits(a, "claw");
  a.me.play();
  room.run(0.5);
  filledWith("bear");
  filledWith("teddy", 1);
  room.run(0.5);
  const had = visitor(a).money;
  wins(a, 2);
  expect(a.me.gear[numberOfArm("teddy")]).toBe(1);
  expect(claw(a)?.got.map(([, sold]) => sold)).toEqual([false, true]);
  const { pays } = PRIZES.find((p) => p.id === "bear") as { pays: number };
  expect(visitor(a).money).toBe(had - CLAWS.shady.price + pays);
});

test("two bears at once are sold twice, and both say so", () => {
  sits(a, "claw");
  a.me.play();
  room.run(0.5);
  filledWith("bear");
  room.run(0.5);
  const had = visitor(a).money;
  wins(a, 2);
  expect(claw(a)?.got.map(([, sold]) => sold)).toEqual([true, true]);
  const { pays } = PRIZES.find((p) => p.id === "bear") as { pays: number };
  expect(visitor(a).money).toBe(had - CLAWS.shady.price + 2 * pays);
});

test("a coin pusher takes a coin, and what falls in the truck is in your pocket", () => {
  const pusher = (p: Page) => p.me.table as PusherView;
  sits(a, "pusher");
  expect(a.me.play()).toBe(true);
  room.run(0.5);
  const had = visitor(a).money;
  const first = pusher(a);
  expect(first).toMatchObject({ machine: "coins", price: WORTH, round: 0, won: 0 });
  for (let n = 0; n < 20; n++) {
    expect(a.me.bet(DROP, WORTH)).toBe(true);
    room.run(0.4);
  }
  // Their page saw twelve coins fall, and one of the things.
  expect(a.me.bet(outOf(0, 12), 0)).toBe(true);
  const [thing] = pusher(a).lies;
  if (!thing) throw new Error("Nothing lies there");
  a.me.bet(WON + thing[0], 0);
  room.run(0.5);
  const now = pusher(a);
  expect(now).toMatchObject({ round: 20, won: 12 * WORTH, things: 1, got: thing[1] });
  const { find, pays } = prizeOf(thing[1]);
  expect(now.sum).toBe(-8 * WORTH + (find && !now.sold ? 0 : pays));
  expect(visitor(a).money).toBe(had + now.sum);
  // Up and down again: the same table. And a friend who comes after them gets another one.
  a.me.getUpFromTable();
  room.run(0.5);
  sits(b, "pusher");
  expect(b.me.play()).toBe(true);
  room.run(0.5);
  expect(pusher(b).seed).not.toBe(first.seed);
  expect(pusher(b).round).toBe(0);
  b.me.getUpFromTable();
  room.run(0.5);
  sits(a, "pusher");
  a.me.play();
  room.run(0.5);
  expect(pusher(a)).toMatchObject({ seed: first.seed, round: 20, won: 0 });
});

test("a record at No Brakes pays once, and a friend who comes after you has to beat yours", () => {
  arrive(ROADS);
  const { place } = roomiest(shop.room, "brakes");
  const road = (p: Page) => p.me.table as BrakesView;
  sits(a, "brakes", place);
  expect(wanted(actionsOf(a.me))?.label).toBe("Play: no brakes");
  expect(a.me.play()).toBe(true);
  room.run(0.5);
  // Points are no money: also somebody with little on them can have a lot of those.
  const had = 40;
  visitor(a).money = had;
  room.run(0.5);
  const { best, look } = road(a);
  expect(a.me.bet(DRIVE, PRICE)).toBe(true);
  room.run(0.5);
  expect(road(a)).toMatchObject({ phase: "on", round: 1, score: null });
  // Half a minute on the road, and more points than there were ever.
  room.run(30);
  for (const what of endsWith(best + 12)) expect(a.me.bet(what, 0)).toBe(true);
  expect(a.me.score).toBe(had - PRICE);
  room.run(0.5);
  expect(road(a)).toMatchObject({ phase: "idle", score: best + 12, paid: RECORD, beaten: true });
  expect(visitor(a).money).toBe(had - PRICE + RECORD);
  a.me.getUpFromTable();
  room.run(0.5);
  sits(b, "brakes", place);
  expect(b.me.play()).toBe(true);
  room.run(0.5);
  expect(road(b)).toMatchObject({ best: best + 12, beaten: true, score: null, look });
});

test("enough points at Bonk a Cop, and what falls out is yours or money", () => {
  arrive(HAMMERS);
  const { place } = roomiest(shop.room, "bonk");
  const bonk = () => a.me.table as BonkView;
  sits(a, "bonk", place);
  expect(wanted(actionsOf(a.me))?.label).toBe("Play: bonk a cop");
  expect(a.me.play()).toBe(true);
  room.run(0.5);
  const had = visitor(a).money;
  const { look } = bonk();
  let sum = 0;
  for (const points of [GOAL - 10, GOAL]) {
    expect(a.me.bet(DRIVE, PRICE)).toBe(true);
    room.run(45);
    for (const what of endsWith(points)) expect(a.me.bet(what, 0)).toBe(true);
    room.run(0.6);
    expect(bonk()).toMatchObject({ phase: "idle", score: points, paid: 0, look });
    const { got, sold } = bonk();
    if (points < GOAL) expect(got).toBeNull();
    else expect(got).not.toBeNull();
    const { find, pays } = prizeOf(got ?? 0);
    sum += got === null || (find && !sold) ? 0 : pays;
  }
  expect(visitor(a).money).toBe(had - 2 * PRICE + sum);
});

test("the light gun and the booth have Uncanny, each with its own things, and what falls out is yours or money", () => {
  arrive(CANS);
  const { place } = roomiest(shop.room, "cans");
  const cans = () => a.me.table as CansView;
  sits(a, "cans", place);
  expect(wanted(actionsOf(a.me))?.label).toBe("Play: uncanny");
  expect(a.me.play()).toBe(true);
  room.run(0.5);
  expect(cans().machine).toBe(place?.thing.thing);
  const had = visitor(a).money;
  expect(a.me.bet(DRIVE, PRICE)).toBe(true);
  room.run(45);
  for (const what of endsWith(ENOUGH)) expect(a.me.bet(what, 0)).toBe(true);
  room.run(0.6);
  expect(cans()).toMatchObject({ phase: "idle", score: ENOUGH, paid: 0 });
  const { got, sold } = cans();
  expect(got).not.toBeNull();
  const { find, pays } = prizeOf(got ?? 0);
  expect(visitor(a).money).toBe(had - PRICE + (find && !sold ? 0 : pays));
});

test("whoever breaks a machine has all that is in it, once", () => {
  sits(a, "claw");
  a.me.play();
  room.run(0.5);
  filledWith("bear");
  const worth = (real("claw") as Claw).worth;
  expect(worth).toBeGreaterThan(100);
  a.me.getUpFromTable();
  room.run(0.5);
  const { town } = room.live;
  const key = stuffKey(HALL, HALL, placeOf("claw").thing);
  expect(town.systems.casinos.broken(key, visitor(a))).toBe(worth);
  // Nobody has to have played there before.
  const other = placesOf(shop.room).find((p) => p.game === "pusher");
  if (!other) throw new Error("No pusher");
  expect(
    town.systems.casinos.broken(stuffKey(HALL, HALL, other.thing), visitor(a)),
  ).toBeGreaterThan(50);
});
