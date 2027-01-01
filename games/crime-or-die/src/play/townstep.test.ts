/**
 * Where a town walks each list of `systems.ts`, between all that it calls by its name. Nothing else sees that: a list that is walked a
 * line too early leaves the lists as they are, and in most scenes both ways give the same.
 *
 * Every list gets one more line at its end for as long as a test takes, and that line says when it has its turn. So it does not matter
 * here what is in the lists.
 */
import { afterEach, expect, test } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { AFTER, BEFORE, BEGINS, STAYS, STEERS, TICKS } from "./systems";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";

const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const said: string[] = [];
/** The same word twice in a row is one: there is more than one car. */
const says = (word: string) => {
  if (said.at(-1) !== word) said.push(word);
};

const undo: (() => void)[] = [];
afterEach(() => {
  for (const back of undo.splice(0)) back();
  said.length = 0;
});
function marks(list: readonly unknown[], line: unknown) {
  const own = list as unknown[];
  own.push(line);
  undo.push(() => own.splice(own.indexOf(line), 1));
}
/** A lorry that nobody sits in, and beside it a trailer that nobody pulls. */
function start() {
  const { town, flow } = policeTown(city, HERE);
  const lorry = town.free(vehicleOf("goliard"), [200, 60, 60], 0.4, HERE.x + 20, HERE.y, 0);
  lorry.driven = false;
  town.hangs(lorry, "box");
  town.uncouple(lorry);
  const [trailer] = town.trailers;
  if (!trailer) throw new Error("No trailer");
  // These say it every time: a list that is walked twice is another game.
  for (const [name, list] of Object.entries({ BEGINS, TICKS, BEFORE, AFTER })) {
    marks(list, () => void said.push(name));
  }
  for (const [name, list] of Object.entries({ STEERS, STAYS })) {
    marks(list, () => ({ has: () => says(name) }));
  }
  const own = town as unknown as Record<string, (...given: unknown[]) => unknown>;
  /** Says a word before this method of the town, when it is about `what`. */
  const hears = (name: string, word: string, what?: unknown) => {
    const was = own[name] as (...given: unknown[]) => unknown;
    own[name] = (...given) => {
      if (what === undefined || given[0] === what) says(word);
      return was.apply(town, given);
    };
  };
  return { town, flow, trailer, hears };
}

test("before anybody moves: the waves, the list, and then the ramps", () => {
  const { town, hears } = start();
  hears("waves", "waves");
  hears("rampsNear", "ramps");
  town.begin();
  expect(said).toEqual(["waves", "BEGINS", "ramps"]);
});

test("a step: one list, the cars, another list, the trailers, and the cars again", () => {
  const { town, trailer, hears } = start();
  hears("roll", "a car rolls");
  hears("slide", "a trailer slides", trailer);
  for (const name of ["burn", "empties", "dirty", "tell"]) hears(name, name);
  const { fire } = town.systems;
  const blaze = fire.blaze.bind(fire);
  fire.blaze = () => {
    says("blaze");
    blaze();
  };
  const drags = town.depths.drags.bind(town.depths);
  town.depths.drags = () => {
    says("trailers sink");
    drags();
  };
  town.step();
  expect(said).toEqual([
    ...["BEFORE", "STEERS", "a car rolls", "AFTER", "a trailer slides", "trailers sink"],
    ...["burn", "STAYS", "empties", "blaze", "dirty", "tell"],
  ]);
});

test("ten times a second the traffic has its step first, and then the list", () => {
  const { flow } = start();
  for (const part of [flow.people, flow.rescue, flow.brigade, flow.freight]) {
    const step = part.step.bind(part);
    part.step = () => {
      says("traffic");
      step();
    };
  }
  flow.advance(flow.time + 0.15, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  expect(said).toEqual(["traffic", "TICKS"]);
});
