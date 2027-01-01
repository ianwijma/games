/**
 * What every weapon sounds like: a bullet, something that leaves and something that comes down, a flame, barrels that turn, and an arm
 * through the air. Each part of the sound is asked by itself, with a world that has nothing else in it. In which order all parts speak is
 * in `order.test.ts`.
 */
import { expect, test } from "vitest";
import { ARMS, armOf } from "../people/arms";
import type { World } from "../play/world";
import * as shots from "./ears/shots";
import * as fire from "./hums/fire";
import type { Mate } from "./mate";
import type { Keeps, Speaker } from "./mixer";
import type { Ear, Hearing, Humming } from "./part";

/** What somebody hears, as a name and how loud it is. */
function listens(world: object) {
  const heard: string[] = [];
  const out = {
    play: (name: string, how: { loud?: number } = {}) =>
      heard.push(`${name} ${how.loud ?? "full"}`),
  } as unknown as Speaker;
  const all = new Map<string, Keeps>();
  const at = {
    ...{
      world: { shop: 0, now: 3, hero: { car: null, rides: null }, ...world } as unknown as World,
    },
    ...{ here: { x: 0, y: 0, h: 0, shop: 0, inside: false }, sky: {}, dt: 0.1, now: 3, out, all },
    ...{ dice: () => 0.5, first: false, day: null, mates: [] as Mate[], idOf: () => "" },
  };
  return { heard, all, at: at as unknown as Hearing & Humming };
}
const each = <T>(what: (number: number) => T): Record<string, T> =>
  Object.fromEntries(ARMS.map((a, n) => [a.id, what(n)]));
const onlyHeard = (what: (number: number) => string[]) =>
  Object.fromEntries(Object.entries(each(what)).filter(([, heard]) => heard.length > 0));

test("a bullet has the sound of what it came out of, and all else is heard when it leaves", () => {
  const heard = onlyHeard((arm) => {
    const trace = { x: 3, y: 0, h: 0, dir: 0, arm, far: 9, hard: false, first: true, since: 3 };
    const { at, heard } = listens({ fight: { traces: [trace] } });
    shots.shots().listen(at);
    return heard.map((line) => line.split(" ")[0] as string);
  });
  expect(heard).toEqual({
    ...{ pistol: ["pistol"], smg: ["smg"], shotgun: ["shotgun"], minigun: ["minigun"] },
    ...{ revolver: ["revolver"], rifle: ["rifle"], sniper: ["sniper"] },
  });
});

test("what leaves, how loud, and what it sounds like when it comes down", () => {
  const heard = onlyHeard((n) => {
    const { gun } = armOf(n);
    if (!gun || gun.shot === "bullets" || gun.shot === "flame") return [];
    const shell = { x: 3, y: 0, h: 0, shop: 0, what: gun.shot, lies: 0 };
    const { at, heard } = listens({ town: { shells: { all: [shell], pools: [] } }, shop: 0 });
    const ear = shots.shells();
    ear.listen(at);
    shell.lies = 0.1;
    ear.listen(at);
    ear.listen(at);
    return heard;
  });
  const [loud, soft] = [heard.rocket?.[0]?.split(" ")[1], heard.molotov?.[0]?.split(" ")[1]];
  expect(Number(soft) / Number(loud)).toBeCloseTo(0.8, 6);
  const [clink, thud] = [heard.grenade?.[1], heard.teddy?.[1]];
  expect([clink?.split(" ")[0], thud?.split(" ")[0]]).toEqual(["clink", "thud"]);
  expect(heard).toEqual({
    molotov: [`swing ${soft}`, clink],
    rocket: [`rocket ${loud}`, clink],
    grenade: [`swing ${soft}`, clink],
    launcher: [`launcher ${loud}`, clink],
    fireworks: [`whistle ${loud}`, clink],
    cannon: [`cannon ${loud}`, clink],
    teddy: [`swing ${soft}`, thud],
  });
});

test("only what is swung goes through the air, and only a minigun turns first", () => {
  const twice = (ear: Ear, fight: object) => {
    const { at, heard } = listens({ fight: { blows: 0, ...fight } });
    ear.listen({ ...at, first: true });
    Object.assign(at.world.fight, { blows: 1 });
    ear.listen(at);
    return heard;
  };
  expect(onlyHeard((armed) => twice(shots.swings(), { armed }))).toEqual({
    ...{ fists: ["swing full"], bat: ["swing full"] },
  });
  const turning = onlyHeard((n) => {
    const { at, all } = listens({ fight: { arm: armOf(n), spun: 0.3 } });
    fire.barrels().listen(at);
    return [...all.keys()];
  });
  expect(turning).toEqual({ minigun: ["barrels"] });
});

test("a flame, of their own and of a friend", () => {
  const heard = onlyHeard((n) => {
    const { at, all } = listens({ fight: { arm: armOf(n), blow: { t: 0 } } });
    const mates = [{ id: "ann", x: 2, y: 0, shop: 0, arm: n, blow: { part: 0.2 }, car: 0 }];
    fire.flamers().listen({ ...at, mates: mates as unknown as Mate[] });
    return [...all].map(([id, { name }]) => `${id} ${name}`);
  });
  expect(heard).toEqual({ flamer: ["flame flame", "flame:ann flame"] });
});
