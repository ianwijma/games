/** For the tests of people who are hit, `hurt*.test.ts`: a street with nobody on it, and somebody of every temper. */
import { vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { FOLK, lookOf } from "../people/folk";
import type { Kind, Look } from "../people/look";
import { dares, reactionTo, temperOf, toolOf } from "../people/temper";
import { PLAIN, testSpot } from "../play/testspot";
import { Flow } from "./flow";
import type { Foe, Walker } from "./walker";

const kindOf = (name: string) => FOLK.find((k) => k.name === name) as Kind;

/** The first one of a kind of whom this is true. */
export function somebody(name: string, is: (look: Look) => boolean = () => true): Look {
  for (let i = 1; i < 20_000; i++) {
    const look = lookOf(kindOf(name), i * 7919);
    if (is(look)) return look;
  }
  throw new Error(`Nobody of ${name} is like that`);
}
/** On a zebra or before one, as far as somebody has to let it go. */
export function onZebra(flow: Flow, w: Walker) {
  const crossing = {} as NonNullable<Walker["crossing"]>;
  Object.assign(w, { crossing, zebra: {} });
  return vi.spyOn(flow.junctions, "leave").mockImplementation(() => {});
}

/** A street for one test file: call it once, at the top. */
export function hurtStreet() {
  const holds = pinsIn(new URL("./hurt.json", import.meta.url));
  const city = makeCity({ ...defaults(), ...PLAIN });
  const { x, y } = testSpot(city);
  const RUNS = somebody("walker", (l) => temperOf(l) === "runs");
  const STARES = somebody("walker", (l) => temperOf(l) === "stares");
  /** Goes for you with their fists, and not when you have something better. */
  const FISTS = somebody(
    "walker",
    (l) => temperOf(l) === "fights" && toolOf(l) === "fists" && !dares(l, 1),
  );
  const BAT = somebody("walker", (l) => temperOf(l) === "fights" && toolOf(l) === "bat");
  const GUN = somebody(
    "walker",
    (l) => temperOf(l) === "fights" && toolOf(l) === "pistol" && dares(l, 2),
  );
  const BLIND = somebody("cane", (l) => temperOf(l) === "fights");
  /** Keep still where others run: right beside it, and only from further away. */
  const FROZEN = somebody("walker", (l) => {
    return temperOf(l) === "runs" && reactionTo(l, "shot", true, null) === "freezes";
  });

  /** A street with nobody in it, and what the people tell the town. */
  function street() {
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    flow.advance(100, { x0: x - 60, y0: y - 60, x1: x + 60, y1: y + 60 });
    // Enough for a street with people, and too few for anybody to come by.
    flow.walkers = 1e-9;
    const { people } = flow;
    people.walkers = [];
    const told: unknown[] = [];
    people.onBlow = (w) => told.push(["blow", w.id, flow.now]);
    people.onHurt = (w, vx, vy) => told.push(["hurt", w.id, vx, vy]);
    people.onClash = (w, vx, vy) => told.push(["clash", w.id, vx, vy]);
    let last = 0;
    /** Puts somebody there, on their way over the pavement. */
    const puts = (look: Look, dx: number, dy: number, more: Partial<Walker> = {}): Walker => {
      const w = people.join(x + dx, y + dy, look, ++last);
      if (!w) throw new Error("No pavement here");
      return Object.assign(w, { state: "walk" }, more);
    };
    return { flow, people, told, puts };
  }
  const foeAt = (dx: number, dy: number, more: Partial<Foe> = {}): Foe => ({
    ...{ hero: { x: x + dx, y: y + dy, h: 0 }, fair: true, threat: 0 },
    ...more,
  });
  return { holds, x, y, RUNS, STARES, FISTS, BAT, GUN, BLIND, FROZEN, street, foeAt };
}
