/**
 * What every weapon sounds like: a bullet, something that leaves and something that comes down, a flame, barrels that turn, and an arm
 * through the air. Each part of the sound is asked by itself, with a world that has nothing else in it. In which order all parts speak is
 * in `order.test.ts`.
 *
 * Behind each name stands how loud it is, from which side it comes, and how fast it is played. All of it happens three metres to the right.
 */
import { expect, test } from "vitest";
import { shells } from "../features/shells/sound";
import { ARMS, armOf } from "../people/arms";
import { fuseOf } from "../play/flying";
import type { World } from "../play/world";
import { shots, swings } from "./ears/shots";
import * as fire from "./hums/fire";
import type { Mate } from "./mate";
import type { Keeps, Speaker } from "./mixer";
import type { Ear, Hearing, Humming } from "./part";

type How = { loud?: number; side?: number; rate?: number };
const told = (name: string, { loud, side, rate }: How = {}) =>
  [name, ...[loud, side, rate].map((n) => (n === undefined ? "-" : n.toFixed(3)))].join(" ");

/** What somebody hears. The dice are low, so what is played a bit slower or faster shows. */
function listens(world: object, indoors = false) {
  const heard: string[] = [];
  const play = (name: string, how?: How) => heard.push(told(name, how));
  const all = new Map<string, Keeps>();
  const own = { shop: 0, now: 3, hero: { car: null, rides: null }, ...world };
  const at = {
    ...{ world: own as unknown as World, out: { play } as unknown as Speaker, all },
    ...{ here: { x: 0, y: 0, indoors }, sky: {}, dt: 0.1, now: 3, dice: () => 0.2 },
    ...{ first: false, day: null, mates: [] as Mate[], idOf: () => "" },
  };
  return { heard, all, at: at as unknown as Hearing & Humming };
}
const onlyHeard = (what: (number: number) => string[]) =>
  Object.fromEntries(
    ARMS.map(({ id }, n) => [id, what(n)] as const).filter(([, heard]) => heard.length > 0),
  );

test("a bullet has the sound of what it came out of, and all else is heard when it leaves", () => {
  const heard = onlyHeard((arm) => {
    const trace = { x: 3, y: 0, h: 0, dir: 0, arm, far: 9, hard: false, first: true, since: 3 };
    const { at, heard } = listens({ fight: { traces: [trace] } });
    shots().listen(at);
    return heard;
  });
  expect(heard).toEqual({
    pistol: ["pistol 0.966 0.115 0.970"],
    smg: ["smg 0.966 0.115 0.970"],
    shotgun: ["shotgun 0.966 0.115 0.970"],
    minigun: ["minigun 0.966 0.115 0.970"],
    revolver: ["revolver 0.966 0.115 0.970"],
    rifle: ["rifle 0.966 0.115 0.970"],
    sniper: ["sniper 0.966 0.115 0.970"],
  });
});

test("what leaves, and what comes down and lies there before it goes off: only a grenade and a bear", () => {
  const heard = onlyHeard((n) => {
    const { gun } = armOf(n);
    if (!gun || gun.shot === "bullets" || gun.shot === "flame") return [];
    const shell = { x: 3, y: 0, h: 0, shop: 0, what: gun.shot, lies: 0 };
    const town = { systems: { shells: { all: [shell], pools: [] } } };
    const { at, heard } = listens({ town });
    const ear = shells();
    ear.listen(at);
    // Nothing else ever lies there: it goes off where it lands.
    if (fuseOf(gun.shot) > 0) shell.lies = 0.1;
    ear.listen(at);
    ear.listen(at);
    return heard;
  });
  expect(heard).toEqual({
    molotov: ["swing 0.773 0.115 0.970"],
    rocket: ["rocket 0.966 0.115 0.970"],
    grenade: ["swing 0.773 0.115 0.970", "clink 0.896 0.115 0.970"],
    launcher: ["launcher 0.966 0.115 0.970"],
    fireworks: ["whistle 0.966 0.115 0.970"],
    cannon: ["cannon 0.966 0.115 0.970"],
    teddy: ["swing 0.773 0.115 0.970", "thud 0.896 0.115 0.970"],
  });
});

test("what flies in a shop is only heard in there, and it does not hide what flies behind it in the list", () => {
  const hears = (shop: number) => {
    const shell = { x: 3, y: 0, h: 0, lies: 0 };
    const all = [
      { ...shell, shop: 77, what: "rocket" },
      { ...shell, shop: 0, what: "bomb" },
    ];
    const town = { systems: { shells: { all, pools: [] } } };
    const { at, heard } = listens({ town, shop });
    shells().listen(at);
    return heard.map((one) => one.split(" ")[0]);
  };
  expect([hears(0), hears(77), hears(88)]).toEqual([["launcher"], ["rocket"], []]);
});

test("a bottle that breaks: once, and not the fire of one thing in a shop, nor behind a wall", () => {
  const breaks = (wide: number, shop: number, first = false, left = 6.8) => {
    const pools = [{ x: 3, y: 0, wide, shop, left }];
    const { at, heard } = listens({ town: { systems: { shells: { all: [], pools } } } });
    const ear = shells();
    ear.listen({ ...at, first });
    ear.listen(at);
    return heard;
  };
  expect(breaks(2.6, 0)).toEqual(["molotov 0.933 0.115 0.970"]);
  expect([breaks(1.1, 0), breaks(2.6, 77), breaks(2.6, 0, true)]).toEqual([[], [], []]);
  // For a second, and not when they only come close later.
  expect([6.01, 5.99].map((left) => breaks(2.6, 0, false, left).length)).toEqual([1, 0]);
});

test("only what is swung goes through the air, and only a minigun turns first", () => {
  const twice = (ear: Ear, fight: object) => {
    const { at, heard } = listens({ fight: { blows: 0, ...fight } });
    ear.listen({ ...at, first: true });
    Object.assign(at.world.fight, { blows: 1 });
    ear.listen(at);
    return heard;
  };
  expect(onlyHeard((armed) => twice(swings(), { armed }))).toEqual({
    ...{ fists: ["swing - - 0.940"], bat: ["swing - - 0.940"] },
  });
  const turning = onlyHeard((n) => {
    const { at, all } = listens({ fight: { arm: armOf(n), spun: 0.3 } });
    fire.barrels().listen(at);
    return [...all].map(([id, how]) => `${id}: ${told(how.name, how)}`);
  });
  expect(turning).toEqual({ minigun: ["barrels: barrels 0.545 - 0.782"] });
});

test("a flame, of their own and of a friend", () => {
  const heard = onlyHeard((n) => {
    const { at, all } = listens({ fight: { arm: armOf(n), blow: { t: 0 } } });
    const mates = [{ id: "ann", x: 3, y: 0, shop: 0, arm: n, blow: { part: 0.2 }, car: 0 }];
    fire.flamers().listen({ ...at, mates: mates as unknown as Mate[] });
    return [...all].map(([id, how]) => `${id}: ${told(how.name, how)}`);
  });
  expect(heard).toEqual({
    flamer: ["flame: flame - - -", "flame:ann: flame 0.882 0.115 -"],
  });
});
