/**
 * When a town asks its ragdolls something, and what: in every step, at an explosion and at a blow that somebody sees. These are the real
 * methods of `Town`, on a town of paper that writes down what happens in which order. What the ragdolls do then: `dolls.test.ts`.
 */
import { expect, test } from "vitest";
import { STEP } from "../drive/car";
import type { Walker } from "../traffic/walker";
import type { Sight } from "./effects";
import { Town } from "./town";

function paperTown() {
  const told: unknown[][] = [];
  const walkers: Walker[] = [];
  const says =
    (what: string) =>
    (...given: unknown[]) =>
      void told.push([what, ...given.filter((one) => typeof one !== "function")]);
  const pools = new Map<object, { x: number; y: number; size: number }>();
  const dolls = {
    // In every step, by both of its names.
    ...{ step: says("the ragdolls move"), moves: says("the ragdolls move") },
    ...{ blast: says("blast"), because: says("because"), flinch: says("flinch") },
    pool: (who: object) => pools.get(who) ?? null,
  };
  const mess = {
    ...{ floor: 7, place: 0, stains: [] },
    ...{ step: says("the blood dries"), noise: () => undefined, flinch: says("winces") },
    ...{ nick: says("drops"), wreckage: says("wreckage"), gotUp: says("got up") },
    rests: (...given: unknown[]) => void told.push(["rests", ...given, "at", mess.floor]),
  };
  const town = {
    ...{
      now: 5,
      mess,
      dolls,
      systems: { ragdolls: dolls },
      strays: { step: says("the dogs run") },
    },
    ...{ loose: [], guests: [], effects: [], flow: { people: { walkers }, bodies: [] } },
  };
  return {
    ...{ told, pools, mess },
    walker(name: string, more: Partial<Walker>): Walker {
      const still = { x: 0, y: 0, low: 0, dx: 1, dy: 0, hurt: false, state: "walk" };
      const w = { name, ...still, ...more } as unknown as Walker;
      walkers.push(w);
      return w;
    },
    dirty: () => Town.prototype.dirty.call(town as unknown as Town),
    show: (s: Sight) => Town.prototype.show.call(town as unknown as Town, s),
  };
}

test("in every step: first the blood, then the ragdolls, then the dogs, and then who lies in a pool", () => {
  const { told, pools, walker, dirty } = paperTown();
  const limp = walker("limp", { state: "lie", x: 1, y: 2, low: 3, hurt: true });
  pools.set(limp, { x: 1.5, y: 2.5, size: 0.7 });
  const hurt = walker("hurt", { state: "lie", x: 4, y: 5, hurt: true });
  const fell = walker("fell", { state: "lie", x: 6, y: 7, low: -2 });
  walker("flies", { state: "fly" });
  const walks = walker("walks", {});
  dirty();
  expect(told).toEqual([
    ["the blood dries", STEP],
    ["the ragdolls move"],
    ["the dogs run", STEP, 5],
    // Where their ragdoll lies, and else where they are themselves.
    ["rests", limp, 1.5, 2.5, 0.7, "at", 3],
    ["rests", hurt, 4, 5, 1.1, "at", 0],
    ["rests", fell, 6, 7, 0.3, "at", -2],
    ["got up", walks],
  ]);
});

test("an explosion throws up who lies there, and then says why the others fly", () => {
  const { told, walker, show } = paperTown();
  const [near, far] = [walker("near", { x: 12, y: 21 }), walker("far", { x: 13, y: 24 })];
  show({ kind: "blast", x: 10, y: 20, h: 1, size: 5 });
  expect(told).toEqual([
    // From this size on pieces fly.
    ["wreckage", 10, 20, 5],
    ["blast", 10, 20, 5],
    ["because", near, "blast"],
  ]);
  told.length = 0;
  show({ kind: "blast", x: 10, y: 20, h: 1, size: 5.1 });
  expect(told.slice(-2)).toEqual([
    ["because", near, "blast"],
    ["because", far, "blast"],
  ]);
  told.length = 0;
  show({ kind: "glass", x: 10, y: 20, h: 1, size: 5 });
  expect(told).toEqual([]);
});

test("a few drops shake whoever stands the closest, on that floor", () => {
  const { told, mess, walker, show } = paperTown();
  const nick = () => {
    told.length = 0;
    show({ kind: "nick", x: 10, y: 20, h: 1, vx: 3, vy: -2 });
    return told.filter(([what]) => what !== "drops");
  };
  walker("too far", { x: 11.25, y: 20, low: 1 });
  walker("a floor higher", { x: 10, y: 20, low: 2 });
  expect(nick()).toEqual([]);
  walker("second", { x: 11.1, y: 20, low: 1 });
  const closest = walker("closest", { x: 10, y: 21, low: 0.5, dx: 0.6, dy: 0.8 });
  walker("third", { x: 10, y: 21.15, low: 1 });
  expect(nick()).toEqual([
    ["winces", closest],
    ["flinch", closest, 10, 21, 0.5, 0.6, 0.8, 3, -2],
  ]);
  // As it was before.
  expect(mess.floor).toBe(7);
});
